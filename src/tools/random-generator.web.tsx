"use client";

import { useCallback, useEffect, useState } from "react";
import { Dices, RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

function randomInt(min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) throw Error("Invalid range");
  const span = max - min + 1;
  if (span > 0x100000000) {
    const high = randomInt(0, Math.floor((span - 1) / 0x100000000));
    return min + 0x100000000 * high + randomInt(0, Math.min(0x100000000, span - 0x100000000 * high) - 1);
  }
  const limit = Math.floor(0x100000000 / span) * span;
  const buffer = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buffer);
    if (buffer[0] < limit) return min + (buffer[0] % span);
  }
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const target = randomInt(0, index);
    [copy[index], copy[target]] = [copy[target], copy[index]];
  }
  return copy;
}

const pickSome = <T,>(items: T[], count: number) => shuffle(items).slice(0, Math.max(0, Math.min(count, items.length)));

const randomColor = () => {
  const rgb = [randomInt(0, 255), randomInt(0, 255), randomInt(0, 255)];
  const [r, g, b] = rgb.map((value) => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  const hue = delta === 0 ? 0 : max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  return {
    hex: `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
    rgb,
    hsl: [Math.round(60 * hue), Math.round(100 * saturation), Math.round(100 * lightness)],
  };
};

const FIRST_NAMES = ["Ada", "Alan", "Grace", "Linus", "Margaret", "Ken", "Barbara", "Dennis", "Radia", "Tim", "Hedy", "Edsger", "Frances", "Donald", "Karen", "Guido"];
const LAST_NAMES = ["Lovelace", "Turing", "Hopper", "Torvalds", "Hamilton", "Thompson", "Liskov", "Ritchie", "Perlman", "Berners-Lee", "Lamarr", "Dijkstra", "Allen", "Knuth", "Uhlenbeck", "Rossum"];

function NumberGenerator() {
  const [config, setConfig] = useState({ min: 1, max: 100, count: 1, unique: false, decimals: 0, sort: false });
  const [result, setResult] = useState<number[]>([]);
  const generate = useCallback(() => {
    const run = () => {
      if (!(config.max >= config.min)) return "The maximum must be at least the minimum.";
      if (config.count < 1 || config.count > 1e5) return "Generate between 1 and 100,000 numbers.";
      const scale = 10 ** Math.max(0, Math.min(10, config.decimals));
      const low = Math.ceil(config.min * scale);
      const high = Math.floor(config.max * scale);
      if (high < low) return "No values with that many decimals fit in the range.";
      if (config.unique && high - low + 1 < config.count) return `Only ${high - low + 1} unique values exist in that range.`;
      let values: number[];
      if (config.unique) {
        if (high - low + 1 <= 4 * config.count && high - low < 2e6) values = pickSome(Array.from({ length: high - low + 1 }, (_, index) => low + index), config.count);
        else {
          const seen = new Set<number>();
          while (seen.size < config.count) seen.add(randomInt(low, high));
          values = [...seen];
        }
      } else values = Array.from({ length: config.count }, () => randomInt(low, high));
      values = values.map((value) => value / scale);
      return config.sort ? values.sort((a, b) => a - b) : values;
    };
    const output = run();
    setResult(typeof output === "string" ? (output as unknown as number[]) : output);
  }, [config]);
  useEffect(generate, [generate]);
  const text = Array.isArray(result) ? result.join(config.count > 20 ? "\n" : ", ") : "";
  useToolStatus(typeof result === "string" ? { text: result, tone: "error" } : `${result.length} number${result.length === 1 ? "" : "s"} · crypto.getRandomValues`);

  return (
    <>
      <section className="card grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
        <Field label="Min">{(id) => <NumberInput id={id} value={config.min} onChange={(value) => setConfig({ ...config, min: value })} />}</Field>
        <Field label="Max">{(id) => <NumberInput id={id} value={config.max} onChange={(value) => setConfig({ ...config, max: value })} />}</Field>
        <Field label="How many">{(id) => <NumberInput id={id} value={config.count} min={1} max={1e5} onChange={(value) => setConfig({ ...config, count: value })} />}</Field>
        <Field label="Decimals">{(id) => <NumberInput id={id} value={config.decimals} min={0} max={10} onChange={(value) => setConfig({ ...config, decimals: value })} />}</Field>
        <Checkbox label="No duplicates" checked={config.unique} onChange={(value) => setConfig({ ...config, unique: value })} />
        <Checkbox label="Sort" checked={config.sort} onChange={(value) => setConfig({ ...config, sort: value })} />
      </section>
      <section className="card card-accent flex flex-col items-start gap-3 p-6" aria-live="polite">
        {typeof result === "string" ? (
          <p className="font-bold">{result}</p>
        ) : result.length === 1 ? (
          <p className="font-mono text-[72px] leading-none font-black">{result[0]}</p>
        ) : (
          <pre className="max-h-96 w-full overflow-auto font-mono text-[15px] font-bold whitespace-pre-wrap">{text}</pre>
        )}
        <div className="flex gap-2">
          <Button variant="primary" icon={RefreshCw} onClick={generate}>
            Generate
          </Button>
          {text && <CopyButton text={text} />}
        </div>
      </section>
    </>
  );
}

function ColorGenerator() {
  const [count, setCount] = useState(8);
  const [colors, setColors] = useState(() => Array.from({ length: 8 }, randomColor));
  useToolStatus(`${colors.length} random colors`);
  return (
    <>
      <div className="flex items-end gap-3">
        <Field label="How many">{(id) => <NumberInput id={id} value={count} min={1} max={64} onChange={setCount} />}</Field>
        <Button variant="primary" icon={RefreshCw} onClick={() => setColors(Array.from({ length: count }, randomColor))}>
          Generate
        </Button>
        <CopyButton text={colors.map((color) => color.hex).join(" ")} label="Copy all" />
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {colors.map((color, index) => (
          <li className="card overflow-hidden p-0" key={index}>
            <div className="h-24 border-b border-border" style={{ background: color.hex }} />
            <div className="flex flex-col gap-0.5 p-2 font-mono text-[11px]">
              <span className="flex items-center justify-between text-[13px] font-black">
                {color.hex.toUpperCase()} <CopyButton iconOnly size="xs" text={color.hex} />
              </span>
              <span>rgb({color.rgb.join(", ")})</span>
              <span>hsl({color.hsl[0]}, {color.hsl[1]}%, {color.hsl[2]}%)</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function NameGenerator() {
  const [count, setCount] = useState(10);
  const [kind, setKind] = useState("fullName");
  const [seed, setSeed] = useState(() => randomInt(1, 1e9));
  const names = Array.from({ length: count }, (_, index) => {
    const first = FIRST_NAMES[(seed + index * 7) % FIRST_NAMES.length];
    const last = LAST_NAMES[(seed + index * 13) % LAST_NAMES.length];
    return kind === "firstName" ? first : kind === "lastName" ? last : kind === "username" ? `${first}.${last}`.toLowerCase() : `${first} ${last}`;
  });
  useToolStatus(`${names.length} made-up names`);
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <SegmentedControl
          label="Kind"
          value={kind}
          onChange={setKind}
          options={[
            { value: "fullName", label: "Full name" },
            { value: "firstName", label: "First" },
            { value: "lastName", label: "Last" },
            { value: "username", label: "Username" },
          ]}
        />
        <Field label="How many">{(id) => <NumberInput id={id} value={count} min={1} max={1e3} onChange={setCount} />}</Field>
        <Button variant="primary" icon={RefreshCw} onClick={() => setSeed(randomInt(1, 1e9))}>
          Generate
        </Button>
        <CopyButton text={names.join("\n")} label="Copy all" />
      </div>
      <ul className="card grid grid-cols-1 gap-x-6 p-4 font-semibold sm:grid-cols-2 lg:grid-cols-3">
        {names.map((name, index) => (
          <li className="border-b border-border py-1.5" key={index}>
            {name}
          </li>
        ))}
      </ul>
    </>
  );
}

function PickerGenerator() {
  const [input, setInput] = useState("Ada\nAlan\nGrace\nLinus\nMargaret\nKen");
  const [count, setCount] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const entries = input.split("\n").map((entry) => entry.trim()).filter(Boolean);
  useToolStatus(`${entries.length} entries`);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card flex flex-col gap-3 p-4">
        <Field label="Entries (one per line)">{(id) => <Textarea id={id} rows={10} value={input} onChange={(e) => setInput(e.target.value)} />}</Field>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Pick">{(id) => <NumberInput id={id} value={count} min={1} max={Math.max(1, entries.length)} onChange={setCount} />}</Field>
          <Button variant="primary" icon={Dices} onClick={() => setPicked(pickSome(entries, count))} disabled={!entries.length}>
            Pick
          </Button>
          <Button icon={RefreshCw} onClick={() => setPicked(shuffle(entries))} disabled={!entries.length}>
            Shuffle all
          </Button>
        </div>
      </section>
      <section className="card card-accent flex flex-col gap-2 p-5" aria-live="polite">
        <span className="label">Result</span>
        {picked.length === 0 ? (
          <p className="font-bold">Press Pick or Shuffle.</p>
        ) : picked.length === 1 ? (
          <p className="text-[48px] leading-none font-black break-words">{picked[0]}</p>
        ) : (
          <ol className="list-decimal pl-6 text-[17px] font-bold">
            {picked.map((entry, index) => (
              <li key={index}>{entry}</li>
            ))}
          </ol>
        )}
        {picked.length > 0 && <CopyButton text={picked.join("\n")} />}
      </section>
    </div>
  );
}

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function DiceGenerator() {
  const [dice, setDice] = useState(2);
  const [sides, setSides] = useState(6);
  const [rolls, setRolls] = useState<number[]>([]);
  const [coin, setCoin] = useState<string | null>(null);
  const total = rolls.reduce((sum, value) => sum + value, 0);
  useToolStatus(rolls.length ? `Total ${total}` : "Roll the dice or flip a coin");
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Dice">{(id) => <NumberInput id={id} value={dice} min={1} max={20} onChange={setDice} />}</Field>
          <Field label="Sides">
            <SegmentedControl
              label="Sides"
              size="xs"
              value={String(sides)}
              onChange={(value) => setSides(Number(value))}
              options={[4, 6, 8, 10, 12, 20, 100].map((value) => ({ value: String(value), label: `d${value}` }))}
            />
          </Field>
        </div>
        <Button variant="primary" icon={Dices} onClick={() => setRolls(Array.from({ length: dice }, () => randomInt(1, sides)))}>
          Roll {dice}d{sides}
        </Button>
        <div className="flex flex-wrap gap-3" aria-live="polite">
          {rolls.map((value, index) =>
            sides === 6 ? (
              <div className="grid size-16 grid-cols-3 grid-rows-3 gap-0.5 rounded-lg border border-border bg-card p-2 shadow-xs" aria-label={`Die showing ${value}`} key={index}>
                {Array.from({ length: 9 }, (_, cell) => (
                  <span className={PIPS[value].includes(cell) ? "m-auto size-2.5 rounded-full bg-foreground" : ""} key={cell} />
                ))}
              </div>
            ) : (
              <div className="flex size-16 items-center justify-center rounded-lg border border-border bg-card font-mono text-[22px] font-bold shadow-xs" key={index}>
                {value}
              </div>
            ),
          )}
        </div>
        {rolls.length > 1 && <p className="font-mono text-[18px] font-bold">Total: {total}</p>}
      </section>
      <section className="card flex flex-col items-start gap-4 p-5">
        <span className="label">Coin flip</span>
        <Button variant="secondary" onClick={() => setCoin(randomInt(0, 1) ? "Heads" : "Tails")}>
          Flip a coin
        </Button>
        {coin && (
          <p className="flex size-32 items-center justify-center rounded-full border-2 border-border bg-secondary text-xl font-bold tracking-wide text-secondary-foreground uppercase shadow-xs" aria-live="polite">
            {coin}
          </p>
        )}
      </section>
    </div>
  );
}

export default function RandomGenerator({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState(presetString(preset, "mode", ["number", "color", "name", "picker", "dice"] as const) ?? "number");
  return (
    <ToolPage wide>
      <ToolActions>
        <SegmentedControl
          label="Generator"
          size="xs"
          value={mode}
          onChange={setMode}
          options={[
            { value: "number", label: "Numbers" },
            { value: "color", label: "Colors" },
            { value: "name", label: "Names" },
            { value: "picker", label: "Picker" },
            { value: "dice", label: "Dice" },
          ]}
        />
      </ToolActions>
      {{ number: <NumberGenerator />, color: <ColorGenerator />, name: <NameGenerator />, picker: <PickerGenerator />, dice: <DiceGenerator /> }[mode]}
    </ToolPage>
  );
}
