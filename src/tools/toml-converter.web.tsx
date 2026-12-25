"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { dump, JSON_SCHEMA, load } from "js-yaml";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { Button } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

type Format = "toml" | "json" | "yaml";

const SAMPLES: Record<Format, string> = {
  toml: `# Everything Kit config
title = "Everything Kit"

[server]
host = "localhost"
port = 3003
tls = false
ports = [80, 443]
`,
  json: `{
  "title": "Everything Kit",
  "server": {
    "host": "localhost",
    "port": 3003,
    "tls": false,
    "ports": [80, 443]
  }
}
`,
  yaml: `title: Everything Kit
server:
  host: localhost
  port: 3003
  tls: false
  ports:
    - 80
    - 443
`,
};

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val) && !(val instanceof Date);
}

function parseInput(raw: string, format: Format): unknown {
  if (format === "toml") return parseToml(raw);
  if (format === "json") return JSON.parse(raw);
  return load(raw, { schema: JSON_SCHEMA });
}

function formatOutput(data: unknown, format: Format, indent: number): string {
  if (format === "toml") {
    if (!isPlainRecord(data)) {
      throw new Error("TOML root must be a table (a key-value object, not an array or primitive).");
    }
    return stringifyToml(data);
  }
  if (format === "json") {
    return JSON.stringify(data, null, indent);
  }
  return dump(data, { indent, lineWidth: 100, noRefs: true });
}

export default function TomlConverterTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialFrom = presetString(preset, "from", ["toml", "json", "yaml"] as const) ?? "toml";
  const initialTo =
    presetString(preset, "to", ["toml", "json", "yaml"] as const) ??
    (initialFrom === "toml" ? "json" : "toml");

  const [from, setFrom] = useState<Format>(initialFrom);
  const [to, setTo] = useState<Format>(initialTo);
  const [indent, setIndent] = useState<"2" | "4">("2");
  const [input, setInput] = useState(() => SAMPLES[initialFrom]);

  useTextHandoff(initial, (text, file) => {
    setInput(text);
    const name = file?.name.toLowerCase() ?? "";
    if (name.endsWith(".toml")) {
      setFrom("toml");
      if (to === "toml") setTo("json");
    } else if (name.endsWith(".json")) {
      setFrom("json");
      setTo("toml");
    } else if (/\.ya?ml$/.test(name)) {
      setFrom("yaml");
      setTo("toml");
    }
  });

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      const parsed = parseInput(input, from);
      const out = formatOutput(parsed, to, Number(indent));
      return { out, error: null };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : `Invalid ${from.toUpperCase()} input`,
      };
    }
  }, [input, from, to, indent]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted ${from.toUpperCase()} → ${to.toUpperCase()} on-device`
        : `Paste ${from.toUpperCase()} to convert`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={from.toUpperCase()}
      outputLabel={to.toUpperCase()}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Valid</span>
        ) : undefined
      }
      downloadName={`converted.${to}`}
      options={
        <>
          <Field label="From">
            <SegmentedControl
              label="Source format"
              value={from}
              onChange={(next) => {
                const prev = from;
                setFrom(next);
                if (next === to) setTo(prev === next ? (next === "toml" ? "json" : "toml") : prev);
                if (input === SAMPLES[prev]) setInput(SAMPLES[next]);
              }}
              options={[
                { value: "toml", label: "TOML" },
                { value: "yaml", label: "YAML" },
                { value: "json", label: "JSON" },
              ]}
            />
          </Field>

          <Button
            size="sm"
            icon={ArrowRightLeft}
            onClick={() => {
              const prevFrom = from;
              setFrom(to);
              setTo(prevFrom);
              if (!result.error && result.out) setInput(result.out);
            }}
          >
            Swap
          </Button>

          <Field label="To">
            <SegmentedControl
              label="Target format"
              value={to}
              onChange={setTo}
              options={[
                { value: "toml", label: "TOML" },
                { value: "yaml", label: "YAML" },
                { value: "json", label: "JSON" },
              ]}
            />
          </Field>

          {to !== "toml" && (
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
