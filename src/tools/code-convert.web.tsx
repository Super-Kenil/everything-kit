"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  CODE_CONVERT_META,
  CODE_CONVERT_MODES,
  convertCode,
  type CodeConvertMode,
} from "@/lib/dev/transform/ts-flow-js-convert";

const SAMPLE_TS = `/** Registered user */
export interface User {
  id: number;
  /** @format email */
  email: string;
  role: "admin" | "member";
  bio?: string;
}

export enum Status {
  Active = "active",
  Paused = "paused",
}

export function greet(user: User, prefix = "Hello"): string {
  return \`\${prefix}, \${user.email}\`;
}
`;

const SAMPLE_FLOW = `// @flow

export type User = {|
  +id: number,
  name: string,
  bio: ?string,
  tags: $ReadOnlyArray<string>,
|};

export type PartialUser = $Shape<User>;

export function labelUser(user: User): string {
  return (user.name: string);
}
`;

const SAMPLE_JS = `/**
 * @param {string} name
 * @returns {string}
 */
export function greet(name) {
  return "Hello, " + name;
}

export const config = {
  port: 3003,
  debug: true,
  tags: ["web", "offline"],
};

export const double = x => x * 2;
`;

function sampleFor(mode: CodeConvertMode): string {
  if (mode.startsWith("flow-")) return SAMPLE_FLOW;
  if (mode === "javascript-to-typescript") return SAMPLE_JS;
  return SAMPLE_TS;
}

export default function CodeConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialMode = presetString(preset, "mode", CODE_CONVERT_MODES) ?? "typescript-to-javascript";
  const [mode, setMode] = useState<CodeConvertMode>(initialMode);
  const [input, setInput] = useState(() => sampleFor(initialMode));

  useTextHandoff(initial, (text) => setInput(text));

  const meta = CODE_CONVERT_META[mode];

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return { out: convertCode(input, mode), error: null };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : `Could not parse ${meta.inputLabel}`,
      };
    }
  }, [input, mode, meta.inputLabel]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted ${meta.label} · on-device`
        : `Paste ${meta.inputLabel} code to convert`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={meta.inputLabel}
      outputLabel={meta.outputLabel}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName={`converted.${meta.ext}`}
      options={
        <Field label="Conversion">
          <Select
            aria-label="Conversion mode"
            value={mode}
            onChange={(e) => {
              const prev = mode;
              const next = e.target.value as CodeConvertMode;
              setMode(next);
              if (input === sampleFor(prev)) setInput(sampleFor(next));
            }}
            className="w-[230px]"
          >
            {CODE_CONVERT_MODES.map((key) => (
              <option key={key} value={key}>
                {CODE_CONVERT_META[key].label}
              </option>
            ))}
          </Select>
        </Field>
      }
    />
  );
}
