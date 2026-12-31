import { Link } from "one";
import { ChevronDown } from "lucide-react";
import { canonicalSlug, getCategory, getTool, relatedTools } from "@/lib/registry";
import { toolPath } from "@/lib/seo";
import { faqsFor, toolIntro, toolJsonLd, toolMetaDescription, toolPageTitle, toolSteps } from "@/lib/tool-seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { ToolBar } from "@/components/tool/ToolBar";
import { ToolLoader } from "@/tools/loader";
import { ToolTile } from "@/components/ui/cards";
import { Footer } from "@/components/shell/Footer";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { NotFoundScreen } from "@/components/screens/NotFoundScreen";

export function ToolScreen({ slug }: { slug: string }) {
  const tool = getTool(slug);
  if (!tool) return <NotFoundScreen />;
  const cat = getCategory(tool.cat)!;
  const related = relatedTools(tool, 8);
  const faqs = faqsFor(tool);
  const targetSlug = canonicalSlug(tool.slug);
  const primaryTool = targetSlug !== tool.slug ? getTool(targetSlug) : undefined;

  return (
    <>
      <HeadInfo
        title={toolPageTitle(tool)}
        description={toolMetaDescription(tool)}
        url={toolPath(targetSlug)}
      />
      <ToolBar tool={tool} catLabel={cat.label} related={related.slice(0, 6)} />
      <div data-cat={tool.cat}>
        <ToolLoader slug={tool.slug} />
      </div>
      <div className="flex flex-1 flex-col border-t border-border bg-muted/20">
        <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col px-4 pt-12 sm:px-6 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <article>
            <h2 className="max-w-[26ch] text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              About {tool.name}
            </h2>
            <p className="mt-2.5 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
              {toolIntro(tool)}
            </p>
            {primaryTool && (
              <p className="mt-3 text-xs text-muted-foreground">
                Looking for the main version? Open{" "}
                <Link href={`/tools/${primaryTool.slug}`} className="font-medium text-foreground underline underline-offset-4 hover:opacity-80">
                  {primaryTool.name}
                </Link>
                .
              </p>
            )}
            <p className="mt-4 text-xs text-muted-foreground">
              Free, runs locally in your browser, no account, works offline after first load.
            </p>
            <h2 className="mt-8 mb-3 text-lg font-semibold tracking-tight text-foreground">
              How to use {tool.name}
            </h2>
            <ol className="flex flex-col gap-3">
              {toolSteps(tool).map((s, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-muted font-mono text-xs font-medium text-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="pt-1 text-sm leading-relaxed text-muted-foreground">{s}</span>
                </li>
              ))}
            </ol>
            <h2 className="mt-10 mb-3 text-lg font-semibold tracking-tight text-foreground">
              Frequently asked questions
            </h2>
            <div className="divide-y divide-border rounded-xl border border-border bg-card px-4">
              {faqs.map(([q, a], idx) => (
                <details key={q} open={idx === 0} className="group">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-left text-sm font-medium text-foreground hover:underline [&::-webkit-details-marker]:hidden">
                    <h3 className="m-0 min-w-0 flex-1 text-sm font-medium text-foreground">{q}</h3>
                    <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
                  </summary>
                  <p className="pb-4 text-sm leading-relaxed text-muted-foreground">{a}</p>
                </details>
              ))}
            </div>
            <p className="mt-6 text-xs text-muted-foreground">
              Found a bug or missing an option in {tool.name}?{" "}
              <Link href="/contact" className="font-medium text-foreground underline underline-offset-4 hover:opacity-80">
                Send a note
              </Link>
              .
            </p>
          </article>
          <aside className="lg:border-l lg:border-border lg:pl-8">
            <h2 className="mb-3 text-xs font-medium text-muted-foreground">Related tools</h2>
            <div className="flex flex-col gap-2.5">
              {related.map((t) => (
                <ToolTile key={t.slug} tool={t} />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-muted-foreground">
              <Link href={`/${cat.slug}`} className="hover:text-foreground hover:underline">
                All {cat.label} tools
              </Link>
              <Link href="/all-tools" className="hover:text-foreground hover:underline">
                Full tool directory
              </Link>
            </div>
          </aside>
        </div>
          <Footer />
        </main>
      </div>
      <JsonLd data={toolJsonLd(tool, cat, faqs)} />
    </>
  );
}
