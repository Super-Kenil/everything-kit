import { Link } from "one";
import * as UI from "one/ui";
import { mobileStyles, palette } from "@/components/mobile/native-styles";

export function NotFoundScreen() {
  return (
    <UI.SafeArea.View style={mobileStyles.screen}>
      <main style={{ ...mobileStyles.content, flex: 1, justifyContent: "center", alignItems: "center" }}>
        <span style={{ fontSize: 56, fontWeight: 700, color: palette.fgMuted }}>404</span>
        <h1 style={{ ...mobileStyles.title, textAlign: "center" }}>This page doesn’t exist.</h1>
        <p style={{ ...mobileStyles.mutedText, textAlign: "center" }}>The tool you want probably does.</p>
        <Link href="/" asChild>
          <div style={mobileStyles.btnPrimary}>
            <span style={{ fontSize: 14, fontWeight: 600, color: palette.primaryFg }}>Back to all tools</span>
          </div>
        </Link>
      </main>
    </UI.SafeArea.View>
  );
}
