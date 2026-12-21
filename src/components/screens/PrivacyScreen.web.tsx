import { TopBar } from "@/components/shell/TopBar";
import { Footer } from "@/components/shell/Footer";
import { HeadInfo } from "@/components/screens/HeadInfo";
import { JsonLd } from "@/components/seo/JsonLd";
import { privacyJsonLd } from "@/lib/seo";
import { site } from "@/lib/site";

const blocks: [string, string][] = [
  ["Your files stay on your device", "Every tool reads files with browser APIs (File, Canvas, Web Workers, WebAssembly) inside this tab. Nothing you open, paste or drop is uploaded to a server."],
  ["Network tools go where you tell them", "Apart from loading the site itself and website analytics, most tools make no network requests. Tools that fetch remote content—such as HTTP Client, the Markdown editor when you enable “Load remote images”, the HTML editor, and live previews of HTML, CSS or JavaScript in the code playgrounds—send requests directly from your browser to the addresses in that content; there is no proxy or server of ours in between."],
  ["No account, no tracking of your files", "There is nothing to sign in to. File contents are never logged, inspected or sent anywhere."],
  ["Website analytics", "The website uses Google Analytics (with ad personalization disabled) to measure visits and general site usage. Tool inputs, file names and file contents are never sent to Google Analytics, and no custom tool-usage events are added by this app."],
  ["What is stored in your browser", "Your theme, favorites, recent tools, preferences, saved projects and autosaved drafts are stored locally in localStorage and IndexedDB on this device. If “Remember recent files” is on (the default), recent file names, sizes and small thumbnails are kept in localStorage and IndexedDB. Copies of recent files are kept only when “Keep copies of recent files” is enabled (up to 25 MB per file). The PDF editor stores recovery sessions and attachments while “Keep a recovery copy in this browser” is on (the default), and deletes them when you close the document in the editor or turn it off. Clear all local data any time from Settings."],
  ["No cloud processing", "No external AI or conversion services are used. When a tool can’t do something locally, it simply doesn’t do it."],
  ["Works offline", "Once a tool has loaded, it keeps working without an internet connection."],
];

export function PrivacyScreen() {
  return (
    <>
      <HeadInfo title="Privacy" description={`How ${site.name} keeps your files on your device: no uploads, no account and no cloud processing.`} />
      <JsonLd data={privacyJsonLd()} />
      <TopBar crumbs={[{ label: "Privacy" }]} />
      <main className="mx-auto flex w-full max-w-[860px] flex-1 flex-col px-4 pt-10 sm:px-6">
        <h1 className="max-w-[16ch] text-3xl font-bold tracking-tight text-foreground sm:text-5xl">
          Privacy, by design.
        </h1>
        <p className="mt-3 max-w-[54ch] text-base leading-relaxed text-muted-foreground">
          Nothing you open, paste or drop leaves this device. Here is exactly what that means.
        </p>
        <div className="mt-8 rounded-xl border border-border bg-card px-4 shadow-xs sm:px-6">
          {blocks.map(([h, p], i) => (
            <section key={h} className="flex gap-4 border-b border-border py-5 last:border-b-0">
              <span className="mt-0.5 shrink-0 font-mono text-xs text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="text-base font-semibold text-foreground">{h}</h2>
                <p className="mt-1.5 max-w-[62ch] text-sm leading-relaxed text-muted-foreground">{p}</p>
              </div>
            </section>
          ))}
        </div>
        <Footer />
      </main>
    </>
  );
}
