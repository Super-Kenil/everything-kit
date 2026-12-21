"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  LockOpen,
  RotateCcw,
  RotateCw,
  Trash2,
} from "lucide-react";
import { Button as UiButton } from "@/components/ui/button";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ColorInput } from "@/components/tool/kit/color-input";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { PanelSection } from "@/components/tool/kit/panel";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { Select } from "@/components/tool/kit/select";
import { Slider } from "@/components/tool/kit/slider";
import { cn } from "@/lib/utils";
import { DEFAULT_ADJUSTMENTS, FILTERS, type Adjustments } from "@/lib/images/adjustments";
import { DEFAULT_FRAME, type PhotoDocument } from "@/lib/images/document";
import { DEFAULT_GEOMETRY } from "@/lib/images/geometry";
import { FONT_STACKS, LAYER_TYPE_LABEL, translateLayer, type EditorLayer } from "@/lib/images/layers";

export type AspectOption = number | "original" | null;

export const ASPECTS: Array<{ label: string; value: AspectOption }> = [
  { label: "Free", value: null },
  { label: "Original", value: "original" },
  { label: "1:1", value: 1 },
  { label: "4:3", value: 4 / 3 },
  { label: "3:2", value: 1.5 },
  { label: "16:9", value: 16 / 9 },
  { label: "4:5", value: 0.8 },
  { label: "9:16", value: 9 / 16 },
];

export interface EditorStyles {
  text: {
    fontFamily: string;
    fontSize: number;
    fontWeight: number;
    italic: boolean;
    color: string;
    align: "left" | "center" | "right";
    background: string | null;
    stroke: string | null;
    shadow: boolean;
  };
  shape: {
    fill: string | null;
    stroke: string | null;
    strokeWidth: number;
    radius: number;
  };
  line: { color: string; width: number };
  brush: { color: string; width: number; opacity: number };
}

const ADJUST_GROUPS: Array<{
  title: string;
  keys: Array<[keyof Adjustments, string, number, number]>;
}> = [
  {
    title: "Light",
    keys: [
      ["exposure", "Exposure", -100, 100],
      ["brightness", "Brightness", -100, 100],
      ["contrast", "Contrast", -100, 100],
      ["highlights", "Highlights", -100, 100],
      ["shadows", "Shadows", -100, 100],
    ],
  },
  {
    title: "Color",
    keys: [
      ["saturation", "Saturation", -100, 100],
      ["vibrance", "Vibrance", -100, 100],
      ["temperature", "Temperature", -100, 100],
      ["tint", "Tint", -100, 100],
    ],
  },
  {
    title: "Detail",
    keys: [
      ["sharpness", "Sharpness", 0, 100],
      ["blur", "Blur", 0, 100],
    ],
  },
  {
    title: "Effects",
    keys: [
      ["vignette", "Vignette", -100, 100],
      ["grain", "Grain", 0, 100],
    ],
  },
];

function OptionalColor({
  label,
  value,
  onChange,
  fallback,
}: {
  label: string;
  value: string | null;
  onChange: (next: string | null) => void;
  fallback: string;
}) {
  return (
    <div className="flex flex-col gap-1">
      <Checkbox label={label} checked={value !== null} onChange={(on) => onChange(on ? fallback : null)} />
      {value !== null && <ColorInput label={label} value={value} onChange={onChange} />}
    </div>
  );
}

export function duplicateLayer(
  doc: PhotoDocument,
  layerId: string,
  onChange: (next: PhotoDocument, commit?: boolean) => void,
  onSelect: (id: string | null) => void
) {
  const target = doc.layers.find((l) => l.id === layerId);
  if (!target) return;
  const shift = Math.max(10, 0.02 * Math.min(doc.source.width, doc.source.height));
  const id = `l-${Math.random().toString(36).slice(2, 9)}`;
  const copy = translateLayer({ ...structuredClone(target), id, name: `${target.name} copy` }, shift, shift);
  const idx = doc.layers.findIndex((l) => l.id === layerId);
  const nextLayers = [...doc.layers];
  nextLayers.splice(idx + 1, 0, copy);
  onChange({ ...doc, layers: nextLayers }, true);
  onSelect(id);
}

export function AdjustPanel({
  doc,
  onChange,
}: {
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
}) {
  const updateKey = (k: keyof Adjustments, val: number, commit = false) =>
    onChange({ ...doc, adjust: { ...doc.adjust, [k]: val } }, commit);
  const hasAny = Object.values(doc.adjust).some((v) => v !== 0);

  return (
    <>
      {ADJUST_GROUPS.map((group, idx) => (
        <PanelSection
          key={group.title}
          title={group.title}
          actions={
            idx === 0 &&
            hasAny && (
              <Button size="xs" variant="ghost" onClick={() => onChange({ ...doc, adjust: DEFAULT_ADJUSTMENTS }, true)}>
                Reset all
              </Button>
            )
          }
        >
          {group.keys.map(([key, label, min, max]) => (
            <Slider
              key={key}
              label={label}
              min={min}
              max={max}
              value={doc.adjust[key]}
              defaultValue={0}
              onChange={(v) => updateKey(key, v)}
              onCommit={(v) => updateKey(key, v, true)}
              format={(v) => (v > 0 && min < 0 ? `+${v}` : String(v))}
            />
          ))}
        </PanelSection>
      ))}
      <p className="px-3 pb-3 text-2xs text-muted">Double-click a label to reset it. Edits are non-destructive.</p>
    </>
  );
}

export function CropPanel({
  doc,
  onChange,
  aspect,
  setAspect,
  onDone,
}: {
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
  aspect: AspectOption;
  setAspect: (a: AspectOption) => void;
  onDone: () => void;
}) {
  const geom = doc.geometry;
  const setGeom = (patch: Partial<typeof geom>, commit = true) =>
    onChange({ ...doc, geometry: { ...geom, ...patch } }, commit);
  const rotateBy = (steps: number) =>
    setGeom({ rotate: (((geom.rotate + 90 * steps) % 360) + 360) % 360, crop: null });

  return (
    <>
      <PanelSection title="Aspect ratio">
        <ToggleGroup
          aria-label="Aspect ratio"
          deselectable={false}
          value={[aspect === null ? "free" : String(aspect)]}
          onValueChange={([v]) => {
            const match = ASPECTS.find((a) => (a.value === null ? "free" : String(a.value)) === v);
            if (match) setAspect(match.value);
          }}
          className="grid w-full grid-cols-4 gap-1"
        >
          {ASPECTS.map((a) => (
            <Toggle
              key={a.label}
              value={a.value === null ? "free" : String(a.value)}
              variant="solid"
              size="xs"
              className="w-full"
            >
              {a.label}
            </Toggle>
          ))}
        </ToggleGroup>
      </PanelSection>

      <PanelSection title="Rotate & flip">
        <div className="flex gap-1">
          <IconButton icon={RotateCcw} label="Rotate left 90°" variant="secondary" onClick={() => rotateBy(-1)} />
          <IconButton icon={RotateCw} label="Rotate right 90°" variant="secondary" onClick={() => rotateBy(1)} />
          <IconButton icon={FlipHorizontal2} label="Flip horizontal" variant="secondary" active={geom.flipH} onClick={() => setGeom({ flipH: !geom.flipH })} />
          <IconButton icon={FlipVertical2} label="Flip vertical" variant="secondary" active={geom.flipV} onClick={() => setGeom({ flipV: !geom.flipV })} />
        </div>
        <Slider
          label="Straighten"
          min={-45}
          max={45}
          step={0.5}
          value={geom.straighten}
          defaultValue={0}
          onChange={(v) => setGeom({ straighten: v }, false)}
          onCommit={(v) => setGeom({ straighten: v })}
          format={(v) => `${v}°`}
        />
      </PanelSection>

      <PanelSection title="Perspective">
        <Slider
          label="Vertical"
          min={-100}
          max={100}
          value={geom.perspectiveY}
          defaultValue={0}
          onChange={(v) => setGeom({ perspectiveY: v }, false)}
          onCommit={(v) => setGeom({ perspectiveY: v })}
        />
        <Slider
          label="Horizontal"
          min={-100}
          max={100}
          value={geom.perspectiveX}
          defaultValue={0}
          onChange={(v) => setGeom({ perspectiveX: v }, false)}
          onCommit={(v) => setGeom({ perspectiveX: v })}
        />
      </PanelSection>

      <PanelSection title="Apply">
        <div className="flex gap-2">
          <Button className="flex-1" onClick={() => onChange({ ...doc, geometry: DEFAULT_GEOMETRY }, true)}>
            Reset
          </Button>
          <Button variant="primary" className="flex-1" onClick={onDone}>
            Done
          </Button>
        </div>
        <p className="text-2xs text-muted">Drag the handles to crop. Hold Space to pan.</p>
      </PanelSection>
    </>
  );
}

export function FiltersPanel({
  doc,
  onChange,
  thumbs,
}: {
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
  thumbs: Map<string, string>;
}) {
  return (
    <>
      <PanelSection title="Filters">
        <ToggleGroup
          aria-label="Filters"
          deselectable={false}
          value={[doc.filter]}
          onValueChange={([next]) => {
            const id = next as keyof typeof FILTERS | undefined;
            if (id) onChange({ ...doc, filter: id, filterAmount: doc.filter === id ? doc.filterAmount : 100 }, true);
          }}
          className="grid w-full grid-cols-3 gap-2"
        >
          {(Object.keys(FILTERS) as Array<keyof typeof FILTERS>).map((id) => (
            <Toggle
              key={id}
              value={id}
              variant="outline"
              className="h-auto w-full flex-col gap-1 p-1 text-2xs font-medium data-[pressed]:border-primary data-[pressed]:bg-accent data-[pressed]:text-foreground"
            >
              <span className="checker block aspect-square w-full overflow-hidden rounded-sm">
                {thumbs.get(id) && <img src={thumbs.get(id)} alt="" className="size-full object-cover" />}
              </span>
              <span>{FILTERS[id].name}</span>
            </Toggle>
          ))}
        </ToggleGroup>
      </PanelSection>
      {doc.filter !== "original" && (
        <PanelSection title="Intensity">
          <Slider
            label={FILTERS[doc.filter as keyof typeof FILTERS]?.name ?? doc.filter}
            min={0}
            max={100}
            value={doc.filterAmount}
            defaultValue={100}
            onChange={(v) => onChange({ ...doc, filterAmount: v }, false)}
            onCommit={(v) => onChange({ ...doc, filterAmount: v }, true)}
            format={(v) => `${v}%`}
          />
        </PanelSection>
      )}
    </>
  );
}

export function FramePanel({
  doc,
  onChange,
}: {
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
}) {
  const frame = doc.frame;
  const setFrame = (patch: Partial<typeof frame>, commit = true) =>
    onChange({ ...doc, frame: { ...frame, ...patch } }, commit);

  return (
    <PanelSection
      title="Frame & border"
      actions={
        (frame.style !== "none" || frame.radius > 0) && (
          <Button size="xs" variant="ghost" onClick={() => onChange({ ...doc, frame: DEFAULT_FRAME }, true)}>
            Reset
          </Button>
        )
      }
    >
      <SegmentedControl
        label="Frame style"
        value={frame.style}
        onChange={(v) => setFrame({ style: v })}
        options={[
          { value: "none", label: "None" },
          { value: "border", label: "Border" },
          { value: "polaroid", label: "Polaroid" },
        ]}
      />
      {frame.style !== "none" && (
        <>
          <Field label="Color">
            <ColorInput label="Frame color" value={frame.color} onChange={(v) => setFrame({ color: v })} />
          </Field>
          <Slider
            label="Width"
            min={1}
            max={25}
            value={frame.width}
            onChange={(v) => setFrame({ width: v }, false)}
            onCommit={(v) => setFrame({ width: v })}
            format={(v) => `${v}%`}
          />
        </>
      )}
      <Slider
        label="Corner radius"
        min={0}
        max={50}
        value={frame.radius}
        defaultValue={0}
        onChange={(v) => setFrame({ radius: v }, false)}
        onCommit={(v) => setFrame({ radius: v })}
        format={(v) => `${v}%`}
      />
    </PanelSection>
  );
}

export function LayerProps({
  layer,
  doc,
  onChange,
  styles,
  setStyles,
  toolKind,
  focusText,
}: {
  layer: EditorLayer | null;
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
  styles: EditorStyles;
  setStyles: (next: EditorStyles) => void;
  toolKind: string | null;
  focusText?: number;
}) {
  const textRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (focusText && textRef.current) {
      textRef.current.focus();
      textRef.current.select();
    }
  }, [focusText]);

  const updateLayer = (patch: Partial<EditorLayer>, commit = true) => {
    if (!layer) return;
    onChange({ ...doc, layers: doc.layers.map((l) => (l.id === layer.id ? ({ ...l, ...patch } as EditorLayer) : l)) }, commit);
  };

  const kind = layer
    ? layer.type === "text"
      ? "text"
      : layer.type === "rect" || layer.type === "ellipse"
        ? "shape"
        : layer.type === "arrow" || layer.type === "line"
          ? "line"
          : layer.type === "drawing"
            ? "brush"
            : null
    : toolKind;

  if (!kind && !layer) return null;

  const heading = layer
    ? layer.name === LAYER_TYPE_LABEL[layer.type]
      ? layer.name
      : `${LAYER_TYPE_LABEL[layer.type]} · ${layer.name}`
    : `New ${kind === "brush" ? "brush stroke" : kind}`;

  const textLayer = layer?.type === "text" ? layer : null;
  const shapeLayer = layer?.type === "rect" || layer?.type === "ellipse" ? layer : null;
  const lineLayer = layer?.type === "arrow" || layer?.type === "line" ? layer : null;

  return (
    <PanelSection title={heading}>
      {kind === "text" && (
        <>
          {textLayer && (
            <Textarea
              ref={textRef}
              aria-label="Text content"
              value={textLayer.text}
              rows={3}
              onChange={(e) => updateLayer({ text: e.target.value }, false)}
              onBlur={() => onChange(doc, true)}
              className="font-sans text-sm"
            />
          )}
          <Field label="Font">
            {(id) => (
              <Select
                id={id}
                value={textLayer?.fontFamily ?? styles.text.fontFamily}
                onChange={(e) =>
                  textLayer
                    ? updateLayer({ fontFamily: e.target.value })
                    : setStyles({ ...styles, text: { ...styles.text, fontFamily: e.target.value } })
                }
              >
                {FONT_STACKS.map((f) => (
                  <option key={f.label} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="grid grid-cols-2 gap-2">
            {textLayer && (
              <Field label="Size">
                {(id) => (
                  <NumberInput
                    id={id}
                    value={textLayer.fontSize}
                    min={4}
                    max={2000}
                    onChange={(v) => updateLayer({ fontSize: v })}
                    suffix="px"
                  />
                )}
              </Field>
            )}
            <Field label="Weight">
              {(id) => (
                <Select
                  id={id}
                  value={String(textLayer?.fontWeight ?? styles.text.fontWeight)}
                  onChange={(e) => {
                    const weight = Number(e.target.value);
                    if (textLayer) updateLayer({ fontWeight: weight });
                    else setStyles({ ...styles, text: { ...styles.text, fontWeight: weight } });
                  }}
                >
                  <option value="400">Regular</option>
                  <option value="600">Semibold</option>
                  <option value="700">Bold</option>
                  <option value="800">Heavy</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label="Color">
            <ColorInput
              label="Text color"
              value={textLayer?.color ?? styles.text.color}
              onChange={(v) =>
                textLayer ? updateLayer({ color: v }) : setStyles({ ...styles, text: { ...styles.text, color: v } })
              }
            />
          </Field>
          <SegmentedControl
            label="Alignment"
            value={textLayer?.align ?? styles.text.align}
            onChange={(v) =>
              textLayer ? updateLayer({ align: v }) : setStyles({ ...styles, text: { ...styles.text, align: v } })
            }
            options={[
              { value: "left", label: "Left" },
              { value: "center", label: "Center" },
              { value: "right", label: "Right" },
            ]}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Checkbox
              label="Italic"
              checked={textLayer?.italic ?? styles.text.italic}
              onChange={(v) =>
                textLayer ? updateLayer({ italic: v }) : setStyles({ ...styles, text: { ...styles.text, italic: v } })
              }
            />
            <Checkbox
              label="Shadow"
              checked={textLayer?.shadow ?? styles.text.shadow}
              onChange={(v) =>
                textLayer ? updateLayer({ shadow: v }) : setStyles({ ...styles, text: { ...styles.text, shadow: v } })
              }
            />
          </div>
          <OptionalColor
            label="Background"
            value={textLayer ? textLayer.background : styles.text.background}
            fallback="#000000"
            onChange={(v) =>
              textLayer ? updateLayer({ background: v }) : setStyles({ ...styles, text: { ...styles.text, background: v } })
            }
          />
          <OptionalColor
            label="Outline"
            value={textLayer ? textLayer.stroke : styles.text.stroke}
            fallback="#000000"
            onChange={(v) =>
              textLayer ? updateLayer({ stroke: v }) : setStyles({ ...styles, text: { ...styles.text, stroke: v } })
            }
          />
        </>
      )}

      {kind === "shape" && (
        <>
          <OptionalColor
            label="Fill"
            value={shapeLayer ? shapeLayer.fill : styles.shape.fill}
            fallback="#7b9cff"
            onChange={(v) =>
              shapeLayer ? updateLayer({ fill: v }) : setStyles({ ...styles, shape: { ...styles.shape, fill: v } })
            }
          />
          <OptionalColor
            label="Stroke"
            value={shapeLayer ? shapeLayer.stroke : styles.shape.stroke}
            fallback="#ff4d4f"
            onChange={(v) =>
              shapeLayer ? updateLayer({ stroke: v }) : setStyles({ ...styles, shape: { ...styles.shape, stroke: v } })
            }
          />
          <Slider
            label="Stroke width"
            min={1}
            max={80}
            value={shapeLayer?.strokeWidth ?? styles.shape.strokeWidth}
            onChange={(v) =>
              shapeLayer ? updateLayer({ strokeWidth: v }, false) : setStyles({ ...styles, shape: { ...styles.shape, strokeWidth: v } })
            }
            onCommit={() => shapeLayer && onChange(doc, true)}
          />
          {(shapeLayer?.type ?? "rect") === "rect" && (
            <Slider
              label="Corner radius"
              min={0}
              max={200}
              value={shapeLayer?.radius ?? styles.shape.radius}
              onChange={(v) =>
                shapeLayer ? updateLayer({ radius: v }, false) : setStyles({ ...styles, shape: { ...styles.shape, radius: v } })
              }
              onCommit={() => shapeLayer && onChange(doc, true)}
            />
          )}
        </>
      )}

      {kind === "line" && (
        <>
          <Field label="Color">
            <ColorInput
              label="Line color"
              value={lineLayer?.color ?? styles.line.color}
              onChange={(v) =>
                lineLayer ? updateLayer({ color: v }) : setStyles({ ...styles, line: { ...styles.line, color: v } })
              }
            />
          </Field>
          <Slider
            label="Width"
            min={1}
            max={80}
            value={lineLayer?.width ?? styles.line.width}
            onChange={(v) =>
              lineLayer ? updateLayer({ width: v }, false) : setStyles({ ...styles, line: { ...styles.line, width: v } })
            }
            onCommit={() => lineLayer && onChange(doc, true)}
          />
        </>
      )}

      {kind === "brush" && (
        <>
          <Field label="Brush color">
            <ColorInput
              label="Brush color"
              value={styles.brush.color}
              onChange={(v) => setStyles({ ...styles, brush: { ...styles.brush, color: v } })}
            />
          </Field>
          <Slider
            label="Brush size"
            min={1}
            max={200}
            value={styles.brush.width}
            onChange={(v) => setStyles({ ...styles, brush: { ...styles.brush, width: v } })}
            format={(v) => `${v}px`}
          />
          <p className="text-2xs text-muted">The eraser removes brush strokes only; your photo is never altered.</p>
        </>
      )}

      {layer && (
        <>
          <Slider
            label="Opacity"
            min={0}
            max={100}
            value={Math.round(100 * layer.opacity)}
            defaultValue={100}
            onChange={(v) => updateLayer({ opacity: v / 100 }, false)}
            onCommit={(v) => updateLayer({ opacity: v / 100 })}
            format={(v) => `${v}%`}
          />
          {layer.type !== "drawing" && layer.type !== "arrow" && layer.type !== "line" && (
            <Slider
              label="Rotation"
              min={-180}
              max={180}
              value={layer.rotation}
              defaultValue={0}
              onChange={(v) => updateLayer({ rotation: v }, false)}
              onCommit={(v) => updateLayer({ rotation: v })}
              format={(v) => `${v}°`}
            />
          )}
        </>
      )}
    </PanelSection>
  );
}

export function LayersList({
  doc,
  onChange,
  selectedId,
  onSelect,
}: {
  doc: PhotoDocument;
  onChange: (next: PhotoDocument, commit?: boolean) => void;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const reversed = [...doc.layers].reverse();
  const setLayers = (layers: EditorLayer[]) => onChange({ ...doc, layers }, true);
  const patchLayer = (id: string, patch: Partial<EditorLayer>) =>
    setLayers(doc.layers.map((l) => (l.id === id ? ({ ...l, ...patch } as EditorLayer) : l)));

  const move = (id: string, delta: number) => {
    const idx = doc.layers.findIndex((l) => l.id === id);
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= doc.layers.length) return;
    const copy = [...doc.layers];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    setLayers(copy);
  };

  return (
    <PanelSection title={`Layers (${doc.layers.length})`}>
      {doc.layers.length === 0 ? (
        <p className="text-xs text-muted">
          Add text, shapes, arrows, drawings or images. They appear here as layers above the photo.
        </p>
      ) : (
        <ul className="flex flex-col gap-0.5" aria-label="Layers">
          {reversed.map((layer) => (
            <li
              key={layer.id}
              onClick={() => onSelect(layer.id)}
              className={cn(
                "group flex h-8 items-center gap-1 rounded-md pr-1 pl-2 text-sm",
                layer.id === selectedId ? "bg-accent-muted text-primary" : "text-secondary hover:bg-hover"
              )}
            >
              {editingId === layer.id ? (
                <Input
                  autoFocus
                  defaultValue={layer.name}
                  aria-label="Layer name"
                  className="h-6 min-w-0 flex-1 rounded-sm bg-inset px-1 text-sm text-primary"
                  onBlur={(e) => {
                    patchLayer(layer.id, { name: e.target.value || layer.name });
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") setEditingId(null);
                  }}
                />
              ) : (
                <UiButton
                  type="button"
                  variant="ghost"
                  className={cn("h-6 min-w-0 flex-1 justify-start truncate px-1 text-left font-normal", !layer.visible && "opacity-50")}
                  onDoubleClick={() => setEditingId(layer.id)}
                  title="Double-click to rename"
                >
                  {layer.name}
                </UiButton>
              )}
              <span className="flex items-center opacity-60 group-hover:opacity-100 group-focus-within:opacity-100">
                <IconButton
                  icon={ArrowUp}
                  label="Move up"
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    move(layer.id, 1);
                  }}
                />
                <IconButton
                  icon={ArrowDown}
                  label="Move down"
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    move(layer.id, -1);
                  }}
                />
                <IconButton
                  icon={layer.visible ? Eye : EyeOff}
                  label={layer.visible ? "Hide" : "Show"}
                  size="xs"
                  onClick={(e) => {
                    e.stopPropagation();
                    patchLayer(layer.id, { visible: !layer.visible });
                  }}
                />
                <IconButton
                  icon={layer.locked ? Lock : LockOpen}
                  label={layer.locked ? "Unlock" : "Lock"}
                  size="xs"
                  active={layer.locked || undefined}
                  onClick={(e) => {
                    e.stopPropagation();
                    patchLayer(layer.id, { locked: !layer.locked });
                  }}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      {selectedId && doc.layers.some((l) => l.id === selectedId) && (
        <div className="flex gap-1.5">
          <Button size="xs" icon={Copy} shortcut="mod+d" onClick={() => duplicateLayer(doc, selectedId, onChange, onSelect)}>
            Duplicate
          </Button>
          <Button
            size="xs"
            variant="danger"
            icon={Trash2}
            shortcut="delete"
            onClick={() => {
              setLayers(doc.layers.filter((l) => l.id !== selectedId));
              onSelect(null);
            }}
          >
            Delete
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setEditingId(selectedId)}>
            Rename
          </Button>
        </div>
      )}
    </PanelSection>
  );
}
