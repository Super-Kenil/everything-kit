"use client";

import { useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { cn } from "@/lib/utils";
import { presetString, type ToolPreset } from "@/lib/text/helpers";

const SMALL_WORDS = new Set("a an and as at but by for if in nor of on or per the to vs via with".split(" "));
const capFirst = (s: string) => (s ? s[0].toLocaleUpperCase() + s.slice(1).toLocaleLowerCase() : s);

const CASES = [
  { id: "lower", label: "lowercase", example: "hello world" },
  { id: "upper", label: "UPPERCASE", example: "HELLO WORLD" },
  { id: "title", label: "Title Case", example: "Hello World" },
  { id: "sentence", label: "Sentence case", example: "Hello world" },
  { id: "camel", label: "camelCase", example: "helloWorld" },
  { id: "pascal", label: "PascalCase", example: "HelloWorld" },
  { id: "snake", label: "snake_case", example: "hello_world" },
  { id: "screamingSnake", label: "SCREAMING_SNAKE", example: "HELLO_WORLD" },
  { id: "kebab", label: "kebab-case", example: "hello-world" },
  { id: "train", label: "Train-Case", example: "Hello-World" },
  { id: "dot", label: "dot.case", example: "hello.world" },
  { id: "path", label: "path/case", example: "hello/world" },
  { id: "alternating", label: "aLtErNaTiNg", example: "hElLo wOrLd" },
  { id: "inverse", label: "iNVERSE", example: "hELLO wORLD" },
] as const;

function convertLine(line: string, kind: string): string {
  switch (kind) {
    case "lower":
      return line.toLocaleLowerCase();
    case "upper":
      return line.toLocaleUpperCase();
    case "title": {
      let idx = 0;
      return line.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (w) => {
        const first = idx++ === 0;
        const low = w.toLocaleLowerCase();
        if (!first && SMALL_WORDS.has(low)) return low;
        if (w.length > 1 && w === w.toLocaleUpperCase() && /\p{L}/u.test(w)) return w;
        return capFirst(w);
      });
    }
    case "sentence":
      return line
        .toLocaleLowerCase()
        .replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, pre: string, ch: string) => pre + ch.toLocaleUpperCase())
        .replace(/\bi\b/g, "I");
    case "alternating": {
      let idx = 0;
      return [...line].map((c) => (/\p{L}/u.test(c) ? (idx++ % 2 ? c.toLocaleUpperCase() : c.toLocaleLowerCase()) : c)).join("");
    }
    case "inverse":
      return [...line].map((c) => (c === c.toLocaleUpperCase() ? c.toLocaleLowerCase() : c.toLocaleUpperCase())).join("");
  }

  const words = line
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, "$1 $2")
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, "$1 $2")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  if (!words.length) return line;

  switch (kind) {
    case "camel":
      return words.map((w, i) => (i ? capFirst(w) : w.toLocaleLowerCase())).join("");
    case "pascal":
      return words.map(capFirst).join("");
    case "snake":
      return words.map((w) => w.toLocaleLowerCase()).join("_");
    case "screamingSnake":
      return words.map((w) => w.toLocaleUpperCase()).join("_");
    case "kebab":
      return words.map((w) => w.toLocaleLowerCase()).join("-");
    case "train":
      return words.map(capFirst).join("-");
    case "dot":
      return words.map((w) => w.toLocaleLowerCase()).join(".");
    case "path":
      return words.map((w) => w.toLocaleLowerCase()).join("/");
    default:
      return line;
  }
}

export default function CaseConverterTool({ preset }: { preset?: ToolPreset }) {
  const focusCase = presetString(preset, "case");
  const ordered = focusCase ? [...CASES.filter((c) => c.id === focusCase), ...CASES.filter((c) => c.id !== focusCase)] : CASES;
  const [input, setInput] = useState("Everything runs on-device in your browser");

  useTextHandoff((t) => setInput(t));
  const debounced = useDebounced(input, 40);
  useToolStatus("Converted as you type · on-device");

  return (
    <ToolPage>
      <Pane title="Input" onOpenFile={(t) => setInput(t)} onClear={() => setInput("")}>
        <PlainTextArea
          label="Text to convert"
          value={input}
          onChange={setInput}
          className="min-h-[110px] font-sans text-[14px]"
          placeholder="Type or paste text"
        />
      </Pane>
      <ul className="grid gap-2 sm:grid-cols-2">
        {ordered.map((item) => {
          const out = debounced
            .split("\n")
            .map((l) => convertLine(l, item.id))
            .join("\n");
          return (
            <li className={cn("card flex min-w-0 items-start gap-2 p-3", item.id === focusCase && "card-accent sm:col-span-2")} key={item.id}>
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-2xs font-medium tracking-wider text-muted uppercase">{item.label}</p>
                <p className="font-mono text-sm break-words whitespace-pre-wrap text-primary">{out || <span className="text-disabled">{item.example}</span>}</p>
              </div>
              <CopyButton iconOnly size="xs" label={`Copy ${item.label}`} text={out} disabled={!out} />
            </li>
          );
        })}
      </ul>
    </ToolPage>
  );
}
