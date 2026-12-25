"use client";

import {
  Fragment,
  memo,
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowRight,
  ArrowUpToLine,
  Bold,
  Circle,
  Copy,
  Eraser,
  FilePlus2,
  FileUp,
  Hand,
  Highlighter,
  Italic,
  Layers,
  Link2,
  MessageSquare,
  Minus,
  MousePointer2,
  PenTool,
  RotateCcw,
  RotateCw,
  ShieldAlert,
  ShieldOff,
  Square,
  Strikethrough,
  TextCursorInput,
  Trash2,
  Type,
  Underline,
} from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Notice } from "@/components/tool/kit/display";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { displayedSize, type PdfEditorElement, type PdfEditorPage, type PdfFontFamily } from "@/lib/pdf/editor-helpers";
import { ThumbnailCache } from "@/lib/pdf/render";
import { measureTailXs } from "./page-view";
import {
  ELEMENT_LABELS,
  measureTextWidth,
  type DispatchCommand,
  type EditorStyleState,
  type EditorToolId,
  type PdfDocumentEntry,
} from "./types";

const PT_TO_MM = 25.4 / 72;
const round1 = (n: number) => Math.round(10 * n) / 10;

const FONT_OPTIONS: Array<{ value: PdfFontFamily; label: string }> = [
  { value: "helvetica", label: "Helvetica (sans-serif)" },
  { value: "times", label: "Times (serif)" },
  { value: "courier", label: "Courier (monospace)" },
];

export const EDITOR_TOOLS: Array<{
  id: EditorToolId;
  label: string;
  icon: typeof MousePointer2;
  key?: string;
}> = [
  { id: "select", label: "Select and move", icon: MousePointer2, key: "v" },
  { id: "edittext", label: "Edit existing text", icon: TextCursorInput, key: "e" },
  { id: "text", label: "Add text", icon: Type, key: "t" },
  { id: "pen", label: "Pen", icon: PenTool, key: "p" },
  { id: "highlighter", label: "Highlighter pen", icon: Highlighter },
  { id: "eraser", label: "Eraser (removes strokes)", icon: Eraser },
  { id: "highlight", label: "Highlight area", icon: Hand, key: "h" },
  { id: "underline", label: "Underline", icon: Underline },
  { id: "strike", label: "Strikethrough", icon: Strikethrough },
  { id: "rect", label: "Rectangle", icon: Square, key: "r" },
  { id: "ellipse", label: "Ellipse", icon: Circle },
  { id: "line", label: "Line", icon: Minus },
  { id: "arrow", label: "Arrow", icon: ArrowRight },
  { id: "note", label: "Comment", icon: MessageSquare },
  { id: "link", label: "Link", icon: Link2 },
  { id: "redact", label: "Redact (removes content)", icon: ShieldOff, key: "x" },
];

export const toolDisplayName = (id: EditorToolId) =>
  EDITOR_TOOLS.find((t) => t.id === id)?.label.replace(/ \(.*\)$/, "") ?? id;

function TwoCol({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-2">{children}</div>;
}

function ToolStylePanel({
  tool,
  style,
  setStyle,
}: {
  tool: EditorToolId;
  style: EditorStyleState;
  setStyle: (patch: Partial<EditorStyleState>) => void;
}) {
  if (["select", "edittext", "eraser", "redact", "note", "link"].includes(tool)) return null;
  const isText = tool === "text";
  const isHighlight = tool === "highlight" || tool === "highlighter";
  return (
    <PanelSection title={`${toolDisplayName(tool)} settings`}>
      <div className="grid gap-3">
        {isHighlight ? (
          <ColorInput
            label="Highlight colour"
            value={style.highlight}
            onChange={(v) => setStyle({ highlight: v })}
          />
        ) : (
          <ColorInput label="Colour" value={style.color} onChange={(v) => setStyle({ color: v })} />
        )}
        {isText && (
          <TwoCol>
            <Field label="Font">
              {(id) => (
                <Select
                  id={id}
                  value={style.font}
                  onChange={(e) => setStyle({ font: e.currentTarget.value as PdfFontFamily })}
                >
                  {FONT_OPTIONS.map((f) => (
                    <option value={f.value} key={f.value}>
                      {f.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Size (pt)">
              {(id) => (
                <NumberInput
                  id={id}
                  value={style.fontSize}
                  min={4}
                  max={200}
                  onChange={(v) => setStyle({ fontSize: v })}
                />
              )}
            </Field>
          </TwoCol>
        )}
        {!isText && tool !== "highlight" && tool !== "underline" && tool !== "strike" && (
          <Slider
            label="Stroke width"
            value={style.strokeWidth}
            min={0.5}
            max={20}
            step={0.5}
            onChange={(v) => setStyle({ strokeWidth: v })}
            format={(v) => `${v} pt`}
          />
        )}
        {(tool === "rect" || tool === "ellipse") && (
          <Checkbox
            label="Fill with colour"
            checked={!!style.fill}
            onChange={(v) => setStyle({ fill: v ? style.color : null })}
          />
        )}
        {(tool === "rect" || tool === "ellipse") && style.fill && (
          <ColorInput label="Fill" value={style.fill} onChange={(v) => setStyle({ fill: v })} />
        )}
        {!isHighlight && !isText && (
          <Slider
            label="Opacity"
            value={Math.round(100 * style.opacity)}
            min={5}
            max={100}
            onChange={(v) => setStyle({ opacity: v / 100 })}
            format={(v) => `${v}%`}
          />
        )}
      </div>
    </PanelSection>
  );
}

function PagePanel({
  page,
  pageNumber,
  pageCount,
  dispatch,
  allPageIds,
}: {
  page: PdfEditorPage;
  pageNumber: number;
  pageCount: number;
  dispatch: DispatchCommand;
  allPageIds: string[];
}) {
  const crop = page.crop;
  const setCrop = (patch: Partial<typeof crop>, applyAll = false) =>
    dispatch(
      { type: "cropPage", ids: applyAll ? allPageIds : [page.id], crop: { ...crop, ...patch } },
      applyAll ? undefined : `crop:${page.id}`,
    );

  return (
    <PanelSection title={`Page ${pageNumber} of ${pageCount}`}>
      <div className="grid gap-3 text-sm">
        <p className="text-[var(--ink-2)]">
          {round1(page.width)} × {round1(page.height)} pt ({Math.round(page.width * PT_TO_MM)} ×{" "}
          {Math.round(page.height * PT_TO_MM)} mm)
          {page.source ? "" : " · inserted blank page"}
        </p>
        <div className="flex items-center gap-2">
          <span className="label">Rotation {page.rotation}°</span>
          <IconButton
            icon={RotateCcw}
            label="Rotate page left"
            variant="secondary"
            onClick={() => dispatch({ type: "rotatePages", ids: [page.id], by: -90 })}
          />
          <IconButton
            icon={RotateCw}
            label="Rotate page right"
            variant="secondary"
            onClick={() => dispatch({ type: "rotatePages", ids: [page.id], by: 90 })}
          />
        </div>
        <div>
          <div className="label mb-1">Crop (points trimmed from each edge)</div>
          <TwoCol>
            {(["top", "bottom", "left", "right"] as const).map((edge) => (
              <Field key={edge} label={edge[0].toUpperCase() + edge.slice(1)}>
                {(id) => (
                  <NumberInput
                    id={id}
                    value={round1(crop[edge])}
                    min={0}
                    max={Math.round((edge === "top" || edge === "bottom" ? page.height : page.width) / 2)}
                    onChange={(v) => setCrop({ [edge]: v })}
                  />
                )}
              </Field>
            ))}
          </TwoCol>
          <div className="mt-2 flex gap-2">
            <Button size="xs" variant="secondary" onClick={() => setCrop({}, true)}>
              Apply to all pages
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() =>
                dispatch({ type: "cropPage", ids: [page.id], crop: { top: 0, right: 0, bottom: 0, left: 0 } })
              }
            >
              Reset
            </Button>
          </div>
          <p className="mt-1 text-xs text-[var(--ink-3)]">
            Cropping sets the visible area (CropBox). Content outside it is hidden, not deleted; use Redact to remove it.
          </p>
        </div>
        {page.redactions.length > 0 && (
          <Notice tone="warning">
            {page.redactions.length} redaction{page.redactions.length > 1 ? "s" : ""} on this page. On export the page is flattened into an image, so its text can no longer be selected or searched.
          </Notice>
        )}
      </div>
    </PanelSection>
  );
}

function ElementWrapper({
  el,
  page,
  dispatch,
  onDuplicate,
  onDelete,
  children,
}: {
  el: PdfEditorElement;
  page: PdfEditorPage;
  dispatch: DispatchCommand;
  onDuplicate: () => void;
  onDelete: () => void;
  children?: ReactNode;
}) {
  const update = (patch: Partial<PdfEditorElement>, key: string) =>
    dispatch({ type: "updateElement", page: page.id, id: el.id, patch }, `insp:${el.id}:${key}`);
  const rotatable =
    (el.kind === "text" && el.replaces === undefined) ||
    el.kind === "image" ||
    el.kind === "rect" ||
    el.kind === "ellipse";
  const isSegment = el.kind === "line" || el.kind === "arrow";

  return (
    <PanelSection
      title={el.kind === "image" && el.signature ? "Signature" : ELEMENT_LABELS[el.kind]}
      actions={
        <div className="flex gap-1">
          <IconButton
            icon={ArrowUpToLine}
            label="Bring to front"
            size="xs"
            onClick={() => dispatch({ type: "zOrder", page: page.id, id: el.id, to: "front" })}
          />
          <IconButton
            icon={ArrowDownToLine}
            label="Send to back"
            size="xs"
            onClick={() => dispatch({ type: "zOrder", page: page.id, id: el.id, to: "back" })}
          />
          <IconButton icon={Copy} label="Duplicate" shortcut="mod+d" size="xs" onClick={onDuplicate} />
          <IconButton icon={Trash2} label="Delete" shortcut="Delete" size="xs" onClick={onDelete} />
        </div>
      }
    >
      <div className="grid gap-3">
        {children}
        {el.kind !== "ink" && (
          <TwoCol>
            <Field label="X (pt)">
              {(id) => <NumberInput id={id} value={round1(el.x)} onChange={(v) => update({ x: v }, "x")} />}
            </Field>
            <Field label="Y (pt)">
              {(id) => <NumberInput id={id} value={round1(el.y)} onChange={(v) => update({ y: v }, "y")} />}
            </Field>
            <Field label={isSegment ? "Δ X (pt)" : "Width (pt)"}>
              {(id) => (
                <NumberInput
                  id={id}
                  value={round1(el.w)}
                  min={isSegment ? undefined : 1}
                  onChange={(v) => update({ w: v }, "w")}
                />
              )}
            </Field>
            <Field label={isSegment ? "Δ Y (pt)" : "Height (pt)"}>
              {(id) => (
                <NumberInput
                  id={id}
                  value={round1(el.h)}
                  min={isSegment ? undefined : 1}
                  onChange={(v) => update({ h: v }, "h")}
                />
              )}
            </Field>
          </TwoCol>
        )}
        {rotatable && (
          <Slider
            label="Rotation"
            value={el.rotation}
            min={0}
            max={359}
            onChange={(v) => update({ rotation: v }, "rotation")}
            format={(v) => `${v}°`}
            defaultValue={0}
          />
        )}
        {el.kind !== "note" && el.kind !== "link" && (
          <Slider
            label="Opacity"
            value={Math.round(100 * el.opacity)}
            min={5}
            max={100}
            onChange={(v) => update({ opacity: v / 100 }, "opacity")}
            format={(v) => `${v}%`}
            defaultValue={100}
          />
        )}
      </div>
    </PanelSection>
  );
}

function TextProps({
  el,
  set,
}: {
  el: Extract<PdfEditorElement, { kind: "text" }>;
  set: (patch: Partial<PdfEditorElement>, key: string) => void;
}) {
  return (
    <Fragment>
      <Field label="Text">
        {(id) => (
          <Textarea id={id} rows={3} value={el.text} onChange={(e) => set({ text: e.currentTarget.value }, "text")} />
        )}
      </Field>
      <TwoCol>
        <Field label="Font">
          {(id) => (
            <Select
              id={id}
              value={el.font}
              onChange={(e) => set({ font: e.currentTarget.value as PdfFontFamily }, "font")}
            >
              {FONT_OPTIONS.map((f) => (
                <option value={f.value} key={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Size (pt)">
          {(id) => (
            <NumberInput
              id={id}
              value={el.size}
              min={4}
              max={300}
              step={0.5}
              onChange={(v) => set({ size: v }, "size")}
            />
          )}
        </Field>
      </TwoCol>
      <div className="flex flex-wrap items-center gap-1">
        <IconButton
          icon={Bold}
          label="Bold"
          shortcut="mod+b"
          active={el.bold}
          variant="secondary"
          onClick={() => set({ bold: !el.bold }, "b")}
        />
        <IconButton
          icon={Italic}
          label="Italic"
          shortcut="mod+i"
          active={el.italic}
          variant="secondary"
          onClick={() => set({ italic: !el.italic }, "i")}
        />
        <IconButton
          icon={Underline}
          label="Underline"
          shortcut="mod+u"
          active={el.underline}
          variant="secondary"
          onClick={() => set({ underline: !el.underline }, "u")}
        />
        <IconButton
          icon={Strikethrough}
          label="Strikethrough"
          active={el.strike}
          variant="secondary"
          onClick={() => set({ strike: !el.strike }, "s")}
        />
        <span className="mx-1 h-6 w-px bg-[var(--line-mid)]" />
        <IconButton
          icon={AlignLeft}
          label="Align left"
          active={el.align === "left"}
          onClick={() => set({ align: "left" }, "align")}
        />
        <IconButton
          icon={AlignCenter}
          label="Align centre"
          active={el.align === "center"}
          onClick={() => set({ align: "center" }, "align")}
        />
        <IconButton
          icon={AlignRight}
          label="Align right"
          active={el.align === "right"}
          onClick={() => set({ align: "right" }, "align")}
        />
      </div>
      <ColorInput label="Text colour" value={el.color} onChange={(v) => set({ color: v }, "color")} />
      <Slider
        label="Line spacing"
        value={el.lineHeight}
        min={0.8}
        max={3}
        step={0.05}
        onChange={(v) => set({ lineHeight: v }, "lh")}
        format={(v) => v.toFixed(2)}
        defaultValue={1.3}
      />
      <Slider
        label="Letter spacing"
        value={el.letterSpacing}
        min={-2}
        max={20}
        step={0.1}
        onChange={(v) => set({ letterSpacing: v }, "ls")}
        format={(v) => `${v.toFixed(1)} pt`}
        defaultValue={0}
      />
      <Checkbox
        label="Background box"
        checked={!!el.background}
        onChange={(v) => set({ background: v ? "#ffffff" : null }, "bg")}
      />
      {el.background && (
        <ColorInput label="Background colour" value={el.background} onChange={(v) => set({ background: v }, "bg")} />
      )}
    </Fragment>
  );
}

function ReplacedTextNotice({
  el,
  page,
  dispatch,
}: {
  el: Extract<PdfEditorElement, { kind: "text" }>;
  page: PdfEditorPage;
  dispatch: DispatchCommand;
}) {
  const box = el.cover ?? { x: el.x, y: el.y, w: el.w, h: el.h };
  const redactionIdx = page.redactions.findIndex(
    (r) => r.fill && Math.abs(r.x - box.x) < 0.5 && Math.abs(r.y - box.y) < 0.5 && Math.abs(r.w - box.w) < 0.5,
  );
  const tailRight = (() => {
    const xs = measureTailXs(el);
    const tail = el.tail ?? [];
    if (!tail.length) {
      return el.x + measureTextWidth(el.text.split("\n")[0] ?? "", el.font, el.bold, el.italic, el.size);
    }
    const last = tail[tail.length - 1];
    return xs[xs.length - 1] + measureTextWidth(last.text, last.font, last.bold, last.italic, last.size);
  })();

  return (
    <Notice tone={redactionIdx >= 0 ? "info" : "warning"}>
      <p>
        <strong>Visual replacement.</strong> The original text (“{el.replaces}”) is covered by a box in the page's background colour.{" "}
        {redactionIdx >= 0
          ? "It will also be erased from the file on export; this flattens the page into an image."
          : "It is still in the file and can be found by copying or searching."}
      </p>
      {!!el.tail?.length && (
        <p className="mt-1">
          The {el.tail.length === 1 ? "word" : `${el.tail.length} words`} after it on this line move with your text, so nothing overlaps.
        </p>
      )}
      {tailRight > page.width - 2 && (
        <p className="mt-1 font-bold">The line now runs past the edge of the page. Shorten the text or reduce the size.</p>
      )}
      {page.source && (
        <Button
          size="xs"
          variant="secondary"
          icon={Eraser}
          className="mt-2"
          onClick={() =>
            dispatch(
              redactionIdx >= 0
                ? { type: "removeRedaction", page: page.id, index: redactionIdx }
                : { type: "addRedaction", page: page.id, rect: { ...box, fill: el.background ?? "#ffffff" } },
            )
          }
        >
          {redactionIdx >= 0 ? "Keep the original text in the file" : "Also erase the original from the file"}
        </Button>
      )}
    </Notice>
  );
}

export function EditorInspector(props: {
  page: PdfEditorPage | null;
  pageNumber: number;
  pageCount: number;
  selected: PdfEditorElement[];
  tool: EditorToolId;
  style: EditorStyleState;
  setStyle: (patch: Partial<EditorStyleState>) => void;
  dispatch: DispatchCommand;
  onDuplicate: () => void;
  onDelete: () => void;
  onEveryPage: (el: PdfEditorElement) => void;
  allPageIds: string[];
  openDecorations: () => void;
  openProperties: () => void;
}) {
  const { selected, page, dispatch, onDuplicate, onDelete, onEveryPage } = props;

  if (selected.length > 1 && page) {
    return (
      <PanelSection title={`${selected.length} items selected`}>
        <div className="grid gap-3">
          <Slider
            label="Opacity"
            value={Math.round((selected[0]?.opacity ?? 1) * 100)}
            min={5}
            max={100}
            onChange={(v) =>
              dispatch(
                {
                  type: "batch",
                  commands: selected.map((el) => ({
                    type: "updateElement",
                    page: page.id,
                    id: el.id,
                    patch: { opacity: v / 100 },
                  })),
                },
                "insp:multi:opacity",
              )
            }
            format={(v) => `${v}%`}
          />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon={Copy} onClick={onDuplicate}>
              Duplicate
            </Button>
            <Button size="sm" variant="danger" icon={Trash2} onClick={onDelete}>
              Delete
            </Button>
          </div>
          <p className="text-xs text-[var(--ink-3)]">
            Drag any selected item to move them together. Arrow keys nudge by 1 pt (Shift: 10 pt).
          </p>
        </div>
      </PanelSection>
    );
  }

  const el = selected[0];
  if (el && page) {
    const set = (patch: Partial<PdfEditorElement>, key: string) =>
      dispatch({ type: "updateElement", page: page.id, id: el.id, patch }, `insp:${el.id}:${key}`);
    return (
      <ElementWrapper el={el} page={page} dispatch={dispatch} onDuplicate={onDuplicate} onDelete={onDelete}>
        {el.kind === "text" && (
          <>
            <TextProps el={el} set={set} />
            {el.replaces !== undefined && <ReplacedTextNotice el={el} page={page} dispatch={dispatch} />}
          </>
        )}
        {el.kind === "image" && el.signature && (
          <>
            <Notice tone="info">
              This is a visual electronic signature (an image). It is not a certificate-based digital signature.
            </Notice>
            <Button size="sm" variant="secondary" onClick={() => onEveryPage(el)}>
              Place on every page
            </Button>
          </>
        )}
        {(el.kind === "rect" || el.kind === "ellipse") && (
          <>
            <Checkbox
              label="Outline"
              checked={!!el.stroke}
              onChange={(v) => set({ stroke: v ? "#111111" : null }, "stroke")}
            />
            {el.stroke && (
              <>
                <ColorInput label="Outline colour" value={el.stroke} onChange={(v) => set({ stroke: v }, "stroke")} />
                <Slider
                  label="Outline width"
                  value={el.strokeWidth}
                  min={0.5}
                  max={20}
                  step={0.5}
                  onChange={(v) => set({ strokeWidth: v }, "sw")}
                  format={(v) => `${v} pt`}
                />
              </>
            )}
            <Checkbox label="Fill" checked={!!el.fill} onChange={(v) => set({ fill: v ? "#ffe14d" : null }, "fill")} />
            {el.fill && <ColorInput label="Fill colour" value={el.fill} onChange={(v) => set({ fill: v }, "fill")} />}
          </>
        )}
        {(el.kind === "line" || el.kind === "arrow") && (
          <>
            <SegmentedControl
              label="Line type"
              value={el.kind}
              onChange={(v) =>
                dispatch({ type: "replaceElement", page: page.id, element: { ...el, kind: v } })
              }
              options={[
                { value: "line", label: "Line" },
                { value: "arrow", label: "Arrow" },
              ]}
            />
            <ColorInput label="Colour" value={el.stroke} onChange={(v) => set({ stroke: v }, "stroke")} />
            <Slider
              label="Width"
              value={el.strokeWidth}
              min={0.5}
              max={20}
              step={0.5}
              onChange={(v) => set({ strokeWidth: v }, "sw")}
              format={(v) => `${v} pt`}
            />
          </>
        )}
        {el.kind === "ink" && (
          <>
            <ColorInput label="Colour" value={el.color} onChange={(v) => set({ color: v }, "color")} />
            <Slider
              label="Width"
              value={el.width}
              min={0.5}
              max={40}
              step={0.5}
              onChange={(v) => set({ width: v }, "width")}
              format={(v) => `${v} pt`}
            />
          </>
        )}
        {(el.kind === "highlight" || el.kind === "underline" || el.kind === "strike") && (
          <ColorInput label="Colour" value={el.color} onChange={(v) => set({ color: v }, "color")} />
        )}
        {el.kind === "note" && (
          <>
            <Field label="Comment">
              {(id) => (
                <Textarea
                  id={id}
                  rows={4}
                  value={el.text}
                  onChange={(e) => set({ text: e.currentTarget.value }, "text")}
                  placeholder="Write a comment"
                  autoFocus={!el.text}
                />
              )}
            </Field>
            <ColorInput label="Icon colour" value={el.color} onChange={(v) => set({ color: v }, "color")} />
            <p className="text-xs text-[var(--ink-3)]">
              Saved as a standard PDF comment (Text annotation) that other PDF readers show.
            </p>
          </>
        )}
        {el.kind === "link" && (
          <Field
            label="Link address"
            hint={
              /^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i.test(el.url)
                ? "Opens in the reader's browser when clicked in the saved PDF."
                : "Use an https://, http:// or mailto: address."
            }
          >
            {(id) => (
              <Input
                id={id}
                value={el.url}
                onChange={(e) => set({ url: e.currentTarget.value.trim() }, "url")}
                aria-invalid={!/^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i.test(el.url)}
                autoFocus={el.url === "https://"}
              />
            )}
          </Field>
        )}
      </ElementWrapper>
    );
  }

  return (
    <Fragment>
      <ToolStylePanel tool={props.tool} style={props.style} setStyle={props.setStyle} />
      {page && (
        <PagePanel
          page={page}
          pageNumber={props.pageNumber}
          pageCount={props.pageCount}
          dispatch={dispatch}
          allPageIds={props.allPageIds}
        />
      )}
      <PanelSection title="Document">
        <div className="grid gap-2">
          <Button size="sm" variant="secondary" icon={Layers} onClick={props.openDecorations}>
            Header, footer, page numbers…
          </Button>
          <Button size="sm" variant="secondary" onClick={props.openProperties}>
            Properties and metadata…
          </Button>
        </div>
      </PanelSection>
    </Fragment>
  );
}

export type MenuItemEntry =
  | "separator"
  | { label: string; shortcut?: string; checked?: boolean; disabled?: boolean; onSelect: () => void };

export function MenuDropdown({
  label,
  items,
  children,
}: {
  label: string;
  items: MenuItemEntry[];
  children?: ReactNode;
}) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <ShadcnButton
            variant="ghost"
            size="sm"
            className="h-8 px-2.5 text-[13px] font-medium data-[open]:bg-accent data-[open]:text-accent-foreground"
          />
        }
      >
        {children ?? label}
      </MenuTrigger>
      <MenuContent align="start" className="min-w-60">
        {items.map((item, idx) => {
          if (item === "separator") {
            return <MenuSeparator key={`sep-${idx}`} />;
          }
          if (item.checked !== undefined) {
            return (
              <MenuCheckboxItem
                key={item.label}
                value={item.label}
                checked={item.checked}
                disabled={item.disabled}
                onCheckedChange={() => item.onSelect()}
              >
                <span className="flex-1">{item.label}</span>
                {item.shortcut && (
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                    {item.shortcut}
                  </span>
                )}
              </MenuCheckboxItem>
            );
          }
          return (
            <MenuItem
              key={item.label}
              value={item.label}
              disabled={item.disabled}
              onSelect={() => item.onSelect()}
            >
              <span className="flex-1">{item.label}</span>
              {item.shortcut && (
                <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                  {item.shortcut}
                </span>
              )}
            </MenuItem>
          );
        })}
      </MenuContent>
    </Menu>
  );
}

const PageThumbCard = memo(function PageThumbCard({
  page,
  index,
  active,
  selected,
  doc,
  cache,
  onActivate,
  onDragStart,
  onDragEnd,
  onMove,
  onRotate,
  onDuplicate,
  onDelete,
  pages,
}: {
  page: PdfEditorPage;
  index: number;
  active: boolean;
  selected: boolean;
  doc?: PdfDocumentEntry;
  cache: ThumbnailCache;
  onActivate: (id: string, e: MouseEvent) => void;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  onMove: (ids: string[], to: number) => void;
  onRotate: (ids: string[], by: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (ids: string[]) => void;
  pages: PdfEditorPage[];
}) {
  const [url, setUrl] = useState<string | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const source = page.source;
  const relRot = source && doc ? (page.rotation - doc.source.pages[source.index].rotation + 360) % 360 : 0;

  useEffect(() => {
    if (!source || !doc) return;
    const key = `${source.doc}:${source.index}:${relRot}`;
    const hit = cache.get(key);
    if (hit) {
      setUrl(hit);
      return;
    }
    let alive = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          io.disconnect();
          void cache.load(key, doc.pdf, source.index, relRot).then(
            (u) => alive && setUrl(u),
            () => {},
          );
        }
      },
      { rootMargin: "400px 0px" },
    );
    if (btnRef.current) io.observe(btnRef.current);
    return () => {
      alive = false;
      io.disconnect();
    };
  }, [source, doc, relRot, cache]);

  useEffect(() => {
    const item = btnRef.current?.parentElement;
    const list = item?.closest("ol");
    if (!active || !item || !list) return;
    const top = item.offsetTop - list.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top - 8;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 8;
  }, [active]);

  const disp = displayedSize(page);
  const edits = page.elements.length;

  return (
    <div
      className={cn(
        "group relative rounded-md border-2 p-1.5",
        active
          ? "border-[var(--ink)] bg-[var(--cat-tint)]"
          : selected
            ? "border-[var(--cat)] bg-[var(--cat-tint)]"
            : "border-transparent hover:bg-[var(--hover)]",
      )}
    >
      <ShadcnButton
        ref={btnRef}
        variant="ghost"
        draggable
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        aria-label={`Page ${index + 1}${active ? ", current" : ""}${selected ? ", selected" : ""}`}
        aria-current={active ? "page" : undefined}
        className="block h-auto w-full p-0"
        onClick={(e) => onActivate(page.id, e)}
        onKeyDown={(e) => {
          if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
            e.preventDefault();
            onMove([page.id], Math.max(0, Math.min(pages.length - 1, index + (e.key === "ArrowUp" ? -1 : 1))));
            requestAnimationFrame(() => btnRef.current?.focus());
          } else if ((e.key === "Delete" || e.key === "Backspace") && pages.length > 1) {
            onDelete([page.id]);
          }
        }}
      >
        <div
          className="mx-auto overflow-hidden border border-[var(--line-mid)] bg-white"
          style={{ width: 132 * Math.min(1, disp.w / disp.h), aspectRatio: `${disp.w} / ${disp.h}` }}
        >
          {url ? (
            <img src={url} alt="" className="size-full object-fill" draggable={false} />
          ) : page.source ? (
            <div className="size-full animate-pulse bg-[var(--surface-2)]" />
          ) : (
            <div className="grid size-full place-items-center text-[10px] text-[var(--ink-3)]">Blank</div>
          )}
        </div>
        <div className="mt-1 flex items-center justify-center gap-1 text-xs font-bold">
          {index + 1}
          {edits > 0 && (
            <span className="rounded bg-[var(--surface-2)] px-1 text-[10px] font-semibold">
              {edits} edit{edits > 1 ? "s" : ""}
            </span>
          )}
          {page.redactions.length > 0 && (
            <ShieldAlert className="size-3.5 text-[var(--danger)]" aria-label="Has redactions" />
          )}
        </div>
      </ShadcnButton>
      <div className="absolute top-1 right-1 hidden gap-0.5 rounded-md border border-[var(--ink)] bg-[var(--surface)] group-focus-within:flex group-hover:flex">
        <IconButton icon={RotateCw} label={`Rotate page ${index + 1}`} size="xs" onClick={() => onRotate([page.id], 90)} />
        <IconButton icon={Copy} label={`Duplicate page ${index + 1}`} size="xs" onClick={() => onDuplicate(page.id)} />
        <IconButton
          icon={Trash2}
          label={`Delete page ${index + 1}`}
          size="xs"
          disabled={pages.length <= 1}
          onClick={() => onDelete([page.id])}
        />
      </div>
    </div>
  );
});

export function PagesSidebar({
  pages,
  active,
  selected,
  docs,
  onActivate,
  onMove,
  onRotate,
  onDuplicate,
  onDelete,
  onInsertBlank,
  onAddPdf,
}: {
  pages: PdfEditorPage[];
  active: string | null;
  selected: string[];
  docs: Map<string, PdfDocumentEntry>;
  onActivate: (id: string, e: MouseEvent) => void;
  onMove: (ids: string[], to: number) => void;
  onRotate: (ids: string[], by: number) => void;
  onDuplicate: (id: string) => void;
  onDelete: (ids: string[]) => void;
  onInsertBlank: () => void;
  onAddPdf: () => void;
}) {
  const cacheRef = useRef<ThumbnailCache | null>(null);
  cacheRef.current ??= new ThumbnailCache(132);
  useEffect(() => () => cacheRef.current?.dispose(), []);

  const [dropIdx, setDropIdx] = useState<number | null>(null);
  const draggingIds = useRef<string[]>([]);

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    if (dropIdx !== null && draggingIds.current.length) {
      const targetIdx = pages.slice(0, dropIdx).filter((p) => !draggingIds.current.includes(p.id)).length;
      onMove(draggingIds.current, targetIdx);
    }
    draggingIds.current = [];
    setDropIdx(null);
  };

  const targetIds = selected.length ? selected : active ? [active] : [];

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-1 border-b border-border px-2 py-1.5">
        <span className="label">Pages · {pages.length}</span>
        <div className="flex">
          <IconButton
            icon={RotateCcw}
            label="Rotate selected pages left"
            size="xs"
            onClick={() => onRotate(targetIds, -90)}
          />
          <IconButton
            icon={RotateCw}
            label="Rotate selected pages right"
            size="xs"
            onClick={() => onRotate(targetIds, 90)}
          />
          <IconButton
            icon={Trash2}
            label="Delete selected pages"
            size="xs"
            disabled={targetIds.length >= pages.length}
            onClick={() => onDelete(targetIds)}
          />
        </div>
      </div>

      <ol
        className="min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto p-2"
        aria-label="Page order. Drag to reorder, or focus a page and press Alt+Arrow keys."
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDropIdx(null);
        }}
      >
        {pages.map((page, idx) => (
          <li
            key={page.id}
            className="relative"
            onDragOver={(e) => {
              if (!draggingIds.current.length) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              setDropIdx(e.clientY < rect.top + rect.height / 2 ? idx : idx + 1);
            }}
            onDrop={handleDrop}
          >
            {dropIdx === idx && <div className="absolute -top-1 right-1 left-1 h-1 rounded bg-[var(--cat)]" />}
            <PageThumbCard
              page={page}
              index={idx}
              active={active === page.id}
              selected={selected.includes(page.id)}
              doc={page.source ? docs.get(page.source.doc) : undefined}
              cache={cacheRef.current!}
              onActivate={onActivate}
              onDragStart={(e) => {
                draggingIds.current = selected.includes(page.id)
                  ? pages.filter((p) => selected.includes(p.id)).map((p) => p.id)
                  : [page.id];
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", draggingIds.current.join(","));
              }}
              onDragEnd={() => setDropIdx(null)}
              onMove={onMove}
              onRotate={onRotate}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
              pages={pages}
            />
            {dropIdx === idx + 1 && idx === pages.length - 1 && (
              <div className="absolute right-1 -bottom-1 left-1 h-1 rounded bg-[var(--cat)]" />
            )}
          </li>
        ))}
      </ol>

      <div className="grid gap-1 border-t border-border p-2">
        <Button size="xs" variant="secondary" icon={FilePlus2} onClick={onInsertBlank}>
          Insert blank page
        </Button>
        <Button size="xs" variant="secondary" icon={FileUp} onClick={onAddPdf}>
          Add pages from PDF…
        </Button>
      </div>
    </div>
  );
}
