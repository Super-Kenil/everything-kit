import { Link } from "one";
import { categories, mostUsed, totalTools } from "@/lib/registry";
import { site } from "@/lib/site";
import { Logo } from "@/components/ui/icons";

export function Footer() {
  return (
    <footer className="mt-auto w-full shrink-0 pt-16">
      <div className="border-t border-border pt-10 pb-12">
        <div className="grid gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
          <div>
            <Logo />
            <p className="mt-3 max-w-[34ch] text-sm leading-relaxed text-muted-foreground">
              Free tools that run in your browser. Nothing is uploaded, and there is nothing to sign in to.
            </p>
            <nav aria-label="Popular tools" className="mt-5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
              {mostUsed.slice(0, 6).map((t) => (
                <Link key={t.slug} href={`/tools/${t.slug}`} className="inline-flex min-h-6 items-center no-underline hover:text-foreground hover:underline">
                  {t.name}
                </Link>
              ))}
            </nav>
          </div>
          <nav aria-label="Categories" className="grid grid-cols-2 gap-x-6 gap-y-2.5 sm:grid-cols-3">
            {categories.map((c) => (
              <Link
                key={c.slug}
                href={`/${c.slug}`}
                className="flex items-baseline gap-1.5 text-[13px] text-muted-foreground no-underline transition-colors hover:text-foreground hover:underline"
              >
                <span className="truncate">{c.label}</span>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">{c.tools.length}</span>
              </Link>
            ))}
          </nav>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>
              <span className="font-mono">{totalTools}</span> tools in {categories.length} categories
            </span>
            <span className="hidden h-3 w-px bg-border sm:inline-block" aria-hidden="true" />
            <span>
              Made with ❤️{" "}
              <a
                href={site.authorX}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 transition-colors hover:text-foreground"
              >
                Super Kenil
              </a>
            </span>
          </div>
          <nav aria-label="Site" className="flex flex-wrap gap-5">
            <Link href="/all-tools" className="no-underline hover:text-foreground hover:underline">
              All tools
            </Link>
            <a
              href={site.projectsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline hover:text-foreground hover:underline"
            >
              See More Projects
            </a>
            <Link href="/privacy" className="no-underline hover:text-foreground hover:underline">
              Privacy
            </Link>
            <Link href="/contact" className="no-underline hover:text-foreground hover:underline">
              Contact
            </Link>
            <a
              href={site.github}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline hover:text-foreground hover:underline"
            >
              GitHub
            </a>
            <a
              href={site.issuesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="no-underline hover:text-foreground hover:underline"
            >
              Report an issue
            </a>
            <Link href="/settings" className="no-underline hover:text-foreground hover:underline">
              Settings
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
