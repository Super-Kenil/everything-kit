"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  JSON_SCHEMA_TARGETS,
  JSON_SCHEMA_TARGET_META,
  convertJsonSchema,
  type JsonSchemaTarget,
} from "@/lib/dev/transform/json-schema-convert";

const SAMPLE_SCHEMA = `{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "User",
  "description": "A registered user account",
  "type": "object",
  "required": ["id", "email"],
  "properties": {
    "id": { "type": "integer", "minimum": 1 },
    "email": { "type": "string", "format": "email" },
    "name": { "type": "string", "minLength": 1, "maxLength": 80 },
    "role": { "type": "string", "enum": ["admin", "member", "guest"], "default": "member" },
    "tags": { "type": "array", "items": { "type": "string" } },
    "address": { "$ref": "#/$defs/Address" }
  },
  "additionalProperties": false,
  "$defs": {
    "Address": {
      "type": "object",
      "required": ["city"],
      "properties": {
        "city": { "type": "string" },
        "zip": { "type": ["string", "null"] }
      }
    }
  }
}
`;

export default function JsonSchemaConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialTarget = presetString(preset, "target", JSON_SCHEMA_TARGETS) ?? "typescript";
  const [target, setTarget] = useState<JsonSchemaTarget>(initialTarget);
  const [rootName, setRootName] = useState("Root");
  const [input, setInput] = useState(SAMPLE_SCHEMA);

  useTextHandoff(initial, (text) => setInput(text));

  const meta = JSON_SCHEMA_TARGET_META[target];

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertJsonSchema(input, target, { rootName }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Invalid JSON Schema",
      };
    }
  }, [input, target, rootName]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted JSON Schema → ${meta.label} · on-device`
        : "Paste a JSON Schema to convert",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="JSON Schema"
      outputLabel={meta.outputLabel}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName={`${rootName.trim() || "schema"}.${meta.ext}`}
      options={
        <>
          <Field label="Target">
            <SegmentedControl
              label="Target format"
              value={target}
              onChange={setTarget}
              options={JSON_SCHEMA_TARGETS.map((key) => ({
                value: key,
                label: JSON_SCHEMA_TARGET_META[key].label,
              }))}
            />
          </Field>

          <Field label="Fallback root name">
            {(id) => (
              <Input
                id={id}
                value={rootName}
                onChange={(e) => setRootName(e.target.value)}
                placeholder="Root"
                className="w-[140px]"
              />
            )}
          </Field>
        </>
      }
    />
  );
}
