"use client";

import { useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { presetString, type ToolPreset } from "@/lib/text/helpers";

const LOWER = "abcdefghijklmnopqrstuvwxyz";

function buildCodeMap(upperStart: number | null, lowerStart: number | null, digitStart: number | null, overrides: Record<string, string> = {}) {
  const map = new Map<string, string>();
  if (upperStart !== null) {
    [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].forEach((c, i) => map.set(c, String.fromCodePoint(upperStart + i)));
  }
  if (lowerStart !== null) {
    [...LOWER].forEach((c, i) => map.set(c, String.fromCodePoint(lowerStart + i)));
  }
  if (digitStart !== null) {
    for (let i = 0; i < 10; i++) map.set(String(i), String.fromCodePoint(digitStart + i));
  }
  for (const [k, v] of Object.entries(overrides)) map.set(k, v);
  return map;
}

const zipMap = (keys: string, vals: string) => new Map([...keys].map((k, i) => [k, [...vals][i]]));
const applyMap = (map: Map<string, string>) => (s: string) => Array.from(s, (c) => map.get(c) ?? c).join("");
const combining = (mark: string) => (s: string) => Array.from(s, (c) => (/\s/.test(c) ? c : c + mark)).join("");

const SMALL_CAPS = zipMap(LOWER, "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ");
const SUPERSCRIPT = zipMap("abcdefghijklmnoprstuvwxyzABDEGHIJKLMNOPRTUVW0123456789+-=()", "ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻᴬᴮᴰᴱᴳᴴᴵᴶᴷᴸᴹᴺᴼᴾᴿᵀᵁⱽᵂ⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾");
const SUBSCRIPT = zipMap("aehijklmnoprstuvx0123456789+-=()", "ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎");
const UPSIDE_DOWN = zipMap(
  "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'\"()[]{}<>&_;",
  "ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ꓭƆꓷƎℲ⅁HIſꓘ⅂WNOԀΌꓤS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙'¡¿,„)(][}{><⅋‾؛",
);
const CIRCLED_DIGITS = new Map<string, string>([
  ["0", "⓪"],
  ...Array.from({ length: 9 }, (_, i) => [String(i + 1), String.fromCodePoint(0x2460 + i)] as const),
]);

const STYLES: { id: string; label: string; convert: (s: string) => string }[] = [
  { id: "bold", label: "Bold", convert: applyMap(buildCodeMap(0x1d400, 0x1d41a, 0x1d7ce)) },
  { id: "italic", label: "Italic", convert: applyMap(buildCodeMap(0x1d434, 0x1d44e, null, { h: "ℎ" })) },
  { id: "bold-italic", label: "Bold italic", convert: applyMap(buildCodeMap(0x1d468, 0x1d482, null)) },
  { id: "sans-bold", label: "Sans bold", convert: applyMap(buildCodeMap(0x1d5d4, 0x1d5ee, 0x1d7ec)) },
  { id: "sans-italic", label: "Sans italic", convert: applyMap(buildCodeMap(0x1d608, 0x1d622, null)) },
  { id: "sans-bold-italic", label: "Sans bold italic", convert: applyMap(buildCodeMap(0x1d63c, 0x1d656, null)) },
  { id: "sans", label: "Sans", convert: applyMap(buildCodeMap(0x1d5a0, 0x1d5ba, 0x1d7e2)) },
  {
    id: "script",
    label: "Script",
    convert: applyMap(buildCodeMap(0x1d49c, 0x1d4b6, null, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" })),
  },
  { id: "bold-script", label: "Bold script", convert: applyMap(buildCodeMap(0x1d4d0, 0x1d4ea, null)) },
  { id: "fraktur", label: "Fraktur (Gothic)", convert: applyMap(buildCodeMap(0x1d504, 0x1d51e, null, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" })) },
  { id: "bold-fraktur", label: "Bold fraktur", convert: applyMap(buildCodeMap(0x1d56c, 0x1d586, null)) },
  {
    id: "double-struck",
    label: "Double-struck",
    convert: applyMap(buildCodeMap(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" })),
  },
  { id: "monospace", label: "Monospace", convert: applyMap(buildCodeMap(0x1d670, 0x1d68a, 0x1d7f6)) },
  {
    id: "fullwidth",
    label: "Fullwidth (vaporwave)",
    convert: applyMap(
      new Map([
        ...buildCodeMap(0xff21, 0xff41, 0xff10),
        [" ", "　"],
        ...[..."!?.,:;-"].map((c) => [c, String.fromCodePoint(c.codePointAt(0)! + 0xfee0)] as const),
      ]),
    ),
  },
  { id: "small-caps", label: "Small caps", convert: (s) => applyMap(SMALL_CAPS)(s.toLowerCase()) },
  { id: "circled", label: "Circled", convert: applyMap(new Map([...buildCodeMap(0x24b6, 0x24d0, null), ...CIRCLED_DIGITS])) },
  { id: "circled-negative", label: "Circled (filled)", convert: (s) => applyMap(buildCodeMap(0x1f150, null, null))(s.toUpperCase()) },
  { id: "squared", label: "Squared", convert: (s) => applyMap(buildCodeMap(0x1f130, null, null))(s.toUpperCase()) },
  { id: "squared-negative", label: "Squared (filled)", convert: (s) => applyMap(buildCodeMap(0x1f170, null, null))(s.toUpperCase()) },
  { id: "parenthesized", label: "Parenthesized", convert: (s) => applyMap(buildCodeMap(null, 0x249c, null))(s.toLowerCase()) },
  { id: "superscript", label: "Superscript", convert: applyMap(SUPERSCRIPT) },
  { id: "subscript", label: "Subscript", convert: (s) => applyMap(SUBSCRIPT)(s.toLowerCase()) },
  {
    id: "upside-down",
    label: "Upside down",
    convert: (s) => Array.from(s, (c) => UPSIDE_DOWN.get(c) ?? c).reverse().join(""),
  },
  { id: "strikethrough", label: "Strikethrough", convert: combining("\u0336") },
  { id: "underline", label: "Underline", convert: combining("\u0332") },
  { id: "double-underline", label: "Double underline", convert: combining("\u0333") },
  { id: "slashed", label: "Slashed", convert: combining("\u0338") },
  { id: "spaced", label: "S p a c e d", convert: (s) => Array.from(s).join(" ") },
];

const FLIP_REVERSE = new Map([...UPSIDE_DOWN].map(([k, v]) => [v, k]));

function toPlainText(input: string): string {
  return input
    .normalize("NFKC")
    .replace(/[\u0332\u0333\u0336\u0338]/g, "")
    .replace(/[\u{1F130}-\u{1F149}]/gu, (c) => String.fromCodePoint(c.codePointAt(0)! - 0x1f130 + 65))
    .replace(/[\u{1F150}-\u{1F169}]/gu, (c) => String.fromCodePoint(c.codePointAt(0)! - 0x1f150 + 65))
    .replace(/[\u{1F170}-\u{1F189}]/gu, (c) => String.fromCodePoint(c.codePointAt(0)! - 0x1f170 + 65))
    .replace(/[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀᴛᴜᴠᴡʏᴢ]/g, (c) => [...SMALL_CAPS].find(([, v]) => v === c)?.[0] ?? c)
    .replace(/[ɐɔǝɟƃɥᴉɾʞɯɹʇʌʍʎ∀ꓭƆꓷƎℲ⅁ſꓘ⅂ԀΌꓤ⊥∩Λ⅄Ɩᄅㄣϛㄥ˙¡¿„⅋‾؛]/g, (c) => FLIP_REVERSE.get(c) ?? c);
}

export default function FancyTextTool({ preset }: { preset?: ToolPreset }) {
  const focusStyle = presetString(preset, "style");
  const [text, setText] = useState("Everything runs on your device");
  const [dir, setDir] = useState<"style" | "plain">(() => presetString(preset, "dir", ["style", "plain"] as const) ?? "style");

  useTextHandoff((t) => setText(t));
  useToolStatus(`${STYLES.length} styles · copy any line`);

  const ordered = focusStyle ? [...STYLES].sort((a, b) => (a.id === focusStyle ? -1 : Number(b.id === focusStyle))) : STYLES;
  const plain = toPlainText(text);

  return (
    <ToolPage>
      <SegmentedControl
        label="Direction"
        value={dir}
        onChange={setDir}
        options={[
          { value: "style", label: "Style my text" },
          { value: "plain", label: "Back to plain text" },
        ]}
      />
      <Field label={dir === "style" ? "Your text" : "Fancy text to clean up"}>
        {(id) => <Textarea id={id} rows={3} value={text} onChange={(e) => setText(e.target.value)} className="text-base" />}
      </Field>
      {dir === "plain" ? (
        <section className="card flex items-start gap-3 p-4">
          <p className="min-w-0 flex-1 text-base break-words" aria-label="Plain text">
            {plain}
          </p>
          <CopyButton text={plain} />
        </section>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Styles">
          {ordered.map((style) => {
            const styled = style.convert(text);
            return (
              <li className={cn("card flex items-center gap-3 px-4 py-3", style.id === focusStyle && "card-accent")} data-cat="text" key={style.id}>
                <div className="min-w-0 flex-1">
                  <p className="label">{style.label}</p>
                  <p className="mt-0.5 truncate text-lg" data-style={style.id}>
                    {styled}
                  </p>
                </div>
                <CopyButton text={styled} iconOnly label={`Copy ${style.label}`} />
              </li>
            );
          })}
        </ul>
      )}
      <Notice>
        These are real Unicode characters, so they work in bios, posts and names. Screen readers may spell them out letter by letter, and some apps or fonts don’t show every style,
        keep important text plain.
      </Notice>
    </ToolPage>
  );
}
