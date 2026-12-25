"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  JSON_CODE_TARGET_META,
  JSON_CODE_TARGETS,
  convertJsonToCode,
  type JsonCodeTarget,
} from "@/lib/dev/transform/json-to-code";

const SAMPLE_JSON = `{
  "id": 101,
  "userName": "kenil",
  "email": "kenil@example.com",
  "active": true,
  "score": 98.5,
  "createdAt": "2026-12-24T09:00:00Z",
  "tags": ["dev", "tools"],
  "profile": {
    "role": "admin",
    "bio": null
  },
  "orders": [
    { "orderId": 5001, "total": 49.99 },
    { "orderId": 5002, "total": 120.0, "coupon": "SAVE10" }
  ]
}
`;

export default function JsonToCodeTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialTarget = presetString(preset, "target", JSON_CODE_TARGETS) ?? "zod";
  const [target, setTarget] = useState<JsonCodeTarget>(initialTarget);
  const [rootName, setRootName] = useState("Root");
  const [optionalFields, setOptionalFields] = useState(false);
  const [input, setInput] = useState(SAMPLE_JSON);

  useTextHandoff(initial, (text) => setInput(text));

  const meta = JSON_CODE_TARGET_META[target];

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertJsonToCode(input, target, { rootName, optionalFields }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Invalid JSON input",
      };
    }
  }, [input, target, rootName, optionalFields]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Generated ${meta.label} · on-device`
        : "Paste JSON to generate code",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="JSON"
      outputLabel={meta.outputLabel}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Generated</span>
        ) : undefined
      }
      downloadName={`${rootName.trim() || "root"}.${meta.ext}`}
      options={
        <>
          <Field label="Target">
            <Select
              aria-label="Target format"
              value={target}
              onChange={(e) => setTarget(e.target.value as JsonCodeTarget)}
              className="w-[190px]"
            >
              {JSON_CODE_TARGETS.map((key) => (
                <option key={key} value={key}>
                  {JSON_CODE_TARGET_META[key].label}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Root name">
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

          {target === "zod" && (
            <Checkbox
              label="All optional"
              checked={optionalFields}
              onChange={setOptionalFields}
              className="mb-1.5"
            />
          )}
        </>
      }
    />
  );
}
