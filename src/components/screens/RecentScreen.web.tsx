import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { SectionTitle } from "@/components/ui/cards";
import { RecentFiles, RecentlyUsed } from "@/components/home/Personal";
import { HeadInfo } from "@/components/screens/HeadInfo";

export function RecentScreen() {
  return (
    <>
      <HeadInfo title="Recent" noindex />
      <TopBar crumbs={[{ label: "Recent" }]} />
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col px-4 pt-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Recent</h1>
        <p className="mt-2 max-w-[56ch] text-sm leading-relaxed text-muted-foreground">
          Files and tools you used lately. Only names and tiny thumbnails are kept, in this browser. Clear them any time in Settings.
        </p>
        <section className="mt-9">
          <SectionTitle>Files</SectionTitle>
          <RecentFiles limit={12} />
        </section>
        <section className="mt-9">
          <SectionTitle>Tools</SectionTitle>
          <RecentlyUsed />
        </section>
        <Footer />
      </main>
    </>
  );
}
