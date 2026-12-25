"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";

const OPS = [
  { value: "minify", label: "Minify" },
  { value: "sort", label: "Sort keys" },
  { value: "flatten", label: "Flatten" },
  { value: "unflatten", label: "Unflatten" },
  { value: "escape", label: "Escape as string" },
  { value: "unescape", label: "Unescape string" },
  { value: "path", label: "JSONPath query" },
  { value: "typescript", label: "To TypeScript" },
] as const;

type TransformOp = (typeof OPS)[number]["value"];

const SAMPLE_DATA = `{
  "store": {
    "name": "Corner Books",
    "open": true,
    "book": [
      { "title": "Sayings of the Century", "author": "Nigel Rees", "price": 8.95 },
      { "title": "Moby Dick", "author": "Herman Melville", "price": 8.99, "isbn": "0-553-21311-3" },
      { "title": "The Lord of the Rings", "author": "J. R. R. Tolkien", "price": 22.99, "isbn": "0-395-19395-8" }
    ]
  }
}`;

function describeJsonError(src: string, err: Error): string {
  const msg = err.message;
  const posMatch = msg.match(/position (\d+)/);
  if (posMatch) {
    const offset = Number(posMatch[1]);
    const lines = src.slice(0, offset).split("\n");
    return `Invalid JSON at line ${lines.length}, column ${lines[lines.length - 1].length + 1}`;
  }
  const lc = msg.match(/line (\d+) column (\d+)/);
  return lc ? `Invalid JSON at line ${lc[1]}, column ${lc[2]}` : "Invalid JSON";
}

function sortDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortDeep);
  if (val && typeof val === "object") {
    const obj = val as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(obj)
        .sort((a, b) => a.localeCompare(b))
        .map((k) => [k, sortDeep(obj[k])]),
    );
  }
  return val;
}

function flattenJson(val: unknown, sep = "."): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (curr: unknown, path: string) => {
    if (Array.isArray(curr)) {
      if (!curr.length) out[path] = [];
      curr.forEach((item, idx) => walk(item, `${path}[${idx}]`));
    } else if (curr && typeof curr === "object") {
      const obj = curr as Record<string, unknown>;
      const keys = Object.keys(obj);
      if (!keys.length && path) out[path] = {};
      for (const k of keys) walk(obj[k], path ? `${path}${sep}${k}` : k);
    } else {
      out[path || "$"] = curr;
    }
  };
  walk(val, "");
  return out;
}

function unflattenJson(obj: Record<string, unknown>, sep = "."): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  const escaped = sep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tokenRe = new RegExp(`[^${escaped}[\\]]+|\\[(\\d+)\\]`, "g");
  for (const [key, val] of Object.entries(obj)) {
    const segments = [...key.matchAll(tokenRe)].map((m) => (m[1] !== undefined ? Number(m[1]) : m[0]));
    let cursor: Record<string | number, unknown> = root;
    segments.forEach((seg, idx) => {
      if (idx === segments.length - 1) {
        cursor[seg] = val;
        return;
      }
      const nextIsIdx = typeof segments[idx + 1] === "number";
      if (cursor[seg] === undefined || typeof cursor[seg] !== "object" || cursor[seg] === null) {
        cursor[seg] = nextIsIdx ? [] : {};
      }
      cursor = cursor[seg] as Record<string | number, unknown>;
    });
  }
  return root;
}

function jsonToTs(val: unknown, rootName = "Root"): string {
  const interfaces = new Map<string, string>();
  const pascal = (raw: string) =>
    raw.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, c: string) => c.toUpperCase()).replace(/^[^A-Za-z_]/, "_$&") || "Item";

  const inferType = (node: unknown, hint: string): string => {
    if (node === null) return "null";
    if (Array.isArray(node)) {
      if (!node.length) return "unknown[]";
      const objs = node.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object" && !Array.isArray(x)));
      const primTypes = new Set(
        node.filter((x) => !(x && typeof x === "object" && !Array.isArray(x))).map((x) => inferType(x, hint)),
      );
      if (objs.length) primTypes.add(makeInterface(objs, hint.replace(/s$/, "") || hint));
      const union = [...primTypes].join(" | ");
      return primTypes.size > 1 ? `(${union})[]` : `${union}[]`;
    }
    return typeof node === "object" ? makeInterface([node as Record<string, unknown>], hint) : typeof node;
  };

  const makeInterface = (objs: Array<Record<string, unknown>>, hint: string): string => {
    const base = pascal(hint);
    let name = base;
    let n = 2;
    while (interfaces.has(name)) name = `${base}${n++}`;
    interfaces.set(name, "");
    const allKeys = [...new Set(objs.flatMap((o) => Object.keys(o)))];
    const props = allKeys.map((k) => {
      const presentIn = objs.filter((o) => k in o);
      const valTypes = [...new Set(presentIn.map((o) => inferType(o[k], k)))];
      const opt = presentIn.length < objs.length ? "?" : "";
      const keyName = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${keyName}${opt}: ${valTypes.join(" | ")};`;
    });
    interfaces.set(name, `export interface ${name} {\n${props.join("\n")}\n}`);
    return name;
  };

  const rootType = inferType(val, rootName);
  const decls = [...interfaces.values()].reverse().join("\n\n");
  return interfaces.has(rootType) ? decls : `${decls ? `${decls}\n\n` : ""}export type ${pascal(rootName)} = ${rootType};`;
}

function queryJsonPath(root: unknown, query: string): Array<{ path: string; value: unknown }> {
  const expr = query.trim();
  if (!expr.startsWith("$")) throw new Error("JSONPath expressions start with $");
  let pos = 1;
  let nodes: Array<{ path: string; value: unknown }> = [{ path: "$", value: root }];

  const children = (node: { path: string; value: unknown }) => {
    const v = node.value;
    if (Array.isArray(v)) return v.map((item, idx) => ({ path: `${node.path}[${idx}]`, value: item }));
    if (v && typeof v === "object") {
      return Object.entries(v as Record<string, unknown>).map(([k, val]) => ({ path: `${node.path}.${k}`, value: val }));
    }
    return [];
  };
  const deep = (node: { path: string; value: unknown }): Array<{ path: string; value: unknown }> => [
    node,
    ...children(node).flatMap(deep),
  ];
  const stepProp = (node: { path: string; value: unknown }, key: string) => {
    const v = node.value;
    if (key === "*") return children(node);
    if (Array.isArray(v) && key === "length") return [{ path: `${node.path}.length`, value: v.length }];
    if (v && typeof v === "object" && !Array.isArray(v) && key in v) {
      return [{ path: `${node.path}.${key}`, value: (v as Record<string, unknown>)[key] }];
    }
    return [];
  };

  const stepBracket = (inner: string, node: { path: string; value: unknown }) => {
    const trimmed = inner.trim();
    if (trimmed === "*") return children(node);
    if (trimmed.startsWith("?(") && trimmed.endsWith(")")) {
      const m = trimmed.slice(2, -1).trim().match(/^@\.([\w$]+)(?:\s*(==|!=|<=|>=|<|>)\s*(.+))?$/);
      if (!m) throw new Error(`Unsupported filter ${trimmed}`);
      const [, field, op, rawLit] = m;
      const cmp = rawLit === undefined ? undefined : JSON.parse(rawLit.trim().replace(/^'(.*)'$/, '"$1"'));
      return children(node).filter((child) => {
        const val =
          child.value && typeof child.value === "object" && !Array.isArray(child.value)
            ? (child.value as Record<string, unknown>)[field]
            : undefined;
        if (!op) return val !== undefined;
        switch (op) {
          case "==": return val === cmp;
          case "!=": return val !== cmp;
          case "<": return (val as number) < cmp;
          case "<=": return (val as number) <= cmp;
          case ">": return (val as number) > cmp;
          default: return (val as number) >= cmp;
        }
      });
    }
    const slice = trimmed.match(/^(-?\d*):(-?\d*)(?::(\d+))?$/);
    if (slice && Array.isArray(node.value)) {
      const len = node.value.length;
      const bound = (raw: string, fallback: number) =>
        raw === "" ? fallback : Number(raw) < 0 ? Math.max(0, len + Number(raw)) : Math.min(len, Number(raw));
      const start = bound(slice[1], 0);
      const stop = bound(slice[2], len);
      const step = Number(slice[3] || 1);
      const out: Array<{ path: string; value: unknown }> = [];
      for (let i = start; i < stop; i += step) out.push({ path: `${node.path}[${i}]`, value: node.value[i] });
      return out;
    }
    return trimmed.split(",").flatMap((part) => {
      const tok = part.trim();
      if (/^-?\d+$/.test(tok) && Array.isArray(node.value)) {
        const idx = Number(tok) < 0 ? node.value.length + Number(tok) : Number(tok);
        return idx >= 0 && idx < node.value.length ? [{ path: `${node.path}[${idx}]`, value: node.value[idx] }] : [];
      }
      return stepProp(node, tok.replace(/^['"]|['"]$/g, ""));
    });
  };

  while (pos < expr.length) {
    if (expr.startsWith("..", pos)) {
      pos += 2;
      nodes = nodes.flatMap(deep);
      if (expr[pos] === "[") continue;
      const m = expr.slice(pos).match(/^(\*|[\w$-]+)/);
      if (!m) throw new Error(`Expected a name after .. at ${pos}`);
      pos += m[0].length;
      nodes = nodes.flatMap((n) => (m[0] === "*" ? children(n) : stepProp(n, m[0])));
    } else if (expr[pos] === ".") {
      const m = expr.slice(pos + 1).match(/^(\*|[\w$-]+)/);
      if (!m) throw new Error(`Expected a name after . at ${pos}`);
      pos += 1 + m[0].length;
      nodes = nodes.flatMap((n) => stepProp(n, m[0]));
    } else if (expr[pos] === "[") {
      let depth = 0;
      let end = pos;
      for (; end < expr.length; end++) {
        if (expr[end] === "[") depth++;
        else if (expr[end] === "]" && --depth === 0) break;
      }
      if (end >= expr.length) throw new Error("Unclosed [");
      const inner = expr.slice(pos + 1, end);
      pos = end + 1;
      nodes = nodes.flatMap((n) => stepBracket(inner, n));
    } else {
      throw new Error(`Unexpected “${expr[pos]}” at position ${pos}`);
    }
  }
  return nodes;
}

export default function JsonTransformTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [op, setOp] = useState<TransformOp>(
    presetString(
      preset,
      "op",
      OPS.map((o) => o.value),
    ) ?? "minify",
  );
  const [input, setInput] = useState(() =>
    op === "unescape"
      ? '"Line one\\nLine \\"two\\" \\u00e9"'
      : op === "escape"
        ? 'He said "hello"\nand left.'
        : op === "unflatten"
          ? '{\n  "user.name": "Ada",\n  "user.langs[0]": "en",\n  "user.langs[1]": "fr"\n}'
          : SAMPLE_DATA,
  );
  const [pathExpr, setPathExpr] = useState("$.store.book[?(@.price < 10)].title");
  const [sep, setSep] = useState(".");
  const [indent, setIndent] = useState<"2" | "4">("2");

  useTextHandoff(initial, setInput);

  const result = useMemo<{ out: string; error: string | null; count?: number }>(() => {
    if (!input.trim()) return { out: "", error: null };
    if (op === "escape") return { out: JSON.stringify(input), error: null };
    if (op === "unescape") {
      try {
        const trimmed = input.trim();
        const quoted = trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed : `"${trimmed.replace(/(^|[^\\])"/g, '$1\\"')}"`;
        return { out: JSON.parse(quoted) as string, error: null };
      } catch {
        return { out: "", error: "This isn't a valid JSON string literal." };
      }
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(input);
    } catch (err) {
      return { out: "", error: describeJsonError(input, err as Error) };
    }
    const formatJson = (val: unknown) => JSON.stringify(val, null, Number(indent));
    try {
      switch (op) {
        case "minify":
          return { out: JSON.stringify(parsed), error: null };
        case "sort":
          return { out: formatJson(sortDeep(parsed)), error: null };
        case "flatten":
          return { out: formatJson(flattenJson(parsed, sep)), error: null };
        case "unflatten":
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            return { out: "", error: "Unflatten needs an object of path → value pairs." };
          }
          return { out: formatJson(unflattenJson(parsed as Record<string, unknown>, sep)), error: null };
        case "typescript":
          return { out: jsonToTs(parsed), error: null };
        case "path": {
          const hits = queryJsonPath(parsed, pathExpr);
          return { out: formatJson(hits.map((h) => h.value)), error: null, count: hits.length };
        }
      }
    } catch (err) {
      return { out: "", error: (err as Error).message };
    }
    return { out: "", error: null };
  }, [input, op, pathExpr, sep, indent]);

  const inBytes = new TextEncoder().encode(input).length;
  const outBytes = new TextEncoder().encode(result.out).length;

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : op === "minify" && result.out
        ? `${inBytes.toLocaleString()} → ${outBytes.toLocaleString()} bytes (−${inBytes ? Math.round((1 - outBytes / inBytes) * 100) : 0}%)`
        : op === "path"
          ? `${result.count ?? 0} match${result.count === 1 ? "" : "es"}`
          : "Valid JSON",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={op === "escape" ? "Text" : "JSON"}
      outputLabel={op === "typescript" ? "TypeScript" : op === "unescape" ? "Text" : op === "path" ? "Matches" : "Result"}
      outputMeta={result.error ? <span className="text-danger">{result.error}</span> : undefined}
      downloadName={op === "typescript" ? "types.ts" : "result.json"}
      options={
        <>
          <Field label="Operation">
            {(id) => (
              <Select id={id} value={op} onChange={(e) => setOp(e.target.value as TransformOp)}>
                {OPS.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {op === "path" && (
            <Field label="JSONPath" className="min-w-[280px] flex-1" hint="Supports $ . .. * [n] [a:b] ['key'] [?(@.x < 1)]">
              {(id) => <Input id={id} value={pathExpr} onChange={(e) => setPathExpr(e.target.value)} className="font-mono" />}
            </Field>
          )}
          {(op === "flatten" || op === "unflatten") && (
            <Field label="Separator">
              <SegmentedControl
                label="Separator"
                size="xs"
                value={sep}
                onChange={setSep}
                options={[
                  { value: ".", label: "a.b" },
                  { value: "_", label: "a_b" },
                  { value: "/", label: "a/b" },
                ]}
              />
            </Field>
          )}
          {["sort", "flatten", "unflatten", "path"].includes(op) && (
            <Field label="Indent">
              <SegmentedControl
                label="Indent"
                size="xs"
                value={indent}
                onChange={setIndent}
                options={[
                  { value: "2", label: "2" },
                  { value: "4", label: "4" },
                ]}
              />
            </Field>
          )}
        </>
      }
    />
  );
}
