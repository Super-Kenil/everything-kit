import { useMemo, useState } from "react";
import { dump, JSON_SCHEMA, load } from "js-yaml";
import * as UI from "one/ui";
import { format as formatSql } from "sql-formatter";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { applyClean, parseCsv, profileDataset, toDelimited, toJsonRecords } from "@/lib/data/csv-engine";
import { csvToJson, jsonStats, jsonToCsv, parseJson, sortKeysDeep } from "@/lib/data/json-utils";
import { FIELD_KINDS, generateRows, rowsToCsv, rowsToTs, type MockFieldSpec } from "@/lib/dev/mock";
import { inClause, jsonToTable, toInserts } from "@/lib/dev/sql-gen";
import { formatByteSize, pickSingleDocument, readPickedFileText, shareFileUri, writeTempTextFile } from "@/lib/mobile/files";
import {
  ActionButton,
  CopyShareBar,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  SwitchRow,
  ToolCard,
  uiPalette,
  uiStyles,
} from "../MobileToolParts";

function flattenJsonObj(val: unknown, prefix = "", out: Record<string, unknown> = {}): Record<string, unknown> {
  if (val === null || typeof val !== "object") {
    out[prefix || "value"] = val;
    return out;
  }
  if (Array.isArray(val)) {
    val.forEach((item, i) => flattenJsonObj(item, prefix ? `${prefix}[${i}]` : `[${i}]`, out));
    if (!val.length && prefix) out[prefix] = [];
    return out;
  }
  const entries = Object.entries(val as Record<string, unknown>);
  if (!entries.length && prefix) out[prefix] = {};
  for (const [k, v] of entries) flattenJsonObj(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

function unflattenJsonObj(flat: Record<string, unknown>): Record<string, unknown> {
  const root: Record<string, unknown> = {};
  for (const [path, val] of Object.entries(flat)) {
    const parts = path.split(".");
    let cur: Record<string, unknown> = root;
    for (let i = 0; i < parts.length - 1; i++) {
      const k = parts[i];
      if (!cur[k] || typeof cur[k] !== "object" || Array.isArray(cur[k])) cur[k] = {};
      cur = cur[k] as Record<string, unknown>;
    }
    cur[parts[parts.length - 1]] = val;
  }
  return root;
}

function jsonToTsInterfaces(val: unknown, rootName = "Root"): string {
  const inferType = (v: unknown): string => {
    if (v === null) return "null";
    if (Array.isArray(v)) {
      if (!v.length) return "unknown[]";
      const types = [...new Set(v.map((x) => inferType(x)))];
      return `${types.length === 1 ? types[0] : `(${types.join(" | ")})`}[]`;
    }
    if (typeof v === "object") {
      const fields = Object.entries(v as Record<string, unknown>).map(([k, fv]) => `  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)}: ${inferType(fv)};`);
      return `{\n${fields.join("\n")}\n}`;
    }
    return typeof v;
  };
  return `export type ${rootName} = ${inferType(val)};\n`;
}

function jsonSchemaQuick(val: unknown): Record<string, unknown> {
  if (val === null) return { type: "null" };
  if (Array.isArray(val)) return { type: "array", items: val.length ? jsonSchemaQuick(val[0]) : {} };
  if (typeof val === "object") {
    const entries = Object.entries(val as Record<string, unknown>);
    return {
      type: "object",
      properties: Object.fromEntries(entries.map(([k, v]) => [k, jsonSchemaQuick(v)])),
      required: entries.map(([k]) => k),
    };
  }
  return { type: typeof val };
}

function simpleJsonPath(val: unknown, path: string): unknown {
  const clean = path.trim().replace(/^\$\.?/, "");
  if (!clean) return val;
  let cur: unknown = val;
  for (const part of clean.split(".")) {
    if (cur == null) return undefined;
    const arrMatch = part.match(/^(.*)\[(\d+|\*)\]$/);
    if (arrMatch) {
      const [, prop, idx] = arrMatch;
      if (prop && typeof cur === "object") cur = (cur as Record<string, unknown>)[prop];
      if (!Array.isArray(cur)) return undefined;
      if (idx === "*") return cur;
      cur = cur[Number(idx)];
    } else if (typeof cur === "object") {
      cur = (cur as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return cur;
}

function xmlToJsonSimple(xml: string): unknown {
  const stripDecl = xml.replace(/<\?[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  let pos = 0;
  const parseNode = (): unknown => {
    const start = stripDecl.indexOf("<", pos);
    if (start < 0) return stripDecl.slice(pos).trim();
    const openEnd = stripDecl.indexOf(">", start);
    if (openEnd < 0) throw new Error("Unclosed XML tag");
    const tagBody = stripDecl.slice(start + 1, openEnd).trim();
    if (tagBody.startsWith("/")) throw new Error(`Unexpected closing tag </${tagBody.slice(1)}>`);
    const selfClose = tagBody.endsWith("/");
    const rawTag = (selfClose ? tagBody.slice(0, -1) : tagBody).trim();
    const spaceIdx = rawTag.search(/\s/);
    const name = spaceIdx < 0 ? rawTag : rawTag.slice(0, spaceIdx);
    const attrStr = spaceIdx < 0 ? "" : rawTag.slice(spaceIdx + 1);
    const attrs: Record<string, string> = {};
    for (const m of attrStr.matchAll(/([A-Za-z_][\w:.-]*)=["']([^"']*)["']/g)) {
      attrs[m[1]] = m[2];
    }
    pos = openEnd + 1;
    if (selfClose) return { name, value: Object.keys(attrs).length ? { _attributes: attrs } : "" };

    const children: Record<string, unknown[]> = {};
    let textBuf = "";
    while (pos < stripDecl.length) {
      const nextTag = stripDecl.indexOf("<", pos);
      if (nextTag < 0) throw new Error(`Unclosed <${name}>`);
      textBuf += stripDecl.slice(pos, nextTag);
      if (stripDecl.startsWith(`</${name}`, nextTag)) {
        const closeEnd = stripDecl.indexOf(">", nextTag);
        if (closeEnd < 0) throw new Error(`Malformed </${name}>`);
        pos = closeEnd + 1;
        break;
      }
      const child = parseNode() as { name: string; value: unknown };
      (children[child.name] ??= []).push(child.value);
    }
    const obj: Record<string, unknown> = {};
    if (Object.keys(attrs).length) obj._attributes = attrs;
    const childKeys = Object.keys(children);
    if (!childKeys.length) {
      const t = textBuf.trim();
      return { name, value: Object.keys(obj).length ? (t ? { ...obj, _text: t } : obj) : t };
    }
    for (const k of childKeys) obj[k] = children[k].length === 1 ? children[k][0] : children[k];
    return { name, value: obj };
  };
  const root = parseNode() as { name: string; value: unknown };
  return { [root.name]: root.value };
}

function jsonToXmlSimple(val: unknown, indent = 0): string {
  const pad = "  ".repeat(indent);
  if (val === null || typeof val !== "object") return String(val ?? "");
  return Object.entries(val as Record<string, unknown>)
    .filter(([k]) => k !== "_attributes" && k !== "_text")
    .map(([k, v]) => {
      if (Array.isArray(v)) return v.map((item) => jsonToXmlSimple({ [k]: item }, indent)).join("\n");
      if (v && typeof v === "object") {
        const rec = v as Record<string, unknown>;
        const attrsObj = rec._attributes as Record<string, string> | undefined;
        const attrStr = attrsObj ? Object.entries(attrsObj).map(([ak, av]) => ` ${ak}="${String(av)}"`).join("") : "";
        const subKeys = Object.keys(rec).filter((sk) => sk !== "_attributes" && sk !== "_text");
        if (!subKeys.length) return `${pad}<${k}${attrStr}>${String(rec._text ?? "")}</${k}>`;
        return `${pad}<${k}${attrStr}>\n${jsonToXmlSimple(rec, indent + 1)}\n${pad}</${k}>`;
      }
      return `${pad}<${k}>${String(v ?? "")}</${k}>`;
    })
    .join("\n");
}

function formatXmlString(xml: string): string {
  const tokens = xml.replace(/>\s*</g, ">\n<").split("\n");
  let depth = 0;
  return tokens
    .map((line) => {
      const t = line.trim();
      if (!t) return "";
      if (/^<\/[^>]+>/.test(t)) depth = Math.max(0, depth - 1);
      const out = `${"  ".repeat(depth)}${t}`;
      if (/^<[^!?/][^>]*[^/]>$/.test(t) && !/<\/[^>]+>$/.test(t)) depth++;
      return out;
    })
    .filter(Boolean)
    .join("\n");
}

function JsonStudioMobile({ slug }: { slug: string }) {
  const initialOp =
    slug === "json-minifier"
      ? "minify"
      : slug === "json-sort-keys"
        ? "sort"
        : slug === "json-flatten"
          ? "flatten"
          : slug === "json-unflatten"
            ? "unflatten"
            : slug === "json-escape"
              ? "escape"
              : slug === "json-unescape"
                ? "unescape"
                : slug === "json-path"
                  ? "path"
                  : slug === "json-to-typescript"
                    ? "ts"
                    : slug === "json-schema"
                      ? "schema"
                      : "format";
  const [op, setOp] = useState(initialOp);
  const [input, setInput] = useState(
    '{\n  "app": "Everything Kit",\n  "offline": true,\n  "user": { "name": "Ada", "roles": ["admin", "dev"] }\n}',
  );
  const [pathQuery, setPathQuery] = useState("$.user.roles[0]");
  const [indent, setIndent] = useState(2);

  const loadFile = async () => {
    const picked = await pickSingleDocument(["application/json", "text/plain", "*/*"]);
    if (picked) setInput(await readPickedFileText(picked.uri));
  };

  const result = useMemo(() => {
    if (op === "escape") return { ok: true as const, text: JSON.stringify(input) };
    if (op === "unescape") {
      try {
        const v = JSON.parse(input.trim().startsWith('"') ? input : `"${input}"`);
        return { ok: true as const, text: String(v) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Failed to unescape" };
      }
    }
    const parsed = parseJson(input);
    if (!parsed.ok) return { ok: false as const, error: `Line ${parsed.error.line}, Col ${parsed.error.column}: ${parsed.error.message}` };
    const v = parsed.value;
    if (op === "minify") return { ok: true as const, text: JSON.stringify(v), stats: jsonStats(v) };
    if (op === "sort") return { ok: true as const, text: JSON.stringify(sortKeysDeep(v), null, indent), stats: jsonStats(v) };
    if (op === "flatten") return { ok: true as const, text: JSON.stringify(flattenJsonObj(v), null, indent), stats: jsonStats(v) };
    if (op === "unflatten") {
      const obj = v && typeof v === "object" && !Array.isArray(v) ? unflattenJsonObj(v as Record<string, unknown>) : v;
      return { ok: true as const, text: JSON.stringify(obj, null, indent), stats: jsonStats(v) };
    }
    if (op === "ts") return { ok: true as const, text: jsonToTsInterfaces(v), stats: jsonStats(v) };
    if (op === "schema") return { ok: true as const, text: JSON.stringify(jsonSchemaQuick(v), null, indent), stats: jsonStats(v) };
    if (op === "path") {
      const res = simpleJsonPath(v, pathQuery);
      return { ok: true as const, text: res === undefined ? "undefined (no match)" : JSON.stringify(res, null, indent), stats: jsonStats(v) };
    }
    return { ok: true as const, text: JSON.stringify(v, null, indent), stats: jsonStats(v) };
  }, [input, op, pathQuery, indent]);

  return (
    <ToolCard title="JSON Studio & Transformer" right={<ActionButton label="Pick JSON" onPress={() => void loadFile()} />}>
      <SegmentedChips
        options={[
          { id: "format", label: "Format" },
          { id: "minify", label: "Minify" },
          { id: "sort", label: "Sort keys" },
          { id: "flatten", label: "Flatten" },
          { id: "unflatten", label: "Unflatten" },
          { id: "ts", label: "To TS" },
          { id: "schema", label: "Schema" },
          { id: "path", label: "JSONPath" },
          { id: "escape", label: "Escape" },
          { id: "unescape", label: "Unescape" },
        ]}
        value={op}
        onChange={setOp}
      />
      <UI.TextArea value={input} onValueChange={setInput} rows={6} style={uiStyles.textArea} />
      {op === "path" && (
        <FieldBlock label="Path expression (e.g. $.user.roles[0])">
          <UI.Input value={pathQuery} onValueChange={setPathQuery} style={uiStyles.input} />
        </FieldBlock>
      )}
      {op === "format" && <SliderRow label="Indent spaces" value={indent} min={2} max={8} step={2} onChange={setIndent} />}
      {!result.ok ? (
        <ErrorBanner message={result.error} />
      ) : (
        <>
          {"stats" in result && result.stats && (
            <StatGrid
              items={[
                { label: "Depth", value: result.stats.depth },
                { label: "Keys", value: result.stats.keys },
                { label: "Objects", value: result.stats.objects },
                { label: "Arrays", value: result.stats.arrays },
              ]}
            />
          )}
          <UI.Code code={result.text} language={op === "ts" ? "typescript" : "json"} showLineNumbers />
          <CopyShareBar text={result.text} />
        </>
      )}
    </ToolCard>
  );
}

function CsvJsonToolsMobile({ slug }: { slug: string }) {
  const initialMode =
    slug === "json-to-csv"
      ? "json-to-csv"
      : slug === "csv-to-json"
        ? "csv-to-json"
        : slug === "csv-to-tsv" || slug === "tsv-to-csv" || slug === "csv-delimiter-converter" || slug === "csv-validator" || slug === "csv-formatter"
          ? "convert"
          : "studio";
  const [mode, setMode] = useState<"studio" | "csv-to-json" | "json-to-csv" | "convert">(initialMode);
  const [input, setInput] = useState(
    initialMode === "json-to-csv"
      ? '[{"name":"Ada","role":"Engineer","score":98},{"name":"Alan","role":"Researcher","score":95}]'
      : "name,role,score\nAda,Engineer,98\nAlan,Researcher,95\nAda,Engineer,98\n,MissingRole,",
  );
  const [outDelim, setOutDelim] = useState(slug === "csv-to-tsv" ? "\t" : ",");
  const [dedupe, setDedupe] = useState(slug === "csv-duplicates");
  const [trimWs, setTrimWs] = useState(slug === "csv-cleaner");
  const [dropEmpty, setDropEmpty] = useState(slug === "csv-missing");
  const [inferTypes, setInferTypes] = useState(true);
  const [fileMeta, setFileMeta] = useState("");

  const pickCsvFile = async () => {
    const f = await pickSingleDocument(["text/csv", "text/tab-separated-values", "application/json", "*/*"]);
    if (!f) return;
    setFileMeta(`${f.name} (${formatByteSize(f.size)})`);
    setInput(await readPickedFileText(f.uri));
  };

  const processed = useMemo(() => {
    if (mode === "json-to-csv") {
      try {
        const parsed = JSON.parse(input);
        return { ok: true as const, out: jsonToCsv(parsed, { flat: true, delimiter: outDelim }) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Invalid JSON" };
      }
    }
    if (mode === "csv-to-json") {
      const res = csvToJson(input, { inferTypes, nest: true });
      return { ok: true as const, out: JSON.stringify(res.data, null, 2), warnings: res.errors };
    }
    const parsed = parseCsv(input, { delimiter: slug === "tsv-to-csv" ? "\t" : "" });
    let ds = parsed.dataset;
    if (trimWs) ds = applyClean(ds, { op: "trim", cols: "all" }).dataset;
    if (dedupe) ds = applyClean(ds, { op: "dedupe" }).dataset;
    if (dropEmpty) ds = applyClean(ds, { op: "removeEmptyRows" }).dataset;
    const profile = profileDataset(ds, parsed.delimiter);
    const out = mode === "studio" && slug === "csv-analyzer" ? toJsonRecords(ds, profile.columns.map((c) => c.type)) : toDelimited(ds, outDelim);
    const numColIdx = profile.columns.findIndex((c) => c.type === "integer" || c.type === "number");
    const chartBars =
      slug === "csv-chart" && numColIdx >= 0
        ? ds.rows.slice(0, 12).map((r, i) => ({
            label: (r[0] || `#${i + 1}`).slice(0, 10),
            val: Number(String(r[numColIdx]).replace(/,/g, "")) || 0,
          }))
        : [];
    return { ok: true as const, out, profile, warnings: parsed.warnings, chartBars };
  }, [input, mode, outDelim, dedupe, trimWs, dropEmpty, inferTypes, slug]);

  const exportFile = async () => {
    if (!processed.ok) return;
    const ext = mode === "csv-to-json" ? "json" : outDelim === "\t" ? "tsv" : "csv";
    const uri = await writeTempTextFile(`export.${ext}`, processed.out);
    await shareFileUri(uri);
  };

  return (
    <ToolCard title="CSV / JSON Data Studio" right={<ActionButton label="Open File" onPress={() => void pickCsvFile()} />}>
      {fileMeta ? <span style={uiStyles.label}>{fileMeta}</span> : null}
      <SegmentedChips
        options={[
          { id: "studio", label: "CSV Profile & Clean" },
          { id: "convert", label: "Delimiter / Format" },
          { id: "csv-to-json", label: "CSV → JSON" },
          { id: "json-to-csv", label: "JSON → CSV" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <UI.TextArea value={input} onValueChange={setInput} rows={5} style={uiStyles.textArea} />
      {mode !== "csv-to-json" && (
        <FieldBlock label="Output delimiter">
          <SegmentedChips
            options={[
              { id: ",", label: "Comma (,)" },
              { id: "\t", label: "Tab (TSV)" },
              { id: ";", label: "Semicolon (;)" },
              { id: "|", label: "Pipe (|)" },
            ]}
            value={outDelim}
            onChange={setOutDelim}
          />
        </FieldBlock>
      )}
      {mode === "studio" || mode === "convert" ? (
        <div style={uiStyles.subCard}>
          <SwitchRow label="Trim whitespace" checked={trimWs} onChange={setTrimWs} />
          <SwitchRow label="Remove duplicate rows" checked={dedupe} onChange={setDedupe} />
          <SwitchRow label="Remove empty rows" checked={dropEmpty} onChange={setDropEmpty} />
        </div>
      ) : (
        <SwitchRow label="Infer numbers & booleans" checked={inferTypes} onChange={setInferTypes} />
      )}
      {!processed.ok ? (
        <ErrorBanner message={processed.error} />
      ) : (
        <>
          {"profile" in processed && processed.profile && (
            <>
              <StatGrid
                items={[
                  { label: "Rows", value: processed.profile.rowCount },
                  { label: "Columns", value: processed.profile.columnCount },
                  { label: "Duplicates", value: processed.profile.duplicateRows },
                  { label: "Missing cells", value: processed.profile.missingCells },
                ]}
              />
              <div style={uiStyles.subCard}>
                <span style={uiStyles.label}>Columns summary</span>
                {processed.profile.columns.map((c) => (
                  <div key={c.index} style={uiStyles.between}>
                    <span style={uiStyles.body}>{c.name}</span>
                    <span style={uiStyles.mono}>
                      {c.type} · {c.unique} uniq · {c.missing} empty
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
          {"chartBars" in processed && Array.isArray(processed.chartBars) && processed.chartBars.length > 0 && (() => {
            const bars = processed.chartBars;
            const maxVal = Math.max(1, ...bars.map((b) => Math.abs(b.val)));
            return (
              <div style={uiStyles.subCard}>
                <span style={uiStyles.label}>Bar chart preview</span>
                <svg viewBox="0 0 300 140" width={300} height={140}>
                  {bars.map((b, idx) => {
                    const bw = Math.floor(280 / bars.length) - 4;
                    const bh = Math.max(4, Math.round((Math.abs(b.val) / maxVal) * 110));
                    const x = 10 + idx * (bw + 4);
                    return <rect key={idx} x={x} y={125 - bh} width={bw} height={bh} fill="#0f766e" rx={3} />;
                  })}
                </svg>
              </div>
            );
          })()}
          <ResultBox label="Output" value={processed.out} mono />
          <ActionButton label="Export & Share File" primary onPress={() => void exportFile()} />
        </>
      )}
    </ToolCard>
  );
}

function ConfigSqlMockStatsMobile({ slug }: { slug: string }) {
  const [input, setInput] = useState(
    slug.includes("xml")
      ? '<catalog><tool id="1"><name>Formatter</name></tool></catalog>'
      : slug.includes("yaml") || slug.includes("toml")
        ? 'title: Everything Kit\nport: 3003\nfeatures:\n  - offline\n  - mobile'
        : slug.includes("sql")
          ? '[{"id":1,"name":"Ada","active":true},{"id":2,"name":"Alan","active":false}]'
          : "12, 15, 18, 22, 22, 24, 30, 35, 42",
  );
  const [fromFmt, setFromFmt] = useState<"yaml" | "json" | "toml">(slug.startsWith("toml-") ? "toml" : slug.startsWith("json-") ? "json" : "yaml");
  const [toFmt, setToFmt] = useState<"yaml" | "json" | "toml">(slug.endsWith("-toml") ? "toml" : slug.endsWith("-yaml") ? "yaml" : "json");
  const [sqlTable, setSqlTable] = useState("users");
  const [mockCount, setMockCount] = useState(10);
  const [mockFmt, setMockFmt] = useState<"json" | "csv" | "ts">(slug === "mock-csv" ? "csv" : "json");
  const [mockSeed, setMockSeed] = useState(1);

  if (slug === "yaml-json" || slug === "yaml-formatter" || slug.includes("toml")) {
    const res = useMemo(() => {
      try {
        const obj =
          fromFmt === "yaml"
            ? load(input, { schema: JSON_SCHEMA })
            : fromFmt === "toml"
              ? parseToml(input)
              : JSON.parse(input);
        const target = slug === "yaml-formatter" ? "yaml" : toFmt;
        if (target === "yaml") return { ok: true as const, out: dump(obj, { indent: 2 }) };
        if (target === "toml") return { ok: true as const, out: stringifyToml(obj as Record<string, unknown>) };
        return { ok: true as const, out: JSON.stringify(obj, null, 2) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Parse error" };
      }
    }, [input, fromFmt, toFmt, slug]);
    return (
      <ToolCard title="YAML / TOML / JSON Converter">
        {slug !== "yaml-formatter" && (
          <div style={uiStyles.subCard}>
            <FieldBlock label="From">
              <SegmentedChips options={[{ id: "yaml", label: "YAML" }, { id: "toml", label: "TOML" }, { id: "json", label: "JSON" }]} value={fromFmt} onChange={setFromFmt} />
            </FieldBlock>
            <FieldBlock label="To">
              <SegmentedChips options={[{ id: "json", label: "JSON" }, { id: "yaml", label: "YAML" }, { id: "toml", label: "TOML" }]} value={toFmt} onChange={setToFmt} />
            </FieldBlock>
          </div>
        )}
        <UI.TextArea value={input} onValueChange={setInput} rows={6} style={uiStyles.textArea} />
        {res.ok ? (
          <>
            <UI.Code code={res.out} language={toFmt === "json" ? "json" : "yaml"} />
            <CopyShareBar text={res.out} />
          </>
        ) : (
          <ErrorBanner message={res.error} />
        )}
      </ToolCard>
    );
  }

  if (slug.includes("xml")) {
    const res = useMemo(() => {
      try {
        if (slug === "json-to-xml") return { ok: true as const, out: `<?xml version="1.0" encoding="UTF-8"?>\n${jsonToXmlSimple(JSON.parse(input))}` };
        if (slug === "xml-to-json") return { ok: true as const, out: JSON.stringify(xmlToJsonSimple(input), null, 2) };
        xmlToJsonSimple(input);
        return { ok: true as const, out: formatXmlString(input) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Invalid XML/JSON" };
      }
    }, [input, slug]);
    return (
      <ToolCard title="XML Formatter & JSON Converter">
        <UI.TextArea value={input} onValueChange={setInput} rows={6} style={uiStyles.textArea} />
        {res.ok ? (
          <>
            <UI.Code code={res.out} language={slug === "xml-to-json" ? "json" : "xml"} />
            <CopyShareBar text={res.out} />
          </>
        ) : (
          <ErrorBanner message={res.error} />
        )}
      </ToolCard>
    );
  }

  if (slug === "sql-formatter" || slug === "sql-minifier") {
    const [sqlInput, setSqlInput] = useState("select id, name, total from orders where status = 'paid' order by total desc;");
    const res = useMemo(() => {
      try {
        if (slug === "sql-minifier") return { ok: true as const, out: sqlInput.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim() };
        return { ok: true as const, out: formatSql(sqlInput, { language: "sql", keywordCase: "upper" }) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "SQL syntax error" };
      }
    }, [sqlInput, slug]);
    return (
      <ToolCard title={slug === "sql-minifier" ? "SQL Minifier" : "SQL Formatter"}>
        <UI.TextArea value={sqlInput} onValueChange={setSqlInput} rows={5} style={uiStyles.textArea} />
        {res.ok ? (
          <>
            <UI.Code code={res.out} language="sql" showLineNumbers />
            <CopyShareBar text={res.out} />
          </>
        ) : (
          <ErrorBanner message={res.error} />
        )}
      </ToolCard>
    );
  }

  if (slug === "csv-to-sql" || slug === "json-to-sql" || slug === "sql-insert-generator" || slug === "sql-in-clause") {
    const res = useMemo(() => {
      try {
        if (slug === "sql-in-clause") {
          const vals = input.split(/[\n,]+/).map((s) => s.trim()).filter(Boolean);
          return { ok: true as const, out: inClause(vals, { dialect: "postgres", column: "id", quote: "auto", dedupe: true, perLine: 5 }) };
        }
        if (slug === "csv-to-sql") {
          const parsed = parseCsv(input);
          return { ok: true as const, out: toInserts(parsed.dataset.columns, parsed.dataset.rows, { table: sqlTable, dialect: "postgres", createTable: true, batch: 50, emptyAsNull: true }) };
        }
        const tbl = jsonToTable(JSON.parse(input));
        return { ok: true as const, out: toInserts(tbl.columns, tbl.rows, { table: sqlTable, dialect: "postgres", createTable: true, batch: 50, emptyAsNull: true }) };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Failed to generate SQL" };
      }
    }, [input, sqlTable, slug]);
    return (
      <ToolCard title="SQL Query Generator">
        {slug !== "sql-in-clause" && (
          <FieldBlock label="Table name">
            <UI.Input value={sqlTable} onValueChange={setSqlTable} style={uiStyles.input} />
          </FieldBlock>
        )}
        <UI.TextArea value={input} onValueChange={setInput} rows={5} style={uiStyles.textArea} />
        {res.ok ? (
          <>
            <UI.Code code={res.out} language="sql" />
            <CopyShareBar text={res.out} />
          </>
        ) : (
          <ErrorBanner message={res.error} />
        )}
      </ToolCard>
    );
  }

  if (slug === "mock-data-generator" || slug === "mock-csv" || slug === "mock-json") {
    const fields: MockFieldSpec[] = [
      { id: "1", name: "id", kind: "id" },
      { id: "2", name: "fullName", kind: "fullName" },
      { id: "3", name: "email", kind: "email" },
      { id: "4", name: "city", kind: "city" },
      { id: "5", name: "price", kind: "price", min: 10, max: 200 },
      { id: "6", name: "status", kind: "status" },
    ];
    const rows = useMemo(() => generateRows(fields, mockCount, mockSeed), [mockCount, mockSeed]);
    const out = mockFmt === "csv" ? rowsToCsv(rows, fields.map((f) => f.name)) : mockFmt === "ts" ? rowsToTs(rows, fields) : JSON.stringify(rows, null, 2);
    return (
      <ToolCard title="Mock Data Generator" right={<ActionButton label="Regenerate" primary onPress={() => setMockSeed((s) => s + 1)} />}>
        <SegmentedChips options={[{ id: "json", label: "JSON" }, { id: "csv", label: "CSV" }, { id: "ts", label: "TypeScript" }]} value={mockFmt} onChange={setMockFmt} />
        <SliderRow label="Row count" value={mockCount} min={1} max={100} onChange={setMockCount} />
        <span style={uiStyles.label}>{FIELD_KINDS.length} built-in schema generators available in engine</span>
        <UI.Code code={out} language={mockFmt === "ts" ? "typescript" : mockFmt === "json" ? "json" : "text"} />
        <CopyShareBar text={out} />
      </ToolCard>
    );
  }

  const nums = (input.match(/[-+]?(?:\d*\.\d+|\d+)/g) ?? []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const n = nums.length;
  const mean = n ? nums.reduce((s, x) => s + x, 0) / n : 0;
  const mid = n ? (n % 2 ? nums[(n - 1) / 2] : (nums[n / 2 - 1] + nums[n / 2]) / 2) : 0;
  const variance = n ? nums.reduce((s, x) => s + (x - mean) ** 2, 0) / n : 0;
  const stdSample = n > 1 ? Math.sqrt(nums.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)) : 0;
  const p90 = n ? nums[Math.min(n - 1, Math.floor(0.9 * (n - 1)))] : 0;

  return (
    <ToolCard title="Statistics, Std Dev & Percentiles">
      <FieldBlock label="Numbers (comma, space or newline separated)">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
      </FieldBlock>
      <StatGrid
        items={[
          { label: "Count", value: n },
          { label: "Sum", value: n ? nums.reduce((s, x) => s + x, 0).toFixed(2) : "—" },
          { label: "Mean", value: n ? mean.toFixed(4) : "—" },
          { label: "Median", value: n ? mid.toFixed(4) : "—" },
          { label: "Min / Max", value: n ? `${nums[0]} / ${nums[n - 1]}` : "—" },
          { label: "Std Dev (pop)", value: n ? Math.sqrt(variance).toFixed(4) : "—" },
          { label: "Std Dev (sample)", value: n > 1 ? stdSample.toFixed(4) : "—" },
          { label: "P90", value: n ? p90 : "—" },
        ]}
      />
    </ToolCard>
  );
}

export const DATA_FORMAT_SLUGS = new Set([
  "json-studio",
  "json-formatter",
  "json-validator",
  "json-viewer",
  "json-schema",
  "json-minifier",
  "json-sort-keys",
  "json-flatten",
  "json-unflatten",
  "json-escape",
  "json-unescape",
  "json-path",
  "json-to-typescript",
  "csv-to-json",
  "json-to-csv",
  "tsv-to-csv",
  "csv-to-tsv",
  "csv-delimiter-converter",
  "csv-validator",
  "csv-formatter",
  "csv-studio",
  "csv-analyzer",
  "csv-cleaner",
  "csv-chart",
  "csv-duplicates",
  "csv-missing",
  "csv-split-column",
  "csv-merge-columns",
  "csv-sort-filter",
  "yaml-json",
  "yaml-formatter",
  "yaml-to-toml",
  "json-to-toml",
  "toml-to-json",
  "toml-to-yaml",
  "xml-formatter",
  "xml-validator",
  "xml-to-json",
  "json-to-xml",
  "sql-formatter",
  "sql-minifier",
  "csv-to-sql",
  "json-to-sql",
  "sql-insert-generator",
  "sql-in-clause",
  "mock-data-generator",
  "mock-csv",
  "mock-json",
  "statistics-calculator",
  "standard-deviation",
  "percentile-calculator",
]);

export function DataFormatToolsMobile({ slug }: { slug: string }) {
  if (
    slug.startsWith("json-") &&
    slug !== "json-to-csv" &&
    slug !== "json-to-sql" &&
    slug !== "json-to-toml" &&
    slug !== "json-to-xml"
  ) {
    return <JsonStudioMobile slug={slug} />;
  }
  if (slug.startsWith("csv-") || slug === "tsv-to-csv" || slug === "json-to-csv") {
    if (slug === "csv-to-sql") return <ConfigSqlMockStatsMobile slug={slug} />;
    return <CsvJsonToolsMobile slug={slug} />;
  }
  return <ConfigSqlMockStatsMobile slug={slug} />;
}
