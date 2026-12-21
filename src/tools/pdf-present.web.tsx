"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Maximize, Presentation, X } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { useHotkey } from "@/components/tool/kit/hooks";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { useSinglePdf } from "@/components/tool/pdf-kit";
import { renderPage } from "@/lib/pdf/render";

export default function PdfPresentTool({ initial }: { initial?: { files?: File[] } }) {
  const pdf = useSinglePdf(initial);
  const [slide, setSlide] = useState(0);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const total = pdf.pageCount;

  useEffect(() => {
    if (!pdf.doc) return;
    let alive = true;
    let url: string | null = null;
    const width = Math.min(2400, Math.round((window.screen.width || 1600) * (window.devicePixelRatio || 1)));
    pdf.doc.getPage(slide + 1).then(async (page) => {
      const canvas = await renderPage(page, { width, background: "#ffffff" });
      canvas.toBlob((blob) => {
        if (alive && blob) {
          url = URL.createObjectURL(blob);
          setImgUrl(url);
        }
      });
      if (slide + 1 < total) void pdf.doc!.getPage(slide + 2);
    });
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pdf.doc, slide, total]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const next = () => setSlide((s) => Math.min(total - 1, s + 1));
  const prev = () => setSlide((s) => Math.max(0, s - 1));

  useHotkey("arrowright", next, { enabled: total > 0 });
  useHotkey("arrowdown", next, { enabled: total > 0 });
  useHotkey("space", next, { enabled: total > 0 });
  useHotkey("arrowleft", prev, { enabled: total > 0 });
  useHotkey("arrowup", prev, { enabled: total > 0 });
  useHotkey("home", () => setSlide(0), { enabled: total > 0 });
  useHotkey("end", () => setSlide(total - 1), { enabled: total > 0 });
  useHotkey("f", () => void stageRef.current?.requestFullscreen?.(), { enabled: total > 0 });

  useToolStatus(total ? `Slide ${slide + 1} of ${total} · ← → to navigate · F for full screen` : "Open a PDF");

  if (!pdf.doc) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => files[0] && void pdf.open(files[0])}
          accept=".pdf,application/pdf"
          title="Drop slides (PDF)"
          hint="Present full screen with the keyboard. Exported Keynote, PowerPoint and Google Slides PDFs work great."
          icon={Presentation}
        />
        {pdf.error && <ErrorNotice error={pdf.error} />}
      </ToolPage>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => pdf.close()}>
          Close
        </Button>
        <Button variant="primary" icon={Maximize} onClick={() => void stageRef.current?.requestFullscreen?.()}>
          Full screen
        </Button>
      </ToolActions>
      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 items-center justify-center bg-[#111]"
        onClick={(e) =>
          e.clientX > e.currentTarget.getBoundingClientRect().left + e.currentTarget.clientWidth / 2 ? next() : prev()
        }
      >
        {imgUrl && (
          <img src={imgUrl} alt={`Slide ${slide + 1}`} className="max-h-full max-w-full object-contain" draggable={false} />
        )}
        <div
          className={`absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-md border border-border bg-background/95 px-2 py-1 text-foreground shadow-md backdrop-blur-xs transition-opacity ${
            fullscreen ? "opacity-0 hover:opacity-100" : ""
          }`}
          onClick={(e) => e.stopPropagation()}
        >
          <IconButton icon={ChevronLeft} label="Previous slide" disabled={slide === 0} onClick={prev} />
          <span className="font-mono text-sm font-black">
            {slide + 1} / {total}
          </span>
          <IconButton icon={ChevronRight} label="Next slide" disabled={slide >= total - 1} onClick={next} />
        </div>
      </div>
    </div>
  );
}
