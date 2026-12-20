import { Link } from "one";
import * as UI from "one/ui";
import { ChevronRightIcon } from "@/components/mobile/MobileToolParts";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { getTool } from "@/lib/registry";
import { timeAgo, useRecentTools } from "@/lib/store";

export function RecentScreen() {
  const { recent, clear } = useRecentTools();
  const list = recent
    .map((r) => ({ tool: getTool(r.slug), at: r.at }))
    .filter((entry): entry is { tool: NonNullable<ReturnType<typeof getTool>>; at: number } => !!entry.tool);

  return (
    <UI.SafeArea.View edges={["top"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
            <h1 style={mobileStyles.title}>Recent</h1>
            <p style={mobileStyles.mutedText}>Tools you opened recently on this device.</p>
          </div>
          {list.length > 0 && (
            <UI.Button onClick={clear} style={mobileStyles.pill}>
              <span style={{ fontSize: 12, fontWeight: 600, color: palette.fg }}>Clear</span>
            </UI.Button>
          )}
        </header>
        {!list.length ? (
          <section style={mobileStyles.card}>
            <h2 style={mobileStyles.sectionTitle}>No recent tools yet</h2>
            <p style={mobileStyles.mutedText}>Open any tool to see your quick history here.</p>
            <Link href="/" asChild>
              <div style={mobileStyles.btnPrimary}>
                <span style={{ fontSize: 14, fontWeight: 600, color: palette.primaryFg }}>Explore tools</span>
              </div>
            </Link>
          </section>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {list.map(({ tool, at }) => (
              <Link
                key={tool.slug}
                href={{ pathname: "/tools/[slug]", params: { slug: tool.slug } }}
                asChild
              >
                <div style={mobileStyles.rowCard}>
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: palette.fg }}>{tool.name}</span>
                    <span style={mobileStyles.mutedText}>{tool.desc}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 6 }}>
                    <span style={mobileStyles.mutedText}>{timeAgo(at)}</span>
                    <ChevronRightIcon color={palette.fgMuted} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
