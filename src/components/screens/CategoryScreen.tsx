import { useMemo, useState } from "react";
import { Link, Stack } from "one";
import * as UI from "one/ui";
import { ChevronRightIcon } from "@/components/mobile/MobileToolParts";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { NotFoundScreen } from "@/components/screens/NotFoundScreen";
import { getCategory, getTool } from "@/lib/registry";

export function CategoryScreen({ category }: { category: string }) {
  const c = getCategory(category);
  const [query, setQuery] = useState("");
  const [liveOnly, setLiveOnly] = useState(false);

  const list = useMemo(() => {
    if (!c) return [];
    const all = c.tools.map((s) => getTool(s)).filter((t): t is NonNullable<typeof t> => !!t);
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((t) => {
      if (liveOnly && !t.live) return false;
      if (!terms.length) return true;
      const hay = `${t.name} ${t.desc}`.toLowerCase();
      return terms.every((w) => hay.includes(w));
    });
  }, [c, liveOnly, query]);

  if (!c) return <NotFoundScreen />;

  return (
    <>
      <Stack.Screen options={{ title: c.title }} />
      <UI.SafeArea.View edges={["bottom"]} style={mobileStyles.screen}>
        <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
          <header style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h1 style={mobileStyles.title}>{c.title}</h1>
            <p style={mobileStyles.mutedText}>{c.desc}</p>
            <div style={{ display: "flex", flexDirection: "row", gap: 8, alignItems: "center", marginTop: 4 }}>
              <UI.Input
                value={query}
                onValueChange={setQuery}
                placeholder={`Filter ${c.tools.length} ${c.label.toLowerCase()} tools`}
                style={{ ...mobileStyles.input, flex: 1 }}
              />
              <UI.Button
                onClick={() => setLiveOnly((v) => !v)}
                style={liveOnly ? mobileStyles.pillActive : mobileStyles.pill}
              >
                <span style={{ fontSize: 13, fontWeight: 600, color: liveOnly ? palette.primaryFg : palette.fg }}>Live</span>
              </UI.Button>
            </div>
          </header>

          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {list.length === 0 ? (
              <div style={mobileStyles.card}>
                <p style={mobileStyles.mutedText}>No tools match “{query}”.</p>
              </div>
            ) : (
              list.map((tool) => (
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
                    {tool.live ? (
                      <ChevronRightIcon color={palette.fgMuted} />
                    ) : (
                      <span style={mobileStyles.pill}>Soon</span>
                    )}
                  </div>
                </Link>
              ))
            )}
          </section>
        </UI.Scroll>
      </UI.SafeArea.View>
    </>
  );
}
