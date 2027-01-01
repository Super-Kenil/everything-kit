"use client";

import { Link } from "one";
import { Shuffle, Star } from "lucide-react";
import { InstallButton, LocalBadge, NavButtons, ThemeButton } from "@/components/shell/TopBar";
import { Button } from "@/components/ui/button";
import { CatIcon } from "@/components/ui/icons";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Tool } from "@/lib/registry";
import { useFavorites } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ToolBar({
  tool,
  catLabel,
  related,
}: {
  tool: Tool;
  catLabel: string;
  related: Tool[];
}) {
  const { isFav, toggle } = useFavorites();
  const fav = isFav(tool.slug);

  return (
    <header
      data-cat={tool.cat}
      className="sticky top-0 z-20 flex h-[var(--header-height)] shrink-0 items-center gap-2.5 border-b border-border bg-background/95 px-4 backdrop-blur-xs sm:gap-3 sm:px-6"
    >
      <NavButtons />
      <CatIcon cat={tool.cat} icon={tool.icon} size="lg" className="hidden sm:flex" />
      <div className="min-w-0">
        <nav aria-label="Breadcrumb">
          <ol className="flex min-w-0 items-center gap-1.5 text-xs leading-none text-muted-foreground">
            <li className="hidden shrink-0 items-center gap-1.5 sm:inline-flex">
              <Link href="/" className="hover:text-foreground hover:underline">
                All tools
              </Link>
              <span aria-hidden="true">/</span>
            </li>
            <li className="min-w-0 truncate">
              <Link href={`/${tool.cat}`} className="hover:text-foreground hover:underline">
                {catLabel}
              </Link>
            </li>
            <li aria-current="page" className="sr-only">
              {tool.name}
            </li>
          </ol>
        </nav>
        <h1 className="mt-1 truncate text-[15px] leading-tight font-semibold tracking-tight text-foreground sm:text-base">
          {tool.name}
        </h1>
      </div>
      <Tooltip>
        <TooltipTrigger
          render={
            <Toggle
              variant="default"
              size="sm"
              pressed={fav}
              onPressedChange={() => toggle(tool.slug)}
              aria-label={fav ? "Remove from favorites" : "Add to favorites"}
              className="size-8 rounded-full p-0"
            />
          }
        >
          <Star className={cn("size-4", fav && "fill-foreground text-foreground")} aria-hidden="true" />
        </TooltipTrigger>
        <TooltipContent>{fav ? "Remove from favorites" : "Add to favorites"}</TooltipContent>
      </Tooltip>
      <div className="hidden sm:block">
        <Menu>
          <MenuTrigger
            render={
              <Button variant="ghost" size="sm" className="gap-1.5 text-xs text-muted-foreground hover:text-foreground" />
            }
          >
            <Shuffle className="size-3.5" aria-hidden="true" />
            <span>Related</span>
          </MenuTrigger>
          <MenuContent align="start" className="w-72">
            {related.map((t) => (
              <MenuItem
                key={t.slug}
                value={t.slug}
                render={<Link href={`/tools/${t.slug}`} />}
                className="gap-2.5 py-2"
              >
                <CatIcon cat={t.cat} icon={t.icon} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">{t.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.desc}</span>
                </span>
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      </div>
      <div className="ml-auto flex items-center gap-1.5">
        <LocalBadge />
        <InstallButton />
        <ThemeButton />
      </div>
    </header>
  );
}
