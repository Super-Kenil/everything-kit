"use client";

import { useMemo, useState } from "react";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { MiniTable } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { TransformLayout } from "@/components/tool/kit/transform";

const enc = new TextEncoder();

export default function UnicodeInspectorTool() {
  const [input, setInput] = useState("Hello ✓ Everything Kit");

  useTextHandoff((t) => setInput(t));

  const chars = useMemo(
    () =>
      Array.from(input)
        .slice(0, 500)
        .map((c) => {
          const cp = c.codePointAt(0)!;
          const bytes = enc.encode(c);
          return {
            char: c,
            codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
            decimal: cp,
            utf8: Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" "),
            utf16: Array.from({ length: c.length }, (_, i) => c.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join(" "),
            html: `&#${cp};`,
            category: /\p{L}/u.test(c)
              ? "Letter"
              : /\p{N}/u.test(c)
                ? "Number"
                : /\p{P}/u.test(c)
                  ? "Punctuation"
                  : /\p{S}/u.test(c)
                    ? "Symbol"
                    : /\s/.test(c)
                      ? "Whitespace"
                      : /\p{M}/u.test(c)
                        ? "Mark"
                        : "Other",
          };
        }),
    [input],
  );

  useToolStatus(`${Array.from(input).length} characters · ${enc.encode(input).length} UTF-8 bytes`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={chars.map((x) => `${x.char}\t${x.codePoint}\t${x.utf8}`).join("\n")}
      outputLabel="Characters"
      mono={false}
      outputNode={
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <MiniTable
            caption="Characters"
            className="shadow-none"
            maxHeight={9999}
            columns={["Char", "Code point", "Decimal", "UTF-8", "UTF-16", "HTML", "Type"]}
            numeric={[2]}
            rows={chars.map((x) => [
              <span className="font-mono text-[18px]" key="c">
                {x.char === " " ? "␠" : x.char}
              </span>,
              <code className="font-mono font-bold" key="p">
                {x.codePoint}
              </code>,
              String(x.decimal),
              <code className="font-mono text-xs" key="u">
                {x.utf8}
              </code>,
              <code className="font-mono text-xs" key="w">
                {x.utf16}
              </code>,
              <code className="font-mono text-xs" key="h">
                {x.html}
              </code>,
              x.category,
            ])}
          />
        </div>
      }
    />
  );
}
