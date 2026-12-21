"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { parseUserAgent } from "@/lib/dev/ua";

interface NavWithUAData {
  userAgentData?: {
    getHighEntropyValues: (hints: string[]) => Promise<{
      platform?: string;
      platformVersion?: string;
      architecture?: string;
      model?: string;
      fullVersionList?: Array<{ brand: string; version: string }>;
    }>;
  };
}

export default function UserAgentTool({ initial }: { initial?: { files?: File[]; text?: string } }) {
  const [ua, setUa] = useState("");
  const [hints, setHints] = useState<Record<string, string> | null>(null);

  useEffect(() => {
    setUa((prev) => prev || navigator.userAgent);
  }, []);

  useTextHandoff(initial, (text) => setUa(text.trim()));

  useEffect(() => {
    const uad = (navigator as unknown as NavWithUAData).userAgentData;
    uad
      ?.getHighEntropyValues(["platform", "platformVersion", "architecture", "model", "fullVersionList"])
      .then((res) =>
        setHints({
          Platform: String(res.platform ?? ""),
          "Platform version": String(res.platformVersion ?? ""),
          Architecture: String(res.architecture ?? ""),
          Model: String(res.model || "-"),
          Brands: Array.isArray(res.fullVersionList)
            ? res.fullVersionList
                .filter((item) => !/Not.?A.?Brand/i.test(item.brand))
                .map((item) => `${item.brand} ${item.version}`)
                .join(", ")
            : "",
        }),
      )
      .catch(() => {});
  }, []);

  const parsed = useMemo(() => parseUserAgent(ua), [ua]);
  useToolStatus(`${parsed.browser.name} on ${parsed.os.name}`);

  const summary: Array<[string, string]> = [
    ["Browser", `${parsed.browser.name} ${parsed.browser.version}`],
    ["Engine", `${parsed.engine.name} ${parsed.engine.version}`],
    ["Operating system", `${parsed.os.name} ${parsed.os.version}`],
    ["Device type", parsed.device],
  ];

  return (
    <ToolPage>
      <section className="card flex flex-col gap-2 p-4">
        <label htmlFor="ua" className="label">
          User-Agent string
        </label>
        <Textarea id="ua" value={ua} onChange={(e) => setUa(e.target.value)} rows={3} mono />
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setUa(navigator.userAgent)}>
          Use this browser’s User-Agent
        </Button>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {summary.map(([label, val]) => (
          <div key={label} className="card p-4">
            <span className="label">{label}</span>
            <p className="mt-1 text-[20px] font-bold">{val.trim() || "Unknown"}</p>
          </div>
        ))}
      </div>
      {parsed.bot && (
        <p className="card card-accent p-3 text-sm font-semibold">This looks like a bot or crawler.</p>
      )}
      {hints && typeof navigator !== "undefined" && ua === navigator.userAgent && (
        <section className="card p-4">
          <h2 className="label mb-2">Client hints from this browser</h2>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            {Object.entries(hints).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-secondary">{k}</dt>
                <dd className="font-mono">{v || "-"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <p className="text-xs text-secondary">
        User-Agent strings are easy to fake and often frozen by browsers, so treat results as hints.
      </p>
    </ToolPage>
  );
}
