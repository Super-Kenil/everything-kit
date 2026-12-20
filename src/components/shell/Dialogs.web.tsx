"use client";

import { Link } from "one";
import { Monitor, Moon, Sun, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@/components/ui/segmented-control";
import { SoonBadge } from "@/components/ui/cards";
import { CatIcon } from "@/components/ui/icons";
import { kindLabel, suggestionsFor, type FileKind } from "@/lib/files";
import { getTool } from "@/lib/registry";
import { clearRecentFiles, useStoredRecentFiles } from "@/lib/storage/recent-files";
import { formatBytes, useFavorites, useRecentFiles, useRecentTools, useTheme, type ThemePref } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Modal({
  title,
  onClose,
  children,
  width = "max-w-[520px]",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: string;
}) {
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogBackdrop />
      <DialogContent className={cn("w-[calc(100%-2rem)] gap-0 overflow-hidden p-0", width)}>
        <DialogHeader className="flex shrink-0 flex-row items-center justify-between border-b border-border px-4 py-3 text-left">
          <DialogTitle className="text-base">{title}</DialogTitle>
          <DialogDescription className="visually-hidden">{title}</DialogDescription>
          <DialogClose render={<Button variant="ghost" size="icon-xs" aria-label="Close" />}>
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto p-4">{children}</div>
      </DialogContent>
    </Dialog>
  );
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { pref, set } = useTheme();
  const fav = useFavorites();
  const rec = useRecentTools();
  const files = useRecentFiles();
  const storedFiles = useStoredRecentFiles();
  const recentFileCount = Math.max(files.files.length, storedFiles.length);

  return (
    <Modal title="Settings" onClose={onClose}>
      <div className="mb-2 text-xs font-medium text-foreground">Appearance</div>
      <SegmentedControl<ThemePref>
        aria-label="Appearance"
        value={pref}
        onValueChange={(v) => {
          if (v) set(v);
        }}
        className="flex w-full"
      >
        <SegmentedControlIndicator />
        {(
          [
            ["light", "Light", Sun],
            ["dark", "Dark", Moon],
            ["system", "System", Monitor],
          ] as const
        ).map(([v, l, Icon]) => (
          <SegmentedControlItem key={v} value={v} className="flex-1 gap-1.5">
            <Icon className="size-3.5" aria-hidden="true" />
            <span>{l}</span>
          </SegmentedControlItem>
        ))}
      </SegmentedControl>

      <div className="mt-6 mb-2 text-xs font-medium text-foreground">Stored in this browser</div>
      <div className="divide-y divide-border rounded-lg border border-border bg-card">
        {[
          ["Favorites", `${fav.favs.length} tools`, fav.clear],
          ["Recently used tools", `${rec.recent.length} tools`, rec.clear],
          [
            "Recent files",
            `${recentFileCount} files, names & thumbnails, plus optional copies`,
            () => {
              files.clear();
              void clearRecentFiles().catch(() => {});
            },
          ],
        ].map(([l, s, fn]) => (
          <div key={l as string} className="flex items-center gap-3 px-3 py-2.5">
            <div className="flex-1">
              <div className="text-sm font-medium text-foreground">{l as string}</div>
              <div className="text-xs text-muted-foreground">{s as string}</div>
            </div>
            <Button variant="outline" size="sm" onClick={fn as () => void}>
              Clear
            </Button>
          </div>
        ))}
      </div>
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        Nothing here ever leaves your device. Files are processed in this tab and are never uploaded.
      </p>
    </Modal>
  );
}

export function DropDialog({
  files,
  kind,
  onPick,
  onClose,
}: {
  files: File[];
  kind: FileKind;
  onPick: (slug: string) => void;
  onClose: () => void;
}) {
  const total = files.reduce((a, f) => a + f.size, 0);
  const list = suggestionsFor[kind].map((s) => getTool(s)).filter((t) => !!t);
  list.sort((a, b) => Number(b.live) - Number(a.live));

  return (
    <Modal title="What do you want to do?" onClose={onClose} width="max-w-[600px]">
      <div className="mb-4 flex items-center gap-3 rounded-lg border border-border bg-muted/50 px-3 py-2.5 text-foreground">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {files.length === 1 ? files[0].name : `${files.length} files`}
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            {kindLabel[kind]}, {formatBytes(total)}
          </div>
        </div>
        <Badge variant="secondary" className="font-normal">Stays on device</Badge>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {list.map((t) => (
          <Button
            key={t.slug}
            variant="outline"
            onClick={() => onPick(t.slug)}
            data-cat={t.cat}
            className="h-auto w-full justify-start gap-2.5 p-2.5 text-left"
          >
            <CatIcon cat={t.cat} icon={t.icon} />
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                {t.name} {!t.live && <SoonBadge />}
              </span>
              <span className="line-clamp-1 block text-xs font-normal text-muted-foreground">
                {t.desc}
              </span>
            </span>
          </Button>
        ))}
      </div>
      <div className="mt-4 text-right">
        <Button
          variant="link"
          size="sm"
          render={<Link href="/" onClick={onClose} />}
          className="px-0"
        >
          Browse all tools
        </Button>
      </div>
    </Modal>
  );
}
