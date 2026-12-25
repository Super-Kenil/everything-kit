"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  convertMarkupToJsx,
  type MarkupJsxMode,
} from "@/lib/dev/transform/markup-to-jsx";

const SAMPLES: Record<MarkupJsxMode, string> = {
  "svg-to-jsx": `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="icon">
  <!-- Lightning icon -->
  <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />
</svg>
`,
  "svg-to-react-native": `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
  <circle cx="12" cy="12" r="10" stroke="#000" stroke-width="2" />
  <path d="M12 8v4l3 3" stroke="#000" stroke-width="2" stroke-linecap="round" />
</svg>
`,
  "html-to-jsx": `<div class="card" style="padding: 16px; border-radius: 8px; max-width: 400px;">
  <!-- User profile card -->
  <label for="username" class="label">Username</label>
  <input id="username" type="text" maxlength="32" tabindex="1" readonly>
  <br>
  <button type="submit" disabled>Save changes</button>
</div>
`,
};

const MODES: readonly MarkupJsxMode[] = [
  "svg-to-jsx",
  "svg-to-react-native",
  "html-to-jsx",
];

export default function MarkupToJsxTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialMode = presetString(preset, "mode", MODES) ?? "svg-to-jsx";
  const [mode, setMode] = useState<MarkupJsxMode>(initialMode);
  const [componentName, setComponentName] = useState(
    initialMode === "html-to-jsx" ? "Component" : "SvgIcon",
  );
  const [wrapComponent, setWrapComponent] = useState(initialMode !== "html-to-jsx");
  const [typescript, setTypescript] = useState(true);
  const [memo, setMemo] = useState(false);
  const [input, setInput] = useState(() => SAMPLES[initialMode]);

  useTextHandoff(initial, (text) => setInput(text));

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertMarkupToJsx(input, mode, {
          componentName,
          wrapComponent,
          typescript,
          memo,
          expandProps: mode !== "html-to-jsx",
        }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Could not parse markup",
      };
    }
  }, [input, mode, componentName, wrapComponent, typescript, memo]);

  const inputLabel = mode === "html-to-jsx" ? "HTML" : "SVG";
  const outputLabel = mode === "svg-to-react-native" ? "React Native JSX" : typescript && wrapComponent ? "TSX" : "JSX";
  const ext = typescript && wrapComponent ? "tsx" : "jsx";

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted ${inputLabel} → ${outputLabel} · on-device`
        : `Paste ${inputLabel} to convert`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel={inputLabel}
      outputLabel={outputLabel}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName={`${componentName.trim() || "component"}.${ext}`}
      options={
        <>
          <Field label="Mode">
            <SegmentedControl
              label="Conversion mode"
              value={mode}
              onChange={(next) => {
                const prev = mode;
                setMode(next);
                setWrapComponent(next !== "html-to-jsx");
                if (input === SAMPLES[prev]) setInput(SAMPLES[next]);
              }}
              options={[
                { value: "svg-to-jsx", label: "SVG → JSX" },
                { value: "svg-to-react-native", label: "SVG → RN" },
                { value: "html-to-jsx", label: "HTML → JSX" },
              ]}
            />
          </Field>

          <Checkbox
            label="Wrap component"
            checked={wrapComponent}
            onChange={setWrapComponent}
            className="mb-1.5"
          />

          {wrapComponent && (
            <>
              <Field label="Component name">
                {(id) => (
                  <Input
                    id={id}
                    value={componentName}
                    onChange={(e) => setComponentName(e.target.value)}
                    placeholder="SvgIcon"
                    className="w-[130px]"
                  />
                )}
              </Field>
              <Checkbox
                label="TypeScript"
                checked={typescript}
                onChange={setTypescript}
                className="mb-1.5"
              />
              <Checkbox
                label="memo()"
                checked={memo}
                onChange={setMemo}
                className="mb-1.5"
              />
            </>
          )}
        </>
      }
    />
  );
}
