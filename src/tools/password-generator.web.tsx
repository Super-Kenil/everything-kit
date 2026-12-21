"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useHotkey } from "@/components/tool/kit/hooks";
import { Field, Input } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Slider } from "@/components/tool/kit/slider";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  crackTime,
  entropyBits,
  generatePassphrase,
  generatePassword,
  passphraseEntropy,
  poolSize,
  randomBytes,
  randomString,
  strengthLabel,
  toBase64,
  toHex,
} from "@/lib/utilities/generators";
import { WORDS } from "@/lib/utilities/words";

type GenMode = "password" | "passphrase" | "random" | "secret";
type RandomAlphabet = "alnum" | "lower" | "hex" | "digits" | "base58" | "custom";

const ALPHABETS: Record<Exclude<RandomAlphabet, "custom">, string> = {
  alnum: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
  lower: "abcdefghijklmnopqrstuvwxyz0123456789",
  hex: "0123456789abcdef",
  digits: "0123456789",
  base58: "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",
};

function EntropyMeter({ bits }: { bits: number }) {
  const { label, level } = strengthLabel(bits);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-3 gap-1" aria-hidden>
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className={cn(
              "flex-1 rounded-xs border border-border",
              idx <= level
                ? level < 1
                  ? "bg-[#FF6B5E]"
                  : level < 2
                    ? "bg-[#FFD84D]"
                    : "bg-[#B8F34A]"
                : "bg-transparent",
            )}
          />
        ))}
      </div>
      <p className="text-sm">
        <b>{label}</b> · {Math.round(bits)} bits of entropy · ~{crackTime(bits)} to brute-force offline
      </p>
    </div>
  );
}

export default function PasswordGeneratorTool({ preset }: { preset?: ToolPreset }) {
  const [mode, setMode] = useState<GenMode>(
    presetString(preset, "mode", ["password", "passphrase", "random", "secret"] as const) ?? "password",
  );
  const [pwOpts, setPwOpts] = useState({
    length: 20,
    lower: true,
    upper: true,
    digits: true,
    symbols: true,
    avoidAmbiguous: false,
  });
  const [phraseOpts, setPhraseOpts] = useState({
    words: 6,
    separator: "-",
    capitalize: true,
    includeNumber: true,
  });
  const [randOpts, setRandOpts] = useState<{
    length: number;
    alphabet: RandomAlphabet;
    custom: string;
  }>({
    length: 32,
    alphabet: presetString(preset, "alphabet", ["alnum", "lower", "hex", "digits", "base58"] as const) ?? "alnum",
    custom: "",
  });
  const [secretBytes, setSecretBytes] = useState(32);
  const [count, setCount] = useState(5);
  const [results, setResults] = useState<string[]>([]);

  const makeOne = useCallback(() => {
    if (mode === "password") return generatePassword(pwOpts);
    if (mode === "passphrase") return generatePassphrase(phraseOpts);
    if (mode === "random") {
      return randomString(
        randOpts.length,
        randOpts.alphabet === "custom" ? randOpts.custom : ALPHABETS[randOpts.alphabet],
      );
    }
    return toHex(randomBytes(secretBytes));
  }, [mode, pwOpts, phraseOpts, randOpts, secretBytes]);

  const generateAll = useCallback(() => {
    setResults(Array.from({ length: count }, makeOne));
  }, [count, makeOne]);

  useEffect(generateAll, [generateAll]);
  useHotkey("mod+enter", generateAll);

  const bits = useMemo(() => {
    if (mode === "password") return entropyBits(poolSize(pwOpts), pwOpts.length);
    if (mode === "passphrase") return passphraseEntropy(phraseOpts);
    if (mode === "random") {
      const chars = randOpts.alphabet === "custom" ? randOpts.custom : ALPHABETS[randOpts.alphabet];
      return entropyBits(new Set(chars).size, randOpts.length);
    }
    return 8 * secretBytes;
  }, [mode, pwOpts, phraseOpts, randOpts, secretBytes]);

  useToolStatus(`Generated with crypto.getRandomValues · ${Math.round(bits)} bits`);

  const [primary, ...more] = results;
  const encodings = useMemo(() => {
    if (mode !== "secret" || !primary) return null;
    const hexPairs = primary.match(/../g);
    if (!hexPairs) return null;
    const raw = new Uint8Array(hexPairs.map((pair) => parseInt(pair, 16)));
    return [
      ["Hex", primary],
      ["Base64", toBase64(raw)],
      ["Base64URL", toBase64(raw, true)],
    ] as const;
  }, [mode, primary]);

  return (
    <ToolPage>
      <SegmentedControl
        label="Generator"
        value={mode}
        onChange={setMode}
        options={[
          { value: "password", label: "Password" },
          { value: "passphrase", label: "Passphrase" },
          { value: "random", label: "Random string" },
          { value: "secret", label: "Secret key" },
        ]}
      />

      <section className="card card-accent flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <output
            aria-live="polite"
            className="min-w-0 flex-1 font-mono text-[22px] leading-snug font-bold break-all select-all md:text-[26px]"
          >
            {primary}
          </output>
          <div className="flex shrink-0 gap-1.5">
            <CopyButton text={primary ?? ""} iconOnly />
            <Button icon={RefreshCw} onClick={generateAll} tooltip="Regenerate" shortcut="mod+enter">
              New
            </Button>
          </div>
        </div>
        <EntropyMeter bits={bits} />
      </section>

      <section className="card grid gap-5 p-5 md:grid-cols-2">
        {mode === "password" && (
          <>
            <Slider
              label="Length"
              min={6}
              max={128}
              value={pwOpts.length}
              onChange={(v) => setPwOpts({ ...pwOpts, length: v })}
            />
            <div className="grid grid-cols-2 gap-2">
              <Checkbox label="Lowercase a–z" checked={pwOpts.lower} onChange={(v) => setPwOpts({ ...pwOpts, lower: v })} />
              <Checkbox label="Uppercase A–Z" checked={pwOpts.upper} onChange={(v) => setPwOpts({ ...pwOpts, upper: v })} />
              <Checkbox label="Digits 0–9" checked={pwOpts.digits} onChange={(v) => setPwOpts({ ...pwOpts, digits: v })} />
              <Checkbox label="Symbols !@#" checked={pwOpts.symbols} onChange={(v) => setPwOpts({ ...pwOpts, symbols: v })} />
              <Checkbox
                label="Avoid look-alikes (Il1O0)"
                checked={pwOpts.avoidAmbiguous}
                onChange={(v) => setPwOpts({ ...pwOpts, avoidAmbiguous: v })}
              />
            </div>
          </>
        )}

        {mode === "passphrase" && (
          <>
            <Slider
              label="Words"
              min={3}
              max={12}
              value={phraseOpts.words}
              onChange={(v) => setPhraseOpts({ ...phraseOpts, words: v })}
            />
            <div className="flex flex-col gap-2">
              <Field label="Separator">
                {(id) => (
                  <Input
                    id={id}
                    value={phraseOpts.separator}
                    onChange={(e) => setPhraseOpts({ ...phraseOpts, separator: e.target.value.slice(0, 3) })}
                    className="w-20 font-mono"
                  />
                )}
              </Field>
              <Checkbox
                label="Capitalize words"
                checked={phraseOpts.capitalize}
                onChange={(v) => setPhraseOpts({ ...phraseOpts, capitalize: v })}
              />
              <Checkbox
                label="Add a digit"
                checked={phraseOpts.includeNumber}
                onChange={(v) => setPhraseOpts({ ...phraseOpts, includeNumber: v })}
              />
              <p className="text-2xs text-secondary">
                Word list: {WORDS.length} words ({Math.log2(WORDS.length).toFixed(1)} bits per word).
              </p>
            </div>
          </>
        )}

        {mode === "random" && (
          <>
            <Slider
              label="Length"
              min={1}
              max={256}
              value={randOpts.length}
              onChange={(v) => setRandOpts({ ...randOpts, length: v })}
            />
            <div className="flex flex-col gap-2">
              <SegmentedControl
                label="Characters"
                size="xs"
                value={randOpts.alphabet}
                onChange={(v) => setRandOpts({ ...randOpts, alphabet: v })}
                options={[
                  { value: "alnum", label: "A-z 0-9" },
                  { value: "lower", label: "a-z 0-9" },
                  { value: "hex", label: "Hex" },
                  { value: "digits", label: "Digits" },
                  { value: "base58", label: "Base58" },
                  { value: "custom", label: "Custom" },
                ]}
              />
              {randOpts.alphabet === "custom" && (
                <Input
                  aria-label="Custom characters"
                  value={randOpts.custom}
                  onChange={(e) => setRandOpts({ ...randOpts, custom: e.target.value })}
                  placeholder="Characters to use"
                  className="font-mono"
                />
              )}
            </div>
          </>
        )}

        {mode === "secret" && (
          <>
            <Field label="Key size">
              <SegmentedControl
                label="Key size"
                value={String(secretBytes)}
                onChange={(v) => setSecretBytes(Number(v))}
                options={[16, 24, 32, 48, 64].map((n) => ({ value: String(n), label: `${8 * n}-bit` }))}
              />
            </Field>
            <p className="text-sm text-secondary">
              Use for HMAC/JWT secrets, session keys and API tokens. 256-bit (32 bytes) is the usual choice.
            </p>
          </>
        )}

        <Field label="How many">
          {(id) => <NumberInput id={id} value={count} min={1} max={50} onChange={setCount} className="w-24" />}
        </Field>
      </section>

      {encodings && (
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="label">Same key, other encodings</h2>
          {encodings.map(([lbl, val]) => (
            <div key={lbl} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-xs font-bold uppercase">{lbl}</span>
              <code className="min-w-0 flex-1 font-mono text-[13px] break-all">{val}</code>
              <CopyButton iconOnly size="xs" text={val} label={`Copy ${lbl}`} />
            </div>
          ))}
        </section>
      )}

      {more.length > 0 && (
        <section className="card p-5">
          <div className="mb-2 flex items-center">
            <h2 className="label">More</h2>
            <span className="ml-auto">
              <CopyButton size="xs" text={results.join("\n")} label="Copy all" />
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {more.map((item, idx) => (
              <li key={idx} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 font-mono text-[14px] break-all">{item}</code>
                <CopyButton iconOnly size="xs" text={item} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-secondary">Generated on this device with the Web Crypto CSPRNG. Nothing is stored or transmitted.</p>
    </ToolPage>
  );
}
