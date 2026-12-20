import { useMemo, useState } from "react";
import { Link } from "one";
import * as UI from "one/ui";
import { ChevronRightIcon } from "@/components/mobile/MobileToolParts";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { categories, liveCount, mostUsed, quickActions, searchTools, totalTools } from "@/lib/registry";

export function HomeScreen() {
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const q = query.trim();
    return q ? searchTools(q, 30) : [];
  }, [query]);

  return (
    <UI.SafeArea.View edges={["top"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 12 }}>
            <UI.Image source="/logo.svg" alt="" resizeMode="contain" style={{ width: 40, height: 40 }} />
            <h1 style={mobileStyles.title}>Everything Kit</h1>
          </div>
          <p style={mobileStyles.mutedText}>
            {totalTools} tools across {categories.length} categories. Runs offline on your device.
          </p>
          <UI.Input
            value={query}
            onValueChange={setQuery}
            placeholder={`Search ${totalTools} tools...`}
            style={mobileStyles.input}
          />
        </header>

        {query.trim() ? (
          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 style={mobileStyles.sectionTitle}>Matches ({results.length})</h2>
            {results.length === 0 ? (
              <div style={mobileStyles.card}>
                <p style={mobileStyles.mutedText}>No tools match “{query}”.</p>
              </div>
            ) : (
              results.map((tool) => (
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
                    <ChevronRightIcon color={palette.fgMuted} />
                  </div>
                </Link>
              ))
            )}
          </section>
        ) : (
          <>
            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={mobileStyles.sectionTitle}>Quick tools</h2>
              <div style={{ display: "flex", flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {quickActions.slice(0, 6).map((t) => (
                  <Link
                    key={t.slug}
                    href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }}
                    asChild
                  >
                    <div style={mobileStyles.pill}>
                      <span style={{ fontSize: 13, fontWeight: 500, color: palette.fg }}>{t.name}</span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>

            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={mobileStyles.sectionTitle}>Categories</h2>
              {categories.map((c) => (
                <Link
                  key={c.slug}
                  href={{ pathname: "/[category]", params: { category: c.slug } }}
                  asChild
                >
                  <div style={mobileStyles.rowCard}>
                    <div style={mobileStyles.badgeIcon}>{c.label.slice(0, 2).toUpperCase()}</div>
                    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
                      <span style={{ fontSize: 15, fontWeight: 600, color: palette.fg }}>{c.title}</span>
                      <span style={mobileStyles.mutedText}>{c.desc}</span>
                    </div>
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <span style={mobileStyles.pill}>{c.tools.length}</span>
                      <ChevronRightIcon color={palette.fgMuted} />
                    </div>
                  </div>
                </Link>
              ))}
            </section>

            <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <h2 style={mobileStyles.sectionTitle}>Most used</h2>
              {mostUsed.slice(0, 8).map((t) => (
                <Link
                  key={t.slug}
                  href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }}
                  asChild
                >
                  <div style={mobileStyles.rowCard}>
                    <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: palette.fg }}>{t.name}</span>
                    <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 6 }}>
                      <span style={mobileStyles.mutedText}>{t.cat}</span>
                      <ChevronRightIcon color={palette.fgMuted} />
                    </div>
                  </div>
                </Link>
              ))}
            </section>

            <section style={mobileStyles.card}>
              <h2 style={mobileStyles.sectionTitle}>Runs offline & private</h2>
              <p style={mobileStyles.mutedText}>
                {liveCount} live tools work locally on your device with zero uploads and no external redirects.
              </p>
              <Link href="/privacy" asChild>
                <div style={mobileStyles.btnSecondary}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: palette.fg }}>How privacy works</span>
                </div>
              </Link>
            </section>
          </>
        )}
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
