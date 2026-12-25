"use client";

import { Fragment, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

const TRACKING_PATTERNS = [
  /^utm_/i,
  /^mtm_/i,
  /^pk_/i,
  /^hsa_/i,
  /^vero_/i,
  /^oly_/i,
  /^ref_?src$/i,
  /^_hs(enc|mi)$/i,
  /^(fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|igsh|mc_cid|mc_eid|mkt_tok|_ga|_gl|s_cid|ncid|cmpid|spm|scid|si|feature|wickedid|rb_clickid|epik|srsltid)$/i,
];

const isTracking = (key: string) => TRACKING_PATTERNS.some((re) => re.test(key));
const DEFAULT_PORTS: Record<string, string> = { "http:": "80", "https:": "443", "ftp:": "21", "ws:": "80", "wss:": "443" };

type ParsedUrl = {
  href: string;
  protocol: string;
  username: string;
  password: string;
  host: string;
  hostname: string;
  port: string;
  defaultPort: boolean;
  pathname: string;
  segments: string[];
  search: string;
  params: { key: string; value: string; tracking: boolean }[];
  hash: string;
  origin: string;
};

function parseUrl(input: string): ParsedUrl {
  const trimmed = input.trim();
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  return {
    href: url.href,
    protocol: url.protocol,
    username: decodeURIComponent(url.username),
    password: url.password ? "••••" : "",
    host: url.host,
    hostname: url.hostname,
    port: url.port || DEFAULT_PORTS[url.protocol] || "",
    defaultPort: !url.port,
    pathname: url.pathname,
    segments: url.pathname
      .split("/")
      .filter(Boolean)
      .map((segment) => {
        try {
          return decodeURIComponent(segment);
        } catch {
          return segment;
        }
      }),
    search: url.search,
    params: [...url.searchParams].map(([key, value]) => ({ key, value, tracking: isTracking(key) })),
    hash: url.hash,
    origin: url.origin,
  };
}

function cleanUrl(input: string, opts: { removeAllParams?: boolean; removeHash?: boolean; extra?: string[] } = {}) {
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  const removed: string[] = [];
  for (const key of [...new Set([...url.searchParams.keys()])]) {
    if (opts.removeAllParams || isTracking(key) || opts.extra?.includes(key)) {
      removed.push(key);
      url.searchParams.delete(key);
    }
  }
  if (opts.removeHash && url.hash) {
    removed.push("#" + url.hash.slice(1));
    url.hash = "";
  }
  return { url: url.href.replace(/\?$/, ""), removed };
}

function buildQuery(params: { key: string; value: string }[], plusSpaces = false): string {
  const query = params
    .filter((p) => p.key)
    .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
    .join("&");
  return plusSpaces ? query.replace(/%20/g, "+") : query;
}

function buildUtm(fields: { url: string; source: string; medium: string; campaign: string; term: string; content: string; id: string }): string {
  const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(fields.url.trim()) ? fields.url.trim() : `https://${fields.url.trim()}`);
  const set = (key: string, value: string) => (value.trim() ? url.searchParams.set(key, value.trim()) : url.searchParams.delete(key));
  set("utm_source", fields.source);
  set("utm_medium", fields.medium);
  set("utm_campaign", fields.campaign);
  set("utm_term", fields.term);
  set("utm_content", fields.content);
  set("utm_id", fields.id);
  return url.href;
}

function Part({ k, v, mono = true, tone }: { k: string; v: string; mono?: boolean; tone?: "warn" }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)_auto] items-center gap-3 border-b border-border py-2 last:border-0">
      <span className="label">{k}</span>
      <span className={cn("break-all", mono && "font-mono text-[13px]", tone === "warn" && "font-bold text-danger")}>{v || <span className="text-secondary">-</span>}</span>
      {v ? <CopyButton iconOnly size="xs" text={v} /> : <span />}
    </div>
  );
}

function ParseClean({ clean }: { clean: boolean }) {
  const [input, setInput] = useState("https://shop.example.com:8443/products/summer%20hat?id=72&color=red&utm_source=newsletter&utm_campaign=spring&fbclid=IwAR0x#reviews");
  const [removeAll, setRemoveAll] = useState(false);
  const [removeHash, setRemoveHash] = useState(false);
  useTextHandoff((text) => setInput(text));

  const result = useMemo(() => {
    try {
      return { parsed: parseUrl(input), cleaned: cleanUrl(input, { removeAllParams: removeAll, removeHash }), error: null };
    } catch {
      return { parsed: null, cleaned: null, error: "This doesn't look like a valid URL." };
    }
  }, [input, removeAll, removeHash]);

  const trackingCount = result.parsed?.params.filter((p) => p.tracking).length ?? 0;
  useToolStatus(result.error ? { text: result.error, tone: "error" } : `${result.parsed?.params.length ?? 0} parameters · ${trackingCount} tracking`);

  return (
    <ToolPage wide>
      <section className="card p-4">
        <Field label="URL">{(id) => <Textarea id={id} rows={2} mono value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} />}</Field>
      </section>
      {result.parsed && result.cleaned && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className={cn("card flex flex-col gap-3 p-4", clean && "lg:order-2")}>
            <h2 className="label">Clean link</h2>
            <p className="rounded-md border border-border bg-muted/40 p-3 font-mono text-[13px] break-all">{result.cleaned.url}</p>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton text={result.cleaned.url} label="Copy clean link" />
              <Checkbox label="Remove all parameters" checked={removeAll} onChange={setRemoveAll} />
              <Checkbox label="Remove #fragment" checked={removeHash} onChange={setRemoveHash} />
            </div>
            <p className="text-sm">
              {result.cleaned.removed.length ? (
                <Fragment>
                  {"Removed: "}
                  <b className="font-mono">{result.cleaned.removed.join(", ")}</b>
                </Fragment>
              ) : (
                "Nothing to remove: this link has no tracking parameters."
              )}
            </p>
          </section>
          <section className="card p-4">
            <h2 className="label mb-1">Parts</h2>
            <Part k="Protocol" v={result.parsed.protocol} />
            <Part k="Host" v={result.parsed.hostname} />
            <Part k="Port" v={`${result.parsed.port}${result.parsed.defaultPort && result.parsed.port ? " (default)" : ""}`} />
            <Part k="Path" v={result.parsed.pathname} />
            {result.parsed.segments.length > 1 && <Part k="Segments" v={result.parsed.segments.join("  /  ")} />}
            <Part k="Query" v={result.parsed.search} />
            <Part k="Fragment" v={result.parsed.hash} />
            <Part k="Origin" v={result.parsed.origin} />
            {result.parsed.username && <Part k="User" v={result.parsed.username} tone="warn" />}
          </section>
          {result.parsed.params.length > 0 && (
            <section className="card p-4 lg:col-span-2">
              <h2 className="label mb-1">Query parameters</h2>
              {result.parsed.params.map((param, index) => (
                <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-center gap-3 border-b border-border py-1.5 last:border-0" key={index}>
                  <span className="font-mono text-[13px] font-semibold break-all">
                    {param.key}{" "}
                    {param.tracking && <span className="ml-1 rounded-sm border border-destructive/40 bg-danger-muted px-1 text-[10px] font-medium text-destructive uppercase">tracking</span>}
                  </span>
                  <span className="font-mono text-[13px] break-all">{param.value}</span>
                  <CopyButton iconOnly size="xs" text={param.value} />
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </ToolPage>
  );
}

function QueryBuilder() {
  const [base, setBase] = useState("https://example.com/search");
  const [params, setParams] = useState([
    { key: "q", value: "local first tools" },
    { key: "page", value: "2" },
  ]);
  const [plusSpaces, setPlusSpaces] = useState(false);
  const query = buildQuery(params, plusSpaces);
  const result = base ? `${base.replace(/\?.*$/, "")}${query ? `?${query}` : ""}` : query;
  useToolStatus(`${params.filter((p) => p.key).length} parameters`);

  return (
    <ToolPage wide>
      <section className="card flex flex-col gap-3 p-4">
        <Field label="Base URL (optional)">{(id) => <Input id={id} value={base} onChange={(e) => setBase(e.target.value)} className="font-mono" />}</Field>
        {params.map((param, index) => (
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2" key={index}>
            <Input
              aria-label={`Key ${index + 1}`}
              placeholder="key"
              value={param.key}
              onChange={(e) => setParams(params.map((p, i) => (i === index ? { ...p, key: e.target.value } : p)))}
              className="font-mono"
            />
            <Input
              aria-label={`Value ${index + 1}`}
              placeholder="value"
              value={param.value}
              onChange={(e) => setParams(params.map((p, i) => (i === index ? { ...p, value: e.target.value } : p)))}
              className="font-mono"
            />
            <IconButton icon={Trash2} label={`Remove parameter ${index + 1}`} onClick={() => setParams(params.filter((_, i) => i !== index))} />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={Plus} onClick={() => setParams([...params, { key: "", value: "" }])}>
            Add parameter
          </Button>
          <Checkbox label="Encode spaces as +" checked={plusSpaces} onChange={setPlusSpaces} />
        </div>
      </section>
      <section className="card card-accent flex flex-col gap-2 p-4">
        <span className="label">Result</span>
        <p className="font-mono text-[14px] font-bold break-all">{result}</p>
        <CopyButton text={result} />
      </section>
    </ToolPage>
  );
}

function UtmBuilder() {
  const [fields, setFields] = useState({ url: "https://example.com/pricing", source: "newsletter", medium: "email", campaign: "spring-launch", term: "", content: "", id: "" });
  const result = useMemo(() => {
    try {
      return { url: buildUtm(fields), error: null };
    } catch {
      return { url: "", error: "Enter a valid website URL." };
    }
  }, [fields]);
  useToolStatus(result.error ? { text: result.error, tone: "error" } : "UTM link ready");

  const field = (key: keyof typeof fields, label: string, hint?: string) => (
    <Field label={label} hint={hint}>
      {(id) => <Input id={id} value={fields[key]} onChange={(e) => setFields({ ...fields, [key]: e.target.value })} />}
    </Field>
  );

  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-2">
        <div className="md:col-span-2">{field("url", "Website URL")}</div>
        {field("source", "Source *", "Where traffic comes from: google, newsletter, linkedin")}
        {field("medium", "Medium *", "Marketing medium: cpc, email, social, banner")}
        {field("campaign", "Campaign *", "Campaign name: spring_sale, launch")}
        {field("id", "Campaign ID")}
        {field("term", "Term", "Paid search keywords")}
        {field("content", "Content", "Differentiates ads or links (A/B)")}
      </section>
      {result.url && (
        <section className="card card-accent flex flex-col gap-2 p-4">
          <span className="label">Tracked link</span>
          <p className="font-mono text-[14px] font-bold break-all">{result.url}</p>
          <CopyButton text={result.url} />
        </section>
      )}
    </ToolPage>
  );
}

export default function UrlTools({ preset }: { preset?: ToolPreset }) {
  const mode = presetString(preset, "mode", ["parse", "clean", "query", "utm"] as const) ?? "parse";
  if (mode === "query") return <QueryBuilder />;
  if (mode === "utm") return <UtmBuilder />;
  return <ParseClean clean={mode === "clean"} />;
}
