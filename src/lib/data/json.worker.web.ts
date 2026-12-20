import { dump } from "js-yaml";
import { exposeWorker } from "@/lib/workers/expose";
import { csvToJson, jsonStats, jsonToCsv, parseJson, parseJsonLines, sortKeysDeep } from "./json-utils";

interface SchemaNode {
  type?: string | string[];
  format?: string;
  properties?: Record<string, SchemaNode>;
  required?: string[];
  items?: SchemaNode;
  anyOf?: SchemaNode[];
}

const STRING_FORMATS: Array<[string, RegExp]> = [
  ["date-time", /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/],
  ["date", /^\d{4}-\d{2}-\d{2}$/],
  ["email", /^[^\s@]+@[^\s@]+\.[^\s@]+$/],
  ["uri", /^[a-z][a-z0-9+.-]*:\/\/[^\s]+$/i],
  ["uuid", /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i],
  ["ipv4", /^(\d{1,3}\.){3}\d{1,3}$/],
];

const schemaTypes = (s: SchemaNode): string[] => (s.type === undefined ? [] : Array.isArray(s.type) ? s.type : [s.type]);

function mergeSchemas(a: SchemaNode, b: SchemaNode): SchemaNode {
  const ta = schemaTypes(a);
  const tb = schemaTypes(b);
  if (!ta.length) return b;
  if (!tb.length) return a;
  if (ta.length === 1 && tb.length === 1 && ta[0] === tb[0]) {
    const t = ta[0];
    if (t === "object") {
      const props: Record<string, SchemaNode> = { ...a.properties };
      for (const [k, v] of Object.entries(b.properties ?? {})) props[k] = props[k] ? mergeSchemas(props[k], v) : v;
      return { type: "object", properties: props, required: (a.required ?? []).filter((k) => b.required?.includes(k)) };
    }
    if (t === "array") return { type: "array", items: mergeSchemas(a.items ?? {}, b.items ?? {}) };
    if (t === "string") return a.format === b.format ? a : { type: "string" };
    return a;
  }
  const merged = new Set([...ta, ...tb]);
  if (merged.has("integer") && merged.has("number")) merged.delete("integer");
  if ([a, b].some((s) => schemaTypes(s).some((t) => t === "object" || t === "array"))) {
    return { anyOf: [a, b] };
  }
  const arr = [...merged];
  return { type: arr.length === 1 ? arr[0] : arr };
}

function inferSchema(val: unknown): SchemaNode {
  const kind = val === null ? "null" : Array.isArray(val) ? "array" : typeof val === "number" ? (Number.isInteger(val) ? "integer" : "number") : typeof val;
  if (kind === "object") {
    const rec = val as Record<string, unknown>;
    const props: Record<string, SchemaNode> = {};
    for (const k of Object.keys(rec)) props[k] = inferSchema(rec[k]);
    return { type: "object", properties: props, required: Object.keys(rec) };
  }
  if (kind === "array") {
    const arr = val as unknown[];
    return arr.length ? { type: "array", items: arr.map(inferSchema).reduce(mergeSchemas) } : { type: "array", items: {} };
  }
  if (kind === "string") {
    const match = STRING_FORMATS.find(([, re]) => re.test(val as string));
    return match ? { type: "string", format: match[0] } : { type: "string" };
  }
  return { type: kind };
}

const parseInput = ({ text, lines }: { text: string; lines?: boolean }) => (lines ? parseJsonLines(text) : parseJson(text));

exposeWorker({
  analyze(args: { text: string; lines?: boolean }) {
    const parsed = parseInput(args);
    return parsed.ok
      ? { ok: true, stats: jsonStats(parsed.value), bytes: new TextEncoder().encode(args.text).length }
      : { ok: false, error: parsed.error };
  },

  format(args: { text: string; lines?: boolean; sortKeys?: boolean; indent: number }) {
    const parsed = parseInput(args);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const value = args.sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    if (args.lines && Array.isArray(value) && args.indent === 0) {
      return { ok: true, text: value.map((item) => JSON.stringify(item)).join("\n") + "\n" };
    }
    return { ok: true, text: args.indent === 0 ? JSON.stringify(value) : JSON.stringify(value, null, args.indent) };
  },

  schema(args: { text: string; lines?: boolean }) {
    const parsed = parseInput(args);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    return {
      ok: true,
      text: JSON.stringify({ $schema: "https://json-schema.org/draft/2020-12/schema", ...inferSchema(parsed.value) }, null, 2),
    };
  },

  yaml(args: { text: string; lines?: boolean }) {
    const parsed = parseInput(args);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    return { ok: true, text: dump(parsed.value, { lineWidth: 120, noRefs: true }) };
  },

  csv(args: { text: string; lines?: boolean; delimiter?: string }) {
    const parsed = parseInput(args);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    return { ok: true, text: jsonToCsv(parsed.value, { delimiter: args.delimiter }) };
  },

  fromCsv(args: { text: string; delimiter?: string; inferTypes?: boolean; nest?: boolean; indent?: number }) {
    const { data, errors } = csvToJson(args.text, args);
    return { text: JSON.stringify(data, null, args.indent ?? 2), rows: data.length, errors };
  },
});
