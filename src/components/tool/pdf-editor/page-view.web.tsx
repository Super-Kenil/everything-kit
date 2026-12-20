"use client";

import { Fragment, memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { Link2, MessageSquare, X } from "lucide-react";
import { cn } from "@/components/tool/design-kit";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectItem, SelectList, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { lineTail, tailOffsets, type TextBox } from "@/lib/pdf/compare";
import {
  displayedSize,
  elementBounds,
  intersects,
  normalizeRect,
  translateElement,
  uid,
  viewToPage,
  type PdfEditorElement,
  type PdfEditorPage,
  type PdfEditorSettings,
} from "@/lib/pdf/editor-helpers";
import {
  ELEMENT_LABELS,
  FONT_CSS,
  createTextElement,
  measureTextWidth,
  placeCenterInPage,
  type EditorToolId,
  type FormWidget,
  type PageApi,
} from "./types";

type Rect = { x: number; y: number; w: number; h: number };
type TextEl = Extract<PdfEditorElement, { kind: "text" }>;

const toPx = (r: Rect, zoom: number): CSSProperties => ({
  left: r.x * zoom,
  top: r.y * zoom,
  width: Math.max(1, r.w * zoom),
  height: Math.max(1, r.h * zoom),
});

const PAGE_ROTATE_CSS: Record<number, (w: number, h: number) => string> = {
  0: () => "none",
  90: (_w, h) => `translate(${h}px, 0) rotate(90deg)`,
  180: (w, h) => `translate(${w}px, ${h}px) rotate(180deg)`,
  270: (w) => `translate(0, ${w}px) rotate(270deg)`,
};

export function measureTailXs(el: TextEl): number[] {
  const firstLine = el.text.split("\n")[0] ?? "";
  const headWidth =
    measureTextWidth(firstLine, el.font, el.bold, el.italic, el.size) +
    el.letterSpacing * Math.max(0, [...firstLine].length - 1);
  const tail = el.tail ?? [];
  return tailOffsets(headWidth, tail.map((t) => ({ gap: t.gap ?? 0 })), (idx) =>
    measureTextWidth(tail[idx].text, tail[idx].font, tail[idx].bold, tail[idx].italic, tail[idx].size),
  ).map((offset) => el.x + offset);
}

function TailPreview({ el, zoom }: { el: TextEl; zoom: number }) {
  if (!el.tail?.length) return null;
  const xs = measureTailXs(el);
  return (
    <Fragment>
      {el.tail.map((item, idx) => (
        <span
          key={idx}
          aria-hidden
          className="pointer-events-none absolute whitespace-pre"
          style={{
            left: xs[idx] * zoom,
            top: (el.y + item.dy) * zoom,
            fontSize: item.size * zoom,
            lineHeight: 1.15,
            fontFamily: FONT_CSS[item.font],
            fontWeight: item.bold ? 700 : 400,
            fontStyle: item.italic ? "italic" : "normal",
            color: item.color,
            opacity: el.opacity,
          }}
        >
          {item.text}
        </span>
      ))}
    </Fragment>
  );
}

function sampleBoxColors(canvas: HTMLCanvasElement | null, page: PdfEditorPage, box: Rect) {
  const fallback = { background: "#ffffff", text: "#000000" };
  const ctx = canvas?.getContext("2d", { willReadFrequently: true });
  if (!canvas || !ctx) return fallback;
  const sx = canvas.width / page.width;
  const sy = canvas.height / page.height;
  const x = Math.max(0, Math.floor(box.x * sx));
  const y = Math.max(0, Math.floor(box.y * sy));
  const w = Math.max(1, Math.min(canvas.width - x, Math.ceil(box.w * sx)));
  const h = Math.max(1, Math.min(canvas.height - y, Math.ceil(box.h * sy)));
  try {
    const data = ctx.getImageData(x, y, w, h).data;
    const hist = new Map<number, number>();
    for (let i = 0; i < data.length; i += 4) {
      const bucket = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      hist.set(bucket, (hist.get(bucket) ?? 0) + 1);
    }
    const topBucket = [...hist.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const bg: [number, number, number] = [
      ((topBucket >> 10) & 31) * 8 + 4,
      ((topBucket >> 5) & 31) * 8 + 4,
      (topBucket & 31) * 8 + 4,
    ];
    let bestDist = 0;
    let fg: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) {
      const dist = Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
      if (dist > bestDist) {
        bestDist = dist;
        fg = [data[i], data[i + 1], data[i + 2]];
      }
    }
    const hex = (rgb: [number, number, number]) =>
      `#${rgb.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
    return { background: hex(bg), text: bestDist > 60 ? hex(fg) : "#000000" };
  } catch {
    return fallback;
  }
}

function CropOverlay({ page, zoom }: { page: PdfEditorPage; zoom: number }) {
  const { top, right, bottom, left } = page.crop;
  if (!top && !right && !bottom && !left) return null;
  const cls = "absolute bg-[rgba(17,17,17,.45)] pointer-events-none";
  return (
    <Fragment>
      <div className={cls} style={{ left: 0, top: 0, width: page.width * zoom, height: top * zoom }} />
      <div className={cls} style={{ left: 0, bottom: 0, width: page.width * zoom, height: bottom * zoom }} />
      <div
        className={cls}
        style={{ left: 0, top: top * zoom, width: left * zoom, height: (page.height - top - bottom) * zoom }}
      />
      <div
        className={cls}
        style={{ right: 0, top: top * zoom, width: right * zoom, height: (page.height - top - bottom) * zoom }}
      />
      <div
        className="pointer-events-none absolute border-2 border-dashed border-[var(--cat)]"
        style={{
          left: left * zoom,
          top: top * zoom,
          width: (page.width - left - right) * zoom,
          height: (page.height - top - bottom) * zoom,
        }}
      />
    </Fragment>
  );
}

function VectorElement({
  el,
  zoom,
  interactive,
  onDown,
}: {
  el: PdfEditorElement;
  zoom: number;
  interactive: boolean;
  onDown: (e: ReactPointerEvent<SVGElement>) => void;
}) {
  const hitProps = interactive
    ? { onPointerDown: onDown, style: { pointerEvents: "stroke" as const, cursor: "move" } }
    : {};
  if (el.kind === "ink") {
    const pts = el.points.map(([x, y]) => `${x * zoom},${y * zoom}`).join(" ");
    return (
      <g style={{ mixBlendMode: el.highlighter ? "multiply" : undefined }}>
        <polyline
          points={pts}
          fill="none"
          stroke={el.color}
          strokeOpacity={el.opacity}
          strokeWidth={el.width * zoom}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={pts}
          fill="none"
          stroke="transparent"
          strokeWidth={Math.max(12, el.width * zoom)}
          {...hitProps}
        >
          <title>{ELEMENT_LABELS.ink}</title>
        </polyline>
      </g>
    );
  }
  if (el.kind !== "line" && el.kind !== "arrow") return null;
  const x1 = el.x * zoom;
  const y1 = el.y * zoom;
  const x2 = (el.x + el.w) * zoom;
  const y2 = (el.y + el.h) * zoom;
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.max(8, 4 * el.strokeWidth) * zoom;
  const arrowPath =
    el.kind === "arrow"
      ? [-1, 1]
          .map(
            (side) =>
              `M${x2},${y2} L${x2 - head * Math.cos(angle + 0.45 * side)},${y2 - head * Math.sin(angle + 0.45 * side)}`,
          )
          .join(" ")
      : "";
  return (
    <g opacity={el.opacity}>
      <path
        d={`M${x1},${y1} L${x2},${y2} ${arrowPath}`}
        stroke={el.stroke}
        strokeWidth={el.strokeWidth * zoom}
        strokeLinecap="round"
        fill="none"
      />
      <path d={`M${x1},${y1} L${x2},${y2}`} stroke="transparent" strokeWidth={14} {...hitProps}>
        <title>{ELEMENT_LABELS[el.kind]}</title>
      </path>
    </g>
  );
}

const textStyle = (el: TextEl, zoom: number): CSSProperties => ({
  fontFamily: FONT_CSS[el.font],
  fontSize: el.size * zoom,
  fontWeight: el.bold ? 700 : 400,
  fontStyle: el.italic ? "italic" : "normal",
  textDecoration: [el.underline && "underline", el.strike && "line-through"].filter(Boolean).join(" ") || "none",
  color: el.color,
  textAlign: el.align,
  lineHeight: el.lineHeight,
  letterSpacing: el.letterSpacing * zoom,
  background: el.cover ? "transparent" : (el.background ?? "transparent"),
  whiteSpace: el.replaces !== undefined ? "pre" : "pre-wrap",
  overflowWrap: "anywhere",
});

const BoxElement = memo(function BoxElement({
  el,
  zoom,
  interactive,
  editing,
  onDown,
  onDouble,
  api,
  pageId,
  assetUrl,
}: {
  el: PdfEditorElement;
  zoom: number;
  interactive: boolean;
  editing: boolean;
  onDown: (e: ReactPointerEvent<HTMLElement | SVGElement>) => void;
  onDouble: () => void;
  api: PageApi;
  pageId: string;
  assetUrl?: string;
}) {
  const baseStyle: CSSProperties = {
    ...toPx(el, zoom),
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    opacity: el.kind === "highlight" ? undefined : el.opacity,
    pointerEvents: interactive ? "auto" : "none",
    cursor: interactive ? "move" : undefined,
  };
  const focusProps = interactive
    ? {
        tabIndex: 0,
        onFocus: (e: React.FocusEvent<HTMLElement | SVGElement>) => {
          if (e.target === e.currentTarget) api.select(pageId, [el.id]);
        },
      }
    : {};

  switch (el.kind) {
    case "text": {
      const backdrop =
        el.cover && el.background ? (
          <Fragment>
            <div className="pointer-events-none absolute" style={{ ...toPx(el.cover, zoom), background: el.background }} />
            <TailPreview el={el} zoom={zoom} />
          </Fragment>
        ) : null;
      if (editing) {
        return (
          <Fragment>
            {backdrop}
            <Textarea
              autoFocus
              aria-label="Edit text"
              className="absolute min-h-0 resize-none overflow-hidden rounded-none border-0 bg-transparent p-0 shadow-none outline-2 outline-[var(--cat)] outline-dashed focus-visible:ring-0"
              rows={1}
              style={{ ...baseStyle, ...textStyle(el, zoom), cursor: "text", height: el.h * zoom }}
              value={el.text}
              onPointerDown={(e) => e.stopPropagation()}
              onChange={(e) => {
                const ta = e.currentTarget;
                const lines = ta.value.split("\n");
                let patch: Partial<TextEl>;
                if (el.replaces !== undefined) {
                  patch = {
                    text: ta.value,
                    w: Math.max(
                      el.cover?.w ?? 1,
                      ...lines.map(
                        (line) =>
                          measureTextWidth(line, el.font, el.bold, el.italic, el.size) +
                          el.letterSpacing * line.length +
                          4,
                      ),
                    ),
                    h: Math.max(el.cover?.h ?? el.h, lines.length * el.size * el.lineHeight),
                  };
                } else {
                  const prevHeight = ta.style.height;
                  ta.style.height = "0px";
                  const scrollH = ta.scrollHeight;
                  ta.style.height = prevHeight;
                  patch = { text: ta.value, h: Math.max(el.size * el.lineHeight, scrollH / zoom) };
                }
                api.dispatch({ type: "updateElement", page: pageId, id: el.id, patch }, `type:${el.id}`);
              }}
              onFocus={(e) =>
                e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)
              }
              onKeyDown={(e) => {
                if (e.key === "Escape") e.currentTarget.blur();
              }}
              onBlur={() => {
                api.setEditing(null);
                if (!el.text.trim() && !el.replaces) {
                  api.dispatch({ type: "deleteElements", page: pageId, ids: [el.id] });
                }
              }}
            />
          </Fragment>
        );
      }
      return (
        <Fragment>
          {backdrop}
          <div
            className="absolute overflow-visible"
            style={{ ...baseStyle, ...textStyle(el, zoom) }}
            onPointerDown={onDown}
            {...focusProps}
            onDoubleClick={onDouble}
            role="note"
            aria-label={`Text: ${el.text}`}
          >
            {el.text || <span className="text-[var(--ink-4)]">Type here</span>}
          </div>
        </Fragment>
      );
    }
    case "image":
      return (
        <div
          className="absolute"
          style={baseStyle}
          onPointerDown={onDown}
          {...focusProps}
          role="img"
          aria-label={el.signature ? "Signature" : "Image"}
        >
          {assetUrl ? (
            <img src={assetUrl} alt="" draggable={false} className="pointer-events-none size-full select-none" />
          ) : (
            <div className="size-full bg-[var(--surface-2)]" />
          )}
        </div>
      );
    case "rect":
    case "ellipse":
      return (
        <svg className="absolute overflow-visible" style={baseStyle} onPointerDown={onDown} {...focusProps} aria-label={ELEMENT_LABELS[el.kind]} role="img">
          {el.kind === "rect" ? (
            <rect
              x={0}
              y={0}
              width="100%"
              height="100%"
              fill={el.fill ?? "transparent"}
              stroke={el.stroke ?? "none"}
              strokeWidth={el.strokeWidth * zoom}
            />
          ) : (
            <ellipse
              cx="50%"
              cy="50%"
              rx="50%"
              ry="50%"
              fill={el.fill ?? "transparent"}
              stroke={el.stroke ?? "none"}
              strokeWidth={el.strokeWidth * zoom}
            />
          )}
        </svg>
      );
    case "highlight":
      return (
        <div
          className="absolute mix-blend-multiply"
          style={{ ...baseStyle, background: el.color, opacity: el.opacity }}
          onPointerDown={onDown}
          {...focusProps}
          aria-label="Highlight"
          role="img"
        />
      );
    case "underline":
    case "strike":
      return (
        <div className="absolute" style={baseStyle} onPointerDown={onDown} {...focusProps} aria-label={ELEMENT_LABELS[el.kind]} role="img">
          <div
            className="absolute inset-x-0"
            style={{
              top: el.kind === "underline" ? "100%" : "50%",
              height: Math.max(1, (el.h / 12) * zoom),
              background: el.color,
              transform: "translateY(-50%)",
            }}
          />
        </div>
      );
    case "note":
      return (
        <div
          className="absolute grid place-items-center rounded-sm border border-border"
          style={{ ...baseStyle, background: el.color }}
          onPointerDown={onDown}
          {...focusProps}
          title={el.text || "Comment"}
          role="note"
          aria-label={`Comment: ${el.text}`}
        >
          <MessageSquare className="size-3/5 text-ink" />
        </div>
      );
    case "link":
      return (
        <div
          className="absolute border-2 border-dashed border-[var(--anno-link)] bg-[var(--anno-link-soft)]"
          style={baseStyle}
          onPointerDown={onDown}
          {...focusProps}
          title={el.url}
          role="note"
          aria-label={`Link to ${el.url}`}
        >
          <Link2 className="absolute -top-2.5 -left-2.5 size-4 rounded-full bg-[var(--anno-link)] p-0.5 text-white" />
        </div>
      );
    default:
      return null;
  }
});

const HANDLES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type HandleId = (typeof HANDLES)[number];

const HANDLE_CSS: Record<HandleId, [string, string, string]> = {
  nw: ["0%", "0%", "nwse-resize"],
  n: ["50%", "0%", "ns-resize"],
  ne: ["100%", "0%", "nesw-resize"],
  e: ["100%", "50%", "ew-resize"],
  se: ["100%", "100%", "nwse-resize"],
  s: ["50%", "100%", "ns-resize"],
  sw: ["0%", "100%", "nesw-resize"],
  w: ["0%", "50%", "ew-resize"],
};

const HANDLE_X: Record<HandleId, number> = { nw: -1, n: 0, ne: 1, e: 1, se: 1, s: 0, sw: -1, w: -1 };
const HANDLE_Y: Record<HandleId, number> = { nw: -1, n: -1, ne: -1, e: 0, se: 1, s: 1, sw: 1, w: 0 };

function resizeBounds(
  box: { x: number; y: number; w: number; h: number; rotation: number },
  handle: HandleId,
  delta: { x: number; y: number },
  keepAspect: boolean,
  minSize = 4,
) {
  const rad = (-box.rotation * Math.PI) / 180;
  const lx = delta.x * Math.cos(rad) - delta.y * Math.sin(rad);
  const ly = delta.x * Math.sin(rad) + delta.y * Math.cos(rad);
  const hx = HANDLE_X[handle];
  const hy = HANDLE_Y[handle];
  let nextW = Math.max(minSize, box.w + hx * lx);
  let nextH = Math.max(minSize, box.h + hy * ly);
  if (keepAspect && box.w > 0 && box.h > 0) {
    const ratio = box.w / box.h;
    if (hx && hy) {
      if (Math.abs(lx) > Math.abs(ly)) nextH = nextW / ratio;
      else nextW = nextH * ratio;
    } else if (hx) nextH = nextW / ratio;
    else nextW = nextH * ratio;
  }
  const dw = nextW - box.w;
  const dh = nextH - box.h;
  const shiftX = (dw / 2) * hx;
  const shiftY = (dh / 2) * hy;
  const rotRad = (box.rotation * Math.PI) / 180;
  return {
    x: box.x + box.w / 2 + shiftX * Math.cos(rotRad) - shiftY * Math.sin(rotRad) - nextW / 2,
    y: box.y + box.h / 2 + shiftX * Math.sin(rotRad) + shiftY * Math.cos(rotRad) - nextH / 2,
    w: nextW,
    h: nextH,
  };
}

function SelectionHandles({
  el,
  zoom,
  handles,
  onHandle,
}: {
  el: PdfEditorElement;
  zoom: number;
  handles: boolean;
  onHandle: (e: ReactPointerEvent<HTMLDivElement>, which: HandleId | "rotate" | "p0" | "p1") => void;
}) {
  if (el.kind === "line" || el.kind === "arrow") {
    const pts: Array<["p0" | "p1", number, number]> = [
      ["p0", el.x, el.y],
      ["p1", el.x + el.w, el.y + el.h],
    ];
    return (
      <Fragment>
        {handles &&
          pts.map(([id, px, py]) => (
            <div
              key={id}
              role="presentation"
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border border-neutral-800 bg-[var(--cat)]"
              style={{ left: px * zoom, top: py * zoom }}
              onPointerDown={(e) => onHandle(e, id)}
            />
          ))}
      </Fragment>
    );
  }

  const bounds = elementBounds(el);
  const rotatable = el.kind === "text" || el.kind === "image" || el.kind === "rect" || el.kind === "ellipse";
  return (
    <div
      className="pointer-events-none absolute outline-2 outline-[var(--cat)] outline-dashed"
      style={{
        ...toPx(bounds, zoom),
        outlineOffset: 2,
        transform: el.kind !== "ink" && el.rotation ? `rotate(${el.rotation}deg)` : undefined,
      }}
    >
      {handles &&
        HANDLES.map((h) => (
          <div
            key={h}
            role="presentation"
            className="pointer-events-auto absolute size-2.5 -translate-x-1/2 -translate-y-1/2 border border-neutral-800 bg-white"
            style={{ left: HANDLE_CSS[h][0], top: HANDLE_CSS[h][1], cursor: HANDLE_CSS[h][2] }}
            onPointerDown={(e) => onHandle(e, h)}
          />
        ))}
      {handles && rotatable && (
        <div
          role="presentation"
          title="Rotate (Shift snaps to 15°)"
          className="pointer-events-auto absolute -top-6 left-1/2 size-3 -translate-x-1/2 cursor-grab rounded-full border border-neutral-800 bg-[var(--cat)]"
          onPointerDown={(e) => onHandle(e, "rotate")}
        />
      )}
    </div>
  );
}

function FormWidgetInput({
  widget,
  zoom,
  value,
  onChange,
}: {
  widget: FormWidget;
  zoom: number;
  value: string | boolean | string[];
  onChange: (next: string | boolean | string[]) => void;
}) {
  const style: CSSProperties = {
    ...toPx(widget, zoom),
    fontSize: Math.max(8, Math.min(0.62 * widget.h, 14)) * zoom,
  };
  const shared = {
    "aria-label": `Form field ${widget.name}`,
    disabled: widget.readOnly,
    onPointerDown: (e: ReactPointerEvent) => e.stopPropagation(),
    className:
      "absolute h-auto min-h-0 rounded-none border border-[#3b6cff] bg-[rgba(59,108,255,.08)] px-0.5 py-0 text-black shadow-none focus-visible:bg-white focus-visible:outline-2 focus-visible:outline-[#3b6cff] focus-visible:ring-0 dark:bg-[rgba(59,108,255,.08)] dark:text-black",
  };

  if (widget.type === "checkbox") {
    return (
      <Checkbox
        aria-label={`Form field ${widget.name}`}
        disabled={widget.readOnly}
        onPointerDown={(e) => e.stopPropagation()}
        className="absolute rounded-[2px] border border-[#3b6cff] bg-[rgba(59,108,255,.08)] text-white shadow-none focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#3b6cff] data-[checked]:border-[#3b6cff] data-[checked]:bg-[#3b6cff]"
        style={style}
        checked={value === true}
        onCheckedChange={(checked) => onChange(checked)}
      />
    );
  }
  if (widget.type === "radio") {
    return (
      <RadioGroup
        className="contents"
        name={`radio-${widget.name}`}
        aria-label={`Form field ${widget.name}`}
        disabled={widget.readOnly}
        value={value === undefined || value === false ? "__unset__" : String(value)}
        onValueChange={(next) => onChange(next ?? "")}
      >
        <Radio
          aria-label={`Form field ${widget.name}`}
          value={widget.exportValue ?? ""}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute rounded-full border border-[#3b6cff] bg-[rgba(59,108,255,.08)] shadow-none focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#3b6cff] data-[checked]:border-[#3b6cff]"
          style={style}
        />
      </RadioGroup>
    );
  }
  if (widget.type === "choice") {
    const options = widget.options ?? [];
    if (widget.multiSelect) {
      const selected = Array.isArray(value) ? value.map(String) : [];
      return (
        <Select
          multiple
          disabled={widget.readOnly}
          value={selected}
          onValueChange={(next) => onChange(next)}
        >
          <SelectTrigger
            aria-label={`Form field ${widget.name}`}
            onPointerDown={(e) => e.stopPropagation()}
            style={style}
            className={cn(shared.className, "px-1 text-xs")}
          >
            <SelectValue placeholder="" />
          </SelectTrigger>
          <SelectContent onPointerDown={(e) => e.stopPropagation()}>
            <SelectList>
              {options.map((opt) => (
                <SelectItem key={opt} value={opt}>
                  {opt}
                </SelectItem>
              ))}
            </SelectList>
          </SelectContent>
        </Select>
      );
    }
    const singleValue = typeof value === "string" && value.length > 0 ? value : null;
    return (
      <Select
        disabled={widget.readOnly}
        value={singleValue}
        onValueChange={(next) => onChange(next ?? "")}
      >
        <SelectTrigger
          aria-label={`Form field ${widget.name}`}
          onPointerDown={(e) => e.stopPropagation()}
          style={style}
          className={cn(shared.className, "px-1 text-xs")}
        >
          <SelectValue placeholder="" />
        </SelectTrigger>
        <SelectContent onPointerDown={(e) => e.stopPropagation()}>
          <SelectList>
            <SelectItem value="">(None)</SelectItem>
            {options.map((opt) => (
              <SelectItem key={opt} value={opt}>
                {opt}
              </SelectItem>
            ))}
          </SelectList>
        </SelectContent>
      </Select>
    );
  }
  if (widget.multiline) {
    return (
      <Textarea
        {...shared}
        style={{ ...style, resize: "none" }}
        value={String(value ?? "")}
        onValueChange={(next) => onChange(next)}
      />
    );
  }
  return (
    <Input
      {...shared}
      style={style}
      value={String(value ?? "")}
      onValueChange={(next) => onChange(next)}
    />
  );
}

function DecorationsPreview({
  settings,
  number,
  total,
  zoom,
}: {
  settings: PdfEditorSettings;
  number: number;
  total: number;
  zoom: number;
}) {
  const format = (tpl: string, n: number, tot: number) =>
    tpl.replaceAll("{n}", String(n)).replaceAll("{total}", String(tot));

  const renderBand = (
    band: { text: string; align: "left" | "center" | "right"; size: number; color: string },
    top: boolean,
    label: string,
    key: string,
  ) => (
    <div
      key={key}
      className="pointer-events-none absolute whitespace-pre"
      style={{
        [top ? "top" : "bottom"]: (top ? 28 : 28 - 0.2 * band.size) * zoom,
        left: 28 * zoom,
        right: 28 * zoom,
        textAlign: band.align,
        fontSize: band.size * zoom,
        color: band.color,
        fontFamily: FONT_CSS.helvetica,
        lineHeight: 1,
      }}
    >
      {label}
    </div>
  );

  return (
    <Fragment>
      {settings.header.enabled &&
        settings.header.text &&
        renderBand(settings.header, true, format(settings.header.text, number, total), "h")}
      {settings.footer.enabled &&
        settings.footer.text &&
        renderBand(settings.footer, false, format(settings.footer.text, number, total), "f")}
      {settings.pageNumbers.enabled &&
        renderBand(
          settings.pageNumbers,
          settings.pageNumbers.position === "top",
          format(
            settings.pageNumbers.text,
            number + settings.pageNumbers.start - 1,
            total + settings.pageNumbers.start - 1,
          ),
          "n",
        )}
      {settings.watermark.enabled && settings.watermark.text && (
        <div
          className="pointer-events-none absolute top-1/2 left-1/2 font-bold whitespace-pre"
          style={{
            transform: `translate(-50%, -50%) rotate(${-settings.watermark.angle}deg)`,
            fontSize: settings.watermark.size * zoom,
            color: settings.watermark.color,
            opacity: settings.watermark.opacity,
            fontFamily: FONT_CSS.helvetica,
            lineHeight: 1,
          }}
        >
          {settings.watermark.text}
        </div>
      )}
      {settings.border.enabled && (
        <div
          className="pointer-events-none absolute"
          style={{
            inset: settings.border.inset * zoom,
            border: `${settings.border.width * zoom}px solid ${settings.border.color}`,
          }}
        />
      )}
      {settings.background && (
        <div className="pointer-events-none absolute inset-0 mix-blend-multiply" style={{ background: settings.background }} />
      )}
      {settings.margins > 0 && (
        <div
          className="pointer-events-none absolute -inset-[3px] outline-2 outline-dashed outline-[var(--ink-3)]"
          title={`${settings.margins} pt margin added on export`}
          style={{ outlineOffset: settings.margins * zoom }}
        />
      )}
    </Fragment>
  );
}

type GestureState =
  | { kind: "draw"; tool: EditorToolId; start: { x: number; y: number }; current: { x: number; y: number } }
  | { kind: "ink"; points: Array<[number, number]>; highlighter: boolean }
  | { kind: "marquee"; start: { x: number; y: number }; current: { x: number; y: number }; additive: boolean }
  | { kind: "redact"; start: { x: number; y: number }; current: { x: number; y: number } }
  | { kind: "move"; start: { x: number; y: number }; originals: PdfEditorElement[]; key: string }
  | { kind: "resize"; start: { x: number; y: number }; original: PdfEditorElement; handle: HandleId; key: string }
  | { kind: "rotate"; original: PdfEditorElement; key: string }
  | { kind: "endpoint"; original: PdfEditorElement; end: 0 | 1; key: string }
  | { kind: "erase"; key: string };

function distToSegment(pt: { x: number; y: number }, points: Array<[number, number]>) {
  let min = Infinity;
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i];
    const [bx, by] = points[Math.min(i + 1, points.length - 1)];
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq ? Math.max(0, Math.min(1, ((pt.x - ax) * dx + (pt.y - ay) * dy) / lenSq)) : 0;
    min = Math.min(min, Math.hypot(pt.x - (ax + t * dx), pt.y - (ay + t * dy)));
  }
  return min;
}

let gestureSeq = 0;

export const PdfEditorPageView = memo(function PdfEditorPageView({
  page,
  number,
  total,
  zoom,
  pdf,
  tool,
  selected,
  editingId,
  hits,
  activeHit,
  widgets,
  forms,
  settings,
  api,
  root,
}: {
  page: PdfEditorPage;
  number: number;
  total: number;
  zoom: number;
  pdf: PDFDocumentProxy | null;
  tool: EditorToolId;
  selected: string[];
  editingId: string | null;
  hits?: Rect[];
  activeHit?: Rect | null;
  widgets?: FormWidget[];
  forms: Record<string, string | boolean | string[]>;
  settings: PdfEditorSettings;
  api: PageApi;
  root: HTMLElement | null;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<GestureState | null>(null);
  const [previewGesture, setPreviewGesture] = useState<GestureState | null>(null);
  const [visible, setVisible] = useState(false);
  const [textBoxes, setTextBoxes] = useState<TextBox[] | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);

  const disp = displayedSize(page);
  const baseW = page.width * zoom;
  const baseH = page.height * zoom;

  useEffect(() => {
    const el = outerRef.current;
    if (!el) return;
    const io1 = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      root,
      rootMargin: "900px 0px",
    });
    const io2 = new IntersectionObserver(
      ([entry]) => api.onVisible(page.id, entry.intersectionRatio),
      { root, threshold: [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1] },
    );
    io1.observe(el);
    io2.observe(el);
    return () => {
      io1.disconnect();
      io2.disconnect();
    };
  }, [root, page.id, api]);

  const source = page.source;
  useEffect(() => {
    if (!visible || !pdf || !source) return;
    let cancelled = false;
    let renderTask: { promise: Promise<void>; cancel: () => void } | null = null;
    const host = canvasHostRef.current;
    const timer = setTimeout(async () => {
      try {
        const pdfPage = await pdf.getPage(source.index + 1);
        if (cancelled || !host) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const vp1 = pdfPage.getViewport({ scale: 1, rotation: 0 });
        let scale = zoom * dpr;
        if (vp1.width * vp1.height * scale * scale > 16e6) {
          scale = Math.sqrt(16e6 / (vp1.width * vp1.height));
        }
        const vp = pdfPage.getViewport({ scale, rotation: 0 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
        canvas.setAttribute("aria-hidden", "true");
        renderTask = pdfPage.render({ canvas, viewport: vp, background: "#ffffff" });
        await renderTask.promise;
        if (cancelled) return;
        host.querySelectorAll("canvas").forEach((c) => {
          c.width = c.height = 0;
        });
        host.replaceChildren(canvas);
        setRenderFailed(false);
      } catch (err) {
        if ((err as Error)?.name !== "RenderingCancelledException" && !cancelled) setRenderFailed(true);
      }
    }, host?.firstChild ? 160 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      renderTask?.cancel();
    };
  }, [visible, pdf, source, zoom]);

  useEffect(() => {
    if (visible) return;
    const host = canvasHostRef.current;
    const timer = setTimeout(() => {
      host?.querySelectorAll("canvas").forEach((c) => {
        c.width = c.height = 0;
      });
      host?.replaceChildren();
    }, 2500);
    return () => clearTimeout(timer);
  }, [visible]);

  useEffect(() => {
    if (tool !== "edittext" || !visible) return;
    let active = true;
    void api.pageText(page).then((res) => {
      if (active) setTextBoxes(res?.boxes ?? []);
    });
    return () => {
      active = false;
    };
  }, [tool, visible, page, api]);

  const toViewPoint = (e: ReactPointerEvent) => {
    const r = outerRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom };
  };
  const toPagePoint = (e: ReactPointerEvent) => viewToPage(toViewPoint(e), page);

  const setGesture = (g: GestureState | null) => {
    gestureRef.current = g;
    setPreviewGesture(
      g && (g.kind === "draw" || g.kind === "ink" || g.kind === "marquee" || g.kind === "redact")
        ? { ...g }
        : null,
    );
  };
  const nextKey = (prefix: string) => `${prefix}:${++gestureSeq}`;

  const eraseAt = (pt: { x: number; y: number }, key: string) => {
    const hitIds = page.elements
      .filter(
        (el): el is Extract<PdfEditorElement, { kind: "ink" }> =>
          el.kind === "ink" && distToSegment(pt, el.points) <= el.width / 2 + 4 / zoom,
      )
      .map((el) => el.id);
    if (hitIds.length) api.dispatch({ type: "deleteElements", page: page.id, ids: hitIds }, key);
  };

  const finishGesture = () => {
    const g = gestureRef.current;
    setGesture(null);
    if (!g) return;
    const style = api.getStyle();
    if (g.kind === "draw") {
      const raw = { x: g.start.x, y: g.start.y, w: g.current.x - g.start.x, h: g.current.y - g.start.y };
      const norm = normalizeRect(raw);
      const tiny = norm.w < 3 && norm.h < 3;
      const base = { id: uid("el"), rotation: 0, opacity: style.opacity };
      let el: PdfEditorElement | null = null;
      if (g.tool === "rect" || g.tool === "ellipse") {
        el = {
          ...base,
          kind: g.tool,
          ...(tiny ? { x: g.start.x - 40, y: g.start.y - 30, w: 80, h: 60 } : norm),
          stroke: style.color,
          fill: style.fill,
          strokeWidth: style.strokeWidth,
        };
      } else if (g.tool === "line" || g.tool === "arrow") {
        el = {
          ...base,
          kind: g.tool,
          ...(tiny ? { x: g.start.x, y: g.start.y, w: 100, h: 0 } : raw),
          stroke: style.color,
          strokeWidth: style.strokeWidth,
        };
      } else if (g.tool === "highlight" || g.tool === "underline" || g.tool === "strike") {
        el = tiny
          ? null
          : {
              ...base,
              kind: g.tool,
              ...norm,
              color: g.tool === "highlight" ? style.highlight : style.color,
              opacity: g.tool === "highlight" ? 0.4 : 1,
            };
      } else if (g.tool === "link") {
        el = tiny ? null : { ...base, opacity: 1, kind: "link", ...norm, url: "https://" };
      }
      if (!el) return;
      api.dispatch({ type: "addElement", page: page.id, element: el });
      api.select(page.id, [el.id]);
      if (g.tool === "link" || g.tool === "rect" || g.tool === "ellipse") api.setTool("select");
    } else if (g.kind === "ink" && g.points.length > 1) {
      const minStep = 0.6 / zoom;
      const pts: Array<[number, number]> = [];
      for (const p of g.points) {
        const last = pts[pts.length - 1];
        if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) >= minStep) pts.push(p);
      }
      const tailPt = g.points[g.points.length - 1];
      if (tailPt && pts[pts.length - 1] !== tailPt) pts.push(tailPt);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      api.dispatch({
        type: "addElement",
        page: page.id,
        element: {
          id: uid("el"),
          kind: "ink",
          x: minX,
          y: minY,
          w: Math.max(...xs) - minX,
          h: Math.max(...ys) - minY,
          rotation: 0,
          opacity: g.highlighter ? 0.4 : style.opacity,
          points: pts,
          color: g.highlighter ? style.highlight : style.color,
          width: g.highlighter ? Math.max(10, 5 * style.strokeWidth) : style.strokeWidth,
          highlighter: g.highlighter,
        },
      });
    } else if (g.kind === "marquee") {
      const rect = normalizeRect({
        x: g.start.x,
        y: g.start.y,
        w: g.current.x - g.start.x,
        h: g.current.y - g.start.y,
      });
      if (rect.w < 2 && rect.h < 2) return;
      api.select(
        page.id,
        page.elements.filter((el) => intersects(elementBounds(el), rect)).map((el) => el.id),
        g.additive,
      );
    } else if (g.kind === "redact") {
      const rect = normalizeRect({
        x: g.start.x,
        y: g.start.y,
        w: g.current.x - g.start.x,
        h: g.current.y - g.start.y,
      });
      if (rect.w > 2 && rect.h > 2) api.dispatch({ type: "addRedaction", page: page.id, rect });
    }
  };

  const onElementDown = (e: ReactPointerEvent<HTMLElement | SVGElement>, el: PdfEditorElement) => {
    if (tool !== "select" || e.button !== 0 || editingId === el.id) return;
    e.stopPropagation();
    api.activate(page.id);
    const isSel = selected.includes(el.id);
    if (e.shiftKey) {
      api.select(page.id, isSel ? selected.filter((id) => id !== el.id) : [...selected, el.id]);
      return;
    }
    const ids = isSel ? [...selected] : [el.id];
    if (!isSel) api.select(page.id, ids);
    outerRef.current?.setPointerCapture(e.pointerId);
    gestureRef.current = {
      kind: "move",
      start: toPagePoint(e),
      originals: page.elements.filter((item) => ids.includes(item.id)),
      key: nextKey("move"),
    };
  };

  const singleSelected = selected.length === 1 ? page.elements.find((el) => el.id === selected[0]) : null;

  return (
    <div
      ref={outerRef}
      data-page={number}
      data-page-id={page.id}
      role="group"
      aria-label={`Page ${number}`}
      className="relative mx-auto shrink-0 border border-border bg-white shadow-[var(--sh)]"
      style={{
        width: disp.w * zoom,
        height: disp.h * zoom,
        cursor:
          tool === "select" || tool === "edittext"
            ? "default"
            : tool === "text"
              ? "text"
              : "crosshair",
        touchAction: tool === "select" ? "pan-x pan-y" : "none",
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        api.activate(page.id);
        const pt = toPagePoint(e);
        const style = api.getStyle();
        e.currentTarget.setPointerCapture(e.pointerId);
        switch (tool) {
          case "select":
            if (!e.shiftKey) api.select(page.id, []);
            setGesture({ kind: "marquee", start: pt, current: pt, additive: e.shiftKey });
            return;
          case "text": {
            const vp = toViewPoint(e);
            const draft = createTextElement({ x: 0, y: 0 }, style, (360 - page.rotation) % 360);
            const placed = {
              ...draft,
              ...placeCenterInPage(page, { x: vp.x, y: vp.y - 0.65 * style.fontSize }, draft.w, draft.h),
            };
            api.dispatch({ type: "addElement", page: page.id, element: placed });
            api.select(page.id, [placed.id]);
            api.setEditing(placed.id);
            api.setTool("select");
            return;
          }
          case "note": {
            const noteEl: PdfEditorElement = {
              id: uid("el"),
              kind: "note",
              x: pt.x - 10,
              y: pt.y - 10,
              w: 22,
              h: 22,
              rotation: 0,
              opacity: 1,
              text: "",
              color: "#ffd84d",
            };
            api.dispatch({ type: "addElement", page: page.id, element: noteEl });
            api.select(page.id, [noteEl.id]);
            api.setTool("select");
            return;
          }
          case "pen":
          case "highlighter":
            setGesture({ kind: "ink", points: [[pt.x, pt.y]], highlighter: tool === "highlighter" });
            return;
          case "eraser": {
            const key = nextKey("erase");
            eraseAt(pt, key);
            setGesture({ kind: "erase", key });
            return;
          }
          case "redact":
            setGesture({ kind: "redact", start: pt, current: pt });
            return;
          case "edittext":
            return;
          default:
            setGesture({ kind: "draw", tool, start: pt, current: pt });
        }
      }}
      onPointerMove={(e) => {
        const g = gestureRef.current;
        if (!g) return;
        const pt = toPagePoint(e);
        switch (g.kind) {
          case "move": {
            const dx = pt.x - g.start.x;
            const dy = pt.y - g.start.y;
            api.dispatch(
              {
                type: "batch",
                commands: g.originals.map((el) => ({
                  type: "replaceElement",
                  page: page.id,
                  element: translateElement(el, dx, dy),
                })),
              },
              g.key,
            );
            return;
          }
          case "resize": {
            const orig = g.original;
            const keepAspect = orig.kind === "image" ? !e.shiftKey : e.shiftKey;
            const bounds = resizeBounds(
              { ...elementBounds(orig), rotation: orig.kind === "ink" ? 0 : orig.rotation },
              g.handle,
              { x: pt.x - g.start.x, y: pt.y - g.start.y },
              keepAspect,
            );
            const nextEl: PdfEditorElement =
              orig.kind === "ink"
                ? {
                    ...orig,
                    ...bounds,
                    points: orig.points.map(([px, py]) => [
                      bounds.x + (px - orig.x) * (orig.w ? bounds.w / orig.w : 1),
                      bounds.y + (py - orig.y) * (orig.h ? bounds.h / orig.h : 1),
                    ]),
                  }
                : ({ ...orig, ...bounds } as PdfEditorElement);
            api.dispatch({ type: "replaceElement", page: page.id, element: nextEl }, g.key);
            return;
          }
          case "rotate": {
            const orig = g.original;
            const cx = orig.x + orig.w / 2;
            const cy = orig.y + orig.h / 2;
            let deg = (180 * Math.atan2(pt.y - cy, pt.x - cx)) / Math.PI + 90;
            if (e.shiftKey) deg = 15 * Math.round(deg / 15);
            api.dispatch(
              {
                type: "updateElement",
                page: page.id,
                id: orig.id,
                patch: { rotation: ((Math.round(deg) % 360) + 360) % 360 },
              },
              g.key,
            );
            return;
          }
          case "endpoint": {
            const orig = g.original;
            const patch =
              g.end === 0
                ? { x: pt.x, y: pt.y, w: orig.x + orig.w - pt.x, h: orig.y + orig.h - pt.y }
                : { w: pt.x - orig.x, h: pt.y - orig.y };
            api.dispatch({ type: "updateElement", page: page.id, id: orig.id, patch }, g.key);
            return;
          }
          case "ink":
            g.points.push([pt.x, pt.y]);
            setPreviewGesture({ ...g, points: [...g.points] });
            return;
          case "erase":
            eraseAt(pt, g.key);
            return;
          case "draw":
          case "marquee":
          case "redact":
            g.current = pt;
            setPreviewGesture({ ...g });
        }
      }}
      onPointerUp={finishGesture}
      onPointerCancel={finishGesture}
    >
      <div
        className="absolute top-0 left-0 origin-top-left [&_[tabindex='0']:focus-visible]:outline-[3px] [&_[tabindex='0']:focus-visible]:outline-offset-2 [&_[tabindex='0']:focus-visible]:outline-[var(--cat)] [&_[tabindex='0']:focus-visible]:outline-solid"
        style={{ width: baseW, height: baseH, transform: PAGE_ROTATE_CSS[page.rotation]?.(baseW, baseH) ?? "none" }}
      >
        <div ref={canvasHostRef} className="absolute inset-0" />
        {!pdf && page.source && (
          <div className="absolute inset-0 grid place-items-center text-xs text-[var(--ink-3)]">Loading…</div>
        )}
        {renderFailed && (
          <div className="absolute inset-x-0 top-1/2 text-center text-xs font-bold text-[var(--danger)]">
            This page could not be rendered.
          </div>
        )}
        <CropOverlay page={page} zoom={zoom} />

        {page.redactions.map((redaction, idx) =>
          redaction.fill ? (
            <div
              key={idx}
              className="absolute flex items-start justify-end"
              style={{
                ...toPx(redaction, zoom),
                background: redaction.fill,
                outline: "2px dashed var(--anno-redact)",
              }}
              title="Original text will be erased here on export"
            >
              {(tool === "select" || tool === "redact") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove redaction box"
                  className="m-0.5 grid size-5 place-items-center rounded-sm bg-surface p-0 text-ink hover:bg-surface"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => api.dispatch({ type: "removeRedaction", page: page.id, index: idx })}
                >
                  <X className="size-3" aria-hidden="true" />
                </Button>
              )}
            </div>
          ) : null,
        )}

        <svg className="pointer-events-none absolute inset-0 overflow-visible" width={baseW} height={baseH} aria-hidden>
          {page.elements.map((el) =>
            el.kind === "ink" || el.kind === "line" || el.kind === "arrow" ? (
              <VectorElement
                key={el.id}
                el={el}
                zoom={zoom}
                interactive={tool === "select"}
                onDown={(e) => onElementDown(e, el)}
              />
            ) : null,
          )}
          {previewGesture?.kind === "ink" && (
            <polyline
              points={previewGesture.points.map(([x, y]) => `${x * zoom},${y * zoom}`).join(" ")}
              fill="none"
              stroke={previewGesture.highlighter ? api.getStyle().highlight : api.getStyle().color}
              strokeOpacity={previewGesture.highlighter ? 0.4 : 1}
              strokeWidth={
                (previewGesture.highlighter
                  ? Math.max(10, 5 * api.getStyle().strokeWidth)
                  : api.getStyle().strokeWidth) * zoom
              }
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </svg>

        {page.elements.map((el) =>
          el.kind === "ink" || el.kind === "line" || el.kind === "arrow" ? null : (
            <BoxElement
              key={el.id}
              el={el}
              zoom={zoom}
              interactive={tool === "select"}
              editing={editingId === el.id}
              onDown={(e) => onElementDown(e, el)}
              onDouble={() => {
                if (el.kind === "text") api.setEditing(el.id);
              }}
              api={api}
              pageId={page.id}
              assetUrl={el.kind === "image" ? api.assetUrl(el.asset) : undefined}
            />
          ),
        )}

        {page.redactions.map((redaction, idx) =>
          redaction.fill ? null : (
            <div
              key={idx}
              className="absolute flex items-start justify-end"
              style={{
                ...toPx(redaction, zoom),
                background: "repeating-linear-gradient(45deg,var(--color-ink) 0 6px,var(--color-ink-2) 6px 12px)",
              }}
              title="Redaction: everything in this box is removed on export"
            >
              {(tool === "select" || tool === "redact") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label="Remove redaction box"
                  className="m-0.5 grid size-5 place-items-center rounded-sm bg-surface p-0 text-ink hover:bg-surface"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => api.dispatch({ type: "removeRedaction", page: page.id, index: idx })}
                >
                  <X className="size-3" aria-hidden="true" />
                </Button>
              )}
            </div>
          ),
        )}

        {hits?.map((hit, idx) => (
          <div
            key={idx}
            className="pointer-events-none absolute bg-[var(--anno-highlight)] outline outline-2 outline-[var(--anno-highlight-line)]"
            style={toPx(hit, zoom)}
          />
        ))}
        {activeHit && (
          <div
            className="pointer-events-none absolute bg-[var(--anno-highlight-active)] outline-[3px] outline-[var(--anno-highlight-active-line)] outline"
            style={toPx(activeHit, zoom)}
          />
        )}

        {widgets?.map((w, idx) => (
          <FormWidgetInput
            key={`${w.name}-${idx}`}
            widget={w}
            zoom={zoom}
            value={forms[w.name] ?? w.initial}
            onChange={(val) => api.dispatch({ type: "setFormValue", name: w.name, value: val }, `form:${w.name}`)}
          />
        ))}

        {tool === "edittext" && textBoxes && textBoxes.length === 0 && visible && (
          <div className="pointer-events-none absolute top-3 left-1/2 max-w-[90%] -translate-x-1/2 rounded-md border border-border bg-popover px-3 py-1.5 text-center text-xs font-medium text-popover-foreground shadow-md">
            No selectable text on this page. It may be a scanned image; use Add text and Redact instead.
          </div>
        )}

        {tool === "edittext" &&
          textBoxes?.map((box, idx) => (
            <Button
              key={idx}
              type="button"
              variant="ghost"
              size="icon"
              className="absolute block h-auto w-auto rounded-[2px] border-0 p-0 outline-1 outline-[var(--cat)] hover:bg-[color-mix(in_srgb,var(--cat)_25%,transparent)] hover:outline-2 focus-visible:outline-2 focus-visible:ring-0"
              style={toPx(box, zoom)}
              aria-label={`Edit text: ${box.str}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => {
                const canvasEl = canvasHostRef.current?.querySelector("canvas") ?? null;
                const colors = sampleBoxColors(canvasEl, page, box);
                const tail = lineTail(textBoxes ?? [], box);
                const allBoxes = [box, ...tail.map((item) => item.box)];
                const minX = Math.min(...allBoxes.map((b) => b.x)) - 1;
                const minY = Math.min(...allBoxes.map((b) => b.y)) - 1;
                const maxX = Math.max(...allBoxes.map((b) => b.x + b.w)) + 1;
                const maxY = Math.max(...allBoxes.map((b) => b.y + b.h)) + 1;
                const replacement = createTextElement({ x: box.x, y: box.y }, api.getStyle(), 0, {
                  cover: { x: minX, y: minY, w: maxX - minX, h: maxY - minY },
                  origW: box.w,
                  tail: tail.map(({ box: tBox, gap }) => ({
                    text: tBox.str,
                    gap,
                    dy: tBox.y - box.y,
                    size: tBox.size,
                    font: tBox.font,
                    bold: tBox.bold,
                    italic: tBox.italic,
                    color: sampleBoxColors(canvasEl, page, tBox).text,
                  })),
                  w: Math.max(box.w + 2, measureTextWidth(box.str, box.font, box.bold, box.italic, box.size) + 4),
                  h: box.h,
                  text: box.str,
                  font: box.font,
                  bold: box.bold,
                  italic: box.italic,
                  size: box.size,
                  color: colors.text,
                  lineHeight: 1.15,
                  background: colors.background,
                  replaces: box.str,
                });
                api.dispatch({ type: "addElement", page: page.id, element: replacement });
                api.select(page.id, [replacement.id]);
                api.setEditing(replacement.id);
                api.setTool("select");
              }}
            />
          ))}

        {selected.map((id) => {
          const el = page.elements.find((item) => item.id === id);
          if (!el || editingId === id) return null;
          return (
            <SelectionHandles
              key={id}
              el={el}
              zoom={zoom}
              handles={singleSelected?.id === id}
              onHandle={(e, which) => {
                e.stopPropagation();
                outerRef.current?.setPointerCapture(e.pointerId);
                if (which === "rotate") {
                  gestureRef.current = { kind: "rotate", original: el, key: nextKey("rotate") };
                } else if (which === "p0" || which === "p1") {
                  gestureRef.current = {
                    kind: "endpoint",
                    original: el,
                    end: which === "p0" ? 0 : 1,
                    key: nextKey("end"),
                  };
                } else {
                  gestureRef.current = {
                    kind: "resize",
                    start: toPagePoint(e),
                    original: el,
                    handle: which,
                    key: nextKey("resize"),
                  };
                }
              }}
            />
          );
        })}

        {previewGesture &&
          (previewGesture.kind === "draw" ||
            previewGesture.kind === "marquee" ||
            previewGesture.kind === "redact") && (
            <div
              className={cn(
                "pointer-events-none absolute",
                previewGesture.kind === "redact"
                  ? "bg-black/70"
                  : previewGesture.kind === "marquee"
                    ? "border border-dashed border-[var(--cat)] bg-[color-mix(in_srgb,var(--cat)_12%,transparent)]"
                    : "border-2 border-dashed border-[var(--ink)]",
              )}
              style={toPx(
                normalizeRect({
                  x: previewGesture.start.x,
                  y: previewGesture.start.y,
                  w: previewGesture.current.x - previewGesture.start.x,
                  h: previewGesture.current.y - previewGesture.start.y,
                }),
                zoom,
              )}
            />
          )}
      </div>

      <DecorationsPreview settings={settings} number={number} total={total} zoom={zoom} />
    </div>
  );
});
