import { parse } from "@babel/parser";
import { typescriptToJsonSchema, typescriptToZod } from "./ts-to-schema";

export const CODE_CONVERT_MODES = [
  "typescript-to-javascript",
  "typescript-to-dts",
  "typescript-to-flow",
  "typescript-to-json-schema",
  "typescript-to-zod",
  "flow-to-javascript",
  "flow-to-typescript",
  "flow-to-dts",
  "javascript-to-typescript",
] as const;

export type CodeConvertMode = (typeof CODE_CONVERT_MODES)[number];

export interface CodeConvertModeMeta {
  value: CodeConvertMode;
  label: string;
  inputLabel: string;
  outputLabel: string;
  ext: string;
}

export const CODE_CONVERT_META: Record<CodeConvertMode, CodeConvertModeMeta> = {
  "typescript-to-javascript": { value: "typescript-to-javascript", label: "TS → JavaScript", inputLabel: "TypeScript", outputLabel: "JavaScript", ext: "js" },
  "typescript-to-dts": { value: "typescript-to-dts", label: "TS → Declaration (.d.ts)", inputLabel: "TypeScript", outputLabel: "TypeScript .d.ts", ext: "d.ts" },
  "typescript-to-flow": { value: "typescript-to-flow", label: "TS → Flow", inputLabel: "TypeScript", outputLabel: "Flow", ext: "js" },
  "typescript-to-json-schema": { value: "typescript-to-json-schema", label: "TS → JSON Schema", inputLabel: "TypeScript", outputLabel: "JSON Schema", ext: "json" },
  "typescript-to-zod": { value: "typescript-to-zod", label: "TS → Zod", inputLabel: "TypeScript", outputLabel: "Zod", ext: "ts" },
  "flow-to-javascript": { value: "flow-to-javascript", label: "Flow → JavaScript", inputLabel: "Flow", outputLabel: "JavaScript", ext: "js" },
  "flow-to-typescript": { value: "flow-to-typescript", label: "Flow → TypeScript", inputLabel: "Flow", outputLabel: "TypeScript", ext: "ts" },
  "flow-to-dts": { value: "flow-to-dts", label: "Flow → Declaration (.d.ts)", inputLabel: "Flow", outputLabel: "TypeScript .d.ts", ext: "d.ts" },
  "javascript-to-typescript": { value: "javascript-to-typescript", label: "JS → TypeScript", inputLabel: "JavaScript", outputLabel: "TypeScript", ext: "ts" },
};

type AnyNode = Record<string, any>;
type Edit = { start: number; end: number; text: string };

function isNode(v: unknown): v is AnyNode {
  return typeof v === "object" && v !== null && typeof (v as AnyNode).type === "string";
}

function applyEdits(src: string, edits: Edit[]): string {
  // Remove duplicates and overlapping edits; keep zero-width insertions sitting right at prev.end.
  const sorted = [...edits].sort((a, b) => a.start - b.start || b.end - a.end);
  const filtered: Edit[] = [];
  for (const e of sorted) {
    if (e.start < 0 || e.end < e.start || e.start > src.length) continue;
    const prev = filtered[filtered.length - 1];
    if (prev && e.start < prev.end) continue;
    if (prev && e.start === prev.start && e.end === prev.end) continue;
    filtered.push(e);
  }
  let out = src;
  for (let i = filtered.length - 1; i >= 0; i--) {
    const e = filtered[i];
    out = out.slice(0, e.start) + e.text + out.slice(e.end);
  }
  return out;
}

function removeStatementRange(src: string, start: number, end: number): Edit {
  let s = start;
  let e = end;
  while (s > 0 && (src[s - 1] === " " || src[s - 1] === "\t")) s--;
  if (src[e] === "\r" && src[e + 1] === "\n") e += 2;
  else if (src[e] === "\n") e += 1;
  return { start: s, end: e, text: "" };
}

function walkAst(node: unknown, visit: (n: AnyNode) => boolean | void) {
  if (!isNode(node)) return;
  if (visit(node) === false) return;
  for (const [k, v] of Object.entries(node)) {
    if (k === "loc" || k === "start" || k === "end" || k === "leadingComments" || k === "trailingComments" || k === "innerComments") {
      continue;
    }
    if (Array.isArray(v)) {
      for (const item of v) walkAst(item, visit);
    } else if (isNode(v)) {
      walkAst(v, visit);
    }
  }
}

function stripEmptyLines(code: string): string {
  return code.replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function parseTs(src: string) {
  return parse(src, {
    sourceType: "module",
    plugins: ["typescript", "jsx", "decorators-legacy"],
    attachComment: true,
  });
}

function parseFlow(src: string) {
  return parse(src, {
    sourceType: "module",
    plugins: ["flow", "jsx", "decorators-legacy"],
    attachComment: true,
  });
}

function parseJs(src: string) {
  return parse(src, {
    sourceType: "module",
    plugins: ["jsx", "decorators-legacy"],
    attachComment: true,
  });
}

function lowerTsEnum(src: string, node: AnyNode): string {
  const name = String(node.id.name);
  const members: AnyNode[] = node.body?.members ?? node.members ?? [];
  let auto = 0;
  const lines: string[] = [];
  for (const m of members) {
    const key = m.id.type === "Identifier" ? m.id.name : JSON.stringify(m.id.value);
    if (m.initializer) {
      const initText = src.slice(m.initializer.start, m.initializer.end);
      lines.push(`  ${key}: ${initText},`);
      if (m.initializer.type === "NumericLiteral") {
        auto = m.initializer.value + 1;
      }
    } else {
      lines.push(`  ${key}: ${auto++},`);
    }
  }
  return `const ${name} = Object.freeze({\n${lines.join("\n")}\n});`;
}

// ---------------------------------------------------------------------------
// 1. TypeScript -> JavaScript
// ---------------------------------------------------------------------------

export function typescriptToJavascript(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const ast = parseTs(trimmed);
  const edits: Edit[] = [];

  walkAst(ast.program, (node) => {
    // Type-only statements
    if (
      node.type === "TSInterfaceDeclaration" ||
      node.type === "TSTypeAliasDeclaration" ||
      node.type === "TSDeclareFunction"
    ) {
      edits.push(removeStatementRange(trimmed, node.start, node.end));
      return false;
    }

    if (node.type === "ExportNamedDeclaration") {
      if (
        node.exportKind === "type" ||
        node.declaration?.type === "TSInterfaceDeclaration" ||
        node.declaration?.type === "TSTypeAliasDeclaration" ||
        node.declaration?.type === "TSDeclareFunction"
      ) {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
      if (node.declaration?.type === "TSEnumDeclaration") {
        edits.push({
          start: node.declaration.start,
          end: node.declaration.end,
          text: lowerTsEnum(trimmed, node.declaration),
        });
        return false;
      }
    }

    if (node.type === "TSEnumDeclaration") {
      edits.push({
        start: node.start,
        end: node.end,
        text: lowerTsEnum(trimmed, node),
      });
      return false;
    }

    if (node.type === "ImportDeclaration") {
      if (node.importKind === "type") {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
      const specs: AnyNode[] = node.specifiers ?? [];
      const typeSpecs = specs.filter((s) => s.importKind === "type");
      if (typeSpecs.length > 0 && typeSpecs.length === specs.length) {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
      for (const ts of typeSpecs) {
        let end = ts.end;
        if (trimmed[end] === ",") end++;
        while (trimmed[end] === " ") end++;
        edits.push({ start: ts.start, end, text: "" });
      }
      return false;
    }

    if (node.type === "ExportAllDeclaration" && node.exportKind === "type") {
      edits.push(removeStatementRange(trimmed, node.start, node.end));
      return false;
    }

    // Expressions: as, satisfies, non-null !, <Type>expr
    if (node.type === "TSAsExpression" || node.type === "TSSatisfiesExpression") {
      edits.push({ start: node.expression.end, end: node.end, text: "" });
    }
    if (node.type === "TSNonNullExpression") {
      edits.push({ start: node.expression.end, end: node.end, text: "" });
    }
    if (node.type === "TSTypeAssertion") {
      edits.push({ start: node.start, end: node.expression.start, text: "" });
    }

    // Annotations, optional ?, definite !, generics, return types
    if (node.typeAnnotation && (node.type === "Identifier" || node.type === "ObjectPattern" || node.type === "ArrayPattern" || node.type === "RestElement" || node.type === "ClassProperty" || node.type === "ClassPrivateProperty")) {
      edits.push({ start: node.typeAnnotation.start, end: node.typeAnnotation.end, text: "" });
    }
    if (node.optional && node.type === "Identifier") {
      const qIdx = trimmed.indexOf("?", node.start + (node.name?.length ?? 0));
      if (qIdx !== -1 && qIdx < (node.typeAnnotation?.start ?? node.end)) {
        edits.push({ start: qIdx, end: qIdx + 1, text: "" });
      }
    }
    if (node.returnType) {
      edits.push({ start: node.returnType.start, end: node.returnType.end, text: "" });
    }
    if (node.typeParameters && node.type !== "TSTypeAliasDeclaration" && node.type !== "TSInterfaceDeclaration") {
      edits.push({ start: node.typeParameters.start, end: node.typeParameters.end, text: "" });
    }
    if (node.typeArguments) {
      edits.push({ start: node.typeArguments.start, end: node.typeArguments.end, text: "" });
    }

    // Class modifiers & implements
    if (node.type === "ClassDeclaration" || node.type === "ClassExpression") {
      if (Array.isArray(node.implements) && node.implements.length > 0) {
        const implKw = trimmed.lastIndexOf("implements", node.implements[0].start);
        const lastImpl = node.implements[node.implements.length - 1];
        if (implKw !== -1) {
          edits.push({ start: implKw > 0 && trimmed[implKw - 1] === " " ? implKw - 1 : implKw, end: lastImpl.end, text: "" });
        }
      }
      if (node.superTypeArguments) {
        edits.push({ start: node.superTypeArguments.start, end: node.superTypeArguments.end, text: "" });
      }
    }

    if (node.type === "ClassProperty" || node.type === "ClassMethod") {
      if (node.accessibility || node.readonly || node.override || node.declare) {
        const keyStart = node.key.start;
        const prefix = trimmed.slice(node.start, keyStart);
        const cleaned = prefix.replace(/\b(public|private|protected|readonly|override|declare)\s+/g, "");
        if (cleaned !== prefix) {
          edits.push({ start: node.start, end: keyStart, text: cleaned });
        }
      }
      if (node.definite) {
        const bangIdx = trimmed.indexOf("!", node.key.end);
        if (bangIdx !== -1 && bangIdx < (node.typeAnnotation?.start ?? node.end)) {
          edits.push({ start: bangIdx, end: bangIdx + 1, text: "" });
        }
      }
    }

    // Constructor parameter properties: constructor(public name: string) {}
    if (node.type === "TSParameterProperty") {
      edits.push({ start: node.start, end: node.parameter.start, text: "" });
    }
  });

  // Also inject `this.prop = prop;` inside constructors that used TSParameterProperty
  const ctorEdits: Edit[] = [];
  walkAst(ast.program, (node) => {
    if (node.type === "ClassMethod" && node.kind === "constructor" && node.body?.type === "BlockStatement") {
      const paramProps = (node.params as AnyNode[]).filter((p) => p.type === "TSParameterProperty");
      if (paramProps.length > 0) {
        const assigns = paramProps
          .map((p) => {
            const inner = p.parameter.type === "AssignmentPattern" ? p.parameter.left : p.parameter;
            return `    this.${inner.name} = ${inner.name};`;
          })
          .join("\n");
        ctorEdits.push({
          start: node.body.start + 1,
          end: node.body.start + 1,
          text: `\n${assigns}`,
        });
      }
    }
  });

  return stripEmptyLines(applyEdits(trimmed, [...edits, ...ctorEdits]));
}

// ---------------------------------------------------------------------------
// 2. Flow -> JavaScript
// ---------------------------------------------------------------------------

export function flowToJavascript(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const ast = parseFlow(trimmed);
  const edits: Edit[] = [];

  // Remove // @flow or /* @flow */ pragma comments
  for (const c of (ast.comments ?? []) as AnyNode[]) {
    if (/@flow\b/.test(String(c.value))) {
      edits.push(removeStatementRange(trimmed, c.start, c.end));
    }
  }

  walkAst(ast.program, (node) => {
    if (
      node.type === "TypeAlias" ||
      node.type === "OpaqueType" ||
      node.type === "InterfaceDeclaration" ||
      node.type === "DeclareVariable" ||
      node.type === "DeclareFunction" ||
      node.type === "DeclareClass" ||
      node.type === "DeclareInterface" ||
      node.type === "DeclareTypeAlias" ||
      node.type === "DeclareOpaqueType" ||
      node.type === "DeclareModule" ||
      node.type === "DeclareExportDeclaration"
    ) {
      edits.push(removeStatementRange(trimmed, node.start, node.end));
      return false;
    }

    if (node.type === "ExportNamedDeclaration") {
      if (
        node.exportKind === "type" ||
        node.declaration?.type === "TypeAlias" ||
        node.declaration?.type === "OpaqueType" ||
        node.declaration?.type === "InterfaceDeclaration"
      ) {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
    }

    if (node.type === "ImportDeclaration") {
      if (node.importKind === "type" || node.importKind === "typeof") {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
      const specs: AnyNode[] = node.specifiers ?? [];
      const typeSpecs = specs.filter((s) => s.importKind === "type" || s.importKind === "typeof");
      if (typeSpecs.length > 0 && typeSpecs.length === specs.length) {
        edits.push(removeStatementRange(trimmed, node.start, node.end));
        return false;
      }
      for (const ts of typeSpecs) {
        let end = ts.end;
        if (trimmed[end] === ",") end++;
        while (trimmed[end] === " ") end++;
        edits.push({ start: ts.start, end, text: "" });
      }
      return false;
    }

    if (node.type === "TypeCastExpression") {
      // Remove `: Type` inside `(expr: Type)`
      edits.push({ start: node.typeAnnotation.start, end: node.typeAnnotation.end, text: "" });
    }
    if (node.type === "AsExpression") {
      edits.push({ start: node.expression.end, end: node.end, text: "" });
    }

    if (node.typeAnnotation && (node.type === "Identifier" || node.type === "ObjectPattern" || node.type === "ArrayPattern" || node.type === "RestElement" || node.type === "ClassProperty")) {
      edits.push({ start: node.typeAnnotation.start, end: node.typeAnnotation.end, text: "" });
    }
    if (node.optional && node.type === "Identifier") {
      const qIdx = trimmed.indexOf("?", node.start + (node.name?.length ?? 0));
      if (qIdx !== -1 && qIdx < (node.typeAnnotation?.start ?? node.end)) {
        edits.push({ start: qIdx, end: qIdx + 1, text: "" });
      }
    }
    if (node.returnType) {
      edits.push({ start: node.returnType.start, end: node.returnType.end, text: "" });
    }
    if (node.predicate) {
      edits.push({ start: node.predicate.start, end: node.predicate.end, text: "" });
    }
    if (node.typeParameters) {
      edits.push({ start: node.typeParameters.start, end: node.typeParameters.end, text: "" });
    }
    if (node.superTypeParameters) {
      edits.push({ start: node.superTypeParameters.start, end: node.superTypeParameters.end, text: "" });
    }
    if (node.variance) {
      edits.push({ start: node.variance.start, end: node.variance.end, text: "" });
    }
    if (Array.isArray(node.implements) && node.implements.length > 0 && node.type === "ClassDeclaration") {
      const implKw = trimmed.lastIndexOf("implements", node.implements[0].start);
      const lastImpl = node.implements[node.implements.length - 1];
      if (implKw !== -1) {
        edits.push({ start: implKw > 0 && trimmed[implKw - 1] === " " ? implKw - 1 : implKw, end: lastImpl.end, text: "" });
      }
    }
  });

  return stripEmptyLines(applyEdits(trimmed, edits));
}

// ---------------------------------------------------------------------------
// 3. TypeScript -> Declaration (.d.ts)
// ---------------------------------------------------------------------------

function formatParamForDts(src: string, p: AnyNode): string {
  if (p.type === "TSParameterProperty") return formatParamForDts(src, p.parameter);
  if (p.type === "AssignmentPattern") {
    const left = p.left;
    const typeAnn = left.typeAnnotation ? src.slice(left.typeAnnotation.start, left.typeAnnotation.end) : ": unknown";
    return `${src.slice(left.start, left.typeAnnotation?.start ?? left.end)}?${typeAnn}`;
  }
  return src.slice(p.start, p.end);
}

function emitDtsFromBody(src: string, body: AnyNode[]): string {
  const lines: string[] = [];

  for (const raw of body) {
    const isExported = raw.type === "ExportNamedDeclaration" || raw.type === "ExportDefaultDeclaration";
    const node = isExported && isNode(raw.declaration) ? raw.declaration : raw;
    const exp = isExported ? "export " : "";

    if (node.type === "ImportDeclaration") {
      lines.push(src.slice(node.start, node.end));
      continue;
    }
    if (node.type === "TSInterfaceDeclaration" || node.type === "TSTypeAliasDeclaration" || node.type === "TSEnumDeclaration") {
      lines.push(`${exp}${src.slice(node.start, node.end)}`);
      continue;
    }
    if (node.type === "FunctionDeclaration" && node.id) {
      const tp = node.typeParameters ? src.slice(node.typeParameters.start, node.typeParameters.end) : "";
      const params = (node.params as AnyNode[]).map((p) => formatParamForDts(src, p)).join(", ");
      const ret = node.returnType ? src.slice(node.returnType.start, node.returnType.end) : ": void";
      lines.push(`${exp}declare function ${node.id.name}${tp}(${params})${ret};`);
      continue;
    }
    if (node.type === "VariableDeclaration") {
      for (const decl of node.declarations as AnyNode[]) {
        if (decl.id.type !== "Identifier") continue;
        const name = decl.id.name;
        const init = decl.init;
        if (init && (init.type === "ArrowFunctionExpression" || init.type === "FunctionExpression")) {
          const tp = init.typeParameters ? src.slice(init.typeParameters.start, init.typeParameters.end) : "";
          const params = (init.params as AnyNode[]).map((p) => formatParamForDts(src, p)).join(", ");
          const ret = init.returnType ? src.slice(init.returnType.start, init.returnType.end) : ": unknown";
          lines.push(`${exp}declare function ${name}${tp}(${params})${ret};`);
        } else {
          const ann = decl.id.typeAnnotation ? src.slice(decl.id.typeAnnotation.start, decl.id.typeAnnotation.end) : `: ${inferExprType(init)}`;
          const kw = node.kind === "const" ? "const" : node.kind === "let" ? "let" : "var";
          lines.push(`${exp}declare ${kw} ${name}${ann};`);
        }
      }
      continue;
    }
    if (node.type === "ClassDeclaration" && node.id) {
      const tp = node.typeParameters ? src.slice(node.typeParameters.start, node.typeParameters.end) : "";
      const ext = node.superClass ? ` extends ${src.slice(node.superClass.start, node.superClass.end)}` : "";
      const impls = Array.isArray(node.implements) && node.implements.length
        ? ` implements ${node.implements.map((i: AnyNode) => src.slice(i.start, i.end)).join(", ")}`
        : "";
      const members: string[] = [];
      for (const m of (node.body?.body ?? []) as AnyNode[]) {
        if (m.type === "ClassProperty") {
          const acc = m.accessibility ? `${m.accessibility} ` : "";
          const stat = m.static ? "static " : "";
          const ro = m.readonly ? "readonly " : "";
          const ann = m.typeAnnotation ? src.slice(m.typeAnnotation.start, m.typeAnnotation.end) : `: ${inferExprType(m.value)}`;
          members.push(`  ${acc}${stat}${ro}${src.slice(m.key.start, m.key.end)}${m.optional ? "?" : ""}${ann};`);
        } else if (m.type === "ClassMethod") {
          const acc = m.accessibility ? `${m.accessibility} ` : "";
          const stat = m.static ? "static " : "";
          const params = (m.params as AnyNode[]).map((p) => formatParamForDts(src, p)).join(", ");
          const key = m.kind === "constructor" ? "constructor" : src.slice(m.key.start, m.key.end);
          const ret = m.kind === "constructor" ? "" : m.returnType ? src.slice(m.returnType.start, m.returnType.end) : ": void";
          members.push(`  ${acc}${stat}${key}(${params})${ret};`);
        }
      }
      lines.push(`${exp}declare class ${node.id.name}${tp}${ext}${impls} {\n${members.join("\n")}\n}`);
    }
  }

  return lines.join("\n\n") + "\n";
}

export function typescriptToDts(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";
  const ast = parseTs(trimmed);
  return emitDtsFromBody(trimmed, ast.program.body as AnyNode[]);
}

// ---------------------------------------------------------------------------
// 4. Flow -> TypeScript
// ---------------------------------------------------------------------------

const FLOW_UTILITY_MAP: Record<string, string> = {
  $ReadOnlyArray: "ReadonlyArray",
  $ReadOnly: "Readonly",
  $Shape: "Partial",
  $Partial: "Partial",
  $Exact: "",
  $Keys: "keyof ",
  $Values: "",
  $NonMaybeType: "NonNullable",
  $Call: "ReturnType",
  $ElementType: "",
  $PropertyType: "",
  $Diff: "",
};

function convertFlowTypeSyntax(src: string, node: AnyNode): string {
  const edits: Edit[] = [];

  walkAst(node, (n) => {
    if (n.type === "MixedTypeAnnotation") {
      edits.push({ start: n.start, end: n.end, text: "unknown" });
      return false;
    }
    if (n.type === "EmptyTypeAnnotation") {
      edits.push({ start: n.start, end: n.end, text: "never" });
      return false;
    }
    if (n.type === "NullableTypeAnnotation") {
      const inner = convertFlowTypeSyntax(src, n.typeAnnotation);
      edits.push({ start: n.start, end: n.end, text: `(${inner} | null | undefined)` });
      return false;
    }
    if (n.type === "ObjectTypeAnnotation") {
      if (n.exact) {
        edits.push({ start: n.start, end: n.start + 2, text: "{" });
        edits.push({ start: n.end - 2, end: n.end, text: "}" });
      }
      for (const prop of (n.properties ?? []) as AnyNode[]) {
        if (prop.variance) {
          edits.push({
            start: prop.variance.start,
            end: prop.variance.end,
            text: prop.variance.kind === "plus" ? "readonly " : "",
          });
        }
      }
    }
    if (n.type === "GenericTypeAnnotation") {
      const name = n.id?.type === "Identifier" ? String(n.id.name) : "";
      const params: AnyNode[] = n.typeParameters?.params ?? [];
      if (name === "$Exact" && params[0]) {
        edits.push({ start: n.start, end: n.end, text: convertFlowTypeSyntax(src, params[0]) });
        return false;
      }
      if (name === "$Keys" && params[0]) {
        edits.push({ start: n.start, end: n.end, text: `keyof ${convertFlowTypeSyntax(src, params[0])}` });
        return false;
      }
      if (name === "$Values" && params[0]) {
        const inner = convertFlowTypeSyntax(src, params[0]);
        edits.push({ start: n.start, end: n.end, text: `${inner}[keyof ${inner}]` });
        return false;
      }
      if (name === "$Diff" && params[0] && params[1]) {
        edits.push({
          start: n.start,
          end: n.end,
          text: `Omit<${convertFlowTypeSyntax(src, params[0])}, keyof ${convertFlowTypeSyntax(src, params[1])}>`,
        });
        return false;
      }
      if ((name === "$PropertyType" || name === "$ElementType") && params[0] && params[1]) {
        edits.push({
          start: n.start,
          end: n.end,
          text: `${convertFlowTypeSyntax(src, params[0])}[${convertFlowTypeSyntax(src, params[1])}]`,
        });
        return false;
      }
      if (name in FLOW_UTILITY_MAP && FLOW_UTILITY_MAP[name]) {
        edits.push({ start: n.id.start, end: n.id.end, text: FLOW_UTILITY_MAP[name] });
      }
    }
    if (n.type === "TypeAlias" && n.type === "OpaqueType") return;
    if (n.type === "OpaqueType") {
      edits.push({
        start: n.start,
        end: n.end,
        text: `type ${n.id.name}${n.typeParameters ? src.slice(n.typeParameters.start, n.typeParameters.end) : ""} = ${convertFlowTypeSyntax(src, n.impltype)};`,
      });
      return false;
    }
    if (n.type === "TypeCastExpression") {
      const expr = src.slice(n.expression.start, n.expression.end);
      const t = convertFlowTypeSyntax(src, n.typeAnnotation.typeAnnotation);
      edits.push({ start: n.start, end: n.end, text: `(${expr} as ${t})` });
      return false;
    }
  });

  return applyEdits(src.slice(node.start, node.end), edits.map((e) => ({ ...e, start: e.start - node.start, end: e.end - node.start })));
}

export function flowToTypescript(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const ast = parseFlow(trimmed);
  const edits: Edit[] = [];

  for (const c of (ast.comments ?? []) as AnyNode[]) {
    if (/@flow\b/.test(String(c.value))) {
      edits.push(removeStatementRange(trimmed, c.start, c.end));
    }
  }

  // Convert full Flow file via top-level AST rewrite edits
  walkAst(ast.program, (n) => {
    if (n.type === "MixedTypeAnnotation") {
      edits.push({ start: n.start, end: n.end, text: "unknown" });
      return false;
    }
    if (n.type === "EmptyTypeAnnotation") {
      edits.push({ start: n.start, end: n.end, text: "never" });
      return false;
    }
    if (n.type === "NullableTypeAnnotation") {
      const inner = convertFlowTypeSyntax(trimmed, n.typeAnnotation);
      edits.push({ start: n.start, end: n.end, text: `${inner} | null | undefined` });
      return false;
    }
    if (n.type === "OpaqueType") {
      edits.push({
        start: n.start,
        end: n.end,
        text: `type ${n.id.name}${n.typeParameters ? trimmed.slice(n.typeParameters.start, n.typeParameters.end) : ""} = ${convertFlowTypeSyntax(trimmed, n.impltype)};`,
      });
      return false;
    }
    if (n.type === "ObjectTypeAnnotation" && n.exact) {
      if (trimmed.slice(n.start, n.start + 2) === "{|") {
        edits.push({ start: n.start, end: n.start + 2, text: "{" });
      }
      if (trimmed.slice(n.end - 2, n.end) === "|}") {
        edits.push({ start: n.end - 2, end: n.end, text: "}" });
      }
    }
    if (n.type === "ObjectTypeProperty" && n.variance) {
      edits.push({
        start: n.variance.start,
        end: n.variance.end,
        text: n.variance.kind === "plus" ? "readonly " : "",
      });
    }
    if (n.type === "GenericTypeAnnotation") {
      const name = n.id?.type === "Identifier" ? String(n.id.name) : "";
      const params: AnyNode[] = n.typeParameters?.params ?? [];
      if (name === "$Exact" && params[0]) {
        edits.push({ start: n.start, end: n.end, text: convertFlowTypeSyntax(trimmed, params[0]) });
        return false;
      }
      if (name === "$Keys" && params[0]) {
        edits.push({ start: n.start, end: n.end, text: `keyof ${convertFlowTypeSyntax(trimmed, params[0])}` });
        return false;
      }
      if (name === "$Values" && params[0]) {
        const inner = convertFlowTypeSyntax(trimmed, params[0]);
        edits.push({ start: n.start, end: n.end, text: `${inner}[keyof ${inner}]` });
        return false;
      }
      if (name === "$Diff" && params[0] && params[1]) {
        edits.push({
          start: n.start,
          end: n.end,
          text: `Omit<${convertFlowTypeSyntax(trimmed, params[0])}, keyof ${convertFlowTypeSyntax(trimmed, params[1])}>`,
        });
        return false;
      }
      if ((name === "$PropertyType" || name === "$ElementType") && params[0] && params[1]) {
        edits.push({
          start: n.start,
          end: n.end,
          text: `${convertFlowTypeSyntax(trimmed, params[0])}[${convertFlowTypeSyntax(trimmed, params[1])}]`,
        });
        return false;
      }
      if (name in FLOW_UTILITY_MAP && FLOW_UTILITY_MAP[name]) {
        edits.push({ start: n.id.start, end: n.id.end, text: FLOW_UTILITY_MAP[name] });
      }
    }
    if (n.type === "TypeCastExpression") {
      const expr = trimmed.slice(n.expression.start, n.expression.end);
      const t = convertFlowTypeSyntax(trimmed, n.typeAnnotation.typeAnnotation);
      edits.push({ start: n.start, end: n.end, text: `(${expr} as ${t})` });
      return false;
    }
  });

  return stripEmptyLines(applyEdits(trimmed, edits));
}

// ---------------------------------------------------------------------------
// 5. Flow -> Declaration (.d.ts)
// ---------------------------------------------------------------------------

export function flowToDts(src: string): string {
  const ts = flowToTypescript(src);
  if (!ts.trim()) return "";
  return typescriptToDts(ts);
}

// ---------------------------------------------------------------------------
// 6. TypeScript -> Flow
// ---------------------------------------------------------------------------

export function typescriptToFlow(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const ast = parseTs(trimmed);
  const edits: Edit[] = [];

  walkAst(ast.program, (n) => {
    if (n.type === "TSUnknownKeyword") {
      edits.push({ start: n.start, end: n.end, text: "mixed" });
      return false;
    }
    if (n.type === "TSNeverKeyword") {
      edits.push({ start: n.start, end: n.end, text: "empty" });
      return false;
    }
    if (n.type === "TSPropertySignature" && n.readonly) {
      const roIdx = trimmed.indexOf("readonly", n.start);
      if (roIdx !== -1 && roIdx < n.key.start) {
        edits.push({ start: roIdx, end: roIdx + 8, text: "+" });
      }
    }
    if (n.type === "TSTypeReference") {
      const name = n.typeName?.type === "Identifier" ? String(n.typeName.name) : "";
      const params: AnyNode[] = n.typeArguments?.params ?? n.typeParameters?.params ?? [];
      if (name === "Record" && params.length === 2) {
        edits.push({
          start: n.start,
          end: n.end,
          text: `{ [key: ${trimmed.slice(params[0].start, params[0].end)}]: ${trimmed.slice(params[1].start, params[1].end)} }`,
        });
        return false;
      }
      if (name === "ReadonlyArray" && params[0]) {
        edits.push({ start: n.typeName.start, end: n.typeName.end, text: "$ReadOnlyArray" });
      }
      if (name === "Readonly" && params[0]) {
        edits.push({ start: n.typeName.start, end: n.typeName.end, text: "$ReadOnly" });
      }
      if (name === "Partial" && params[0]) {
        edits.push({ start: n.typeName.start, end: n.typeName.end, text: "$Shape" });
      }
      if (name === "NonNullable" && params[0]) {
        edits.push({ start: n.typeName.start, end: n.typeName.end, text: "$NonMaybeType" });
      }
    }
    if (n.type === "TSAsExpression") {
      const expr = trimmed.slice(n.expression.start, n.expression.end);
      const t = trimmed.slice(n.typeAnnotation.start, n.typeAnnotation.end);
      edits.push({ start: n.start, end: n.end, text: `(${expr}: ${t})` });
      return false;
    }
    if (n.type === "TSEnumDeclaration") {
      const members = (n.body?.members ?? n.members ?? []) as AnyNode[];
      const union = members.map((m) => {
        if (m.initializer) return trimmed.slice(m.initializer.start, m.initializer.end);
        return JSON.stringify(m.id.name ?? m.id.value);
      });
      edits.push({
        start: n.start,
        end: n.end,
        text: `type ${n.id.name} = ${union.join(" | ") || "empty"};`,
      });
      return false;
    }
  });

  const body = stripEmptyLines(applyEdits(trimmed, edits));
  return body.startsWith("// @flow") ? body : `// @flow\n\n${body}`;
}

// ---------------------------------------------------------------------------
// 7. JavaScript -> TypeScript (heuristic AST + JSDoc inference)
// ---------------------------------------------------------------------------

function inferExprType(node: AnyNode | null | undefined): string {
  if (!isNode(node)) return "unknown";
  switch (node.type) {
    case "StringLiteral":
    case "TemplateLiteral":
      return "string";
    case "NumericLiteral":
      return "number";
    case "BigIntLiteral":
      return "bigint";
    case "BooleanLiteral":
      return "boolean";
    case "NullLiteral":
      return "null";
    case "RegExpLiteral":
      return "RegExp";
    case "ArrayExpression": {
      const elems = (node.elements as Array<AnyNode | null>).filter(Boolean) as AnyNode[];
      if (elems.length === 0) return "unknown[]";
      const types = [...new Set(elems.map(inferExprType))];
      return types.length === 1 ? `${types[0]}[]` : `(${types.join(" | ")})[]`;
    }
    case "ObjectExpression": {
      const props = (node.properties as AnyNode[])
        .filter((p) => p.type === "ObjectProperty" && !p.computed)
        .map((p) => {
          const k = p.key.type === "Identifier" ? p.key.name : JSON.stringify(p.key.value);
          return `${k}: ${inferExprType(p.value)}`;
        });
      return props.length ? `{ ${props.join("; ")} }` : "Record<string, unknown>";
    }
    case "NewExpression":
      return node.callee?.type === "Identifier" ? String(node.callee.name) : "unknown";
    case "UnaryExpression":
      if (node.operator === "!") return "boolean";
      if (node.operator === "-" || node.operator === "+" || node.operator === "~") return "number";
      if (node.operator === "typeof") return "string";
      return "unknown";
    case "BinaryExpression":
      if (["==", "===", "!=", "!==", "<", "<=", ">", ">=", "in", "instanceof"].includes(node.operator)) {
        return "boolean";
      }
      if (node.operator === "+" && (inferExprType(node.left) === "string" || inferExprType(node.right) === "string")) {
        return "string";
      }
      return "number";
    case "LogicalExpression": {
      const types = [...new Set([inferExprType(node.left), inferExprType(node.right)])];
      return types.join(" | ");
    }
    case "ConditionalExpression": {
      const types = [...new Set([inferExprType(node.consequent), inferExprType(node.alternate)])];
      return types.join(" | ");
    }
    case "ArrowFunctionExpression":
    case "FunctionExpression":
      return `(...args: unknown[]) => ${inferReturnType(node.body)}`;
    default:
      return "unknown";
  }
}

function inferReturnType(body: AnyNode | null | undefined): string {
  if (!isNode(body)) return "void";
  if (body.type !== "BlockStatement") return inferExprType(body);
  const returns = new Set<string>();
  walkAst(body, (n) => {
    if (n !== body && (n.type === "FunctionDeclaration" || n.type === "FunctionExpression" || n.type === "ArrowFunctionExpression")) {
      return false;
    }
    if (n.type === "ReturnStatement") {
      returns.add(n.argument ? inferExprType(n.argument) : "void");
    }
  });
  if (returns.size === 0) return "void";
  return [...returns].join(" | ");
}

function parseJsDocParams(node: AnyNode): { params: Map<string, string>; returns?: string } {
  const params = new Map<string, string>();
  let returns: string | undefined;
  const comments: Array<{ value: string }> | undefined = node.leadingComments;
  if (!comments?.length) return { params };
  const text = comments[comments.length - 1].value;
  for (const m of text.matchAll(/@param\s+\{([^}]+)\}\s+([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
    params.set(m[2], m[1].trim());
  }
  const ret = text.match(/@returns?\s+\{([^}]+)\}/);
  if (ret) returns = ret[1].trim();
  return { params, returns };
}

export function javascriptToTypescript(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return "";

  const ast = parseJs(trimmed);
  const edits: Edit[] = [];

  // Forward leading JSDoc comments from `export` wrapper statements to their inner declaration/initializer.
  for (const stmt of ast.program.body as AnyNode[]) {
    if ((stmt.type === "ExportNamedDeclaration" || stmt.type === "ExportDefaultDeclaration") && stmt.leadingComments?.length && isNode(stmt.declaration)) {
      if (!stmt.declaration.leadingComments?.length) {
        stmt.declaration.leadingComments = stmt.leadingComments;
      }
    }
  }

  walkAst(ast.program, (node) => {
    if (node.type === "VariableDeclarator" && node.id.type === "Identifier" && node.init) {
      if (node.init.type !== "ArrowFunctionExpression" && node.init.type !== "FunctionExpression") {
        const inferred = inferExprType(node.init);
        if (inferred !== "unknown") {
          edits.push({ start: node.id.end, end: node.id.end, text: `: ${inferred}` });
        }
      }
    }

    if (node.type === "FunctionDeclaration" || node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression") {
      const jsdoc = parseJsDocParams(node);
      const isSingleBareArrowParam =
        node.type === "ArrowFunctionExpression" &&
        node.params.length === 1 &&
        node.params[0].type === "Identifier" &&
        trimmed[node.params[0].start - 1] !== "(";

      if (isSingleBareArrowParam) {
        const p = node.params[0];
        const t = jsdoc.params.get(p.name) ?? "unknown";
        edits.push({ start: p.start, end: p.end, text: `(${p.name}: ${t})` });
      } else {
        for (const p of (node.params ?? []) as AnyNode[]) {
          if (p.type === "Identifier") {
            const t = jsdoc.params.get(p.name) ?? "unknown";
            edits.push({ start: p.end, end: p.end, text: `: ${t}` });
          } else if (p.type === "AssignmentPattern" && p.left.type === "Identifier") {
            const t = jsdoc.params.get(p.left.name) ?? inferExprType(p.right);
            edits.push({ start: p.left.end, end: p.left.end, text: `: ${t}` });
          }
        }
      }
      if (node.body) {
        const retType = jsdoc.returns ?? (node.async ? `Promise<${inferReturnType(node.body)}>` : inferReturnType(node.body));
        const insertAt =
          node.type === "ArrowFunctionExpression"
            ? trimmed.lastIndexOf("=>", node.body.start)
            : node.body.start;
        if (insertAt > 0) {
          const pos = trimmed[insertAt - 1] === " " ? insertAt - 1 : insertAt;
          edits.push({
            start: pos,
            end: pos,
            text: `: ${retType}`,
          });
        }
      }
    }
  });

  return stripEmptyLines(applyEdits(trimmed, edits));
}

// ---------------------------------------------------------------------------
// Unified entry point
// ---------------------------------------------------------------------------

export function convertCode(input: string, mode: CodeConvertMode): string {
  switch (mode) {
    case "typescript-to-javascript":
      return typescriptToJavascript(input);
    case "typescript-to-dts":
      return typescriptToDts(input);
    case "typescript-to-flow":
      return typescriptToFlow(input);
    case "typescript-to-json-schema":
      return typescriptToJsonSchema(input);
    case "typescript-to-zod":
      return typescriptToZod(input);
    case "flow-to-javascript":
      return flowToJavascript(input);
    case "flow-to-typescript":
      return flowToTypescript(input);
    case "flow-to-dts":
      return flowToDts(input);
    case "javascript-to-typescript":
      return javascriptToTypescript(input);
  }
}
