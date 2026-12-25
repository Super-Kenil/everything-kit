"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Upload } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useFilePicker } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { ToolLayout } from "@/components/tool/kit/layout";
import { PanelSection } from "@/components/tool/kit/panel";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { toast } from "@/components/tool/kit/toast";
import { Button as ShadcnButton } from "@/components/ui/button";
import { baseName } from "@/lib/files";
import { useIncomingFiles } from "@/lib/use-files";

interface FontChoice {
  label: string;
  stack: string;
}

const DEFAULT_FONTS: FontChoice[] = [
  { label: "Inter (bundled)", stack: "var(--font-inter), sans-serif" },
  { label: "System UI", stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { label: "Helvetica / Arial", stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { label: "Avenir / Futura", stack: "Avenir, 'Avenir Next', Futura, 'Century Gothic', sans-serif" },
  { label: "Gill Sans / Optima", stack: "'Gill Sans', Optima, 'Trebuchet MS', sans-serif" },
  { label: "Verdana / Tahoma", stack: "Verdana, Tahoma, sans-serif" },
  { label: "Georgia", stack: "Georgia, 'Times New Roman', serif" },
  { label: "Palatino / Book Antiqua", stack: "Palatino, 'Palatino Linotype', 'Book Antiqua', serif" },
  { label: "Garamond / Baskerville", stack: "Garamond, Baskerville, 'Baskerville Old Face', 'Hoefler Text', serif" },
  { label: "Times", stack: "'Times New Roman', Times, serif" },
  { label: "Didot / Bodoni", stack: "Didot, 'Bodoni 72', 'Bodoni MT', serif" },
  { label: "Rockwell / slab", stack: "Rockwell, 'Roboto Slab', 'Courier New', serif" },
  { label: "Monospace", stack: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { label: "Courier", stack: "'Courier New', Courier, monospace" },
];

const PAIR_PRESETS: [string, string, string][] = [
  ["Editorial", "Didot / Bodoni", "Georgia"],
  ["Modern", "Inter (bundled)", "Inter (bundled)"],
  ["Classic", "Garamond / Baskerville", "Helvetica / Arial"],
  ["Friendly", "Avenir / Futura", "Georgia"],
  ["Technical", "Monospace", "System UI"],
  ["Bookish", "Palatino / Book Antiqua", "Palatino / Book Antiqua"],
];

function isFontInstalled(stack: string): boolean {
  const primary = stack.split(",")[0].trim();
  if (/^(system-ui|ui-monospace|sans-serif|serif|monospace|var\()/.test(primary) || primary.includes("Inter")) {
    return true;
  }
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return true;
  const sample = "mmmmmmmmmmlli1WQ@#";
  return (["monospace", "serif", "sans-serif"] as const).some((fallback) => {
    ctx.font = `72px ${fallback}`;
    const baseW = ctx.measureText(sample).width;
    ctx.font = `72px ${primary}, ${fallback}`;
    return ctx.measureText(sample).width !== baseW;
  });
}

export default function FontPairing() {
  const [fonts, setFonts] = useState<FontChoice[]>(DEFAULT_FONTS);
  const [headingStack, setHeadingStack] = useState(DEFAULT_FONTS[10].stack);
  const [bodyStack, setBodyStack] = useState(DEFAULT_FONTS[6].stack);
  const [headingWeight, setHeadingWeight] = useState(700);
  const [bodySize, setBodySize] = useState(17);
  const [headingScale, setHeadingScale] = useState(2.4);
  const [lineHeight, setLineHeight] = useState(1.6);
  const [available, setAvailable] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    setAvailable(new Set(fonts.filter((f) => isFontInstalled(f.stack)).map((f) => f.stack)));
  }, [fonts]);

  const loadFontFiles = useCallback(async (files: File[]) => {
    for (const file of files) {
      try {
        const family = `Local ${baseName(file.name)}`;
        const face = new FontFace(family, await file.arrayBuffer());
        await face.load();
        document.fonts.add(face);
        setFonts((prev) => [{ label: `${baseName(file.name)} (your file)`, stack: `"${family}", sans-serif` }, ...prev]);
        toast(`Loaded ${file.name}`);
      } catch {
        toast(`${file.name} isn't a font this browser can read`, "error");
      }
    }
  }, []);

  useIncomingFiles(loadFontFiles);

  const { open, input } = useFilePicker({
    accept: ".ttf,.otf,.woff,.woff2",
    multiple: true,
    onFiles: loadFontFiles,
  });

  const labelOf = (stack: string) => fonts.find((f) => f.stack === stack)?.label ?? stack;

  const css = useMemo(
    () =>
      `h1, h2, h3 {\n  font-family: ${headingStack};\n  font-weight: ${headingWeight};\n  line-height: 1.1;\n}\n\nbody {\n  font-family: ${bodyStack};\n  font-size: ${bodySize}px;\n  line-height: ${lineHeight};\n}`,
    [headingStack, bodyStack, headingWeight, bodySize, lineHeight]
  );

  useToolStatus(`${labelOf(headingStack)} + ${labelOf(bodyStack)}`);

  const fontSelect = (val: string, onChange: (v: string) => void, id: string) => (
    <Select id={id} value={val} onChange={(e) => onChange(e.target.value)}>
      {fonts.map((f) => (
        <option key={f.stack} value={f.stack}>
          {f.label}
          {available.has(f.stack) ? "" : ", not installed"}
        </option>
      ))}
    </Select>
  );

  const panel = (
    <>
      <PanelSection title="Pairing">
        <Field label="Heading font">{(id) => fontSelect(headingStack, setHeadingStack, id)}</Field>
        <Field label="Body font">{(id) => fontSelect(bodyStack, setBodyStack, id)}</Field>
        <Button size="sm" variant="ghost" icon={Upload} onClick={open}>
          Load font files
        </Button>
        {input}
      </PanelSection>

      <PanelSection title="Presets">
        <div className="grid grid-cols-2 gap-1.5">
          {PAIR_PRESETS.map(([name, hLabel, bLabel]) => (
            <ShadcnButton
              key={name}
              type="button"
              variant="outline"
              size="xs"
              className="justify-start rounded-full font-normal"
              onClick={() => {
                const hFont = DEFAULT_FONTS.find((f) => f.label === hLabel);
                const bFont = DEFAULT_FONTS.find((f) => f.label === bLabel);
                if (hFont) setHeadingStack(hFont.stack);
                if (bFont) setBodyStack(bFont.stack);
              }}
            >
              {name}
            </ShadcnButton>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Settings">
        <Slider label="Heading weight" min={100} max={900} step={100} value={headingWeight} onChange={setHeadingWeight} />
        <Slider label="Body size" min={12} max={24} value={bodySize} onChange={setBodySize} format={(v) => `${v}px`} />
        <Slider
          label="Heading scale"
          min={1.2}
          max={4}
          step={0.1}
          value={headingScale}
          onChange={setHeadingScale}
          format={(v) => `${v}×`}
        />
        <Slider label="Line height" min={1.1} max={2.1} step={0.05} value={lineHeight} onChange={setLineHeight} />
      </PanelSection>

      <PanelSection title="CSS" actions={<CopyButton size="xs" text={css} />}>
        <pre className="overflow-x-auto bg-inset p-2.5 font-mono text-[11px] leading-relaxed">{css}</pre>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Fonts">
      <article
        className="mx-auto max-w-3xl px-6 py-10 md:px-10"
        style={{ fontFamily: bodyStack, fontSize: bodySize, lineHeight }}
      >
        <p
          style={{
            fontFamily: headingStack,
            fontWeight: headingWeight,
            fontSize: 0.8 * bodySize,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
          }}
        >
          Field notes · Issue 07
        </p>
        <p
          style={{
            fontFamily: headingStack,
            fontWeight: headingWeight,
            fontSize: bodySize * headingScale,
            lineHeight: 1.05,
            margin: "0.3em 0 0.4em",
          }}
        >
          The quiet craft of making useful things
        </p>
        <p style={{ fontSize: 1.2 * bodySize, opacity: 0.8 }}>
          Good tools disappear into the work. They are fast, predictable and honest about what they do.
        </p>
        <p
          style={{
            fontFamily: headingStack,
            fontWeight: headingWeight,
            fontSize: bodySize * (1 + (headingScale - 1) / 2),
            lineHeight: 1.15,
            margin: "1.4em 0 0.5em",
          }}
        >
          Everything on-device
        </p>
        <p>
          When software runs on your own device, a whole category of worries goes away. Files don't travel.
          Nothing waits on a server across the world. The quick brown fox jumps over the lazy dog, and
          0123456789 numbers line up neatly in tables.
        </p>
        <p style={{ marginTop: "1em" }}>
          Pairing type is about contrast and harmony: a distinctive heading face draws the eye, while a calm
          body face carries long reading without fatigue. <em>Italics</em> and <strong>bold</strong> should feel
          like part of the same family.
        </p>
        <blockquote
          style={{
            fontFamily: headingStack,
            fontWeight: headingWeight,
            fontSize: 1.5 * bodySize,
            lineHeight: 1.25,
            margin: "1.2em 0",
            paddingLeft: "0.8em",
            borderLeft: "4px solid var(--cat)",
          }}
        >
          “Make it work, make it right, make it fast.”
        </blockquote>
      </article>
    </ToolLayout>
  );
}
