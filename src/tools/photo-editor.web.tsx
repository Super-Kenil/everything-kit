"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpRight,
  Brush,
  Circle,
  Crop,
  Download,
  Eraser,
  Frame,
  ImagePlus,
  Layers,
  Maximize,
  Minus,
  MousePointer2,
  Paintbrush,
  Plus,
  Redo2,
  Save,
  Slash,
  SlidersHorizontal,
  Sparkles,
  Square,
  Type,
  Undo2,
} from "lucide-react";
import { Button, IconButton, RailButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Divider, ErrorNotice, Notice } from "@/components/tool/kit/display";
import { FileDropZone, useDropTarget, useFilePicker } from "@/components/tool/kit/files";
import { deviceMemoryGB, useHistory, useHotkey } from "@/components/tool/kit/hooks";
import { ToolLayout } from "@/components/tool/kit/layout";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { Button as ShadcnButton } from "@/components/ui/button";
import { ExportDialog, type ExportFormat } from "@/components/tool/export-dialog";
import {
  ASPECTS,
  AdjustPanel,
  CropPanel,
  FiltersPanel,
  FramePanel,
  LayerProps,
  LayersList,
  duplicateLayer,
  type AspectOption,
} from "@/components/tool/photo-panels";
import { DEFAULT_STYLES, Viewport, fitView, type ViewTransform } from "@/components/tool/viewport";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { COMMON_ERRORS, baseName, describeError, formatBytes, type ErrorInfo } from "@/lib/files/helpers";
import { newDoc, outputSize, type PhotoDocument } from "@/lib/images/document";
import { cropRect, transformedSize } from "@/lib/images/geometry";
import { imageEngine } from "@/lib/images/image-engine";
import { newId, translateLayer, type EditorLayer } from "@/lib/images/layers";
import { loadProject, newProjectId, saveProject } from "@/lib/storage/projects";

export { ASPECTS };

type ToolMode =
  | "select"
  | "crop"
  | "adjust"
  | "filters"
  | "text"
  | "rect"
  | "ellipse"
  | "arrow"
  | "line"
  | "brush"
  | "eraser"
  | "frame"
  | "layers";

const DRAWING_MODES = ["text", "rect", "ellipse", "arrow", "line", "brush", "eraser"] as const;

const RAIL_ITEMS: Array<{ mode: ToolMode; icon: typeof MousePointer2; label: string; key?: string }> = [
  { mode: "select", icon: MousePointer2, label: "Select & move", key: "v" },
  { mode: "crop", icon: Crop, label: "Crop, rotate & perspective", key: "c" },
  { mode: "adjust", icon: SlidersHorizontal, label: "Adjust" },
  { mode: "filters", icon: Sparkles, label: "Filters" },
  { mode: "text", icon: Type, label: "Text", key: "t" },
  { mode: "rect", icon: Square, label: "Rectangle", key: "r" },
  { mode: "ellipse", icon: Circle, label: "Ellipse", key: "o" },
  { mode: "arrow", icon: ArrowUpRight, label: "Arrow", key: "a" },
  { mode: "line", icon: Slash, label: "Line", key: "l" },
  { mode: "brush", icon: Brush, label: "Brush", key: "b" },
  { mode: "eraser", icon: Eraser, label: "Eraser", key: "e" },
  { mode: "frame", icon: Frame, label: "Frame & border" },
  { mode: "layers", icon: Layers, label: "Layers" },
];

const DECODE_ERROR = COMMON_ERRORS.imageDecode;

interface SourceInfo {
  file: Blob;
  name: string;
  key: string;
  width: number;
  height: number;
  previewScale: number;
}

export default function PhotoEditorTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; projectId?: string };
  preset?: ToolPreset;
}) {
  const defaultMode = presetString(preset, "mode", ["crop", "filters", "adjust"] as const) ?? "adjust";
  const [source, setSource] = useState<SourceInfo | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const hist = useHistory<PhotoDocument | null>(null);
  const doc = hist.present;
  const [baseBitmap, setBaseBitmap] = useState<ImageBitmap | null>(null);
  const [rendering, setRendering] = useState(false);
  const [mode, setMode] = useState<ToolMode>(defaultMode);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<ViewTransform>({ zoom: 1, x: 0, y: 0 });
  const [styles, setStyles] = useState(DEFAULT_STYLES);
  const [aspect, setAspect] = useState<AspectOption>(null);
  const [assetBlobs, setAssetBlobs] = useState<Map<string, Blob>>(() => new Map());
  const [assetBitmaps, setAssetBitmaps] = useState<Map<string, ImageBitmap>>(() => new Map());
  const [filterThumbs, setFilterThumbs] = useState<Map<string, string>>(() => new Map());
  const [exportOpen, setExportOpen] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<number | undefined>(undefined);
  const [spacePan, setSpacePan] = useState(false);
  const [focusText, setFocusText] = useState(0);
  const [dirty, setDirty] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const viewportTool =
    mode === "crop"
      ? "crop"
      : (DRAWING_MODES as readonly string[]).includes(mode)
        ? mode
        : "select";
  const isLarge = !!source && (source.width * source.height > 16e6 || source.previewScale < 0.5);

  const updateDoc = useCallback(
    (next: PhotoDocument, commit?: boolean) => {
      hist.set(next, commit);
      setDirty(true);
    },
    [hist],
  );

  const openFile = useCallback(
    async (
      blob: Blob,
      name: string,
      restored?: { doc?: PhotoDocument; assets?: Record<string, Blob>; id?: string; createdAt?: number },
    ) => {
      setOpening(true);
      setError(null);
      try {
        const key = newId("src");
        const maxSide = deviceMemoryGB() <= 4 ? 1600 : 2400;
        const info = await imageEngine.call<{ width: number; height: number; scale: number }>("setPreview", {
          key,
          file: blob,
          maxSide,
        });
        if (source) void imageEngine.call("release", { key: source.key }).catch(() => {});
        setSource({
          file: blob,
          name,
          key,
          width: info.width,
          height: info.height,
          previewScale: info.scale,
        });
        const nextDoc =
          restored?.doc ?? newDoc({ width: info.width, height: info.height, name, type: blob.type });
        hist.reset(nextDoc);
        const assetMap = new Map(
          Object.entries(restored?.assets ?? {}).filter(([k]) => k !== "source"),
        );
        setAssetBlobs(assetMap);
        const bmMap = new Map<string, ImageBitmap>();
        for (const [k, b] of assetMap) bmMap.set(k, await createImageBitmap(b));
        setAssetBitmaps(bmMap);
        setProjectId(restored?.id ?? null);
        setCreatedAt(restored?.createdAt);
        setSelectedId(null);
        setMode(defaultMode);
        setDirty(false);
      } catch (err) {
        setError(describeError(err, DECODE_ERROR));
      } finally {
        setOpening(false);
      }
    },
    [source, hist, defaultMode],
  );

  const loadedInitial = useRef(false);
  useEffect(() => {
    if (loadedInitial.current || !initial) return;
    loadedInitial.current = true;
    if (initial.projectId) {
      loadProject<PhotoDocument>(initial.projectId).then(
        (proj) => {
          const sourceBlob = proj.source ?? proj.assets?.source;
          return sourceBlob
            ? void openFile(sourceBlob, proj.name, {
                doc: proj.doc,
                assets: proj.assets,
                id: proj.id,
                createdAt: proj.createdAt,
              })
            : setError({ ...DECODE_ERROR, title: "This project's image is missing from local storage." });
        },
        (err: unknown) =>
          setError(
            describeError(err, {
              title: "This project could not be opened.",
              reason: (err as Error)?.message || "Its saved data may be damaged.",
              action: "Open the original image instead.",
            }),
          ),
      );
    } else if (initial.files?.[0]) {
      void openFile(initial.files[0], initial.files[0].name);
    }
  }, [initial, openFile]);

  useEffect(() => {
    return () => {
      if (source) void imageEngine.call("release", { key: source.key }).catch(() => {});
    };
  }, [source]);

  const baseKey = doc
    ? JSON.stringify([
        doc.geometry.rotate,
        doc.geometry.straighten,
        doc.geometry.flipH,
        doc.geometry.flipV,
        doc.geometry.perspectiveX,
        doc.geometry.perspectiveY,
        doc.geometry.crop,
        doc.adjust,
        doc.filter,
        doc.filterAmount,
      ])
    : "";

  const renderingRef = useRef(false);
  const queuedDocRef = useRef<PhotoDocument | null>(null);
  const renderPreview = useCallback(
    async (targetDoc: PhotoDocument) => {
      if (!source) return;
      if (renderingRef.current) {
        queuedDocRef.current = targetDoc;
        return;
      }
      renderingRef.current = true;
      setRendering(true);
      try {
        const res = await imageEngine.call<{ bitmap: ImageBitmap }>("renderPreview", {
          key: source.key,
          doc: {
            geometry: targetDoc.geometry,
            adjust: targetDoc.adjust,
            filter: targetDoc.filter,
            filterAmount: targetDoc.filterAmount,
          },
        });
        setBaseBitmap((prev) => {
          if (prev && "close" in prev && prev !== res.bitmap) prev.close();
          return res.bitmap;
        });
      } catch (err) {
        setError(
          describeError(err, {
            title: "The preview could not be updated.",
            reason: "The browser may be low on memory.",
            action: "Try undoing the last change, or reopen the image.",
          }),
        );
      } finally {
        renderingRef.current = false;
        const queued = queuedDocRef.current;
        queuedDocRef.current = null;
        if (queued) void renderPreview(queued);
        else setRendering(false);
      }
    },
    [source],
  );

  useEffect(() => {
    if (doc && source) void renderPreview(doc);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseKey, source]);

  const filterKey = doc ? JSON.stringify([doc.geometry, doc.adjust]) : "";
  useEffect(() => {
    if (mode !== "filters" || !doc || !source) return;
    let active = true;
    const urls: string[] = [];
    const timer = setTimeout(async () => {
      const thumbs = await imageEngine
        .call<Array<{ id: string; bitmap: ImageBitmap }>>("filterThumbs", {
          key: source.key,
          doc: { geometry: doc.geometry, adjust: doc.adjust },
          size: 160,
        })
        .catch(() => [] as Array<{ id: string; bitmap: ImageBitmap }>);
      const next = new Map<string, string>();
      for (const item of thumbs) {
        const canvas = document.createElement("canvas");
        canvas.width = item.bitmap.width;
        canvas.height = item.bitmap.height;
        canvas.getContext("2d")!.drawImage(item.bitmap, 0, 0);
        if ("close" in item.bitmap) item.bitmap.close();
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
        if (blob) {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          next.set(item.id, url);
        }
      }
      if (active) setFilterThumbs(next);
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
      setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 2000);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, filterKey, source]);

  const fitToScreen = useCallback(
    (fullCrop = mode === "crop") => {
      const el = stageRef.current;
      const currentDoc = hist.get();
      if (!el || !currentDoc) return;
      const tSize = transformedSize(currentDoc.source.width, currentDoc.source.height, currentDoc.geometry);
      const rect = fullCrop
        ? { x: 0, y: 0, w: tSize.w, h: tSize.h }
        : cropRect(currentDoc.source.width, currentDoc.source.height, currentDoc.geometry);
      setView(fitView(rect, el.clientWidth, el.clientHeight, el.clientWidth < 600 ? 16 : 48));
    },
    [mode, hist],
  );

  useEffect(() => {
    if (source) requestAnimationFrame(() => fitToScreen());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, mode === "crop", doc?.geometry.rotate]);

  const zoomTo = (nextZoom: number) => {
    const el = stageRef.current;
    if (!el) return;
    setView((curr) => {
      const cx = el.clientWidth / 2;
      const cy = el.clientHeight / 2;
      return {
        zoom: nextZoom,
        x: cx - ((cx - curr.x) * nextZoom) / curr.zoom,
        y: cy - ((cy - curr.y) * nextZoom) / curr.zoom,
      };
    });
  };

  const applyAspect = (nextAspect: AspectOption) => {
    setAspect(nextAspect);
    if (!doc || nextAspect === null) return;
    const tSize = transformedSize(doc.source.width, doc.source.height, doc.geometry);
    const ratio = nextAspect === "original" ? doc.source.width / doc.source.height : nextAspect;
    const currRect = cropRect(doc.source.width, doc.source.height, doc.geometry);
    let w = currRect.w;
    let h = w / ratio;
    if (h > currRect.h) {
      h = currRect.h;
      w = h * ratio;
    }
    const x = currRect.x + (currRect.w - w) / 2;
    const y = currRect.y + (currRect.h - h) / 2;
    updateDoc(
      {
        ...doc,
        geometry: {
          ...doc.geometry,
          crop: { x: x / tSize.w, y: y / tSize.h, w: w / tSize.w, h: h / tSize.h },
        },
      },
      true,
    );
  };

  const cropAspect: number | null =
    aspect === "original" ? (doc ? doc.source.width / doc.source.height : null) : aspect;
  const selectedLayer = doc?.layers.find((l) => l.id === selectedId) ?? null;

  const layerPicker = useFilePicker({
    accept: "image/*",
    onFiles: async (files) => {
      if (!doc) return;
      try {
        const file = files[0];
        const bitmap = await createImageBitmap(file);
        const assetId = newId("asset");
        const rect = cropRect(doc.source.width, doc.source.height, doc.geometry);
        const w = 0.4 * rect.w;
        const h = (w * bitmap.height) / bitmap.width;
        const layer: EditorLayer = {
          id: newId(),
          type: "image",
          name: file.name.slice(0, 40) || "Image",
          visible: true,
          locked: false,
          opacity: 1,
          rotation: 0,
          x: rect.x + (rect.w - w) / 2,
          y: rect.y + (rect.h - h) / 2,
          w,
          h,
          assetId,
        };
        setAssetBlobs((prev) => new Map(prev).set(assetId, file));
        setAssetBitmaps((prev) => new Map(prev).set(assetId, bitmap));
        updateDoc({ ...doc, layers: [...doc.layers, layer] }, true);
        setSelectedId(layer.id);
        setMode("select");
      } catch {
        toast("That image could not be decoded", "error");
      }
    },
  });

  const saveCurrentProject = async () => {
    if (!doc || !source) return;
    try {
      const usedAssets = new Set(
        doc.layers
          .filter((l): l is Extract<EditorLayer, { type: "image" }> => l.type === "image")
          .map((l) => l.assetId),
      );
      const assets = Object.fromEntries([...assetBlobs].filter(([k]) => usedAssets.has(k)));
      const thumbnail = await imageEngine
        .call<Blob | undefined>("thumbnail", { file: source.file, doc, assets })
        .catch(() => undefined);
      const id = projectId ?? newProjectId();
      const saved = await saveProject({
        id,
        toolId: "photo-editor",
        name: baseName(source.name),
        doc,
        source: source.file,
        assets,
        thumbnail: thumbnail ?? undefined,
        createdAt,
      });
      setProjectId(id);
      setCreatedAt(saved.createdAt);
      setDirty(false);
      toast("Project saved in this browser");
    } catch (err) {
      setError(describeError(err, COMMON_ERRORS.storage));
    }
  };

  const exportImage = useCallback(
    async (
      opts: { format: ExportFormat; quality: number; width: number; height: number },
      signal: AbortSignal,
    ) => {
      const currentDoc = hist.get()!;
      const usedAssets = new Set(
        currentDoc.layers
          .filter((l): l is Extract<EditorLayer, { type: "image" }> => l.type === "image")
          .map((l) => l.assetId),
      );
      const res = await imageEngine.call<{ blob: Blob }>(
        "exportDoc",
        {
          file: source!.file,
          doc: currentDoc,
          assets: Object.fromEntries([...assetBlobs].filter(([k]) => usedAssets.has(k))),
          format: opts.format,
          quality: opts.quality,
          width: opts.width,
          height: opts.height,
        },
        { signal },
      );
      return res.blob;
    },
    [hist, source, assetBlobs],
  );

  const hasDoc = !!doc;
  useHotkey("mod+z", hist.undo, { enabled: hasDoc });
  useHotkey(["mod+shift+z", "mod+y"], hist.redo, { enabled: hasDoc });
  useHotkey("mod+s", () => void saveCurrentProject(), { enabled: hasDoc });
  useHotkey("mod+e", () => setExportOpen(true), { enabled: hasDoc });
  useHotkey("mod+0", () => fitToScreen(), { enabled: hasDoc });
  useHotkey("mod+1", () => zoomTo(1), { enabled: hasDoc });
  useHotkey("mod+plus", () => zoomTo(Math.min(32, 1.25 * view.zoom)), { enabled: hasDoc });
  useHotkey("mod+minus", () => zoomTo(Math.max(0.02, view.zoom / 1.25)), { enabled: hasDoc });
  useHotkey(
    ["delete", "backspace"],
    () => {
      if (doc && selectedId) {
        updateDoc({ ...doc, layers: doc.layers.filter((l) => l.id !== selectedId) }, true);
        setSelectedId(null);
      }
    },
    { enabled: hasDoc && !!selectedId },
  );
  useHotkey("mod+d", () => doc && selectedId && duplicateLayer(doc, selectedId, updateDoc, setSelectedId), {
    enabled: hasDoc && !!selectedId,
  });
  useHotkey("esc", () => (mode === "crop" ? setMode("adjust") : setSelectedId(null)), { enabled: hasDoc });

  for (const item of RAIL_ITEMS) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useHotkey(item.key ?? "", () => setMode(item.mode), { enabled: hasDoc && !!item.key });
  }

  const nudge = (dx: number, dy: number) => (e: KeyboardEvent) => {
    if (!doc || !selectedLayer || selectedLayer.locked) return;
    const step = e.shiftKey ? 10 : 1;
    updateDoc(
      {
        ...doc,
        layers: doc.layers.map((l) =>
          l.id === selectedLayer.id ? translateLayer(l, (dx * step) / view.zoom, (dy * step) / view.zoom) : l,
        ),
      },
      true,
    );
  };
  useHotkey(["left", "shift+left"], nudge(-1, 0), { enabled: hasDoc && !!selectedLayer });
  useHotkey(["right", "shift+right"], nudge(1, 0), { enabled: hasDoc && !!selectedLayer });
  useHotkey(["up", "shift+up"], nudge(0, -1), { enabled: hasDoc && !!selectedLayer });
  useHotkey(["down", "shift+down"], nudge(0, 1), { enabled: hasDoc && !!selectedLayer });

  useEffect(() => {
    if (!hasDoc) return;
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (
        e.code !== "Space" ||
        ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName) ||
        target.isContentEditable
      ) {
        return;
      }
      e.preventDefault();
      setSpacePan(true);
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.code === "Space") setSpacePan(false);
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
    };
  }, [hasDoc]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const { open: openPicker, input: mainInput } = useFilePicker({
    accept: "image/*,.heic,.avif",
    onFiles: (files) => void openFile(files[0], files[0].name),
  });
  const { over, handlers } = useDropTarget((files) => {
    if (files[0]?.type.startsWith("image/")) void openFile(files[0], files[0].name);
  }, hasDoc);
  useHotkey("mod+o", openPicker);

  const outSize = doc ? outputSize(doc) : null;
  useToolStatus(
    opening
      ? { text: "Opening image…", tone: "busy" }
      : doc && source && outSize
        ? rendering
          ? { text: "Rendering…", tone: "busy" }
          : `${source.width} × ${source.height} → ${outSize.w} × ${outSize.h} · ${formatBytes(source.file.size)} · ${Math.round(100 * view.zoom)}%${imageEngine.offMainThread ? "" : " · main-thread mode"}`
        : "Open an image to start editing",
  );

  const toolKind =
    mode === "text"
      ? "text"
      : mode === "rect" || mode === "ellipse"
        ? "shape"
        : mode === "arrow" || mode === "line"
          ? "line"
          : mode === "brush" || mode === "eraser"
            ? "brush"
            : null;

  const panel = useMemo(() => {
    if (!doc) return null;
    if (mode === "adjust") return <AdjustPanel doc={doc} onChange={updateDoc} />;
    if (mode === "filters") return <FiltersPanel doc={doc} onChange={updateDoc} thumbs={filterThumbs} />;
    if (mode === "crop") {
      return (
        <CropPanel
          doc={doc}
          onChange={updateDoc}
          aspect={aspect}
          setAspect={applyAspect}
          onDone={() => setMode("adjust")}
        />
      );
    }
    if (mode === "frame") return <FramePanel doc={doc} onChange={updateDoc} />;
    return (
      <Fragment>
        <LayerProps
          layer={selectedLayer}
          doc={doc}
          onChange={updateDoc}
          styles={styles}
          setStyles={setStyles}
          toolKind={toolKind}
          focusText={focusText}
        />
        <LayersList doc={doc} onChange={updateDoc} selectedId={selectedId} onSelect={setSelectedId} />
      </Fragment>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, mode, filterThumbs, aspect, selectedLayer, styles, toolKind, focusText, selectedId]);

  if (!doc || !source || !outSize) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        {mainInput}
        {opening ? (
          <p className="text-sm text-muted" role="status">
            Opening image…
          </p>
        ) : (
          <Fragment>
            <FileDropZone
              onFiles={(files) => void openFile(files[0], files[0].name)}
              accept="image/*,.heic,.avif"
              title="Drop a photo to edit"
              hint="JPEG, PNG, WebP, AVIF, GIF, or paste a screenshot"
              icon={Paintbrush}
              className="w-full max-w-xl"
            />
            {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
          </Fragment>
        )}
      </div>
    );
  }

  const rail = (
    <Fragment>
      {RAIL_ITEMS.map((item, idx) => (
        <span className="contents" key={item.mode}>
          {(idx === 2 || idx === 4 || idx === 11) && (
            <Divider className="my-1 w-6 max-md:mx-1 max-md:h-6 max-md:w-px" />
          )}
          <RailButton
            icon={item.icon}
            label={item.label}
            active={mode === item.mode}
            onClick={() => setMode(item.mode)}
            shortcut={item.key}
          />
        </span>
      ))}
      <RailButton icon={ImagePlus} label="Add image layer" onClick={layerPicker.open} />
    </Fragment>
  );

  return (
    <ToolLayout
      rail={rail}
      panel={panel}
      panelTitle={RAIL_ITEMS.find((i) => i.mode === mode)?.label ?? "Options"}
      panelWidth={292}
      workspaceClassName="overflow-hidden"
    >
      {mainInput}
      {layerPicker.input}
      <ToolActions>
        <IconButton icon={Undo2} label="Undo" shortcut="mod+z" onClick={hist.undo} disabled={!hist.canUndo} />
        <IconButton icon={Redo2} label="Redo" shortcut="mod+shift+z" onClick={hist.redo} disabled={!hist.canRedo} />
        <Button
          size="sm"
          variant="ghost"
          icon={Save}
          onClick={saveCurrentProject}
          shortcut="mod+s"
          className="max-sm:hidden"
        >
          {projectId && !dirty ? "Saved" : "Save"}
        </Button>
        <Button variant="primary" icon={Download} onClick={() => setExportOpen(true)} shortcut="mod+e">
          Export
        </Button>
      </ToolActions>

      <div ref={stageRef} {...handlers} className={cn("absolute inset-0", over && "ring-2 ring-accent ring-inset")}>
        <Viewport
          base={baseBitmap}
          doc={doc}
          onChange={updateDoc}
          tool={viewportTool}
          selectedId={selectedId}
          onSelect={setSelectedId}
          view={view}
          setView={setView}
          styles={styles}
          assets={assetBitmaps}
          cropAspect={cropAspect}
          onCreated={(created) => {
            setSelectedId(created.id);
            if (created.type === "text") {
              setMode("text");
              setFocusText((n) => n + 1);
            } else if (created.type !== "drawing") {
              setMode("select");
            }
          }}
          spacePan={spacePan}
        />
        <div className="glass-floating absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-[12px] p-1">
          <IconButton
            icon={Minus}
            label="Zoom out"
            shortcut="mod+minus"
            size="xs"
            onClick={() => zoomTo(Math.max(0.02, view.zoom / 1.25))}
          />
          {[0.25, 0.5, 1, 2].map((z) => (
            <ShadcnButton
              key={z}
              type="button"
              variant={Math.abs(view.zoom - z) < 0.001 ? "default" : "ghost"}
              size="xs"
              onClick={() => zoomTo(z)}
              className="h-6 rounded-sm px-1.5 text-2xs tabular-nums"
            >
              {100 * z}%
            </ShadcnButton>
          ))}
          <IconButton
            icon={Plus}
            label="Zoom in"
            shortcut="mod+plus"
            size="xs"
            onClick={() => zoomTo(Math.min(32, 1.25 * view.zoom))}
          />
          <IconButton icon={Maximize} label="Fit to screen" shortcut="mod+0" size="xs" onClick={() => fitToScreen()} />
          <span className="w-12 text-center text-2xs text-secondary tabular-nums">{Math.round(100 * view.zoom)}%</span>
        </div>

        {isLarge && (
          <Notice
            tone="info"
            className="absolute top-3 left-1/2 w-[min(92%,440px)] -translate-x-1/2"
            title="Large image detected"
          >
            Preview quality has been reduced to keep editing responsive. Full resolution ({source.width} ×{" "}
            {source.height}) will be used during export.
          </Notice>
        )}
        {error && <ErrorNotice error={error} compact className="absolute top-3 right-3 w-80" onDismiss={() => setError(null)} />}
      </div>

      <ExportDialog
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        size={outSize}
        name={`${baseName(source.name)}-edited`}
        render={exportImage}
        defaultFormat={source.file.type === "image/png" ? "image/png" : "image/jpeg"}
      />
    </ToolLayout>
  );
}
