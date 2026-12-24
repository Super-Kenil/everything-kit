import { toPascalCase, toSnakeCase } from "./json-to-code";

export const JSON_SCHEMA_TARGETS = ["typescript", "zod", "openapi", "protobuf"] as const;
export type JsonSchemaTarget = (typeof JSON_SCHEMA_TARGETS)[number];

export interface JsonSchemaTargetMeta {
  value: JsonSchemaTarget;
  label: string;
  ext: string;
  outputLabel: string;
}

export const JSON_SCHEMA_TARGET_META: Record<JsonSchemaTarget, JsonSchemaTargetMeta> = {
  typescript: { value: "typescript", label: "TypeScript", ext: "ts", outputLabel: "TypeScript" },
  zod: { value: "zod", label: "Zod Schema", ext: "ts", outputLabel: "Zod" },
  openapi: { value: "openapi", label: "OpenAPI 3.0", ext: "json", outputLabel: "OpenAPI Schema" },
  protobuf: { value: "protobuf", label: "Protobuf v3", ext: "proto", outputLabel: "Protobuf" },
};

type SchemaNode = Record<string, unknown>;

function isObj(v: unknown): v is SchemaNode {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function isJsIdent(key: string): boolean {
  return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key);
}

function propKey(key: string): string {
  return isJsIdent(key) ? key : JSON.stringify(key);
}

function refName(ref: string): string {
  const parts = ref.split("/");
  return toPascalCase(decodeURIComponent(parts[parts.length - 1] || "Ref"));
}

function getDefs(root: SchemaNode): Record<string, SchemaNode> {
  const out: Record<string, SchemaNode> = {};
  for (const key of ["$defs", "definitions"]) {
    const bucket = root[key];
    if (isObj(bucket)) {
      for (const [k, v] of Object.entries(bucket)) {
        if (isObj(v)) out[k] = v;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. JSON Schema -> TypeScript
// ---------------------------------------------------------------------------

function schemaToTs(node: SchemaNode, indent = 0): string {
  if (typeof node.$ref === "string") return refName(node.$ref);
  if ("const" in node) return JSON.stringify(node.const);
  if (Array.isArray(node.enum)) {
    return node.enum.map((v) => JSON.stringify(v)).join(" | ") || "never";
  }
  if (Array.isArray(node.allOf)) {
    return node.allOf.filter(isObj).map((s) => schemaToTs(s, indent)).join(" & ") || "unknown";
  }
  if (Array.isArray(node.anyOf)) {
    return node.anyOf.filter(isObj).map((s) => schemaToTs(s, indent)).join(" | ") || "unknown";
  }
  if (Array.isArray(node.oneOf)) {
    return node.oneOf.filter(isObj).map((s) => schemaToTs(s, indent)).join(" | ") || "unknown";
  }

  const rawType = node.type;
  if (Array.isArray(rawType)) {
    return rawType
      .map((t) => schemaToTs({ ...node, type: t }, indent))
      .join(" | ");
  }

  const type = typeof rawType === "string" ? rawType : isObj(node.properties) ? "object" : Array.isArray(node.items) || isObj(node.items) ? "array" : undefined;

  switch (type) {
    case "string":
      return "string";
    case "number":
    case "integer":
      return "number";
    case "boolean":
      return "boolean";
    case "null":
      return "null";
    case "array": {
      if (Array.isArray(node.items)) {
        const tuple = node.items.filter(isObj).map((s) => schemaToTs(s, indent));
        return `[${tuple.join(", ")}]`;
      }
      if (isObj(node.items)) {
        const inner = schemaToTs(node.items, indent);
        return /[|&]/.test(inner) ? `(${inner})[]` : `${inner}[]`;
      }
      return "unknown[]";
    }
    case "object": {
      const props = isObj(node.properties) ? node.properties : null;
      const required = new Set(Array.isArray(node.required) ? node.required.map(String) : []);
      if (!props || Object.keys(props).length === 0) {
        if (isObj(node.additionalProperties)) {
          return `Record<string, ${schemaToTs(node.additionalProperties, indent)}>`;
        }
        return "Record<string, unknown>";
      }
      const pad = "  ".repeat(indent + 1);
      const closePad = "  ".repeat(indent);
      const lines: string[] = [];
      for (const [k, v] of Object.entries(props)) {
        if (!isObj(v)) continue;
        if (typeof v.description === "string" && v.description.trim()) {
          lines.push(`${pad}/** ${v.description.trim().replace(/\*\//g, "*\\/")} */`);
        }
        const opt = required.has(k) ? "" : "?";
        lines.push(`${pad}${propKey(k)}${opt}: ${schemaToTs(v, indent + 1)};`);
      }
      return `{\n${lines.join("\n")}\n${closePad}}`;
    }
    default:
      return "unknown";
  }
}

function generateTsFromSchema(root: SchemaNode, rootName: string): string {
  const defs = getDefs(root);
  const blocks: string[] = [];
  for (const [k, v] of Object.entries(defs)) {
    const defName = toPascalCase(k);
    const expr = schemaToTs(v, 0);
    blocks.push(expr.startsWith("{") ? `export interface ${defName} ${expr}` : `export type ${defName} = ${expr};`);
  }
  const mainName = toPascalCase((typeof root.title === "string" && root.title.trim()) || rootName, "Root");
  const mainExpr = schemaToTs(root, 0);
  if (typeof root.description === "string" && root.description.trim()) {
    blocks.push(`/** ${root.description.trim().replace(/\*\//g, "*\\/")} */\n` + (mainExpr.startsWith("{") ? `export interface ${mainName} ${mainExpr}` : `export type ${mainName} = ${mainExpr};`));
  } else {
    blocks.push(mainExpr.startsWith("{") ? `export interface ${mainName} ${mainExpr}` : `export type ${mainName} = ${mainExpr};`);
  }
  return blocks.join("\n\n") + "\n";
}

// ---------------------------------------------------------------------------
// 2. JSON Schema -> Zod
// ---------------------------------------------------------------------------

function applyStringConstraints(expr: string, node: SchemaNode): string {
  let out = expr;
  switch (node.format) {
    case "email":
      out += ".email()";
      break;
    case "uri":
    case "url":
      out += ".url()";
      break;
    case "uuid":
      out += ".uuid()";
      break;
    case "date-time":
      out += ".datetime()";
      break;
    case "date":
      out += ".date()";
      break;
    case "ipv4":
    case "ipv6":
      out += `.ip({ version: "${node.format === "ipv4" ? "v4" : "v6"}" })`;
      break;
  }
  if (typeof node.minLength === "number") out += `.min(${node.minLength})`;
  if (typeof node.maxLength === "number") out += `.max(${node.maxLength})`;
  if (typeof node.pattern === "string") out += `.regex(new RegExp(${JSON.stringify(node.pattern)}))`;
  return out;
}

function applyNumberConstraints(expr: string, node: SchemaNode): string {
  let out = expr;
  if (node.type === "integer") out += ".int()";
  if (typeof node.minimum === "number") out += `.min(${node.minimum})`;
  if (typeof node.exclusiveMinimum === "number") out += `.gt(${node.exclusiveMinimum})`;
  if (typeof node.maximum === "number") out += `.max(${node.maximum})`;
  if (typeof node.exclusiveMaximum === "number") out += `.lt(${node.exclusiveMaximum})`;
  if (typeof node.multipleOf === "number") out += `.multipleOf(${node.multipleOf})`;
  return out;
}

function applyCommonZod(expr: string, node: SchemaNode): string {
  let out = expr;
  if (typeof node.description === "string" && node.description.trim()) {
    out += `.describe(${JSON.stringify(node.description.trim())})`;
  }
  if ("default" in node) {
    out += `.default(${JSON.stringify(node.default)})`;
  }
  return out;
}

function schemaToZod(node: SchemaNode, indent = 0): string {
  if (typeof node.$ref === "string") return `${refName(node.$ref)}Schema`;
  if ("const" in node) return applyCommonZod(`z.literal(${JSON.stringify(node.const)})`, node);
  if (Array.isArray(node.enum) && node.enum.length > 0) {
    if (node.enum.every((v) => typeof v === "string")) {
      return applyCommonZod(`z.enum([${node.enum.map((v) => JSON.stringify(v)).join(", ")}])`, node);
    }
    const literals = node.enum.map((v) => `z.literal(${JSON.stringify(v)})`);
    return applyCommonZod(literals.length === 1 ? literals[0] : `z.union([${literals.join(", ")}])`, node);
  }
  if (Array.isArray(node.allOf)) {
    const parts = node.allOf.filter(isObj).map((s) => schemaToZod(s, indent));
    return parts.reduce((acc, cur) => `${acc}.and(${cur})`) || "z.unknown()";
  }
  if (Array.isArray(node.anyOf) || Array.isArray(node.oneOf)) {
    const raw = Array.isArray(node.anyOf) ? node.anyOf : (node.oneOf as unknown[]);
    const list = raw.filter(isObj);
    if (list.length === 1) return schemaToZod(list[0], indent);
    return applyCommonZod(`z.union([${list.map((s) => schemaToZod(s, indent)).join(", ")}])`, node);
  }
  if (Array.isArray(node.type)) {
    const types = node.type.filter((t): t is string => typeof t === "string");
    const nullable = types.includes("null");
    const rest = types.filter((t) => t !== "null");
    let expr =
      rest.length === 0
        ? "z.null()"
        : rest.length === 1
          ? schemaToZod({ ...node, type: rest[0] }, indent)
          : `z.union([${rest.map((t) => schemaToZod({ ...node, type: t }, indent)).join(", ")}])`;
    if (nullable && rest.length > 0) expr += ".nullable()";
    return expr;
  }

  const type = typeof node.type === "string" ? node.type : isObj(node.properties) ? "object" : isObj(node.items) || Array.isArray(node.items) ? "array" : undefined;

  switch (type) {
    case "string":
      return applyCommonZod(applyStringConstraints("z.string()", node), node);
    case "number":
    case "integer":
      return applyCommonZod(applyNumberConstraints("z.number()", node), node);
    case "boolean":
      return applyCommonZod("z.boolean()", node);
    case "null":
      return applyCommonZod("z.null()", node);
    case "array": {
      if (Array.isArray(node.items)) {
        const elems = node.items.filter(isObj).map((s) => schemaToZod(s, indent));
        return applyCommonZod(`z.tuple([${elems.join(", ")}])`, node);
      }
      let expr = isObj(node.items) ? `z.array(${schemaToZod(node.items, indent)})` : "z.array(z.unknown())";
      if (typeof node.minItems === "number") expr += `.min(${node.minItems})`;
      if (typeof node.maxItems === "number") expr += `.max(${node.maxItems})`;
      return applyCommonZod(expr, node);
    }
    case "object": {
      const props = isObj(node.properties) ? node.properties : null;
      const required = new Set(Array.isArray(node.required) ? node.required.map(String) : []);
      if (!props || Object.keys(props).length === 0) {
        if (isObj(node.additionalProperties)) {
          return applyCommonZod(`z.record(z.string(), ${schemaToZod(node.additionalProperties, indent)})`, node);
        }
        return applyCommonZod("z.record(z.string(), z.unknown())", node);
      }
      const pad = "  ".repeat(indent + 1);
      const closePad = "  ".repeat(indent);
      const lines = Object.entries(props)
        .filter((entry): entry is [string, SchemaNode] => isObj(entry[1]))
        .map(([k, v]) => {
          const inner = schemaToZod(v, indent + 1);
          return `${pad}${propKey(k)}: ${inner}${required.has(k) ? "" : ".optional()"},`;
        });
      let expr = `z.object({\n${lines.join("\n")}\n${closePad}})`;
      if (node.additionalProperties === false) expr += ".strict()";
      return applyCommonZod(expr, node);
    }
    default:
      return applyCommonZod("z.unknown()", node);
  }
}

function generateZodFromSchema(root: SchemaNode, rootName: string): string {
  const defs = getDefs(root);
  const blocks: string[] = [];
  for (const [k, v] of Object.entries(defs)) {
    const defName = toPascalCase(k);
    blocks.push(`export const ${defName}Schema = ${schemaToZod(v, 0)};\nexport type ${defName} = z.infer<typeof ${defName}Schema>;`);
  }
  const mainName = toPascalCase((typeof root.title === "string" && root.title.trim()) || rootName, "Root");
  blocks.push(`export const ${mainName}Schema = ${schemaToZod(root, 0)};\nexport type ${mainName} = z.infer<typeof ${mainName}Schema>;`);
  return `import { z } from "zod";\n\n${blocks.join("\n\n")}\n`;
}

// ---------------------------------------------------------------------------
// 3. JSON Schema -> OpenAPI 3.0 Schema
// ---------------------------------------------------------------------------

const STRIPPED_OPENAPI_KEYS = new Set([
  "$schema",
  "$id",
  "$comment",
  "$defs",
  "definitions",
  "additionalItems",
  "const",
  "examples",
  "propertyNames",
  "patternProperties",
]);

function transformNodeToOpenApi(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(transformNodeToOpenApi);
  if (!isObj(val)) return val;

  const out: SchemaNode = {};
  for (const [k, v] of Object.entries(val)) {
    if (STRIPPED_OPENAPI_KEYS.has(k)) continue;
    if (k === "$ref" && typeof v === "string") {
      out.$ref = v.replace(/^#\/(\$defs|definitions)\//, "#/components/schemas/");
      continue;
    }
    if (k === "type" && Array.isArray(v)) {
      const types = v.filter((t): t is string => typeof t === "string");
      const hasNull = types.includes("null");
      const nonNull = types.filter((t) => t !== "null");
      if (nonNull.length === 1) {
        out.type = nonNull[0];
        if (hasNull) out.nullable = true;
      } else if (nonNull.length > 1) {
        out.anyOf = nonNull.map((t) => ({ type: t }));
        if (hasNull) out.nullable = true;
      } else if (hasNull) {
        out.nullable = true;
      }
      continue;
    }
    if (k === "exclusiveMinimum" && typeof v === "number") {
      out.minimum = v;
      out.exclusiveMinimum = true;
      continue;
    }
    if (k === "exclusiveMaximum" && typeof v === "number") {
      out.maximum = v;
      out.exclusiveMaximum = true;
      continue;
    }
    if (k === "examples" && Array.isArray(v) && v.length > 0 && !("example" in val)) {
      out.example = v[0];
      continue;
    }
    out[k] = transformNodeToOpenApi(v);
  }
  if ("const" in val) {
    out.enum = [val.const];
  }
  if (Array.isArray(val.examples) && val.examples.length > 0 && !("example" in out)) {
    out.example = val.examples[0];
  }
  return out;
}

function generateOpenApiFromSchema(root: SchemaNode, rootName: string): string {
  const defs = getDefs(root);
  const mainName = toPascalCase((typeof root.title === "string" && root.title.trim()) || rootName, "Root");
  const schemas: Record<string, unknown> = {
    [mainName]: transformNodeToOpenApi(root),
  };
  for (const [k, v] of Object.entries(defs)) {
    schemas[toPascalCase(k)] = transformNodeToOpenApi(v);
  }
  const doc = {
    openapi: "3.0.3",
    info: {
      title: `${mainName} API`,
      version: "1.0.0",
    },
    paths: {},
    components: {
      schemas,
    },
  };
  return JSON.stringify(doc, null, 2) + "\n";
}

// ---------------------------------------------------------------------------
// 4. JSON Schema -> Protobuf v3
// ---------------------------------------------------------------------------

function generateProtobufFromSchema(root: SchemaNode, rootName: string): string {
  const messages: string[] = [];
  const emitted = new Set<string>();

  const toProtoFieldType = (node: SchemaNode, hint: string): { type: string; repeated: boolean } => {
    if (typeof node.$ref === "string") return { type: refName(node.$ref), repeated: false };
    const rawType = Array.isArray(node.type)
      ? (node.type.find((t) => t !== "null") as string | undefined)
      : typeof node.type === "string"
        ? node.type
        : isObj(node.properties)
          ? "object"
          : isObj(node.items)
            ? "array"
            : undefined;

    if (rawType === "array") {
      if (isObj(node.items)) {
        const inner = toProtoFieldType(node.items, `${hint}Item`);
        return { type: inner.type, repeated: true };
      }
      return { type: "string", repeated: true };
    }
    if (rawType === "object") {
      if (isObj(node.properties) && Object.keys(node.properties).length > 0) {
        const msgName = toPascalCase(hint);
        emitMessage(msgName, node);
        return { type: msgName, repeated: false };
      }
      if (isObj(node.additionalProperties)) {
        const valType = toProtoFieldType(node.additionalProperties, `${hint}Value`);
        return { type: `map<string, ${valType.type}>`, repeated: false };
      }
      return { type: "map<string, string>", repeated: false };
    }
    if (rawType === "integer") return { type: "int64", repeated: false };
    if (rawType === "number") return { type: "double", repeated: false };
    if (rawType === "boolean") return { type: "bool", repeated: false };
    return { type: "string", repeated: false };
  };

  const emitMessage = (name: string, schema: SchemaNode) => {
    if (emitted.has(name)) return;
    emitted.add(name);
    const props = isObj(schema.properties) ? schema.properties : {};
    const required = new Set(Array.isArray(schema.required) ? schema.required.map(String) : []);
    const lines: string[] = [];
    let tag = 1;
    for (const [k, v] of Object.entries(props)) {
      if (!isObj(v)) continue;
      const { type, repeated } = toProtoFieldType(v, toPascalCase(k));
      const isMap = type.startsWith("map<");
      const qualifier = repeated ? "repeated " : !isMap && !required.has(k) ? "optional " : "";
      lines.push(`  ${qualifier}${type} ${toSnakeCase(k)} = ${tag++};`);
    }
    messages.push(lines.length ? `message ${name} {\n${lines.join("\n")}\n}` : `message ${name} {}`);
  };

  const defs = getDefs(root);
  for (const [k, v] of Object.entries(defs)) {
    emitMessage(toPascalCase(k), v);
  }
  const mainName = toPascalCase((typeof root.title === "string" && root.title.trim()) || rootName, "Root");
  emitMessage(mainName, root);

  return `syntax = "proto3";\n\npackage generated;\n\n${messages.join("\n\n")}\n`;
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function convertJsonSchema(
  schemaInput: string,
  target: JsonSchemaTarget,
  options: { rootName?: string } = {},
): string {
  const parsed: unknown = JSON.parse(schemaInput);
  if (!isObj(parsed)) {
    throw new Error("JSON Schema root must be a JSON object.");
  }
  const rootName = toPascalCase(options.rootName?.trim() || "Root", "Root");

  switch (target) {
    case "typescript":
      return generateTsFromSchema(parsed, rootName);
    case "zod":
      return generateZodFromSchema(parsed, rootName);
    case "openapi":
      return generateOpenApiFromSchema(parsed, rootName);
    case "protobuf":
      return generateProtobufFromSchema(parsed, rootName);
  }
}
