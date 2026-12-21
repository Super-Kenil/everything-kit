"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { entropyToMnemonic, mnemonicToEntropy, mnemonicToSeedWebcrypto, validateMnemonic } from "@scure/bip39";
import { wordlist as english } from "@scure/bip39/wordlists/english.js";
import { wordlist as simplifiedChinese } from "@scure/bip39/wordlists/simplified-chinese.js";
import { wordlist as traditionalChinese } from "@scure/bip39/wordlists/traditional-chinese.js";
import { wordlist as czech } from "@scure/bip39/wordlists/czech.js";
import { wordlist as french } from "@scure/bip39/wordlists/french.js";
import { wordlist as italian } from "@scure/bip39/wordlists/italian.js";
import { wordlist as japanese } from "@scure/bip39/wordlists/japanese.js";
import { wordlist as korean } from "@scure/bip39/wordlists/korean.js";
import { wordlist as portuguese } from "@scure/bip39/wordlists/portuguese.js";
import { wordlist as spanish } from "@scure/bip39/wordlists/spanish.js";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { toHex } from "@/lib/utilities/generators";

const WORDLISTS = {
  English: english,
  "Chinese (Simplified)": simplifiedChinese,
  "Chinese (Traditional)": traditionalChinese,
  Czech: czech,
  French: french,
  Italian: italian,
  Japanese: japanese,
  Korean: korean,
  Portuguese: portuguese,
  Spanish: spanish,
} as const;

type Language = keyof typeof WORDLISTS;

const STRENGTH_OPTIONS = [
  { value: "128", label: "12 words (128-bit)" },
  { value: "160", label: "15 words (160-bit)" },
  { value: "192", label: "18 words (192-bit)" },
  { value: "224", label: "21 words (224-bit)" },
  { value: "256", label: "24 words (256-bit)" },
] as const;

function parseHexBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().replace(/^0x/i, "");
  if (!/^[0-9a-f]+$/i.test(clean) || clean.length % 2 !== 0) return null;
  if (![32, 40, 48, 56, 64].includes(clean.length)) return null;
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

export default function Bip39GeneratorTool() {
  const [language, setLanguage] = useState<Language>("English");
  const [strength, setStrength] = useState("128");
  const [entropyHex, setEntropyHex] = useState(() => toHex(crypto.getRandomValues(new Uint8Array(16))));
  const [mnemonic, setMnemonic] = useState(() => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return entropyToMnemonic(bytes, english);
  });
  const [passphrase, setPassphrase] = useState("");
  const [seedHex, setSeedHex] = useState("");

  const [entropyError, setEntropyError] = useState<string | null>(null);
  const [mnemonicError, setMnemonicError] = useState<string | null>(null);

  const regenerate = useCallback(
    (bits = Number(strength), lang = language) => {
      const bytes = crypto.getRandomValues(new Uint8Array(bits / 8));
      const hex = toHex(bytes);
      setEntropyHex(hex);
      setMnemonic(entropyToMnemonic(bytes, WORDLISTS[lang]));
      setEntropyError(null);
      setMnemonicError(null);
    },
    [strength, language],
  );

  // Sync mnemonic when initial hex is set on mount
  useEffect(() => {
    const bytes = parseHexBytes(entropyHex);
    if (bytes) {
      setMnemonic(entropyToMnemonic(bytes, WORDLISTS[language]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEntropyChange = (val: string) => {
    setEntropyHex(val);
    const bytes = parseHexBytes(val);
    if (!bytes) {
      setEntropyError("Entropy must be 32, 40, 48, 56 or 64 hex characters (128–256 bits).");
      return;
    }
    setEntropyError(null);
    setMnemonicError(null);
    setMnemonic(entropyToMnemonic(bytes, WORDLISTS[language]));
  };

  const handleMnemonicChange = (val: string) => {
    setMnemonic(val);
    const normalized = val.trim().replace(/\s+/g, " ");
    if (!normalized) {
      setMnemonicError("Enter a BIP39 mnemonic phrase.");
      return;
    }
    try {
      const bytes = mnemonicToEntropy(normalized, WORDLISTS[language]);
      setEntropyHex(toHex(bytes));
      setMnemonicError(null);
      setEntropyError(null);
    } catch {
      setMnemonicError(`Invalid ${language} BIP39 mnemonic or checksum.`);
    }
  };

  const handleLanguageChange = (nextLang: Language) => {
    setLanguage(nextLang);
    const bytes = parseHexBytes(entropyHex);
    if (bytes) {
      setMnemonic(entropyToMnemonic(bytes, WORDLISTS[nextLang]));
      setMnemonicError(null);
    }
  };

  const isValidMnemonic = !mnemonicError && validateMnemonic(mnemonic.trim().replace(/\s+/g, " "), WORDLISTS[language]);

  useEffect(() => {
    let active = true;
    const normalized = mnemonic.trim().replace(/\s+/g, " ");
    if (!validateMnemonic(normalized, WORDLISTS[language])) {
      setSeedHex("");
      return;
    }
    mnemonicToSeedWebcrypto(normalized, passphrase)
      .then((seed) => {
        if (active) setSeedHex(toHex(seed));
      })
      .catch(() => {
        if (active) setSeedHex("");
      });
    return () => {
      active = false;
    };
  }, [mnemonic, passphrase, language]);

  useToolStatus(
    entropyError || mnemonicError
      ? { text: entropyError ?? mnemonicError ?? "Invalid input", tone: "error" }
      : `Valid ${mnemonic.trim().split(/\s+/).length}-word ${language} BIP39 mnemonic`,
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Wordlist language" className="min-w-[200px] flex-1">
            {(id) => (
              <Select
                id={id}
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value as Language)}
              >
                {(Object.keys(WORDLISTS) as Language[]).map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </Select>
            )}
          </Field>

          <Field label="Strength">
            <SegmentedControl
              label="Mnemonic length"
              value={strength}
              onChange={(v) => {
                setStrength(v);
                regenerate(Number(v), language);
              }}
              className="flex-wrap"
              options={STRENGTH_OPTIONS.map((o) => ({ value: o.value, label: o.label.split(" ")[0] + " words" }))}
            />
          </Field>

          <Button variant="primary" icon={RefreshCw} onClick={() => regenerate()}>
            Generate new
          </Button>
        </div>

        <Field label="Entropy (hex)" hint={entropyError ?? "32–64 hex characters (128–256 bits)"}>
          {(id) => (
            <div className="flex items-center gap-2">
              <Input
                id={id}
                value={entropyHex}
                onChange={(e) => handleEntropyChange(e.target.value)}
                aria-invalid={!!entropyError}
                className="font-mono"
              />
              <CopyButton text={entropyHex} label="Copy" />
            </div>
          )}
        </Field>

        <Field
          label="Passphrase (mnemonic words)"
          hint={mnemonicError ?? undefined}
        >
          {(id) => (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Badge tone={isValidMnemonic ? "success" : "danger"}>
                  {isValidMnemonic ? "Valid checksum" : "Invalid mnemonic"}
                </Badge>
                <CopyButton text={mnemonic} label="Copy mnemonic" />
              </div>
              <Textarea
                id={id}
                rows={3}
                value={mnemonic}
                onChange={(e) => handleMnemonicChange(e.target.value)}
                aria-invalid={!!mnemonicError}
                mono
              />
            </div>
          )}
        </Field>
      </section>

      <section className="card flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">BIP39 Seed (PBKDF2-HMAC-SHA512)</h2>
          <CopyButton text={seedHex} label="Copy seed" disabled={!seedHex} />
        </div>
        <Field label="Optional BIP39 passphrase">
          {(id) => (
            <Input
              id={id}
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Optional passphrase (blank for standard derivation)…"
            />
          )}
        </Field>
        <div className="rounded-md border border-border bg-field px-3 py-2.5">
          <code className="block font-mono text-xs break-all">
            {seedHex || "Enter a valid mnemonic to derive the 512-bit BIP39 seed."}
          </code>
        </div>
      </section>
    </ToolPage>
  );
}
