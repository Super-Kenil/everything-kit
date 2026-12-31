import { afterEach, describe, expect, test } from "bun:test";
import {
  extractMediaFromFxTwitter,
  extractMediaFromVxTwitter,
  isAllowedTwimgUrl,
  parseXPostUrl,
  pickGifPreset,
  resolveXPostMedia,
  XMediaError,
} from "./x-media";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("parseXPostUrl", () => {
  test("parses standard x.com and twitter.com post URLs", () => {
    expect(parseXPostUrl("https://x.com/TheSaveGIF/status/2137172906665038140")).toEqual({
      user: "TheSaveGIF",
      id: "2137172906665038140",
      isShortLink: false,
    });
    expect(parseXPostUrl("https://mobile.twitter.com/jack/statuses/2000000000000000000?s=20")).toEqual({
      user: "jack",
      id: "2000000000000000000",
      isShortLink: false,
    });
    expect(parseXPostUrl("https://x.com/i/web/status/1234567890123456")).toEqual({
      user: "i",
      id: "1234567890123456",
      isShortLink: false,
    });
  });

  test("extracts URL from pasted surrounding text and supports bare post IDs", () => {
    expect(parseXPostUrl("Check this out: https://x.com/foo/status/123456789012345).")).toEqual({
      user: "foo",
      id: "123456789012345",
      isShortLink: false,
    });
    expect(parseXPostUrl("2137172906665038140")).toEqual({
      user: "i",
      id: "2137172906665038140",
      isShortLink: false,
    });
  });

  test("flags t.co short links and rejects unrelated URLs", () => {
    expect(parseXPostUrl("https://t.co/abc123")?.isShortLink).toBe(true);
    expect(parseXPostUrl("https://example.com/status/123456789012345")).toBeNull();
    expect(parseXPostUrl("hello world")).toBeNull();
  });
});

describe("isAllowedTwimgUrl", () => {
  test("allows only https video.twimg.com and pbs.twimg.com", () => {
    expect(isAllowedTwimgUrl("https://video.twimg.com/tweet_video/abc.mp4")).toBe(true);
    expect(isAllowedTwimgUrl("https://pbs.twimg.com/tweet_video_thumb/abc.jpg")).toBe(true);
    expect(isAllowedTwimgUrl("http://video.twimg.com/tweet_video/abc.mp4")).toBe(false);
    expect(isAllowedTwimgUrl("https://evil.example.com/video.mp4")).toBe(false);
  });
});

describe("extractors", () => {
  test("extracts fxtwitter video and picks sharpest MP4 within 3 Mbps budget", () => {
    const res = extractMediaFromFxTwitter({
      tweet: {
        id: "2137172906665038140",
        text: "demo",
        author: { screen_name: "TheSaveGIF" },
        media: {
          videos: [
            {
              id: "1",
              type: "video",
              width: 3840,
              height: 2160,
              duration: 5.2,
              thumbnail_url: "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg",
              variants: [
                { content_type: "application/x-mpegURL", url: "https://video.twimg.com/a.m3u8" },
                { content_type: "video/mp4", bitrate: 832000, url: "https://video.twimg.com/360p.mp4" },
                { content_type: "video/mp4", bitrate: 2176000, url: "https://video.twimg.com/720p.mp4" },
                { content_type: "video/mp4", bitrate: 25128000, url: "https://video.twimg.com/4k.mp4" },
              ],
            },
          ],
        },
      },
    });
    expect(res?.source).toBe("fxtwitter");
    expect(res?.author).toBe("TheSaveGIF");
    expect(res?.videos).toEqual([
      {
        id: "1",
        url: "https://video.twimg.com/720p.mp4",
        thumb: "https://pbs.twimg.com/ext_tw_video_thumb/1/pu/img/a.jpg",
        type: "video",
        width: 3840,
        height: 2160,
        duration: 5.2,
      },
    ]);
  });

  test("extracts vxtwitter GIF entries", () => {
    const res = extractMediaFromVxTwitter({
      conversationID: "2137172906665038140",
      text: "gif",
      media_extended: [
        {
          id_str: "99",
          type: "gif",
          url: "https://video.twimg.com/tweet_video/abc.mp4",
          thumbnail_url: "https://pbs.twimg.com/tweet_video_thumb/abc.jpg",
          size: { width: 480, height: 480 },
          duration_millis: 0,
        },
      ],
    });
    expect(res?.source).toBe("vxtwitter");
    expect(res?.videos[0]?.type).toBe("gif");
    expect(res?.videos[0]?.width).toBe(480);
  });
});

describe("resolveXPostMedia", () => {
  test("falls back to vxtwitter when fxtwitter fails", async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("api.fxtwitter.com")) throw new TypeError("Failed to fetch");
      return new Response(
        JSON.stringify({
          hasMedia: true,
          conversationID: "2137172906665038140",
          media_extended: [
            {
              id_str: "42",
              type: "gif",
              url: "https://video.twimg.com/tweet_video/x.mp4",
              thumbnail_url: "https://pbs.twimg.com/tweet_video_thumb/x.jpg",
              size: { width: 480, height: 480 },
            },
          ],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }) as typeof fetch;

    const result = await resolveXPostMedia("https://x.com/TheSaveGIF/status/2137172906665038140");
    expect(calls.length).toBe(2);
    expect(result.source).toBe("vxtwitter");
    expect(result.videos[0].url).toBe("https://video.twimg.com/tweet_video/x.mp4");
  });

  test("rejects short links and posts without media with XMediaError", async () => {
    await expect(resolveXPostMedia("https://t.co/short")).rejects.toBeInstanceOf(XMediaError);

    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ tweet: { id: "123456789012345", media: {} } }), { status: 200 })) as typeof fetch;
    await expect(resolveXPostMedia("https://x.com/user/status/123456789012345")).rejects.toThrow("GIF or MP4 video");
  });
});

describe("pickGifPreset", () => {
  test("chooses even dimensions, caps duration at 15s, and adapts fps", () => {
    expect(pickGifPreset(4, 961, 541, 720)).toEqual({ length: 4, fps: 15, width: 720, height: 406 });
    expect(pickGifPreset(30, 1280, 720, 480)).toEqual({ length: 15, fps: 10, width: 480, height: 270 });
    expect(pickGifPreset(5, 480, 480, 480)).toEqual({ length: 5, fps: 12, width: 480, height: 480 });
  });
});
