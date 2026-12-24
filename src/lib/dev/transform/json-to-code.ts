export const JSON_CODE_TARGETS = [
  "zod",
  "go",
  "go-bson",
  "rust-serde",
  "java",
  "kotlin",
  "scala-case-class",
  "graphql",
  "bigquery",
  "mysql",
  "mongoose",
  "jsdoc",
  "proptypes",
  "io-ts",
  "flow",
  "mobx-state-tree",
  "sarcastic",
] as const;

export type JsonCodeTarget = (typeof JSON_CODE_TARGETS)[number];

export interface JsonCodeTargetMeta {
  value: JsonCodeTarget;
  label: string;
  ext: string;
  outputLabel: string;
}

export const JSON_CODE_TARGET_META: Record<JsonCodeTarget, JsonCodeTargetMeta> = {
  zod: { value: "zod", label: "Zod Schema", ext: "ts", outputLabel: "Zod" },
  go: { value: "go", label: "Go Struct", ext: "go", outputLabel: "Go Struct" },
  "go-bson": { value: "go-bson", label: "Go Bson", ext: "go", outputLabel: "Go Bson" },
  "rust-serde": { value: "rust-serde", label: "Rust Serde", ext: "rs", outputLabel: "Rust Serde" },
  java: { value: "java", label: "Java", ext: "java", outputLabel: "Java" },
  kotlin: { value: "kotlin", label: "Kotlin", ext: "kt", outputLabel: "Kotlin" },
  "scala-case-class": { value: "scala-case-class", label: "Scala Case Class", ext: "scala", outputLabel: "Scala" },
  graphql: { value: "graphql", label: "GraphQL", ext: "graphql", outputLabel: "GraphQL" },
  bigquery: { value: "bigquery", label: "BigQuery Schema", ext: "json", outputLabel: "BigQuery JSON" },
  mysql: { value: "mysql", label: "MySQL DDL", ext: "sql", outputLabel: "MySQL" },
  mongoose: { value: "mongoose", label: "Mongoose Schema", ext: "js", outputLabel: "Mongoose" },
  jsdoc: { value: "jsdoc", label: "JSDoc", ext: "js", outputLabel: "JSDoc" },
  proptypes: { value: "proptypes", label: "React PropTypes", ext: "jsx", outputLabel: "PropTypes" },
  "io-ts": { value: "io-ts", label: "io-ts", ext: "ts", outputLabel: "io-ts" },
  flow: { value: "flow", label: "Flow", ext: "js", outputLabel: "Flow" },
  "mobx-state-tree": { value: "mobx-state-tree", label: "MobX-State-Tree", ext: "ts", outputLabel: "MobX-State-Tree" },
  sarcastic: { value: "sarcastic", label: "Sarcastic", ext: "ts", outputLabel: "Sarcastic" },
};

export interface JsonToCodeOptions {
  rootName?: string;
  inlineTypes?: boolean;
  optionalFields?: boolean;
}

// ---------------------------------------------------------------------------
// Internal structural type IR (shared across all 17 JSON -> code generators)
// ---------------------------------------------------------------------------

type FieldIR = {
  key: string;
  type: TypeIR;
  optional: boolean;
};

type TypeIR =
  | { kind: "string"; isDate?: boolean; maxLen?: number }
  | { kind: "number"; isInt: boolean; isBigInt: boolean }
  | { kind: "boolean" }
  | { kind: "null" }
  | { kind: "any" }
  | { kind: "array"; element: TypeIR }
  | { kind: "object"; name: string; fields: FieldIR[] }
  | { kind: "union"; variants: TypeIR[] };

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

function splitWords(raw: string): string[] {
  return raw
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function toPascalCase(raw: string, fallback = "Item"): string {
  const words = splitWords(raw);
  if (!words.length) return fallback;
  const out = words.map((w) => w[0].toUpperCase() + w.slice(1)).join("");
  return /^[A-Za-z_]/.test(out) ? out : `_${out}`;
}

export function toCamelCase(raw: string, fallback = "field"): string {
  const p = toPascalCase(raw, fallback);
  return p[0].toLowerCase() + p.slice(1);
}

export function toSnakeCase(raw: string, fallback = "field"): string {
  const words = splitWords(raw);
  if (!words.length) return fallback;
  const out = words.map((w) => w.toLowerCase()).join("_");
  return /^[a-z_]/.test(out) ? out : `_${out}`;
}

function singularize(name: string): string {
  if (name.endsWith("ies") && name.length > 4) return name.slice(0, -3) + "y";
  if (name.endsWith("ses") && name.length > 4) return name.slice(0, -2);
  if (name.endsWith("s") && !name.endsWith("ss") && name.length > 2) return name.slice(0, -1);
  return name;
}

function isValidJsIdent(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function jsPropKey(key: string): string {
  return isValidJsIdent(key) ? key : JSON.stringify(key);
}

const GO_COMMON_INITIALISMS = new Set([
  "ID", "URL", "URI", "HTTP", "HTTPS", "JSON", "XML", "SQL", "HTML", "CSS", "API", "UUID", "IP", "TCP", "UDP", "CPU", "RAM", "EOF", "TLS", "SSL",
]);

function toGoFieldName(key: string): string {
  const words = splitWords(key);
  if (!words.length) return "Field";
  const out = words
    .map((w) => {
      const upper = w.toUpperCase();
      if (GO_COMMON_INITIALISMS.has(upper)) return upper;
      return w[0].toUpperCase() + w.slice(1).toLowerCase();
    })
    .join("");
  return /^[A-Za-z_]/.test(out) ? out : `F${out}`;
}

const RUST_KEYWORDS = new Set([
  "as", "break", "const", "continue", "crate", "else", "enum", "extern", "false", "fn", "for", "if", "impl", "in",
  "let", "loop", "match", "mod", "move", "mut", "pub", "ref", "return", "self", "Self", "static", "struct", "super",
  "trait", "true", "type", "unsafe", "use", "where", "while", "async", "await", "dyn", "abstract", "become", "box",
  "do", "final", "macro", "override", "priv", "typeof", "unsized", "virtual", "yield", "try",
]);

const JAVA_KEYWORDS = new Set([
  "abstract", "assert", "boolean", "break", "byte", "case", "catch", "char", "class", "const", "continue", "default",
  "do", "double", "else", "enum", "extends", "final", "finally", "float", "for", "goto", "if", "implements", "import",
  "instanceof", "int", "interface", "long", "native", "new", "package", "private", "protected", "public", "return",
  "short", "static", "strictfp", "super", "switch", "synchronized", "this", "throw", "throws", "transient", "try",
  "void", "volatile", "while", "record", "var", "true", "false", "null",
]);

const KOTLIN_KEYWORDS = new Set([
  "as", "break", "class", "continue", "do", "else", "false", "for", "fun", "if", "in", "interface", "is", "null",
  "object", "package", "return", "super", "this", "throw", "true", "try", "typealias", "typeof", "val", "var", "when",
  "while",
]);

const SCALA_KEYWORDS = new Set([
  "abstract", "case", "catch", "class", "def", "do", "else", "extends", "false", "final", "finally", "for", "forSome",
  "if", "implicit", "import", "lazy", "match", "new", "null", "object", "override", "package", "private", "protected",
  "return", "sealed", "super", "this", "throw", "trait", "true", "try", "type", "val", "var", "while", "with", "yield",
]);

function safeRustIdent(raw: string): string {
  const s = toSnakeCase(raw);
  return RUST_KEYWORDS.has(s) ? `r#${s}` : s;
}

function safeJavaIdent(raw: string): string {
  const c = toCamelCase(raw);
  return JAVA_KEYWORDS.has(c) ? `${c}Value` : c;
}

function safeKotlinIdent(raw: string): string {
  const c = toCamelCase(raw);
  return KOTLIN_KEYWORDS.has(c) ? `\`${c}\`` : c;
}

function safeScalaIdent(raw: string): string {
  const c = toCamelCase(raw);
  return SCALA_KEYWORDS.has(c) ? `\`${c}\`` : c;
}

function sanitizeSqlIdent(raw: string): string {
  const cleaned = toSnakeCase(raw).replace(/[^a-z0-9_]/g, "_");
  return cleaned || "col";
}

function sanitizeGraphqlField(raw: string): string {
  const c = toCamelCase(raw).replace(/[^A-Za-z0-9_]/g, "_");
  return /^[A-Za-z_]/.test(c) ? c : `_${c}`;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function typeSignature(t: TypeIR): string {
  switch (t.kind) {
    case "string":
      return "string";
    case "number":
      return t.isInt ? (t.isBigInt ? "bigint" : "int") : "float";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "any":
      return "any";
    case "array":
      return `array<${typeSignature(t.element)}>`;
    case "object":
      return `object{${t.fields.map((f) => `${f.key}${f.optional ? "?" : ""}:${typeSignature(f.type)}`).join(",")}}`;
    case "union":
      return `union<${t.variants.map(typeSignature).sort().join("|")}>`;
  }
}

function mergeTypes(a: TypeIR, b: TypeIR, hint: string): TypeIR {
  if (a.kind === "any" || b.kind === "any") return { kind: "any" };
  if (a.kind === "string" && b.kind === "string") {
    return {
      kind: "string",
      isDate: a.isDate && b.isDate,
      maxLen: Math.max(a.maxLen ?? 0, b.maxLen ?? 0),
    };
  }
  if (a.kind === "number" && b.kind === "number") {
    return {
      kind: "number",
      isInt: a.isInt && b.isInt,
      isBigInt: a.isBigInt || b.isBigInt,
    };
  }
  if (a.kind === "boolean" && b.kind === "boolean") return a;
  if (a.kind === "null" && b.kind === "null") return a;
  if (a.kind === "array" && b.kind === "array") {
    return { kind: "array", element: mergeTypes(a.element, b.element, hint) };
  }
  if (a.kind === "object" && b.kind === "object") {
    const mapA = new Map(a.fields.map((f) => [f.key, f]));
    const mapB = new Map(b.fields.map((f) => [f.key, f]));
    const keys = new Set([...mapA.keys(), ...mapB.keys()]);
    const fields: FieldIR[] = [];
    for (const key of keys) {
      const fa = mapA.get(key);
      const fb = mapB.get(key);
      if (fa && fb) {
        fields.push({
          key,
          type: mergeTypes(fa.type, fb.type, toPascalCase(key)),
          optional: fa.optional || fb.optional,
        });
      } else if (fa) {
        fields.push({ ...fa, optional: true });
      } else if (fb) {
        fields.push({ ...fb, optional: true });
      }
    }
    return { kind: "object", name: a.name || b.name || hint, fields };
  }

  const flatA = a.kind === "union" ? a.variants : [a];
  const flatB = b.kind === "union" ? b.variants : [b];
  let variants = [...flatA];
  for (const item of flatB) {
    const idx = variants.findIndex(
      (v) =>
        v.kind === item.kind &&
        (v.kind !== "union"),
    );
    if (idx >= 0) {
      variants[idx] = mergeTypes(variants[idx], item, hint);
    } else {
      variants.push(item);
    }
  }
  // Deduplicate exact signatures
  const seen = new Set<string>();
  variants = variants.filter((v) => {
    const sig = typeSignature(v);
    if (seen.has(sig)) return false;
    seen.add(sig);
    return true;
  });
  if (variants.length === 1) return variants[0];
  return { kind: "union", variants };
}

function inferType(value: unknown, hint: string): TypeIR {
  if (value === null || value === undefined) return { kind: "null" };
  if (typeof value === "boolean") return { kind: "boolean" };
  if (typeof value === "number") {
    const isInt = Number.isInteger(value);
    const isBigInt = isInt && (value > 2147483647 || value < -2147483648);
    return { kind: "number", isInt, isBigInt };
  }
  if (typeof value === "string") {
    return { kind: "string", isDate: ISO_DATE_RE.test(value), maxLen: value.length };
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: "array", element: { kind: "any" } };
    const elemHint = singularize(hint);
    let acc = inferType(value[0], elemHint);
    for (let i = 1; i < value.length; i++) {
      acc = mergeTypes(acc, inferType(value[i], elemHint), elemHint);
    }
    return { kind: "array", element: acc };
  }
  if (isPlainObject(value)) {
    const fields: FieldIR[] = Object.entries(value).map(([k, v]) => ({
      key: k,
      type: inferType(v, toPascalCase(k)),
      optional: false,
    }));
    return { kind: "object", name: hint, fields };
  }
  return { kind: "any" };
}

function splitNullable(t: TypeIR): { base: TypeIR; nullable: boolean } {
  if (t.kind === "null") return { base: { kind: "any" }, nullable: true };
  if (t.kind === "union") {
    const hasNull = t.variants.some((v) => v.kind === "null");
    if (!hasNull) return { base: t, nullable: false };
    const rest = t.variants.filter((v) => v.kind !== "null");
    if (rest.length === 0) return { base: { kind: "any" }, nullable: true };
    if (rest.length === 1) return { base: rest[0], nullable: true };
    return { base: { kind: "union", variants: rest }, nullable: true };
  }
  return { base: t, nullable: false };
}

function collectObjects(root: TypeIR, rootName: string): { rootRef: TypeIR; objects: Array<{ name: string; fields: FieldIR[] }> } {
  const objects: Array<{ name: string; fields: FieldIR[] }> = [];
  const usedNames = new Set<string>();
  const sigToName = new Map<string, string>();

  const allocName = (raw: string): string => {
    const base = toPascalCase(raw, "Item");
    if (!usedNames.has(base)) {
      usedNames.add(base);
      return base;
    }
    let i = 2;
    while (usedNames.has(`${base}${i}`)) i++;
    const next = `${base}${i}`;
    usedNames.add(next);
    return next;
  };

  const visit = (node: TypeIR, suggested: string): TypeIR => {
    if (node.kind === "array") {
      return { kind: "array", element: visit(node.element, singularize(suggested)) };
    }
    if (node.kind === "union") {
      return { kind: "union", variants: node.variants.map((v) => visit(v, suggested)) };
    }
    if (node.kind === "object") {
      const processedFields: FieldIR[] = node.fields.map((f) => ({
        ...f,
        type: visit(f.type, toPascalCase(f.key)),
      }));
      const sig = processedFields.map((f) => `${f.key}${f.optional ? "?" : ""}:${typeSignature(f.type)}`).join(";");
      const existing = sigToName.get(sig);
      if (existing) {
        return { kind: "object", name: existing, fields: processedFields };
      }
      const name = allocName(suggested || node.name || "Item");
      sigToName.set(sig, name);
      objects.push({ name, fields: processedFields });
      return { kind: "object", name, fields: processedFields };
    }
    return node;
  };

  const rootRef = visit(root, rootName);
  return { rootRef, objects };
}

function ensureRootObject(val: unknown, rootName: string): TypeIR {
  return inferType(val, toPascalCase(rootName, "Root"));
}

function indentLines(text: string, spaces: number): string {
  const pad = " ".repeat(spaces);
  return text
    .split("\n")
    .map((line) => (line.length ? pad + line : line))
    .join("\n");
}

// ---------------------------------------------------------------------------
// 1. Zod Schema
// ---------------------------------------------------------------------------

function toZodExpr(t: TypeIR, opt: boolean, forceOptional: boolean): string {
  const { base, nullable } = splitNullable(t);
  let expr: string;
  switch (base.kind) {
    case "string":
      expr = base.isDate ? "z.string().datetime()" : "z.string()";
      break;
    case "number":
      expr = base.isInt ? "z.number().int()" : "z.number()";
      break;
    case "boolean":
      expr = "z.boolean()";
      break;
    case "null":
      expr = "z.null()";
      break;
    case "any":
      expr = t.kind === "null" ? "z.null()" : "z.unknown()";
      break;
    case "array":
      expr = `z.array(${toZodExpr(base.element, false, forceOptional)})`;
      break;
    case "object": {
      if (base.fields.length === 0) {
        expr = "z.record(z.string(), z.unknown())";
      } else {
        const lines = base.fields.map((f) => `  ${jsPropKey(f.key)}: ${toZodExpr(f.type, f.optional || forceOptional, forceOptional)},`);
        expr = `z.object({\n${lines.join("\n")}\n})`;
      }
      break;
    }
    case "union":
      expr = `z.union([${base.variants.map((v) => toZodExpr(v, false, forceOptional)).join(", ")}])`;
      break;
  }
  if (nullable && t.kind !== "null") expr += ".nullable()";
  if (opt) expr += ".optional()";
  return expr;
}

function generateZod(root: TypeIR, rootName: string, opts: JsonToCodeOptions): string {
  const name = toPascalCase(rootName, "Root");
  const expr = toZodExpr(root, false, Boolean(opts.optionalFields));
  return `import { z } from "zod";\n\nexport const ${name}Schema = ${expr};\n\nexport type ${name} = z.infer<typeof ${name}Schema>;\n`;
}

// ---------------------------------------------------------------------------
// 2. Go Struct & Go Bson
// ---------------------------------------------------------------------------

function toGoType(t: TypeIR): string {
  const { base, nullable } = splitNullable(t);
  let gt: string;
  switch (base.kind) {
    case "string":
      gt = base.isDate ? "time.Time" : "string";
      break;
    case "number":
      gt = base.isInt ? "int64" : "float64";
      break;
    case "boolean":
      gt = "bool";
      break;
    case "array":
      gt = `[]${toGoType(base.element)}`;
      break;
    case "object":
      gt = base.fields.length === 0 ? "map[string]any" : base.name;
      break;
    case "null":
    case "any":
    case "union":
    default:
      gt = "any";
      break;
  }
  if (nullable && gt !== "any" && !gt.startsWith("[]") && !gt.startsWith("map[")) {
    return `*${gt}`;
  }
  return gt;
}

function generateGo(root: TypeIR, rootName: string, tagName: "json" | "bson"): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const needsTime = JSON.stringify(rootRef).includes('"isDate":true');
  const pkgHeader = `package main\n${needsTime ? '\nimport "time"\n' : ""}\n`;

  const blocks = [...objects].reverse().map((obj) => {
    if (obj.fields.length === 0) return `type ${obj.name} map[string]any`;
    const rows = obj.fields.map((f) => {
      const fname = toGoFieldName(f.key);
      const ftype = toGoType(f.type);
      const omitempty = f.optional ? ",omitempty" : "";
      const tag = `\`${tagName}:"${f.key}${omitempty}"\``;
      return `    ${fname} ${ftype} ${tag}`.replace(/^    /, "\t");
    });
    return `type ${obj.name} struct {\n${rows.join("\n")}\n}`;
  });

  if (rootRef.kind !== "object") {
    blocks.unshift(`type ${name} ${toGoType(rootRef)}`);
  }

  return pkgHeader + blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 3. Rust Serde
// ---------------------------------------------------------------------------

function toRustType(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let rt: string;
  switch (base.kind) {
    case "string":
      rt = "String";
      break;
    case "number":
      rt = base.isInt ? "i64" : "f64";
      break;
    case "boolean":
      rt = "bool";
      break;
    case "array":
      rt = `Vec<${toRustType(base.element, false)}>`;
      break;
    case "object":
      rt = base.fields.length === 0 ? "serde_json::Map<String, serde_json::Value>" : base.name;
      break;
    case "null":
    case "any":
    case "union":
    default:
      rt = "serde_json::Value";
      break;
  }
  if ((nullable || opt) && !rt.startsWith("Option<")) {
    return `Option<${rt}>`;
  }
  return rt;
}

function generateRustSerde(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const header = "use serde::{Deserialize, Serialize};\n\n";
  const blocks = [...objects].reverse().map((obj) => {
    const lines = obj.fields.map((f) => {
      const ident = safeRustIdent(f.key);
      const needsRename = ident.replace(/^r#/, "") !== f.key;
      const attrs: string[] = [];
      if (needsRename) attrs.push(`    #[serde(rename = ${JSON.stringify(f.key)})]`);
      if (f.optional) attrs.push(`    #[serde(skip_serializing_if = "Option::is_none")]`);
      const fieldLine = `    pub ${ident}: ${toRustType(f.type, f.optional)},`;
      return [...attrs, fieldLine].join("\n");
    });
    return `#[derive(Debug, Clone, Serialize, Deserialize)]\npub struct ${obj.name} {\n${lines.join("\n")}\n}`;
  });
  if (rootRef.kind !== "object") {
    blocks.unshift(`pub type ${name} = ${toRustType(rootRef, false)};`);
  }
  return header + blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 4. Java (Records)
// ---------------------------------------------------------------------------

function toJavaType(t: TypeIR, boxed = false): string {
  const { base, nullable } = splitNullable(t);
  const useBoxed = boxed || nullable;
  switch (base.kind) {
    case "string":
      return "String";
    case "number":
      if (base.isInt) return base.isBigInt ? (useBoxed ? "Long" : "long") : useBoxed ? "Integer" : "int";
      return useBoxed ? "Double" : "double";
    case "boolean":
      return useBoxed ? "Boolean" : "boolean";
    case "array":
      return `List<${toJavaType(base.element, true)}>`;
    case "object":
      return base.fields.length === 0 ? "Map<String, Object>" : base.name;
    case "null":
    case "any":
    case "union":
    default:
      return "Object";
  }
}

function generateJava(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const hasList = objects.some((o) => o.fields.some((f) => f.type.kind === "array"));
  const hasMap = objects.some((o) => o.fields.some((f) => f.type.kind === "object" && f.type.fields.length === 0));
  const imports: string[] = [];
  if (hasList || rootRef.kind === "array") imports.push("import java.util.List;");
  if (hasMap) imports.push("import java.util.Map;");

  const blocks = [...objects].reverse().map((obj) => {
    const params = obj.fields.map((f) => `    ${toJavaType(f.type, f.optional)} ${safeJavaIdent(f.key)}`);
    return `public record ${obj.name}(\n${params.join(",\n")}\n) {}`;
  });

  if (rootRef.kind !== "object") {
    blocks.unshift(`// Root value type: ${toJavaType(rootRef)}`);
  }
  return (imports.length ? imports.join("\n") + "\n\n" : "") + blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 5. Kotlin
// ---------------------------------------------------------------------------

function toKotlinType(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let kt: string;
  switch (base.kind) {
    case "string":
      kt = "String";
      break;
    case "number":
      kt = base.isInt ? (base.isBigInt ? "Long" : "Int") : "Double";
      break;
    case "boolean":
      kt = "Boolean";
      break;
    case "array":
      kt = `List<${toKotlinType(base.element, false)}>`;
      break;
    case "object":
      kt = base.fields.length === 0 ? "Map<String, Any?>" : base.name;
      break;
    case "null":
    case "any":
    case "union":
    default:
      kt = "Any";
      break;
  }
  return (nullable || opt) && !kt.endsWith("?") ? `${kt}?` : kt;
}

function generateKotlin(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const blocks = [...objects].reverse().map((obj) => {
    if (obj.fields.length === 0) return `typealias ${obj.name} = Map<String, Any?>`;
    const props = obj.fields.map((f) => {
      const def = f.optional ? " = null" : "";
      return `    val ${safeKotlinIdent(f.key)}: ${toKotlinType(f.type, f.optional)}${def}`;
    });
    return `data class ${obj.name}(\n${props.join(",\n")}\n)`;
  });
  if (rootRef.kind !== "object") {
    blocks.unshift(`typealias ${name} = ${toKotlinType(rootRef, false)}`);
  }
  return blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 6. Scala Case Class
// ---------------------------------------------------------------------------

function toScalaType(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let st: string;
  switch (base.kind) {
    case "string":
      st = "String";
      break;
    case "number":
      st = base.isInt ? (base.isBigInt ? "Long" : "Int") : "Double";
      break;
    case "boolean":
      st = "Boolean";
      break;
    case "array":
      st = `List[${toScalaType(base.element, false)}]`;
      break;
    case "object":
      st = base.fields.length === 0 ? "Map[String, Any]" : base.name;
      break;
    case "null":
    case "any":
    case "union":
    default:
      st = "Any";
      break;
  }
  return (nullable || opt) && !st.startsWith("Option[") ? `Option[${st}]` : st;
}

function generateScala(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const blocks = [...objects].reverse().map((obj) => {
    if (obj.fields.length === 0) return `type ${obj.name} = Map[String, Any]`;
    const params = obj.fields.map((f) => {
      const def = f.optional ? " = None" : "";
      return `  ${safeScalaIdent(f.key)}: ${toScalaType(f.type, f.optional)}${def}`;
    });
    return `case class ${obj.name}(\n${params.join(",\n")}\n)`;
  });
  if (rootRef.kind !== "object") {
    blocks.unshift(`type ${name} = ${toScalaType(rootRef, false)}`);
  }
  return blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 7. GraphQL SDL
// ---------------------------------------------------------------------------

function toGraphqlType(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let gt: string;
  switch (base.kind) {
    case "string":
      gt = "String";
      break;
    case "number":
      gt = base.isInt ? "Int" : "Float";
      break;
    case "boolean":
      gt = "Boolean";
      break;
    case "array":
      gt = `[${toGraphqlType(base.element, false)}]`;
      break;
    case "object":
      gt = base.fields.length === 0 ? "JSON" : base.name;
      break;
    case "null":
    case "any":
    case "union":
    default:
      gt = "JSON";
      break;
  }
  return nullable || opt ? gt : `${gt}!`;
}

function generateGraphql(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const usesJsonScalar = objects.some((o) =>
    o.fields.some((f) => {
      const b = splitNullable(f.type).base;
      return b.kind === "any" || b.kind === "union" || (b.kind === "object" && b.fields.length === 0);
    }),
  );
  const prefix = usesJsonScalar ? "scalar JSON\n\n" : "";
  const blocks = [...objects].reverse().map((obj) => {
    if (obj.fields.length === 0) return `type ${obj.name} {\n  _empty: Boolean\n}`;
    const lines = obj.fields.map((f) => `  ${sanitizeGraphqlField(f.key)}: ${toGraphqlType(f.type, f.optional)}`);
    return `type ${obj.name} {\n${lines.join("\n")}\n}`;
  });
  if (rootRef.kind !== "object") {
    blocks.push(`type Query {\n  root: ${toGraphqlType(rootRef, false)}\n}`);
  }
  return prefix + blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 8. BigQuery Schema (JSON array)
// ---------------------------------------------------------------------------

type BqField = {
  name: string;
  type: string;
  mode: "NULLABLE" | "REQUIRED" | "REPEATED";
  fields?: BqField[];
};

function toBigQueryFields(fields: FieldIR[]): BqField[] {
  return fields.map((f) => {
    const { base, nullable } = splitNullable(f.type);
    const mode: BqField["mode"] =
      base.kind === "array" ? "REPEATED" : f.optional || nullable ? "NULLABLE" : "REQUIRED";
    const inner = base.kind === "array" ? splitNullable(base.element).base : base;

    if (inner.kind === "object") {
      return {
        name: sanitizeSqlIdent(f.key),
        type: "RECORD",
        mode,
        fields: toBigQueryFields(inner.fields),
      };
    }
    let type = "STRING";
    if (inner.kind === "string") type = inner.isDate ? "TIMESTAMP" : "STRING";
    else if (inner.kind === "number") type = inner.isInt ? "INTEGER" : "FLOAT";
    else if (inner.kind === "boolean") type = "BOOLEAN";
    return { name: sanitizeSqlIdent(f.key), type, mode };
  });
}

function generateBigQuery(root: TypeIR): string {
  const { base } = splitNullable(root);
  const target = base.kind === "array" ? splitNullable(base.element).base : base;
  const fields = target.kind === "object" ? toBigQueryFields(target.fields) : [{ name: "value", type: "STRING", mode: "NULLABLE" as const }];
  return JSON.stringify(fields, null, 2) + "\n";
}

// ---------------------------------------------------------------------------
// 9. MySQL DDL (CREATE TABLE)
// ---------------------------------------------------------------------------

function toMysqlType(t: TypeIR): { sql: string; nullable: boolean } {
  const { base, nullable } = splitNullable(t);
  switch (base.kind) {
    case "string":
      if (base.isDate) return { sql: "DATETIME", nullable };
      return { sql: (base.maxLen ?? 0) > 255 ? "TEXT" : "VARCHAR(255)", nullable };
    case "number":
      if (base.isInt) return { sql: base.isBigInt ? "BIGINT" : "INT", nullable };
      return { sql: "DOUBLE", nullable };
    case "boolean":
      return { sql: "BOOLEAN", nullable };
    case "array":
    case "object":
      return { sql: "JSON", nullable };
    default:
      return { sql: "TEXT", nullable: true };
  }
}

function generateMysql(root: TypeIR, rootName: string): string {
  const tableName = sanitizeSqlIdent(rootName || "root");
  const { base } = splitNullable(root);
  const target = base.kind === "array" ? splitNullable(base.element).base : base;
  if (target.kind !== "object" || target.fields.length === 0) {
    return `CREATE TABLE \`${tableName}\` (\n  \`id\` INT AUTO_INCREMENT PRIMARY KEY,\n  \`value\` JSON\n);\n`;
  }
  const hasId = target.fields.some((f) => sanitizeSqlIdent(f.key) === "id");
  const cols = target.fields.map((f) => {
    const colName = sanitizeSqlIdent(f.key);
    const { sql, nullable } = toMysqlType(f.type);
    const nullClause = f.optional || nullable ? "NULL" : "NOT NULL";
    const pk = colName === "id" && (sql === "INT" || sql === "BIGINT") ? " PRIMARY KEY" : "";
    return `  \`${colName}\` ${sql} ${nullClause}${pk}`;
  });
  if (!hasId) {
    cols.unshift("  `id` INT AUTO_INCREMENT PRIMARY KEY");
  }
  return `CREATE TABLE \`${tableName}\` (\n${cols.join(",\n")}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;\n`;
}

// ---------------------------------------------------------------------------
// 10. Mongoose Schema
// ---------------------------------------------------------------------------

function toMongooseExpr(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  switch (base.kind) {
    case "string":
      return `{ type: ${base.isDate ? "Date" : "String"}${opt || nullable ? "" : ", required: true"} }`;
    case "number":
      return `{ type: Number${opt || nullable ? "" : ", required: true"} }`;
    case "boolean":
      return `{ type: Boolean${opt || nullable ? "" : ", required: true"} }`;
    case "array": {
      const inner = splitNullable(base.element).base;
      if (inner.kind === "object") {
        const innerBody = inner.fields.map((f) => `    ${jsPropKey(f.key)}: ${toMongooseExpr(f.type, f.optional)},`).join("\n");
        return `[\n  {\n${innerBody}\n  }\n]`;
      }
      const prim = inner.kind === "string" ? (inner.isDate ? "Date" : "String") : inner.kind === "number" ? "Number" : inner.kind === "boolean" ? "Boolean" : "Schema.Types.Mixed";
      return `[${prim}]`;
    }
    case "object": {
      if (base.fields.length === 0) return "Schema.Types.Mixed";
      const rows = base.fields.map((f) => `  ${jsPropKey(f.key)}: ${toMongooseExpr(f.type, f.optional)},`).join("\n");
      return `{\n${rows}\n}`;
    }
    default:
      return "Schema.Types.Mixed";
  }
}

function generateMongoose(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { base } = splitNullable(root);
  const target = base.kind === "array" ? splitNullable(base.element).base : base;
  const body =
    target.kind === "object"
      ? target.fields.map((f) => `  ${jsPropKey(f.key)}: ${toMongooseExpr(f.type, f.optional)},`).join("\n")
      : `  value: ${toMongooseExpr(root, false)},`;
  return `import mongoose, { Schema } from "mongoose";\n\nconst ${name}Schema = new Schema({\n${body}\n});\n\nexport const ${name} = mongoose.model("${name}", ${name}Schema);\n`;
}

// ---------------------------------------------------------------------------
// 11. JSDoc @typedef
// ---------------------------------------------------------------------------

function toJsDocType(t: TypeIR): string {
  const { base, nullable } = splitNullable(t);
  let jt: string;
  switch (base.kind) {
    case "string":
      jt = "string";
      break;
    case "number":
      jt = "number";
      break;
    case "boolean":
      jt = "boolean";
      break;
    case "array":
      jt = `Array<${toJsDocType(base.element)}>`;
      break;
    case "object":
      jt = base.fields.length === 0 ? "Object<string, any>" : base.name;
      break;
    case "union":
      jt = base.variants.map(toJsDocType).join(" | ");
      break;
    default:
      jt = "any";
      break;
  }
  return nullable && jt !== "any" ? `(${jt} | null)` : jt;
}

function generateJsDoc(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const blocks = [...objects].reverse().map((obj) => {
    const props = obj.fields.map((f) => {
      const pname = f.optional ? `[${f.key}]` : f.key;
      return ` * @property {${toJsDocType(f.type)}} ${pname}`;
    });
    return `/**\n * @typedef {Object} ${obj.name}\n${props.join("\n")}\n */`;
  });
  if (rootRef.kind !== "object") {
    blocks.unshift(`/**\n * @typedef {${toJsDocType(rootRef)}} ${name}\n */`);
  }
  return blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 12. React PropTypes
// ---------------------------------------------------------------------------

function toPropTypesExpr(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let pt: string;
  switch (base.kind) {
    case "string":
      pt = "PropTypes.string";
      break;
    case "number":
      pt = "PropTypes.number";
      break;
    case "boolean":
      pt = "PropTypes.bool";
      break;
    case "array":
      pt = `PropTypes.arrayOf(${toPropTypesExpr(base.element, true)})`;
      break;
    case "object":
      if (base.fields.length === 0) {
        pt = "PropTypes.object";
      } else {
        const inner = base.fields.map((f) => `  ${jsPropKey(f.key)}: ${toPropTypesExpr(f.type, f.optional)},`).join("\n");
        pt = `PropTypes.shape({\n${inner}\n})`;
      }
      break;
    case "union":
      pt = `PropTypes.oneOfType([${base.variants.map((v) => toPropTypesExpr(v, true)).join(", ")}])`;
      break;
    default:
      pt = "PropTypes.any";
      break;
  }
  if (!opt && !nullable && pt !== "PropTypes.any") pt += ".isRequired";
  return pt;
}

function generatePropTypes(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  return `import PropTypes from "prop-types";\n\nexport const ${name}PropType = ${toPropTypesExpr(root, false)};\n`;
}

// ---------------------------------------------------------------------------
// 13. io-ts
// ---------------------------------------------------------------------------

function toIoTsExpr(t: TypeIR): string {
  const { base, nullable } = splitNullable(t);
  let expr: string;
  switch (base.kind) {
    case "string":
      expr = "t.string";
      break;
    case "number":
      expr = "t.number";
      break;
    case "boolean":
      expr = "t.boolean";
      break;
    case "null":
      expr = "t.null";
      break;
    case "array":
      expr = `t.array(${toIoTsExpr(base.element)})`;
      break;
    case "object": {
      if (base.fields.length === 0) {
        expr = "t.record(t.string, t.unknown)";
      } else {
        const required = base.fields.filter((f) => !f.optional);
        const optional = base.fields.filter((f) => f.optional);
        const fmt = (list: FieldIR[]) => list.map((f) => `  ${jsPropKey(f.key)}: ${toIoTsExpr(f.type)},`).join("\n");
        if (optional.length === 0) {
          expr = `t.type({\n${fmt(required)}\n})`;
        } else if (required.length === 0) {
          expr = `t.partial({\n${fmt(optional)}\n})`;
        } else {
          expr = `t.intersection([\n  t.type({\n${indentLines(fmt(required), 2)}\n  }),\n  t.partial({\n${indentLines(fmt(optional), 2)}\n  }),\n])`;
        }
      }
      break;
    }
    case "union":
      expr = `t.union([${base.variants.map(toIoTsExpr).join(", ")}])`;
      break;
    default:
      expr = "t.unknown";
      break;
  }
  return nullable && t.kind !== "null" ? `t.union([${expr}, t.null])` : expr;
}

function generateIoTs(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  return `import * as t from "io-ts";\n\nexport const ${name} = ${toIoTsExpr(root)};\n\nexport type ${name}Type = t.TypeOf<typeof ${name}>;\n`;
}

// ---------------------------------------------------------------------------
// 14. Flow
// ---------------------------------------------------------------------------

function toFlowType(t: TypeIR): string {
  const { base, nullable } = splitNullable(t);
  let ft: string;
  switch (base.kind) {
    case "string":
      ft = "string";
      break;
    case "number":
      ft = "number";
      break;
    case "boolean":
      ft = "boolean";
      break;
    case "null":
      ft = "null";
      break;
    case "array":
      ft = `Array<${toFlowType(base.element)}>`;
      break;
    case "object":
      ft = base.fields.length === 0 ? "{ [key: string]: mixed }" : base.name;
      break;
    case "union":
      ft = base.variants.map(toFlowType).join(" | ");
      break;
    default:
      ft = "mixed";
      break;
  }
  return nullable && t.kind !== "null" ? `?${ft}` : ft;
}

function generateFlow(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const blocks = [...objects].reverse().map((obj) => {
    if (obj.fields.length === 0) return `export type ${obj.name} = { [key: string]: mixed };`;
    const props = obj.fields.map((f) => `  ${jsPropKey(f.key)}${f.optional ? "?" : ""}: ${toFlowType(f.type)},`);
    return `export type ${obj.name} = {\n${props.join("\n")}\n};`;
  });
  if (rootRef.kind !== "object") {
    blocks.unshift(`export type ${name} = ${toFlowType(rootRef)};`);
  }
  return `// @flow\n\n${blocks.join("\n\n")}\n`;
}

// ---------------------------------------------------------------------------
// 15. MobX-State-Tree
// ---------------------------------------------------------------------------

function toMstExpr(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let expr: string;
  switch (base.kind) {
    case "string":
      expr = "types.string";
      break;
    case "number":
      expr = "types.number";
      break;
    case "boolean":
      expr = "types.boolean";
      break;
    case "null":
      expr = "types.null";
      break;
    case "array":
      expr = `types.array(${toMstExpr(base.element, false)})`;
      break;
    case "object":
      expr = base.fields.length === 0 ? "types.map(types.frozen())" : base.name;
      break;
    case "union":
      expr = `types.union(${base.variants.map((v) => toMstExpr(v, false)).join(", ")})`;
      break;
    default:
      expr = "types.frozen()";
      break;
  }
  if (nullable && opt) return `types.maybeNull(${expr})`;
  if (nullable) return `types.maybeNull(${expr})`;
  if (opt) return `types.maybe(${expr})`;
  return expr;
}

function generateMst(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  const { rootRef, objects } = collectObjects(root, name);
  const blocks = objects.map((obj) => {
    const props = obj.fields.map((f) => `  ${jsPropKey(f.key)}: ${toMstExpr(f.type, f.optional)},`);
    return `export const ${obj.name} = types.model(${JSON.stringify(obj.name)}, {\n${props.join("\n")}\n});`;
  });
  if (rootRef.kind !== "object") {
    blocks.push(`export const ${name} = ${toMstExpr(rootRef, false)};`);
  }
  return `import { types } from "mobx-state-tree";\n\n${blocks.join("\n\n")}\n`;
}

// ---------------------------------------------------------------------------
// 16. Sarcastic
// ---------------------------------------------------------------------------

function toSarcasticExpr(t: TypeIR, opt: boolean): string {
  const { base, nullable } = splitNullable(t);
  let expr: string;
  switch (base.kind) {
    case "string":
      expr = "s.string";
      break;
    case "number":
      expr = "s.number";
      break;
    case "boolean":
      expr = "s.boolean";
      break;
    case "null":
      expr = "s.null";
      break;
    case "array":
      expr = `s.arrayOf(${toSarcasticExpr(base.element, false)})`;
      break;
    case "object":
      if (base.fields.length === 0) {
        expr = "s.objectOf(s.any)";
      } else {
        const rows = base.fields.map((f) => `  ${jsPropKey(f.key)}: ${toSarcasticExpr(f.type, f.optional)},`).join("\n");
        expr = `s.shape({\n${rows}\n})`;
      }
      break;
    case "union":
      expr = `s.either(${base.variants.map((v) => toSarcasticExpr(v, false)).join(", ")})`;
      break;
    default:
      expr = "s.any";
      break;
  }
  if (nullable || opt) expr = `s.maybe(${expr})`;
  return expr;
}

function generateSarcastic(root: TypeIR, rootName: string): string {
  const name = toPascalCase(rootName, "Root");
  return `import * as s from "sarcastic";\n\nexport const ${name}Shape = ${toSarcasticExpr(root, false)};\n`;
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function convertJsonToCode(
  jsonInput: string,
  target: JsonCodeTarget,
  options: JsonToCodeOptions = {},
): string {
  const parsed: unknown = JSON.parse(jsonInput);
  const rootName = toPascalCase(options.rootName?.trim() || "Root", "Root");
  const ir = ensureRootObject(parsed, rootName);

  switch (target) {
    case "zod":
      return generateZod(ir, rootName, options);
    case "go":
      return generateGo(ir, rootName, "json");
    case "go-bson":
      return generateGo(ir, rootName, "bson");
    case "rust-serde":
      return generateRustSerde(ir, rootName);
    case "java":
      return generateJava(ir, rootName);
    case "kotlin":
      return generateKotlin(ir, rootName);
    case "scala-case-class":
      return generateScala(ir, rootName);
    case "graphql":
      return generateGraphql(ir, rootName);
    case "bigquery":
      return generateBigQuery(ir);
    case "mysql":
      return generateMysql(ir, rootName);
    case "mongoose":
      return generateMongoose(ir, rootName);
    case "jsdoc":
      return generateJsDoc(ir, rootName);
    case "proptypes":
      return generatePropTypes(ir, rootName);
    case "io-ts":
      return generateIoTs(ir, rootName);
    case "flow":
      return generateFlow(ir, rootName);
    case "mobx-state-tree":
      return generateMst(ir, rootName);
    case "sarcastic":
      return generateSarcastic(ir, rootName);
  }
}
