"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { IconButton } from "@/components/tool/kit/buttons";
import { ResultCard, ResultGrid } from "@/components/tool/kit/calc";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";

function prettifyExp(n: number): string {
  const [base, exp] = n.toString().split("e");
  const baseNum = Number.parseFloat(base);
  const prettyBase = baseNum % 1 === 0 ? baseNum.toLocaleString() : baseNum.toFixed(2);
  return exp ? `${prettyBase}e${exp}` : prettyBase;
}

function formatCrackDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return "Longer than the age of the universe";
  if (seconds <= 0.001) return "Instantly";
  if (seconds <= 1) return "Less than a second";

  const units = [
    { unit: "millennium", plural: "millennia", sec: 31536000000, fmt: prettifyExp },
    { unit: "century", plural: "centuries", sec: 3153600000 },
    { unit: "decade", plural: "decades", sec: 315360000 },
    { unit: "year", plural: "years", sec: 31536000 },
    { unit: "month", plural: "months", sec: 2592000 },
    { unit: "week", plural: "weeks", sec: 604800 },
    { unit: "day", plural: "days", sec: 86400 },
    { unit: "hour", plural: "hours", sec: 3600 },
    { unit: "minute", plural: "minutes", sec: 60 },
    { unit: "second", plural: "seconds", sec: 1 },
  ];

  const parts: string[] = [];
  let rem = seconds;
  for (const u of units) {
    const qty = Math.floor(rem / u.sec);
    rem %= u.sec;
    if (qty > 0) {
      const text = u.fmt ? u.fmt(qty) : String(qty);
      parts.push(`${text} ${qty > 1 ? u.plural : u.unit}`);
      if (parts.length === 2) break;
    }
  }
  return parts.join(", ") || "Less than a second";
}

const RATES = [
  { label: "1 billion guesses/sec (Fast GPU / MD5)", value: "1000000000" },
  { label: "100 billion guesses/sec (GPU cluster)", value: "100000000000" },
  { label: "10,000 guesses/sec (bcrypt / Argon2)", value: "10000" },
  { label: "100 guesses/sec (Rate-limited online)", value: "100" },
];

export default function PasswordStrengthAnalyzerTool() {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [rate, setRate] = useState("1000000000");

  const stats = useMemo(() => {
    const hasLower = /[a-z]/.test(password);
    const hasUpper = /[A-Z]/.test(password);
    const hasDigits = /\d/.test(password);
    const hasSpecial = /[^a-zA-Z0-9]/.test(password);
    const hasUnicode = /[^\x00-\x7f]/.test(password);

    let charset = 0;
    if (hasLower) charset += 26;
    if (hasUpper) charset += 26;
    if (hasDigits) charset += 10;
    if (hasSpecial) charset += 32;
    if (hasUnicode) charset += 64;

    const entropy = password.length === 0 || charset === 0 ? 0 : Math.log2(charset) * password.length;
    const guessesPerSec = Number(rate) || 1e9;
    const secondsToCrack = password.length === 0 ? 0 : 2 ** entropy / guessesPerSec;
    const score = Math.min(100, Math.round((entropy / 128) * 100));
    const level =
      score < 25 ? "Very weak" : score < 50 ? "Weak" : score < 70 ? "Fair" : score < 90 ? "Strong" : "Very strong";

    return {
      length: password.length,
      charset,
      entropy,
      secondsToCrack,
      crackDuration: formatCrackDuration(secondsToCrack),
      score,
      level,
      classes: [
        ["Lowercase (a–z)", hasLower],
        ["Uppercase (A–Z)", hasUpper],
        ["Digits (0–9)", hasDigits],
        ["Symbols (!@#$…)", hasSpecial],
      ] as const,
    };
  }, [password, rate]);

  useToolStatus(
    password
      ? `${stats.level} · ${stats.entropy.toFixed(1)} bits of entropy · score ${stats.score}/100`
      : "Type a password to analyze its strength",
  );

  const filledBars = password ? Math.max(1, Math.ceil((stats.score / 100) * 5)) : 0;

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
          <Field label="Password to analyze">
            {(id) => (
              <div className="flex items-center gap-2">
                <Input
                  id={id}
                  type={show ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter a password…"
                  autoComplete="off"
                  className="font-mono"
                />
                <IconButton
                  icon={show ? EyeOff : Eye}
                  label={show ? "Hide password" : "Show password"}
                  variant="secondary"
                  onClick={() => setShow((s) => !s)}
                />
              </div>
            )}
          </Field>

          <Field label="Attacker guess rate">
            {(id) => (
              <Select id={id} value={rate} onChange={(e) => setRate(e.target.value)}>
                {RATES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex h-3 gap-1.5" aria-hidden>
            {[1, 2, 3, 4, 5].map((bar) => (
              <div
                key={bar}
                className={cn(
                  "flex-1 rounded-xs border border-border transition-colors",
                  bar <= filledBars
                    ? stats.score < 35
                      ? "bg-[#FF6B5E]"
                      : stats.score < 65
                        ? "bg-[#FFD84D]"
                        : "bg-[#B8F34A]"
                    : "bg-field",
                )}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stats.classes.map(([label, active]) => (
              <Badge key={label} tone={active ? "success" : "default"}>
                {active ? "✓ " : ""}
                {label}
              </Badge>
            ))}
          </div>
        </div>
      </section>

      <ResultCard
        primary
        label="Estimated brute-force crack time"
        value={password ? stats.crackDuration : "—"}
        sub={password ? `Rating: ${stats.level} (${stats.score} / 100)` : "Enter a password to calculate"}
      />

      <ResultGrid>
        <ResultCard label="Password length" value={`${stats.length} characters`} />
        <ResultCard label="Entropy" value={`${stats.entropy.toFixed(2)} bits`} />
        <ResultCard label="Character pool size" value={stats.charset} />
        <ResultCard label="Score" value={`${stats.score} / 100`} />
      </ResultGrid>

      <p className="text-xs text-secondary">
        Computed on-device using character pool entropy. Does not account for dictionary words, leaked password lists, or predictable patterns.
      </p>
    </ToolPage>
  );
}
