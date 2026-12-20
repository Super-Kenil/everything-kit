import Papa from "papaparse";

export interface JsonErrorInfo {
  message: string;
  offset: number;
  line: number;
  column: number;
}

class JsonSyntaxError extends Error {
  offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

const describeChar = (ch: string | undefined) =>
  ch === undefined ? "end of input" : ch === "\n" ? "a line break" : ch === "'" ? "a single quote (JSON strings require double quotes)" : `“${ch}”`;

function lineColAt(text: string, offset: number) {
  let line = 1;
  let lastNl = -1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) {
      line++;
      lastNl = i;
    }
  }
  return { line, column: offset - lastNl };
}

export function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: JsonErrorInfo } {
  try {
    return { ok: true, value: JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text) };
  } catch (err) {
    try {
      let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
      const len = text.length;
      const skipWs = () => {
        while (i < len) {
          const c = text.charCodeAt(i);
          if (c === 32 || c === 9 || c === 10 || c === 13) i++;
          else break;
        }
      };
      const fail = (msg: string, pos = i): never => {
        throw new JsonSyntaxError(msg, pos);
      };

      const readString = () => {
        const start = i;
        i++;
        while (i < len) {
          const ch = text[i];
          if (ch === '"') {
            i++;
            return;
          }
          if (ch === "\\") {
            const esc = text[i + 1];
            if (esc === "u") {
              if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) fail("Invalid \\u escape: expected 4 hex digits.", i);
              i += 6;
            } else if (esc !== undefined && '"\\/bfnrt'.includes(esc)) {
              i += 2;
            } else {
              fail(`Invalid escape sequence “\\${esc ?? ""}”.`, i);
            }
            continue;
          }
          if (ch === "\n") fail("Unterminated string: strings cannot contain raw line breaks.", i);
          if (ch.charCodeAt(0) < 32) fail("Control characters must be escaped inside strings.", i);
          i++;
        }
        fail("Unterminated string.", start);
      };

      const readNumber = () => {
        const start = i;
        if (text[i] === "-") i++;
        if (text[i] === "0") {
          i++;
          if (/\d/.test(text[i] ?? "")) fail("Numbers cannot have leading zeros.", start);
        } else if (/[1-9]/.test(text[i] ?? "")) {
          while (/\d/.test(text[i] ?? "")) i++;
        } else {
          fail("Invalid number.", start);
        }
        if (text[i] === ".") {
          i++;
          if (!/\d/.test(text[i] ?? "")) fail("Expected digits after the decimal point.");
          while (/\d/.test(text[i] ?? "")) i++;
        }
        if (text[i] === "e" || text[i] === "E") {
          i++;
          if (text[i] === "+" || text[i] === "-") i++;
          if (!/\d/.test(text[i] ?? "")) fail("Expected digits in exponent.");
          while (/\d/.test(text[i] ?? "")) i++;
        }
      };

      const readValue = (depth: number): void => {
        if (depth > 10000) fail("Nesting is too deep.");
        skipWs();
        const ch = text[i];
        if (ch === "{") readObject(depth);
        else if (ch === "[") readArray(depth);
        else if (ch === '"') readString();
        else if (ch === "-" || (ch >= "0" && ch <= "9")) readNumber();
        else if (text.startsWith("true", i)) i += 4;
        else if (text.startsWith("false", i)) i += 5;
        else if (text.startsWith("null", i)) i += 4;
      };

      const readObject = (depth: number) => {
        i++;
        skipWs();
        if (text[i] === "}") {
          i++;
          return;
        }
        while (true) {
          skipWs();
          if (text[i] !== '"') {
            if (text[i] === "}") fail("Trailing comma before “}” is not allowed in JSON.");
            if (/[A-Za-z_$]/.test(text[i] ?? "")) fail("Object keys must be double-quoted strings.");
            fail(`Expected a property name in double quotes, found ${describeChar(text[i])}.`);
          }
          readString();
          skipWs();
          if (text[i] !== ":") fail(`Expected “:” after property name, found ${describeChar(text[i])}.`);
          i++;
          readValue(depth + 1);
          skipWs();
          if (text[i] === ",") {
            i++;
            continue;
          }
          if (text[i] === "}") {
            i++;
            return;
          }
          fail(`Expected “,” or “}” after property value, found ${describeChar(text[i])}.`);
        }
      };

      const readArray = (depth: number) => {
        i++;
        skipWs();
        if (text[i] === "]") {
          i++;
          return;
        }
        while (true) {
          skipWs();
          if (text[i] === "]") fail("Trailing comma before “]” is not allowed in JSON.");
          readValue(depth + 1);
          skipWs();
          if (text[i] === ",") {
            i++;
            continue;
          }
          if (text[i] === "]") {
            i++;
            return;
          }
          fail(`Expected “,” or “]” after array element, found ${describeChar(text[i])}.`);
        }
      };

      skipWs();
      if (i >= len) fail("The input is empty.");
      readValue(0);
      skipWs();
      if (i < len) fail(`Unexpected ${describeChar(text[i])} after the end of the JSON value.`);
    } catch (syntaxErr) {
      if (syntaxErr instanceof JsonSyntaxError) {
        return {
          ok: false,
          error: { message: syntaxErr.message, offset: syntaxErr.offset, ...lineColAt(text, syntaxErr.offset) },
        };
      }
    }
    return { ok: false, error: { message: (err as Error).message, offset: 0, line: 1, column: 1 } };
  }
}

export function jsonStats(val: unknown) {
  const stats = { depth: 0, objects: 0, arrays: 0, keys: 0, uniqueKeys: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0 };
  const keys = new Set<string>();
  const stack: Array<[unknown, number]> = [[val, 1]];
  while (stack.length) {
    const [cur, depth] = stack.pop()!;
    if (depth > stats.depth) stats.depth = depth;
    if (Array.isArray(cur)) {
      stats.arrays++;
      for (let i = cur.length - 1; i >= 0; i--) stack.push([cur[i], depth + 1]);
    } else if (cur && typeof cur === "object") {
      stats.objects++;
      for (const [k, v] of Object.entries(cur as Record<string, unknown>)) {
        stats.keys++;
        keys.add(k);
        stack.push([v, depth + 1]);
      }
    } else if (typeof cur === "string") stats.strings++;
    else if (typeof cur === "number") stats.numbers++;
    else if (typeof cur === "boolean") stats.booleans++;
    else stats.nulls++;
  }
  stats.uniqueKeys = keys.size;
  return stats;
}

export function parseJsonLines(text: string): { ok: true; value: unknown[] } | { ok: false; error: JsonErrorInfo } {
  const out: unknown[] = [];
  const lines = text.split(/\r?\n/);
  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim()) {
      const parsed = parseJson(line);
      if (!parsed.ok) return { ok: false, error: { ...parsed.error, line: i + 1, offset: offset + parsed.error.offset } };
      out.push(parsed.value);
    }
    offset += line.length + 1;
  }
  return { ok: true, value: out };
}

export function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === "object") {
    return Object.fromEntries(
      Object.keys(val as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeysDeep((val as Record<string, unknown>)[k])])
    );
  }
  return val;
}

export function findRecords(val: unknown): { path: string; records: unknown[] } | null {
  if (Array.isArray(val)) return { path: "$", records: val };
  if (val && typeof val === "object") {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (Array.isArray(v) && v.length && typeof v[0] === "object") return { path: `$.${k}`, records: v };
    }
    return { path: "$", records: [val] };
  }
  return null;
}

function flattenValue(val: unknown, prefix = "", out: Record<string, unknown> = {}, depth = 0): Record<string, unknown> {
  if (val === null || typeof val !== "object" || depth > 32) {
    out[prefix || "value"] = val;
    return out;
  }
  if (Array.isArray(val)) {
    if (val.every((x) => x === null || typeof x !== "object")) out[prefix || "value"] = val.join("; ");
    else val.forEach((item, i) => flattenValue(item, prefix ? `${prefix}.${i}` : String(i), out, depth + 1));
    return out;
  }
  const entries = Object.entries(val as Record<string, unknown>);
  if (!entries.length && prefix) out[prefix] = "";
  for (const [k, v] of entries) flattenValue(v, prefix ? `${prefix}.${k}` : k, out, depth + 1);
  return out;
}

export function toTable(records: unknown[], { flat = true } = {}) {
  const columns: string[] = [];
  const seen = new Set<string>();
  const rows = records.map((rec) => {
    const obj = flat
      ? flattenValue(rec)
      : rec && typeof rec === "object" && !Array.isArray(rec)
        ? (rec as Record<string, unknown>)
        : { value: rec };
    for (const k of Object.keys(obj)) {
      if (!seen.has(k)) {
        seen.add(k);
        columns.push(k);
      }
    }
    return obj;
  });
  return { columns, rows };
}

export function csvToJson(text: string, opts: { delimiter?: string; inferTypes?: boolean; nest?: boolean } = {}) {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), { header: true, skipEmptyLines: true, delimiter: opts.delimiter || "" });
  const errors = parsed.errors.slice(0, 5).map((e) => `Row ${(e.row ?? 0) + 2}: ${e.message}`);
  const data = parsed.data.map((row) => {
    const obj: Record<string, unknown> = {};
    for (const [key, raw] of Object.entries(row)) {
      const s = raw ?? "";
      const val: unknown = opts.inferTypes
        ? s === ""
          ? null
          : s === "true"
            ? true
            : s === "false"
              ? false
              : s === "null"
                ? null
                : /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(s) && s.length < 16
                  ? Number(s)
                  : s
        : raw;

      if (opts.nest && key.includes(".")) {
        const parts = key.split(".");
        let target: Record<string, unknown> = obj;
        for (let i = 0; i < parts.length - 1; i++) {
          const p = parts[i];
          if (typeof target[p] !== "object" || target[p] === null) target[p] = {};
          target = target[p] as Record<string, unknown>;
        }
        target[parts[parts.length - 1]] = val;
      } else {
        obj[key] = val;
      }
    }
    return obj;
  });
  return { data, errors };
}

export function jsonToCsv(val: unknown, opts: { flat?: boolean; delimiter?: string } = {}) {
  const found = findRecords(val);
  if (!found) throw new Error("This JSON value is not an object or array, so it can't be turned into rows.");
  const { columns, rows } = toTable(found.records, { flat: opts.flat ?? true });
  return Papa.unparse(
    {
      fields: columns,
      data: rows.map((r) =>
        columns.map((c) => {
          const v = r[c];
          return v == null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
        })
      ),
    },
    { delimiter: opts.delimiter ?? ",", newline: "\n" }
  );
}
