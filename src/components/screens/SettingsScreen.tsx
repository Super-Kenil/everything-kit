import { Link } from "one";
import * as UI from "one/ui";
import { ChevronRightIcon } from "@/components/mobile/MobileToolParts";
import { mobileStyles, palette } from "@/components/mobile/native-styles";
import { useFavorites, useRecentFiles, useRecentTools, useTheme, type ThemePref } from "@/lib/store";

export function SettingsScreen() {
  const { pref, set } = useTheme();
  const fav = useFavorites();
  const rec = useRecentTools();
  const files = useRecentFiles();

  const clearAll = () => {
    fav.clear();
    rec.clear();
    files.clear();
    set("system");
  };

  return (
    <UI.SafeArea.View edges={["top"]} style={mobileStyles.screen}>
      <UI.Scroll style={{ flex: 1 }} contentStyle={mobileStyles.content}>
        <header style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 style={mobileStyles.title}>Settings</h1>
          <p style={mobileStyles.mutedText}>Appearance and local data stored on this device.</p>
        </header>

        <section style={mobileStyles.card}>
          <h2 style={mobileStyles.sectionTitle}>Appearance</h2>
          <div style={{ display: "flex", flexDirection: "row", gap: 8 }}>
            {(["light", "dark", "system"] as ThemePref[]).map((mode) => {
              const active = pref === mode;
              return (
                <UI.Button
                  key={mode}
                  onClick={() => set(mode)}
                  style={{ ...(active ? mobileStyles.pillActive : mobileStyles.pill), flex: 1 }}
                >
                  <span style={{ fontSize: 13, fontWeight: 600, color: active ? palette.primaryFg : palette.fg }}>
                    {mode[0].toUpperCase() + mode.slice(1)}
                  </span>
                </UI.Button>
              );
            })}
          </div>
        </section>

        <section style={mobileStyles.card}>
          <h2 style={mobileStyles.sectionTitle}>Local storage</h2>
          <div style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <span style={mobileStyles.mutedText}>Favorites ({fav.favs.length})</span>
            <UI.Button onClick={fav.clear} style={mobileStyles.pill}>
              <span style={{ fontSize: 12, fontWeight: 600, color: palette.fg }}>Clear</span>
            </UI.Button>
          </div>
          <div style={{ display: "flex", flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <span style={mobileStyles.mutedText}>Recent tools ({rec.recent.length})</span>
            <UI.Button onClick={rec.clear} style={mobileStyles.pill}>
              <span style={{ fontSize: 12, fontWeight: 600, color: palette.fg }}>Clear</span>
            </UI.Button>
          </div>
          <UI.Button onClick={clearAll} style={mobileStyles.btnSecondary}>
            <span style={{ fontSize: 14, fontWeight: 600, color: palette.fg }}>Erase all local data</span>
          </UI.Button>
        </section>

        <section style={mobileStyles.card}>
          <h2 style={mobileStyles.sectionTitle}>About</h2>
          <Link href="/privacy" asChild>
            <div style={mobileStyles.rowCard}>
              <span style={{ fontSize: 15, fontWeight: 500, color: palette.fg }}>Privacy policy</span>
              <ChevronRightIcon color={palette.fgMuted} />
            </div>
          </Link>
          <Link href="/contact" asChild>
            <div style={mobileStyles.rowCard}>
              <span style={{ fontSize: 15, fontWeight: 500, color: palette.fg }}>Contact & feedback</span>
              <ChevronRightIcon color={palette.fgMuted} />
            </div>
          </Link>
        </section>
      </UI.Scroll>
    </UI.SafeArea.View>
  );
}
