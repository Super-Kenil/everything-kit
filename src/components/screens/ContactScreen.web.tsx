import { Bug, Code, Mail, MessageCircle } from "lucide-react";
import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { JsonLd } from "@/components/seo/JsonLd";
import { contactJsonLd } from "@/lib/seo";
import { site } from "@/lib/site";

export function ContactScreen() {
  return (
    <>
      <HeadInfo
        title={`Contact ${site.author}`}
        description={`Contact ${site.author}, the developer of ${site.name}. Email ${site.email}, report bugs, request tools or ask questions on GitHub.`}
      />
      <JsonLd data={contactJsonLd()} />
      <TopBar crumbs={[{ label: "Contact" }]} />
      <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col px-4 pt-10 sm:px-6">
        <h1 className="max-w-[18ch] text-3xl font-bold tracking-tight text-foreground sm:text-5xl">Contact {site.author}.</h1>
        <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-muted-foreground">
          Found a bug, missing a feature, or want a tool built sooner? {site.name} is built by {site.author}. Reach out by email or on GitHub.
        </p>
        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          <a
            href={`mailto:${site.email}`}
            className="card flex items-start gap-4 p-5 no-underline transition-colors hover:bg-accent/40"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted text-foreground">
              <Mail className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Email</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                {site.email}
              </span>
            </span>
          </a>
          <a
            href={site.issuesUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="card flex items-start gap-4 p-5 no-underline transition-colors hover:bg-accent/40"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted text-foreground">
              <Bug className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Report a bug or request a tool</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                Open an issue on GitHub Issues
              </span>
            </span>
          </a>
          <a
            href={site.github}
            target="_blank"
            rel="noopener noreferrer"
            className="card flex items-start gap-4 p-5 no-underline transition-colors hover:bg-accent/40"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted text-foreground">
              <Code className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">GitHub repository</span>
              <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                github.com/Super-Kenil/everything-kit
              </span>
            </span>
          </a>
          <div className="card flex items-start gap-4 p-5">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-border bg-muted text-foreground">
              <MessageCircle className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Feedback</span>
              <span className="mt-1 block max-w-[56ch] text-sm leading-relaxed text-muted-foreground">
                Share ideas through the project&apos;s GitHub issue tracker so they can be tracked and discussed in the open.
              </span>
            </span>
          </div>
        </div>
        <Footer />
      </main>
    </>
  );
}
