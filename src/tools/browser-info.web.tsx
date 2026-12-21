"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { parseUserAgent } from "@/lib/dev/ua";
import { formatBytes } from "@/lib/files/helpers";

interface BrowserReport {
  groups: Array<{ title: string; items: Array<[string, string]> }>;
  features: Array<[string, boolean]>;
}

async function gatherBrowserInfo(): Promise<BrowserReport> {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    userAgentData?: { platform?: string };
    connection?: { effectiveType?: string; saveData?: boolean };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };

  let gpu = "Unavailable";
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") ?? c.getContext("webgl");
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    }
  } catch {
    // ignore
  }

  const storage = await nav.storage?.estimate?.().catch(() => undefined);
  const probeEncode = async (mime: string) => {
    const c = document.createElement("canvas");
    c.width = c.height = 2;
    return new Promise<boolean>((resolve) => c.toBlob((blob) => resolve(Boolean(blob && blob.type === mime)), mime));
  };
  const [webpOk, avifOk] = await Promise.all([probeEncode("image/webp"), probeEncode("image/avif")]);
  const ua = parseUserAgent(nav.userAgent);
  const battery = await nav.getBattery?.().catch(() => undefined);

  return {
    groups: [
      {
        title: "Browser",
        items: [
          ["Browser", `${ua.browser.name}${ua.browser.version ? ` ${ua.browser.version}` : ""}`],
          ["Engine", ua.engine.name || "Unknown"],
          ["Operating system", `${ua.os.name}${ua.os.version ? ` ${ua.os.version}` : ""}`],
          ["Device", ua.device],
          ["Platform", nav.userAgentData?.platform || nav.platform || "Unknown"],
          ["Battery", battery ? `${Math.round(100 * battery.level)}%${battery.charging ? ", charging" : ""}` : "Not available in this browser"],
        ],
      },
      {
        title: "Screen",
        items: [
          ["Screen", `${screen.width} × ${screen.height}`],
          ["Window", `${innerWidth} × ${innerHeight}`],
          ["Device pixel ratio", String(devicePixelRatio)],
          ["Color depth", `${screen.colorDepth}-bit`],
          ["Color scheme", matchMedia("(prefers-color-scheme: dark)").matches ? "Dark" : "Light"],
          ["Reduced motion", matchMedia("(prefers-reduced-motion: reduce)").matches ? "Yes" : "No"],
          ["Pointer", matchMedia("(pointer: coarse)").matches ? "Touch (coarse)" : "Mouse / trackpad (fine)"],
          ["HDR display", matchMedia("(dynamic-range: high)").matches ? "Yes" : "No"],
        ],
      },
      {
        title: "System",
        items: [
          ["Language", nav.languages?.join(", ") || nav.language],
          ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone],
          ["CPU threads", String(nav.hardwareConcurrency ?? "Unknown")],
          ["Memory (approx.)", nav.deviceMemory ? `${nav.deviceMemory} GB or more` : "Not reported"],
          ["GPU", gpu],
          ["Storage quota", storage?.quota ? `${formatBytes(storage.usage ?? 0)} used of ${formatBytes(storage.quota)}` : "Unknown"],
          ["Connection", nav.connection?.effectiveType ? `${nav.connection.effectiveType}${nav.connection.saveData ? ", data saver" : ""}` : "Not reported"],
          ["Online", nav.onLine ? "Yes" : "No"],
          ["Cookies enabled", nav.cookieEnabled ? "Yes" : "No"],
        ],
      },
    ],
    features: [
      ["Web Workers", typeof Worker !== "undefined"],
      ["OffscreenCanvas", typeof OffscreenCanvas !== "undefined"],
      ["WebAssembly", typeof WebAssembly !== "undefined"],
      ["WebGL 2", Boolean(document.createElement("canvas").getContext("webgl2"))],
      ["WebGPU", "gpu" in nav],
      ["Web Crypto", Boolean(crypto?.subtle)],
      ["IndexedDB", typeof indexedDB !== "undefined"],
      ["Service Worker", "serviceWorker" in nav],
      ["File System Access", "showOpenFilePicker" in window],
      ["Clipboard (async)", Boolean(nav.clipboard?.write)],
      ["Web Share", "share" in nav],
      ["WebCodecs", (window as unknown as { VideoEncoder?: unknown }).VideoEncoder !== undefined],
      ["Compression Streams", typeof CompressionStream !== "undefined"],
      ["View Transitions", "startViewTransition" in document],
      ["WebP encoding", webpOk],
      ["AVIF encoding", avifOk],
    ],
  };
}

export default function BrowserInfoTool() {
  const [report, setReport] = useState<BrowserReport | null>(null);

  useEffect(() => {
    void gatherBrowserInfo().then(setReport);
  }, []);

  useToolStatus(
    report
      ? `${report.features.filter((f) => f[1]).length}/${report.features.length} features supported`
      : "Reading browser capabilities…",
  );

  const plainReport = report
    ? [
        ...report.groups.flatMap((g) => g.items.map(([k, v]) => `${k}: ${v}`)),
        ...report.features.map(([k, ok]) => `${k}: ${ok ? "yes" : "no"}`),
      ].join("\n")
    : "";

  return (
    <ToolPage wide>
      <div className="flex items-center">
        <p className="text-sm text-secondary">Read directly from this browser. Nothing is sent anywhere.</p>
        <span className="ml-auto">{report && <CopyButton text={plainReport} label="Copy report" />}</span>
      </div>
      {report && (
        <div className="grid gap-4 lg:grid-cols-3">
          {report.groups.map((group) => (
            <section key={group.title} className="card p-5">
              <h2 className="label mb-3">{group.title}</h2>
              <dl className="flex flex-col gap-2 text-sm">
                {group.items.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-secondary">{k}</dt>
                    <dd className="text-right font-mono break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section className="card p-5">
            <h2 className="label mb-3">Features</h2>
            <ul className="grid grid-cols-1 gap-1.5 text-sm">
              {report.features.map(([label, ok]) => (
                <li key={label} className="flex items-center gap-2">
                  {ok ? (
                    <Check className="size-4 text-success" aria-label="Supported" />
                  ) : (
                    <X className="size-4 text-danger" aria-label="Not supported" />
                  )}
                  {label}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ToolPage>
  );
}
