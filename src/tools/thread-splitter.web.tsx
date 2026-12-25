"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { PLATFORM_LIMITS, lengthFor } from "@/lib/social/text";

type Numbering = "slash" | "paren" | "none";

const suffix = (index: number, total: number, numbering: Numbering) =>
  numbering === "slash" ? ` ${index}/${total}` : numbering === "paren" ? ` (${index}/${total})` : "";

function pieces(text: string, limit: number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split(/\n{2,}/)) {
    for (const sentence of paragraph.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) ?? [paragraph]) {
      if (measure(sentence.trim()) <= limit) {
        out.push(sentence);
        continue;
      }
      for (const word of sentence.split(/(?<=\s)/)) {
        if (measure(word) <= limit) {
          out.push(word);
          continue;
        }
        let acc = "";
        for (const ch of word) {
          if (acc && measure(acc + ch) > limit) {
            out.push(acc);
            acc = "";
          }
          acc += ch;
        }
        if (acc) out.push(acc);
      }
    }
    out.push("\n\n");
  }
  out.pop();
  return out;
}

function pack(parts: string[], limitFor: (index: number) => number, measure: (s: string) => number): string[] {
  const out: string[] = [];
  let current = "";
  for (const part of parts) {
    if (part === "\n\n") {
      if (current.trim()) current = `${current.trimEnd()}\n\n`;
      continue;
    }
    const next = current + part;
    if (measure(next.trim()) <= limitFor(out.length + 1) || !current.trim()) {
      current = next;
    } else {
      out.push(current.trim());
      current = part.trimStart();
    }
  }
  if (current.trim()) out.push(current.trim());
  return out;
}

function splitThread(text: string, limit: number, measure: (s: string) => number, numbering: Numbering): string[] {
  const clean = text.replace(/\r\n/g, "\n").trim();
  if (!clean) return [];
  let count = 1;
  for (let i = 0; i < 4; i++) {
    const limitFor = (index: number) => limit - measure(suffix(index, count, numbering));
    const posts = pack(pieces(clean, limitFor(count), measure), limitFor, measure);
    if (posts.length === 1 && numbering !== "none" && measure(clean) <= limit) return [clean];
    if (String(posts.length).length === String(count).length && posts.length <= count) {
      return posts.map((post, index) => post + (posts.length > 1 ? suffix(index + 1, posts.length, numbering) : ""));
    }
    count = posts.length;
  }
  const limitFor = () => limit - measure(suffix(count, count, numbering));
  const posts = pack(pieces(clean, limitFor(), measure), limitFor, measure);
  return posts.map((post, index) => post + (posts.length > 1 ? suffix(index + 1, posts.length, numbering) : ""));
}

const SAMPLE = `Here's how I process files without uploading them anywhere. Everything happens in the browser: images are decoded with createImageBitmap, edited on a canvas and encoded again.

PDFs are parsed with pdf-lib and rendered with pdf.js. Heavy work runs in Web Workers so the page never freezes, and the app works offline once it's loaded.

The result: no accounts, no servers, no waiting for uploads, and nothing about your files leaves your device.`;

const THREAD_PLATFORMS = PLATFORM_LIMITS.filter((p) => ["x", "threads", "bluesky", "mastodon", "sms"].includes(p.id));

export default function ThreadSplitter() {
  const [text, setText] = useState(SAMPLE);
  const [platformId, setPlatformId] = useState("x");
  const [numbering, setNumbering] = useState<Numbering>("slash");
  useTextHandoff((t) => setText(t));

  const platform = THREAD_PLATFORMS.find((p) => p.id === platformId) ?? THREAD_PLATFORMS[0];
  const posts = useMemo(() => splitThread(text, platform.limit, (s) => lengthFor(platform, s), numbering), [text, platform, numbering]);

  useToolStatus(posts.length ? `${posts.length} post${posts.length === 1 ? "" : "s"} · ${platform.label} limit ${platform.limit}` : "Paste your text");

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Platform" className="min-w-[200px]">
              {(id) => (
                <Select id={id} value={platformId} onChange={(e) => setPlatformId(e.target.value)}>
                  {THREAD_PLATFORMS.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.label} ({p.limit})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SegmentedControl
              label="Numbering"
              size="xs"
              value={numbering}
              onChange={setNumbering}
              options={[
                { value: "slash", label: "1/5" },
                { value: "paren", label: "(1/5)" },
                { value: "none", label: "None" },
              ]}
            />
          </div>
          <Field label="Long text">{(id) => <Textarea id={id} rows={18} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        </section>
        <section className="flex flex-col gap-3" aria-label="Thread">
          <div className="flex items-center justify-between">
            <span className="label">{posts.length} posts</span>
            <CopyButton text={posts.join("\n\n---\n\n")} label="Copy all" />
          </div>
          <ol className="flex flex-col gap-2">
            {posts.map((post, index) => (
              <li className="card flex gap-3 p-3" key={index}>
                <span className="font-mono text-xs font-bold">{index + 1}</span>
                <p className="min-w-0 flex-1 text-sm whitespace-pre-wrap">{post}</p>
                <div className="flex flex-col items-end gap-1">
                  <CopyButton text={post} iconOnly size="xs" label={`Copy post ${index + 1}`} />
                  <span className="font-mono text-2xs">
                    {lengthFor(platform, post)}/{platform.limit}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </ToolPage>
  );
}
