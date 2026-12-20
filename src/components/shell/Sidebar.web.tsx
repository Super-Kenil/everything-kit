"use client";

import { Link, usePathname } from "one";
import { useState } from "react";
import { ChevronRight, Clock, Home, Mail, PanelLeftClose, Search, Settings, Shield, Star, X } from "lucide-react";
import { useShell } from "@/components/shell/context";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CatIcon, Logo } from "@/components/ui/icons";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { categories, featuredIn, getTool } from "@/lib/registry";
import { site } from "@/lib/site";
import { cn } from "@/lib/utils";

const navItem =
  "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium no-underline transition-colors";
const navIdle = "text-sidebar-foreground/75 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";
const navActive = "bg-sidebar-accent text-sidebar-accent-foreground font-medium";

export function Sidebar({ mobile = false, onClose }: { mobile?: boolean; onClose?: () => void }) {
  const path = usePathname() ?? "/";
  const shell = useShell();
  const toolSlug = path.startsWith("/tools/") ? path.split("/")[2] : undefined;
  const activeCat = toolSlug ? getTool(toolSlug)?.cat : path.split("/")[1];
  const [open, setOpen] = useState<string | null>(null);
  const expanded = open ?? activeCat ?? null;

  const isActive = (href: string) =>
    href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`);

  return (
    <nav aria-label="Main" className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="flex h-[var(--header-height)] shrink-0 items-center justify-between border-b border-sidebar-border px-4">
        <Link href="/" onClick={onClose} aria-label={`${site.name} home`} className="no-underline">
          <Logo />
        </Link>
        {mobile ? (
          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close menu">
            <X className="size-4" aria-hidden="true" />
          </Button>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={shell.toggleSidebar}
            aria-label="Hide sidebar"
            title="Hide sidebar"
          >
            <PanelLeftClose className="size-4" aria-hidden="true" />
          </Button>
        )}
      </div>

      <div className="px-3 pt-3">
        <Button
          variant="outline"
          onClick={() => {
            onClose?.();
            shell.openSearch();
          }}
          aria-label="Search tools"
          className="h-8 w-full justify-start gap-2 rounded-md border-input bg-background px-2.5 text-left text-xs font-normal text-muted-foreground shadow-xs"
        >
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate whitespace-nowrap">Search tools...</span>
          <span className="flex shrink-0 gap-1">
            <kbd className="kbd">Ctrl</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </Button>
      </div>

      <ScrollArea className="min-h-0 flex-1">
        <div className="px-3 pt-3 pb-4">
          <ul className="flex flex-col gap-0.5">
            {([
              { href: "/", label: "Home", Icon: Home },
              { href: "/recent", label: "Recent", Icon: Clock },
              { href: "/favorites", label: "Favorites", Icon: Star },
            ] as const).map(({ href, label, Icon }) => (
              <li key={href}>
                <Link href={href} onClick={onClose} className={cn(navItem, isActive(href) ? navActive : navIdle)}>
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>

          <div className="px-2.5 pt-5 pb-1.5 text-xs font-medium text-muted-foreground">Categories</div>
          <ul className="flex flex-col gap-0.5">
            {categories.map((c) => {
              const isOpen = expanded === c.slug;
              const here = activeCat === c.slug;
              return (
                <li key={c.slug}>
                  <Collapsible
                    open={isOpen}
                    onOpenChange={(next) => setOpen(next ? c.slug : "")}
                  >
                    <div
                      className={cn(
                        "group flex h-8 items-center rounded-md transition-colors",
                        here ? "bg-sidebar-accent text-sidebar-accent-foreground" : "hover:bg-sidebar-accent/70",
                      )}
                    >
                      <Link
                        href={`/${c.slug}`}
                        onClick={onClose}
                        className="flex h-full min-w-0 flex-1 items-center gap-2.5 pl-2.5 text-sm font-medium text-sidebar-foreground/80 no-underline group-hover:text-sidebar-accent-foreground"
                      >
                        <CatIcon cat={c.slug} icon={c.icon} size="xs" />
                        <span className={cn("truncate", here && "text-sidebar-accent-foreground")}>{c.label}</span>
                      </Link>
                      <span className="pr-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {c.tools.length}
                      </span>
                      <CollapsibleTrigger
                        className="grid h-full w-7 place-items-center rounded-r-md text-muted-foreground hover:text-foreground [&[data-open]>svg]:rotate-90"
                        aria-label={`${isOpen ? "Collapse" : "Expand"} ${c.label}`}
                      >
                        <ChevronRight className="size-3.5 transition-transform duration-150" aria-hidden="true" />
                      </CollapsibleTrigger>
                    </div>
                    <CollapsiblePanel>
                      <ul className="mt-0.5 mb-1 ml-3.5 flex flex-col gap-0.5 border-l border-sidebar-border pl-2">
                        {featuredIn(c.slug).map((t) => (
                          <li key={t.slug}>
                            <Link
                              href={`/tools/${t.slug}`}
                              onClick={onClose}
                              className={cn(
                                "flex h-7 items-center truncate rounded-md px-2 text-[13px] no-underline transition-colors",
                                toolSlug === t.slug
                                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                                  : "text-muted-foreground hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
                              )}
                            >
                              {t.name}
                            </Link>
                          </li>
                        ))}
                        <li>
                          <Link
                            href={`/${c.slug}`}
                            onClick={onClose}
                            className="flex h-7 items-center px-2 text-xs text-muted-foreground no-underline hover:text-foreground hover:underline"
                          >
                            All {c.tools.length}
                          </Link>
                        </li>
                      </ul>
                    </CollapsiblePanel>
                  </Collapsible>
                </li>
              );
            })}
          </ul>
        </div>
      </ScrollArea>

      <Separator className="bg-sidebar-border" />
      <div className="shrink-0 p-3">
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link href="/contact" onClick={onClose} className={cn(navItem, isActive("/contact") ? navActive : navIdle)}>
              <Mail className="size-4" aria-hidden="true" /> Contact
            </Link>
          </li>
          <li>
            <Link href="/privacy" onClick={onClose} className={cn(navItem, isActive("/privacy") ? navActive : navIdle)}>
              <Shield className="size-4" aria-hidden="true" /> Privacy
            </Link>
          </li>
          <li>
            <Link href="/settings" onClick={onClose} className={cn(navItem, isActive("/settings") ? navActive : navIdle)}>
              <Settings className="size-4" aria-hidden="true" /> Settings
            </Link>
          </li>
        </ul>
      </div>
    </nav>
  );
}
