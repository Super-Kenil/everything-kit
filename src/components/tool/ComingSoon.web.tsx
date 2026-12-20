"use client";

import { Link } from "one";
import { Hammer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ToolTile } from "@/components/ui/cards";
import { getTool, tools } from "@/lib/registry";

export function ComingSoon({ slug }: { slug: string }) {
  const tool = getTool(slug);
  const alts = tools.filter((t) => t.live && t.cat === tool?.cat).slice(0, 4);
  const fallback = alts.length ? alts : tools.filter((t) => t.live).slice(0, 4);

  return (
    <div className="flex min-h-[calc(100dvh-var(--header-height))] items-center justify-center p-6">
      <Card className="w-full max-w-[620px] gap-4 p-6 sm:p-8">
        <Hammer className="size-6 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          In the workshop
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          <b className="font-semibold text-foreground">{tool?.name}</b> is on the build list for this kit. It will run fully in your browser like every other tool here. Meanwhile, these work right now:
        </p>
        <div className="mt-1 grid gap-3 sm:grid-cols-2">
          {fallback.map((t) => (
            <ToolTile key={t.slug} tool={t} />
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-3">
          <Button variant="outline" render={<Link href={`/${tool?.cat ?? ""}`} />}>
            More {tool?.cat} tools
          </Button>
          <Button variant="default" render={<Link href="/contact" />}>
            Request it sooner
          </Button>
        </div>
      </Card>
    </div>
  );
}
