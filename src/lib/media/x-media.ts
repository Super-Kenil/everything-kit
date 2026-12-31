export interface ParsedXUrl {
  user: string;
  id: string;
  isShortLink: boolean;
}

export interface XMediaItem {
  id: string;
  url: string;
  thumb: string | null;
  type: "gif" | "video";
  width: number;
  height: number;
  duration: number;
}

export interface XPostMedia {
  id: string;
  author: string;
  text: string;
  source: "fxtwitter" | "vxtwitter";
  videos: XMediaItem[];
}

const ALLOWED_MEDIA_HOSTS = new Set(["video.twimg.com", "pbs.twimg.com"]);

const X_HOSTS = new Set([
  "x.com",
  "www.x.com",
  "mobile.x.com",
  "twitter.com",
  "www.twitter.com",
  "mobile.twitter.com",
  "fxtwitter.com",
  "www.fxtwitter.com",
  "vxtwitter.com",
  "www.vxtwitter.com",
  "fixupx.com",
  "fixvx.com",
]);

const SHORT_HOSTS = new Set(["t.co", "www.t.co"]);

function extractUrlCandidate(raw: string): string {
  const trimmed = (raw ?? "").trim();
  const match = trimmed.match(/https?:\/\/\S+/i);
  return (match ? match[0] : trimmed).replace(/[)\].,;'">]+$/, "");
}

export function parseXPostUrl(raw: string): ParsedXUrl | null {
  const candidate = extractUrlCandidate(raw);
  if (!candidate) return null;

  if (/^\d{10,22}$/.test(candidate)) {
    return { user: "i", id: candidate, isShortLink: false };
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (SHORT_HOSTS.has(host)) {
    return { user: "", id: "", isShortLink: true };
  }
  if (!X_HOSTS.has(host)) return null;

  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length >= 4 && parts[0] === "i" && parts[1] === "web" && (parts[2] === "status" || parts[2] === "statuses") && /^\d{10,22}$/.test(parts[3])) {
    return { user: "i", id: parts[3], isShortLink: false };
  }
  if (parts.length >= 3 && (parts[1] === "status" || parts[1] === "statuses") && /^\d{10,22}$/.test(parts[2])) {
    const user = /^[A-Za-z0-9_]{1,30}$/.test(parts[0]) ? parts[0] : "i";
    return { user, id: parts[2], isShortLink: false };
  }
  return null;
}

export function isAllowedTwimgUrl(raw: string | null | undefined): raw is string {
  if (!raw || typeof raw !== "string") return false;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && ALLOWED_MEDIA_HOSTS.has(url.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function pickMp4Url(item: Record<string, unknown>): string | null {
  const candidates: { url: string; bitrate: number }[] = [];

  const variants = Array.isArray(item.variants) ? item.variants : [];
  for (const v of variants) {
    if (!v || typeof v !== "object") continue;
    const rec = v as Record<string, unknown>;
    const type = String(rec.content_type ?? "").toLowerCase();
    const url = typeof rec.url === "string" ? rec.url : "";
    if ((type === "video/mp4" || /\.mp4(\?|$)/i.test(url)) && isAllowedTwimgUrl(url)) {
      candidates.push({ url, bitrate: typeof rec.bitrate === "number" ? rec.bitrate : 0 });
    }
  }

  const formats = Array.isArray(item.formats) ? item.formats : [];
  for (const f of formats) {
    if (!f || typeof f !== "object") continue;
    const rec = f as Record<string, unknown>;
    const container = String(rec.container ?? "").toLowerCase();
    const url = typeof rec.url === "string" ? rec.url : "";
    if ((container === "mp4" || /\.mp4(\?|$)/i.test(url)) && isAllowedTwimgUrl(url)) {
      candidates.push({ url, bitrate: typeof rec.bitrate === "number" ? rec.bitrate : 0 });
    }
  }

  if (candidates.length) {
    // Prefer the sharpest MP4 up to ~3 Mbps (typically 720p) to avoid pulling huge 1080p/4K files for GIF export.
    const withinBudget = candidates.filter((c) => c.bitrate <= 3_000_000);
    if (withinBudget.length) {
      withinBudget.sort((a, b) => b.bitrate - a.bitrate);
      return withinBudget[0].url;
    }
    candidates.sort((a, b) => a.bitrate - b.bitrate);
    return candidates[0].url;
  }

  const direct = typeof item.url === "string" ? item.url : "";
  if (isAllowedTwimgUrl(direct) && /\.mp4(\?|$)/i.test(direct)) return direct;
  return null;
}

export function extractMediaFromFxTwitter(payload: unknown): XPostMedia | null {
  if (!payload || typeof payload !== "object") return null;
  const tweet = (payload as { tweet?: unknown }).tweet;
  if (!tweet || typeof tweet !== "object") return null;
  const t = tweet as Record<string, unknown>;
  const media = t.media;
  if (!media || typeof media !== "object") return null;
  const m = media as Record<string, unknown>;
  const rawList = Array.isArray(m.videos) && m.videos.length ? m.videos : Array.isArray(m.all) ? m.all : [];

  const videos: XMediaItem[] = [];
  for (const entry of rawList) {
    if (!entry || typeof entry !== "object") continue;
    const rec = entry as Record<string, unknown>;
    const kind = String(rec.type ?? "").toLowerCase();
    if (kind !== "gif" && kind !== "video") continue;
    const url = pickMp4Url(rec);
    if (!url) continue;
    const thumb = typeof rec.thumbnail_url === "string" && isAllowedTwimgUrl(rec.thumbnail_url) ? rec.thumbnail_url : null;
    videos.push({
      id: typeof rec.id === "string" ? rec.id : String(videos.length + 1),
      url,
      thumb,
      type: kind === "gif" ? "gif" : "video",
      width: typeof rec.width === "number" && rec.width > 0 ? rec.width : 0,
      height: typeof rec.height === "number" && rec.height > 0 ? rec.height : 0,
      duration: typeof rec.duration === "number" && rec.duration > 0 ? rec.duration : 0,
    });
  }

  if (!videos.length) return null;
  const authorObj = t.author && typeof t.author === "object" ? (t.author as Record<string, unknown>) : null;
  return {
    id: typeof t.id === "string" ? t.id : "",
    author: typeof authorObj?.screen_name === "string" ? authorObj.screen_name : "",
    text: typeof t.text === "string" ? t.text : "",
    source: "fxtwitter",
    videos,
  };
}

export function extractMediaFromVxTwitter(payload: unknown): XPostMedia | null {
  if (!payload || typeof payload !== "object") return null;
  const rec = payload as Record<string, unknown>;
  const extended = Array.isArray(rec.media_extended) ? rec.media_extended : [];
  const videos: XMediaItem[] = [];

  for (const entry of extended) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Record<string, unknown>;
    const kind = String(item.type ?? "").toLowerCase();
    if (kind !== "gif" && kind !== "video") continue;
    const url = typeof item.url === "string" ? item.url : "";
    if (!isAllowedTwimgUrl(url) || !/\.mp4(\?|$)/i.test(url)) continue;
    const thumb = typeof item.thumbnail_url === "string" && isAllowedTwimgUrl(item.thumbnail_url) ? item.thumbnail_url : null;
    const size = item.size && typeof item.size === "object" ? (item.size as Record<string, unknown>) : null;
    const durationMs = typeof item.duration_millis === "number" && item.duration_millis > 0 ? item.duration_millis : 0;
    videos.push({
      id: typeof item.id_str === "string" ? item.id_str : String(videos.length + 1),
      url,
      thumb,
      type: kind === "gif" ? "gif" : "video",
      width: typeof size?.width === "number" && size.width > 0 ? size.width : 0,
      height: typeof size?.height === "number" && size.height > 0 ? size.height : 0,
      duration: durationMs / 1000,
    });
  }

  if (!videos.length) return null;
  return {
    id: typeof rec.conversationID === "string" ? rec.conversationID : "",
    author: typeof rec.user_screen_name === "string" ? rec.user_screen_name : "",
    text: typeof rec.text === "string" ? rec.text : "",
    source: "vxtwitter",
    videos,
  };
}

export class XMediaError extends Error {
  title: string;
  action: string;

  constructor(title: string, message: string, action: string) {
    super(message);
    this.name = "XMediaError";
    this.title = title;
    this.action = action;
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number, outerSignal?: AbortSignal): Promise<{ ok: boolean; status: number; json: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("Timed out", "TimeoutError")), timeoutMs);
  const onAbort = () => controller.abort(outerSignal?.reason);
  if (outerSignal) {
    if (outerSignal.aborted) {
      clearTimeout(timer);
      throw outerSignal.reason ?? new DOMException("Aborted", "AbortError");
    }
    outerSignal.addEventListener("abort", onAbort, { once: true });
  }
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      referrerPolicy: "no-referrer",
      headers: { Accept: "application/json" },
    });
    const json = await response.json().catch(() => null);
    return { ok: response.ok, status: response.status, json };
  } finally {
    clearTimeout(timer);
    outerSignal?.removeEventListener("abort", onAbort);
  }
}

export async function resolveXPostMedia(
  input: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<XPostMedia> {
  const parsed = parseXPostUrl(input);
  if (!parsed) {
    throw new XMediaError(
      "Not an X post link.",
      "Could not find a post ID in that link.",
      "Copy a full x.com or twitter.com post URL (or numeric post ID) and paste it here.",
    );
  }
  if (parsed.isShortLink) {
    throw new XMediaError(
      "Short t.co links aren't supported.",
      "Browsers usually block expanding t.co links directly because of CORS.",
      "Open the link in X first, copy the full x.com post URL, and paste it here.",
    );
  }

  const timeoutMs = opts?.timeoutMs ?? 12000;
  const path = `${encodeURIComponent(parsed.user)}/status/${encodeURIComponent(parsed.id)}`;

  let sawPostWithoutMedia = false;
  let sawNotFound = false;
  let sawNetworkError = false;

  const providers: Array<{ url: string; extract: (payload: unknown) => XPostMedia | null; hasTweet: (payload: unknown) => boolean }> = [
    {
      url: `https://api.fxtwitter.com/${path}`,
      extract: extractMediaFromFxTwitter,
      hasTweet: (p) => Boolean(p && typeof p === "object" && (p as { tweet?: unknown }).tweet),
    },
    {
      url: `https://api.vxtwitter.com/${path}`,
      extract: extractMediaFromVxTwitter,
      hasTweet: (p) => Boolean(p && typeof p === "object" && "hasMedia" in (p as Record<string, unknown>)),
    },
  ];

  for (const provider of providers) {
    try {
      const res = await fetchJsonWithTimeout(provider.url, timeoutMs, opts?.signal);
      if (res.ok && res.json) {
        const media = provider.extract(res.json);
        if (media) {
          return { ...media, id: media.id || parsed.id };
        }
        if (provider.hasTweet(res.json)) {
          sawPostWithoutMedia = true;
        }
      } else if (res.status === 404 || res.status === 401 || res.status === 403) {
        sawNotFound = true;
      } else {
        sawNetworkError = true;
      }
    } catch (error) {
      if ((error as { name?: string } | null)?.name === "AbortError") throw error;
      sawNetworkError = true;
    }
  }

  if (sawPostWithoutMedia) {
    throw new XMediaError(
      "No GIF or video in that post.",
      "The post loaded, but it does not contain a playable GIF or MP4 video.",
      "Try a public X post that includes a GIF or video.",
    );
  }
  if (sawNotFound && !sawNetworkError) {
    throw new XMediaError(
      "Post unavailable.",
      "That post looks private, deleted, or age-restricted.",
      "Check that the post is public and the link is correct.",
    );
  }
  throw new XMediaError(
    "Could not reach X lookup service.",
    "Both api.fxtwitter.com and api.vxtwitter.com failed or were blocked by CORS/network rules.",
    "Check your connection or try again in a moment.",
  );
}

export function pickGifPreset(durationSec: number, videoWidth: number, videoHeight: number, maxWidth: number) {
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 4;
  const length = Math.max(0.5, Math.min(15, safeDuration));
  let fps = length <= 6 ? 15 : length <= 10 ? 12 : 10;
  if (maxWidth <= 480) fps = Math.min(fps, 12);
  const scale = Math.min(1, maxWidth / Math.max(1, videoWidth), 1080 / Math.max(1, videoHeight));
  const width = Math.max(2, Math.round((videoWidth * scale) / 2) * 2);
  const height = Math.max(2, Math.round((videoHeight * scale) / 2) * 2);
  return { length, fps, width, height };
}
