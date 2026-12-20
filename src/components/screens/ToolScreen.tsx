import { useEffect } from "react";
import { Link, One, Stack } from "one";
import * as UI from "one/ui";
import { ChevronRightIcon, StarIcon } from "@/components/mobile/MobileToolParts";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { NativeToolRunner } from "@/components/mobile/NativeToolRunner";
import { NotFoundScreen } from "@/components/screens/NotFoundScreen";
import { getCategory, getTool, relatedTools } from "@/lib/registry";
import { useFavorites, useRecentTools } from "@/lib/store";

export function ToolScreen({ slug }: { slug: string }) {
  const tool = getTool(slug);
  const { isFav, toggle } = useFavorites();
  const { push } = useRecentTools();

  useEffect(() => {
    if (tool) push(tool.slug);
  }, [tool, push]);

  if (!tool) return <NotFoundScreen />;

  const cat = getCategory(tool.cat);
  const related = relatedTools(tool, 6);
  const fav = isFav(tool.slug);

  return (
    <>
      <Stack.Screen options={{ title: tool.name }} />
      <UI.SafeArea.View edges={["bottom"]} style={mobileStyles.screen}>
        <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
          <header style={{ display: "flex", flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {cat && (
                <Link href={{ pathname: "/[category]", params: { category: cat.slug } }} asChild>
                  <div style={{ ...mobileStyles.pill, alignSelf: "flex-start", backgroundColor: palette.accentBg, borderColor: palette.accent }}>
                    <span style={{ fontSize: 12, fontWeight: 600, color: palette.accent }}>{cat.label}</span>
                  </div>
                </Link>
              )}
              <h1 style={mobileStyles.title}>{tool.name}</h1>
              <p style={mobileStyles.mutedText}>{tool.desc}</p>
            </div>
            <UI.Button
              onClick={() => {
                try {
                  One.Haptics.selection();
                } catch {}
                toggle(tool.slug);
              }}
              style={fav ? mobileStyles.pillActive : mobileStyles.pill}
            >
              <span style={{ display: "inline-flex", flexDirection: "row", alignItems: "center", gap: 6 }}>
                <StarIcon filled={fav} color={fav ? palette.primaryFg : palette.accent} size={15} />
                <span style={{ fontSize: 13, fontWeight: 600, color: fav ? palette.primaryFg : palette.fg }}>
                  {fav ? "Starred" : "Star"}
                </span>
              </span>
            </UI.Button>
          </header>

          <NativeToolRunner tool={tool} />

          <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <h2 style={mobileStyles.sectionTitle}>Related tools</h2>
            {related.map((t) => (
              <Link
                key={t.slug}
                href={{ pathname: "/tools/[slug]", params: { slug: t.slug } }}
                asChild
              >
                <div style={mobileStyles.rowCard}>
                  <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: palette.fg }}>{t.name}</span>
                    <span style={mobileStyles.mutedText}>{t.desc}</span>
                  </div>
                  <ChevronRightIcon color={palette.fgMuted} />
                </div>
              </Link>
            ))}
          </section>
        </UI.Scroll>
      </UI.SafeArea.View>
    </>
  );
}
