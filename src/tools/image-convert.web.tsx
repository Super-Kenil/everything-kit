"use client";

import { BatchRunner } from "@/components/tool/batch-runner";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

export default function ImageConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  return (
    <BatchRunner
      initialFiles={initial?.files ?? []}
      variant="convert"
      initialFormat={presetString(preset, "format", ["image/png", "image/jpeg", "image/webp", "image/avif"] as const)}
      accept={presetString(preset, "accept")}
      dropTitle={presetString(preset, "dropTitle")}
      dropHint={presetString(preset, "dropHint")}
    />
  );
}
