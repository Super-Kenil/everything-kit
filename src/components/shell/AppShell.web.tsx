"use client";

import { usePathname, useRouter } from "one";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Sidebar } from "@/components/shell/Sidebar";
import { ShellContext, type Shell } from "@/components/shell/context";
import { PwaManager } from "@/components/shell/PwaManager";
import { Toaster } from "@/components/ui/toast";
import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from "@/components/ui/drawer";
import { FileInput, createFileInputController } from "@/components/ui/file-input";
import { detectKind, makeThumb, setPendingFiles, type FileKind } from "@/lib/files";
import { getFileTarget } from "@/lib/use-files";
import { preferences, updatePreferences, usePreferences } from "@/lib/storage/preferences";
import { recordRecentFiles } from "@/lib/storage/recent-files";
import { applyTheme, useRecentFiles, useStored, type ThemePref } from "@/lib/store";

const SearchPalette = lazy(() =>
  import("@/components/shell/SearchPalette").then((m) => ({ default: m.SearchPalette })),
);
const SettingsDialog = lazy(() =>
  import("@/components/shell/Dialogs").then((m) => ({ default: m.SettingsDialog })),
);
const DropDialog = lazy(() =>
  import("@/components/shell/Dialogs").then((m) => ({ default: m.DropDialog })),
);

const isEditable = (el: EventTarget | null) => {
  const e = el as HTMLElement | null;
  return !!e && (e.tagName === "INPUT" || e.tagName === "TEXTAREA" || e.tagName === "SELECT" || e.isContentEditable);
};

const textToFile = (text: string) => {
  const t = text.trim();
  let json = false;
  if (/^[[{]/.test(t)) {
    try {
      JSON.parse(t);
      json = true;
    } catch {}
  }
  return json ? new File([text], "pasted.json", { type: "application/json" }) : new File([text], "pasted.txt", { type: "text/plain" });
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const path = usePathname() ?? "/";
  const [search, setSearch] = useState(false);
  const [searchMounted, setSearchMounted] = useState(false);
  const [settings, setSettings] = useState(false);
  const [nav, setNav] = useState(false);
  const [drop, setDrop] = useState<{ files: File[]; kind: FileKind } | null>(null);
  const [hidden, setHidden] = useStored<boolean>("sidebar-hidden", false);
  const [theme] = useStored<ThemePref>("theme", "system");
  const recentFiles = useRecentFiles();
  usePreferences();
  const [filePicker] = useState(() => createFileInputController());

  useEffect(() => {
    return preferences.subscribe(() => {
      setHidden(preferences.get().sidebarCollapsed);
    });
  }, [setHidden]);

  useEffect(() => {
    applyTheme(theme);
    if (theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme("system");
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [theme]);

  useEffect(() => setNav(false), [path]);

  const openFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      if (preferences.get().rememberFiles) {
        files.slice(0, 3).forEach(async (f) => {
          recentFiles.push({ name: f.name, size: f.size, type: f.type, at: Date.now(), thumb: await makeThumb(f) });
        });
      }
      const toolSlug = path.startsWith("/tools/") ? path.split("/")[2] || "" : "";
      void recordRecentFiles(files, toolSlug);
      const t = getFileTarget();
      if (t && path.startsWith("/tools/")) return t(files);
      setDrop({ files, kind: detectKind(files[0]) });
    },
    [path, recentFiles],
  );

  const handleLaunchFiles = useCallback(
    (files: File[]) => {
      if (!files.length) return;
      if (preferences.get().rememberFiles) {
        files.slice(0, 3).forEach(async (f) => {
          recentFiles.push({ name: f.name, size: f.size, type: f.type, at: Date.now(), thumb: await makeThumb(f) });
        });
      }
      void recordRecentFiles(files, "");
      setDrop({ files, kind: detectKind(files[0]) });
    },
    [recentFiles],
  );

  const pickFiles = useCallback(() => {
    filePicker.open();
  }, [filePicker]);

  const pasteFromClipboard = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      const files: File[] = [];
      for (const it of items) {
        const img = it.types.find((t) => t.startsWith("image/"));
        if (img) {
          const b = await it.getType(img);
          files.push(new File([b], `pasted.${img.split("/")[1]}`, { type: img }));
        } else if (it.types.includes("text/plain")) {
          files.push(textToFile(await (await it.getType("text/plain")).text()));
        }
      }
      openFiles(files);
    } catch {
      try {
        const text = await navigator.clipboard.readText();
        if (text) openFiles([textToFile(text)]);
      } catch {}
    }
  }, [openFiles]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchMounted(true);
        setSearch((s) => !s);
      } else if (mod && e.key.toLowerCase() === "o") {
        e.preventDefault();
        pickFiles();
      } else if (e.key === "/" && !isEditable(e.target)) {
        e.preventDefault();
        setSearchMounted(true);
        setSearch(true);
      }
    };
    const onPaste = (e: ClipboardEvent) => {
      if (path !== "/" || isEditable(e.target)) return;
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.length) {
        e.preventDefault();
        return openFiles(files);
      }
      const text = e.clipboardData?.getData("text/plain");
      if (text) openFiles([textToFile(text)]);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [path, openFiles, pickFiles]);

  const shell = useMemo<Shell>(
    () => ({
      openSearch: () => {
        setSearchMounted(true);
        setSearch(true);
      },
      openSettings: () => setSettings(true),
      openFiles,
      pickFiles,
      pasteFromClipboard,
      openNav: () => setNav(true),
      toggleSidebar: () =>
        setHidden((h) => {
          const next = !h;
          void updatePreferences({ sidebarCollapsed: next });
          return next;
        }),
      sidebarHidden: hidden,
    }),
    [openFiles, pickFiles, pasteFromClipboard, hidden, setHidden],
  );

  return (
    <ShellContext.Provider value={shell}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-md focus:bg-ink focus:px-3 focus:py-2 focus:text-paper">
        Skip to content
      </a>
      {!hidden && (
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[var(--sidebar-width)] border-r border-sidebar-border bg-sidebar lg:block">
          <Sidebar />
        </aside>
      )}
      <Drawer side="left" open={nav} onOpenChange={setNav}>
        <DrawerBackdrop className="lg:hidden" />
        <DrawerContent className="w-[min(300px,86vw)] p-0 lg:hidden">
          <DrawerTitle className="visually-hidden">Navigation</DrawerTitle>
          <DrawerDescription className="visually-hidden">
            Browse categories, tools, recent files, and settings
          </DrawerDescription>
          <Sidebar mobile onClose={() => setNav(false)} />
        </DrawerContent>
      </Drawer>
      <div id="main" className={`flex min-h-dvh min-w-0 flex-col ${hidden ? "" : "lg:pl-[var(--sidebar-width)]"}`}>
        {children}
      </div>
      <FileInput
        controller={filePicker}
        multiple
        onValueChange={(files, details) => {
          if (files.length && details.reason !== "imperative") {
            openFiles(files);
            queueMicrotask(() => filePicker.clear());
          }
        }}
      />
      {searchMounted && (
        <Suspense fallback={null}>
          <SearchPalette open={search} onOpenChange={setSearch} />
        </Suspense>
      )}
      {settings && (
        <Suspense fallback={null}>
          <SettingsDialog onClose={() => setSettings(false)} />
        </Suspense>
      )}
      {drop && (
        <Suspense fallback={null}>
          <DropDialog
            files={drop.files}
            kind={drop.kind}
            onClose={() => setDrop(null)}
            onPick={(slug) => {
              setPendingFiles(drop.files);
              setDrop(null);
              router.push(`/tools/${slug}`);
            }}
          />
        </Suspense>
      )}
      <PwaManager onLaunchFiles={handleLaunchFiles} />
      <Toaster />
    </ShellContext.Provider>
  );
}
