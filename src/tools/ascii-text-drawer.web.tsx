"use client";

import { useEffect, useState } from "react";
import figlet, { type FontName } from "figlet";
import standardFont from "figlet/importable-fonts/Standard.js";
import { Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane } from "@/components/tool/kit/transform";
import { downloadText } from "@/lib/files/helpers";

if (typeof window !== "undefined") {
  figlet.defaults({ fontPath: "/fonts/figlet" });
  figlet.parseFont("Standard", standardFont);
}

const FONT_LIST = typeof window !== "undefined" ? figlet.fontsSync() : ["Standard"];

export default function AsciiTextDrawerTool() {
  const [text, setText] = useState("Everything Kit");
  const [font, setFont] = useState<string>("Standard");
  const [width, setWidth] = useState(80);
  const [output, setOutput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!text) {
      setOutput("");
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    figlet
      .text(text, {
        font: font as FontName,
        width: Math.max(10, Math.min(400, width || 80)),
        whitespaceBreak: true,
      })
      .then((rendered) => {
        if (!active) return;
        setOutput(rendered);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to render FIGlet font.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [text, font, width]);

  useToolStatus(
    error
      ? { text: error, tone: "error" }
      : loading
        ? { text: `Loading ${font} font…`, tone: "busy" }
        : `Rendered with local FIGlet font “${font}” (${FONT_LIST.length} fonts bundled)`,
  );

  return (
    <ToolPage wide>
      <ToolActions>
        <CopyButton text={output} label="Copy ASCII art" disabled={!output} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!output}
          onClick={() => downloadText(`${output}\n`, "ascii-art.txt")}
        >
          Export .txt
        </Button>
      </ToolActions>

      <section className="card grid gap-4 p-5 md:grid-cols-[minmax(0,1fr)_240px_140px]">
        <Field label="Text to draw">
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter text for ASCII banner…"
            />
          )}
        </Field>

        <Field label="FIGlet font">
          {(id) => (
            <Select id={id} value={font} onChange={(e) => setFont(e.target.value)}>
              {FONT_LIST.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <Field label="Max width">
          {(id) => (
            <NumberInput
              id={id}
              value={width}
              min={10}
              max={400}
              onChange={setWidth}
            />
          )}
        </Field>
      </section>

      <Pane
        title="ASCII Art Output"
        meta={font}
        actions={<CopyButton iconOnly size="xs" text={output} disabled={!output} label="Copy ASCII art" />}
      >
        <div className="scroll-thin overflow-x-auto bg-inset p-4">
          {error ? (
            <p className="text-sm font-semibold text-danger">{error}</p>
          ) : (
            <pre className="m-0 font-mono text-[12px] leading-[1.2] whitespace-pre text-primary">
              {output || (loading ? "Loading font…" : "Enter text above to render ASCII art.")}
            </pre>
          )}
        </div>
      </Pane>
    </ToolPage>
  );
}
