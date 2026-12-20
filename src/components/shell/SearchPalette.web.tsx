"use client";

import { useRouter } from "one";
import { useEffect, useMemo, useState } from "react";
import { CornerDownLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { SoonBadge } from "@/components/ui/cards";
import { CatIcon } from "@/components/ui/icons";
import { categories, getTool, searchTools, totalTools } from "@/lib/registry";
import { useRecentTools } from "@/lib/store";

type Item = {
  key: string;
  href: string;
  cat: string;
  icon: string;
  title: string;
  sub: string;
  group: string;
  live?: boolean;
};

export function SearchPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const { recent } = useRecentTools();

  useEffect(() => {
    if (!open) setQ("");
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const query = q.trim().toLowerCase();
    const cats = categories
      .filter(
        (c) =>
          !query ||
          c.title.toLowerCase().includes(query) ||
          c.label.toLowerCase().includes(query),
      )
      .map((c) => ({
        key: `c-${c.slug}`,
        href: `/${c.slug}`,
        cat: c.slug,
        icon: c.icon,
        title: c.title,
        sub: c.desc,
        group: "Categories",
      }));

    if (!query) {
      const rec = recent
        .slice(0, 5)
        .map((r) => getTool(r.slug))
        .filter((t) => !!t)
        .map((t) => ({
          key: `r-${t.slug}`,
          href: `/tools/${t.slug}`,
          cat: t.cat,
          icon: t.icon,
          title: t.name,
          sub: t.desc,
          group: "Recent",
          live: t.live,
        }));
      return [...rec, ...cats];
    }

    const ts = searchTools(query, 50).map((t) => ({
      key: `t-${t.slug}`,
      href: `/tools/${t.slug}`,
      cat: t.cat,
      icon: t.icon,
      title: t.name,
      sub: t.desc,
      group: "Tools",
      live: t.live,
    }));
    return [...ts, ...cats];
  }, [q, recent]);

  const groups = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of items) {
      const list = map.get(item.group) ?? [];
      list.push(item);
      map.set(item.group, list);
    }
    return [...map.entries()];
  }, [items]);

  const handleAction = (key: string) => {
    const target = items.find((it) => it.key === key);
    if (!target) return;
    onOpenChange(false);
    router.push(target.href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search tools and categories"
      description="Search across all local tools and categories"
      className="top-[12vh] max-w-[600px] translate-y-0"
    >
      <Command filter={false} autoHighlight query={q} onQueryChange={setQ} onAction={handleAction}>
        <CommandInput
          autoFocus
          aria-label="Search tools, categories, recent files"
          placeholder="Search tools, categories, recent files..."
          trailing={<kbd className="kbd shrink-0">Esc</kbd>}
        />
        <CommandList className="max-h-[55vh] p-2">
          <CommandEmpty>No tools match “{q}”.</CommandEmpty>
          {groups.map(([group, list]) => (
            <CommandGroup key={group}>
              <CommandGroupLabel>{group}</CommandGroupLabel>
              {list.map((it) => (
                <CommandItem key={it.key} value={it.key} label={it.title} className="gap-3 px-2 py-2">
                  {(state) => (
                    <>
                      <CatIcon cat={it.cat} icon={it.icon} size="sm" />
                      <span className="shrink-0 font-medium text-foreground">{it.title}</span>
                      {it.live === false && <SoonBadge />}
                      <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {it.sub}
                      </span>
                      {state.highlighted && (
                        <CornerDownLeft className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                      )}
                    </>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </Command>
      <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <kbd className="kbd">↑</kbd>
          <kbd className="kbd">↓</kbd> navigate <kbd className="kbd ml-2">Enter</kbd> open
        </span>
        <Badge variant="secondary" className="font-normal">{totalTools} tools, runs locally</Badge>
      </div>
    </CommandDialog>
  );
}
