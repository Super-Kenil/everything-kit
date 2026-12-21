import * as UI from "one/ui";
import { mobileStyles } from "@/components/mobile/native-styles";
import { site } from "@/lib/site";

export function ContactScreen() {
  return (
    <UI.SafeArea.View edges={["bottom"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={mobileStyles.title}>Say hi.</h1>
          <p style={mobileStyles.mutedText}>
            Found a bug, missing a feature, or want a tool built sooner? Reach out at {site.email}.
          </p>
        </header>
        <section style={mobileStyles.card}>
          <h2 style={mobileStyles.sectionTitle}>Email</h2>
          <p style={mobileStyles.mutedText}>{site.email}</p>
        </section>
        <section style={mobileStyles.card}>
          <h2 style={mobileStyles.sectionTitle}>Feedback</h2>
          <p style={mobileStyles.mutedText}>
            Everything Kit is built by the community. Share ideas through the project&apos;s issue tracker.
          </p>
        </section>
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
