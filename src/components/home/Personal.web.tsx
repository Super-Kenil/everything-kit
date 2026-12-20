"use client";

import { Link } from "one";
import { FileIcon, Star } from "lucide-react";
import { useShell } from "@/components/shell/context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SectionTitle, ToolTile } from "@/components/ui/cards";
import { CatIcon } from "@/components/ui/icons";
import { getTool } from "@/lib/registry";
import { useStoredRecentFiles } from "@/lib/storage/recent-files";
import { formatBytes, timeAgo, useFavorites, useRecentFiles, useRecentTools } from "@/lib/store";

export function RecentFiles({ limit = 6 }: { limit?: number }) {
  const { files } = useRecentFiles();
  const storedFiles = useStoredRecentFiles();
  const shell = useShell();
  if (!files.length)
    return (
      <div className="relative flex min-h-[140px] w-full flex-col items-start justify-center rounded-xl border border-dashed border-border bg-muted/30 p-6 text-left transition-colors duration-150 hover:bg-muted/50">
        <h3 className="text-sm font-medium text-foreground">Nothing here yet</h3>
        <p className="mt-1 max-w-[46ch] text-xs leading-relaxed text-muted-foreground">
          Open a file to see it here. Names and thumbnails stay in this browser.
        </p>
        <Button
          variant="ghost"
          onClick={shell.pickFiles}
          aria-label="Open a file"
          className="absolute inset-0 z-10 h-full w-full rounded-xl bg-transparent p-0 hover:bg-transparent"
        />
      </div>
    );

  const reopen = (f: (typeof files)[number]) => {
    const match = storedFiles.find((s) => s.name === f.name && s.size === f.size && s.blob);
    if (match?.blob) {
      shell.openFiles([new File([match.blob], match.name, { type: match.type || match.blob.type })]);
      return;
    }
    shell.pickFiles();
  };

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
      {files.slice(0, limit).map((f) => {
        const hasCopy = storedFiles.some((s) => s.name === f.name && s.size === f.size && s.blob);
        return (
          <Button
            key={f.name + f.at}
            variant="outline"
            onClick={() => reopen(f)}
            className="h-auto min-w-0 justify-start gap-2.5 p-2.5 text-left"
            title={hasCopy ? "Click to reopen saved local copy" : "Open again"}
          >
            {f.thumb ? (
              <img src={f.thumb} alt="" className="checker size-10 shrink-0 rounded-md border border-border object-cover" />
            ) : (
              <span className="grid size-10 shrink-0 place-items-center rounded-md border border-border bg-muted text-muted-foreground">
                <FileIcon className="size-4" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-medium text-foreground">{f.name}</span>
              <span className="block truncate font-mono text-[11px] text-muted-foreground">
                {formatBytes(f.size)}, {timeAgo(f.at)}
              </span>
            </span>
          </Button>
        );
      })}
    </div>
  );
}

export function Favorites({ empty = "card" }: { empty?: "card" | "page" }) {
  const { favs } = useFavorites();
  const list = favs.map((s) => getTool(s)).filter((t) => !!t);
  if (!list.length)
    return (
      <Card className="min-h-[140px] justify-center gap-2 p-5">
        <Star className="size-4 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <h3 className="text-sm font-medium text-foreground">Pin your favorites</h3>
        <p className="max-w-[46ch] text-xs leading-relaxed text-muted-foreground">
          Tap the star on any tool to keep it here. Favorites are stored in this browser.
        </p>
        {empty === "page" && (
          <Button variant="default" render={<Link href="/" />} className="mt-2 self-start">
            Browse tools
          </Button>
        )}
      </Card>
    );
  return (
    <div className={`grid gap-2.5 ${empty === "page" ? "sm:grid-cols-2 xl:grid-cols-3" : ""}`}>
      {list.slice(0, empty === "page" ? 999 : 4).map((t) => (
        <ToolTile key={t.slug} tool={t} />
      ))}
    </div>
  );
}

export function RecentlyUsed() {
  const { recent } = useRecentTools();
  const list = recent
    .map((r) => ({ t: getTool(r.slug), at: r.at }))
    .filter((x) => !!x.t)
    .slice(0, 8);
  if (!list.length) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-medium text-muted-foreground">Recently used</span>
      {list.map(({ t, at }) => (
        <Button
          key={t!.slug}
          variant="outline"
          size="xs"
          render={<Link href={`/tools/${t!.slug}`} />}
          className="gap-1.5 rounded-full"
        >
          <CatIcon cat={t!.cat} icon={t!.icon} size="xs" />
          <span>{t!.name}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{timeAgo(at)}</span>
        </Button>
      ))}
    </div>
  );
}

export function HomePersonal() {
  const { files } = useRecentFiles();
  const { favs } = useFavorites();
  const { recent } = useRecentTools();
  if (!files.length && !favs.length && !recent.length) return null;
  return (
    <section className="mt-[var(--section-gap-s)] grid gap-8 border-t border-border pt-10 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <div>
        <SectionTitle
          right={
            <Link href="/recent" className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">
              All recent
            </Link>
          }
        >
          Recent files
        </SectionTitle>
        <RecentFiles />
        <RecentlyUsed />
      </div>
      <div>
        <SectionTitle>Your tools</SectionTitle>
        <Favorites />
      </div>
    </section>
  );
}
