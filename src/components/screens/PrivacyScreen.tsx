import * as UI from "one/ui";
import { mobileStyles } from "@/components/mobile/native-styles";
import { site } from "@/lib/site";

const blocks: [string, string][] = [
  ["Your files stay on your device", "Every tool runs directly on this device. Nothing you open, paste or type is uploaded to a server."],
  ["Network tools go where you tell them", "Most tools make no network requests. Tools that fetch remote content—such as HTTP Client, the Markdown editor when you enable “Load remote images”, the HTML editor, and live previews of HTML, CSS or JavaScript in the code playgrounds—send requests directly from this device to the address you choose; there is no proxy or server of ours in between."],
  ["No account, no tracking", "There is nothing to sign in to. Inputs are never logged, inspected or sent anywhere."],
  ["What is stored on this device", "Your theme, favorites, recent tools, preferences, saved projects, autosaved drafts, recent file names with thumbnails and recent file copies (if enabled) are kept privately on this device, along with PDF editor recovery sessions and attachments (if enabled). Clear your local data any time from Settings."],
  ["No cloud processing", "No external AI or conversion services are used."],
  ["Works offline", "Tools run on-device even without an internet connection."],
];

export function PrivacyScreen() {
  return (
    <UI.SafeArea.View edges={["bottom"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={mobileStyles.title}>Private by design.</h1>
          <p style={mobileStyles.mutedText}>
            Nothing you open, paste or type in {site.name} leaves this device.
          </p>
        </header>
        {blocks.map(([heading, body], idx) => (
          <section key={heading} style={mobileStyles.card}>
            <span style={mobileStyles.mutedText}>{String(idx + 1).padStart(2, "0")}</span>
            <h2 style={mobileStyles.sectionTitle}>{heading}</h2>
            <p style={mobileStyles.mutedText}>{body}</p>
          </section>
        ))}
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
