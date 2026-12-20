const TRACKING_PARAMS = [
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

const isTrackingParam = (k: string) => TRACKING_PARAMS.some((re) => re.test(k));
const DEFAULT_PORTS: Record<string, string> = { "http:": "80", "https:": "443", "ftp:": "21", "ws:": "80", "wss:": "443" };
const shQuote = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;

function formatJsonBody(body: string): string {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return JSON.stringify(body);
  }
}

export function buildQuery(pairs: Array<{ key: string; value: string }>, formSpaces = false): string {
  const qs = pairs
    .filter((p) => p.key)
    .map((p) => `${encodeURIComponent(p.key)}=${encodeURIComponent(p.value)}`)
    .join("&");
  return formSpaces ? qs.replace(/%20/g, "+") : qs;
}

export function buildUtm(opts: { url: string; source: string; medium: string; campaign: string; term: string; content: string; id: string }): string {
  const raw = opts.url.trim();
  const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
  const setOrDel = (k: string, v: string) => {
    if (v.trim()) u.searchParams.set(k, v.trim());
    else u.searchParams.delete(k);
  };
  setOrDel("utm_source", opts.source);
  setOrDel("utm_medium", opts.medium);
  setOrDel("utm_campaign", opts.campaign);
  setOrDel("utm_term", opts.term);
  setOrDel("utm_content", opts.content);
  setOrDel("utm_id", opts.id);
  return u.href;
}

export function cleanUrl(raw: string, opts: { removeAllParams?: boolean; extra?: string[]; removeHash?: boolean } = {}) {
  const trimmed = raw.trim();
  const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  const removed: string[] = [];
  for (const key of [...new Set([...u.searchParams.keys()])]) {
    if (opts.removeAllParams || isTrackingParam(key) || opts.extra?.includes(key)) {
      removed.push(key);
      u.searchParams.delete(key);
    }
  }
  if (opts.removeHash && u.hash) {
    removed.push("#" + u.hash.slice(1));
    u.hash = "";
  }
  return { url: u.href.replace(/\?$/, ""), removed };
}

export type CodeTarget = "curl" | "httpie" | "fetch" | "axios" | "node" | "python" | "go" | "php";
export type RequestSpec = HttpSnippetSpec;

export interface HttpSnippetSpec {
  method: string;
  url: string;
  headers: Array<{ key: string; value: string; on?: boolean }>;
  body: string;
  bodyType: "none" | "json" | "form" | "text";
}

export function generateCode(req: HttpSnippetSpec, target: CodeTarget): string {
  const activeHeaders = req.headers.filter((h) => h.key && h.on !== false);
  const hasCt = activeHeaders.some((h) => h.key.toLowerCase() === "content-type");
  const headers = [...activeHeaders];
  if (!hasCt && req.bodyType !== "none" && req.body) {
    headers.push({
      key: "Content-Type",
      value: req.bodyType === "json" ? "application/json" : req.bodyType === "form" ? "application/x-www-form-urlencoded" : "text/plain",
    });
  }
  const hasBody = req.bodyType !== "none" && req.body && !["GET", "HEAD"].includes(req.method);
  const body = hasBody ? req.body : "";
  const isJson = req.bodyType === "json" && Boolean(body);
  const indentRest = (s: string, spaces: number) => s.replace(/\n/g, "\n" + " ".repeat(spaces));

  switch (target) {
    case "curl":
      return [
        `curl${req.method !== "GET" ? ` -X ${req.method}` : ""} ${shQuote(req.url)}`,
        ...headers.map((h) => `  -H ${shQuote(`${h.key}: ${h.value}`)}`),
        ...(body ? [`  --data ${shQuote(body)}`] : []),
      ].join(" \\\n");
    case "httpie":
      return `http ${req.method} ${shQuote(req.url)}${headers.map((h) => ` ${shQuote(`${h.key}:${h.value}`)}`).join("")}${body ? ` <<< ${shQuote(body)}` : ""}`;
    case "fetch": {
      const lines = [`  method: "${req.method}"`];
      if (headers.length) {
        lines.push(`  headers: {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)}`).join(",\n")}\n  }`);
      }
      if (body) {
        lines.push(`  body: ${isJson ? `JSON.stringify(${indentRest(formatJsonBody(body), 2)})` : JSON.stringify(body)}`);
      }
      const expectJson = isJson || headers.some((h) => /json/i.test(h.value));
      return `const res = await fetch(${JSON.stringify(req.url)}, {\n${lines.join(",\n")}\n});\nconst data = await res.${expectJson ? "json" : "text"}();\nconsole.log(res.status, data);`;
    }
    case "axios": {
      const lines = [`  method: "${req.method.toLowerCase()}"`, `  url: ${JSON.stringify(req.url)}`];
      if (headers.length) {
        lines.push(`  headers: {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)}`).join(",\n")}\n  }`);
      }
      if (body) lines.push(`  data: ${isJson ? indentRest(formatJsonBody(body), 2) : JSON.stringify(body)}`);
      return `import axios from "axios";\n\nconst { data, status } = await axios({\n${lines.join(",\n")}\n});\nconsole.log(status, data);`;
    }
    case "node":
      return `// Node.js 18+ has fetch built in\n${generateCode(req, "fetch")}`;
    case "python": {
      const lines = ["import requests", ""];
      if (headers.length) {
        lines.push(`headers = {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`).join("\n")}\n}`);
      }
      const args = [JSON.stringify(req.url)];
      if (headers.length) args.push("headers=headers");
      if (body) {
        if (isJson) {
          let pyObj: string;
          try {
            pyObj = JSON.stringify(JSON.parse(body), null, 4)
              .replace(/\btrue\b/g, "True")
              .replace(/\bfalse\b/g, "False")
              .replace(/\bnull\b/g, "None");
          } catch {
            pyObj = JSON.stringify(body);
          }
          args.push(`json=${pyObj}`);
        } else {
          args.push(`data=${JSON.stringify(body)}`);
        }
      }
      lines.push(`response = requests.${req.method.toLowerCase()}(${args.join(", ")})`, "print(response.status_code, response.text)");
      return lines.join("\n");
    }
    case "go":
      return `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"${body ? '\n\t"strings"' : ""}\n)\n\nfunc main() {\n\treq, _ := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(req.url)}, ${body ? `strings.NewReader(${JSON.stringify(body)})` : "nil"})\n${headers.map((h) => `\treq.Header.Set(${JSON.stringify(h.key)}, ${JSON.stringify(h.value)})`).join("\n")}\n\tres, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer res.Body.Close()\n\tb, _ := io.ReadAll(res.Body)\n\tfmt.Println(res.StatusCode, string(b))\n}`;
    case "php":
      return `<?php\n$ch = curl_init(${JSON.stringify(req.url)});\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${JSON.stringify(req.method)});\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n${headers.length ? `curl_setopt($ch, CURLOPT_HTTPHEADER, [\n${headers.map((h) => `    ${JSON.stringify(`${h.key}: ${h.value}`)},`).join("\n")}\n]);\n` : ""}${body ? `curl_setopt($ch, CURLOPT_POSTFIELDS, ${JSON.stringify(body)});\n` : ""}$response = curl_exec($ch);\necho curl_getinfo($ch, CURLINFO_HTTP_CODE), " ", $response;`;
  }
}

export function parseCurl(cmd: string) {
  const args: string[] = [];
  let cur = "";
  let quote: "'" | '"' | null = null;
  let hasToken = false;
  const flat = cmd.trim().replace(/\\\r?\n/g, " ");

  for (let i = 0; i < flat.length; i++) {
    const ch = flat[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < flat.length) cur += flat[++i];
      else cur += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
    } else if (ch === "\\" && i + 1 < flat.length) {
      cur += flat[++i];
    } else if (/\s/.test(ch)) {
      if (cur || hasToken) args.push(cur);
      cur = "";
      hasToken = false;
    } else {
      cur += ch;
    }
  }
  if (quote) throw new Error("Unclosed quote in the command.");
  if (cur || hasToken) args.push(cur);
  if (args[0] !== "curl") throw new Error("The command must start with curl.");

  const out: { method: string; url: string; headers: Array<{ key: string; value: string }>; body: string; bodyType: "none" | "json" | "form" | "text" } = {
    method: "",
    url: "",
    headers: [],
    body: "",
    bodyType: "none",
  };

  for (let i = 1; i < args.length; i++) {
    const flag = args[i];
    const nextVal = () => {
      if (i + 1 >= args.length) throw new Error(`${flag} needs a value.`);
      return args[++i];
    };
    if (flag === "-X" || flag === "--request") out.method = nextVal().toUpperCase();
    else if (flag === "-H" || flag === "--header") {
      const h = nextVal();
      const colon = h.indexOf(":");
      if (colon > 0) out.headers.push({ key: h.slice(0, colon).trim(), value: h.slice(colon + 1).trim() });
    } else if (["-d", "--data", "--data-raw", "--data-binary", "--data-ascii", "--data-urlencode"].includes(flag)) {
      const d = nextVal();
      out.body = out.body ? `${out.body}&${d}` : d;
    } else if (flag === "--json") {
      out.body = nextVal();
      out.bodyType = "json";
    } else if (flag === "-u" || flag === "--user") out.headers.push({ key: "Authorization", value: `Basic ${btoa(nextVal())}` });
    else if (flag === "-A" || flag === "--user-agent") out.headers.push({ key: "User-Agent", value: nextVal() });
    else if (flag === "-b" || flag === "--cookie") out.headers.push({ key: "Cookie", value: nextVal() });
    else if (flag === "-e" || flag === "--referer") out.headers.push({ key: "Referer", value: nextVal() });
    else if (flag === "--url") out.url = nextVal();
    else if (flag === "-I" || flag === "--head") out.method = "HEAD";
    else if (["-o", "--output", "--max-time", "-m", "--connect-timeout", "-w", "--write-out", "--proxy", "-x"].includes(flag)) nextVal();
    else if (!flag.startsWith("-") && !out.url) out.url = flag;
  }

  if (!out.url) throw new Error("No URL found in the command.");
  if (out.body && out.bodyType === "none") {
    const ct = out.headers.find((h) => h.key.toLowerCase() === "content-type")?.value ?? "";
    out.bodyType =
      /json/i.test(ct) || /^\s*[{[]/.test(out.body)
        ? "json"
        : /urlencoded/i.test(ct) || (!ct && /^[^=\s]+=/.test(out.body))
          ? "form"
          : "text";
  }
  out.method ||= out.body ? "POST" : "GET";
  return out;
}

export function parseHttpUrl(raw: string) {
  const trimmed = raw.trim();
  const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
  return {
    href: u.href,
    protocol: u.protocol,
    username: decodeURIComponent(u.username),
    password: u.password ? "••••" : "",
    host: u.host,
    hostname: u.hostname,
    port: u.port || DEFAULT_PORTS[u.protocol] || "",
    defaultPort: !u.port,
    pathname: u.pathname,
    segments: u.pathname
      .split("/")
      .filter(Boolean)
      .map((s) => {
        try {
          return decodeURIComponent(s);
        } catch {
          return s;
        }
      }),
    search: u.search,
    params: [...u.searchParams].map(([key, value]) => ({ key, value, tracking: isTrackingParam(key) })),
    hash: u.hash,
    origin: u.origin,
  };
}
