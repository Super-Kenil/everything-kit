import { categories, featuredIn, getCategory, toolsIn } from "@/lib/registry";
import { categoryJsonLd, categoryMetaDescription, categoryNoun, categoryPageTitle, categoryPath } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { FeatureRow, SectionTitle } from "@/components/ui/cards";
import { Card } from "@/components/ui/card";
import { ToolGrid } from "@/components/category/ToolGrid";
import { CatIcon } from "@/components/ui/icons";
import { Separator } from "@/components/ui/separator";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { NotFoundScreen } from "@/components/screens/NotFoundScreen";

export function CategoryScreen({ category }: { category: string }) {
  const c = getCategory(category);
  if (!c) return <NotFoundScreen />;
  const featured = featuredIn(c.slug);

  return (
    <>
      <HeadInfo
        title={categoryPageTitle(c)}
        description={categoryMetaDescription(c, c.tools.length)}
        url={categoryPath(c.slug)}
      />
      <JsonLd data={categoryJsonLd(c, toolsIn(c.slug))} />
      <TopBar crumbs={[{ label: c.title }]} />
      <main data-cat={c.slug} className="mx-auto flex w-full max-w-[var(--container)] flex-1 flex-col px-4 sm:px-6 lg:px-10">
        <section className="pt-8 pb-9">
          <div className="flex items-start justify-between gap-8">
            <div className="min-w-0">
              <h1 className="max-w-[18ch] text-3xl leading-[1.08] font-bold tracking-tight text-foreground sm:text-5xl">{c.title}</h1>
              <p className="mt-3 max-w-[58ch] text-base leading-relaxed text-muted-foreground">{c.desc}</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <span className="font-mono tabular-nums">
                  {String(c.index).padStart(2, "0")}/{String(categories.length).padStart(2, "0")}
                </span>
                <span className="h-3 w-px bg-border" aria-hidden="true" />
                <span className="tabular-nums">{c.tools.length} tools</span>
                <span className="h-3 w-px bg-border" aria-hidden="true" />
                <span>Everything runs on-device</span>
              </div>
            </div>
            <span className="hidden shrink-0 pt-2 sm:block">
              <CatIcon cat={c.slug} icon={c.icon} size="xl" />
            </span>
          </div>
        </section>
        <Separator />

        {featured.length > 0 && (
          <section className="mt-10">
            <SectionTitle
              right={
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{String(featured.length).padStart(2, "0")}</span>
              }
            >
              Featured
            </SectionTitle>
            <Card className="gap-0 divide-y divide-border overflow-hidden p-0">
              {featured.map((t) => (
                <FeatureRow key={t.slug} tool={t} />
              ))}
            </Card>
          </section>
        )}

        <section className="mt-12">
          <SectionTitle
            right={
              <span className="font-mono text-xs text-muted-foreground tabular-nums">{String(c.tools.length).padStart(2, "0")}</span>
            }
          >
            All {c.title}
          </SectionTitle>
          <ToolGrid slugs={c.tools} label={categoryNoun(c)} />
        </section>
        <Footer />
      </main>
    </>
  );
}
