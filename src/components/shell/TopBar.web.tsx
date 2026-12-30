"use client";

import { Link, type Href } from "one";
import { Download, LockKeyhole, Menu, Moon, PanelLeftOpen, Search, Settings, Sun } from "lucide-react";
import { useShell } from "@/components/shell/context";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { installPwa, usePwaState } from "@/lib/pwa";
import { totalTools } from "@/lib/registry";
import { useTheme } from "@/lib/store";

export function ThemeButton() {
  const { set } = useTheme();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            onClick={() => set(document.documentElement.dataset.theme === "dark" ? "light" : "dark")}
            aria-label="Toggle dark mode"
          />
        }
      >
        <Moon className="size-4 dark:hidden" aria-hidden="true" />
        <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>Toggle theme</TooltipContent>
    </Tooltip>
  );
}

export function LocalBadge() {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            tabIndex={0}
            className="hidden h-auto items-center gap-1.5 border-0 bg-transparent px-1 text-xs font-medium text-muted-foreground md:inline-flex"
          />
        }
      >
        <LockKeyhole className="size-3.5 text-foreground" aria-hidden="true" />
        Runs on-device
      </TooltipTrigger>
      <TooltipContent>Everything runs on your device. Nothing is uploaded.</TooltipContent>
    </Tooltip>
  );
}

export function NavButtons() {
  const shell = useShell();
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={shell.openNav}
        className="lg:hidden"
        aria-label="Open menu"
      >
        <Menu className="size-[18px]" aria-hidden="true" />
      </Button>
      {shell.sidebarHidden && (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon"
                onClick={shell.toggleSidebar}
                className="hidden lg:inline-flex"
                aria-label="Show sidebar"
              />
            }
          >
            <PanelLeftOpen className="size-4" aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent>Show sidebar</TooltipContent>
        </Tooltip>
      )}
    </>
  );
}

export function InstallButton() {
  const { canInstall, installed } = usePwaState();
  if (installed || !canInstall) return null;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void installPwa()}
            className="h-8 gap-1.5 px-2 sm:px-2.5 text-xs"
            aria-label="Install app"
          />
        }
      >
        <Download className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Install</span>
      </TooltipTrigger>
      <TooltipContent>Install Everything Kit as a desktop or mobile app</TooltipContent>
    </Tooltip>
  );
}

export function TopBar({ crumbs }: { crumbs?: { label: string; href?: Href }[] }) {
  const shell = useShell();
  return (
    <header className="sticky top-0 z-30 flex h-[var(--header-height)] shrink-0 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6">
      <NavButtons />
      <Link href="/" className="flex items-center no-underline lg:hidden" aria-label="Everything Kit home">
        <Logo compact />
      </Link>
      {crumbs ? (
        <nav aria-label="Breadcrumb" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
            <li className="hidden shrink-0 sm:inline">
              <Link href="/" className="hover:text-foreground hover:underline">
                All tools
              </Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.label} className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">
                  /
                </span>
                {c.href ? (
                  <Link href={c.href} className="truncate hover:text-foreground hover:underline">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="truncate font-medium text-foreground">
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      ) : (
        <div className="hidden min-w-0 items-center gap-2 lg:flex">
          <span className="text-sm font-medium text-foreground">All tools</span>
          <span className="text-muted-foreground" aria-hidden="true">
            /
          </span>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">{totalTools}</span>
        </div>
      )}
      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <Button
          variant="outline"
          onClick={shell.openSearch}
          className="hidden h-8 w-[200px] justify-start gap-2 px-2.5 text-xs font-normal text-muted-foreground md:flex xl:w-[240px]"
          aria-label="Search tools"
        >
          <Search className="size-3.5 shrink-0" aria-hidden="true" />
          <span className="flex-1 truncate text-left">Search tools...</span>
          <span className="flex shrink-0 gap-1">
            <kbd className="kbd">Ctrl</kbd>
            <kbd className="kbd">K</kbd>
          </span>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={shell.openSearch}
          className="md:hidden"
          aria-label="Search tools"
        >
          <Search className="size-[18px]" aria-hidden="true" />
        </Button>
        <LocalBadge />
        <InstallButton />
        <ThemeButton />
        <Button
          variant="ghost"
          size="icon"
          aria-label="Settings"
          title="Settings"
          render={<Link href="/settings" />}
        >
          <Settings className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </header>
  );
}
