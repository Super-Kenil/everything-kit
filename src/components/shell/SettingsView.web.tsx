"use client";

import { Link } from "one";
import { useEffect, useState } from "react";
import { Download, HardDrive, Monitor, Moon, Palette, RefreshCw, Shield, Sun, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { applyPwaUpdate, installPwa, usePwaState } from "@/lib/pwa";
import { site } from "@/lib/site";
import { clearAllLocalData, estimateStorage } from "@/lib/storage/idb";
import { loadPreferences, updatePreferences, usePreferences } from "@/lib/storage/preferences";
import { listProjects } from "@/lib/storage/projects";
import { clearRecentFiles, dropFileCopies, loadRecentFiles, useStoredRecentFiles } from "@/lib/storage/recent-files";
import { formatBytes, useFavorites, useRecentFiles, useRecentTools, useTheme, type ThemePref } from "@/lib/store";

const THEMES: Array<{ value: ThemePref; label: string; Icon: typeof Sun }> = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
];

export function SettingsView() {
  const { pref: theme, set: setTheme } = useTheme();
  const prefs = usePreferences();
  const storedFiles = useStoredRecentFiles();
  const legacyRecentFiles = useRecentFiles();
  const recentTools = useRecentTools();
  const favorites = useFavorites();
  const pwa = usePwaState();
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    void estimateStorage().then(setStorage);
  }, [storedFiles.length, prefs.keepFileCopies]);

  const copiedCount = storedFiles.filter((f) => Boolean(f.blob)).length;
  const copiedBytes = storedFiles.reduce((sum, f) => sum + (f.blob?.size ?? 0), 0);
  const recentCount = Math.max(storedFiles.length, legacyRecentFiles.files.length);

  const eraseAll = async () => {
    await clearAllLocalData();
    legacyRecentFiles.clear();
    recentTools.clear();
    favorites.clear();
    setTheme("system");
    if (typeof localStorage !== "undefined") {
      for (const k of Object.keys(localStorage)) {
        if (k.startsWith(site.storagePrefix)) localStorage.removeItem(k);
      }
    }
    await Promise.all([listProjects(), loadPreferences(), loadRecentFiles()]);
    setConfirmClear(false);
    toast("All local data erased");
    void estimateStorage().then(setStorage);
  };

  return (
    <div className="mx-auto max-w-[820px] space-y-6 pt-2">
      <header className="space-y-1.5 border-b border-border pb-5">
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Preferences and local data
        </h1>
        <p className="max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
          Theme, file history, projects and privacy defaults, all stored in this browser.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
            Appearance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Field>
            <FieldLabel className="visually-hidden">Theme</FieldLabel>
            <RadioGroup
              value={theme}
              onValueChange={(next) => {
                if (next) setTheme(next);
              }}
              className="grid gap-2 sm:grid-cols-3"
            >
              {THEMES.map(({ value, label, Icon }) => {
                const active = theme === value;
                return (
                  <label
                    key={value}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      active
                        ? "border-primary bg-accent text-accent-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-accent/50 hover:text-foreground",
                    )}
                  >
                    <Radio value={value} />
                    <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <span className="text-sm font-medium text-foreground">{label}</span>
                  </label>
                );
              })}
            </RadioGroup>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Shield className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
            Files and history
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground">Remember recent files</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Shows your last opened files on the home page and Recent Files for quick re-entry.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2.5">
              {recentCount > 0 && (
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    void clearRecentFiles();
                    legacyRecentFiles.clear();
                    toast("Cleared recent files");
                  }}
                >
                  Clear ({recentCount})
                </Button>
              )}
              <label className="flex shrink-0 cursor-pointer items-center gap-3 select-none">
                <span className="w-6 text-right font-mono text-xs text-muted-foreground">{prefs.rememberFiles ? "On" : "Off"}</span>
                <Switch
                  aria-label="Remember recent files"
                  checked={prefs.rememberFiles}
                  onCheckedChange={(rememberFiles) => void updatePreferences({ rememberFiles })}
                />
              </label>
            </div>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground">Keep copies of recent files</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Store local copies in IndexedDB (up to 25 MB per file) so clicking a recent file reopens it in one click.
                {copiedCount > 0 ? ` Currently ${formatBytes(copiedBytes)} across ${copiedCount} file(s).` : ""}
              </p>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-3 select-none">
              <span className="w-6 text-right font-mono text-xs text-muted-foreground">{prefs.keepFileCopies ? "On" : "Off"}</span>
              <Switch
                aria-label="Keep copies of recent files"
                checked={prefs.keepFileCopies}
                onCheckedChange={(keepFileCopies) => {
                  void updatePreferences({ keepFileCopies });
                  if (!keepFileCopies) void dropFileCopies();
                }}
              />
            </label>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground">Sidebar navigation</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                Choose whether the desktop category sidebar starts expanded or collapsed.
              </p>
            </div>
            <label className="flex shrink-0 cursor-pointer items-center gap-3 select-none">
              <span className="font-mono text-xs text-muted-foreground">{prefs.sidebarCollapsed ? "Collapsed" : "Expanded"}</span>
              <Switch
                aria-label="Sidebar navigation"
                checked={!prefs.sidebarCollapsed}
                onCheckedChange={(expanded) => void updatePreferences({ sidebarCollapsed: !expanded })}
              />
            </label>
          </div>

          <Separator />

          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-sm font-medium text-foreground">Recently used tools</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                {recentTools.recent.length > 0
                  ? `${recentTools.recent.length} tool(s) recorded in quick history.`
                  : "No recently used tools recorded."}
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              disabled={recentTools.recent.length === 0}
              onClick={() => {
                recentTools.clear();
                toast("Cleared tool history");
              }}
            >
              Clear tool history
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Download className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              App & offline
            </CardTitle>
            <CardDescription className="max-w-[54ch] text-xs leading-relaxed">
              {pwa.installed
                ? "Running as an installed app on this device. The home shell and previously opened tools work offline, and supported files can open directly in Everything Kit on compatible desktop browsers."
                : pwa.canInstall
                  ? "Install Everything Kit on this device for a dedicated window, app launcher shortcut, offline launch, and direct file opening where supported."
                  : pwa.isIos
                    ? "On iPhone or iPad, tap Share and choose “Add to Home Screen” to install Everything Kit."
                    : pwa.isMacSafari
                      ? "In Safari on macOS, choose File → Add to Dock to install Everything Kit as an app."
                      : "Use your browser’s install option (address bar icon or menu) on Windows, macOS, Linux, ChromeOS, or Android. On Safari (macOS), choose File → Add to Dock; on iOS, tap Share → Add to Home Screen."}
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {pwa.updateReady && (
              <Button variant="outline" size="sm" onClick={applyPwaUpdate}>
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Reload to update
              </Button>
            )}
            {!pwa.installed && pwa.canInstall && (
              <Button
                variant="default"
                size="sm"
                onClick={async () => {
                  const outcome = await installPwa();
                  if (outcome === "accepted") toast.success("App installed");
                }}
              >
                <Download className="size-3.5" aria-hidden="true" />
                Install app
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <HardDrive className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
              Local data and storage
            </CardTitle>
            <CardDescription className="text-xs">
              {storage
                ? `Using ${formatBytes(storage.usage)}${storage.quota ? ` of ${formatBytes(storage.quota)}` : ""} browser storage.`
                : "Stored on-device"}
            </CardDescription>
            <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
              <Shield className="mr-1 inline size-3.5 align-[-2px]" strokeWidth={1.75} aria-hidden="true" />
              See our{" "}
              <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">
                Privacy overview
              </Link>{" "}
              for how zero-upload processing works.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmClear(true)}
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
            Erase all local data
          </Button>
        </CardContent>
      </Card>

      <AlertDialog open={confirmClear} onOpenChange={setConfirmClear}>
        <AlertDialogBackdrop />
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Erase all local data?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes all saved preferences, recent files (including any stored file copies), recently used tools, and
              saved tool projects from this browser.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" size="sm" />}>
              Cancel
            </AlertDialogClose>
            <Button variant="destructive" size="sm" onClick={() => void eraseAll()}>
              Erase everything
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
