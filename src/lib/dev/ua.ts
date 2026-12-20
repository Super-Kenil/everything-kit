const matchGroup = (s: string, re: RegExp) => s.match(re)?.[1] ?? "";

export function parseUserAgent(ua: string) {
  const bot = /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|headless/i.test(ua);
  let browser = { name: "Unknown", version: "" };

  for (const [name, re] of [
    ["Edge", /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ["Opera", /(?:OPR|Opera)\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Vivaldi", /Vivaldi\/([\d.]+)/],
    ["Brave", /Brave\/([\d.]+)/],
    ["Firefox", /(?:Firefox|FxiOS)\/([\d.]+)/],
    ["Chrome", /(?:Chrome|CriOS)\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
    ["Internet Explorer", /(?:MSIE |rv:)([\d.]+)\) like Gecko|MSIE ([\d.]+)/],
  ] as Array<[string, RegExp]>) {
    const m = ua.match(re);
    if (m) {
      browser = { name, version: m[1] ?? m[2] ?? "" };
      break;
    }
  }
  if (/HeadlessChrome\/([\d.]+)/.test(ua)) browser = { name: "Headless Chrome", version: matchGroup(ua, /HeadlessChrome\/([\d.]+)/) };

  let engine = { name: "Unknown", version: "" };
  if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) engine = { name: "Gecko", version: matchGroup(ua, /rv:([\d.]+)/) };
  else if (/AppleWebKit/.test(ua) && /(Chrome|CriOS|Edg|OPR)/.test(ua) && !/iPhone|iPad|iPod/.test(ua)) engine = { name: "Blink", version: matchGroup(ua, /(?:Chrome|CriOS)\/([\d.]+)/) };
  else if (/AppleWebKit/.test(ua)) engine = { name: "WebKit", version: matchGroup(ua, /AppleWebKit\/([\d.]+)/) };
  else if (/Trident/.test(ua)) engine = { name: "Trident", version: matchGroup(ua, /Trident\/([\d.]+)/) };

  let os = { name: "Unknown", version: "" };
  if (/Windows NT/.test(ua)) {
    const nt = matchGroup(ua, /Windows NT ([\d.]+)/);
    os = { name: "Windows", version: ({ "10.0": "10 / 11", "6.3": "8.1", "6.2": "8", "6.1": "7", "6.0": "Vista", "5.1": "XP" }[nt]) ?? nt };
  } else if (/iPhone|iPad|iPod/.test(ua)) {
    os = { name: /iPad/.test(ua) ? "iPadOS" : "iOS", version: matchGroup(ua, /OS ([\d_]+)/).replace(/_/g, ".") };
  } else if (/Android/.test(ua)) {
    os = { name: "Android", version: matchGroup(ua, /Android ([\d.]+)/) };
  } else if (/CrOS/.test(ua)) {
    os = { name: "ChromeOS", version: matchGroup(ua, /CrOS \S+ ([\d.]+)/) };
  } else if (/Mac OS X/.test(ua)) {
    os = { name: "macOS", version: matchGroup(ua, /Mac OS X ([\d_.]+)/).replace(/_/g, ".") };
  } else if (/Linux/.test(ua)) {
    os = { name: "Linux", version: "" };
  }

  let device = "Desktop";
  if (bot) device = "Bot";
  else if (/SmartTV|SMART-TV|AppleTV|GoogleTV|HbbTV|Tizen.+TV|webOS.+TV/i.test(ua)) device = "TV";
  else if (/iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = "Tablet";
  else if (/Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(ua)) device = "Mobile";
  else if (!ua.trim()) device = "Unknown";

  return { browser, engine, os, device, bot };
}
