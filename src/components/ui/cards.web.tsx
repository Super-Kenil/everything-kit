import { Link } from "one";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CatIcon } from "@/components/ui/icons";
import { Separator } from "@/components/ui/separator";
import type { Tool } from "@/lib/registry";
import { getCategory } from "@/lib/registry";
import { cn } from "@/lib/utils";

export function SoonBadge() {
  return <Badge variant="secondary">Soon</Badge>;
}

export function ToolTile({ tool, className = "" }: { tool: Tool; className?: string }) {
  return (
    <Link href={`/tools/${tool.slug}`} className={cn("group block min-w-0 no-underline", className)}>
      <Card className="h-full flex-row items-center gap-3 p-3.5 transition-colors hover:bg-accent/50">
        <CatIcon cat={tool.cat} icon={tool.icon} />
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium text-foreground">{tool.name}</span>
            {!tool.live && <SoonBadge />}
          </div>
          <p className="line-clamp-2 text-xs text-muted-foreground">{tool.desc}</p>
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
      </Card>
    </Link>
  );
}

export function QuickTile({ tool }: { tool: Tool }) {
  return (
    <Link href={`/tools/${tool.slug}`} className="group block min-w-0 no-underline">
      <Card className="flex-row items-center gap-3 px-4 py-3.5 transition-colors hover:bg-accent/50">
        <CatIcon cat={tool.cat} icon={tool.icon} />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{tool.name}</span>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
      </Card>
    </Link>
  );
}

export function FeatureRow({ tool }: { tool: Tool }) {
  return (
    <Link
      href={`/tools/${tool.slug}`}
      className="group flex min-w-0 items-center gap-3.5 px-4 py-3.5 no-underline transition-colors hover:bg-accent/50"
    >
      <CatIcon cat={tool.cat} icon={tool.icon} size="lg" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{tool.name}</span>
          {!tool.live && <SoonBadge />}
        </div>
        <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{tool.desc}</p>
      </div>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}

export function FeaturedCard({ tool }: { tool: Tool }) {
  const cat = getCategory(tool.cat);
  return (
    <Link href={`/tools/${tool.slug}`} className="group block min-w-0 no-underline">
      <Card className="h-full justify-between transition-colors hover:bg-accent/40">
        <CardHeader>
          <div className="flex items-center justify-between gap-2 pb-1">
            <CatIcon cat={tool.cat} icon={tool.icon} size="lg" />
            <div className="flex items-center gap-1.5">
              {!tool.live && <SoonBadge />}
              {cat && <Badge variant="outline">{cat.label}</Badge>}
            </div>
          </div>
          <CardTitle className="text-base">{tool.name}</CardTitle>
          <CardDescription>{tool.desc}</CardDescription>
        </CardHeader>
        <CardFooter className="justify-end pt-0 text-xs font-medium text-muted-foreground group-hover:text-foreground">
          <span className="inline-flex items-center gap-1">
            Open tool <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </CardFooter>
      </Card>
    </Link>
  );
}

export function MediumCard({ tool, tag }: { tool: Tool; tag?: string }) {
  return (
    <Link href={`/tools/${tool.slug}`} className="group block min-w-0 no-underline">
      <Card className="h-full gap-3 p-4 transition-colors hover:bg-accent/50">
        <div className="flex items-center justify-between gap-2">
          <CatIcon cat={tool.cat} icon={tool.icon} />
          <div className="flex items-center gap-1.5">
            {!tool.live && <SoonBadge />}
            {tag && <Badge variant="outline">{tag}</Badge>}
          </div>
        </div>
        <div className="space-y-1">
          <CardTitle className="text-sm">{tool.name}</CardTitle>
          <CardDescription className="text-xs">{tool.desc}</CardDescription>
        </div>
      </Card>
    </Link>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 space-y-2.5">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">{children}</h2>
        {right}
      </div>
      <Separator />
    </div>
  );
}
