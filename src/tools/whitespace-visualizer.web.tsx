"use client";

import { useMemo, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { cleanInvisibles, countInvisibles, invisibleInfo, trailingWhitespaceLines } from "@/lib/text/ops";

export default function WhitespaceVisualizerTool() {
  const [text, setText] = useState("Hello\u00A0world\u200B!\tTabbed   spaces  \nNormal line\n\u202Eevil.txt\u202C reversed\n");
  const [showNormal, setShowNormal] = useState(true);

  useTextHandoff((t) => setText(t));

  const found = useMemo(() => countInvisibles(text), [text]);
  const suspiciousCount = found.filter((x) => x.char.suspicious).reduce((acc, x) => acc + x.count, 0);
  const trailingLines = useMemo(() => trailingWhitespaceLines(text), [text]);

  useToolStatus(
    suspiciousCount
      ? { text: `${suspiciousCount} suspicious invisible character${suspiciousCount === 1 ? "" : "s"}`, tone: "error" }
      : "No suspicious characters",
  );

  const rendered = useMemo(() => {
    const out: React.ReactNode[] = [];
    let k = 0;
    for (const ch of text.slice(0, 50000)) {
      const info = invisibleInfo(ch.codePointAt(0));
      if (ch === "\n") {
        out.push(
          <span key={k++}>
            <span className="ws-mark">¶</span>
            {"\n"}
          </span>,
        );
      } else if (info && (info.suspicious || showNormal)) {
        out.push(
          <span
            key={k++}
            title={`${info.name} (U+${info.code.toString(16).toUpperCase().padStart(4, "0")})`}
            className={info.suspicious ? "ws-bad" : "ws-mark"}
          >
            {info.symbol}
            {ch === "\t" ? "\t" : ""}
          </span>,
        );
      } else {
        out.push(ch);
      }
    }
    return out;
  }, [text, showNormal]);

  return (
    <ToolPage wide>
      <div className="grid gap-3 lg:grid-cols-2">
        <Pane title="Text" onOpenFile={(t) => setText(t)} onClear={() => setText("")} className="min-h-[280px]">
          <PlainTextArea label="Text to inspect" value={text} onChange={setText} onDropText={(t) => setText(t)} />
        </Pane>
        <Pane
          title="Revealed"
          meta={text.length > 50000 ? `first ${(50000).toLocaleString()} characters` : undefined}
          className="min-h-[280px]"
          actions={<Checkbox label="Show spaces & tabs" checked={showNormal} onChange={setShowNormal} />}
        >
          <pre className="min-h-0 flex-1 overflow-auto bg-inset p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">{rendered}</pre>
        </Pane>
      </div>
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="card p-4">
          <span className="label">Found</span>
          {found.length === 0 ? (
            <p className="mt-2 text-sm text-secondary">No special whitespace or invisible characters.</p>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-2">
              {found.map((item) => (
                <li key={item.char.code}>
                  <Badge tone={item.char.suspicious ? "danger" : "default"}>
                    <span className="font-mono">{item.char.symbol}</span> {item.char.name} <b className="tabular-nums">×{item.count}</b>
                  </Badge>
                </li>
              ))}
              {trailingLines > 0 && (
                <li>
                  <Badge>
                    Trailing whitespace on {trailingLines} line{trailingLines === 1 ? "" : "s"}
                  </Badge>
                </li>
              )}
            </ul>
          )}
          {found.some((x) => x.char.name.includes("override") || x.char.name.includes("isolate") || x.char.name.includes("embedding")) && (
            <p className="mt-3 text-xs font-medium text-danger">
              Bidirectional control characters can make text display differently from how it is stored (a “Trojan Source” risk in code).
            </p>
          )}
        </div>
        <div className="flex items-start gap-2 md:flex-col">
          <Button variant="primary" icon={Sparkles} disabled={!suspiciousCount} onClick={() => setText(cleanInvisibles(text))}>
            Remove invisible characters
          </Button>
          <CopyButton text={() => cleanInvisibles(text)} label="Copy cleaned text" />
        </div>
      </div>
    </ToolPage>
  );
}
