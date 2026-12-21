"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString } from "@/lib/design/helpers";
import { htmlDecode, htmlEncode } from "@/lib/dev/url-encode";

export default function HtmlEntitiesTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: Record<string, unknown>;
}) {
  const [dir, setDir] = useState<"encode" | "decode">(presetString(preset, "dir", ["encode", "decode"] as const) ?? "encode");
  const [input, setInput] = useState(() =>
    dir === "decode"
      ? "&lt;p class=&quot;note&quot;&gt;Caf&eacute; &amp; cr&#xE8;me &copy; 2025&lt;/p&gt;"
      : '<p class="note">Café & crème © 2025</p>',
  );
  const [nonAscii, setNonAscii] = useState(false);
  const [quotes, setQuotes] = useState(true);

  useTextHandoff(initial, setInput);

  const output = useMemo(
    () => (dir === "encode" ? htmlEncode(input, { nonAscii, quotes }) : htmlDecode(input)),
    [input, dir, nonAscii, quotes],
  );

  useToolStatus(
    dir === "encode"
      ? "Escaped: safe to place inside HTML"
      : "Entities decoded as plain text (nothing is rendered)",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      outputLabel={dir === "encode" ? "Escaped HTML" : "Decoded text"}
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
          {dir === "encode" && (
            <div className="flex gap-4 pb-1.5">
              <Checkbox label="Escape quotes" checked={quotes} onChange={setQuotes} />
              <Checkbox label={"Encode non-ASCII as &#x…;"} checked={nonAscii} onChange={setNonAscii} />
            </div>
          )}
        </>
      }
    />
  );
}
