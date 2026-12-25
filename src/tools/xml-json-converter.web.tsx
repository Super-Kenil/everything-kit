"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

type Direction = "xml-to-json" | "json-to-xml";

const SAMPLE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<catalog name="Everything Kit">
  <tool id="1" local="true">
    <name>XML to JSON</name>
    <category>IT Tools</category>
  </tool>
  <tool id="2" local="true">
    <name>JSON to XML</name>
    <category>IT Tools</category>
  </tool>
</catalog>`;

const SAMPLE_JSON = `{
  "catalog": {
    "_attributes": {
      "name": "Everything Kit"
    },
    "tool": [
      {
        "_attributes": { "id": "1", "local": "true" },
        "name": "XML to JSON",
        "category": "IT Tools"
      },
      {
        "_attributes": { "id": "2", "local": "true" },
        "name": "JSON to XML",
        "category": "IT Tools"
      }
    ]
  }
}`;

function elementToValue(el: Element, compact: boolean): unknown {
  const out: Record<string, unknown> = {};
  if (el.attributes.length > 0) {
    const attrs: Record<string, string> = {};
    for (const attr of Array.from(el.attributes)) {
      attrs[attr.name] = attr.value;
    }
    out._attributes = attrs;
  }

  const childElements = Array.from(el.children);
  const textContent = Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE || n.nodeType === Node.CDATA_SECTION_NODE)
    .map((n) => n.textContent ?? "")
    .join("")
    .trim();

  if (childElements.length === 0) {
    if (el.attributes.length === 0) {
      return compact ? textContent : textContent ? { _text: textContent } : {};
    }
    if (textContent) out._text = textContent;
    return out;
  }

  if (textContent) out._text = textContent;

  for (const child of childElements) {
    const val = elementToValue(child, compact);
    const key = child.tagName;
    if (key in out) {
      const prev = out[key];
      out[key] = Array.isArray(prev) ? [...prev, val] : [prev, val];
    } else {
      out[key] = val;
    }
  }
  return out;
}

function xmlToJson(xmlSrc: string, indent: number, compact: boolean): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlSrc, "application/xml");
  const parseErr = doc.querySelector("parsererror");
  if (parseErr) {
    throw new Error(parseErr.textContent?.split("\n")[0]?.trim() || "Invalid XML syntax.");
  }
  const root = doc.documentElement;
  if (!root) throw new Error("XML document has no root element.");
  return JSON.stringify({ [root.tagName]: elementToValue(root, compact) }, null, indent);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function serializeNode(
  tagName: string,
  val: unknown,
  depth: number,
  indentUnit: string,
): string {
  const pad = indentUnit.repeat(depth);
  const safeTag = tagName.replace(/[^A-Za-z0-9_.:-]/g, "_") || "item";

  if (Array.isArray(val)) {
    return val.map((item) => serializeNode(safeTag, item, depth, indentUnit)).join("\n");
  }

  if (val === null || val === undefined) {
    return `${pad}<${safeTag}/>`;
  }

  if (typeof val !== "object") {
    return `${pad}<${safeTag}>${escapeXml(String(val))}</${safeTag}>`;
  }

  const obj = val as Record<string, unknown>;
  const attrsObj =
    typeof obj._attributes === "object" && obj._attributes !== null && !Array.isArray(obj._attributes)
      ? (obj._attributes as Record<string, unknown>)
      : null;

  const attrString = attrsObj
    ? Object.entries(attrsObj)
        .map(([k, v]) => ` ${k.replace(/[^A-Za-z0-9_.:-]/g, "_")}="${escapeXml(String(v ?? ""))}"`)
        .join("")
    : "";

  const textVal = obj._text !== undefined ? String(obj._text) : "";
  const childEntries = Object.entries(obj).filter(
    ([k]) => k !== "_attributes" && k !== "_text",
  );

  if (childEntries.length === 0) {
    return textVal
      ? `${pad}<${safeTag}${attrString}>${escapeXml(textVal)}</${safeTag}>`
      : `${pad}<${safeTag}${attrString}/>`;
  }

  const innerLines: string[] = [];
  if (textVal) innerLines.push(`${indentUnit.repeat(depth + 1)}${escapeXml(textVal)}`);
  for (const [k, v] of childEntries) {
    innerLines.push(serializeNode(k, v, depth + 1, indentUnit));
  }
  return `${pad}<${safeTag}${attrString}>\n${innerLines.join("\n")}\n${pad}</${safeTag}>`;
}

function jsonToXml(jsonSrc: string, indentUnit: string, includeDecl: boolean): string {
  const parsed = JSON.parse(jsonSrc) as unknown;
  const header = includeDecl ? '<?xml version="1.0" encoding="UTF-8"?>\n' : "";

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return `${header}${serializeNode("root", parsed, 0, indentUnit)}`;
  }

  const entries = Object.entries(parsed as Record<string, unknown>);
  if (entries.length === 1 && !entries[0][0].startsWith("_")) {
    const [rootKey, rootVal] = entries[0];
    if (Array.isArray(rootVal)) {
      return `${header}${serializeNode("root", { [rootKey]: rootVal }, 0, indentUnit)}`;
    }
    return `${header}${serializeNode(rootKey, rootVal, 0, indentUnit)}`;
  }
  return `${header}${serializeNode("root", parsed, 0, indentUnit)}`;
}

export default function XmlJsonConverterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialDir =
    presetString(preset, "dir", ["xml-to-json", "json-to-xml"] as const) ?? "xml-to-json";
  const [dir, setDir] = useState<Direction>(initialDir);
  const [indent, setIndent] = useState<"2" | "4">("2");
  const [compact, setCompact] = useState(true);
  const [includeDecl, setIncludeDecl] = useState(true);
  const [input, setInput] = useState(() =>
    initialDir === "xml-to-json" ? SAMPLE_XML : SAMPLE_JSON,
  );

  useTextHandoff(initial, (text) => {
    setInput(text);
    if (/^\s*[{[]/.test(text)) setDir("json-to-xml");
    else if (/^\s*</.test(text)) setDir("xml-to-json");
  });

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      const out =
        dir === "xml-to-json"
          ? xmlToJson(input, Number(indent), compact)
          : jsonToXml(input, " ".repeat(Number(indent)), includeDecl);
      return { out, error: null };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Conversion failed",
      };
    }
  }, [input, dir, indent, compact, includeDecl]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : result.out
        ? `Converted ${dir === "xml-to-json" ? "XML → JSON" : "JSON → XML"} on-device`
        : "Paste input to convert",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={dir === "xml-to-json" ? "XML" : "JSON"}
      outputLabel={dir === "xml-to-json" ? "JSON" : "XML"}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Valid</span>
        ) : undefined
      }
      downloadName={dir === "xml-to-json" ? "converted.json" : "converted.xml"}
      options={
        <>
          <SegmentedControl
            label="Direction"
            value={dir}
            onChange={(next) => {
              const prev = dir;
              setDir(next);
              if (next === "json-to-xml" && input === SAMPLE_XML) setInput(SAMPLE_JSON);
              else if (next === "xml-to-json" && input === SAMPLE_JSON) setInput(SAMPLE_XML);
              else if (prev !== next && !result.error && result.out) setInput(result.out);
            }}
            options={[
              { value: "xml-to-json", label: "XML → JSON" },
              { value: "json-to-xml", label: "JSON → XML" },
            ]}
          />
          <Button
            size="sm"
            icon={ArrowRightLeft}
            onClick={() => {
              const next: Direction = dir === "xml-to-json" ? "json-to-xml" : "xml-to-json";
              setDir(next);
              if (!result.error && result.out) setInput(result.out);
            }}
          >
            Swap
          </Button>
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
          {dir === "xml-to-json" ? (
            <Checkbox label="Compact text nodes" checked={compact} onChange={setCompact} />
          ) : (
            <Checkbox label="XML declaration" checked={includeDecl} onChange={setIncludeDecl} />
          )}
        </>
      }
    />
  );
}
