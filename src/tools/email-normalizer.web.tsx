"use client";

import { useMemo, useState } from "react";
import { normalizeEmail } from "email-normalizer";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { TransformLayout } from "@/components/tool/kit/transform";

const SAMPLE_EMAILS = `John.Doe+newsletter@gmail.com
JANE.SMITH+work@googlemail.com
alex.user+tag@outlook.com
bob.smith+alias@live.com`;

export default function EmailNormalizerTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [input, setInput] = useState(SAMPLE_EMAILS);

  useTextHandoff(initial, setInput);

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", validCount: 0, invalidCount: 0 };
    let validCount = 0;
    let invalidCount = 0;
    const out = input
      .split(/\r?\n/)
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return "";
        try {
          const normalized = normalizeEmail({ email: trimmed });
          validCount++;
          return normalized;
        } catch {
          invalidCount++;
          return `Invalid email: ${trimmed}`;
        }
      })
      .join("\n");
    return { out, validCount, invalidCount };
  }, [input]);

  useToolStatus(
    result.invalidCount > 0
      ? { text: `${result.validCount} normalized · ${result.invalidCount} invalid`, tone: "error" }
      : `${result.validCount} email${result.validCount === 1 ? "" : "s"} normalized · on-device`,
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="Raw emails (one per line)"
      outputLabel="Normalized emails"
      outputMeta={
        result.invalidCount > 0 ? (
          <span className="text-danger">{result.invalidCount} invalid</span>
        ) : (
          <span>{result.validCount} normalized</span>
        )
      }
      downloadName="normalized-emails.txt"
      below={
        <p className="text-xs text-secondary">
          Normalizes casing, strips Gmail/Googlemail dots and +aliases (renaming googlemail.com to gmail.com), and strips +aliases on Hotmail/Outlook/Live.
        </p>
      }
    />
  );
}
