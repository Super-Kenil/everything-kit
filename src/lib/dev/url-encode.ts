const HTML_ESCAPE_CHARS: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", trade: "™",
  hellip: "…", mdash: "-", ndash: "–", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", laquo: "«", raquo: "»",
  bull: "•", middot: "·", deg: "°", euro: "€", pound: "£", yen: "¥", cent: "¢", sect: "§", para: "¶",
  times: "×", divide: "÷", plusmn: "±", frac12: "½", frac14: "¼", frac34: "¾", hearts: "♥",
  rarr: "→", larr: "←", uarr: "↑", darr: "↓", iexcl: "¡", iquest: "¿",
  eacute: "é", egrave: "è", aacute: "á", agrave: "à", ntilde: "ñ", uuml: "ü", ouml: "ö", auml: "ä", ccedil: "ç", szlig: "ß",
};

export function htmlDecode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (full, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? full;
  });
}

export function htmlEncode(text: string, opts: { quotes: boolean; nonAscii: boolean }): string {
  let out = "";
  for (const ch of text) {
    if (ch === "&" || ch === "<" || ch === ">" || ((ch === '"' || ch === "'") && opts.quotes)) {
      out += HTML_ESCAPE_CHARS[ch];
    } else if (opts.nonAscii && (ch.codePointAt(0) ?? 0) > 126) {
      out += `&#x${ch.codePointAt(0)!.toString(16).toUpperCase()};`;
    } else {
      out += ch;
    }
  }
  return out;
}

export function parseUrl(raw: string) {
  const trimmed = raw.trim();
  try {
    const u = new URL(trimmed);
    return {
      valid: true,
      parts: [
        { label: "Protocol", value: u.protocol },
        { label: "Host", value: u.hostname },
        { label: "Port", value: u.port },
        { label: "Path", value: decodeURIComponent(u.pathname) },
        { label: "Hash", value: u.hash },
        ...(u.username ? [{ label: "User", value: u.username }] : []),
      ].filter((p) => p.value),
      params: [...u.searchParams.entries()],
    };
  } catch {
    if (/^[?]?[^\s=&]+=[^\s]*/.test(trimmed)) {
      return { valid: true, parts: [], params: [...new URLSearchParams(trimmed.replace(/^\?/, "")).entries()] };
    }
    return { valid: false, parts: [], params: [] };
  }
}

export function urlDecode(text: string, formSpaces: boolean): string {
  return decodeURIComponent(formSpaces ? text.replace(/\+/g, " ") : text);
}

export type UrlEncodeMode = "component" | "uri" | "form";

export function urlEncode(text: string, mode: UrlEncodeMode): string {
  if (mode === "uri") return encodeURI(text);
  const encoded = encodeURIComponent(text);
  return mode === "form" ? encoded.replace(/%20/g, "+") : encoded;
}
