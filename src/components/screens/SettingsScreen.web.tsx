import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { SettingsView } from "@/components/shell/SettingsView";
import { HeadInfo } from "@/components/screens/HeadInfo";

export function SettingsScreen() {
  return (
    <>
      <HeadInfo title="Settings" noindex />
      <TopBar crumbs={[{ label: "Settings" }]} />
      <main className="mx-auto flex w-full max-w-[var(--container)] flex-1 flex-col px-4 sm:px-6 lg:px-10">
        <SettingsView />
        <Footer />
      </main>
    </>
  );
}
