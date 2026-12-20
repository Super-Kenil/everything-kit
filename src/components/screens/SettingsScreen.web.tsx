import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { SettingsView } from "@/components/shell/SettingsView";
import { HeadInfo } from "@/components/screens/HeadInfo";

export function SettingsScreen() {
  return (
    <>
      <HeadInfo title="Settings" noindex />
      <TopBar crumbs={[{ label: "Settings" }]} />
      <main className="mx-auto min-h-[calc(100dvh-var(--header-height))] w-full max-w-[var(--container)] px-4 sm:px-6 lg:px-10">
        <SettingsView />
        <Footer />
      </main>
    </>
  );
}
