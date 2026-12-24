import { parse } from "@babel/parser";

type AnyNode = Record<string, any>;

function isNode(v: unknown): v is AnyNode {
  return typeof v === "object" && v !== null && typeof (v as AnyNode).type === "string";
}

function keyName(key: AnyNode): string {
  if (key.type === "Identifier") return String(key.name);
  if (key.type === "StringLiteral") return String(key.value);
  if (key.type === "NumericLiteral") return String(key.value);
  return "prop";
}

function isJsIdent(k: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k);
}

function propKey(k: string): string {
  return isJsIdent(k) ? k : JSON.stringify(k);
}

function parseJsDocMeta(node: AnyNode): { description?: string; min?: number; max?: number; format?: string } {
  const comments: Array<{ value: string }> | undefined = node.leadingComments;
  if (!comments?.length) return {};
  const last = comments[comments.length - 1].value;
  if (!last.startsWith("*")) return {};
  const lines = last
    .split("\n")
    .map((l) => l.replace(/^\s*\*\s?/, "").trim())
    .filter(Boolean);
  const descLines: string[] = [];
  const meta: { description?: string; min?: number; max?: number; format?: string } = {};
  for (const line of lines) {
    if (line.startsWith("@")) {
      const mMin = line.match(/^@(?:min|minimum|minLength)\s+(-?\d+(?:\.\d+)?)/i);
      const mMax = line.match(/^@(?:max|maximum|maxLength)\s+(-?\d+(?:\.\d+)?)/i);
      const mFmt = line.match(/^@format\s+(\S+)/i);
      if (mMin) meta.min = Number(mMin[1]);
      else if (mMax) meta.max = Number(mMax[1]);
      else if (mFmt) meta.format = mFmt[1];
    } else {
      descLines.push(line);
    }
  }
  if (descLines.length) meta.description = descLines.join(" ");
  return meta;
}

interface CollectedDecls {
  interfaces: Map<string, AnyNode>;
  aliases: Map<string, AnyNode>;
  enums: Map<string, AnyNode>;
  order: string[];
  rootName: string;
}

function collectTsDecls(src: string): CollectedDecls {
  const ast = parse(src, {
    sourceType: "module",
    plugins: ["typescript", "jsx", "decorators-legacy"],
    attachComment: true,
    errorRecovery: true,
  });

  const interfaces = new Map<string, AnyNode>();
  const aliases = new Map<string, AnyNode>();
  const enums = new Map<string, AnyNode>();
  const order: string[] = [];

  const register = (stmt: AnyNode, leadingComments?: AnyNode[]) => {
    if (leadingComments && !stmt.leadingComments) {
      stmt.leadingComments = leadingComments;
    }
    if (stmt.type === "TSInterfaceDeclaration") {
      const name = String(stmt.id.name);
      interfaces.set(name, stmt);
      if (!order.includes(name)) order.push(name);
    } else if (stmt.type === "TSTypeAliasDeclaration") {
      const name = String(stmt.id.name);
      aliases.set(name, stmt);
      if (!order.includes(name)) order.push(name);
    } else if (stmt.type === "TSEnumDeclaration") {
      const name = String(stmt.id.name);
      enums.set(name, stmt);
      if (!order.includes(name)) order.push(name);
    }
  };

  for (const stmt of ast.program.body as AnyNode[]) {
    if (stmt.type === "ExportNamedDeclaration" && isNode(stmt.declaration)) {
      register(stmt.declaration, stmt.leadingComments);
    } else if (stmt.type === "ExportDefaultDeclaration" && isNode(stmt.declaration)) {
      register(stmt.declaration, stmt.leadingComments);
    } else {
      register(stmt);
    }
  }

  return {
    interfaces,
    aliases,
    enums,
    order,
    rootName: order[0] ?? "Root",
  };
}

function literalValue(node: AnyNode): unknown {
  if (node.type === "StringLiteral") return node.value;
  if (node.type === "NumericLiteral") return node.value;
  if (node.type === "BooleanLiteral") return node.value;
  if (node.type === "NullLiteral") return null;
  if (node.type === "UnaryExpression" && node.operator === "-" && node.argument?.type === "NumericLiteral") {
    return -node.argument.value;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// TypeScript -> JSON Schema
// ---------------------------------------------------------------------------

function tsTypeToJsonSchema(node: AnyNode, decls: CollectedDecls): Record<string, unknown> {
  if (!isNode(node)) return {};

  switch (node.type) {
    case "TSStringKeyword":
    case "TSTemplateLiteralType":
      return { type: "string" };
    case "TSNumberKeyword":
    case "TSBigIntKeyword":
      return { type: "number" };
    case "TSBooleanKeyword":
      return { type: "boolean" };
    case "TSNullKeyword":
      return { type: "null" };
    case "TSUndefinedKeyword":
    case "TSVoidKeyword":
      return { type: "null" };
    case "TSAnyKeyword":
    case "TSUnknownKeyword":
      return {};
    case "TSNeverKeyword":
      return { not: {} };
    case "TSObjectKeyword":
      return { type: "object" };
    case "TSLiteralType": {
      const val = literalValue(node.literal);
      return val !== undefined ? { const: val } : {};
    }
    case "TSParenthesizedType":
      return tsTypeToJsonSchema(node.typeAnnotation, decls);
    case "TSTypeOperator":
      return tsTypeToJsonSchema(node.typeAnnotation, decls);
    case "TSArrayType":
      return {
        type: "array",
        items: tsTypeToJsonSchema(node.elementType, decls),
      };
    case "TSTupleType": {
      const items = (node.elementTypes as AnyNode[]).map((el) => {
        const inner = el.type === "TSNamedTupleMember" ? el.elementType : el;
        return tsTypeToJsonSchema(inner, decls);
      });
      return {
        type: "array",
        prefixItems: items,
        minItems: items.length,
        maxItems: items.length,
      };
    }
    case "TSUnionType": {
      const parts = (node.types as AnyNode[]).filter((t) => t.type !== "TSUndefinedKeyword");
      const allLiterals = parts.every(
        (t) => t.type === "TSLiteralType" && literalValue(t.literal) !== undefined,
      );
      if (allLiterals && parts.length > 0) {
        return { enum: parts.map((t) => literalValue(t.literal)) };
      }
      const mapped = parts.map((t) => tsTypeToJsonSchema(t, decls));
      return mapped.length === 1 ? mapped[0] : { anyOf: mapped };
    }
    case "TSIntersectionType": {
      return {
        allOf: (node.types as AnyNode[]).map((t) => tsTypeToJsonSchema(t, decls)),
      };
    }
    case "TSTypeLiteral":
      return membersToJsonSchema(node.members as AnyNode[], decls);
    case "TSTypeReference": {
      const name =
        node.typeName.type === "Identifier"
          ? String(node.typeName.name)
          : String(node.typeName.right?.name ?? "Unknown");
      const args: AnyNode[] = node.typeArguments?.params ?? node.typeParameters?.params ?? [];

      if ((name === "Array" || name === "ReadonlyArray" || name === "Set") && args[0]) {
        return { type: "array", items: tsTypeToJsonSchema(args[0], decls) };
      }
      if (name === "Record" && args[1]) {
        return { type: "object", additionalProperties: tsTypeToJsonSchema(args[1], decls) };
      }
      if (name === "Date") {
        return { type: "string", format: "date-time" };
      }
      if (name === "Promise" && args[0]) {
        return tsTypeToJsonSchema(args[0], decls);
      }
      if (name === "Partial" && args[0]) {
        const inner = resolveObjectSchema(args[0], decls);
        if (inner) return { ...inner, required: [] };
      }
      if (name === "Required" && args[0]) {
        const inner = resolveObjectSchema(args[0], decls);
        if (inner && inner.properties) {
          return { ...inner, required: Object.keys(inner.properties as Record<string, unknown>) };
        }
      }
      if (name === "Readonly" && args[0]) {
        return tsTypeToJsonSchema(args[0], decls);
      }
      if (name === "Pick" && args[0] && args[1]) {
        const inner = resolveObjectSchema(args[0], decls);
        const picked = extractStringKeys(args[1]);
        if (inner && inner.properties && picked.length) {
          const props: Record<string, unknown> = {};
          for (const k of picked) {
            if (k in (inner.properties as Record<string, unknown>)) {
              props[k] = (inner.properties as Record<string, unknown>)[k];
            }
          }
          const req = Array.isArray(inner.required) ? inner.required.filter((r) => picked.includes(r)) : [];
          return { type: "object", properties: props, ...(req.length ? { required: req } : {}) };
        }
      }
      if (name === "Omit" && args[0] && args[1]) {
        const inner = resolveObjectSchema(args[0], decls);
        const omitted = extractStringKeys(args[1]);
        if (inner && inner.properties && omitted.length) {
          const props: Record<string, unknown> = { ...(inner.properties as Record<string, unknown>) };
          for (const k of omitted) delete props[k];
          const req = Array.isArray(inner.required) ? inner.required.filter((r) => !omitted.includes(r)) : [];
          return { type: "object", properties: props, ...(req.length ? { required: req } : {}) };
        }
      }
      if (decls.interfaces.has(name) || decls.aliases.has(name) || decls.enums.has(name)) {
        return { $ref: `#/$defs/${name}` };
      }
      return { $ref: `#/$defs/${name}` };
    }
    default:
      return {};
  }
}

function extractStringKeys(node: AnyNode): string[] {
  if (node.type === "TSLiteralType" && node.literal?.type === "StringLiteral") {
    return [String(node.literal.value)];
  }
  if (node.type === "TSUnionType") {
    return (node.types as AnyNode[]).flatMap(extractStringKeys);
  }
  return [];
}

function resolveObjectSchema(node: AnyNode, decls: CollectedDecls): Record<string, unknown> | null {
  if (node.type === "TSTypeLiteral") return membersToJsonSchema(node.members as AnyNode[], decls);
  if (node.type === "TSTypeReference" && node.typeName?.type === "Identifier") {
    const name = String(node.typeName.name);
    const iface = decls.interfaces.get(name);
    if (iface) return membersToJsonSchema(iface.body.body as AnyNode[], decls);
    const alias = decls.aliases.get(name);
    if (alias) return resolveObjectSchema(alias.typeAnnotation, decls);
  }
  return null;
}

function membersToJsonSchema(members: AnyNode[], decls: CollectedDecls): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  const required: string[] = [];
  let additionalProperties: unknown = undefined;

  for (const m of members) {
    if (m.type === "TSPropertySignature") {
      const k = keyName(m.key);
      const schema = m.typeAnnotation?.typeAnnotation
        ? tsTypeToJsonSchema(m.typeAnnotation.typeAnnotation, decls)
        : {};
      const meta = parseJsDocMeta(m);
      if (meta.description) schema.description = meta.description;
      if (meta.format) schema.format = meta.format;
      if (meta.min !== undefined) {
        schema[schema.type === "string" ? "minLength" : "minimum"] = meta.min;
      }
      if (meta.max !== undefined) {
        schema[schema.type === "string" ? "maxLength" : "maximum"] = meta.max;
      }
      properties[k] = schema;
      if (!m.optional) required.push(k);
    } else if (m.type === "TSIndexSignature") {
      additionalProperties = m.typeAnnotation?.typeAnnotation
        ? tsTypeToJsonSchema(m.typeAnnotation.typeAnnotation, decls)
        : true;
    }
  }

  const out: Record<string, unknown> = { type: "object", properties };
  if (required.length) out.required = required;
  if (additionalProperties !== undefined) out.additionalProperties = additionalProperties;
  return out;
}

function enumToJsonSchema(node: AnyNode): Record<string, unknown> {
  const members = (node.body?.members ?? node.members ?? []) as AnyNode[];
  const values: unknown[] = [];
  let numCounter = 0;
  for (const m of members) {
    if (m.initializer) {
      const val = literalValue(m.initializer);
      if (typeof val === "number") {
        values.push(val);
        numCounter = val + 1;
      } else if (val !== undefined) {
        values.push(val);
      } else {
        values.push(keyName(m.id));
      }
    } else {
      values.push(numCounter++);
    }
  }
  return { enum: values };
}

export function typescriptToJsonSchema(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const decls = collectTsDecls(trimmed);
  if (decls.order.length === 0) {
    throw new Error("No TypeScript interfaces, types, or enums found.");
  }

  const defs: Record<string, unknown> = {};
  for (const name of decls.order) {
    const iface = decls.interfaces.get(name);
    if (iface) {
      const schema = membersToJsonSchema(iface.body.body as AnyNode[], decls);
      const exts: AnyNode[] = iface.extends ?? [];
      const meta = parseJsDocMeta(iface);
      if (exts.length) {
        const refs = exts.map((e) => ({ $ref: `#/$defs/${e.expression.name}` }));
        defs[name] = { ...(meta.description ? { description: meta.description } : {}), allOf: [...refs, schema] };
      } else {
        defs[name] = { ...(meta.description ? { description: meta.description } : {}), ...schema };
      }
      continue;
    }
    const alias = decls.aliases.get(name);
    if (alias) {
      const meta = parseJsDocMeta(alias);
      defs[name] = {
        ...(meta.description ? { description: meta.description } : {}),
        ...tsTypeToJsonSchema(alias.typeAnnotation, decls),
      };
      continue;
    }
    const enm = decls.enums.get(name);
    if (enm) {
      defs[name] = enumToJsonSchema(enm);
    }
  }

  const root = defs[decls.rootName] as Record<string, unknown>;
  const { [decls.rootName]: _, ...otherDefs } = defs;
  const output: Record<string, unknown> = {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: decls.rootName,
    ...root,
    ...(Object.keys(otherDefs).length ? { $defs: otherDefs } : {}),
  };

  return JSON.stringify(output, null, 2) + "\n";
}

// ---------------------------------------------------------------------------
// TypeScript -> Zod
// ---------------------------------------------------------------------------

function tsTypeToZod(node: AnyNode, decls: CollectedDecls, indent = 0): string {
  if (!isNode(node)) return "z.unknown()";

  switch (node.type) {
    case "TSStringKeyword":
    case "TSTemplateLiteralType":
      return "z.string()";
    case "TSNumberKeyword":
      return "z.number()";
    case "TSBigIntKeyword":
      return "z.bigint()";
    case "TSBooleanKeyword":
      return "z.boolean()";
    case "TSNullKeyword":
      return "z.null()";
    case "TSUndefinedKeyword":
    case "TSVoidKeyword":
      return "z.undefined()";
    case "TSAnyKeyword":
      return "z.any()";
    case "TSUnknownKeyword":
      return "z.unknown()";
    case "TSNeverKeyword":
      return "z.never()";
    case "TSObjectKeyword":
      return "z.record(z.string(), z.unknown())";
    case "TSLiteralType": {
      const val = literalValue(node.literal);
      return val !== undefined ? `z.literal(${JSON.stringify(val)})` : "z.unknown()";
    }
    case "TSParenthesizedType":
      return tsTypeToZod(node.typeAnnotation, decls, indent);
    case "TSTypeOperator":
      return tsTypeToZod(node.typeAnnotation, decls, indent);
    case "TSArrayType":
      return `z.array(${tsTypeToZod(node.elementType, decls, indent)})`;
    case "TSTupleType": {
      const elems = (node.elementTypes as AnyNode[]).map((el) => {
        const inner = el.type === "TSNamedTupleMember" ? el.elementType : el;
        return tsTypeToZod(inner, decls, indent);
      });
      return `z.tuple([${elems.join(", ")}])`;
    }
    case "TSUnionType": {
      const rawTypes = node.types as AnyNode[];
      const hasNull = rawTypes.some((t) => t.type === "TSNullKeyword");
      const hasUndef = rawTypes.some((t) => t.type === "TSUndefinedKeyword");
      const core = rawTypes.filter((t) => t.type !== "TSNullKeyword" && t.type !== "TSUndefinedKeyword");
      if (core.length === 0) {
        return hasNull && hasUndef ? "z.null().optional()" : hasNull ? "z.null()" : "z.undefined()";
      }
      const allStrLits = core.every((t) => t.type === "TSLiteralType" && t.literal?.type === "StringLiteral");
      let expr: string;
      if (allStrLits && core.length > 1) {
        expr = `z.enum([${core.map((t) => JSON.stringify(t.literal.value)).join(", ")}])`;
      } else if (core.length === 1) {
        expr = tsTypeToZod(core[0], decls, indent);
      } else {
        expr = `z.union([${core.map((t) => tsTypeToZod(t, decls, indent)).join(", ")}])`;
      }
      if (hasNull) expr += ".nullable()";
      if (hasUndef) expr += ".optional()";
      return expr;
    }
    case "TSIntersectionType": {
      const parts = (node.types as AnyNode[]).map((t) => tsTypeToZod(t, decls, indent));
      return parts.reduce((acc, cur) => `${acc}.and(${cur})`);
    }
    case "TSTypeLiteral":
      return membersToZod(node.members as AnyNode[], decls, indent);
    case "TSTypeReference": {
      const name =
        node.typeName.type === "Identifier"
          ? String(node.typeName.name)
          : String(node.typeName.right?.name ?? "Unknown");
      const args: AnyNode[] = node.typeArguments?.params ?? node.typeParameters?.params ?? [];

      if ((name === "Array" || name === "ReadonlyArray") && args[0]) {
        return `z.array(${tsTypeToZod(args[0], decls, indent)})`;
      }
      if (name === "Set" && args[0]) {
        return `z.set(${tsTypeToZod(args[0], decls, indent)})`;
      }
      if (name === "Map" && args[0] && args[1]) {
        return `z.map(${tsTypeToZod(args[0], decls, indent)}, ${tsTypeToZod(args[1], decls, indent)})`;
      }
      if (name === "Record" && args[0] && args[1]) {
        return `z.record(${tsTypeToZod(args[0], decls, indent)}, ${tsTypeToZod(args[1], decls, indent)})`;
      }
      if (name === "Date") return "z.date()";
      if (name === "Promise" && args[0]) return `z.promise(${tsTypeToZod(args[0], decls, indent)})`;
      if (name === "Partial" && args[0]) return `${tsTypeToZod(args[0], decls, indent)}.partial()`;
      if (name === "Required" && args[0]) return `${tsTypeToZod(args[0], decls, indent)}.required()`;
      if (name === "Readonly" && args[0]) return `${tsTypeToZod(args[0], decls, indent)}.readonly()`;
      if (name === "Pick" && args[0] && args[1]) {
        const keys = extractStringKeys(args[1]);
        return `${tsTypeToZod(args[0], decls, indent)}.pick({ ${keys.map((k) => `${propKey(k)}: true`).join(", ")} })`;
      }
      if (name === "Omit" && args[0] && args[1]) {
        const keys = extractStringKeys(args[1]);
        return `${tsTypeToZod(args[0], decls, indent)}.omit({ ${keys.map((k) => `${propKey(k)}: true`).join(", ")} })`;
      }
      return `${name}Schema`;
    }
    default:
      return "z.unknown()";
  }
}

function membersToZod(members: AnyNode[], decls: CollectedDecls, indent: number): string {
  const props: string[] = [];
  let indexVal: string | null = null;
  const pad = "  ".repeat(indent + 1);
  const closePad = "  ".repeat(indent);

  for (const m of members) {
    if (m.type === "TSPropertySignature") {
      const k = keyName(m.key);
      let expr = m.typeAnnotation?.typeAnnotation
        ? tsTypeToZod(m.typeAnnotation.typeAnnotation, decls, indent + 1)
        : "z.unknown()";
      const meta = parseJsDocMeta(m);
      if (meta.format === "email") expr += ".email()";
      if (meta.format === "url" || meta.format === "uri") expr += ".url()";
      if (meta.format === "uuid") expr += ".uuid()";
      if (meta.min !== undefined) expr += `.min(${meta.min})`;
      if (meta.max !== undefined) expr += `.max(${meta.max})`;
      if (meta.description) expr += `.describe(${JSON.stringify(meta.description)})`;
      if (m.optional && !expr.endsWith(".optional()")) expr += ".optional()";
      props.push(`${pad}${propKey(k)}: ${expr},`);
    } else if (m.type === "TSIndexSignature") {
      indexVal = m.typeAnnotation?.typeAnnotation
        ? tsTypeToZod(m.typeAnnotation.typeAnnotation, decls, indent)
        : "z.unknown()";
    }
  }

  if (props.length === 0 && indexVal) {
    return `z.record(z.string(), ${indexVal})`;
  }
  const obj = `z.object({\n${props.join("\n")}\n${closePad}})`;
  return indexVal ? `${obj}.catchall(${indexVal})` : obj;
}

export function typescriptToZod(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const decls = collectTsDecls(trimmed);
  if (decls.order.length === 0) {
    throw new Error("No TypeScript interfaces, types, or enums found.");
  }

  const blocks: string[] = [`import { z } from "zod";`];
  for (const name of decls.order) {
    const iface = decls.interfaces.get(name);
    if (iface) {
      let expr = membersToZod(iface.body.body as AnyNode[], decls, 0);
      const exts: AnyNode[] = iface.extends ?? [];
      if (exts.length) {
        const base = `${exts[0].expression.name}Schema`;
        expr = `${base}.extend(${expr.slice("z.object(".length, -1)})`;
      }
      blocks.push(`export const ${name}Schema = ${expr};`);
      continue;
    }
    const alias = decls.aliases.get(name);
    if (alias) {
      const expr = tsTypeToZod(alias.typeAnnotation, decls, 0);
      blocks.push(`export const ${name}Schema = ${expr};`);
      continue;
    }
    const enm = decls.enums.get(name);
    if (enm) {
      blocks.push(`export const ${name}Schema = z.nativeEnum(${name});`);
    }
  }

  return blocks.join("\n\n") + "\n";
}
