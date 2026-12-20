import { useEffect, useMemo, useState } from "react";
import { entropyToMnemonic, mnemonicToEntropy, mnemonicToSeedSync, validateMnemonic } from "@scure/bip39";
import { wordlist as englishWordlist } from "@scure/bip39/wordlists/english.js";
import bcrypt from "bcryptjs";
import { normalizeEmail } from "email-normalizer";
import forge from "node-forge";
import { One } from "one";
import * as UI from "one/ui";
import { CODECS, CODEC_PRESET_MAP, decodeCodec, encodeCodec, inspectUnicodeChars, type CodecId } from "@/lib/dev/codecs";
import { convertDockerRunToCompose } from "@/lib/dev/docker-compose";
import { HTTP_STATUS, MIME_TYPES } from "@/lib/dev/http-ref";
import { buildQuery, buildUtm, cleanUrl, generateCode, parseCurl, parseHttpUrl, type CodeTarget } from "@/lib/dev/http-url";
import { REGEX_CHEATSHEET, REGEX_FLAGS, runRegex } from "@/lib/dev/regex";
import { parseUserAgent } from "@/lib/dev/ua";
import { htmlDecode, htmlEncode, urlDecode, urlEncode } from "@/lib/dev/url-encode";
import { base64ToBytes, bytesToBase64 } from "@/lib/utilities/base64";
import {
  crackTime,
  entropyBits,
  generatePassphrase,
  generatePassword,
  poolSize,
  RANDOM_ALPHABETS,
  randomBytes,
  randomString,
  strengthLabel,
  toBase64,
  toHex,
} from "@/lib/utilities/generators";
import { base32Decode } from "@/lib/utilities/totp";
import {
  ActionButton,
  CopyShareBar,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  SwitchRow,
  ToolCard,
  uiPalette,
  uiStyles,
} from "../MobileToolParts";

function EncodingUrlEmailMobile({ slug }: { slug: string }) {
  const codecPreset = CODEC_PRESET_MAP[slug];
  const [codec, setCodec] = useState<CodecId>(codecPreset?.codec ?? (slug === "html-decode" || slug === "html-entities" ? "html" : slug === "url-encoder" || slug === "url-decoder" ? "url" : "base64"));
  const [dir, setDir] = useState<"encode" | "decode">(codecPreset?.direction ?? (slug === "url-decoder" || slug === "html-decode" ? "decode" : "encode"));
  const [input, setInput] = useState(
    slug === "email-normalizer"
      ? "John.Doe+news@gmail.com\nJane_Smith+work@outlook.com"
      : slug === "safelink-decoder"
        ? "https://nam12.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.org%2Fdocs%3Futm_source%3Dmail"
        : slug === "url-cleaner" || slug === "utm-cleaner" || slug === "url-parser" || slug === "utm-builder" || slug === "query-string-builder" || slug === "query-string-parser"
          ? "https://example.org/products?id=42&utm_source=newsletter&fbclid=12345"
          : "Hello Everything Kit!",
  );
  const [utmSource, setUtmSource] = useState("newsletter");
  const [utmMedium, setUtmMedium] = useState("email");
  const [utmCampaign, setUtmCampaign] = useState("launch");

  if (slug === "email-normalizer") {
    const out = input
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        try {
          return `${line} → ${normalizeEmail({ email: line })}`;
        } catch {
          return `${line} → (invalid)`;
        }
      })
      .join("\n");
    return (
      <ToolCard title="Email Normalizer">
        <UI.TextArea value={input} onValueChange={setInput} rows={5} style={uiStyles.textArea} />
        <ResultBox label="Normalized addresses" value={out} mono />
      </ToolCard>
    );
  }

  if (slug === "safelink-decoder") {
    const decoded = useMemo(() => {
      try {
        const u = new URL(input.trim());
        const target = u.searchParams.get("url") || u.searchParams.get("u") || u.searchParams.get("q");
        return target ? decodeURIComponent(target) : input;
      } catch {
        return "Paste a full SafeLink / redirect URL";
      }
    }, [input]);
    return (
      <ToolCard title="SafeLink & Redirect Decoder">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
        <ResultBox label="Destination URL" value={decoded} mono />
      </ToolCard>
    );
  }

  if (slug === "url-cleaner" || slug === "utm-cleaner" || slug === "url-parser" || slug === "utm-builder" || slug === "query-string-builder" || slug === "query-string-parser") {
    const info = useMemo(() => {
      try {
        if (slug === "utm-builder") return { ok: true as const, out: buildUtm({ url: input, source: utmSource, medium: utmMedium, campaign: utmCampaign, term: "", content: "", id: "" }) };
        if (slug === "url-cleaner" || slug === "utm-cleaner") {
          const res = cleanUrl(input);
          return { ok: true as const, out: res.url, extra: res.removed.length ? `Removed tracking params: ${res.removed.join(", ")}` : "Clean (no tracking params)" };
        }
        const parsed = parseHttpUrl(input);
        const qp = parsed.params.map((p) => `${p.key} = ${p.value}${p.tracking ? " [tracking]" : ""}`).join("\n");
        if (slug === "query-string-builder") return { ok: true as const, out: buildQuery(parsed.params.map((p) => ({ key: p.key, value: p.value }))) };
        return {
          ok: true as const,
          out: `Protocol: ${parsed.protocol}\nHost: ${parsed.host}\nPath: ${parsed.pathname}\nOrigin: ${parsed.origin}\nHash: ${parsed.hash || "(none)"}\n\nQuery params:\n${qp || "(none)"}`,
        };
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "Invalid URL" };
      }
    }, [input, slug, utmSource, utmMedium, utmCampaign]);
    return (
      <ToolCard title="URL Parser, Cleaner & UTM Builder">
        <UI.TextArea value={input} onValueChange={setInput} rows={3} style={uiStyles.textArea} />
        {slug === "utm-builder" && (
          <div style={uiStyles.subCard}>
            <FieldBlock label="utm_source"><UI.Input value={utmSource} onValueChange={setUtmSource} style={uiStyles.input} /></FieldBlock>
            <FieldBlock label="utm_medium"><UI.Input value={utmMedium} onValueChange={setUtmMedium} style={uiStyles.input} /></FieldBlock>
            <FieldBlock label="utm_campaign"><UI.Input value={utmCampaign} onValueChange={setUtmCampaign} style={uiStyles.input} /></FieldBlock>
          </div>
        )}
        {!info.ok ? <ErrorBanner message={info.error} /> : <ResultBox label={"extra" in info && info.extra ? info.extra : "Result"} value={info.out} mono />}
      </ToolCard>
    );
  }

  if (slug === "unicode-inspector") {
    const chars = useMemo(() => inspectUnicodeChars(input), [input]);
    return (
      <ToolCard title="Unicode Character Inspector">
        <UI.Input value={input} onValueChange={setInput} style={uiStyles.input} />
        <ResultBox
          label={`${chars.length} code points`}
          value={chars.map((c) => `${c.char}  ${c.codePoint}  dec=${c.decimal}  UTF8=[${c.utf8Hex}]  ${c.category}`).join("\n")}
          mono
        />
      </ToolCard>
    );
  }

  const outRes = useMemo(() => {
    try {
      if (codec === "url") return { ok: true as const, val: dir === "encode" ? urlEncode(input, "component") : urlDecode(input, true) };
      if (codec === "html") return { ok: true as const, val: dir === "encode" ? htmlEncode(input, { quotes: true, nonAscii: false }) : htmlDecode(input) };
      return { ok: true as const, val: dir === "encode" ? encodeCodec(input, codec) : decodeCodec(input, codec) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Conversion failed" };
    }
  }, [input, codec, dir]);

  return (
    <ToolCard title="Encoding & Text Codec Converter">
      <SegmentedChips options={[{ id: "encode", label: "Encode" }, { id: "decode", label: "Decode" }]} value={dir} onChange={setDir} />
      <SegmentedChips options={CODECS} value={codec} onChange={setCodec} />
      <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
      {outRes.ok ? <ResultBox label={`${codec.toUpperCase()} (${dir})`} value={outRes.val} mono /> : <ErrorBanner message={outRes.error} />}
    </ToolCard>
  );
}

function RegexCronChmodMobile({ slug }: { slug: string }) {
  const [pattern, setPattern] = useState("(?<user>[a-z]+)@(?<domain>[a-z.]+)");
  const [flags, setFlags] = useState("gi");
  const [text, setText] = useState("Contact ada@example.org or alan@everything.dev today.");
  const [repl, setRepl] = useState("[$<user> at $<domain>]");
  const [cron, setCron] = useState("*/15 9-17 * * 1-5");
  const [modeBits, setModeBits] = useState("755");

  if (slug === "chmod-calculator") {
    const oct = modeBits.replace(/[^0-7]/g, "").slice(0, 3).padStart(3, "0");
    const sym = (d: string) => {
      const n = Number(d);
      return `${n & 4 ? "r" : "-"}${n & 2 ? "w" : "-"}${n & 1 ? "x" : "-"}`;
    };
    const rwx = `${sym(oct[0])}${sym(oct[1])}${sym(oct[2])}`;
    return (
      <ToolCard title="Linux chmod Permissions">
        <SegmentedChips options={[{ id: "755", label: "755 (exec)" }, { id: "644", label: "644 (file)" }, { id: "700", label: "700 (private)" }, { id: "600", label: "600 (ssh key)" }, { id: "777", label: "777 (all)" }]} value={oct} onChange={setModeBits} />
        <FieldBlock label="3-digit octal mode">
          <UI.Input value={modeBits} onValueChange={setModeBits} inputMode="numeric" maxLength={4} style={uiStyles.input} />
        </FieldBlock>
        <StatGrid items={[{ label: "Octal", value: oct }, { label: "Symbolic", value: `-${rwx}` }, { label: "Command", value: `chmod ${oct} file` }]} />
      </ToolCard>
    );
  }

  if (slug === "cron-helper") {
    const parts = cron.trim().split(/\s+/);
    const labels = ["Minute (0-59)", "Hour (0-23)", "Day of month (1-31)", "Month (1-12)", "Day of week (0-6)"];
    const valid = parts.length === 5;
    return (
      <ToolCard title="Cron Schedule Helper">
        <SegmentedChips
          options={[
            { id: "* * * * *", label: "Every min" },
            { id: "0 * * * *", label: "Hourly" },
            { id: "0 0 * * *", label: "Midnight" },
            { id: "*/15 9-17 * * 1-5", label: "Work hrs q15m" },
            { id: "0 0 * * 0", label: "Weekly Sun" },
          ]}
          value={cron}
          onChange={setCron}
        />
        <UI.Input value={cron} onValueChange={setCron} style={uiStyles.input} />
        {valid ? (
          <div style={uiStyles.subCard}>
            {labels.map((lbl, idx) => (
              <div key={lbl} style={uiStyles.between}>
                <span style={uiStyles.label}>{lbl}</span>
                <span style={uiStyles.mono}>{parts[idx]}</span>
              </div>
            ))}
          </div>
        ) : (
          <ErrorBanner message="Standard cron needs 5 space-separated fields" />
        )}
      </ToolCard>
    );
  }

  const res = useMemo(() => {
    try {
      if (slug === "regex-escape") return { ok: true as const, kind: "escape" as const, escaped: pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") };
      return { ok: true as const, kind: "run" as const, data: runRegex(pattern, flags, text, { replacement: repl }) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Invalid regex" };
    }
  }, [pattern, flags, text, repl, slug]);

  return (
    <ToolCard title={slug === "regex-escape" ? "Regex Escaper" : "Regex Tester & Extractor"}>
      <FieldBlock label={slug === "regex-escape" ? "Literal text to escape" : "Pattern"}>
        <UI.Input value={pattern} onValueChange={setPattern} style={uiStyles.input} />
      </FieldBlock>
      {slug !== "regex-escape" && (
        <>
          <div style={uiStyles.row}>
            {REGEX_FLAGS.map((f) => {
              const active = flags.includes(f.flag);
              return (
                <ActionButton
                  key={f.flag}
                  label={`/${f.flag} (${f.name})`}
                  primary={active}
                  onPress={() => setFlags((prev) => (active ? prev.replace(f.flag, "") : prev + f.flag))}
                />
              );
            })}
          </div>
          <FieldBlock label="Test text">
            <UI.TextArea value={text} onValueChange={setText} rows={4} style={uiStyles.textArea} />
          </FieldBlock>
          <FieldBlock label="Replacement preview template">
            <UI.Input value={repl} onValueChange={setRepl} style={uiStyles.input} />
          </FieldBlock>
        </>
      )}
      {!res.ok ? (
        <ErrorBanner message={res.error} />
      ) : res.kind === "escape" ? (
        <ResultBox label="Escaped RegExp literal" value={res.escaped} mono />
      ) : (
        <>
          <StatGrid items={[{ label: "Matches", value: res.data.matches.length }, { label: "Elapsed", value: `${res.data.elapsedMs.toFixed(2)} ms` }]} />
          <ResultBox
            label="Matches"
            value={res.data.matches.map((m, idx) => `#${idx + 1} [${m.index}..${m.end}]: "${m.text}"${m.groups.length ? ` groups=${JSON.stringify(m.groups)}` : ""}`).join("\n") || "(No matches)"}
            mono
          />
          {res.data.replaced !== undefined && <ResultBox label="Replaced preview" value={res.data.replaced} mono />}
          {slug === "regex-library" && (
            <div style={uiStyles.subCard}>
              <span style={uiStyles.label}>Quick patterns</span>
              {REGEX_CHEATSHEET.slice(0, 6).map(([tok, meaning]) => (
                <span key={tok} style={uiStyles.mono}>{tok} — {meaning}</span>
              ))}
            </div>
          )}
        </>
      )}
    </ToolCard>
  );
}

function ipToUint32(ip: string): number | null {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return null;
  let out = 0;
  for (const p of parts) {
    if (!/^\d+$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    out = (out * 256 + n) >>> 0;
  }
  return out;
}

const uint32ToIp = (n: number) => `${(n >>> 24) & 255}.${(n >>> 16) & 255}.${(n >>> 8) & 255}.${n & 255}`;

function NetworkDevRefHttpMobile({ slug }: { slug: string }) {
  const [query, setQuery] = useState("");
  const [urlInput, setUrlInput] = useState("https://httpbin.org/get");
  const [method, setMethod] = useState("GET");
  const [reqBody, setReqBody] = useState('{"hello":"world"}');
  const [httpResp, setHttpResp] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [ipInput, setIpInput] = useState("192.168.10.25/24");
  const [dockerCmd, setDockerCmd] = useState("docker run -d --name api -p 8080:80 -e NODE_ENV=production nginx:alpine");
  const [macInput, setMacInput] = useState("20:37:06:12:34:56");
  const [vendorName, setVendorName] = useState("Tap Lookup");
  const [deviceInfoText, setDeviceInfoText] = useState("");
  const [uaInput, setUaInput] = useState("Mozilla/5.0 (Linux; Android 15; SM-S711B) AppleWebKit/537.36 Chrome/134.0 Mobile Safari/537.36");

  useEffect(() => {
    if (slug !== "browser-info") return;
    Promise.all([One.Device.getInfo(), One.Network.getState()])
      .then(([dev, net]) => setDeviceInfoText(JSON.stringify({ device: dev, network: net }, null, 2)))
      .catch(() => {});
  }, [slug]);

  useEffect(() => {
    if (slug !== "mac-address-lookup") return;
    const clean = macInput.replace(/[.:-\s]/g, "").toUpperCase().slice(0, 6);
    if (clean.length < 6) {
      setVendorName("Enter >= 6 hex chars");
      return;
    }
    import("oui-data")
      .then((m) => {
        const db = (m.default ?? m) as Record<string, string>;
        setVendorName(db[clean] || "Unknown / Locally administered OUI");
      })
      .catch(() => setVendorName("OUI DB unavailable"));
  }, [macInput, slug]);

  if (slug === "http-status" || slug === "mime-lookup" || slug === "http-headers-reference" || slug === "git-commands" || slug === "ascii-table") {
    const q = query.trim().toLowerCase();
    const lines =
      slug === "http-status"
        ? HTTP_STATUS.filter((s) => !q || String(s.code).includes(q) || s.name.toLowerCase().includes(q)).slice(0, 40).map((s) => `${s.code} ${s.name} — ${s.description}`)
        : slug === "mime-lookup"
          ? MIME_TYPES.filter((m) => !q || m.ext.includes(q) || m.mime.includes(q)).slice(0, 40).map((m) => `.${m.ext} → ${m.mime} (${m.name})`)
          : slug === "ascii-table"
            ? Array.from({ length: 95 }, (_, i) => i + 32).filter((c) => !q || String(c).includes(q) || String.fromCharCode(c).toLowerCase().includes(q)).map((c) => `${String(c).padStart(3)}  0x${c.toString(16).toUpperCase()}  '${String.fromCharCode(c)}'`)
            : slug === "git-commands"
              ? ["git status", "git switch -c feat/name", "git add -p", "git commit -m 'msg'", "git pull --rebase", "git log --oneline -20", "git stash push -m 'wip'", "git reset --soft HEAD~1", "git cherry-pick <sha>"].filter((x) => !q || x.includes(q))
              : ["Authorization: Bearer <token>", "Content-Type: application/json", "Cache-Control: no-store", "Accept: application/json", "User-Agent: ..."].filter((x) => !q || x.toLowerCase().includes(q));
    return (
      <ToolCard title="Reference Lookup">
        <UI.Input value={query} onValueChange={setQuery} placeholder="Filter items..." style={uiStyles.input} />
        <ResultBox label={`${lines.length} entries`} value={lines.join("\n")} mono />
      </ToolCard>
    );
  }

  if (slug === "docker-run-to-docker-compose-converter") {
    const res = convertDockerRunToCompose(dockerCmd);
    return (
      <ToolCard title="docker run → compose.yml">
        <UI.TextArea value={dockerCmd} onValueChange={setDockerCmd} rows={4} style={uiStyles.textArea} />
        {res.errors.length ? <ErrorBanner message={res.errors.join("\n")} /> : <UI.Code code={res.yaml} language="yaml" />}
        {res.yaml ? <CopyShareBar text={res.yaml} /> : null}
      </ToolCard>
    );
  }

  if (slug === "curl-converter" || slug === "curl-generator" || slug === "fetch-generator" || slug === "axios-generator" || slug === "httpie-generator" || slug === "http-client") {
    const [target, setTarget] = useState<CodeTarget>(slug === "fetch-generator" ? "fetch" : slug === "axios-generator" ? "axios" : slug === "httpie-generator" ? "httpie" : "curl");
    const [curlText, setCurlText] = useState("curl -X POST https://api.example.com/items -H 'Authorization: Bearer tok' -H 'Content-Type: application/json' -d '{\"id\":1}'");
    const sendLive = async () => {
      setLoading(true);
      try {
        const resp = await fetch(urlInput, { method, body: method !== "GET" && method !== "HEAD" ? reqBody : undefined });
        const bodyText = await resp.text();
        setHttpResp(`HTTP ${resp.status} ${resp.statusText}\n\n${bodyText.slice(0, 4000)}`);
      } catch (e) {
        setHttpResp(`Request error: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        setLoading(false);
      }
    };
    const converted = useMemo(() => {
      try {
        if (slug === "curl-converter") {
          const parsed = parseCurl(curlText);
          return generateCode({ ...parsed, bodyType: parsed.bodyType }, target);
        }
        return generateCode({ method, url: urlInput, headers: [{ key: "Accept", value: "application/json", on: true }], body: method === "GET" ? "" : reqBody, bodyType: method === "GET" ? "none" : "json" }, target);
      } catch (e) {
        return `// ${e instanceof Error ? e.message : "Error"}`;
      }
    }, [curlText, target, method, urlInput, reqBody, slug]);
    return (
      <ToolCard title={slug === "http-client" ? "In-App HTTP Client" : "HTTP & cURL Code Generator"}>
        <SegmentedChips options={[{ id: "curl", label: "cURL" }, { id: "fetch", label: "fetch" }, { id: "axios", label: "axios" }, { id: "httpie", label: "httpie" }, { id: "python", label: "Python" }, { id: "go", label: "Go" }]} value={target} onChange={setTarget} />
        {slug === "curl-converter" ? (
          <UI.TextArea value={curlText} onValueChange={setCurlText} rows={4} style={uiStyles.textArea} />
        ) : (
          <>
            <SegmentedChips options={[{ id: "GET", label: "GET" }, { id: "POST", label: "POST" }, { id: "PUT", label: "PUT" }, { id: "DELETE", label: "DELETE" }]} value={method} onChange={setMethod} />
            <UI.Input value={urlInput} onValueChange={setUrlInput} style={uiStyles.input} />
            {method !== "GET" && <UI.TextArea value={reqBody} onValueChange={setReqBody} rows={3} style={uiStyles.textArea} />}
            <ActionButton label={loading ? "Sending..." : "Send Request"} primary disabled={loading} onPress={() => void sendLive()} />
            {httpResp ? <ResultBox label="Response" value={httpResp} mono /> : null}
          </>
        )}
        <UI.Code code={converted} language={target === "python" ? "python" : "javascript"} />
        <CopyShareBar text={converted} />
      </ToolCard>
    );
  }

  if (slug === "subnet-calculator" || slug === "cidr-splitter" || slug === "ip-range-to-cidr" || slug === "ipv6-calculator" || slug === "ip-converter") {
    const [ipStr, prefixStr = "24"] = ipInput.trim().split("/");
    const ipNum = ipToUint32(ipStr);
    const prefix = Math.max(0, Math.min(32, Number(prefixStr) || 24));
    const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
    const network = ipNum !== null ? (ipNum & mask) >>> 0 : null;
    const broadcast = network !== null ? (network | (~mask >>> 0)) >>> 0 : null;
    const hosts = prefix >= 31 ? (prefix === 32 ? 1 : 2) : Math.max(0, 2 ** (32 - prefix) - 2);
    return (
      <ToolCard title="IP & CIDR Subnet Calculator">
        <UI.Input value={ipInput} onValueChange={setIpInput} placeholder="192.168.10.25/24" style={uiStyles.input} />
        {ipNum === null || network === null || broadcast === null ? (
          <ErrorBanner message="Enter a valid IPv4 address / CIDR (e.g. 10.0.1.5/24)" />
        ) : (
          <StatGrid
            items={[
              { label: "Network", value: `${uint32ToIp(network)}/${prefix}` },
              { label: "Netmask", value: uint32ToIp(mask) },
              { label: "Broadcast", value: uint32ToIp(broadcast) },
              { label: "Usable hosts", value: hosts.toLocaleString() },
              { label: "IP Integer", value: ipNum },
              { label: "IP Binary", value: ipNum.toString(2).padStart(32, "0").replace(/(.{8})/g, "$1.").slice(0, 35) },
            ]}
          />
        )}
      </ToolCard>
    );
  }

  if (slug === "mac-address-lookup" || slug === "mac-address-generator" || slug === "ipv6-ula-generator" || slug === "random-port-generator") {
    const genVal = () => {
      if (slug === "random-port-generator") setMacInput(String(1024 + Math.floor(Math.random() * (65535 - 1024))));
      else if (slug === "ipv6-ula-generator") {
        const b = randomBytes(5);
        setMacInput(`fd${toHex(b.subarray(0, 1))}:${toHex(b.subarray(1, 3))}:${toHex(b.subarray(3, 5))}::/48`);
      } else {
        const b = randomBytes(6);
        b[0] = (b[0] & 0xfe) | 0x02;
        setMacInput([...b].map((x) => x.toString(16).padStart(2, "0").toUpperCase()).join(":"));
      }
    };
    return (
      <ToolCard title="Network Identifier Tools" right={<ActionButton label="Generate" primary onPress={genVal} />}>
        <UI.Input value={macInput} onValueChange={setMacInput} style={uiStyles.input} />
        {slug === "mac-address-lookup" ? <ResultBox label="OUI Vendor" value={vendorName} /> : <ResultBox label="Value" value={macInput} mono />}
      </ToolCard>
    );
  }

  if (slug === "html-formatter" || slug === "html-minifier" || slug === "css-formatter" || slug === "css-minifier") {
    const isCss = slug.startsWith("css-");
    const isMin = slug.endsWith("-minifier");
    const [code, setCode] = useState(isCss ? ".card { display: flex; padding: 12px; gap: 8px; }" : "<div class=\"card\"><h1>Hello</h1><p>Offline Android</p></div>");
    const out = isMin
      ? code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ").trim()
      : isCss
        ? code.replace(/\{\s*/g, " {\n  ").replace(/;\s*/g, ";\n  ").replace(/\n\s*\}/g, "\n}").trim()
        : code
            .replace(/>\s*</g, ">\n<")
            .split("\n")
            .map((l) => l.trim())
            .filter(Boolean)
            .join("\n");
    return (
      <ToolCard title={slug.replace(/-/g, " ").toUpperCase()}>
        <UI.TextArea value={code} onValueChange={setCode} rows={5} style={uiStyles.textArea} />
        <UI.Code code={out} language={isCss ? "css" : "html"} />
        <CopyShareBar text={out} />
      </ToolCard>
    );
  }

  if (slug === "meta-tag-generator") {
    const [title, setTitle] = useState("Everything Kit");
    const [desc, setDesc] = useState("Fast offline utilities on web and Android.");
    const tags = `<title>${title}</title>\n<meta name="description" content="${desc}" />\n<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${desc}" />\n<meta name="twitter:card" content="summary_large_image" />`;
    return (
      <ToolCard title="SEO & Open Graph Meta Tags">
        <FieldBlock label="Page title"><UI.Input value={title} onValueChange={setTitle} style={uiStyles.input} /></FieldBlock>
        <FieldBlock label="Meta description"><UI.TextArea value={desc} onValueChange={setDesc} rows={3} style={uiStyles.textArea} /></FieldBlock>
        <UI.Code code={tags} language="html" />
        <CopyShareBar text={tags} />
      </ToolCard>
    );
  }

  if (slug === "gitignore-generator" || slug === "conventional-commit" || slug === "git-branch-name" || slug === "semver-calculator" || slug === "semver-parser" || slug === "github-url-parser") {
    const [val, setVal] = useState(slug.includes("semver") ? "2.4.1-beta.1+build.42" : slug === "github-url-parser" ? "https://github.com/vercel/next.js/blob/canary/package.json" : "Add offline Android tool screen");
    const out =
      slug === "gitignore-generator"
        ? "node_modules/\ndist/\n.one/\n*.log\n.env.local\nbuild/\n.gradle/\n"
        : slug === "git-branch-name"
          ? `feat/${val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`
          : slug === "conventional-commit"
            ? `feat(mobile): ${val.trim()}`
            : slug === "github-url-parser"
              ? val.replace(/^https?:\/\/github\.com\//, "Repo: ")
              : (() => {
                  const m = val.match(/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
                  if (!m) return "Invalid SemVer";
                  return `Major: ${m[1]}\nMinor: ${m[2]}\nPatch: ${m[3]}\nNext Patch: ${m[1]}.${m[2]}.${Number(m[3]) + 1}\nNext Minor: ${m[1]}.${Number(m[2]) + 1}.0\nNext Major: ${Number(m[1]) + 1}.0.0`;
                })();
    return (
      <ToolCard title="Git & SemVer Helper">
        <UI.Input value={val} onValueChange={setVal} style={uiStyles.input} />
        <ResultBox label="Output" value={out} mono />
      </ToolCard>
    );
  }

  if (slug === "browser-info") {
    return (
      <ToolCard title="Device & Network Info">
        <ResultBox label="Live Device & Network Status" value={deviceInfoText || "Loading..."} mono />
      </ToolCard>
    );
  }

  const ua = parseUserAgent(uaInput);
  return (
    <ToolCard title="User-Agent Parser">
      <UI.TextArea value={uaInput} onValueChange={setUaInput} rows={3} style={uiStyles.textArea} />
      <StatGrid
        items={[
          { label: "Browser", value: `${ua.browser.name} ${ua.browser.version}` },
          { label: "OS", value: `${ua.os.name} ${ua.os.version}` },
          { label: "Engine", value: `${ua.engine.name} ${ua.engine.version}` },
          { label: "Device", value: ua.device },
        ]}
      />
    </ToolCard>
  );
}

function CryptoSecurityMobile({ slug }: { slug: string }) {
  const [input, setInput] = useState("EverythingKitSecret");
  const [key, setKey] = useState("my-signing-secret");
  const [pwLen, setPwLen] = useState(16);
  const [upper, setUpper] = useState(true);
  const [digits, setDigits] = useState(true);
  const [symbols, setSymbols] = useState(true);
  const [generatedPw, setGeneratedPw] = useState(() => generatePassword({ length: 16, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false }));
  const [hashes, setHashes] = useState<Record<string, string>>({});
  const [bcryptOut, setBcryptOut] = useState("");
  const [jwtToken, setJwtToken] = useState("eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTUxNjIzOTAyMn0.signature");
  const [totpSecret, setTotpSecret] = useState("JBSWY3DPEHPK3PXP");
  const [totpCode, setTotpCode] = useState("------");
  const [totpRem, setTotpRem] = useState(30);
  const [mnemonic, setMnemonic] = useState(() => entropyToMnemonic(randomBytes(16), englishWordlist));
  const [cipherOut, setCipherOut] = useState("");
  const [keyPairText, setKeyPairText] = useState("");
  const [uuids, setUuids] = useState<string[]>([]);

  useEffect(() => {
    if (slug !== "hash-generator") return;
    let live = true;
    const algs = ["MD5", "SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const;
    Promise.all(algs.map((a) => One.Crypto.digestString(a, input).then((h) => [a, h] as const)))
      .then((entries) => {
        if (live) setHashes(Object.fromEntries(entries));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [input, slug]);

  useEffect(() => {
    if (slug !== "totp-generator") return;
    const refresh = () => {
      const rem = 30 - (Math.floor(Date.now() / 1000) % 30);
      setTotpRem(rem);
      try {
        const keyBytes = base32Decode(totpSecret);
        const counter = Math.floor(Date.now() / 1000 / 30);
        const ctr = new Uint8Array(8);
        const view = new DataView(ctr.buffer);
        view.setUint32(0, Math.floor(counter / 0x100000000));
        view.setUint32(4, counter >>> 0);
        const hmac = forge.hmac.create();
        hmac.start("sha1", String.fromCharCode(...keyBytes));
        hmac.update(String.fromCharCode(...ctr));
        const raw = hmac.digest().getBytes();
        const sig = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        const off = sig[sig.length - 1] & 0x0f;
        const num = ((sig[off] & 0x7f) << 24) | (sig[off + 1] << 16) | (sig[off + 2] << 8) | sig[off + 3];
        setTotpCode(String(num % 1_000_000).padStart(6, "0"));
      } catch {
        setTotpCode("INVALID");
      }
    };
    refresh();
    const id = setInterval(refresh, 1000);
    return () => clearInterval(id);
  }, [totpSecret, slug]);

  if (slug === "password-generator" || slug === "passphrase-generator" || slug === "random-string" || slug === "secret-generator" || slug === "random-hex" || slug === "random-base64" || slug === "pin-generator") {
    const regenerate = () => {
      if (slug === "passphrase-generator") setGeneratedPw(generatePassphrase({ words: 4, separator: "-", capitalize: true, includeNumber: true }));
      else if (slug === "random-hex") setGeneratedPw(toHex(randomBytes(Math.max(4, Math.round(pwLen / 2)))));
      else if (slug === "random-base64" || slug === "secret-generator") setGeneratedPw(toBase64(randomBytes(24), true));
      else if (slug === "pin-generator") setGeneratedPw(randomString(Math.min(12, pwLen), RANDOM_ALPHABETS.digits));
      else if (slug === "random-string") setGeneratedPw(randomString(pwLen, RANDOM_ALPHABETS.alnum));
      else setGeneratedPw(generatePassword({ length: pwLen, lower: true, upper, digits, symbols, avoidAmbiguous: false }));
    };
    const bits = entropyBits(poolSize({ length: pwLen, lower: true, upper, digits, symbols, avoidAmbiguous: false }), pwLen);
    return (
      <ToolCard title="Password & Secret Generator" right={<ActionButton label="New" primary onPress={regenerate} />}>
        <SliderRow label="Length" value={pwLen} min={6} max={64} onChange={setPwLen} />
        {slug === "password-generator" && (
          <div style={uiStyles.subCard}>
            <SwitchRow label="Uppercase (A-Z)" checked={upper} onChange={setUpper} />
            <SwitchRow label="Digits (0-9)" checked={digits} onChange={setDigits} />
            <SwitchRow label="Symbols (!@#...)" checked={symbols} onChange={setSymbols} />
          </div>
        )}
        <StatGrid items={[{ label: "Entropy", value: `${bits.toFixed(0)} bits` }, { label: "Strength", value: strengthLabel(bits).label }, { label: "Crack est.", value: crackTime(bits) }]} />
        <ResultBox label="Generated secret" value={generatedPw} mono />
      </ToolCard>
    );
  }

  if (slug === "password-strength-analyzer") {
    const hasLo = /[a-z]/.test(input);
    const hasUp = /[A-Z]/.test(input);
    const hasDig = /\d/.test(input);
    const hasSym = /[^A-Za-z0-9]/.test(input);
    const pool = (hasLo ? 26 : 0) + (hasUp ? 26 : 0) + (hasDig ? 10 : 0) + (hasSym ? 32 : 0) || 1;
    const bits = entropyBits(pool, input.length);
    return (
      <ToolCard title="Password Strength Analyzer">
        <UI.Input value={input} onValueChange={setInput} placeholder="Enter password to test..." style={uiStyles.input} />
        <StatGrid items={[{ label: "Length", value: input.length }, { label: "Entropy", value: `${bits.toFixed(1)} bits` }, { label: "Rating", value: strengthLabel(bits).label }, { label: "Brute force est.", value: crackTime(bits) }]} />
      </ToolCard>
    );
  }

  if (slug === "uuid-generator" || slug === "nanoid-generator" || slug === "ulid-generator") {
    const genIds = () => {
      const list = Array.from({ length: 5 }, () => {
        if (slug === "nanoid-generator") return randomString(21, RANDOM_ALPHABETS.base58);
        if (slug === "ulid-generator") {
          const enc = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
          let ts = Date.now();
          let tPart = "";
          for (let i = 0; i < 10; i++) {
            tPart = enc[ts % 32] + tPart;
            ts = Math.floor(ts / 32);
          }
          const rBytes = randomBytes(16);
          return tPart + [...rBytes].map((b) => enc[b % 32]).join("");
        }
        const b = randomBytes(16);
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        const h = toHex(b);
        return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
      });
      setUuids(list);
    };
    return (
      <ToolCard title={slug.toUpperCase()} right={<ActionButton label="Generate 5" primary onPress={genIds} />}>
        <ResultBox label="Generated IDs" value={uuids.join("\n") || "Tap Generate 5"} mono />
      </ToolCard>
    );
  }

  if (slug === "hash-generator") {
    return (
      <ToolCard title="Cryptographic Hash Generator">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
        <ResultBox
          label="Native hardware digests (One.Crypto)"
          value={Object.entries(hashes).map(([alg, hex]) => `${alg.padEnd(8)} ${hex}`).join("\n")}
          mono
        />
      </ToolCard>
    );
  }

  if (slug === "basic-auth-generator") {
    const token = `Authorization: Basic ${toBase64(new TextEncoder().encode(`${input}:${key}`))}`;
    return (
      <ToolCard title="HTTP Basic Auth Header">
        <FieldBlock label="Username"><UI.Input value={input} onValueChange={setInput} style={uiStyles.input} /></FieldBlock>
        <FieldBlock label="Password"><UI.Input value={key} onValueChange={setKey} type="password" style={uiStyles.input} /></FieldBlock>
        <ResultBox label="Header" value={token} mono />
      </ToolCard>
    );
  }

  if (slug === "bcrypt") {
    return (
      <ToolCard
        title="bcrypt Hash & Verify"
        right={<ActionButton label="Hash" primary onPress={() => void bcrypt.hash(input, 10).then(setBcryptOut)} />}
      >
        <FieldBlock label="Plaintext"><UI.Input value={input} onValueChange={setInput} style={uiStyles.input} /></FieldBlock>
        <FieldBlock label="Existing hash to verify"><UI.Input value={bcryptOut} onValueChange={setBcryptOut} style={uiStyles.input} /></FieldBlock>
        {bcryptOut && (
          <ResultBox
            label="Result"
            value={`Hash: ${bcryptOut}\nMatches plaintext: ${bcrypt.compareSync(input, bcryptOut) ? "YES" : "NO"}`}
            mono
          />
        )}
      </ToolCard>
    );
  }

  if (slug === "jwt-decoder" || slug === "jwt-inspect" || slug === "jwt-generator") {
    if (slug === "jwt-generator") {
      const signJwt = () => {
        const b64u = (s: string) => toBase64(new TextEncoder().encode(s), true);
        const hdr = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
        const pay = b64u(JSON.stringify({ sub: input, iat: Math.floor(Date.now() / 1000) }));
        const h = forge.hmac.create();
        h.start("sha256", key);
        h.update(`${hdr}.${pay}`);
        const sigBytes = Uint8Array.from(h.digest().getBytes(), (c) => c.charCodeAt(0));
        setJwtToken(`${hdr}.${pay}.${toBase64(sigBytes, true)}`);
      };
      return (
        <ToolCard title="JWT HS256 Generator" right={<ActionButton label="Sign JWT" primary onPress={signJwt} />}>
          <FieldBlock label="Subject (sub)"><UI.Input value={input} onValueChange={setInput} style={uiStyles.input} /></FieldBlock>
          <FieldBlock label="HS256 Secret"><UI.Input value={key} onValueChange={setKey} style={uiStyles.input} /></FieldBlock>
          <ResultBox label="Signed JWT" value={jwtToken} mono />
        </ToolCard>
      );
    }
    const decoded = useMemo(() => {
      const parts = jwtToken.trim().split(".");
      if (parts.length < 2) return "Invalid JWT (expected 3 dot-separated parts)";
      const dec = (seg: string) => {
        const p = seg.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((seg.length + 3) % 4);
        return new TextDecoder().decode(base64ToBytes(p));
      };
      try {
        return `HEADER:\n${JSON.stringify(JSON.parse(dec(parts[0])), null, 2)}\n\nPAYLOAD:\n${JSON.stringify(JSON.parse(dec(parts[1])), null, 2)}`;
      } catch {
        return "Could not decode Base64URL JSON";
      }
    }, [jwtToken]);
    return (
      <ToolCard title="JWT Decoder & Inspector">
        <UI.TextArea value={jwtToken} onValueChange={setJwtToken} rows={4} style={uiStyles.textArea} />
        <UI.Code code={decoded} language="json" />
        <CopyShareBar text={decoded} />
      </ToolCard>
    );
  }

  if (slug === "totp-generator") {
    return (
      <ToolCard title="2FA TOTP Authenticator">
        <FieldBlock label="Base32 Secret"><UI.Input value={totpSecret} onValueChange={setTotpSecret} style={uiStyles.input} /></FieldBlock>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", paddingBlock: 12 }}>
          <span style={{ fontSize: 38, fontWeight: "700", fontFamily: "monospace", color: uiPalette.accent }}>{totpCode}</span>
          <span style={uiStyles.label}>Refreshes in {totpRem}s</span>
        </div>
        <CopyShareBar text={totpCode} />
      </ToolCard>
    );
  }

  if (slug === "bip39-generator") {
    const valid = validateMnemonic(mnemonic, englishWordlist);
    const entropyHex = valid ? toHex(mnemonicToEntropy(mnemonic, englishWordlist)) : "";
    const seedHex = valid ? toHex(mnemonicToSeedSync(mnemonic, "").subarray(0, 32)) : "";
    return (
      <ToolCard
        title="BIP-39 Mnemonic Generator"
        right={<ActionButton label="New 12-Word" primary onPress={() => setMnemonic(entropyToMnemonic(randomBytes(16), englishWordlist))} />}
      >
        <UI.TextArea value={mnemonic} onValueChange={setMnemonic} rows={3} style={uiStyles.textArea} />
        <StatGrid items={[{ label: "Valid", value: valid ? "Valid" : "Invalid" }, { label: "Words", value: mnemonic.trim().split(/\s+/).filter(Boolean).length }]} />
        {valid && <ResultBox label="Entropy & Seed prefix (first 32B)" value={`Entropy: ${entropyHex}\nSeed[0..32]: ${seedHex}`} mono />}
      </ToolCard>
    );
  }

  if (slug === "encrypt-text" || slug === "decrypt-text") {
    const runCipher = () => {
      try {
        if (slug === "encrypt-text") {
          const salt = forge.random.getBytesSync(16);
          const iv = forge.random.getBytesSync(12);
          const dk = forge.pkcs5.pbkdf2(key, salt, 10000, 32);
          const cipher = forge.cipher.createCipher("AES-GCM", dk);
          cipher.start({ iv });
          cipher.update(forge.util.createBuffer(input, "utf8"));
          cipher.finish();
          const tag = cipher.mode.tag.getBytes();
          const combined = salt + iv + tag + cipher.output.getBytes();
          setCipherOut(bytesToBase64(Uint8Array.from(combined, (c) => c.charCodeAt(0))));
        } else {
          const raw = Uint8Array.from(base64ToBytes(input.trim()));
          const s = String.fromCharCode(...raw);
          const dk = forge.pkcs5.pbkdf2(key, s.slice(0, 16), 10000, 32);
          const decipher = forge.cipher.createDecipher("AES-GCM", dk);
          decipher.start({ iv: s.slice(16, 28), tag: forge.util.createBuffer(s.slice(28, 44)) });
          decipher.update(forge.util.createBuffer(s.slice(44)));
          const ok = decipher.finish();
          setCipherOut(ok ? decipher.output.toString() : "Decryption failed (wrong password or tampered data)");
        }
      } catch (e) {
        setCipherOut(`Error: ${e instanceof Error ? e.message : "Failed"}`);
      }
    };
    return (
      <ToolCard
        title={slug === "encrypt-text" ? "AES-256-GCM Encrypt" : "AES-256-GCM Decrypt"}
        right={<ActionButton label={slug === "encrypt-text" ? "Encrypt" : "Decrypt"} primary onPress={runCipher} />}
      >
        <FieldBlock label={slug === "encrypt-text" ? "Plaintext" : "Base64 ciphertext"}><UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} /></FieldBlock>
        <FieldBlock label="Passphrase"><UI.Input value={key} onValueChange={setKey} type="password" style={uiStyles.input} /></FieldBlock>
        {cipherOut ? <ResultBox label="Output" value={cipherOut} mono /> : null}
      </ToolCard>
    );
  }

  const genKeyPair = () => {
    const kp = forge.pki.rsa.generateKeyPair({ bits: 2048 });
    const pubPem = forge.pki.publicKeyToPem(kp.publicKey);
    const privPem = forge.pki.privateKeyToPem(kp.privateKey);
    const sshPub = forge.ssh.publicKeyToOpenSSH(kp.publicKey, "everything-kit");
    setKeyPairText(`${sshPub}\n\n${pubPem}\n${privPem}`);
  };
  return (
    <ToolCard title="RSA / SSH Key Pair Generator" right={<ActionButton label="Generate RSA-2048" primary onPress={genKeyPair} />}>
      <ResultBox label="OpenSSH & PEM Keys (Offline)" value={keyPairText || "Tap Generate RSA-2048"} mono />
    </ToolCard>
  );
}

export const DEV_CRYPTO_SLUGS = new Set([
  ...Object.keys(CODEC_PRESET_MAP),
  "url-encoder",
  "url-decoder",
  "html-entities",
  "html-decode",
  "url-cleaner",
  "url-parser",
  "utm-cleaner",
  "query-string-builder",
  "query-string-parser",
  "utm-builder",
  "safelink-decoder",
  "email-normalizer",
  "regex-tester",
  "regex-library",
  "regex-escape",
  "regex-splitter",
  "regex-match-extractor",
  "cron-helper",
  "chmod-calculator",
  "http-status",
  "mime-lookup",
  "http-headers-reference",
  "git-commands",
  "ascii-table",
  "gitignore-generator",
  "conventional-commit",
  "git-branch-name",
  "semver-calculator",
  "semver-parser",
  "github-url-parser",
  "docker-run-to-docker-compose-converter",
  "curl-converter",
  "curl-generator",
  "fetch-generator",
  "axios-generator",
  "httpie-generator",
  "http-client",
  "subnet-calculator",
  "cidr-splitter",
  "ip-range-to-cidr",
  "ipv6-calculator",
  "ip-converter",
  "mac-address-lookup",
  "mac-address-generator",
  "ipv6-ula-generator",
  "random-port-generator",
  "html-formatter",
  "html-minifier",
  "css-formatter",
  "css-minifier",
  "meta-tag-generator",
  "user-agent",
  "browser-info",
  "random-string",
  "secret-generator",
  "password-generator",
  "passphrase-generator",
  "random-hex",
  "random-base64",
  "pin-generator",
  "password-strength-analyzer",
  "uuid-generator",
  "nanoid-generator",
  "ulid-generator",
  "hash-generator",
  "jwt-decoder",
  "jwt-inspect",
  "jwt-generator",
  "totp-generator",
  "bip39-generator",
  "basic-auth-generator",
  "bcrypt",
  "encrypt-text",
  "decrypt-text",
  "key-pair-generator",
  "ssh-key-generator",
  "rsa-key-generator",
]);

export function DevCryptoToolsMobile({ slug }: { slug: string }) {
  if (
    slug in CODEC_PRESET_MAP ||
    slug === "url-encoder" ||
    slug === "url-decoder" ||
    slug === "html-entities" ||
    slug === "html-decode" ||
    slug === "url-cleaner" ||
    slug === "url-parser" ||
    slug === "utm-cleaner" ||
    slug === "query-string-builder" ||
    slug === "query-string-parser" ||
    slug === "utm-builder" ||
    slug === "safelink-decoder" ||
    slug === "email-normalizer"
  ) {
    return <EncodingUrlEmailMobile slug={slug} />;
  }
  if (slug.startsWith("regex-") || slug === "cron-helper" || slug === "chmod-calculator") {
    return <RegexCronChmodMobile slug={slug} />;
  }
  if (
    slug === "http-status" ||
    slug === "mime-lookup" ||
    slug === "http-headers-reference" ||
    slug === "git-commands" ||
    slug === "ascii-table" ||
    slug === "gitignore-generator" ||
    slug === "conventional-commit" ||
    slug === "git-branch-name" ||
    slug === "semver-calculator" ||
    slug === "semver-parser" ||
    slug === "github-url-parser" ||
    slug === "docker-run-to-docker-compose-converter" ||
    slug === "curl-converter" ||
    slug === "curl-generator" ||
    slug === "fetch-generator" ||
    slug === "axios-generator" ||
    slug === "httpie-generator" ||
    slug === "http-client" ||
    slug === "subnet-calculator" ||
    slug === "cidr-splitter" ||
    slug === "ip-range-to-cidr" ||
    slug === "ipv6-calculator" ||
    slug === "ip-converter" ||
    slug === "mac-address-lookup" ||
    slug === "mac-address-generator" ||
    slug === "ipv6-ula-generator" ||
    slug === "random-port-generator" ||
    slug === "html-formatter" ||
    slug === "html-minifier" ||
    slug === "css-formatter" ||
    slug === "css-minifier" ||
    slug === "meta-tag-generator" ||
    slug === "user-agent" ||
    slug === "browser-info"
  ) {
    return <NetworkDevRefHttpMobile slug={slug} />;
  }
  return <CryptoSecurityMobile slug={slug} />;
}
