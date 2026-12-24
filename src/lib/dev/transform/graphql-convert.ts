import {
  Kind,
  buildSchema,
  introspectionFromSchema,
  parse,
  print,
  type DefinitionNode,
  type DirectiveNode,
  type DocumentNode,
  type EnumTypeDefinitionNode,
  type FieldDefinitionNode,
  type InputObjectTypeDefinitionNode,
  type InputValueDefinitionNode,
  type InterfaceTypeDefinitionNode,
  type ObjectTypeDefinitionNode,
  type OperationDefinitionNode,
  type ScalarTypeDefinitionNode,
  type TypeNode,
  type UnionTypeDefinitionNode,
} from "graphql";

export const GRAPHQL_TARGETS = [
  "typescript",
  "flow",
  "java",
  "introspection-json",
  "schema-ast",
  "resolvers-signature",
  "fragment-matcher",
  "components",
  "typescript-mongodb",
] as const;

export type GraphqlTarget = (typeof GRAPHQL_TARGETS)[number];

export interface GraphqlTargetMeta {
  value: GraphqlTarget;
  label: string;
  ext: string;
  outputLabel: string;
}

export const GRAPHQL_TARGET_META: Record<GraphqlTarget, GraphqlTargetMeta> = {
  typescript: { value: "typescript", label: "TypeScript", ext: "ts", outputLabel: "TypeScript" },
  flow: { value: "flow", label: "Flow", ext: "js", outputLabel: "Flow" },
  java: { value: "java", label: "Java", ext: "java", outputLabel: "Java" },
  "introspection-json": { value: "introspection-json", label: "Introspection JSON", ext: "json", outputLabel: "Introspection JSON" },
  "schema-ast": { value: "schema-ast", label: "Schema AST", ext: "json", outputLabel: "Schema AST" },
  "resolvers-signature": { value: "resolvers-signature", label: "Resolvers Signature", ext: "ts", outputLabel: "Resolvers TS" },
  "fragment-matcher": { value: "fragment-matcher", label: "Fragment Matcher", ext: "json", outputLabel: "Fragment Matcher" },
  components: { value: "components", label: "Components (React)", ext: "tsx", outputLabel: "React Hooks / TSX" },
  "typescript-mongodb": { value: "typescript-mongodb", label: "TypeScript MongoDB", ext: "ts", outputLabel: "TS MongoDB" },
};

export interface GraphqlConvertOptions {
  stripLoc?: boolean;
  contextType?: string;
}

const TS_SCALARS: Record<string, string> = {
  ID: "string",
  String: "string",
  Boolean: "boolean",
  Int: "number",
  Float: "number",
  DateTime: "string",
  Date: "string",
  JSON: "Record<string, unknown>",
  Upload: "File",
};

const FLOW_SCALARS: Record<string, string> = {
  ID: "string",
  String: "string",
  Boolean: "boolean",
  Int: "number",
  Float: "number",
  DateTime: "string",
  Date: "string",
  JSON: "{ [key: string]: mixed }",
};

const JAVA_SCALARS: Record<string, string> = {
  ID: "String",
  String: "String",
  Boolean: "Boolean",
  Int: "Integer",
  Float: "Double",
  DateTime: "String",
  Date: "String",
  JSON: "Object",
};

function pascal(raw: string): string {
  return raw
    .replace(/(^|[^A-Za-z0-9]+)([A-Za-z0-9])/g, (_, __, ch: string) => ch.toUpperCase())
    .replace(/^[^A-Za-z_]/, "_$&") || "Item";
}

function docComment(node: { description?: { value: string } }, indent = ""): string {
  const desc = node.description?.value.trim();
  if (!desc) return "";
  return `${indent}/** ${desc.replace(/\*\//g, "*\\/")} */\n`;
}

function isNamed(t: TypeNode): string {
  if (t.kind === Kind.NON_NULL_TYPE) return isNamed(t.type);
  if (t.kind === Kind.LIST_TYPE) return isNamed(t.type);
  return t.name.value;
}

function toTsType(t: TypeNode, scalarPrefix = "", nonNull = false): string {
  if (t.kind === Kind.NON_NULL_TYPE) return toTsType(t.type, scalarPrefix, true);
  let inner: string;
  if (t.kind === Kind.LIST_TYPE) {
    inner = `Array<${toTsType(t.type, scalarPrefix)}>`;
  } else {
    const name = t.name.value;
    inner = name in TS_SCALARS ? `${scalarPrefix}${name}` : name;
  }
  return nonNull ? inner : `Maybe<${inner}>`;
}

function toFlowType(t: TypeNode, nonNull = false): string {
  if (t.kind === Kind.NON_NULL_TYPE) return toFlowType(t.type, true);
  let inner: string;
  if (t.kind === Kind.LIST_TYPE) {
    inner = `$ReadOnlyArray<${toFlowType(t.type)}>`;
  } else {
    inner = t.name.value;
  }
  return nonNull ? inner : `Maybe<${inner}>`;
}

function toJavaType(t: TypeNode): string {
  if (t.kind === Kind.NON_NULL_TYPE) return toJavaType(t.type);
  if (t.kind === Kind.LIST_TYPE) return `List<${toJavaType(t.type)}>`;
  return JAVA_SCALARS[t.name.value] ?? t.name.value;
}

function hasDirective(node: { directives?: readonly DirectiveNode[] }, name: string): DirectiveNode | undefined {
  return node.directives?.find((d) => d.name.value === name);
}

function partitionDefinitions(doc: DocumentNode) {
  const scalars: ScalarTypeDefinitionNode[] = [];
  const enums: EnumTypeDefinitionNode[] = [];
  const unions: UnionTypeDefinitionNode[] = [];
  const interfaces: InterfaceTypeDefinitionNode[] = [];
  const objects: ObjectTypeDefinitionNode[] = [];
  const inputs: InputObjectTypeDefinitionNode[] = [];
  const operations: OperationDefinitionNode[] = [];

  for (const def of doc.definitions as readonly DefinitionNode[]) {
    switch (def.kind) {
      case Kind.SCALAR_TYPE_DEFINITION: scalars.push(def); break;
      case Kind.ENUM_TYPE_DEFINITION: enums.push(def); break;
      case Kind.UNION_TYPE_DEFINITION: unions.push(def); break;
      case Kind.INTERFACE_TYPE_DEFINITION: interfaces.push(def); break;
      case Kind.OBJECT_TYPE_DEFINITION: objects.push(def); break;
      case Kind.INPUT_OBJECT_TYPE_DEFINITION: inputs.push(def); break;
      case Kind.OPERATION_DEFINITION: operations.push(def); break;
    }
  }
  return { scalars, enums, unions, interfaces, objects, inputs, operations };
}

function formatTsArgs(args: readonly InputValueDefinitionNode[] | undefined, typeName: string, fieldName: string): string | null {
  if (!args || args.length === 0) return null;
  const rows = args.map((a) => {
    const opt = a.type.kind === Kind.NON_NULL_TYPE ? "" : "?";
    return `  ${a.name.value}${opt}: ${renderTsScalarType(a.type)};`;
  });
  return `export type ${pascal(typeName)}${pascal(fieldName)}Args = {\n${rows.join("\n")}\n};`;
}

function renderTsScalarType(t: TypeNode, nonNull = false): string {
  if (t.kind === Kind.NON_NULL_TYPE) return renderTsScalarType(t.type, true);
  let inner: string;
  if (t.kind === Kind.LIST_TYPE) {
    inner = `Array<${renderTsScalarType(t.type)}>`;
  } else {
    const name = t.name.value;
    inner = name in TS_SCALARS ? `Scalars['${name}']` : name;
  }
  return nonNull ? inner : `Maybe<${inner}>`;
}

function collectUsedScalars(doc: DocumentNode, definedScalars: ScalarTypeDefinitionNode[]): string[] {
  const used = new Set<string>(["ID", "String", "Boolean", "Int", "Float"]);
  for (const s of definedScalars) used.add(s.name.value);
  const scanType = (t: TypeNode) => {
    const n = isNamed(t);
    if (n in TS_SCALARS) used.add(n);
  };
  for (const def of doc.definitions) {
    if (def.kind === Kind.OBJECT_TYPE_DEFINITION || def.kind === Kind.INTERFACE_TYPE_DEFINITION) {
      for (const f of def.fields ?? []) {
        scanType(f.type);
        for (const a of f.arguments ?? []) scanType(a.type);
      }
    } else if (def.kind === Kind.INPUT_OBJECT_TYPE_DEFINITION) {
      for (const f of def.fields ?? []) scanType(f.type);
    } else if (def.kind === Kind.OPERATION_DEFINITION) {
      for (const v of def.variableDefinitions ?? []) scanType(v.type);
    }
  }
  return [...used];
}

function generateTypeScript(doc: DocumentNode): string {
  const { scalars, enums, unions, interfaces, objects, inputs } = partitionDefinitions(doc);
  const usedScalars = collectUsedScalars(doc, scalars);
  const parts: string[] = [
    `export type Maybe<T> = T | null;`,
    `export type Scalars = {\n${usedScalars.map((s) => `  ${s}: ${TS_SCALARS[s] ?? "unknown"};`).join("\n")}\n};`,
  ];

  for (const e of enums) {
    const vals = (e.values ?? []).map((v) => `  ${v.name.value} = ${JSON.stringify(v.name.value)},`).join("\n");
    parts.push(`${docComment(e)}export enum ${e.name.value} {\n${vals}\n}`);
  }
  for (const u of unions) {
    const types = (u.types ?? []).map((t) => t.name.value).join(" | ") || "never";
    parts.push(`${docComment(u)}export type ${u.name.value} = ${types};`);
  }
  for (const iface of interfaces) {
    const fields = (iface.fields ?? []).map((f) => {
      const opt = f.type.kind === Kind.NON_NULL_TYPE ? "" : "?";
      return `${docComment(f, "  ")}  ${f.name.value}${opt}: ${renderTsScalarType(f.type)};`;
    });
    parts.push(`${docComment(iface)}export interface ${iface.name.value} {\n${fields.join("\n")}\n}`);
  }
  const argTypes: string[] = [];
  for (const obj of objects) {
    const ext = (obj.interfaces ?? []).map((i) => i.name.value);
    const header = ext.length ? `export type ${obj.name.value} = ${ext.join(" & ")} & {` : `export type ${obj.name.value} = {`;
    const fields: string[] = [`  __typename?: ${JSON.stringify(obj.name.value)};`];
    for (const f of obj.fields ?? []) {
      const opt = f.type.kind === Kind.NON_NULL_TYPE ? "" : "?";
      fields.push(`${docComment(f, "  ")}  ${f.name.value}${opt}: ${renderTsScalarType(f.type)};`);
      const argType = formatTsArgs(f.arguments, obj.name.value, f.name.value);
      if (argType) argTypes.push(argType);
    }
    parts.push(`${docComment(obj)}${header}\n${fields.join("\n")}\n};`);
  }
  for (const inp of inputs) {
    const fields = (inp.fields ?? []).map((f) => {
      const opt = f.type.kind === Kind.NON_NULL_TYPE ? "" : "?";
      return `${docComment(f, "  ")}  ${f.name.value}${opt}: ${renderTsScalarType(f.type)};`;
    });
    parts.push(`${docComment(inp)}export type ${inp.name.value} = {\n${fields.join("\n")}\n};`);
  }
  parts.push(...argTypes);
  return parts.join("\n\n") + "\n";
}

function generateFlow(doc: DocumentNode): string {
  const { scalars, enums, unions, interfaces, objects, inputs } = partitionDefinitions(doc);
  const usedScalars = collectUsedScalars(doc, scalars);
  const parts: string[] = [
    "// @flow",
    "export type Maybe<T> = ?T;",
    ...usedScalars.map((s) => `export type ${s} = ${FLOW_SCALARS[s] ?? "mixed"};`),
  ];

  for (const e of enums) {
    const vals = (e.values ?? []).map((v) => JSON.stringify(v.name.value)).join(" | ") || "empty";
    parts.push(`${docComment(e)}export type ${e.name.value} = ${vals};`);
  }
  for (const u of unions) {
    const vals = (u.types ?? []).map((t) => t.name.value).join(" | ") || "empty";
    parts.push(`${docComment(u)}export type ${u.name.value} = ${vals};`);
  }
  for (const iface of interfaces) {
    const fields = (iface.fields ?? []).map((f) => `  ${f.name.value}: ${toFlowType(f.type)},`);
    parts.push(`${docComment(iface)}export type ${iface.name.value} = {\n${fields.join("\n")}\n};`);
  }
  for (const obj of objects) {
    const fields: string[] = [`  __typename?: ${JSON.stringify(obj.name.value)},`];
    for (const f of obj.fields ?? []) {
      fields.push(`${docComment(f, "  ")}  ${f.name.value}: ${toFlowType(f.type)},`);
    }
    parts.push(`${docComment(obj)}export type ${obj.name.value} = {|\n${fields.join("\n")}\n|};`);
  }
  for (const inp of inputs) {
    const fields = (inp.fields ?? []).map((f) => `  ${f.name.value}: ${toFlowType(f.type)},`);
    parts.push(`${docComment(inp)}export type ${inp.name.value} = {|\n${fields.join("\n")}\n|};`);
  }
  return parts.join("\n\n") + "\n";
}

function generateJava(doc: DocumentNode): string {
  const { enums, unions, interfaces, objects, inputs } = partitionDefinitions(doc);
  const parts: string[] = ["import java.util.List;"];

  for (const e of enums) {
    const vals = (e.values ?? []).map((v) => `  ${v.name.value}`).join(",\n");
    parts.push(`${docComment(e)}public enum ${e.name.value} {\n${vals}\n}`);
  }
  for (const u of unions) {
    const permits = (u.types ?? []).map((t) => t.name.value).join(", ");
    parts.push(`${docComment(u)}public sealed interface ${u.name.value}${permits ? ` permits ${permits}` : ""} {}`);
  }
  for (const iface of interfaces) {
    const methods = (iface.fields ?? []).map((f) => `  ${toJavaType(f.type)} get${pascal(f.name.value)}();`);
    parts.push(`${docComment(iface)}public interface ${iface.name.value} {\n${methods.join("\n")}\n}`);
  }
  for (const obj of [...objects, ...inputs]) {
    const impls = obj.kind === Kind.OBJECT_TYPE_DEFINITION ? (obj.interfaces ?? []).map((i) => i.name.value) : [];
    const fields = (obj.fields ?? []).map((f) => `  private ${toJavaType(f.type)} ${f.name.value};`);
    const getters = (obj.fields ?? []).map((f) => {
      const jt = toJavaType(f.type);
      const pn = pascal(f.name.value);
      return `  public ${jt} get${pn}() { return ${f.name.value}; }\n  public void set${pn}(${jt} ${f.name.value}) { this.${f.name.value} = ${f.name.value}; }`;
    });
    const implClause = impls.length ? ` implements ${impls.join(", ")}` : "";
    parts.push(`${docComment(obj)}public class ${obj.name.value}${implClause} {\n${fields.join("\n")}\n\n${getters.join("\n")}\n}`);
  }
  return parts.join("\n\n") + "\n";
}

function stripAstLoc(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripAstLoc);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === "loc" || k === "block") continue;
      out[k] = stripAstLoc(v);
    }
    return out;
  }
  return value;
}

function generateIntrospection(sdl: string): string {
  // GraphQL introspection requires a Query root type; append a dummy Query only if none exists.
  const doc = parse(sdl);
  const hasQuery = doc.definitions.some(
    (d) => d.kind === Kind.OBJECT_TYPE_DEFINITION && d.name.value === "Query",
  );
  const hasSchema = doc.definitions.some((d) => d.kind === Kind.SCHEMA_DEFINITION);
  const finalSdl = hasQuery || hasSchema ? sdl : `${sdl}\n\ntype Query { _empty: Boolean }`;
  const schema = buildSchema(finalSdl, { assumeValidSDL: true });
  return JSON.stringify(introspectionFromSchema(schema), null, 2) + "\n";
}

function generateResolversSignature(doc: DocumentNode, contextType: string): string {
  const baseTs = generateTypeScript(doc);
  const { objects, unions, interfaces } = partitionDefinitions(doc);
  const resolverParts: string[] = [
    `export type ResolverFn<TResult, TParent, TContext, TArgs = Record<string, never>> = (`,
    `  parent: TParent,`,
    `  args: TArgs,`,
    `  context: TContext,`,
    `  info: unknown,`,
    `) => Promise<TResult> | TResult;\n`,
  ];

  const mapEntries: string[] = [];
  for (const obj of objects) {
    const rName = `${obj.name.value}Resolvers`;
    const isRoot = ["Query", "Mutation", "Subscription"].includes(obj.name.value);
    const parent = isRoot ? "{}" : obj.name.value;
    const fields = (obj.fields ?? []).map((f: FieldDefinitionNode) => {
      const hasArgs = (f.arguments ?? []).length > 0;
      const argsRef = hasArgs ? `${pascal(obj.name.value)}${pascal(f.name.value)}Args` : "Record<string, never>";
      return `  ${f.name.value}?: ResolverFn<${renderTsScalarType(f.type)}, ParentType, ContextType, ${argsRef}>;`;
    });
    resolverParts.push(
      `export type ${rName}<ContextType = ${contextType}, ParentType = ${parent}> = {\n${fields.join("\n")}\n};\n`,
    );
    mapEntries.push(`  ${obj.name.value}?: ${rName}<ContextType>;`);
  }

  for (const u of unions) {
    resolverParts.push(
      `export type ${u.name.value}Resolvers<ContextType = ${contextType}, ParentType = ${u.name.value}> = {\n  __resolveType?: (obj: ParentType, context: ContextType, info: unknown) => string | null;\n};\n`,
    );
    mapEntries.push(`  ${u.name.value}?: ${u.name.value}Resolvers<ContextType>;`);
  }
  for (const iface of interfaces) {
    resolverParts.push(
      `export type ${iface.name.value}Resolvers<ContextType = ${contextType}, ParentType = ${iface.name.value}> = {\n  __resolveType?: (obj: ParentType, context: ContextType, info: unknown) => string | null;\n};\n`,
    );
    mapEntries.push(`  ${iface.name.value}?: ${iface.name.value}Resolvers<ContextType>;`);
  }

  resolverParts.push(`export type Resolvers<ContextType = ${contextType}> = {\n${mapEntries.join("\n")}\n};`);
  return `${baseTs}\n${resolverParts.join("\n")}\n`;
}

function generateFragmentMatcher(doc: DocumentNode): string {
  const { unions, interfaces, objects } = partitionDefinitions(doc);
  const possibleTypes: Record<string, string[]> = {};
  for (const u of unions) {
    possibleTypes[u.name.value] = (u.types ?? []).map((t) => t.name.value);
  }
  for (const iface of interfaces) {
    const impls = objects
      .filter((o) => (o.interfaces ?? []).some((i) => i.name.value === iface.name.value))
      .map((o) => o.name.value);
    possibleTypes[iface.name.value] = impls;
  }
  return JSON.stringify({ possibleTypes }, null, 2) + "\n";
}

function generateComponents(doc: DocumentNode): string {
  const { operations, objects } = partitionDefinitions(doc);
  const lines: string[] = [
    `import { gql, useQuery, useMutation, useSubscription } from "@apollo/client";`,
    "",
  ];

  if (operations.length > 0) {
    for (let i = 0; i < operations.length; i++) {
      const op = operations[i];
      const opName = pascal(op.name?.value || `${op.operation}${i + 1}`);
      const docConst = `${opName}Document`;
      const hookFn =
        op.operation === "mutation"
          ? "useMutation"
          : op.operation === "subscription"
            ? "useSubscription"
            : "useQuery";
      const hookName = `use${opName}${pascal(op.operation)}`;
      const varsType =
        (op.variableDefinitions ?? []).length > 0
          ? `{\n${(op.variableDefinitions ?? [])
              .map((v) => `  ${v.variable.name.value}${v.type.kind === Kind.NON_NULL_TYPE ? "" : "?"}: ${toTsType(v.type).replace(/Maybe<(.+)>/, "$1 | null")};`)
              .join("\n")}\n}`
          : "Record<string, never>";

      lines.push(
        `export type ${opName}Variables = ${varsType};`,
        `export type ${opName}Data = Record<string, unknown>;`,
        "",
        `export const ${docConst} = gql\`\n${print(op)
          .split("\n")
          .map((l) => `  ${l}`)
          .join("\n")}\n\`;`,
        "",
        `export function ${hookName}(variables?: ${opName}Variables) {`,
        `  return ${hookFn}<${opName}Data, ${opName}Variables>(${docConst}, { variables });`,
        `}`,
        "",
      );
    }
    return lines.join("\n");
  }

  // Fallback for SDL-only input: emit typed Apollo hook stubs from Query / Mutation fields
  const queryObj = objects.find((o) => o.name.value === "Query");
  const mutationObj = objects.find((o) => o.name.value === "Mutation");
  lines.push(generateTypeScript(doc).trim(), "");

  for (const [rootObj, kind] of [
    [queryObj, "Query"],
    [mutationObj, "Mutation"],
  ] as const) {
    if (!rootObj) continue;
    for (const f of rootObj.fields ?? []) {
      const opName = pascal(f.name.value);
      const args = (f.arguments ?? [])
        .map((a) => `$${a.name.value}: ${print(a.type)}`)
        .join(", ");
      const argPass = (f.arguments ?? [])
        .map((a) => `${a.name.value}: $${a.name.value}`)
        .join(", ");
      const varHeader = args ? `(${args})` : "";
      const callHeader = argPass ? `(${argPass})` : "";
      const docConst = `${opName}${kind}Document`;
      const hookFn = kind === "Mutation" ? "useMutation" : "useQuery";
      lines.push(
        `export const ${docConst} = gql\``,
        `  ${kind.toLowerCase()} ${opName}${varHeader} {`,
        `    ${f.name.value}${callHeader}`,
        `  }`,
        `\`;`,
        "",
        `export function use${opName}${kind}() {`,
        `  return ${hookFn}(${docConst});`,
        `}`,
        "",
      );
    }
  }
  return lines.join("\n");
}

function generateTypescriptMongodb(doc: DocumentNode): string {
  const { enums, objects } = partitionDefinitions(doc);
  const parts: string[] = [`import type { ObjectId } from "mongodb";`];

  for (const e of enums) {
    const vals = (e.values ?? []).map((v) => JSON.stringify(v.name.value)).join(" | ");
    parts.push(`export type ${e.name.value} = ${vals};`);
  }

  for (const obj of objects) {
    if (["Query", "Mutation", "Subscription"].includes(obj.name.value)) continue;
    const isEntity = Boolean(hasDirective(obj, "entity"));
    const isEmbedded = Boolean(hasDirective(obj, "embedded"));
    const header = isEntity ? `// MongoDB @entity collection\n` : isEmbedded ? `// MongoDB @embedded subdocument\n` : "";
    const fields: string[] = [];
    for (const f of obj.fields ?? []) {
      const isId = Boolean(hasDirective(f, "id"));
      const isLink = Boolean(hasDirective(f, "link"));
      const nonNull = f.type.kind === Kind.NON_NULL_TYPE;
      const isList =
        f.type.kind === Kind.LIST_TYPE ||
        (f.type.kind === Kind.NON_NULL_TYPE && f.type.type.kind === Kind.LIST_TYPE);
      const named = isNamed(f.type);
      if (isId) {
        fields.push(`  _id${nonNull ? "" : "?"}: ObjectId;`);
        continue;
      }
      let dbType: string;
      if (isLink) {
        dbType = isList ? "ObjectId[]" : "ObjectId";
      } else if (named in TS_SCALARS) {
        const base = TS_SCALARS[named];
        dbType = isList ? `Array<${base}>` : base;
      } else {
        dbType = isList ? `Array<${named}DbObject>` : `${named}DbObject`;
      }
      fields.push(`  ${f.name.value}${nonNull ? "" : "?"}: ${dbType};`);
    }
    parts.push(`${header}${docComment(obj)}export interface ${obj.name.value}DbObject {\n${fields.join("\n")}\n}`);
  }
  return parts.join("\n\n") + "\n";
}

export function convertGraphql(
  input: string,
  target: GraphqlTarget,
  options: GraphqlConvertOptions = {},
): string {
  const trimmed = input.trim();
  if (!trimmed) return "";

  const doc = parse(trimmed);
  switch (target) {
    case "typescript":
      return generateTypeScript(doc);
    case "flow":
      return generateFlow(doc);
    case "java":
      return generateJava(doc);
    case "introspection-json":
      return generateIntrospection(trimmed);
    case "schema-ast":
      return JSON.stringify(options.stripLoc !== false ? stripAstLoc(doc) : doc, null, 2) + "\n";
    case "resolvers-signature":
      return generateResolversSignature(doc, options.contextType?.trim() || "unknown");
    case "fragment-matcher":
      return generateFragmentMatcher(doc);
    case "components":
      return generateComponents(doc);
    case "typescript-mongodb":
      return generateTypescriptMongodb(doc);
  }
}
