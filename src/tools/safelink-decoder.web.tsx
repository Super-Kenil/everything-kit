"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { KeyValue } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";

const SAMPLE_SAFELINK =
  "https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fdocs%3Fpage%3D1&data=05%7C01%7Cuser%40example.com%7Cabc123&sdata=XYZ%3D&reserved=0";

export default function SafelinkDecoderTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [input, setInput] = useState(SAMPLE_SAFELINK);

  useTextHandoff(initial, setInput);

  const parsed = useMemo(() => {
    const raw = input.trim();
    if (!raw) return { url: "", error: null as string | null, host: "", data: "", reserved: "" };
    try {
      const u = new URL(raw);
      if (!/\.safelinks\.protection\.outlook\.com$/i.test(u.hostname)) {
        return {
          url: "",
          error: "Expected an Outlook SafeLinks URL (*.safelinks.protection.outlook.com).",
          host: u.hostname,
          data: "",
          reserved: "",
        };
      }
      const target = u.searchParams.get("url");
      if (!target) {
        return {
          url: "",
          error: "Missing “url” query parameter in SafeLinks link.",
          host: u.hostname,
          data: u.searchParams.get("data") ?? "",
          reserved: u.searchParams.get("reserved") ?? "",
        };
      }
      return {
        url: target,
        error: null,
        host: u.hostname,
        data: u.searchParams.get("data") ?? "",
        reserved: u.searchParams.get("reserved") ?? "",
      };
    } catch {
      return { url: "", error: "Invalid URL format.", host: "", data: "", reserved: "" };
    }
  }, [input]);

  useToolStatus(
    parsed.error
      ? { text: parsed.error, tone: "error" }
      : parsed.url
        ? "Decoded destination URL · on-device"
        : "Paste an Outlook SafeLinks URL",
  );

  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <Field label="Outlook SafeLinks URL">
          {(id) => (
            <Textarea
              id={id}
              rows={3}
              mono
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="https://...safelinks.protection.outlook.com/?url=..."
            />
          )}
        </Field>
      </section>

      <section className="card flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="label">Decoded destination URL</h2>
          <CopyButton text={parsed.url} label="Copy URL" disabled={!parsed.url} />
        </div>

        {parsed.error ? (
          <p className="text-sm font-semibold text-danger">{parsed.error}</p>
        ) : (
          <>
            <div className="rounded-md border border-border bg-field p-3 font-mono text-sm font-semibold break-all">
              {parsed.url || <span className="text-muted">Decoded URL will appear here.</span>}
            </div>
            {parsed.url && (
              <dl>
                <KeyValue k="SafeLinks host" v={parsed.host} mono />
                {parsed.data && <KeyValue k="Metadata (data)" v={parsed.data} mono />}
                {parsed.reserved && <KeyValue k="Reserved" v={parsed.reserved} mono />}
              </dl>
            )}
          </>
        )}
      </section>
    </ToolPage>
  );
}
