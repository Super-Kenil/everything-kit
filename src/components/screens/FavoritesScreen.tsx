import { Link } from "one";
import * as UI from "one/ui";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { getTool } from "@/lib/registry";
import { useFavorites } from "@/lib/store";

export function FavoritesScreen() {
  const { favs, toggle } = useFavorites();
  const list = favs.map((slug) => getTool(slug)).filter((t): t is NonNullable<typeof t> => !!t);

  return (
    <UI.SafeArea.View edges={["top"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={mobileStyles.title}>Favorites</h1>
          <p style={mobileStyles.mutedText}>
            Your pinned tools. Star any tool from its page to add it here.
          </p>
        </header>
        {!list.length ? (
          <section style={mobileStyles.card}>
            <h2 style={mobileStyles.sectionTitle}>Pin your favorites</h2>
            <p style={mobileStyles.mutedText}>
              Tap the star on any tool to keep it here. Favorites are privacy-first and saved only on this device.
            </p>
            <Link href="/" asChild>
              <div style={mobileStyles.btnPrimary}>
                <span style={{ fontSize: 14, fontWeight: 600, color: palette.primaryFg }}>Browse tools</span>
              </div>
            </Link>
          </section>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {list.map((tool) => (
              <div key={tool.slug} style={mobileStyles.rowCard}>
                <Link href={{ pathname: "/tools/[slug]", params: { slug: tool.slug } }} asChild>
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: palette.fg }}>{tool.name}</span>
                    <span style={mobileStyles.mutedText}>{tool.desc}</span>
                  </div>
                </Link>
                <UI.Button onClick={() => toggle(tool.slug)} style={mobileStyles.pill}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: palette.fg }}>Unpin</span>
                </UI.Button>
              </div>
            ))}
          </div>
        )}
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
