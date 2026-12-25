import { useState } from "react";
import { One } from "one";
import type { Tool } from "@/lib/registry";
import { ActionButton, ErrorBanner, ResultBox, ToolCard, uiStyles } from "./MobileToolParts";

export function InAppStudio({ tool }: { tool: Tool }) {
  const [note, setNote] = useState("Privacy-first mode ready inside app.");
  const [error] = useState<string | null>(null);

  return (
    <ToolCard title={tool.name}>
      <span style={uiStyles.body}>{tool.desc}</span>
      <ResultBox label="Offline Workspace" value={`${note}\nSlug: ${tool.slug}`} />
      <ActionButton
        label="Copy Tool Info"
        onPress={() => {
          One.Clipboard.setString(`${tool.name}: ${tool.desc}`);
          setNote("Copied tool description");
        }}
      />
      <ErrorBanner message={error} />
    </ToolCard>
  );
}
