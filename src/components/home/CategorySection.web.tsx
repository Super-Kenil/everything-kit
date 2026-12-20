import { Link } from "one";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FeaturedCard, MediumCard, ToolTile } from "@/components/ui/cards";
import { featuredIn, toolsIn, type Category } from "@/lib/registry";

export function CategoryHeader({ cat, accent }: { cat: Category; accent?: boolean }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <div className="mb-2 flex items-center gap-2">
          <span className={`rounded-full px-2 py-0.5 font-mono text-[11px] text-muted-foreground ${accent ? "bg-card" : "bg-muted"}`}>{String(cat.index).padStart(2, "0")}</span>
          <span className="label">{cat.label}</span>
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{cat.title}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{cat.desc}</p>
      </div>
      <Link href={`/${cat.slug}`} className="group flex items-center gap-3" aria-label={`All ${cat.tools.length} ${cat.label} tools`}>
        <span className="text-right">
          <span className="block text-3xl leading-none font-bold tracking-tight text-foreground">{cat.tools.length}</span>
          <span className="label text-[11px]">Tools</span>
        </span>
        <span className="grid size-10 place-items-center rounded-lg border border-border bg-card text-foreground transition-colors duration-150 group-hover:bg-accent">
          <ArrowRight className="size-4" strokeWidth={1.75} />
        </span>
      </Link>
    </div>
  );
}

export function CategorySection({ cat, variant }: { cat: Category; variant: number }) {
  const featured = featuredIn(cat.slug).slice(0, 3);
  const rest = toolsIn(cat.slug).filter((t) => !featured.includes(t));
  const accent = variant === 1;
  const layout = cat.index % 3;

  const body = (
    <>
      <CategoryHeader cat={cat} accent={accent} />
      <div className={`grid gap-5 ${featured.length >= 3 ? "md:grid-cols-3" : featured.length === 2 ? "md:grid-cols-2 xl:grid-cols-[1fr_1fr_minmax(0,1fr)]" : ""}`}>
        {featured.map((t) => (
          <FeaturedCard key={t.slug} tool={t} />
        ))}
        {featured.length === 2 && (
          <div className="card hidden min-w-0 flex-col p-4 xl:flex">
            <div className="label mb-3">Also in {cat.label}</div>
            <div className="flex flex-col gap-2">
              {rest.slice(0, 6).map((t) => (
                <Link key={t.slug} href={`/tools/${t.slug}`} className="group rounded-lg px-2 py-1.5 transition-colors duration-150 hover:bg-accent">
                  <span className="block text-[13px] font-medium text-foreground group-hover:underline">{t.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.desc}</span>
                </Link>
              ))}
            </div>
            <Link href={`/${cat.slug}`} className="mt-auto flex items-center gap-1.5 pt-3 text-xs font-medium text-muted-foreground hover:text-foreground">
              All {cat.tools.length} tools <ArrowRight className="size-3.5" />
            </Link>
          </div>
        )}
      </div>
      {layout === 1 ? (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {rest.slice(0, 8).map((t) => (
            <MediumCard key={t.slug} tool={t} tag={cat.label} />
          ))}
        </div>
      ) : (
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {rest.slice(0, featured.length === 2 ? 0 : 7).map((t) => (
            <ToolTile key={t.slug} tool={t} />
          ))}
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button variant="outline" render={<Link href={`/${cat.slug}`} />}>
          <span>
            All {cat.tools.length} {cat.label} tools
          </span>
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </>
  );

  return (
    <section id={cat.slug} data-cat={cat.slug} className="mt-20 scroll-mt-20">
      {accent ? <div className="card-accent rounded-[16px] p-5 sm:p-8">{body}</div> : body}
    </section>
  );
}
