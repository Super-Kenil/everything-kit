"use client";

// TODO(pptx-to-pdf): Reintroduce PowerPoint-to-PDF later by building the PPTX
// rendering/preview layer in-house — do not add `pptx-preview` or another
// external library for this.

import { useRef, useState } from "react";
import { FileText, Printer, RotateCcw } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, ToolViewport, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { toast } from "@/components/tool/kit/toast";

const DOCX_SPEC = {
  label: "Word document",
  ext: ".docx",
  legacy: ".doc",
  app: "Word",
  accept: ".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  icon: FileText,
  unit: "page",
} as const;

const SYMBOL_MAP: Record<string, string> = {
  "\uf0b7": "•",
  "\uf0a7": "▪",
  "\uf0a8": "◦",
  "\uf06e": "■",
  "\uf06f": "□",
  "\uf071": "❑",
  "\uf076": "❖",
  "\uf0d8": "➢",
  "\uf0e0": "➔",
  "\uf0fc": "✓",
  "\uf0fb": "✗",
};

async function inlineBlobUrls(root: HTMLElement) {
  const blobToDataUrl = async (url: string) => {
    const blob = await (await fetch(url)).blob();
    return new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(blob);
    });
  };

  for (const c of Array.from(root.querySelectorAll("canvas"))) {
    const img = document.createElement("img");
    try {
      img.src = c.toDataURL("image/png");
    } catch {
      continue;
    }
    img.style.cssText = c.style.cssText;
    img.width = c.width;
    img.height = c.height;
    c.replaceWith(img);
  }

  for (const el of Array.from(root.querySelectorAll("img[src^='blob:'], image"))) {
    const attr = el.tagName.toLowerCase() === "img" ? "src" : el.hasAttribute("href") ? "href" : "xlink:href";
    const val = el.getAttribute(attr);
    if (val?.startsWith("blob:")) el.setAttribute(attr, await blobToDataUrl(val));
  }

  for (const el of Array.from(root.querySelectorAll("[style*='blob:']"))) {
    const style = el.getAttribute("style") ?? "";
    let updated = style;
    for (const m of style.matchAll(/url\(["']?(blob:[^"')]+)["']?\)/g)) {
      updated = updated.replace(m[1], await blobToDataUrl(m[1]));
    }
    el.setAttribute("style", updated);
  }
}

async function convertDocxBuffer(buffer: ArrayBuffer) {
  const stage = document.createElement("div");
  stage.style.cssText = "position:fixed;left:-100000px;top:0;width:1400px;background:#fff";
  document.body.append(stage);
  try {
    const { renderAsync } = await import("docx-preview");
    const styleBox = document.createElement("div");
    await renderAsync(buffer, stage, styleBox, {
      inWrapper: false,
      breakPages: true,
      useBase64URL: true,
      ignoreLastRenderedPageBreak: false,
      renderHeaders: true,
      renderFooters: true,
      renderFootnotes: true,
      renderEndnotes: true,
      renderComments: false,
      renderChanges: false,
      experimental: true,
    });
    const css = Array.from(styleBox.querySelectorAll("style"))
      .map((s) => s.textContent ?? "")
      .join("\n")
      .replace(/[\uf000-\uf0ff]/g, (ch) => SYMBOL_MAP[ch] ?? "•")
      .replace(/font-family:\s*"?(Symbol|Wingdings[^;"]*)"?\s*;/gi, "font-family: inherit;");
    const sections = stage.querySelectorAll<HTMLElement>("section.docx");
    const count = sections.length;
    const first = sections[0];
    const w = first?.style.width || "8.5in";
    const h = first?.style.minHeight || first?.style.height || "11in";
    const pageCss = `@page{size:${w} ${h};margin:0}
      section.docx{box-shadow:none!important;margin:0 auto!important;break-after:page;overflow:hidden}
      section.docx:last-of-type{break-after:auto}
      @media screen{html{background:#e9e6df}body{padding:16px}section.docx{margin:0 auto 16px!important;box-shadow:0 2px 12px rgba(0,0,0,.18)!important}}`;

    await inlineBlobUrls(stage);
    stage.querySelectorAll("script, iframe, object, embed, link, meta, base, form").forEach((el) => el.remove());
    for (const el of Array.from(stage.querySelectorAll("*"))) {
      for (const attr of [...el.attributes]) {
        if (/^on/i.test(attr.name)) {
          el.removeAttribute(attr.name);
        } else if (
          /^(src|srcset|href|xlink:href|poster|background)$/i.test(attr.name) &&
          !/^(data:|#)/i.test(attr.value) &&
          !(el.tagName === "A" && /^https?:|^mailto:/i.test(attr.value))
        ) {
          el.removeAttribute(attr.name);
        }
      }
    }

    return {
      body: stage.innerHTML,
      css: css.replace(/url\(["']?(?!data:)[^)"']+["']?\)/gi, "none") + "\n" + pageCss,
      count,
    };
  } finally {
    stage.remove();
  }
}

export default function WordToPdfTool() {
  const [rendered, setRendered] = useState<{ name: string; html: string; count: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const printFrameRef = useRef<HTMLIFrameElement>(null);

  useToolStatus(
    busy
      ? "Converting on this device…"
      : rendered
        ? `${rendered.name} · ${rendered.count} ${DOCX_SPEC.unit}${rendered.count === 1 ? "" : "s"} · rendered on this device`
        : null,
  );

  const handleFiles = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    const head = new Uint8Array(buffer.slice(0, 4));
    if (head[0] === 208 && head[1] === 207) {
      toast(
        `This is an old ${DOCX_SPEC.legacy} file. Open it in ${DOCX_SPEC.app}, Google Docs or LibreOffice and save it as ${DOCX_SPEC.ext} first.`,
        "error",
        7000,
      );
      return;
    }
    if (head[0] !== 80 || head[1] !== 75) {
      toast(`That doesn't look like a ${DOCX_SPEC.ext} file.`, "error");
      return;
    }
    setBusy(true);
    try {
      const res = await convertDocxBuffer(buffer);
      if (!res.count) throw new Error(`No ${DOCX_SPEC.unit}s found`);
      const stem = file.name.replace(/\.[^.]+$/, "");
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><title>${stem.replace(/</g, "&lt;")}</title><style>html,body{margin:0;background:#fff}${res.css}</style></head><body>${res.body}</body></html>`;
      setRendered({ name: file.name, html, count: res.count });
    } catch (err) {
      toast(
        `Couldn't read this ${DOCX_SPEC.label}${err instanceof Error && err.message ? `: ${err.message}` : ""}.`,
        "error",
        6000,
      );
    } finally {
      setBusy(false);
    }
  };

  if (!rendered) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <FileDropZone
          onFiles={(files) => void handleFiles(files)}
          accept={DOCX_SPEC.accept}
          title={busy ? "Converting…" : `Drop a ${DOCX_SPEC.label} (${DOCX_SPEC.ext})`}
          hint="Rendered on this device and saved as a PDF with selectable text. Nothing is uploaded."
          icon={DOCX_SPEC.icon}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => setRendered(null)}>
          New file
        </Button>
        <Button
          variant="primary"
          icon={Printer}
          onClick={() => {
            const frame = printFrameRef.current;
            if (!frame) return;
            frame.srcdoc = rendered.html;
            frame.onload = () => frame.contentWindow?.print();
          }}
        >
          Save as PDF
        </Button>
      </ToolActions>
      <ToolViewport className="gap-2 p-3">
        <p className="text-[13px] font-semibold">
          Click <b>Save as PDF</b>, then choose <b>Save as PDF</b> (or Microsoft Print to PDF) as the printer.
        </p>
        <iframe
          title={`${DOCX_SPEC.label} preview`}
          sandbox=""
          srcDoc={rendered.html}
          className="card min-h-[420px] w-full flex-1 bg-white p-0"
        />
      </ToolViewport>
      <iframe
        ref={printFrameRef}
        title="Print"
        aria-hidden="true"
        tabIndex={-1}
        className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0"
      />
    </>
  );
}
