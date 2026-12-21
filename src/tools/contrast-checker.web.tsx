"use client";

import { useState } from "react";
import { ArrowLeftRight, Check, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { parseColor, rgbToHex, suggestAccessible, wcag } from "@/lib/design/color";

function WcagRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center gap-3 border-b border-subtle py-2 last:border-0">
      <span
        className={cn(
          "flex size-5 items-center justify-center rounded-sm",
          ok ? "bg-success-muted text-success" : "bg-danger-muted text-danger"
        )}
      >
        {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
      </span>
      <span className="text-sm text-primary">{label}</span>
      <span className="ml-auto text-xs text-muted">{detail}</span>
      <span className={cn("w-10 text-right text-xs font-medium", ok ? "text-success" : "text-danger")}>
        {ok ? "Pass" : "Fail"}
      </span>
    </li>
  );
}

export default function ContrastChecker() {
  const [fgRaw, setFgRaw] = useState("#4D6FFF");
  const [bgRaw, setBgRaw] = useState("#F4F0E8");

  const fg = parseColor(fgRaw);
  const bg = parseColor(bgRaw);
  const valid = Boolean(fg && bg);
  const opaqueBg = bg ? { ...bg, a: 1 } : null;
  const result = fg && opaqueBg ? wcag(fg, opaqueBg) : null;
  const aaFix = fg && opaqueBg && result && !result.aaNormal ? suggestAccessible(fg, opaqueBg, 4.5) : null;
  const aaaFix = fg && opaqueBg && result && !result.aaaNormal ? suggestAccessible(fg, opaqueBg, 7) : null;

  useToolStatus(
    result
      ? `Contrast ratio ${result.ratio.toFixed(2)}:1`
      : { text: "Enter two valid colors", tone: "error" }
  );

  return (
    <ToolPage>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowLeftRight}
          onClick={() => {
            setFgRaw(bgRaw);
            setBgRaw(fgRaw);
          }}
        >
          Swap
        </Button>
      </ToolActions>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Text color">
          <ColorInput label="Text color" value={fgRaw} onChange={setFgRaw} />
        </Field>
        <Field label="Background color">
          <ColorInput label="Background color" value={bgRaw} onChange={setBgRaw} />
        </Field>
      </div>

      {valid && fg && opaqueBg && result && (
        <>
          <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
            <div
              className="flex flex-col gap-4 rounded-[var(--r-lg)] border border-border p-6"
              style={{ background: rgbToHex(opaqueBg), color: rgbToHex(fg) }}
            >
              <p className="text-3xl font-semibold tracking-tight">Large heading text</p>
              <p className="text-lg">Large text is 18pt (24px) or 14pt (18.66px) bold.</p>
              <p className="text-sm leading-relaxed">
                Normal body text needs a contrast ratio of at least 4.5:1 for WCAG AA and 7:1 for AAA. This
                sentence is set at 14px to show how body copy reads.
              </p>
              <div className="flex items-center gap-2">
                <span className="rounded-md border px-3 py-1.5 text-sm" style={{ borderColor: rgbToHex(fg) }}>
                  Button
                </span>
                <span className="text-xs opacity-100">Small caption · 12px</span>
              </div>
            </div>

            <div className="flex flex-col gap-3">
              <div className="card-flat p-4">
                <p className="text-2xs tracking-wider text-muted uppercase">Contrast ratio</p>
                <p className="mt-1 text-[40px] leading-none font-semibold tracking-tight tabular-nums">
                  {result.ratio.toFixed(2)}
                  <span className="text-lg text-muted">:1</span>
                </p>
              </div>

              <ul className="card-flat px-3">
                <WcagRow label="AA · normal text" ok={result.aaNormal} detail="≥ 4.5" />
                <WcagRow label="AA · large text" ok={result.aaLarge} detail="≥ 3" />
                <WcagRow label="AAA · normal text" ok={result.aaaNormal} detail="≥ 7" />
                <WcagRow label="AAA · large text" ok={result.aaaLarge} detail="≥ 4.5" />
                <WcagRow label="UI components & graphics" ok={result.uiComponents} detail="≥ 3" />
              </ul>
            </div>
          </div>

          {(aaFix || aaaFix) && (
            <section className="card-flat p-3">
              <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">
                Closest accessible text colors
              </h2>
              <div className="flex flex-wrap gap-3">
                {([
                  ["AA", aaFix],
                  ["AAA", aaaFix],
                ] as const).map(([tier, col]) =>
                  col ? (
                    <ShadcnButton
                      key={tier}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFgRaw(rgbToHex(col))}
                      className="h-auto gap-2 px-2.5 py-1.5 text-sm font-normal"
                    >
                      <span
                        className="size-4 rounded-sm border border-black/30"
                        style={{ background: rgbToHex(col) }}
                      />
                      <span className="font-mono">{rgbToHex(col)}</span>
                      <span className="text-xs text-muted">meets {tier}</span>
                    </ShadcnButton>
                  ) : null
                )}
              </div>
            </section>
          )}

          {fg.a < 1 && (
            <p className="text-xs text-muted">
              The text color is translucent; it is blended over the background before measuring.
            </p>
          )}
        </>
      )}

      {!valid && (
        <p className="text-sm text-danger">
          {fg ? "The background color" : "The text color"} isn’t a recognized color.
        </p>
      )}
    </ToolPage>
  );
}
