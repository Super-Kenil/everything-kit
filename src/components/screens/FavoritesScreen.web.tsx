import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { Favorites } from "@/components/home/Personal";
import { HeadInfo } from "@/components/screens/HeadInfo";

export function FavoritesScreen() {
  return (
    <>
      <HeadInfo title="Favorites" noindex />
      <TopBar crumbs={[{ label: "Favorites" }]} />
      <main className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col px-4 pt-10 sm:px-6">
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">Favorites</h1>
        <p className="mt-2 mb-8 max-w-[52ch] text-sm leading-relaxed text-muted-foreground">
          Your pinned tools. Star any tool from its page to add it here.
        </p>
        <Favorites empty="page" />
        <Footer />
      </main>
    </>
  );
}
