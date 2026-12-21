import { Link } from "one";
import { CheckCircle2 } from "lucide-react";
import { getCategory, getTool, relatedTools } from "@/lib/registry";
import { categoryNoun, faqsFor, sentence, toolJsonLd, toolMetaDescription, toolPageTitle, toolPath } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { ToolBar } from "@/components/tool/ToolBar";
import { ToolLoader } from "@/tools/loader";
import { ToolTile } from "@/components/ui/cards";
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Footer } from "@/components/shell/Footer";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { NotFoundScreen } from "@/components/screens/NotFoundScreen";

export function ToolScreen({ slug }: { slug: string }) {
  const tool = getTool(slug);
  if (!tool) return <NotFoundScreen />;
  const cat = getCategory(tool.cat)!;
  const related = relatedTools(tool, 6);
  const faqs = faqsFor(tool);
  const facts = [
    ["Price", "Free, with no account, watermark or daily limits"],
    ["Privacy", "Files and text are read on your device and never uploaded"],
    ["Platform", "Any modern browser (Chrome, Safari, Edge, Firefox) on phone, tablet or desktop"],
    ["Offline", "Works offline after the first visit"],
  ];

  return (
    <>
      <HeadInfo
        title={toolPageTitle(tool)}
        description={toolMetaDescription(tool)}
        url={toolPath(tool.slug)}
      />
      <ToolBar tool={tool} catLabel={cat.label} related={related} />
      <div data-cat={tool.cat}>
        <ToolLoader slug={tool.slug} />
      </div>
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col px-4 pt-12 sm:px-6 lg:px-10">
        <div className="grid gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <article>
            <h2 className="max-w-[26ch] text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              How to use {tool.name}
            </h2>
            <p className="mt-2 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">
              {tool.name} is a free {categoryNoun(cat)} tool that runs entirely in your browser: {sentence(tool.desc)} No sign-up, no upload and no watermark.
            </p>
            <dl className="mt-5 grid gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
              {facts.map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs font-medium text-muted-foreground">{k}</dt>
                  <dd className="mt-0.5 text-sm text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
            <ol className="mt-6 flex flex-col gap-3">
              {[`Open ${tool.name} and add your file, text or settings.`, "See the result update instantly, right in this tab.", "Copy it, or download it to your device."].map((s, i) => (
                <li key={i} className="flex items-center gap-3">
                  <span className="grid size-7 shrink-0 place-items-center rounded-md border border-border bg-muted font-mono text-xs font-medium text-foreground">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-sm text-muted-foreground">{s}</span>
                </li>
              ))}
            </ol>
            <ul className="mt-6 flex flex-col gap-2">
              {["Free, with no sign-up or watermark", "Files never leave your device", "Works offline after the first visit"].map((s) => (
                <li key={s} className="flex items-center gap-2 text-sm text-muted-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-foreground" strokeWidth={1.75} aria-hidden="true" /> {s}
                </li>
              ))}
            </ul>
            <h2 className="mt-10 mb-3 text-lg font-semibold tracking-tight text-foreground">Frequently asked questions</h2>
            <Accordion multiple className="rounded-xl border border-border bg-card px-4">
              {faqs.map(([q, a]) => (
                <AccordionItem key={q} value={q}>
                  <AccordionHeader>
                    <AccordionTrigger>{q}</AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel className="pb-4 leading-relaxed">{a}</AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
            <p className="mt-6 text-xs text-muted-foreground">
              Missing a feature or found a bug in {tool.name}?{" "}
              <Link href="/contact" className="font-medium text-foreground underline underline-offset-4 hover:opacity-80">
                Tell me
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
            <Link href={`/${cat.slug}`} className="mt-4 inline-block text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">
              All {cat.label} tools
            </Link>
          </aside>
        </div>
        <Footer />
      </main>
      <JsonLd data={toolJsonLd(tool, cat, faqs)} />
    </>
  );
}
