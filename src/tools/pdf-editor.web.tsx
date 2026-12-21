"use client";

import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  Highlighter,
  ImagePlus,
  Maximize,
  MoveHorizontal,
  PanelLeft,
  PanelRight,
  PenLine,
  Redo2,
  Search,
  ShieldOff,
  Signature,
  Trash2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Menubar } from "@/components/ui/menubar";
import { Toolbar, ToolbarButton, ToolbarSeparator } from "@/components/ui/toolbar";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, Notice } from "@/components/tool/kit/display";
import { FileDropZone, useFilePicker, usePasteFiles } from "@/components/tool/kit/files";
import { Input } from "@/components/tool/kit/inputs";
import { ProgressBar } from "@/components/tool/kit/progress";
import { Switch } from "@/components/tool/kit/switch";
import { toast } from "@/components/tool/kit/toast";
import { cn } from "@/lib/utils";
import { SignaturePad } from "@/components/tool/pdf-kit";
import { COMMON_ERRORS, baseName, buildZip, downloadBlob, formatBytes, type ErrorInfo } from "@/lib/files/helpers";
import { findInBoxes, pageText, type TextBox } from "@/lib/pdf/compare";
import {
  blankPage,
  displayedSize,
  initialState,
  pageFromSource,
  pageToView,
  translateElement,
  uid,
  type PdfEditorElement,
  type PdfEditorPage,
  type PdfEditorState,
} from "@/lib/pdf/editor-helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";
import { PdfOpenError } from "@/lib/pdf/render";
import { isAbortError } from "@/lib/workers/client";
import {
  DecorationsDialog,
  ExportPdfDialog,
  HelpDialog,
  PasswordDialog,
  PropertiesDialog,
  type ExportRequest,
} from "@/components/tool/pdf-editor/dialogs";
import {
  EDITOR_TOOLS,
  EditorInspector,
  MenuDropdown,
  PagesSidebar,
  toolDisplayName,
} from "@/components/tool/pdf-editor/inspector";
import { PdfEditorPageView } from "@/components/tool/pdf-editor/page-view";
import {
  DEFAULT_STYLE,
  PdfPasswordError,
  applyCommand,
  clearAllRecoverySessions,
  createHistory,
  createTextElement,
  deleteRecoverySession,
  getRecoveryEnabled,
  listRecoverySessions,
  loadRecoverySession,
  measureTextWidth,
  openPdfSource,
  placeCenterInPage,
  rasterizeImageAsset,
  rasterizeRedactedPage,
  readPdfOriginalMeta,
  saveRecoveryBlob,
  saveRecoverySession,
  setRecoveryEnabledPref,
  type DispatchCommand,
  type EditorCommand,
  type EditorHistory,
  type EditorStyleState,
  type EditorToolId,
  type FormWidget,
  type ImageAssetEntry,
  type PageApi,
  type PdfDocumentEntry,
  type PdfSessionSummary,
} from "@/components/tool/pdf-editor/types";

const EMPTY_IDS: string[] = [];
const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4];

function toolHint(tool: EditorToolId) {
  switch (tool) {
    case "select":
      return "Click to select · Shift-click to add · drag to move · double-click text to edit";
    case "edittext":
      return "Click a word or line on the page to replace it";
    case "text":
      return "Click where the text should go";
    case "pen":
    case "highlighter":
      return "Drag to draw";
    case "eraser":
      return "Drag over drawings to erase them";
    case "note":
      return "Click to place a comment";
    case "link":
      return "Drag over the area that should be clickable";
    case "redact":
      return "Drag over anything that must be removed for good";
    default:
      return "Drag on the page";
  }
}

export default function PdfEditorTool({ initial }: { initial?: { files?: File[] } }) {
  const [docs, setDocs] = useState<Map<string, PdfDocumentEntry>>(() => new Map());
  const [hist, setHist] = useState<EditorHistory | null>(null);
  const histRef = useRef(hist);
  histRef.current = hist;
  const docsRef = useRef(docs);
  docsRef.current = docs;
  const coalesceRef = useRef<string | undefined>(undefined);

  const [selection, setSelection] = useState<{ page: string | null; ids: string[] }>({ page: null, ids: [] });
  const selectionRef = useRef(selection);
  selectionRef.current = selection;

  const [selectedPages, setSelectedPages] = useState<string[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tool, setTool] = useState<EditorToolId>("select");
  const [style, setStyle] = useState<EditorStyleState>(DEFAULT_STYLE);
  const styleRef = useRef(style);
  styleRef.current = style;

  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState<"continuous" | "single">("continuous");
  const [activePageId, setActivePageId] = useState<string | null>(null);

  const [dialog, setDialog] = useState<"decorations" | "properties" | "export" | "signature" | "help" | null>(null);
  const [pwPrompt, setPwPrompt] = useState<{
    name: string;
    error: string | null;
    resolve: (pw: string | null) => void;
  } | null>(null);
  const [busy, setBusy] = useState<{ label: string; done?: number; total?: number } | null>(null);
  const [error, setError] = useState<ErrorInfo | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [widgetsByPage, setWidgetsByPage] = useState<Map<string, FormWidget[]>>(() => new Map());
  const [mobileDrawers, setMobileDrawers] = useState({ pages: false, inspector: false });
  const [search, setSearch] = useState({
    open: false,
    term: "",
    results: [] as Array<{ page: string; rect: { x: number; y: number; w: number; h: number } }>,
    index: 0,
    searched: "",
    busy: false,
  });

  const [recoveryEnabled, setRecoveryEnabled] = useState(true);
  const [recoverySessions, setRecoverySessions] = useState<PdfSessionSummary[]>([]);
  const [recoverySavedAt, setRecoverySavedAt] = useState<number | null>(null);
  const [lastExport, setLastExport] = useState<{ bytes: Uint8Array; name: string } | null>(null);
  const [assetTick, setAssetTick] = useState(0);

  const assetsRef = useRef<Map<string, ImageAssetEntry>>(new Map());
  const assetUrlsRef = useRef<Map<string, string>>(new Map());
  const textCacheRef = useRef<Map<string, Promise<{ boxes: TextBox[]; rotatedItems: number }>>>(new Map());
  const visibleRatiosRef = useRef<Map<string, number>>(new Map());
  const mainRef = useRef<HTMLElement | null>(null);
  const [scrollRoot, setScrollRoot] = useState<HTMLElement | null>(null);
  const sessionIdRef = useRef(uid("session"));
  const storedBlobIdsRef = useRef<Set<string>>(new Set());
  const exportedRevRef = useRef(0);
  const exportCtrlRef = useRef<AbortController | null>(null);
  const clipboardRef = useRef<PdfEditorElement[]>([]);
  const internalCopyActiveRef = useRef(false);

  useEffect(() => {
    const clearCopyFlag = () => {
      internalCopyActiveRef.current = false;
    };
    window.addEventListener("copy", clearCopyFlag);
    window.addEventListener("blur", clearCopyFlag);
    return () => {
      window.removeEventListener("copy", clearCopyFlag);
      window.removeEventListener("blur", clearCopyFlag);
    };
  }, []);

  const state: PdfEditorState | null = hist?.present ?? null;
  const pages = state?.pages ?? [];
  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0] ?? null;
  const activeIdx = activePage ? pages.indexOf(activePage) : -1;
  const firstDoc = useMemo(() => [...docs.values()][0] ?? null, [docs]);
  const baseDocName = firstDoc?.source.name ?? "document.pdf";

  useToolStatus(
    busy
      ? { tone: "busy", text: busy.label }
      : error
        ? { tone: "error", text: error.title }
        : state
          ? `${pages.length} page${pages.length === 1 ? "" : "s"}`
          : null,
  );

  const dispatch: DispatchCommand = useCallback((cmd: EditorCommand, coalesceKey?: string) => {
    const prevKey = coalesceRef.current;
    coalesceRef.current = coalesceKey;
    setHist((curr) => {
      if (!curr) return curr;
      const nextPresent = applyCommand(curr.present, cmd);
      if (nextPresent === curr.present) return curr;
      const coalesce = coalesceKey !== undefined && coalesceKey === prevKey && curr.past.length > 0;
      return {
        past: coalesce ? curr.past : [...curr.past, curr.present].slice(-200),
        present: nextPresent,
        future: [],
        revision: curr.revision + 1,
      };
    });
  }, []);

  const undo = useCallback(() => {
    coalesceRef.current = undefined;
    setHist((curr) =>
      curr && curr.past.length
        ? {
            past: curr.past.slice(0, -1),
            present: curr.past[curr.past.length - 1],
            future: [curr.present, ...curr.future],
            revision: curr.revision + 1,
          }
        : curr,
    );
    setEditingId(null);
  }, []);

  const redo = useCallback(() => {
    coalesceRef.current = undefined;
    setHist((curr) =>
      curr && curr.future.length
        ? {
            past: [...curr.past, curr.present],
            present: curr.future[0],
            future: curr.future.slice(1),
            revision: curr.revision + 1,
          }
        : curr,
    );
  }, []);

  const updateStyle = useCallback((patch: Partial<EditorStyleState>) => {
    setStyle((curr) => ({ ...curr, ...patch }));
  }, []);

  useEffect(() => {
    if (!state || !selection.page) return;
    const targetPage = state.pages.find((p) => p.id === selection.page);
    const validIds = selection.ids.filter((id) => targetPage?.elements.some((el) => el.id === id));
    if (!targetPage || validIds.length !== selection.ids.length) {
      setSelection({ page: targetPage ? targetPage.id : null, ids: validIds });
    }
  }, [state, selection]);

  useEffect(() => {
    if (state && activePageId && !state.pages.some((p) => p.id === activePageId)) {
      setActivePageId(state.pages[Math.min(activeIdx, state.pages.length - 1)]?.id ?? null);
    }
  }, [state, activePageId, activeIdx]);

  const visibleRafRef = useRef(0);
  const pageApi: PageApi = useMemo(
    () => ({
      dispatch,
      select: (pageId, ids, additive) => {
        setSelection((curr) => ({
          page: pageId,
          ids: additive && curr.page === pageId ? [...new Set([...curr.ids, ...ids])] : ids,
        }));
        setActivePageId(pageId);
      },
      setEditing: setEditingId,
      setTool,
      pageText: (page) => {
        if (!page.source) return Promise.resolve(null);
        const doc = docsRef.current.get(page.source.doc);
        if (!doc) return Promise.resolve(null);
        const key = `${page.source.doc}:${page.source.index}`;
        let cached = textCacheRef.current.get(key);
        if (!cached) {
          cached = pageText(doc.pdf, page.source.index);
          textCacheRef.current.set(key, cached);
        }
        return cached;
      },
      onVisible: (pageId, ratio) => {
        visibleRatiosRef.current.set(pageId, ratio);
        cancelAnimationFrame(visibleRafRef.current);
        visibleRafRef.current = requestAnimationFrame(() => {
          let bestId: string | null = null;
          let bestRatio = 0;
          for (const [id, r] of visibleRatiosRef.current) {
            if (r > bestRatio) {
              bestRatio = r;
              bestId = id;
            }
          }
          if (bestId && bestRatio > 0) setActivePageId((curr) => (curr === bestId ? curr : bestId));
        });
      },
      activate: (pageId) => setActivePageId(pageId),
      getStyle: () => styleRef.current,
      assetUrl: (assetId) => {
        let url = assetUrlsRef.current.get(assetId);
        const entry = assetsRef.current.get(assetId);
        if (!url && entry) {
          url = URL.createObjectURL(
            new Blob([entry.bytes as BlobPart], { type: entry.type === "png" ? "image/png" : "image/jpeg" }),
          );
          assetUrlsRef.current.set(assetId, url);
        }
        return url;
      },
    }),
    [dispatch],
  );

  const askPassword = (name: string, errMsg: string | null) =>
    new Promise<string | null>((resolve) => setPwPrompt({ name, error: errMsg, resolve }));

  const openFileWithPrompt = async (file: Blob, name: string): Promise<PdfDocumentEntry | null> => {
    let pw: string | undefined;
    for (;;) {
      try {
        const res = await openPdfSource(file, name, pw);
        return {
          source: res.source,
          pdf: res.pdf,
          info: res.info,
          notes: res.notes,
          original: await readPdfOriginalMeta(res.pdf),
        };
      } catch (err) {
        if (!(err instanceof PdfPasswordError)) throw err;
        const entered = await askPassword(name, pw === undefined ? null : "That password is not correct.");
        setPwPrompt(null);
        if (entered === null) return null;
        pw = entered;
      }
    }
  };

  const extractFormWidgets = async (doc: PdfDocumentEntry) => {
    if (!doc.info.hasForms || doc.info.xfa) return;
    const map = new Map<string, FormWidget[]>();
    for (let i = 0; i < doc.source.pages.length; i++) {
      const page = await doc.pdf.getPage(i + 1);
      const [vx0, vy0, , vy1] = page.view;
      const pageH = vy1 - vy0;
      const list: FormWidget[] = [];
      for (const annot of await page.getAnnotations({ intent: "display" })) {
        if (annot.subtype !== "Widget" || typeof annot.fieldName !== "string" || annot.hidden) continue;
        const [x0, y0, x1, y1] = annot.rect;
        const rect = { x: x0 - vx0, y: pageH - (y1 - vy0), w: x1 - x0, h: y1 - y0, name: annot.fieldName, readOnly: !!annot.readOnly };
        if (annot.fieldType === "Tx") {
          list.push({
            ...rect,
            type: "text",
            multiline: !!annot.multiLine,
            initial: typeof annot.fieldValue === "string" ? annot.fieldValue : "",
          });
        } else if (annot.fieldType === "Btn" && annot.checkBox) {
          list.push({
            ...rect,
            type: "checkbox",
            exportValue: String(annot.exportValue ?? "Yes"),
            initial: !!annot.fieldValue && annot.fieldValue !== "Off",
          });
        } else if (annot.fieldType === "Btn" && annot.radioButton) {
          list.push({
            ...rect,
            type: "radio",
            exportValue: String(annot.buttonValue ?? ""),
            initial: typeof annot.fieldValue === "string" ? annot.fieldValue : "",
          });
        } else if (annot.fieldType === "Ch") {
          const opts = (annot.options ?? []).map(
            (o: { displayValue?: string; exportValue?: string }) => o.displayValue ?? o.exportValue ?? "",
          );
          list.push({
            ...rect,
            type: "choice",
            options: opts,
            multiSelect: !!annot.multiSelect,
            initial: Array.isArray(annot.fieldValue)
              ? annot.multiSelect
                ? (annot.fieldValue as string[])
                : String(annot.fieldValue[0] ?? "")
              : String(annot.fieldValue ?? ""),
          });
        }
      }
      if (list.length) map.set(`${doc.source.id}:${i}`, list);
      page.cleanup();
    }
    setWidgetsByPage(map);
  };

  const cleanupResources = () => {
    for (const entry of docsRef.current.values()) void entry.pdf.loadingTask.destroy();
    for (const url of assetUrlsRef.current.values()) URL.revokeObjectURL(url);
    assetUrlsRef.current.clear();
    assetsRef.current.clear();
    textCacheRef.current.clear();
    visibleRatiosRef.current.clear();
    storedBlobIdsRef.current.clear();
    setWidgetsByPage(new Map());
  };

  const loadFiles = async (incoming: File[], mode: "replace" | "append") => {
    const pdfs = incoming.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (!pdfs.length) {
      toast("Choose a PDF file", "error");
      return;
    }
    const currHist = histRef.current;
    if (
      mode === "replace" &&
      currHist &&
      currHist.revision !== exportedRevRef.current &&
      !window.confirm("Open another PDF? Edits to the current document that you haven't exported will be lost.")
    ) {
      return;
    }
    setError(null);
    setBusy({ label: "Opening…" });
    try {
      const opened: PdfDocumentEntry[] = [];
      for (const file of pdfs) {
        const entry = await openFileWithPrompt(file, file.name);
        if (entry) opened.push(entry);
      }
      if (!opened.length) return;
      if (mode !== "replace" && histRef.current) {
        setDocs((curr) => new Map([...curr, ...opened.map((d) => [d.source.id, d] as const)]));
        const addedPages = opened.flatMap((d) => d.source.pages.map((_, idx) => pageFromSource(d.source, idx)));
        dispatch({ type: "insertPages", at: activeIdx + 1, pages: addedPages });
        toast(`Added ${addedPages.length} page${addedPages.length === 1 ? "" : "s"}`);
      } else {
        cleanupResources();
        setDocs(new Map(opened.map((d) => [d.source.id, d] as const)));
        const initState = initialState(opened.map((d) => d.source));
        setHist(createHistory(initState));
        sessionIdRef.current = uid("session");
        exportedRevRef.current = 0;
        setSelection({ page: null, ids: [] });
        setActivePageId(initState.pages[0]?.id ?? null);
        setNotes(opened.flatMap((d) => d.notes ?? []));
        setLastExport(null);
        setSearch((s) => ({ ...s, results: [], searched: "" }));
        void extractFormWidgets(opened[0]);
      }
    } catch (err) {
      setError(
        err instanceof PdfOpenError
          ? COMMON_ERRORS.pdfOpen
          : {
              title: "This PDF couldn't be opened.",
              reason: (err as Error)?.message || "It may be damaged.",
              action: "Try another file, or repair it with Optimize PDF first.",
            },
      );
    } finally {
      setBusy(null);
    }
  };

  const loadedInitialRef = useRef(false);
  useEffect(() => {
    if (!loadedInitialRef.current && initial?.files?.length) {
      loadedInitialRef.current = true;
      void loadFiles(initial.files, "replace");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial]);

  const refreshSessions = useCallback(() => {
    void listRecoverySessions().then(setRecoverySessions);
  }, []);

  useEffect(() => {
    refreshSessions();
    void getRecoveryEnabled().then(setRecoveryEnabled);
  }, [refreshSessions]);

  const restoreSession = async (sessionId: string) => {
    setBusy({ label: "Restoring…" });
    try {
      const restored = await loadRecoverySession(sessionId);
      if (!restored) {
        await deleteRecoverySession(sessionId);
        refreshSessions();
        toast("That recovery copy is incomplete and was removed", "error");
        return;
      }
      cleanupResources();
      const restoredDocs = new Map<string, PdfDocumentEntry>();
      for (const ref of restored.record.blobs) {
        const data = restored.blobs.get(ref.id);
        if (!data) continue;
        if (ref.kind === "pdf") {
          const doc = await openPdfSource(new Blob([data as BlobPart]), ref.name ?? "document.pdf");
          const source = { ...doc.source, id: ref.id, name: ref.name ?? doc.source.name };
          restoredDocs.set(ref.id, {
            source,
            pdf: doc.pdf,
            info: doc.info,
            original: await readPdfOriginalMeta(doc.pdf),
          });
        } else {
          assetsRef.current.set(ref.id, {
            id: ref.id,
            bytes: data,
            type: ref.kind,
            width: ref.width ?? 1,
            height: ref.height ?? 1,
          });
        }
        storedBlobIdsRef.current.add(ref.id);
      }
      setDocs(restoredDocs);
      setHist(createHistory(restored.record.state));
      sessionIdRef.current = sessionId;
      exportedRevRef.current = -1;
      setActivePageId(restored.record.state.pages[0]?.id ?? null);
      setAssetTick((n) => n + 1);
      setNotes(["Restored your unsaved edits from this browser's recovery copy."]);
      const first = [...restoredDocs.values()][0];
      if (first) void extractFormWidgets(first);
    } catch {
      setError({
        title: "The recovery copy couldn't be restored.",
        reason: "It may have been written by an older version or be damaged.",
        action: "Delete it and open the original PDF again.",
      });
    } finally {
      setBusy(null);
    }
  };

  const closeDocument = async () => {
    const curr = histRef.current;
    if (
      curr &&
      curr.revision !== exportedRevRef.current &&
      !window.confirm("Close this document? Edits you haven't exported will be lost.")
    ) {
      return;
    }
    await deleteRecoverySession(sessionIdRef.current).catch(() => {});
    cleanupResources();
    setDocs(new Map());
    setHist(null);
    setSelection({ page: null, ids: [] });
    setNotes([]);
    setLastExport(null);
    refreshSessions();
  };

  useEffect(() => {
    if (!hist || !recoveryEnabled) return;
    const timer = setTimeout(async () => {
      try {
        const sid = sessionIdRef.current;
        for (const doc of docsRef.current.values()) {
          if (!storedBlobIdsRef.current.has(doc.source.id)) {
            await saveRecoveryBlob(sid, doc.source.id, doc.source.bytes);
            storedBlobIdsRef.current.add(doc.source.id);
          }
        }
        for (const asset of assetsRef.current.values()) {
          if (!storedBlobIdsRef.current.has(asset.id)) {
            await saveRecoveryBlob(sid, asset.id, asset.bytes);
            storedBlobIdsRef.current.add(asset.id);
          }
        }
        const docList = [...docsRef.current.values()];
        const assetList = [...assetsRef.current.values()];
        await saveRecoverySession({
          id: sid,
          name: docList[0]?.source.name ?? "Blank document",
          updatedAt: Date.now(),
          pageCount: hist.present.pages.length,
          bytes:
            docList.reduce((sum, d) => sum + d.source.bytes.byteLength, 0) +
            assetList.reduce((sum, a) => sum + a.bytes.byteLength, 0),
          state: hist.present,
          blobs: [
            ...docList.map((d) => ({ id: d.source.id, name: d.source.name, kind: "pdf" as const, pages: d.source.pages })),
            ...assetList.map((a) => ({ id: a.id, kind: a.type, width: a.width, height: a.height })),
          ],
        });
        setRecoverySavedAt(Date.now());
      } catch {
        setRecoverySavedAt(null);
      }
    }, 1200);
    return () => clearTimeout(timer);
  }, [hist, recoveryEnabled, docs, assetTick]);

  const toggleRecovery = async (enabled: boolean) => {
    setRecoveryEnabled(enabled);
    await setRecoveryEnabledPref(enabled);
    if (!enabled) {
      await deleteRecoverySession(sessionIdRef.current).catch(() => {});
      storedBlobIdsRef.current.clear();
      setRecoverySavedAt(null);
      toast("Recovery copy deleted from this browser");
    }
  };

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      const curr = histRef.current;
      if (curr && curr.revision !== exportedRevRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => () => cleanupResources(), []);

  const selectedElements = useMemo(() => {
    const page = pages.find((p) => p.id === selection.page);
    return page ? page.elements.filter((el) => selection.ids.includes(el.id)) : [];
  }, [pages, selection]);

  const addElementOnPage = (el: PdfEditorElement, pageId = activePage?.id) => {
    if (!pageId) return;
    dispatch({ type: "addElement", page: pageId, element: el });
    setSelection({ page: pageId, ids: [el.id] });
    setTool("select");
  };

  const insertImageFile = async (blob: Blob, isSignature = false, knownRatio?: number) => {
    if (!activePage) return;
    try {
      const asset = await rasterizeImageAsset(blob);
      assetsRef.current.set(asset.id, asset);
      setAssetTick((n) => n + 1);
      const disp = displayedSize(activePage);
      const ratio = knownRatio ?? asset.width / asset.height;
      const w = Math.min(disp.w * (isSignature ? 0.3 : 0.45), 0.75 * asset.width);
      let h = w / ratio;
      let finalW = w;
      if (h > 0.6 * disp.h) {
        h = 0.6 * disp.h;
        finalW = h * ratio;
      }
      const pos = placeCenterInPage(
        activePage,
        { x: disp.w / 2 - finalW / 2, y: (isSignature ? 0.78 * disp.h : disp.h / 2) - h / 2 },
        finalW,
        h,
      );
      addElementOnPage({
        id: uid("el"),
        kind: "image",
        ...pos,
        w: finalW,
        h,
        rotation: (360 - activePage.rotation) % 360,
        opacity: 1,
        asset: asset.id,
        signature: isSignature,
      });
    } catch {
      toast("This image format can't be decoded by your browser", "error");
    }
  };

  const imgPicker = useFilePicker({
    accept: "image/png,image/jpeg,image/webp,image/gif,image/bmp,image/avif,image/svg+xml",
    onFiles: (files) => files[0] && void insertImageFile(files[0]),
  });
  const sigImgPicker = useFilePicker({
    accept: "image/png,image/jpeg,image/webp",
    onFiles: (files) => files[0] && void insertImageFile(files[0], true),
  });
  const replacePdfPicker = useFilePicker({
    accept: "application/pdf,.pdf",
    multiple: true,
    onFiles: (files) => void loadFiles(files, "replace"),
  });
  const appendPdfPicker = useFilePicker({
    accept: "application/pdf,.pdf",
    multiple: true,
    onFiles: (files) => void loadFiles(files, "append"),
  });

  const deleteSelection = useCallback(() => {
    const sel = selectionRef.current;
    if (sel.page && sel.ids.length) {
      dispatch({ type: "deleteElements", page: sel.page, ids: sel.ids });
    }
    setSelection({ page: sel.page, ids: [] });
  }, [dispatch]);

  const cloneTranslated = (list: PdfEditorElement[], shift: number) =>
    list.map((el) => ({ ...translateElement(structuredClone(el), shift, shift), id: uid("el") }));

  const duplicateSelection = () => {
    if (!selection.page || !selectedElements.length) return;
    const copies = cloneTranslated(selectedElements, 12);
    dispatch({
      type: "batch",
      commands: copies.map((el) => ({ type: "addElement", page: selection.page!, element: el })),
    });
    setSelection({ page: selection.page, ids: copies.map((el) => el.id) });
  };

  const copySelection = () => {
    if (!selectedElements.length) return false;
    clipboardRef.current = structuredClone(selectedElements);
    internalCopyActiveRef.current = true;
    toast(`Copied ${selectedElements.length} item${selectedElements.length > 1 ? "s" : ""}`);
    return true;
  };

  const pasteClipboard = () => {
    if (!activePage || !clipboardRef.current.length) return;
    const copies = cloneTranslated(clipboardRef.current, 12);
    clipboardRef.current = copies;
    dispatch({
      type: "batch",
      commands: copies.map((el) => ({ type: "addElement", page: activePage.id, element: el })),
    });
    setSelection({ page: activePage.id, ids: copies.map((el) => el.id) });
  };

  usePasteFiles(
    (files) => {
      const pdfs = files.filter((f) => /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name));
      if (pdfs.length) void loadFiles(pdfs, state ? "append" : "replace");
      const img = files.find((f) => f.type.startsWith("image/"));
      if (img && state) void insertImageFile(img);
    },
    true,
    (text) => {
      if (!activePage) return;
      const st = styleRef.current;
      const draft = createTextElement({ x: 0, y: 0 }, st, (360 - activePage.rotation) % 360, {
        text: text.slice(0, 5000),
        w: 320,
        h: 1.3 * st.fontSize * Math.min(40, text.split("\n").length),
      });
      addElementOnPage({ ...draft, ...placeCenterInPage(activePage, { x: 48, y: 72 }, draft.w, draft.h) });
    },
  );

  const scrollToPage = useCallback((pageId: string, yOffset = 0) => {
    setActivePageId(pageId);
    requestAnimationFrame(() => {
      const container = mainRef.current;
      const target = container?.querySelector<HTMLElement>(`[data-page-id="${pageId}"]`);
      if (!container || !target) return;
      const top = target.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      container.scrollTo({ top: Math.max(0, top - 16 + yOffset) });
    });
  }, []);

  const scrollToMatch = (match: { page: string; rect: { x: number; y: number; w: number; h: number } }) => {
    const targetPage = histRef.current?.present.pages.find((p) => p.id === match.page);
    if (!targetPage) return;
    const pt = pageToView({ x: match.rect.x + match.rect.w / 2, y: match.rect.y + match.rect.h / 2 }, targetPage);
    scrollToPage(match.page, pt.y * zoom - (mainRef.current?.clientHeight ?? 600) / 3);
  };

  const stepPage = (delta: number) => {
    const nextPage = pages[Math.max(0, Math.min(pages.length - 1, activeIdx + delta))];
    if (nextPage) scrollToPage(nextPage.id);
  };

  const duplicatePage = (pageId: string) => {
    const target = pages.find((p) => p.id === pageId);
    if (!target) return;
    dispatch({
      type: "duplicatePage",
      id: pageId,
      copy: {
        ...structuredClone(target),
        id: uid("page"),
        elements: target.elements.map((el) => ({ ...structuredClone(el), id: uid("el") })),
      },
    });
  };

  const deletePages = (ids: string[]) => {
    if (ids.length >= pages.length) {
      toast("A PDF needs at least one page", "error");
      return;
    }
    dispatch({ type: "deletePages", ids });
    setSelectedPages([]);
  };

  const insertBlankPage = () => {
    const refPage = activePage ?? pages[0];
    const page = refPage
      ? blankPage(
          refPage.rotation % 180 ? refPage.height : refPage.width,
          refPage.rotation % 180 ? refPage.width : refPage.height,
        )
      : blankPage();
    dispatch({ type: "insertPages", at: activeIdx + 1, pages: [page] });
    scrollToPage(page.id);
  };

  const applyZoom = useCallback((next: number) => setZoom(Math.max(0.1, Math.min(5, Math.round(100 * next) / 100))), []);
  const stepZoom = (dir: 1 | -1) =>
    applyZoom(
      dir > 0
        ? (ZOOM_STEPS.find((z) => z > zoom + 0.001) ?? 5)
        : ([...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.001) ?? 0.1),
    );
  const fitZoom = (kind: "width" | "page") => {
    const container = mainRef.current;
    if (!container || !activePage) return;
    const disp = displayedSize(activePage);
    const fitW = (container.clientWidth - 76) / disp.w;
    const fitH = (container.clientHeight - 76) / disp.h;
    applyZoom(kind === "width" ? fitW : Math.min(fitW, fitH));
  };

  const scrollFracRef = useRef(0);
  const prevZoomRef = useRef(zoom);
  if (prevZoomRef.current !== zoom && mainRef.current) {
    const el = mainRef.current;
    scrollFracRef.current = el.scrollHeight ? el.scrollTop / el.scrollHeight : 0;
  }
  useLayoutEffect(() => {
    if (prevZoomRef.current === zoom) return;
    prevZoomRef.current = zoom;
    const el = mainRef.current;
    if (el) el.scrollTop = scrollFracRef.current * el.scrollHeight;
  }, [zoom]);

  const fittedSessionRef = useRef<string | null>(null);
  useEffect(() => {
    const firstPage = pages[0];
    if (!firstPage || fittedSessionRef.current === sessionIdRef.current || !mainRef.current) return;
    fittedSessionRef.current = sessionIdRef.current;
    const disp = displayedSize(firstPage);
    applyZoom(Math.min(1.25, (mainRef.current.clientWidth - 76) / disp.w));
  }, [pages, applyZoom]);

  const runSearch = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSearch((s) => ({ ...s, results: [], searched: "", index: 0 }));
      return;
    }
    setSearch((s) => ({ ...s, busy: true }));
    const results: Array<{ page: string; rect: { x: number; y: number; w: number; h: number } }> = [];
    for (const page of histRef.current?.present.pages ?? []) {
      const txt = await pageApi.pageText(page);
      if (txt) {
        for (const rect of findInBoxes(txt.boxes, trimmed, (s, box) =>
          measureTextWidth(s, box.font, box.bold, box.italic, 100),
        )) {
          results.push({ page: page.id, rect });
        }
      }
    }
    setSearch((s) => ({ ...s, results, index: 0, searched: trimmed, busy: false }));
    if (results[0]) scrollToMatch(results[0]);
  };

  const stepMatch = (delta: number) => {
    if (!search.results.length) return;
    const nextIdx = (search.index + delta + search.results.length) % search.results.length;
    setSearch((s) => ({ ...s, index: nextIdx }));
    scrollToMatch(search.results[nextIdx]);
  };

  const hitsByPage = useMemo(() => {
    const map = new Map<string, Array<{ x: number; y: number; w: number; h: number }>>();
    for (const r of search.results) map.set(r.page, [...(map.get(r.page) ?? []), r.rect]);
    return map;
  }, [search.results]);
  const activeHit = search.results[search.index] ?? null;

  const markAllSearchMatches = (action: "highlight" | "redact") => {
    const commands: EditorCommand[] = search.results.map((m) =>
      action === "redact"
        ? { type: "addRedaction", page: m.page, rect: m.rect }
        : {
            type: "addElement",
            page: m.page,
            element: {
              id: uid("el"),
              kind: "highlight",
              ...m.rect,
              rotation: 0,
              opacity: 0.4,
              color: styleRef.current.highlight,
            },
          },
    );
    dispatch({ type: "batch", commands });
    toast(
      action === "redact"
        ? `Marked ${commands.length} match${commands.length === 1 ? "" : "es"} for redaction`
        : `Highlighted ${commands.length} match${commands.length === 1 ? "" : "es"}`,
    );
    if (action === "redact") setSearch((s) => ({ ...s, results: [] }));
  };

  const handleExport = async (req: ExportRequest) => {
    const currHist = histRef.current;
    if (!currHist) return;
    setDialog(null);
    const currState = currHist.present;
    const targetIds = req.kind === "all" ? currState.pages.map((p) => p.id) : req.kind === "pages" ? req.ids : req.groups.flat();
    const targetPages = currState.pages.filter((p) => targetIds.includes(p.id));
    const ctrl = new AbortController();
    exportCtrlRef.current = ctrl;
    try {
      const rasterized: Record<string, { type: "jpg" | "png"; bytes: Uint8Array }> = {};
      const redactedSourcePages = targetPages.filter((p) => p.redactions.length && p.source);
      for (const [idx, pageModel] of redactedSourcePages.entries()) {
        setBusy({
          label: `Removing redacted content (page ${idx + 1} of ${redactedSourcePages.length})…`,
          done: idx,
          total: redactedSourcePages.length,
        });
        const entry = docsRef.current.get(pageModel.source!.doc)!;
        rasterized[pageModel.id] = await rasterizeRedactedPage(entry.pdf, pageModel, pageModel.source!.index, ctrl.signal);
        if (ctrl.signal.aborted) throw new DOMException("Aborted", "AbortError");
      }

      const usedDocIds = new Set(targetPages.map((p) => p.source?.doc).filter(Boolean));
      const usedAssetIds = new Set(
        targetPages.flatMap((p) =>
          p.elements.flatMap((el) => (el.kind === "image" ? [el.asset] : [])),
        ),
      );
      const sources = [...docsRef.current.values()]
        .filter((d) => usedDocIds.has(d.source.id))
        .map((d) => ({ id: d.source.id, bytes: d.source.bytes }));
      const assets = [...assetsRef.current.values()].filter((a) => usedAssetIds.has(a.id));
      const nameRoot = baseName(baseDocName) || "document";

      const runExport = (pageIds?: string[]) =>
        pdfOps.call<{ bytes: Uint8Array; warnings: string[] }>(
          "editorExport",
          { state: currState, sources, assets, rasterized, pageIds },
          {
            signal: ctrl.signal,
            onProgress: (p) => setBusy({ label: "Building PDF…", done: p.done, total: p.total }),
          },
        );

      setBusy({ label: "Building PDF…" });
      const warnSet = new Set<string>();
      if (req.kind === "split") {
        const entries: Array<{ name: string; data: Uint8Array }> = [];
        const padLen = String(req.groups.length).length;
        for (const [idx, group] of req.groups.entries()) {
          setBusy({
            label: `Building PDF ${idx + 1} of ${req.groups.length}…`,
            done: idx,
            total: req.groups.length,
          });
          const res = await runExport(group);
          res.warnings.forEach((w) => warnSet.add(w));
          entries.push({ name: `${nameRoot}-part-${String(idx + 1).padStart(padLen, "0")}.pdf`, data: res.bytes });
        }
        downloadBlob(await buildZip(entries), `${nameRoot}-split.zip`);
        toast(`Created ${entries.length} PDFs`);
      } else {
        const res = await runExport(req.kind === "pages" ? req.ids : undefined);
        res.warnings.forEach((w) => warnSet.add(w));
        const filename = req.kind === "all" ? `${nameRoot}-edited.pdf` : `${nameRoot}-pages.pdf`;
        downloadBlob(pdfBlob(res.bytes), filename);
        setLastExport({ bytes: res.bytes, name: filename });
        if (req.kind === "all") exportedRevRef.current = currHist.revision;
        toast(`Saved ${filename} (${formatBytes(res.bytes.byteLength)})`);
      }
      if (warnSet.size) setNotes((curr) => [...new Set([...curr, ...warnSet])]);
    } catch (err) {
      if (!isAbortError(err)) {
        setError({
          title: "Export failed.",
          reason: (err as Error)?.message || "The PDF could not be built.",
          action: "Nothing was changed. Try again, or export fewer pages at once.",
        });
      }
    } finally {
      setBusy(null);
      exportCtrlRef.current = null;
    }
  };

  useEffect(() => {
    if (!state) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === "s") {
        e.preventDefault();
        setDialog("export");
        return;
      }
      if (mod && key === "f") {
        e.preventDefault();
        setSearch((s) => ({ ...s, open: true }));
        requestAnimationFrame(() => document.getElementById("pdf-editor-search")?.focus());
        return;
      }
      if (inInput || dialog || pwPrompt || target?.closest('[role="menu"]')) return;

      if (mod && key === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && key === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (mod && (key === "=" || key === "+")) {
        e.preventDefault();
        stepZoom(1);
        return;
      }
      if (mod && key === "-") {
        e.preventDefault();
        stepZoom(-1);
        return;
      }
      if (mod && key === "0") {
        e.preventDefault();
        applyZoom(1);
        return;
      }
      if (mod && key === "c" && copySelection()) {
        e.preventDefault();
        return;
      }
      if (mod && key === "d") {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if (mod && key === "v" && internalCopyActiveRef.current && clipboardRef.current.length) {
        e.preventDefault();
        pasteClipboard();
        return;
      }
      if (mod && key === "a" && activePage) {
        e.preventDefault();
        setSelection({ page: activePage.id, ids: activePage.elements.map((el) => el.id) });
        return;
      }

      const sole = selectedElements.length === 1 ? selectedElements[0] : null;
      if (mod && sole?.kind === "text" && (key === "b" || key === "i" || key === "u")) {
        e.preventDefault();
        const attr = key === "b" ? "bold" : key === "i" ? "italic" : "underline";
        dispatch({ type: "updateElement", page: selection.page!, id: sole.id, patch: { [attr]: !sole[attr] } });
        return;
      }
      if (mod) return;

      if ((e.key === "Delete" || e.key === "Backspace") && selectedElements.length) {
        e.preventDefault();
        deleteSelection();
        return;
      }
      if (e.key === "Escape") {
        setSelection((curr) => ({ ...curr, ids: [] }));
        setTool("select");
        return;
      }
      if (e.key === "PageDown") {
        e.preventDefault();
        stepPage(1);
        return;
      }
      if (e.key === "PageUp") {
        e.preventDefault();
        stepPage(-1);
        return;
      }
      if (e.key === "Enter" && sole?.kind === "text") {
        e.preventDefault();
        setEditingId(sole.id);
        return;
      }
      if (e.key.startsWith("Arrow") && selectedElements.length) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        dispatch(
          {
            type: "batch",
            commands: selectedElements.map((el) => ({
              type: "replaceElement",
              page: selection.page!,
              element: translateElement(el, dx, dy),
            })),
          },
          `nudge:${selection.ids.join()}`,
        );
        return;
      }
      const toolDef = EDITOR_TOOLS.find((t) => t.key === key);
      if (toolDef && !e.altKey) setTool(toolDef.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const isDirty = !!hist && hist.revision !== exportedRevRef.current;
  const redactedPagesCount = pages.filter((p) => p.redactions.length).length;
  const hasForms = widgetsByPage.size > 0;

  if (!state) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto grid max-w-3xl gap-5 p-4 md:p-8">
          {replacePdfPicker.input}
          <FileDropZone
            onFiles={(files) => void loadFiles(files, "replace")}
            accept="application/pdf,.pdf"
            multiple
            title="Drop a PDF to edit"
            hint="Several PDFs are merged into one document. Files never leave this device."
          />
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={FilePlus2}
              onClick={() => {
                cleanupResources();
                setDocs(new Map());
                const blank = { ...initialState([]), pages: [blankPage()] };
                setHist(createHistory(blank));
                sessionIdRef.current = uid("session");
                exportedRevRef.current = 0;
                setActivePageId(blank.pages[0].id);
                setNotes([]);
              }}
            >
              Start with a blank page
            </Button>
          </div>
          {busy && <ProgressBar value={null} label={busy.label} />}
          {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
          {recoverySessions.length > 0 && (
            <section className="card-flat grid gap-2 p-4">
              <div className="flex items-center justify-between">
                <h2 className="label">Unsaved sessions in this browser</h2>
                <Button
                  size="xs"
                  variant="ghost"
                  icon={Trash2}
                  onClick={async () => {
                    await clearAllRecoverySessions();
                    refreshSessions();
                  }}
                >
                  Delete all
                </Button>
              </div>
              {recoverySessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-border bg-[var(--surface)] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold">{sess.name}</div>
                    <div className="text-xs text-[var(--ink-3)]">
                      {sess.pageCount} pages · {formatBytes(sess.bytes)} · {new Date(sess.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <Button size="sm" variant="primary" onClick={() => void restoreSession(sess.id)}>
                      Restore
                    </Button>
                    <IconButton
                      icon={Trash2}
                      label={`Delete recovery copy of ${sess.name}`}
                      onClick={async () => {
                        await deleteRecoverySession(sess.id);
                        refreshSessions();
                      }}
                    />
                  </div>
                </div>
              ))}
              <p className="text-xs text-[var(--ink-3)]">
                Recovery copies are stored only in this browser (IndexedDB) and deleted when you close the document.
              </p>
            </section>
          )}
          <PasswordDialog
            open={!!pwPrompt}
            name={pwPrompt?.name ?? ""}
            error={pwPrompt?.error ?? null}
            onSubmit={(pw) => pwPrompt?.resolve(pw)}
            onCancel={() => pwPrompt?.resolve(null)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col" data-pdf-editor>
      {replacePdfPicker.input}
      {appendPdfPicker.input}
      {imgPicker.input}
      {sigImgPicker.input}
      <ToolActions>
        <Button variant="primary" size="sm" icon={Download} onClick={() => setDialog("export")} disabled={!!busy}>
          Export PDF
        </Button>
      </ToolActions>

      <div className="flex shrink-0 flex-wrap items-center gap-x-1 gap-y-1 border-b border-border bg-card px-2 py-1">
        <Menubar aria-label="Editor menu" className="h-auto border-0 bg-transparent p-0 shadow-none">
          <MenuDropdown
            label="File"
            items={[
              { label: "Open PDF…", shortcut: "", onSelect: replacePdfPicker.open },
              { label: "Add pages from PDF (merge)…", onSelect: appendPdfPicker.open },
              "separator",
              { label: "Export / download PDF…", shortcut: "⌘/Ctrl S", onSelect: () => setDialog("export") },
              {
                label: "Extract selected pages",
                disabled: selectedPages.length === 0,
                onSelect: () =>
                  void handleExport({
                    kind: "pages",
                    ids: pages.filter((p) => selectedPages.includes(p.id)).map((p) => p.id),
                  }),
              },
              {
                label: "Open the last exported PDF",
                disabled: !lastExport,
                onSelect: () =>
                  lastExport &&
                  void loadFiles(
                    [new File([lastExport.bytes as BlobPart], lastExport.name, { type: "application/pdf" })],
                    "replace",
                  ),
              },
              "separator",
              { label: "Document properties…", onSelect: () => setDialog("properties") },
              {
                label: "Keep a recovery copy in this browser",
                checked: recoveryEnabled,
                onSelect: () => void toggleRecovery(!recoveryEnabled),
              },
              "separator",
              { label: "Close document", onSelect: () => void closeDocument() },
            ]}
          />
          <MenuDropdown
            label="Edit"
            items={[
              { label: "Undo", shortcut: "⌘/Ctrl Z", disabled: !hist?.past.length, onSelect: undo },
              { label: "Redo", shortcut: "⌘/Ctrl ⇧Z", disabled: !hist?.future.length, onSelect: redo },
              "separator",
              { label: "Copy", shortcut: "⌘/Ctrl C", disabled: !selectedElements.length, onSelect: copySelection },
              { label: "Paste", shortcut: "⌘/Ctrl V", disabled: !clipboardRef.current.length, onSelect: pasteClipboard },
              {
                label: "Duplicate",
                shortcut: "⌘/Ctrl D",
                disabled: !selectedElements.length,
                onSelect: duplicateSelection,
              },
              { label: "Delete", shortcut: "Del", disabled: !selectedElements.length, onSelect: deleteSelection },
              {
                label: "Select all on page",
                shortcut: "⌘/Ctrl A",
                onSelect: () => activePage && setSelection({ page: activePage.id, ids: activePage.elements.map((e) => e.id) }),
              },
              "separator",
              { label: "Search…", shortcut: "⌘/Ctrl F", onSelect: () => setSearch((s) => ({ ...s, open: true })) },
            ]}
          />
          <MenuDropdown
            label="View"
            items={[
              { label: "Zoom in", shortcut: "⌘/Ctrl +", onSelect: () => stepZoom(1) },
              { label: "Zoom out", shortcut: "⌘/Ctrl −", onSelect: () => stepZoom(-1) },
              { label: "Actual size", shortcut: "⌘/Ctrl 0", onSelect: () => applyZoom(1) },
              { label: "Fit width", onSelect: () => fitZoom("width") },
              { label: "Fit page", onSelect: () => fitZoom("page") },
              "separator",
              {
                label: "Continuous scrolling",
                checked: viewMode === "continuous",
                onSelect: () => setViewMode("continuous"),
              },
              { label: "Single page", checked: viewMode === "single", onSelect: () => setViewMode("single") },
            ]}
          />
          <MenuDropdown
            label="Page"
            items={[
              { label: "Insert blank page after", onSelect: insertBlankPage },
              { label: "Duplicate page", disabled: !activePage, onSelect: () => activePage && duplicatePage(activePage.id) },
              { label: "Delete page", disabled: pages.length <= 1, onSelect: () => activePage && deletePages([activePage.id]) },
              {
                label: "Rotate right",
                onSelect: () =>
                  activePage &&
                  dispatch({
                    type: "rotatePages",
                    ids: selectedPages.length ? selectedPages : [activePage.id],
                    by: 90,
                  }),
              },
              {
                label: "Rotate left",
                onSelect: () =>
                  activePage &&
                  dispatch({
                    type: "rotatePages",
                    ids: selectedPages.length ? selectedPages : [activePage.id],
                    by: -90,
                  }),
              },
              "separator",
              {
                label: "Header, footer, page numbers, watermark…",
                onSelect: () => setDialog("decorations"),
              },
            ]}
          />
          <MenuDropdown label="Help" items={[{ label: "Shortcuts and limits", onSelect: () => setDialog("help") }]} />
        </Menubar>

        <span className="mx-1 hidden h-6 w-px bg-border md:block" />
        <IconButton icon={Undo2} label="Undo" shortcut="mod+z" disabled={!hist?.past.length} onClick={undo} />
        <IconButton icon={Redo2} label="Redo" shortcut="mod+shift+z" disabled={!hist?.future.length} onClick={redo} />
        <span className="mx-1 h-6 w-px bg-border" />
        <IconButton icon={ZoomOut} label="Zoom out" shortcut="mod+-" onClick={() => stepZoom(-1)} />
        <Button
          variant="ghost"
          size="xs"
          className="h-8 min-w-14 px-1 font-mono tabular-nums"
          onClick={() => applyZoom(1)}
          aria-label={`Zoom ${Math.round(100 * zoom)} percent. Reset to 100%`}
        >
          {Math.round(100 * zoom)}%
        </Button>
        <IconButton icon={ZoomIn} label="Zoom in" shortcut="mod+=" onClick={() => stepZoom(1)} />
        <IconButton icon={MoveHorizontal} label="Fit width" onClick={() => fitZoom("width")} />
        <IconButton icon={Maximize} label="Fit page" onClick={() => fitZoom("page")} />
        <span className="mx-1 h-6 w-px bg-[var(--line-mid)]" />
        <IconButton
          icon={Search}
          label="Search text"
          shortcut="mod+f"
          active={search.open}
          onClick={() => setSearch((s) => ({ ...s, open: !s.open }))}
        />
        <div className="ml-auto flex items-center gap-1">
          <IconButton
            icon={PanelLeft}
            label="Pages panel"
            active={mobileDrawers.pages}
            className="md:hidden"
            onClick={() => setMobileDrawers((d) => ({ ...d, pages: !d.pages }))}
          />
          <IconButton
            icon={PanelRight}
            label="Properties panel"
            active={mobileDrawers.inspector}
            className="lg:hidden"
            onClick={() => setMobileDrawers((d) => ({ ...d, inspector: !d.inspector }))}
          />
        </div>
      </div>

      <Toolbar
        className="shrink-0 gap-0.5 overflow-x-auto rounded-none border-0 border-b border-border bg-card px-2 py-1"
        aria-label="Editing tools"
      >
        {EDITOR_TOOLS.map((t) => (
          <ToolbarButton
            key={t.id}
            render={
              <IconButton
                icon={t.icon}
                label={t.label}
                shortcut={t.key?.toUpperCase()}
                active={tool === t.id}
                onClick={() => setTool(t.id)}
              />
            }
          />
        ))}
        <ToolbarSeparator />
        <ToolbarButton render={<IconButton icon={ImagePlus} label="Insert image" onClick={imgPicker.open} />} />
        <ToolbarButton render={<IconButton icon={Signature} label="Add signature" onClick={() => setDialog("signature")} />} />
        <ToolbarButton render={<IconButton icon={PenLine} label="Upload a signature image" onClick={sigImgPicker.open} />} />
        <span className="ml-2 shrink-0 text-xs font-medium whitespace-nowrap text-muted-foreground">
          {toolHint(tool)}
        </span>
      </Toolbar>

      {search.open && (
        <form
          className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-[var(--cat-tint)] px-3 py-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (search.term.trim() === search.searched && search.results.length) stepMatch(1);
            else void runSearch(search.term);
          }}
          role="search"
        >
          <Input
            id="pdf-editor-search"
            value={search.term}
            onChange={(e) => {
              const val = e.currentTarget.value;
              setSearch((s) => ({ ...s, term: val }));
            }}
            placeholder="Find text in the document"
            className="h-8 w-60"
            aria-label="Find text"
          />
          <Button size="sm" type="submit" variant="secondary" loading={search.busy}>
            Find
          </Button>
          <IconButton
            icon={ChevronUp}
            label="Previous match"
            disabled={!search.results.length}
            onClick={() => stepMatch(-1)}
          />
          <IconButton
            icon={ChevronDown}
            label="Next match"
            disabled={!search.results.length}
            onClick={() => stepMatch(1)}
          />
          <span className="text-xs font-semibold" aria-live="polite">
            {search.searched
              ? search.results.length
                ? `${search.index + 1} of ${search.results.length}`
                : "No matches"
              : ""}
          </span>
          {search.results.length > 0 && (
            <Fragment>
              <Button size="xs" variant="secondary" icon={Highlighter} onClick={() => markAllSearchMatches("highlight")}>
                Highlight all
              </Button>
              <Button size="xs" variant="danger" icon={ShieldOff} onClick={() => markAllSearchMatches("redact")}>
                Redact all
              </Button>
            </Fragment>
          )}
          <IconButton
            icon={X}
            label="Close search"
            className="ml-auto"
            onClick={() => setSearch((s) => ({ ...s, open: false, results: [], searched: "" }))}
          />
        </form>
      )}

      {(notes.length > 0 || error) && (
        <div className="grid shrink-0 gap-2 border-b border-border bg-[var(--surface)] p-2">
          {error && <ErrorNotice compact error={error} onDismiss={() => setError(null)} />}
          {notes.length > 0 && (
            <Notice tone="info">
              <div className="flex items-start justify-between gap-3">
                <ul className="list-disc space-y-0.5 pl-4 text-sm">
                  {notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
                <IconButton icon={X} label="Dismiss notes" size="xs" onClick={() => setNotes([])} />
              </div>
            </Notice>
          )}
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <aside
          aria-label="Pages"
          className={cn(
            "w-[190px] shrink-0 border-r border-border bg-[var(--surface)]",
            mobileDrawers.pages ? "absolute inset-y-0 left-0 z-30 shadow-[var(--sh-lg)]" : "hidden md:block",
          )}
        >
          <PagesSidebar
            pages={pages}
            active={activePage?.id ?? null}
            selected={selectedPages}
            docs={docs}
            onActivate={(id, e) => {
              if (e.shiftKey && activePage) {
                const a = pages.findIndex((p) => p.id === activePage.id);
                const b = pages.findIndex((p) => p.id === id);
                setSelectedPages(pages.slice(Math.min(a, b), Math.max(a, b) + 1).map((p) => p.id));
              } else if (e.metaKey || e.ctrlKey) {
                setSelectedPages((curr) => (curr.includes(id) ? curr.filter((x) => x !== id) : [...curr, id]));
              } else {
                setSelectedPages([]);
              }
              scrollToPage(id);
            }}
            onMove={(ids, to) => {
              const moving = pages.filter((p) => ids.includes(p.id));
              const rest = pages.filter((p) => !ids.includes(p.id));
              rest.splice(Math.max(0, Math.min(to, rest.length)), 0, ...moving);
              dispatch({ type: "reorderPages", order: rest.map((p) => p.id) });
            }}
            onRotate={(ids, by) => dispatch({ type: "rotatePages", ids, by })}
            onDuplicate={duplicatePage}
            onDelete={deletePages}
            onInsertBlank={insertBlankPage}
            onAddPdf={appendPdfPicker.open}
          />
        </aside>

        <main
          ref={(el) => {
            mainRef.current = el;
            if (el !== scrollRoot) setScrollRoot(el);
          }}
          className="grid-paper relative min-w-0 flex-1 overflow-auto bg-[var(--surface-2)]"
          aria-label="Document"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("Files")) e.preventDefault();
          }}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files];
            if (!files.length) return;
            e.preventDefault();
            const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
            if (pdfs.length) void loadFiles(pdfs, "append");
            const img = files.find((f) => f.type.startsWith("image/"));
            if (img) void insertImageFile(img);
          }}
        >
          <div className="flex min-w-full flex-col gap-6 p-7 [align-items:safe_center]">
            {(viewMode === "single" && activePage ? [activePage] : pages).map((page) => {
              const source = page.source;
              const entry = source ? docs.get(source.doc) : undefined;
              const isFirstDoc = !!source && firstDoc?.source.id === source.doc;
              return (
                <PdfEditorPageView
                  key={page.id}
                  page={page}
                  number={pages.indexOf(page) + 1}
                  total={pages.length}
                  zoom={zoom}
                  pdf={entry?.pdf ?? null}
                  tool={tool}
                  selected={selection.page === page.id ? selection.ids : EMPTY_IDS}
                  editingId={selection.page === page.id ? editingId : null}
                  hits={hitsByPage.get(page.id)}
                  activeHit={activeHit?.page === page.id ? activeHit.rect : null}
                  widgets={isFirstDoc && source ? widgetsByPage.get(`${source.doc}:${source.index}`) : undefined}
                  forms={state.forms}
                  settings={state.settings}
                  api={pageApi}
                  root={scrollRoot}
                />
              );
            })}
          </div>
        </main>

        <aside
          aria-label="Properties"
          className={cn(
            "w-[300px] shrink-0 overflow-x-hidden overflow-y-auto border-l border-border bg-[var(--surface)]",
            mobileDrawers.inspector ? "absolute inset-y-0 right-0 z-30 shadow-[var(--sh-lg)]" : "hidden lg:block",
          )}
        >
          <EditorInspector
            page={selection.page ? (pages.find((p) => p.id === selection.page) ?? null) : activePage}
            pageNumber={activeIdx + 1}
            pageCount={pages.length}
            selected={selectedElements}
            tool={tool}
            style={style}
            setStyle={updateStyle}
            dispatch={dispatch}
            onDuplicate={duplicateSelection}
            onDelete={deleteSelection}
            onEveryPage={(el) => {
              const targets = pages.filter((p) => p.id !== selection.page);
              dispatch({
                type: "batch",
                commands: targets.map((p) => ({
                  type: "addElement",
                  page: p.id,
                  element: { ...structuredClone(el), id: uid("el") },
                })),
              });
              toast(`Placed on ${targets.length} more page${targets.length === 1 ? "" : "s"}`);
            }}
            allPageIds={pages.map((p) => p.id)}
            openDecorations={() => setDialog("decorations")}
            openProperties={() => setDialog("properties")}
          />
        </aside>
      </div>

      <footer
        className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t border-border bg-[var(--surface)] px-3 py-1 text-xs font-semibold"
        aria-label="Status"
      >
        <span className="flex items-center gap-1">
          <IconButton icon={ChevronUp} label="Previous page" size="xs" disabled={activeIdx <= 0} onClick={() => stepPage(-1)} />
          Page {activeIdx + 1} of {pages.length}
          <IconButton
            icon={ChevronDown}
            label="Next page"
            size="xs"
            disabled={activeIdx >= pages.length - 1}
            onClick={() => stepPage(1)}
          />
        </span>
        <span>Zoom {Math.round(100 * zoom)}%</span>
        <span>{toolDisplayName(tool)}</span>
        {selectedElements.length > 0 && <span>{selectedElements.length} selected</span>}
        {redactedPagesCount > 0 && (
          <span className="text-[var(--danger)]">
            {redactedPagesCount} page{redactedPagesCount > 1 ? "s" : ""} with redactions
          </span>
        )}
        {busy && (
          <span className="flex items-center gap-2" aria-live="polite">
            {busy.label}
            {busy.total ? ` ${Math.round(((busy.done ?? 0) / busy.total) * 100)}%` : ""}
            {exportCtrlRef.current && (
              <Button size="xs" variant="ghost" onClick={() => exportCtrlRef.current?.abort()}>
                Cancel
              </Button>
            )}
          </span>
        )}
        <span className="ml-auto flex items-center gap-3">
          <span>{isDirty ? "Unsaved changes" : lastExport ? "All changes exported" : "No changes yet"}</span>
          <Switch
            label={
              recoveryEnabled
                ? recoverySavedAt
                  ? "Recovery copy saved in this browser"
                  : "Recovery copy on"
                : "Recovery copy off"
            }
            checked={recoveryEnabled}
            onChange={(v) => void toggleRecovery(v)}
          />
        </span>
      </footer>

      <DecorationsDialog
        open={dialog === "decorations"}
        onClose={() => setDialog(null)}
        settings={state.settings}
        dispatch={dispatch}
      />
      <PropertiesDialog
        open={dialog === "properties"}
        onClose={() => setDialog(null)}
        info={
          firstDoc
            ? { name: firstDoc.source.name, pages: pages.length, ...firstDoc.info, original: firstDoc.original }
            : null
        }
        metadata={state.metadata}
        settings={state.settings}
        dispatch={dispatch}
      />
      <ExportPdfDialog
        open={dialog === "export"}
        onClose={() => setDialog(null)}
        pageIds={pages.map((p) => p.id)}
        selectedIds={selectedPages}
        settings={state.settings}
        hasForms={hasForms}
        redactedPages={redactedPagesCount}
        onExport={(req) => void handleExport(req)}
        dispatch={dispatch}
      />
      <HelpDialog open={dialog === "help"} onClose={() => setDialog(null)} />
      <SignaturePad
        open={dialog === "signature"}
        onClose={() => setDialog(null)}
        onDone={(blob, ratio) => {
          setDialog(null);
          void insertImageFile(blob, true, ratio);
        }}
      />
      <PasswordDialog
        open={!!pwPrompt}
        name={pwPrompt?.name ?? ""}
        error={pwPrompt?.error ?? null}
        onSubmit={(pw) => pwPrompt?.resolve(pw)}
        onCancel={() => pwPrompt?.resolve(null)}
      />
    </div>
  );
}
