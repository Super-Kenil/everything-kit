import { Link } from "one";
import { ArrowRight, CloudOff, ShieldCheck, UserX, WifiOff } from "lucide-react";
import { categories, featuredIn, liveCount, mostUsed, quickActions, totalTools } from "@/lib/registry";
import { homeJsonLd, homeUrl } from "@/lib/seo";
import { JsonLd } from "@/components/seo/JsonLd";
import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { HeroDrop } from "@/components/home/HeroDrop";
import { HomePersonal } from "@/components/home/Personal";
import { CatIcon } from "@/components/ui/icons";
import { Button } from "@/components/ui/button";
import { QuickTile } from "@/components/ui/cards";
import { Card, CardContent, CardDescription, CardFooter } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { HeadInfo } from "@/components/screens/HeadInfo";

const privacyPoints = [
  [CloudOff, "No uploads", "Files are read by this tab with browser APIs."],
  [UserX, "No account", "No sign-in. We don't know who you are."],
  [ShieldCheck, "No cloud AI", "No external processing services, ever."],
  [WifiOff, "Works offline", "Once loaded, the tools keep working without a connection."],
] as const;

export function HomeScreen() {
  const description = `${totalTools} free online tools for PDFs, images, data, code, text and more. No signup, no upload: everything runs in your browser.`;
  return (
    <>
      <HeadInfo description={description} url={homeUrl} />
      <JsonLd data={homeJsonLd(categories, description)} />
      <TopBar />
      <main className="flex w-full flex-1 flex-col">
        <section className="relative overflow-hidden border-b border-border bg-muted/20 lg:flex lg:min-h-[min(calc(100dvh-var(--header-height)),640px)] lg:items-center">
          <div className="relative mx-auto w-full max-w-[var(--container)] px-4 py-10 sm:px-6 sm:py-12 lg:px-10 lg:py-12">
            <div className="grid w-full gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:items-center lg:gap-12">
              <div className="min-w-0">
                <h1 className="max-w-[18ch] text-balance text-4xl leading-[1.06] font-bold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
                  {totalTools} free online tools, right in your browser.
                </h1>
                <p className="mt-5 max-w-[48ch] text-base leading-relaxed text-muted-foreground sm:text-lg">
                  PDFs, images, data, code and text. All <span className="font-mono font-medium text-foreground">{totalTools}</span> tools run on your device.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-3">
                  <Button variant="default" size="lg" render={<Link href="/all-tools" />}>
                    Browse all {totalTools} tools
                  </Button>
                  <Button variant="outline" size="lg" render={<Link href="/privacy" />}>
                    How it works
                  </Button>
                </div>
                <Separator className="mt-8 mb-5 max-w-[440px]" />
                <dl className="grid max-w-[440px] grid-cols-3">
                  {[
                    ["Tools", totalTools],
                    ["Categories", categories.length],
                    ["Uploads", 0],
                  ].map(([label, value], i) => (
                    <div key={label} className={i ? "border-l border-border pl-5" : ""}>
                      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
                      <dd className="mt-1.5 font-mono text-2xl leading-none font-semibold tracking-tight text-foreground tabular-nums">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="min-w-0">
                <HeroDrop />
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto mt-16 w-full max-w-[var(--container)] px-4 sm:px-6 lg:px-10">
          <div className="mb-6 flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Start here
            </h2>
            <a href="#browse" className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground hover:underline">
              All {categories.length} categories
            </a>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {quickActions.map((t) => (
              <QuickTile key={t.slug} tool={t} />
            ))}
          </div>
        </section>

        <section id="browse" className="mx-auto mt-[var(--section-gap)] w-full max-w-[var(--container)] scroll-mt-24 px-4 sm:px-6 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-3 pb-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Browse the kit
              </h2>
              <p className="mt-2 max-w-[52ch] text-sm text-muted-foreground">
                {totalTools} tools in {categories.length} categories. Every one runs on your device.{" "}
                <Link href="/all-tools" className="font-medium text-foreground underline underline-offset-4 hover:opacity-80">
                  Full directory
                </Link>
              </p>
            </div>
            <span className="font-mono text-xs text-muted-foreground tabular-nums">01 to {String(categories.length).padStart(2, "0")}</span>
          </div>
          <Separator />
          <nav aria-label="Jump to a category" className="flex flex-wrap gap-x-5 gap-y-1.5 py-3.5 text-[13px] text-muted-foreground">
            {categories.map((c) => (
              <a key={c.slug} href={`#${c.slug}`} className="transition-colors duration-150 hover:text-foreground hover:underline">
                {c.label}
              </a>
            ))}
          </nav>
          <Separator />
          <Card className="mt-4 gap-0 overflow-hidden p-0">
            <ul className="divide-y divide-border">
              {categories.map((c) => (
                <li
                  key={c.slug}
                  id={c.slug === "security" ? undefined : c.slug}
                  className="group grid scroll-mt-24 gap-x-5 gap-y-2 px-5 py-4 transition-colors hover:bg-accent/40 sm:grid-cols-[32px_minmax(0,1.15fr)_minmax(0,1fr)_auto] sm:items-center"
                >
                  {c.slug === "security" && <span id="security" className="sr-only" aria-hidden="true" />}
                  <span className="hidden font-mono text-xs text-muted-foreground tabular-nums sm:block">{String(c.index).padStart(2, "0")}</span>
                  <Link href={`/${c.slug}`} className="flex min-w-0 items-center gap-3.5 no-underline">
                    <CatIcon cat={c.slug} icon={c.icon} size="lg" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-foreground group-hover:underline">{c.title}</span>
                      <span className="line-clamp-1 text-xs text-muted-foreground">{c.desc}</span>
                    </span>
                  </Link>
                  <div className="hidden flex-wrap gap-x-4 gap-y-0.5 sm:flex">
                    {featuredIn(c.slug)
                      .slice(0, 3)
                      .map((t) => (
                        <Link
                          key={t.slug}
                          href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }}
                          className="inline-flex min-h-6 items-center text-xs text-muted-foreground transition-colors hover:text-foreground hover:underline"
                        >
                          {t.name}
                        </Link>
                      ))}
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {c.tools.length} tools
                    </span>
                    <Button variant="outline" size="icon-sm" render={<Link href={`/${c.slug}`} />} aria-label={`All ${c.label} tools`}>
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        </section>

        <section className="mx-auto mt-[var(--section-gap-l)] grid w-full max-w-[var(--container)] gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:px-10">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Most used
            </h2>
            <p className="mt-2.5 max-w-[32ch] text-sm leading-relaxed text-muted-foreground">
              The tools people reach for every day. Handpicked, nothing is tracked.
            </p>
          </div>
          <ol className="grid gap-x-8 sm:grid-cols-2">
            {mostUsed.map((t, i) => (
              <li key={t.slug} className="border-b border-border last:border-0 sm:[&:nth-last-child(2)]:border-0">
                <Link href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }} className="group flex items-center gap-3 py-3 no-underline">
                  <span className="w-6 shrink-0 font-mono text-xs text-muted-foreground tabular-nums">{String(i + 1).padStart(2, "0")}</span>
                  <CatIcon cat={t.cat} icon={t.icon} size="sm" />
                  <span className="min-w-0 truncate text-sm font-medium text-foreground group-hover:underline">{t.name}</span>
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">{t.cat === "pdf" ? "PDF" : t.cat === "it-tools" ? "IT Tools" : t.cat}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>

        <div className="mx-auto w-full max-w-[var(--container)] px-4 sm:px-6 lg:px-10">
          <HomePersonal />
        </div>

        <section className="mx-auto mt-[var(--section-gap)] w-full max-w-[var(--container)] px-4 sm:px-6 lg:px-10">
          <Card className="gap-0 overflow-hidden p-0">
            <CardContent className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
              <div className="space-y-3">
                <h2 className="max-w-[16ch] text-2xl leading-none font-bold tracking-tight text-card-foreground sm:text-3xl">
                  Your files stay here.
                </h2>
                <CardDescription className="max-w-[46ch] text-sm leading-relaxed">
                  Every tool reads files with browser APIs in this tab. Nothing is uploaded, and there is nothing to sign in to.
                </CardDescription>
                <div className="pt-2">
                  <Button variant="default" size="lg" render={<Link href="/privacy" />}>
                    How it works
                  </Button>
                </div>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2">
                {privacyPoints.map(([Icon, h, p]) => (
                  <li key={h} className="flex gap-2.5">
                    <Icon className="mt-0.5 size-4 shrink-0 text-foreground" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      <span className="block text-sm font-medium text-foreground">{h}</span>
                      <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{p}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <Separator />
            <CardFooter className="flex-wrap justify-between gap-3 bg-muted/40 px-6 py-3.5 text-xs text-muted-foreground sm:px-10">
              <span>{liveCount} tools work fully offline once loaded.</span>
              <Link href="/security" className="font-medium text-foreground hover:underline">
                Security and privacy tools
              </Link>
            </CardFooter>
          </Card>
        </section>

        <div className="mx-auto mt-auto w-full max-w-[var(--container)] px-4 sm:px-6 lg:px-10">
          <Footer />
        </div>
      </main>
    </>
  );
}
