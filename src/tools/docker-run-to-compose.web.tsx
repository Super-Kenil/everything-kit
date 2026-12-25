"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Notice } from "@/components/tool/kit/display";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { convertDockerRunToCompose } from "@/lib/dev/docker-compose";
import { downloadText } from "@/lib/files/helpers";

const SAMPLE_CMD =
  "docker run -d --name web -p 8080:80 -v /var/www/html:/usr/share/nginx/html:ro -e NGINX_HOST=localhost --restart unless-stopped nginx:alpine";

export default function DockerRunToComposeTool({
  initial,
}: {
  initial?: { files?: File[]; text?: string };
}) {
  const [command, setCommand] = useState(SAMPLE_CMD);
  const [composeVersion, setComposeVersion] = useState("3.9");

  useTextHandoff(initial, setCommand);

  const result = useMemo(() => {
    if (!command.trim()) {
      return { yaml: "", notTranslatable: [] as string[], notImplemented: [] as string[], errors: [] as string[] };
    }
    try {
      return convertDockerRunToCompose(command, composeVersion);
    } catch (err) {
      return {
        yaml: "",
        notTranslatable: [],
        notImplemented: [],
        errors: [err instanceof Error ? err.message : "Could not parse docker run command."],
      };
    }
  }, [command, composeVersion]);

  useToolStatus(
    result.errors.length
      ? { text: result.errors[0], tone: "error" }
      : result.yaml
        ? `Converted to Docker Compose${composeVersion === "latest" ? "" : ` v${composeVersion}`} · on-device`
        : "Paste a docker run command",
  );

  return (
    <ToolPage wide>
      <ToolActions>
        <CopyButton text={result.yaml} label="Copy YAML" disabled={!result.yaml} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!result.yaml}
          onClick={() => downloadText(result.yaml, "docker-compose.yml")}
        >
          Download docker-compose.yml
        </Button>
      </ToolActions>

      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="docker run command">
          <div className="flex flex-col gap-3">
            <Field label="Compose format">
              <SegmentedControl
                label="Compose format"
                value={composeVersion}
                onChange={setComposeVersion}
                options={[
                  { value: "3.9", label: "3.9" },
                  { value: "3.8", label: "3.8" },
                  { value: "3.3", label: "3.3" },
                  { value: "latest", label: "Compose Spec" },
                ]}
              />
            </Field>
            <Field label="Command">
              {(id) => (
                <Textarea
                  id={id}
                  rows={10}
                  value={command}
                  onChange={(e) => setCommand(e.target.value)}
                  aria-label="docker run command"
                  placeholder="docker run -d --name app -p 8080:80 nginx:alpine"
                  className="font-mono text-xs"
                />
              )}
            </Field>
          </div>
        </Pane>

        <Pane title="docker-compose.yml">
          <PlainTextArea
            label="Generated docker-compose.yml"
            readOnly
            value={result.yaml}
            className="min-h-64 font-mono text-xs"
          />
        </Pane>
      </div>

      {result.errors.length > 0 && (
        <Notice tone="error" title="Errors">
          {result.errors.join(" · ")}
        </Notice>
      )}
      {result.notTranslatable.length > 0 && (
        <Notice tone="info" title="Flags not included in Compose file">
          {result.notTranslatable.join(" · ")}
        </Notice>
      )}
      {result.notImplemented.length > 0 && (
        <Notice tone="info" title="Unrecognized or unsupported flags">
          {result.notImplemented.join(" · ")}
        </Notice>
      )}
    </ToolPage>
  );
}
