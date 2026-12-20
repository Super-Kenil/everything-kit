export type PlatformLimit = {
  id: string;
  label: string;
  limit: number;
  weighted?: boolean;
  note?: string;
};

export const PLATFORM_LIMITS: PlatformLimit[] = [
  { id: "x", label: "X / Twitter post", limit: 280, weighted: true, note: "Links count as 23; most emoji and CJK count as 2" },
  { id: "threads", label: "Threads post", limit: 500 },
  { id: "bluesky", label: "Bluesky post", limit: 300 },
  { id: "mastodon", label: "Mastodon (default)", limit: 500 },
  { id: "instagram", label: "Instagram caption", limit: 2200, note: "Only ~125 characters show before “more”" },
  { id: "instagram-bio", label: "Instagram bio", limit: 150 },
  { id: "linkedin", label: "LinkedIn post", limit: 3000, note: "~210 characters show before “see more”" },
  { id: "linkedin-headline", label: "LinkedIn headline", limit: 220 },
  { id: "facebook", label: "Facebook post", limit: 63206 },
  { id: "tiktok", label: "TikTok caption", limit: 4000 },
  { id: "youtube-title", label: "YouTube title", limit: 100 },
  { id: "youtube-description", label: "YouTube description", limit: 5000 },
  { id: "pinterest", label: "Pinterest description", limit: 500 },
  { id: "meta-title", label: "SEO title tag", limit: 60, note: "Google truncates around 50–60 characters" },
  { id: "meta-description", label: "SEO meta description", limit: 160 },
  { id: "sms", label: "SMS (one segment)", limit: 160, note: "70 if the message contains non-GSM characters" },
];

const URL_RE = /https?:\/\/[^\s]+|(?:www\.)[^\s]+/gi;

const HASHTAG_RE = /(^|\s)(#[\p{L}\p{N}_]+)/gu;

export type CaptionOptions = {
  trimLines?: boolean;
  collapseSpaces?: boolean;
  hashtagsAtEnd?: boolean;
  keepBlankLines?: boolean;
  separator?: "dots" | "none";
};

export function formatCaption(input: string, opts: CaptionOptions = {}): string {
  let lines = input.replace(/\r\n?/g, "\n").split("\n");
  if (opts.trimLines) lines = lines.map((line) => line.trim());
  if (opts.collapseSpaces) lines = lines.map((line) => line.replace(/[ \t]{2,}/g, " "));

  let tags: string[] = [];
  if (opts.hashtagsAtEnd) {
    lines = lines.map((line) => line.replace(HASHTAG_RE, (_m, lead: string, tag: string) => (tags.push(tag), lead)).trimEnd());
    tags = [...new Set(tags)];
  }

  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();

  lines = lines.filter((line, i) => line.trim() || (i > 0 && Boolean(lines[i - 1].trim())));
  if (opts.keepBlankLines) lines = lines.map((line) => (line.trim() ? line : "⠀"));

  let out = lines.join("\n");
  if (tags.length) out += (opts.separator === "dots" ? "\n⠀\n.\n.\n.\n" : "\n\n") + tags.join(" ");
  return out;
}

export type HashtagOptions = {
  style?: "camel" | "lower" | "keep";
  max?: number;
  sort?: boolean;
};

export function formatHashtags(input: string, opts: HashtagOptions = {}): { tags: string[]; dropped: number } {
  const max = opts.max ?? 30;
  const raw = input
    .split(/[\n,]+|(?=#)/)
    .map((part) => part.replace(/^#+/, "").trim())
    .filter(Boolean);

  const seen = new Set<string>();
  let tags: string[] = [];
  for (const entry of raw) {
    const words = entry.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
    if (!words.length) continue;
    const tag =
      opts.style === "camel"
        ? words.map((w, i) => (i === 0 && words.length === 1 ? w : w[0].toUpperCase() + w.slice(1))).join("")
        : opts.style === "lower"
          ? words.join("").toLowerCase()
          : words.join("");
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    tags.push(`#${tag}`);
  }

  if (opts.sort) tags = tags.sort((a, b) => a.localeCompare(b));
  const dropped = Math.max(0, tags.length - max);
  return { tags: tags.slice(0, max), dropped };
}

export function lengthFor(platform: PlatformLimit, text: string): number {
  if (platform.weighted) {
    let count = 0;
    const rest = text.replace(URL_RE, () => {
      count += 23;
      return "";
    });
    const graphemes =
      typeof Intl !== "undefined" && "Segmenter" in Intl
        ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(rest), (s) => s.segment)
        : Array.from(rest);
    for (const g of graphemes) {
      const cp = g.codePointAt(0) ?? 0;
      const single = (cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247)) && g.length <= 2;
      count += single ? 1 : 2;
    }
    return count;
  }

  if (platform.id === "sms") {
    const gsm = /^[\n\r -~£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/;
    return gsm.test(text) ? text.length : Math.ceil((160 * Array.from(text).length) / 70);
  }

  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    let count = 0;
    for (const _ of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)) count++;
    return count;
  }
  return Array.from(text).length;
}
