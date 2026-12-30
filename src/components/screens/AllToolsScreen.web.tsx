import { Link } from "one";
import { categories, canonicalAliases, toolsIn, totalTools } from "@/lib/registry";
import { allToolsJsonLd, allToolsUrl, allToolsDescription } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { Separator } from "@/components/ui/separator";

export function AllToolsScreen() {
  const uniqueTools = categories.reduce(
    (sum, c) => sum + toolsIn(c.slug).filter((t) => !canonicalAliases[t.slug]).length,
    0,
  );
  return (
    <>
      <HeadInfo
        title={`All ${totalTools} Free Online Tools`}
        description={allToolsDescription(totalTools, categories.length)}
        url={allToolsUrl}
      />
      <JsonLd data={allToolsJsonLd(categories)} />
      <TopBar crumbs={[{ label: "All tools" }]} />
      <main className="mx-auto flex w-full max-w-[var(--container)] flex-1 flex-col px-4 sm:px-6 lg:px-10">
        <section className="pt-8 pb-6">
          <h1 className="max-w-[22ch] text-3xl leading-[1.08] font-bold tracking-tight text-foreground sm:text-5xl">
            All {totalTools} free online tools
          </h1>
          <p className="mt-3 max-w-[60ch] text-base leading-relaxed text-muted-foreground">
            Browse every image, PDF, data, code, text, design, file, utility, business, social, security, media, and IT tool in one directory. Every tool runs locally in your browser with no account and no upload.
          </p>
          <p className="mt-2 font-mono text-xs text-muted-foreground tabular-nums">
            {uniqueTools} primary tool entries across {categories.length} categories
          </p>
        </section>
        <Separator />
        <nav aria-label="Jump to category" className="flex flex-wrap gap-x-4 gap-y-2 py-4 text-sm text-muted-foreground">
          {categories.map((c) => (
            <a key={c.slug} href={`#${c.slug}`} className="hover:text-foreground hover:underline">
              {c.label} ({c.tools.length})
            </a>
          ))}
        </nav>
        <Separator />

        <div className="mt-8 flex flex-col gap-12">
          {categories.map((c) => {
            const list = toolsIn(c.slug).filter((t) => !canonicalAliases[t.slug]);
            return (
              <section key={c.slug} id={c.slug} className="scroll-mt-24">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    <Link href={`/${c.slug}`} className="no-underline hover:underline">
                      {c.title}
                    </Link>
                  </h2>
                  <Link href={`/${c.slug}`} className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">
                    Open {c.label} category ({list.length})
                  </Link>
                </div>
                <p className="mb-4 max-w-[62ch] text-sm text-muted-foreground">{c.desc}</p>
                <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((t) => (
                    <li key={`${c.slug}-${t.slug}`} className="min-w-0">
                      <Link
                        href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }}
                        className="group block rounded-md py-1 no-underline"
                      >
                        <span className="block truncate text-sm font-medium text-foreground group-hover:underline">
                          {t.name}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {t.desc}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
        <Footer />
      </main>
    </>
  );
}
