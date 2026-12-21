"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";
import { parseUrl, urlDecode, urlEncode, type UrlEncodeMode } from "@/lib/dev/url-encode";

export default function UrlEncoderTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [dir, setDir] = useState<"encode" | "decode">(presetString(preset, "dir", ["encode", "decode"] as const) ?? "encode");
  const [mode, setMode] = useState<UrlEncodeMode>("component");
  const [plusAsSpace, setPlusAsSpace] = useState(true);
  const [input, setInput] = useState(() =>
    dir === "decode"
      ? "https://example.com/search?q=caf%C3%A9%20%26%20cr%C3%A8me&lang=fr"
      : "café & crème / 100% local?",
  );

  useTextHandoff(initial, setInput);

  const result = useMemo(() => {
    try {
      return {
        out: dir === "encode" ? urlEncode(input, mode) : urlDecode(input, plusAsSpace),
        error: null as string | null,
      };
    } catch {
      return {
        out: "",
        error: "This text contains a malformed percent-escape (like %E0%A4%A).",
      };
    }
  }, [input, dir, mode, plusAsSpace]);

  const parsed = useMemo(() => parseUrl(dir === "decode" ? input : result.out), [input, result.out, dir]);

  useToolStatus(
    result.error
      ? { text: "Malformed input", tone: "error" }
      : `${dir === "encode" ? "Encoded" : "Decoded"} ${input.length} characters`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      outputMeta={result.error ? <span className="text-danger">{result.error}</span> : undefined}
      outputLabel={dir === "encode" ? "Encoded" : "Decoded"}
      options={
        <>
          <SegmentedControl
            label="Direction"
            value={dir}
            onChange={setDir}
            options={[
              { value: "encode", label: "Encode" },
              { value: "decode", label: "Decode" },
            ]}
          />
          {dir === "encode" ? (
            <Field label="Encode as">
              <SegmentedControl
                label="Encode as"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "component", label: "Component", title: "encodeURIComponent: for query values and path segments" },
                  { value: "uri", label: "Full URL", title: "encodeURI: keeps :/?#& intact" },
                  { value: "form", label: "Form (+)", title: "application/x-www-form-urlencoded" },
                ]}
              />
            </Field>
          ) : (
            <Checkbox label="Treat + as space" checked={plusAsSpace} onChange={setPlusAsSpace} />
          )}
        </>
      }
      below={
        parsed.valid && (parsed.params.length > 0 || parsed.parts.length > 0) ? (
          <div className="grid gap-3 lg:grid-cols-2">
            {parsed.parts.length > 0 && (
              <MiniTable
                caption="URL parts"
                columns={["Part", "Value"]}
                rows={parsed.parts.map((part) => [
                  part.label,
                  <span key="v" className="font-mono break-all">
                    {part.value}
                  </span>,
                ])}
                maxHeight={240}
              />
            )}
            {parsed.params.length > 0 && (
              <MiniTable
                caption="Query parameters"
                columns={["Parameter", "Value", ""]}
                rows={parsed.params.map(([k, v]) => [
                  <span key="k" className="font-mono font-semibold">
                    {k}
                  </span>,
                  <span key="v" className="font-mono break-all">
                    {v}
                  </span>,
                  <CopyButton key="c" iconOnly size="xs" text={v} label={`Copy ${k}`} />,
                ])}
                maxHeight={240}
              />
            )}
          </div>
        ) : null
      }
    />
  );
}
