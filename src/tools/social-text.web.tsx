"use client";

import { Fragment, useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { TransformLayout } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { Meter, MeterIndicator, MeterTrack } from "@/components/ui/meter";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { PLATFORM_LIMITS, formatCaption, formatHashtags, lengthFor } from "@/lib/social/text";

const SAMPLE_POST = "Everything you need, right in your browser. Your files never leave your device ✨ https://example.com/jellykit";

function Counter() {
  const [text, setText] = useState(SAMPLE_POST);
  useTextHandoff((t) => setText(t));

  const rows = useMemo(() => PLATFORM_LIMITS.map((p) => ({ p, n: lengthFor(p, text) })), [text]);
  const over = rows.filter((r) => r.n > r.p.limit).length;

  useToolStatus(over ? { text: `Too long for ${over} platform${over === 1 ? "" : "s"}`, tone: "error" } : "Fits every platform listed");

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-2 p-4">
          <Field label="Your post">{(id) => <Textarea id={id} rows={12} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          <div className="flex items-center gap-2">
            <CopyButton text={text} />
            <span className="ml-auto font-mono text-xs">
              {Array.from(text).length} characters · {text.trim() ? text.trim().split(/\s+/).length : 0} words
            </span>
          </div>
        </section>
        <ul className="card flex flex-col divide-y divide-border p-2" aria-label="Platform limits">
          {rows.map(({ p, n }) => {
            const ratio = Math.min(1, n / p.limit);
            const isOver = n > p.limit;
            return (
              <li className="flex flex-col gap-1 px-2 py-2" key={p.id}>
                <div className="flex items-baseline gap-2">
                  <span className="text-[13.5px] font-bold">{p.label}</span>
                  <span className={cn("ml-auto font-mono text-xs font-black", isOver && "text-danger")}>
                    {n.toLocaleString()} / {p.limit.toLocaleString()}
                  </span>
                </div>
                <Meter
                  value={Math.min(n, p.limit)}
                  min={0}
                  max={p.limit}
                  aria-label={`${p.label} usage`}
                  aria-valuetext={`${n.toLocaleString()} of ${p.limit.toLocaleString()} characters`}
                >
                  <MeterTrack className="h-2">
                    <MeterIndicator className={isOver ? "bg-destructive" : undefined} />
                  </MeterTrack>
                </Meter>
                {(isOver || p.note) && (
                  <span className={cn("text-[11px]", isOver ? "font-bold text-danger" : "text-secondary")}>
                    {isOver ? `${(n - p.limit).toLocaleString()} over the limit` : p.note}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </ToolPage>
  );
}

function CaptionFormatter() {
  const [text, setText] = useState("Golden hour at the pier 🌅 #sunset\n\n\nShot on my phone, edited in Jellykit.\n\n#photography #sunset #travel");
  const [opts, setOpts] = useState({ keepBlankLines: true, trimLines: true, collapseSpaces: true, hashtagsAtEnd: true, separator: "dots" as "dots" | "none" });
  useTextHandoff((t) => setText(t));

  const output = formatCaption(text, opts);
  useToolStatus(`${Array.from(output).length} / 2,200 characters (Instagram)`);

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={output}
      inputLabel="Caption"
      outputLabel="Formatted"
      options={
        <Fragment>
          <Checkbox label="Keep blank lines (Instagram-safe)" checked={opts.keepBlankLines} onChange={(v) => setOpts({ ...opts, keepBlankLines: v })} />
          <Checkbox label="Trim lines" checked={opts.trimLines} onChange={(v) => setOpts({ ...opts, trimLines: v })} />
          <Checkbox label="Collapse extra spaces" checked={opts.collapseSpaces} onChange={(v) => setOpts({ ...opts, collapseSpaces: v })} />
          <Checkbox label="Move hashtags to the end" checked={opts.hashtagsAtEnd} onChange={(v) => setOpts({ ...opts, hashtagsAtEnd: v })} />
          {opts.hashtagsAtEnd && (
            <SegmentedControl
              label="Separator"
              size="xs"
              value={opts.separator}
              onChange={(v) => setOpts({ ...opts, separator: v })}
              options={[
                { value: "dots", label: "Dots" },
                { value: "none", label: "Blank line" },
              ]}
            />
          )}
        </Fragment>
      }
    />
  );
}

function HashtagFormatter() {
  const [text, setText] = useState("summer vibes\ntravel photography\n#Travel\nnew york city, street food");
  const [style, setStyle] = useState<"camel" | "lower" | "keep">("camel");
  const [max, setMax] = useState(30);
  const [sort, setSort] = useState(false);
  useTextHandoff((t) => setText(t));

  const result = formatHashtags(text, { style, max, sort });
  useToolStatus(
    result.dropped ? { text: `${result.tags.length} hashtags · ${result.dropped} over the limit dropped`, tone: "error" } : `${result.tags.length} hashtags`
  );

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={result.tags.join(" ")}
      inputLabel="Words or phrases"
      outputLabel="Hashtags"
      options={
        <Fragment>
          <SegmentedControl
            label="Style"
            value={style}
            onChange={setStyle}
            options={[
              { value: "camel", label: "#CamelCase" },
              { value: "lower", label: "#lowercase" },
              { value: "keep", label: "#AsTyped" },
            ]}
          />
          <Field label="Max">{(id) => <NumberInput id={id} value={max} min={1} max={100} onChange={setMax} />}</Field>
          <Checkbox label="Sort A–Z" checked={sort} onChange={setSort} />
        </Fragment>
      }
    />
  );
}

export default function SocialTextTool({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["counter", "caption", "hashtags"] as const) ?? "counter";
  if (mode === "caption") return <CaptionFormatter />;
  if (mode === "hashtags") return <HashtagFormatter />;
  return <Counter />;
}
