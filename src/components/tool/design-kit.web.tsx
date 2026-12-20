"use client";

import React, {
  createContext,
  forwardRef,
  isValidElement,
  useCallback,
  useContext,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FolderOpen,
  GripVertical,
  Loader2,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Badge as ShadcnBadge } from "@/components/ui/badge";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Checkbox as ShadcnCheckbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@/components/ui/color-picker";
import {
  Dialog as ShadcnDialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Field as ShadcnField,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { FileInput, createFileInputController } from "@/components/ui/file-input";
import { Input as ShadcnInput } from "@/components/ui/input";
import {
  NumberInput as ShadcnNumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@/components/ui/number-input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress as ShadcnProgress } from "@/components/ui/progress";
import {
  SegmentedControl as ShadcnSegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectGroup,
  SelectGroupLabel,
  SelectItem,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider as ShadcnSlider, SliderControl, SliderThumb, SliderTrack } from "@/components/ui/slider";
import { Switch as ShadcnSwitch } from "@/components/ui/switch";
import {
  Tabs as ShadcnTabs,
  TabsIndicator,
  TabsList,
  TabsTab,
} from "@/components/ui/tabs";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { Toaster as ShadcnToaster, toast as uiToast } from "@/components/ui/toast";
import {
  Tooltip as ShadcnTooltip,
  TooltipContent,
  TooltipShortcut,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { Tool } from "@/lib/registry";
import {
  copyText,
  downloadText,
  filesFromClipboardEvent,
} from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";
import { filesFromDataTransfer, filesFromInput, type PathedFile } from "@/lib/files/helpers";
import { highlight } from "@/lib/dev/sql";
import { cn } from "@/lib/utils";

export { cn };

/* -------------------------------------------------------------------------- */
/* Toast system                                                               */
/* -------------------------------------------------------------------------- */

export type ToastTone = "info" | "success" | "error";

export function toast(message: string, tone: ToastTone = "info", durationMs = 2400) {
  if (tone === "success") return uiToast.success(message, { duration: durationMs });
  if (tone === "error") return uiToast.error(message, { duration: durationMs });
  return uiToast(message, { duration: durationMs });
}

export function ToastHost() {
  return <ShadcnToaster />;
}

export const Toaster = ToastHost;

/* -------------------------------------------------------------------------- */
/* Platform capabilities & Hooks                                              */
/* -------------------------------------------------------------------------- */

let encodeSupportCache: Map<string, Promise<boolean>> | null = null;

export function isMac(): boolean {
  if (typeof navigator === "undefined") return true;
  const plat = (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(plat || navigator.userAgent);
}

const noopSubscribe = () => () => {};

export function useIsMac(): boolean {
  return useSyncExternalStore(noopSubscribe, isMac, () => true);
}

export function canEncode(mime: string): Promise<boolean> {
  let cached = (encodeSupportCache ??= new Map()).get(mime);
  if (!cached) {
    cached = new Promise((resolve) => {
      try {
        const c = document.createElement("canvas");
        c.width = c.height = 2;
        c.getContext("2d")?.fillRect(0, 0, 2, 2);
        c.toBlob((blob) => resolve(!!blob && blob.type === mime), mime, 0.8);
      } catch {
        resolve(false);
      }
    });
    encodeSupportCache.set(mime, cached);
  }
  return cached;
}

export function deviceMemoryGB(): number {
  return (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
}

export function hasFileSystemAccess(): boolean {
  return "showOpenFilePicker" in window;
}

export function hasOffscreenCanvas(): boolean {
  return typeof OffscreenCanvas !== "undefined" && typeof OffscreenCanvas.prototype.convertToBlob === "function";
}

const MAC_KEY_LABELS: Record<string, string> = {
  mod: "⌘",
  shift: "⇧",
  alt: "⌥",
  ctrl: "⌃",
  enter: "↵",
  esc: "Esc",
  backspace: "⌫",
  delete: "⌦",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

const WIN_KEY_LABELS: Record<string, string> = {
  mod: "Ctrl",
  shift: "Shift",
  alt: "Alt",
  ctrl: "Ctrl",
  enter: "Enter",
  esc: "Esc",
  backspace: "Backspace",
  delete: "Del",
  up: "↑",
  down: "↓",
  left: "←",
  right: "→",
};

export function formatShortcut(combo: string, mac = isMac()): string[] {
  const table = mac ? MAC_KEY_LABELS : WIN_KEY_LABELS;
  return combo
    .split("+")
    .map((part) => table[part] ?? (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)));
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia("(min-width: 768px)");
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 768px)").matches,
    () => true
  );
}

export function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

export function useAsync<T>(fn: ((signal: AbortSignal) => Promise<T>) | null, deps: React.DependencyList) {
  const [state, setState] = useState<
    | { status: "idle" }
    | { status: "loading"; prev?: T }
    | { status: "done"; value: T }
    | { status: "error"; error: unknown }
  >({ status: "idle" });
  const prevRef = useRef<T | undefined>(undefined);

  useEffect(() => {
    if (!fn) {
      setState({ status: "idle" });
      return;
    }
    const ac = new AbortController();
    setState({ status: "loading", prev: prevRef.current });
    fn(ac.signal).then(
      (value) => {
        if (!ac.signal.aborted) {
          prevRef.current = value;
          setState({ status: "done", value });
        }
      },
      (error) => {
        if (!ac.signal.aborted && (error as { name?: string })?.name !== "AbortError") {
          setState({ status: "error", error });
        }
      }
    );
    return () => ac.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return state;
}

export function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const nextUrl = URL.createObjectURL(blob);
    setUrl(nextUrl);
    return () => URL.revokeObjectURL(nextUrl);
  }, [blob]);
  return url;
}

const KEY_ALIASES: Record<string, string[]> = {
  esc: ["escape"],
  up: ["arrowup"],
  down: ["arrowdown"],
  left: ["arrowleft"],
  right: ["arrowright"],
  delete: ["delete"],
  backspace: ["backspace"],
  space: [" "],
  plus: ["+", "="],
  minus: ["-", "_"],
};

function matchesHotkey(e: KeyboardEvent, combo: string): boolean {
  const parts = combo.toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const wantMod = parts.includes("mod");
  const wantShift = parts.includes("shift");
  const wantAlt = parts.includes("alt");
  const hasMod = isMac() ? e.metaKey : e.ctrlKey;
  if (wantMod !== hasMod || wantShift !== e.shiftKey || wantAlt !== e.altKey) return false;
  const pressed = e.key.toLowerCase();
  if (pressed === key || KEY_ALIASES[key]?.includes(pressed)) return true;
  if (key.length === 1 && e.code) {
    if (/[a-z]/.test(key) && e.code === `Key${key.toUpperCase()}`) return true;
    if (/[0-9]/.test(key) && e.code === `Digit${key}`) return true;
  }
  return false;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.tagName === "TEXTAREA" || el.isContentEditable) return true;
  if (el.tagName === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["checkbox", "radio", "range", "button", "submit", "color", "file"].includes(type);
  }
  return el.tagName === "SELECT";
}

export function useHotkey(
  combos: string | string[],
  handler: (e: KeyboardEvent) => void,
  options: { enabled?: boolean; preventDefault?: boolean; allowInInputs?: boolean } = {}
) {
  const ref = useRef(handler);
  ref.current = handler;
  const spec = (Array.isArray(combos) ? combos : [combos]).join("|");
  const { enabled = true, preventDefault = true, allowInInputs } = options;

  useEffect(() => {
    if (!enabled) return;
    const list = spec.split("|");
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      for (const combo of list) {
        if (matchesHotkey(e, combo)) {
          if (!(allowInInputs ?? combo.includes("mod")) && isEditableTarget(e.target)) return;
          if (preventDefault) e.preventDefault();
          ref.current(e);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [spec, enabled, allowInInputs, preventDefault]);
}

/* -------------------------------------------------------------------------- */
/* Chrome / Status / Action Bar                                               */
/* -------------------------------------------------------------------------- */

export type ToolStatusValue =
  | string
  | { text: string; tone?: "info" | "error" | "busy" | "ok" | "success" }
  | null
  | undefined;

interface ToolChromeContextValue {
  tool?: Tool;
  actionsEl: HTMLDivElement | null;
  setStatus: (s: ToolStatusValue) => void;
}

export const ToolChromeContext = createContext<ToolChromeContextValue | null>(null);

export function useToolStatus(status: ToolStatusValue) {
  const ctx = useContext(ToolChromeContext);
  const hasStatus = Boolean(status);
  const text = typeof status === "string" ? status : status?.text ?? "";
  const tone = typeof status === "string" ? "info" : status?.tone ?? "info";

  useEffect(() => {
    if (!ctx) return;
    ctx.setStatus(hasStatus ? { text, tone } : null);
  }, [ctx, hasStatus, text, tone]);
}

export function ToolActions({ children }: { children: ReactNode }) {
  const ctx = useContext(ToolChromeContext);
  if (!ctx?.actionsEl) return null;
  return createPortal(children, ctx.actionsEl);
}

export function DesignToolShell({ tool, children }: { tool?: Tool; children: ReactNode }) {
  const [actionsEl, setActionsEl] = useState<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<{ text: string; tone?: "info" | "error" | "busy" | "ok" | "success" } | null>(null);

  const handleSetStatus = useCallback((next: ToolStatusValue) => {
    if (!next) {
      setStatus((prev) => (prev === null ? prev : null));
      return;
    }
    const normalized = typeof next === "string" ? { text: next, tone: "info" as const } : next;
    setStatus((prev) =>
      prev && prev.text === normalized.text && prev.tone === normalized.tone ? prev : normalized
    );
  }, []);

  const ctx = useMemo(
    () => ({ tool, actionsEl, setStatus: handleSetStatus }),
    [tool, actionsEl, handleSetStatus]
  );

  return (
    <ToolChromeContext.Provider value={ctx}>
      <div className="flex min-h-[calc(100dvh-var(--header-height))] flex-col bg-background lg:h-[calc(100dvh-var(--header-height))]">
        <div
          ref={setActionsEl}
          className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-b border-border bg-card px-4 py-2 empty:hidden"
        />
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{children}</div>
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-4 py-1.5 text-xs text-muted-foreground">
          <span
            className={cn(
              "truncate",
              status?.tone === "error"
                ? "text-destructive"
                : status?.tone === "busy"
                  ? "text-muted-foreground"
                  : "text-foreground"
            )}
          >
            {status?.text ?? "Ready"}
          </span>
          <Badge tone="default" className="shrink-0">Your files stay on this device</Badge>
        </footer>
      </div>
    </ToolChromeContext.Provider>
  );
}

/* -------------------------------------------------------------------------- */
/* Buttons & CopyButton                                                       */
/* -------------------------------------------------------------------------- */

export interface ButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "onClick"> {
  variant?: "primary" | "secondary" | "subtle" | "ghost" | "danger";
  size?: "xs" | "sm" | "md" | "lg";
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconRight?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  loading?: boolean;
  shortcut?: string;
  tooltip?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
}

const BUTTON_VARIANT_MAP = {
  primary: "default",
  secondary: "outline",
  subtle: "secondary",
  ghost: "ghost",
  danger: "destructive",
} as const;

const BUTTON_SIZE_MAP = {
  xs: "xs",
  sm: "sm",
  md: "default",
  lg: "lg",
} as const;

export function Button({
  variant = "secondary",
  size = "sm",
  icon: Icon,
  iconRight: IconRight,
  loading,
  shortcut,
  tooltip,
  className,
  children,
  disabled,
  type = "button",
  title,
  ...rest
}: ButtonProps) {
  const button = (
    <ShadcnButton
      type={type}
      variant={BUTTON_VARIANT_MAP[variant]}
      size={BUTTON_SIZE_MAP[size]}
      title={tooltip ? undefined : title}
      disabled={disabled || loading}
      className={className}
      {...(rest as React.ComponentProps<typeof ShadcnButton>)}
    >
      {loading ? (
        <Loader2 className={cn("shrink-0 animate-spin", size === "xs" ? "size-3.5" : "size-4")} aria-hidden="true" />
      ) : (
        Icon && <Icon className={cn("shrink-0", size === "xs" ? "size-3.5" : "size-4")} strokeWidth={2} />
      )}
      {children !== undefined && children !== null && children !== false && <span>{children}</span>}
      {IconRight && <IconRight className={cn("shrink-0", size === "xs" ? "size-3.5" : "size-4")} strokeWidth={2} />}
      {shortcut && <Kbd combo={shortcut} />}
    </ShadcnButton>
  );

  if (tooltip) {
    return (
      <Tooltip label={tooltip} shortcut={shortcut}>
        {button}
      </Tooltip>
    );
  }
  return button;
}

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "color" | "onClick"> {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  size?: "xs" | "sm" | "md";
  variant?: "ghost" | "secondary";
  active?: boolean;
  shortcut?: string;
  onClick?: (event: React.MouseEvent<HTMLButtonElement>) => unknown;
}

export function IconButton({
  icon: Icon,
  label,
  size = "sm",
  variant = "ghost",
  active,
  shortcut,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  return (
    <ShadcnButton
      type={type}
      aria-label={label}
      aria-pressed={active !== undefined ? active : undefined}
      title={shortcut ? `${label} (${shortcut.toUpperCase()})` : label}
      variant={active ? "secondary" : variant === "secondary" ? "outline" : "ghost"}
      size={size === "xs" ? "icon-xs" : size === "sm" ? "icon-sm" : "icon"}
      className={cn(active && "bg-accent text-accent-foreground", className)}
      {...(rest as React.ComponentProps<typeof ShadcnButton>)}
    >
      <Icon className={size === "xs" ? "size-3.5" : "size-4"} strokeWidth={2} aria-hidden="true" />
    </ShadcnButton>
  );
}

export function RailButton({
  icon: Icon,
  label,
  active,
  onClick,
  shortcut,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  active?: boolean;
  onClick: () => void;
  shortcut?: string;
}) {
  return (
    <ShadcnButton
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut.toUpperCase()})` : label}
      variant={active ? "secondary" : "ghost"}
      size="icon"
      className={cn("size-10 shrink-0", active && "bg-accent text-accent-foreground")}
    >
      <Icon className="size-[19px]" strokeWidth={2} aria-hidden="true" />
    </ShadcnButton>
  );
}

export function Kbd({ combo, className }: { combo: string; className?: string }) {
  const mac = useIsMac();
  const keys = formatShortcut(combo, mac);
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={keys.join(" ")}>
      {keys.map((k, idx) => (
        <kbd
          key={idx}
          className="min-w-[22px] rounded border border-border bg-muted px-1.5 py-0.5 text-center font-mono text-[11px] leading-none text-muted-foreground"
        >
          {k}
        </kbd>
      ))}
    </span>
  );
}

export function Tooltip({
  label,
  shortcut,
  side = "top",
  children,
  disabled,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "bottom" | "left" | "right";
  children: React.ReactElement;
  disabled?: boolean;
}) {
  if (!isValidElement(children) || disabled) return children;
  return (
    <ShadcnTooltip shortcut={shortcut} disabled={disabled}>
      <TooltipTrigger render={children} />
      <TooltipContent side={side}>
        <span>{label}</span>
        {shortcut && <TooltipShortcut />}
      </TooltipContent>
    </ShadcnTooltip>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  labelledBy,
  position = "center",
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  labelledBy?: string;
  position?: "center" | "top";
}) {
  return (
    <ShadcnDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop />
      <DialogContent
        aria-labelledby={labelledBy}
        className={cn(
          "max-h-[85vh] w-[calc(100%-2rem)] max-w-[520px] gap-0 overflow-hidden p-0",
          position === "top" && "top-[12vh] translate-y-0",
          className
        )}
      >
        {title ? (
          <DialogHeader className="flex h-14 shrink-0 flex-row items-center justify-between border-b border-border pr-2.5 pl-5 text-left">
            <DialogTitle className="text-base font-semibold">{title}</DialogTitle>
            <DialogClose
              render={<ShadcnButton variant="ghost" size="icon-xs" aria-label="Close" />}
            >
              <X className="size-4" aria-hidden="true" />
            </DialogClose>
          </DialogHeader>
        ) : (
          <>
            <DialogTitle className="visually-hidden">Dialog</DialogTitle>
            <DialogDescription className="visually-hidden">Dialog content</DialogDescription>
          </>
        )}
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{children}</div>
        {footer && (
          <DialogFooter className="flex shrink-0 items-center justify-end gap-2 border-t border-border bg-muted/50 px-5 py-3">
            {footer}
          </DialogFooter>
        )}
      </DialogContent>
    </ShadcnDialog>
  );
}

export function useHistory<T>(initial: T) {
  const [present, setPresent] = useState(initial);
  const currentRef = useRef(initial);
  const committedRef = useRef(initial);
  const undoStack = useRef<T[]>([]);
  const redoStack = useRef<T[]>([]);
  const [, bump] = useState(0);

  const commit = useCallback(() => {
    if (currentRef.current !== committedRef.current) {
      undoStack.current.push(committedRef.current);
      if (undoStack.current.length > 100) undoStack.current.shift();
      redoStack.current = [];
      committedRef.current = currentRef.current;
      bump((n) => n + 1);
    }
  }, []);

  const set = useCallback(
    (next: T | ((prev: T) => T), shouldCommit = false) => {
      const value = typeof next === "function" ? (next as (prev: T) => T)(currentRef.current) : next;
      currentRef.current = value;
      setPresent(value);
      if (shouldCommit) commit();
    },
    [commit]
  );

  const undo = useCallback(() => {
    commit();
    const prev = undoStack.current.pop();
    if (prev !== undefined) {
      redoStack.current.push(committedRef.current);
      committedRef.current = prev;
      currentRef.current = prev;
      setPresent(prev);
    }
  }, [commit]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (next !== undefined) {
      undoStack.current.push(committedRef.current);
      committedRef.current = next;
      currentRef.current = next;
      setPresent(next);
    }
  }, []);

  const reset = useCallback((value: T) => {
    undoStack.current = [];
    redoStack.current = [];
    committedRef.current = value;
    currentRef.current = value;
    setPresent(value);
  }, []);

  return {
    present,
    get: () => currentRef.current,
    set,
    commit,
    undo,
    redo,
    reset,
    canUndo: undoStack.current.length > 0 || currentRef.current !== committedRef.current,
    canRedo: redoStack.current.length > 0,
  };
}

export function CopyButton({
  text,
  label = "Copy",
  iconOnly,
  size = "sm",
  variant = "secondary",
  disabled,
  className,
}: {
  text: string | (() => string);
  label?: string;
  iconOnly?: boolean;
  size?: "xs" | "sm" | "md";
  variant?: "primary" | "secondary" | "ghost";
  disabled?: boolean;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const onCopy = async () => {
    const val = typeof text === "function" ? text() : text;
    if (await copyText(val)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast("Copied to clipboard");
    } else {
      toast("Clipboard access was blocked by the browser", "error");
    }
  };

  if (iconOnly) {
    return (
      <IconButton
        icon={copied ? Check : Copy}
        label={label}
        onClick={onCopy}
        size={size}
        disabled={disabled}
        className={className}
      />
    );
  }

  return (
    <Button
      icon={copied ? Check : Copy}
      onClick={onCopy}
      size={size}
      variant={variant}
      disabled={disabled}
      className={className}
    >
      {label}
    </Button>
  );
}

/* -------------------------------------------------------------------------- */
/* Layout primitives                                                          */
/* -------------------------------------------------------------------------- */

function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <Drawer
      side="bottom"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DrawerBackdrop />
      <DrawerContent className="max-h-[80vh] rounded-t-xl pb-[env(safe-area-inset-bottom)]">
        <DrawerHandle />
        <DrawerHeader className="flex flex-row items-center justify-between border-b border-border px-4 py-2.5">
          <DrawerTitle>{title}</DrawerTitle>
          <DrawerClose render={<ShadcnButton variant="ghost" size="icon-xs" aria-label="Close" />}>
            <X className="size-4" aria-hidden="true" />
          </DrawerClose>
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}

export function ToolLayout({
  children,
  panel,
  panelTitle = "Options",
  rail,
  panelWidth = 288,
  className,
  workspaceClassName,
  mobilePanelLabel,
}: {
  children: ReactNode;
  panel?: ReactNode;
  panelTitle?: string;
  rail?: ReactNode;
  panelWidth?: number;
  className?: string;
  workspaceClassName?: string;
  mobilePanelLabel?: string;
}) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);

  if (isDesktop) {
    return (
      <div className={cn("flex min-h-0 flex-1", className)}>
        {rail && (
          <nav
            aria-label="Tools"
            className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-x-hidden overflow-y-auto border-r border-border bg-card py-2"
          >
            {rail}
          </nav>
        )}
        <div className={cn("relative min-w-0 flex-1 overflow-auto", workspaceClassName)}>
          {children}
        </div>
        {panel && (
          <aside
            aria-label={panelTitle}
            className="min-w-0 shrink-0 overflow-x-hidden overflow-y-auto border-l border-border bg-card"
            style={{ width: panelWidth }}
          >
            {panel}
          </aside>
        )}
      </div>
    );
  }

  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", className)}>
      <div className={cn("relative min-h-0 flex-1 overflow-auto", workspaceClassName)}>
        {children}
      </div>
      {(rail || panel) && (
        <div className="relative z-10 flex h-16 shrink-0 items-center gap-1 border-t border-border bg-card px-2 pb-[env(safe-area-inset-bottom)]">
          {rail && (
            <nav aria-label="Tools" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {rail}
            </nav>
          )}
          {panel && (
            <ShadcnButton
              type="button"
              variant="outline"
              onClick={() => setOpen(true)}
              className={cn("h-10 gap-2 px-4", !rail && "mx-auto")}
            >
              <SlidersHorizontal className="size-4" strokeWidth={2.5} aria-hidden="true" />
              <span>{mobilePanelLabel ?? panelTitle}</span>
            </ShadcnButton>
          )}
        </div>
      )}
      {panel && (
        <BottomSheet open={open} onClose={() => setOpen(false)} title={panelTitle}>
          {panel}
        </BottomSheet>
      )}
    </div>
  );
}

export function ToolPage({
  children,
  className,
  wide,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
}) {
  return (
    <div className="h-full overflow-x-hidden overflow-y-auto">
      <div className={cn("mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8", wide ? "max-w-6xl" : "max-w-4xl", className)}>
        {children}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Form controls                                                              */
/* -------------------------------------------------------------------------- */

function fieldSize(cls?: string, defaultHeight: string | null = "h-9") {
  const c = cls ?? "";
  return cn(
    !/(^|\s)(w-|min-w-|flex-1)/.test(c) && "w-full",
    defaultHeight && !/(^|\s)h-/.test(c) && defaultHeight,
    c
  );
}

function LabelText({ children, htmlFor, className }: { children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn("text-xs font-medium text-primary", className)}>
      {children}
    </label>
  );
}

export const Input = forwardRef<
  HTMLInputElement,
  React.ComponentProps<typeof ShadcnInput>
>(function Input({ className, ...rest }, ref) {
  return (
    <ShadcnInput
      ref={ref}
      className={
        typeof className === "function"
          ? (state) => fieldSize(className(state))
          : fieldSize(className)
      }
      spellCheck={false}
      {...rest}
    />
  );
});

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  Omit<React.ComponentProps<typeof ShadcnTextarea>, "className"> & { className?: string; mono?: boolean }
>(function Textarea({ className, mono, ...rest }, ref) {
  return (
    <ShadcnTextarea
      ref={ref}
      className={cn("resize-none px-3 py-2 leading-relaxed", mono && "font-mono text-[12.5px]", fieldSize(className, null))}
      spellCheck={false}
      {...rest}
    />
  );
});

export function Field({
  label,
  hint,
  children,
  className,
  inline,
}: {
  label: string;
  hint?: string;
  children: ReactNode | ((id: string) => ReactNode);
  className?: string;
  inline?: boolean;
}) {
  const id = useId();
  if (typeof children === "function") {
    return (
      <div className={cn("min-w-0", inline ? "flex items-center justify-between gap-3" : "flex flex-col gap-1.5", className)}>
        <LabelText htmlFor={id}>{label}</LabelText>
        {children(id)}
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
    );
  }
  return (
    <ShadcnField
      className={cn(inline ? "flex flex-row items-center justify-between gap-3" : "grid grid-cols-[minmax(0,1fr)] gap-1.5", className)}
    >
      <FieldLabel className="text-xs">{label}</FieldLabel>
      {children}
      {hint && <FieldDescription>{hint}</FieldDescription>}
    </ShadcnField>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  className,
  disabled,
  readOnly,
  id,
  name,
  placeholder,
  "aria-label": ariaLabel,
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  onChange: (val: number) => void;
  suffix?: string;
}) {
  return (
    <ShadcnNumberInput
      value={Number.isFinite(value) ? value : null}
      min={min === undefined ? undefined : Number(min)}
      max={max === undefined ? undefined : Number(max)}
      step={step === undefined ? 1 : Number(step)}
      disabled={disabled}
      readOnly={readOnly}
      name={name}
      onValueChange={(next) => {
        if (next !== null && Number.isFinite(next)) onChange(next);
      }}
      className={cn("w-full", className)}
    >
      <NumberInputGroup className="w-full">
        <NumberInputDecrement />
        <NumberInputControl
          id={id}
          placeholder={placeholder}
          aria-label={ariaLabel}
          className="text-left"
        />
        {suffix && (
          <span className="pointer-events-none pr-2 text-2xs font-medium text-muted-foreground select-none">
            {suffix}
          </span>
        )}
        <NumberInputIncrement />
      </NumberInputGroup>
    </ShadcnNumberInput>
  );
}

const COLOR_PRESETS = ["#000000", "#ffffff", "#ef4444", "#f97316", "#eab308", "#22c55e", "#0ea5e9", "#6366f1", "#ec4899"];

export function ColorInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  className?: string;
}) {
  const safeHex = /^#[0-9a-f]{3,8}$/i.test(value.trim()) ? value.trim() : "#000000";
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <ColorPicker
        aria-label={label}
        space="hsv"
        format="hex"
        value={safeHex}
        onValueChange={onChange}
      >
        <Popover>
          <PopoverTrigger
            render={
              <ShadcnButton
                variant="outline"
                size="icon"
                aria-label={label}
                className="shrink-0 p-1"
              />
            }
          >
            <ColorPickerSwatch className="size-full rounded-[4px] border-0" />
          </PopoverTrigger>
          <PopoverContent className="w-60 space-y-3 p-3" align="start">
            <ColorPickerArea>
              <ColorPickerAreaThumb />
            </ColorPickerArea>
            <ColorPickerSlider channel="hue">
              <ColorPickerSliderThumb />
            </ColorPickerSlider>
            <ColorPickerSwatches>
              {COLOR_PRESETS.map((preset) => (
                <ColorPickerSwatchItem key={preset} value={preset} />
              ))}
            </ColorPickerSwatches>
          </PopoverContent>
        </Popover>
      </ColorPicker>
      <Input
        aria-label={`${label} hex value`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs"
        maxLength={24}
      />
    </div>
  );
}

export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  className,
  size = "sm",
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; disabled?: boolean; title?: string }[];
  className?: string;
  size?: "xs" | "sm";
  label: string;
}) {
  return (
    <ShadcnSegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
      className={cn("inline-flex", className)}
    >
      <SegmentedControlIndicator />
      {options.map((opt) => (
        <SegmentedControlItem
          key={opt.value}
          value={opt.value}
          disabled={opt.disabled}
          title={opt.title}
          aria-label={typeof opt.label === "string" ? undefined : opt.title}
          className={size === "xs" ? "h-7 px-2 text-xs" : "h-7 px-2.5 text-xs"}
        >
          {opt.label}
        </SegmentedControlItem>
      ))}
    </ShadcnSegmentedControl>
  );
}

type ParsedSelectOption = { value: string; label: string; disabled?: boolean; group?: string };

function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

function parseSelectChildren(children: ReactNode) {
  const items: { value: string; label: string; disabled?: boolean }[] = [];
  const groups: { label: string | null; options: ParsedSelectOption[] }[] = [];
  const pushOption = (opt: ParsedSelectOption, groupLabel: string | null) => {
    items.push({ value: opt.value, label: opt.label, disabled: opt.disabled });
    const last = groups[groups.length - 1];
    if (last && last.label === groupLabel) {
      last.options.push(opt);
    } else {
      groups.push({ label: groupLabel, options: [opt] });
    }
  };

  for (const child of React.Children.toArray(children)) {
    if (!isValidElement(child)) continue;
    if (child.type === "option") {
      const p = child.props as React.OptionHTMLAttributes<HTMLOptionElement>;
      const label = nodeText(p.children);
      const val = p.value !== undefined ? String(p.value) : label;
      pushOption({ value: val, label, disabled: p.disabled }, null);
    } else if (child.type === "optgroup") {
      const gp = child.props as React.OptgroupHTMLAttributes<HTMLOptGroupElement>;
      const gLabel = gp.label ?? "";
      for (const sub of React.Children.toArray(gp.children)) {
        if (!isValidElement(sub) || sub.type !== "option") continue;
        const sp = sub.props as React.OptionHTMLAttributes<HTMLOptionElement>;
        const label = nodeText(sp.children);
        const val = sp.value !== undefined ? String(sp.value) : label;
        pushOption({ value: val, label, disabled: Boolean(gp.disabled || sp.disabled), group: gLabel }, gLabel);
      }
    }
  }
  return { items, groups };
}

export function Select({
  className,
  children,
  value,
  defaultValue,
  onChange,
  disabled,
  id,
  name,
  required,
  "aria-label": ariaLabel,
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  const { items, groups } = useMemo(() => parseSelectChildren(children), [children]);
  const normalizedValue =
    value !== undefined && value !== null ? String(value) : undefined;
  const normalizedDefault =
    defaultValue !== undefined && defaultValue !== null ? String(defaultValue) : undefined;

  return (
    <ShadcnSelect
      items={items}
      value={normalizedValue}
      defaultValue={normalizedDefault}
      disabled={disabled}
      name={name}
      required={required}
      onValueChange={(next) => {
        if (next === null) return;
        onChange?.({
          target: { value: next },
          currentTarget: { value: next },
        } as React.ChangeEvent<HTMLSelectElement>);
      }}
    >
      <SelectTrigger id={id} aria-label={ariaLabel} className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectList>
          {groups.map((grp, gi) =>
            grp.label !== null ? (
              <SelectGroup key={`${grp.label}-${gi}`}>
                <SelectGroupLabel>{grp.label}</SelectGroupLabel>
                {grp.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} label={opt.label} disabled={opt.disabled}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            ) : (
              grp.options.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} label={opt.label} disabled={opt.disabled}>
                  {opt.label}
                </SelectItem>
              ))
            )
          )}
        </SelectList>
      </SelectContent>
    </ShadcnSelect>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  defaultValue,
  format,
  disabled,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  onCommit?: (v: number) => void;
  defaultValue?: number;
  format?: (v: number) => string;
  disabled?: boolean;
  className?: string;
}) {
  const reset = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onCommit?.(defaultValue);
    }
  };

  return (
    <div className={cn("flex flex-col gap-1.5", disabled && "opacity-50", className)}>
      <div className="flex items-center justify-between">
        <span
          className="cursor-default text-xs font-medium text-foreground select-none"
          onDoubleClick={reset}
          title={defaultValue !== undefined ? "Double-click to reset" : undefined}
        >
          {label}
        </span>
        <span className="font-mono text-xs font-medium text-muted-foreground tabular-nums">
          {format ? format(value) : value}
        </span>
      </div>
      <ShadcnSlider
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onValueChange={(next) => onChange(Array.isArray(next) ? next[0] : next)}
        onValueCommit={(next) => onCommit?.(Array.isArray(next) ? next[0] : next)}
        onDoubleClick={reset}
      />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-foreground select-none",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <span>{label}</span>
      <ShadcnSwitch
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next)}
      />
    </label>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
}: Omit<React.InputHTMLAttributes<HTMLInputElement>, "checked" | "onChange" | "type"> & {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
}) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-foreground select-none",
        disabled && "cursor-not-allowed opacity-50",
        className
      )}
    >
      <ShadcnCheckbox
        id={id}
        name={name}
        aria-label={label ? undefined : ariaLabel}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => onChange(next === true)}
      />
      {label}
    </label>
  );
}

export function Tabs<T extends string>({
  value,
  onChange,
  items,
  label,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: string; badge?: ReactNode }[];
  label: string;
  className?: string;
}) {
  return (
    <ShadcnTabs
      value={value}
      onValueChange={(next) => {
        if (next !== null) onChange(next as T);
      }}
      className={cn("min-w-0 gap-0", className)}
    >
      <TabsList aria-label={label} className="max-w-full overflow-x-auto">
        <TabsIndicator />
        {items.map((item) => (
          <TabsTab key={item.value} value={item.value} className="shrink-0">
            <span>{item.label}</span>
            {item.badge}
          </TabsTab>
        ))}
      </TabsList>
    </ShadcnTabs>
  );
}

/* -------------------------------------------------------------------------- */
/* Panels, stats, tables, notices                                             */
/* -------------------------------------------------------------------------- */

export function PanelSection({
  title,
  children,
  actions,
  collapsible,
  defaultOpen = true,
  className,
}: {
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  className?: string;
}) {
  if (collapsible) {
    return (
      <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
        <Collapsible defaultOpen={defaultOpen}>
          {title && (
            <div className="flex items-center justify-between">
              <CollapsibleTrigger className="label -ml-1 flex items-center gap-1 rounded px-1 py-0.5 hover:bg-accent [&[data-open]>svg]:rotate-90">
                <ChevronRight className="size-3.5 transition-transform duration-150" strokeWidth={2.5} aria-hidden="true" />
                <span>{title}</span>
              </CollapsibleTrigger>
              {actions && <div className="flex items-center gap-1">{actions}</div>}
            </div>
          )}
          <CollapsiblePanel>
            <div className="flex flex-col gap-2.5 pt-3">{children}</div>
          </CollapsiblePanel>
        </Collapsible>
      </section>
    );
  }

  return (
    <section className={cn("border-b border-border px-4 py-4 last:border-b-0", className)}>
      {title && (
        <div className="mb-3 flex items-center justify-between">
          <h3 className="label">{title}</h3>
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      <div className="flex flex-col gap-2.5">{children}</div>
    </section>
  );
}

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: ReactNode;
  tone?: "default" | "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  return (
    <ShadcnBadge
      variant={
        tone === "danger"
          ? "destructive"
          : tone === "accent"
            ? "default"
            : tone === "default"
              ? "outline"
              : "secondary"
      }
      className={cn(
        tone === "success" && "border-transparent bg-success-muted text-success",
        tone === "warning" && "border-transparent bg-[var(--warning-soft)] text-[var(--color-warning)]",
        className
      )}
    >
      {children}
    </ShadcnBadge>
  );
}

export function Divider({ vertical, className }: { vertical?: boolean; className?: string }) {
  return (
    <Separator
      orientation={vertical ? "vertical" : "horizontal"}
      decorative
      className={cn(vertical && "mx-1 h-5", className)}
    />
  );
}

export function Stat({
  label,
  value,
  sub,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <span className="label">{label}</span>
      <span className="truncate font-mono text-base font-bold text-foreground tabular-nums">{value}</span>
      {sub && <span className="text-2xs text-muted-foreground">{sub}</span>}
    </div>
  );
}

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number | null;
  className?: string;
  label?: string;
}) {
  const pct = value === null ? null : Math.round(100 * Math.min(1, Math.max(0, value)));
  return (
    <ShadcnProgress
      value={pct}
      min={0}
      max={100}
      aria-label={label ?? "Progress"}
      className={className}
    />
  );
}

export type Progress = { done: number; total: number; label?: string };

export function ProgressCard({
  title,
  progress,
  onCancel,
  className,
}: {
  title: string;
  progress: Progress | null;
  onCancel?: () => void;
  className?: string;
}) {
  const value = progress && progress.total > 0 ? progress.done / progress.total : null;
  return (
    <div className={cn("card w-full max-w-sm p-4", className)} aria-live="polite">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink">{title}</span>
        {value !== null && <span className="font-mono text-sm font-bold text-primary tabular-nums">{Math.round(100 * value)}%</span>}
      </div>
      <ProgressBar value={value} label={title} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="truncate text-xs font-medium text-secondary">{progress?.label ?? (progress && progress.total > 1 ? `${progress.done} / ${progress.total}` : "Working…")}</span>
        {onCancel && (
          <Button size="xs" variant="ghost" icon={X} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

export function KeyValue({ k, v, mono }: { k: string; v: ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(90px,38%)_1fr] gap-3 border-b border-subtle py-1.5 text-sm last:border-b-0">
      <dt className="truncate text-muted">{k}</dt>
      <dd className={cn("min-w-0 break-words text-primary", mono && "font-mono text-xs")}>{v}</dd>
    </div>
  );
}

export function MiniTable({
  columns,
  rows,
  numeric = [],
  caption,
  className,
  maxHeight = 420,
  onRowClick,
  selected,
}: {
  columns: string[];
  rows: ReactNode[][];
  numeric?: number[];
  caption: string;
  className?: string;
  maxHeight?: number;
  onRowClick?: (idx: number) => void;
  selected?: number;
}) {
  return (
    <div className={cn("card overflow-hidden p-0", className)}>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((col, idx) => (
                <th
                  key={idx}
                  scope="col"
                  className={cn(
                    "border-b border-border bg-muted/50 px-3 py-2 text-left text-xs font-medium text-muted-foreground",
                    numeric.includes(idx) && "text-right"
                  )}
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rIdx) => (
              <tr
                key={rIdx}
                onClick={onRowClick ? () => onRowClick(rIdx) : undefined}
                className={cn(
                  "[&:not(:last-child)>td]:border-b [&>td]:border-border",
                  onRowClick && "cursor-pointer hover:bg-muted/50",
                  selected === rIdx && "bg-accent"
                )}
              >
                {row.map((cell, cIdx) => (
                  <td
                    key={cIdx}
                    className={cn(
                      "px-3 py-1.5 align-top",
                      numeric.includes(cIdx) && "text-right font-mono tabular-nums"
                    )}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Notice({
  tone = "info",
  title,
  className,
  children,
}: {
  tone?: "info" | "warning" | "error";
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border px-3.5 py-2.5 text-xs",
        tone === "error"
          ? "border-destructive/30 bg-destructive/10 text-destructive"
          : tone === "warning"
            ? "border-warning/30 bg-muted/40 text-muted-foreground"
            : "border-border bg-card text-muted-foreground",
        className
      )}
    >
      {title && <p className="font-medium text-foreground">{title}</p>}
      <div className={cn(title && "mt-0.5 text-secondary")}>{children}</div>
    </div>
  );
}

export interface ErrorInfo {
  title: string;
  reason?: string;
  action?: string;
}

export function ErrorNotice({
  error,
  className,
  compact,
  onDismiss,
}: {
  error: ErrorInfo;
  className?: string;
  compact?: boolean;
  onDismiss?: () => void;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "card flex items-start gap-3 border-danger bg-danger-muted text-xs text-danger",
        compact ? "p-2.5" : "p-3.5",
        className
      )}
    >
      <div className="min-w-0 flex-1">
        <p className="font-bold">{error.title}</p>
        {error.reason && <p className="mt-0.5 text-primary">{error.reason}</p>}
        {!compact && error.action && <p className="mt-1 text-secondary">{error.action}</p>}
      </div>
      {onDismiss && <IconButton icon={X} label="Dismiss" size="xs" onClick={onDismiss} />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Calculators                                                                */
/* -------------------------------------------------------------------------- */

export function num(str: string): number {
  const clean = str.replace(/[\s,_]/g, "");
  return clean === "" ? NaN : Number(clean);
}

export function fmt(val: number, maxDp = 4): string {
  return Number.isFinite(val) ? val.toLocaleString(undefined, { maximumFractionDigits: maxDp }) : "-";
}

export function money(val: number, dp = 2): string {
  return Number.isFinite(val)
    ? val.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp })
    : "-";
}

export function CalcLayout({
  inputs,
  results,
  below,
}: {
  inputs: ReactNode;
  results: ReactNode;
  below?: ReactNode;
}) {
  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Inputs" className="card flex flex-col gap-4 p-5">
          {inputs}
        </section>
        <section aria-label="Results" aria-live="polite" className="flex flex-col gap-3">
          {results}
        </section>
      </div>
      {below}
    </ToolPage>
  );
}

export function NumField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  hint,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  prefix?: string;
  suffix?: string;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          {prefix && (
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted">
              {prefix}
            </span>
          )}
          <Input
            id={id}
            inputMode="decimal"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={value.trim() !== "" && Number.isNaN(num(value))}
            className={cn("h-10 font-mono text-[15px] tabular-nums", prefix && "pl-8", suffix && "pr-14")}
          />
          {suffix && (
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
              {suffix}
            </span>
          )}
        </div>
      )}
    </Field>
  );
}

export function ResultCard({
  label,
  value,
  sub,
  primary,
  copy,
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  primary?: boolean;
  copy?: string;
  className?: string;
}) {
  return (
    <div className={cn("card relative flex flex-col gap-1 p-5", primary && "card-accent", className)}>
      <span className="label">{label}</span>
      <span
        className={cn(
          "font-mono font-bold tracking-tight tabular-nums break-all",
          primary ? "text-[34px] leading-tight md:text-[40px]" : "text-[22px]"
        )}
      >
        {value}
      </span>
      {sub && <span className="text-[13px] text-secondary">{sub}</span>}
      {copy && (
        <span className="absolute top-3 right-3">
          <CopyButton iconOnly size="xs" text={copy} label="Copy result" />
        </span>
      )}
    </div>
  );
}

export function ResultGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

/* -------------------------------------------------------------------------- */
/* Files & Text Panes                                                         */
/* -------------------------------------------------------------------------- */

export function useTextHandoff(onText: (text: string, file?: File) => void): void;
export function useTextHandoff(
  initial: { files?: File[]; text?: string } | undefined,
  onText: (text: string, file?: File) => void,
): void;
export function useTextHandoff(
  arg1: ((text: string, file?: File) => void) | { files?: File[]; text?: string } | undefined,
  arg2?: (text: string, file?: File) => void,
) {
  const onText = typeof arg1 === "function" ? arg1 : arg2;
  const initial = typeof arg1 === "function" ? undefined : arg1;
  const callbackRef = useRef(onText);
  callbackRef.current = onText;
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current || !initial) return;
    handledRef.current = true;
    if (typeof initial.text === "string" && initial.text.length > 0) {
      callbackRef.current?.(initial.text);
      return;
    }
    const f = initial.files?.[0];
    if (f) {
      void readTextFile(f).then((text) => {
        if (text !== null) callbackRef.current?.(text, f);
      });
    }
  }, [initial]);

  useIncomingFiles(async (files) => {
    const file = files[0];
    if (!file) return;
    const text = await readTextFile(file);
    if (text !== null) callbackRef.current?.(text, file);
  });
}

export async function readTextFile(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  if (bytes.includes(0)) {
    toast(`“${file.name}” looks like a binary file, not text`, "error", 3200);
    return null;
  }
  return file.text();
}

export function useFilePicker({
  accept,
  multiple,
  directory,
  onFiles,
}: {
  accept?: string;
  multiple?: boolean;
  directory?: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [controller] = useState(() => createFileInputController());
  const onFilesRef = useRef(onFiles);
  onFilesRef.current = onFiles;
  const open = useCallback(() => controller.open(), [controller]);
  const input = (
    <FileInput
      controller={controller}
      accept={accept}
      multiple={multiple}
      directory={directory}
      onValueChange={(files, details) => {
        if (files.length && details.reason !== "imperative") {
          onFilesRef.current(files);
          queueMicrotask(() => controller.clear());
        }
      }}
    />
  );
  return { open, input };
}

function hasFiles(e: React.DragEvent): boolean {
  return Array.from(e.dataTransfer?.types ?? []).includes("Files");
}

export function useDropTarget(onFiles: (files: File[]) => void, enabled = true, onPathed?: (files: PathedFile[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  return {
    over,
    handlers: enabled
      ? {
          onDragEnter: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth.current++;
            setOver(true);
          },
          onDragOver: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "copy";
          },
          onDragLeave: () => {
            depth.current = Math.max(0, depth.current - 1);
            if (depth.current === 0) setOver(false);
          },
          onDrop: (e: React.DragEvent) => {
            if (!hasFiles(e)) return;
            e.preventDefault();
            depth.current = 0;
            setOver(false);
            if (onPathed) {
              void filesFromDataTransfer(e.dataTransfer).then((files) => files.length && onPathed(files));
              return;
            }
            const files = Array.from(e.dataTransfer.files);
            if (files.length) onFiles(files);
          },
        }
      : {},
  };
}

export function usePasteFiles(
  onFiles: (files: File[]) => void,
  enabled = true,
  onText?: (text: string) => void
) {
  const ref = useRef(onFiles);
  const textRef = useRef(onText);
  ref.current = onFiles;
  textRef.current = onText;
  useEffect(() => {
    if (!enabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)
      ) {
        return;
      }
      const files = filesFromClipboardEvent(e);
      if (files.length) {
        e.preventDefault();
        ref.current(files);
        return;
      }
      if (textRef.current) {
        const text = e.clipboardData?.getData("text/plain");
        if (text) {
          e.preventDefault();
          textRef.current(text);
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [enabled]);
}

export function FileDropZone({
  onFiles,
  onPathed,
  folders,
  accept,
  multiple,
  title = "Drop a file here",
  hint,
  icon: Icon = Upload,
  className,
  children,
  compact,
  paste = true,
  chooseLabel,
}: {
  onFiles?: (files: File[]) => void;
  onPathed?: (files: PathedFile[]) => void;
  folders?: boolean;
  accept?: string;
  multiple?: boolean;
  title?: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  className?: string;
  children?: ReactNode;
  compact?: boolean;
  paste?: boolean;
  chooseLabel?: string;
}) {
  const pathed = onPathed ?? (folders && onFiles ? (entries: PathedFile[]) => onFiles(entries.map((entry) => entry.file)) : undefined);
  const { open: openFolder, input: folderPicker } = useFilePicker({
    multiple: true,
    directory: true,
    onFiles: (files) => {
      const entries = filesFromInput(files);
      if (entries.length) pathed?.(entries);
    },
  });
  const handleFiles =
    onFiles ??
    ((files: File[]) => pathed?.(files.map((file) => ({ file, path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name }))));
  const { open, input } = useFilePicker({ accept, multiple, onFiles: handleFiles });
  const { over, handlers } = useDropTarget(handleFiles, true, pathed);
  usePasteFiles(handleFiles, paste);

  return (
    <div
      {...handlers}
      data-over={over || undefined}
      className={cn(
        "dropzone",
        compact ? "gap-3 px-5 py-8" : "gap-5 px-6 py-12 md:py-16",
        className
      )}
    >
      {input}
      {folders && folderPicker}
      <span className="grid size-11 place-items-center rounded-lg border border-border bg-card text-muted-foreground" aria-hidden>
        {over ? <ArrowDownToLine className="size-5" strokeWidth={2} /> : <Icon className="size-5" strokeWidth={1.75} />}
      </span>
      <div className="flex flex-col gap-2">
        <p
          className={cn(
            "font-display font-bold tracking-tight text-foreground",
            compact ? "text-lg" : "text-2xl leading-tight md:text-3xl"
          )}
        >
          {over ? "Drop to open" : title}
        </p>
        {hint && <p className="mx-auto max-w-md text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Button variant="primary" size="lg" onClick={open}>
          {chooseLabel ?? `Choose ${multiple ? "files" : "file"}`}
        </Button>
        {folders && (
          <Button variant="secondary" size="lg" onClick={openFolder}>
            Choose folder
          </Button>
        )}
        {paste && !compact && (
          <span className="flex items-center gap-1.5 text-xs text-secondary max-md:hidden">
            or paste <Kbd combo="mod+v" />
          </span>
        )}
      </div>
      {children}
      <Badge tone="default">Your files stay on this device</Badge>
    </div>
  );
}

export function Pane({
  title,
  meta,
  actions,
  children,
  className,
  onOpenFile,
  accept,
  onClear,
}: {
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  onOpenFile?: (text: string, file: File) => void;
  accept?: string;
  onClear?: () => void;
}) {
  const { open, input } = useFilePicker({
    accept,
    onFiles: async (files) => {
      const text = await readTextFile(files[0]);
      if (text !== null) onOpenFile?.(text, files[0]);
    },
  });

  return (
    <section className={cn("card-flat flex min-h-0 min-w-0 flex-col overflow-hidden border-border", className)}>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-border pr-1.5 pl-3">
        <h2 className="label text-foreground">{title}</h2>
        {meta && (
          <span className="truncate font-mono text-[11.5px] font-medium text-muted-foreground tabular-nums">
            {meta}
          </span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          {actions}
          {onOpenFile && (
            <>
              {input}
              <IconButton icon={FolderOpen} label="Open file" size="xs" onClick={open} />
            </>
          )}
          {onClear && <IconButton icon={X} label="Clear" size="xs" onClick={onClear} />}
        </div>
      </header>
      {children}
    </section>
  );
}

export function PlainTextArea({
  value,
  onChange,
  placeholder,
  label,
  readOnly,
  className,
  wrap = true,
  onDropText,
}: {
  value: string;
  onChange?: (val: string) => void;
  placeholder?: string;
  label: string;
  readOnly?: boolean;
  className?: string;
  wrap?: boolean;
  onDropText?: (text: string, file: File) => void;
}) {
  return (
    <ShadcnTextarea
      aria-label={label}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      spellCheck={false}
      wrap={wrap ? "soft" : "off"}
      onChange={(e) => onChange?.(e.target.value)}
      onDragOver={(e) => onDropText && e.dataTransfer.types.includes("Files") && e.preventDefault()}
      onDrop={async (e) => {
        const f = e.dataTransfer.files[0];
        if (f && onDropText) {
          e.preventDefault();
          const text = await readTextFile(f);
          if (text !== null) onDropText(text, f);
        }
      }}
      className={cn(
        "min-h-0 w-full flex-1 resize-none rounded-none rounded-b-[var(--r-lg)] border-0 bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary shadow-none placeholder:text-muted-foreground focus-visible:ring-0 focus-visible:shadow-[inset_0_0_0_2px_var(--ring)]",
        !wrap && "whitespace-pre",
        className
      )}
    />
  );
}

export function TransformLayout({
  input,
  setInput,
  output,
  options,
  inputLabel = "Input",
  outputLabel = "Output",
  inputMeta,
  outputMeta,
  placeholder = "Type, paste or drop a text file",
  downloadName,
  mono = true,
  outputNode,
  below,
}: {
  input: string;
  setInput: (val: string) => void;
  output: string;
  options?: ReactNode;
  inputLabel?: string;
  outputLabel?: string;
  inputMeta?: ReactNode;
  outputMeta?: ReactNode;
  placeholder?: string;
  downloadName?: string;
  mono?: boolean;
  outputNode?: ReactNode;
  below?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      {options && <div className="flex shrink-0 flex-wrap items-end gap-3">{options}</div>}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane
          title={inputLabel}
          meta={inputMeta}
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput("")}
          className="min-h-[220px]"
        >
          <PlainTextArea
            label={inputLabel}
            value={input}
            onChange={setInput}
            placeholder={placeholder}
            onDropText={(text) => setInput(text)}
            className={cn(!mono && "font-sans text-[14px]")}
          />
        </Pane>
        <Pane
          title={outputLabel}
          meta={outputMeta}
          className="min-h-[220px]"
          actions={
            <>
              <CopyButton iconOnly size="xs" text={output} disabled={!output} label={`Copy ${outputLabel.toLowerCase()}`} />
              {downloadName && (
                <IconButton
                  icon={Download}
                  label="Download"
                  size="xs"
                  disabled={!output}
                  onClick={() => downloadText(output, downloadName)}
                />
              )}
            </>
          }
        >
          {outputNode ?? (
            <PlainTextArea
              label={outputLabel}
              value={output}
              readOnly
              className={cn(!mono && "font-sans text-[14px]")}
            />
          )}
        </Pane>
      </div>
      {below}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* CodeEditor                                                                 */
/* -------------------------------------------------------------------------- */

export interface CodeEditorHandle {
  focus: () => void;
  revealLine: (line: number, col?: number) => void;
}

const CODE_SHARED = "font-mono text-[12.5px] leading-[20px] whitespace-pre [tab-size:2]";

export const CodeEditor = forwardRef<
  CodeEditorHandle,
  {
    value: string;
    onChange?: (val: string) => void;
    language?: string;
    placeholder?: string;
    readOnly?: boolean;
    errorLine?: number;
    className?: string;
    label?: string;
    lineNumbers?: boolean;
    onDropFile?: (file: File) => void;
  }
>(function CodeEditor(
  {
    value,
    onChange,
    language = "plain",
    placeholder,
    readOnly,
    errorLine,
    className,
    label,
    lineNumbers = true,
    onDropFile,
  },
  ref
) {
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const preRef = useRef<HTMLPreElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const lineCount = useMemo(() => {
    let n = 1;
    for (let i = 0; i < value.length; i++) if (value.charCodeAt(i) === 10) n++;
    return n;
  }, [value]);

  const highlighted = useMemo(
    () => highlight(value, language as "plain" | "json" | "sql" | "yaml" | "xml"),
    [value, language]
  );

  const syncScroll = useCallback(() => {
    const ta = taRef.current;
    if (!ta) return;
    if (preRef.current) {
      preRef.current.scrollTop = ta.scrollTop;
      preRef.current.scrollLeft = ta.scrollLeft;
    }
    if (gutterRef.current) {
      gutterRef.current.scrollTop = ta.scrollTop;
    }
  }, []);

  useImperativeHandle(ref, () => ({
    focus: () => taRef.current?.focus(),
    revealLine(line: number, col = 1) {
      const ta = taRef.current;
      if (!ta) return;
      let off = 0;
      for (let i = 1; i < line; i++) {
        const next = value.indexOf("\n", off);
        if (next < 0) break;
        off = next + 1;
      }
      ta.focus();
      ta.setSelectionRange(off + col - 1, off + col);
      ta.scrollTop = Math.max(0, (line - 4) * 20);
      syncScroll();
    },
  }));

  return (
    <div className={cn("relative flex min-h-0 overflow-hidden border-b border-border bg-muted/30", className)}>
      {lineNumbers && (
        <div
          ref={gutterRef}
          aria-hidden
          className="w-11 shrink-0 overflow-hidden border-r border-subtle bg-panel py-2 pr-2 text-right font-mono text-[11px] leading-[20px] text-disabled select-none"
        >
          {Array.from({ length: Math.min(lineCount, 200000) }, (_, idx) => (
            <div key={idx + 1} className={cn(idx + 1 === errorLine && "bg-danger-muted text-danger")}>
              {idx + 1}
            </div>
          ))}
        </div>
      )}
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden
          data-lang={language}
          className={cn(CODE_SHARED, "pointer-events-none absolute inset-0 overflow-hidden px-3 py-2 text-primary")}
        >
          {highlighted}
          {"\n"}
        </pre>
        <ShadcnTextarea
          ref={taRef}
          value={value}
          aria-label={label ?? "Code editor"}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
          onChange={(e) => onChange?.(e.target.value)}
          onScroll={syncScroll}
          onKeyDown={(e) => {
            if (e.key === "Tab" && !readOnly && !e.metaKey && !e.ctrlKey) {
              e.preventDefault();
              const ta = e.currentTarget;
              const { selectionStart, selectionEnd } = ta;
              const next = value.slice(0, selectionStart) + "  " + value.slice(selectionEnd);
              onChange?.(next);
              requestAnimationFrame(() => ta.setSelectionRange(selectionStart + 2, selectionStart + 2));
            }
          }}
          onDragOver={(e) => onDropFile && e.dataTransfer.types.includes("Files") && e.preventDefault()}
          onDrop={(e) => {
            const f = e.dataTransfer.files[0];
            if (f && onDropFile) {
              e.preventDefault();
              onDropFile(f);
            }
          }}
          className={cn(
            CODE_SHARED,
            "absolute inset-0 size-full resize-none overflow-auto rounded-none border-0 bg-transparent px-3 py-2 text-transparent caret-[var(--foreground)] shadow-none placeholder:text-muted-foreground focus-visible:ring-0 focus:outline-none selection:bg-primary/25 selection:text-transparent"
          )}
        />
      </div>
    </div>
  );
});

export interface CompareViewProps {
  before: string;
  after?: string | null;
  className?: string;
  labels?: [string, string];
}

export function CompareView({
  before,
  after,
  className,
  labels = ["Original", "Result"],
}: CompareViewProps) {
  const [pos, setPos] = useState(50);

  return (
    <div
      className={cn(
        "checker relative touch-none overflow-hidden rounded-[var(--r-lg)] border border-border select-none",
        className
      )}
    >
      <img src={before} alt="Original" className="absolute inset-0 size-full object-contain" draggable={false} />
      {after && (
        <div className="absolute inset-0" style={{ clipPath: `inset(0 0 0 ${pos}%)` }}>
          <img src={after} alt="Result" className="size-full object-contain" draggable={false} />
        </div>
      )}
      <div className="pointer-events-none absolute inset-y-0" style={{ left: `${pos}%` }}>
        <div className="absolute inset-y-0 -translate-x-1/2 border-l border-white/80 shadow-[0_0_0_1px_var(--color-shadow-color)]" />
      </div>
      <ShadcnSlider
        value={pos}
        min={0}
        max={100}
        step={1}
        aria-label="Comparison divider"
        onValueChange={(next) => setPos(Array.isArray(next) ? next[0] : next)}
        className="absolute inset-0 z-10 h-full w-full"
      >
        <SliderControl className="relative h-full w-full cursor-ew-resize">
          <SliderTrack className="h-full w-full rounded-none bg-transparent">
            <SliderThumb className="top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-black/60 text-xs text-white">
              <span aria-hidden="true">⇆</span>
            </SliderThumb>
          </SliderTrack>
        </SliderControl>
      </ShadcnSlider>
      <span className="pointer-events-none absolute top-2 left-2 z-20 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">{labels[0]}</span>
      <span className="pointer-events-none absolute top-2 right-2 z-20 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">{labels[1]}</span>
    </div>
  );
}

export interface ReorderListProps<T> {
  items: T[];
  setItems: (next: T[]) => void;
  render: (item: T, index: number) => ReactNode;
  keyOf: (item: T) => string | number;
  label?: string;
}

export function ReorderList<T>({ items, setItems, render, keyOf, label }: ReorderListProps<T>) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const next = [...items];
    const [picked] = next.splice(from, 1);
    next.splice(to, 0, picked);
    setItems(next);
  };

  return (
    <ul
      className="divide-y divide-border overflow-hidden rounded-lg border border-border"
      aria-label={label}
    >
      {items.map((item, idx) => (
        <li
          key={keyOf(item)}
          draggable
          onDragStart={() => setDragIdx(idx)}
          onDragOver={(e) => {
            e.preventDefault();
            setOverIdx(idx);
          }}
          onDragEnd={() => {
            setDragIdx(null);
            setOverIdx(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (dragIdx !== null) move(dragIdx, idx);
            setDragIdx(null);
            setOverIdx(null);
          }}
          className={cn(
            "flex items-center gap-2 bg-panel/40 px-2 py-2",
            dragIdx === idx && "opacity-40",
            overIdx === idx && dragIdx !== idx && "bg-accent-muted"
          )}
        >
          <GripVertical className="size-4 shrink-0 cursor-grab text-muted" aria-hidden="true" />
          <span className="w-5 shrink-0 text-right text-2xs text-muted tabular-nums">{idx + 1}</span>
          <div className="min-w-0 flex-1">{render(item, idx)}</div>
          <IconButton icon={ArrowUp} label="Move up" size="xs" disabled={idx === 0} onClick={() => move(idx, idx - 1)} />
          <IconButton icon={ArrowDown} label="Move down" size="xs" disabled={idx === items.length - 1} onClick={() => move(idx, idx + 1)} />
          <IconButton
            icon={Trash2}
            label="Remove"
            size="xs"
            onClick={() => setItems(items.filter((_, i) => i !== idx))}
          />
        </li>
      ))}
    </ul>
  );
}
