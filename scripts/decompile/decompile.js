import fs from "node:fs";
import { parse } from "@babel/parser";
import { transformFromAstSync } from "@babel/core";
import _trav from "@babel/traverse";
import _gen from "@babel/generator";
import * as t from "@babel/types";
import prettier from "prettier";
import jsxPlugin from "./jsx-plugin.js";
const traverse = _trav.default || _trav;
const generate = _gen.default || _gen;

let cache;
const mods = new Proxy({}, { get: (_, k) => (cache ??= JSON.parse(fs.readFileSync(new URL("../../.decompile/modules.json", import.meta.url), "utf8")))[k] });
const exportCache = {};
export function exportsOf(id) {
  if (exportCache[id]) return exportCache[id];
  const m = mods[id];
  const out = [];
  if (m) for (const x of m.code.matchAll(/"([A-Za-z_$][\w$]*)",(?:0,|\(\)=>)/g)) out.push(x[1]);
  return (exportCache[id] = out);
}

export function prep(code) {
  const ast = parse(`(${code})`, { sourceType: "module", plugins: ["jsx"] });
  const fnPath = [];
  traverse(ast, {
    ArrowFunctionExpression(p) {
      fnPath.push(p);
      p.stop();
    },
    FunctionExpression(p) {
      fnPath.push(p);
      p.stop();
    },
  });
  const fp = fnPath[0];
  const param = fp.node.params[0]?.name;
  const bind = fp.scope.getBinding(param);
  const imports = {};
  const used = {};
  const components = new Set();
  const isE = (p, node) => t.isIdentifier(node, { name: param }) && p.scope.getBinding(param) === bind;
  fp.traverse({
    VariableDeclarator(p) {
      const i = p.node.init;
      if (t.isIdentifier(p.node.id) && t.isCallExpression(i) && t.isMemberExpression(i.callee) && isE(p, i.callee.object) && ["i", "r"].includes(i.callee.property.name) && t.isNumericLiteral(i.arguments[0])) {
        imports[p.node.id.name] = i.arguments[0].value;
        p.remove();
      }
    },
  });
  fp.traverse({
    MemberExpression: {
      exit(p) {
        const o = p.node.object;
        if (t.isIdentifier(o) && imports[o.name] !== undefined && p.scope.getBinding(o.name) == null && !p.node.computed) {
          const id = imports[o.name];
          let name = p.node.property.name;
          if (name === "default") name = `default_${id}`;
          (used[id] ||= new Set()).add(p.node.property.name === "default" ? `default as ${name}` : name);
          p.replaceWith(t.identifier(name));
        }
      },
    },
    SequenceExpression(p) {
      if (p.parentPath.isCallExpression() && p.parent.callee === p.node && p.node.expressions.length === 2 && t.isNumericLiteral(p.node.expressions[0], { value: 0 })) p.replaceWith(p.node.expressions[1]);
    },
    CallExpression: {
      exit(p) {
        const c = p.node.callee;
        if (!t.isIdentifier(c) || !["jsx", "jsxs", "jsxDEV"].includes(c.name) || p.scope.getBinding(c.name)) return;
        const [type, props, key] = p.node.arguments;
        let children = [];
        let attrs = props;
        if (t.isObjectExpression(props)) {
          const ch = props.properties.find((x) => t.isObjectProperty(x) && (x.key.name === "children" || x.key.value === "children"));
          if (ch) {
            children = t.isArrayExpression(ch.value) && c.name !== "jsx" ? ch.value.elements : [ch.value];
            attrs = t.objectExpression(props.properties.filter((x) => x !== ch));
          }
        }
        let callee, tag;
        if (t.isStringLiteral(type)) callee = t.identifier(type.value);
        else if (t.isIdentifier(type)) callee = t.identifier(type.name);
        else if (t.isMemberExpression(type)) {
          const toJ = (m) => (t.isIdentifier(m) ? t.jsxIdentifier(m.name) : t.jsxMemberExpression(toJ(m.object), t.jsxIdentifier(m.property.name)));
          tag = toJ(type);
          callee = t.identifier("__M");
        } else return;
        if (!t.isStringLiteral(type) && t.isIdentifier(type) && /^[a-z]/.test(type.name)) {
          const nm = type.name.charAt(0).toUpperCase() + type.name.slice(1) + "_";
          callee = t.identifier(type.name);
          tag = t.jsxIdentifier(nm);
          globalThis.__aliases?.add(`${nm}=${type.name}`);
        }
        components.add(callee.name);
        callee.__jsx = true;
        const call = t.callExpression(callee, [attrs, ...children]);
        call.__key = key;
        call.__tag = tag;
        p.replaceWith(call);
      },
    },
    ExpressionStatement(p) {
      const ex = p.node.expression;
      if (t.isCallExpression(ex) && t.isMemberExpression(ex.callee) && isE(p, ex.callee.object) && ex.callee.property.name === "s" && t.isArrayExpression(ex.arguments[0])) {
        const els = ex.arguments[0].elements;
        const out = [];
        for (let i = 0; i < els.length; ) {
          const name = els[i].value;
          const kind = els[i + 1];
          let val = els[i + 2];
          if (t.isNumericLiteral(kind)) i += 3;
          else {
            val = t.isArrowFunctionExpression(kind) ? kind.body : kind;
            i += 2;
          }
          if (name === "default") out.push(t.exportDefaultDeclaration(t.isFunctionExpression(val) ? t.functionDeclaration(val.id || t.identifier("Tool"), val.params, val.body) : val));
          else if (t.isIdentifier(val)) out.push(t.exportNamedDeclaration(null, [t.exportSpecifier(t.identifier(val.name), t.identifier(name))]));
          else out.push(t.exportNamedDeclaration(t.variableDeclaration("const", [t.variableDeclarator(t.identifier(name), val)])));
        }
        p.replaceWithMultiple(out);
      }
    },
  });
  const body = t.isBlockStatement(fp.node.body) ? fp.node.body.body : [t.expressionStatement(fp.node.body)];
  const prog = t.file(t.program(body.filter((s) => !(t.isExpressionStatement(s) && t.isStringLiteral(s.expression)))));
  prog.program.directives = [];
  return { ast: prog, imports, used, components: [...components] };
}

export async function decompile(id) {
  const m = mods[id];
  globalThis.__aliases = new Set();
  const { ast, used, components } = prep(m.code);
  const res = transformFromAstSync(ast, null, { plugins: [[jsxPlugin, { components }]], code: false, ast: true, configFile: false, babelrc: false });
  let code = generate(res.ast, { comments: true, jsescOption: { minimal: true } }).code;
  const header = Object.entries(used)
    .map(([mid, names]) => `import { ${[...names].join(", ")} } from "@jk/${mid}"; // exports: ${exportsOf(mid).slice(0, 12).join(",")}`)
    .join("\n");
  const local = globalThis.__aliases.size ? ` · local components: ${[...globalThis.__aliases].join(", ")}` : "";
  code = `// module ${id} (${m.chunk})${local}\n${header}\n${code}`;
  try {
    return await prettier.format(code, { parser: "babel", printWidth: 180, objectWrap: "collapse" });
  } catch (e) {
    return code;
  }
}

