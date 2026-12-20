"use client";

import { BatchRunner } from "@/components/tool/batch-runner";
import { presetString, type ToolPreset } from "@/lib/design/helpers";

export default function BatchImagesTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: ToolPreset;
}) {
  return (
    <BatchRunner
      initialFiles={initial?.files ?? []}
      variant="batch"
      op={presetString(preset, "op", ["resize", "convert", "compress"] as const)}
    />
  );
}
