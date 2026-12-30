import * as UI from "one/ui";
import { mobileStyles } from "@/components/mobile/native-styles";
import { categories, totalTools } from "@/lib/registry";

export function AllToolsScreen() {
  return (
    <UI.SafeArea.View edges={["bottom"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={mobileStyles.title}>All {totalTools} tools</h1>
          <p style={mobileStyles.mutedText}>
            Browse {categories.length} categories across the kit.
          </p>
        </header>
        {categories.map((c) => (
          <section key={c.slug} style={mobileStyles.card}>
            <h2 style={mobileStyles.sectionTitle}>{c.title}</h2>
            <p style={mobileStyles.mutedText}>{c.desc}</p>
          </section>
        ))}
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
