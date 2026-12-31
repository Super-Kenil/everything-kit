"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { CopyButton, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolViewport, useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { downloadText, presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  JSONLD_MODES,
  JSONLD_MODE_META,
  convertJsonLd,
  type JsonLdMode,
} from "@/lib/dev/transform/jsonld-convert";

const SAMPLE_DOC = `{
  "@context": {
    "name": "http://schema.org/name",
    "homepage": { "@id": "http://schema.org/url", "@type": "@id" },
    "knows": { "@id": "http://schema.org/knows", "@type": "@id" }
  },
  "@id": "https://example.org/alice",
  "@type": "http://schema.org/Person",
  "name": "Alice",
  "homepage": "https://alice.example.org",
  "knows": {
    "@id": "https://example.org/bob",
    "@type": "http://schema.org/Person",
    "name": "Bob"
  }
}
`;

const SAMPLE_CONTEXT = `{
  "schema": "http://schema.org/",
  "name": "schema:name",
  "url": { "@id": "schema:url", "@type": "@id" },
  "knows": { "@id": "schema:knows", "@type": "@id" }
}
`;

const SAMPLE_FRAME = `{
  "@context": {
    "name": "http://schema.org/name",
    "knows": "http://schema.org/knows"
  },
  "@type": "http://schema.org/Person",
  "name": "Alice"
}
`;

export default function JsonLdConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialMode = presetString(preset, "mode", JSONLD_MODES) ?? "compacted";
  const [mode, setMode] = useState<JsonLdMode>(initialMode);
  const [input, setInput] = useState(SAMPLE_DOC);
  const [secondary, setSecondary] = useState(() =>
    JSONLD_MODE_META[initialMode].needsSecondary === "frame" ? SAMPLE_FRAME : SAMPLE_CONTEXT,
  );
  const [allowRemote, setAllowRemote] = useState(false);
  const [state, setState] = useState<{ out: string; error: string | null }>({ out: "", error: null });

  useTextHandoff(initial, (text) => setInput(text));

  const meta = JSONLD_MODE_META[mode];

  useEffect(() => {
    let active = true;
    if (!input.trim()) {
      setState({ out: "", error: null });
      return;
    }
    convertJsonLd(input, mode, {
      secondary: meta.needsSecondary ? secondary : undefined,
      allowRemoteContext: allowRemote,
    })
      .then((out) => {
        if (active) setState({ out, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            out: "",
            error: err instanceof Error ? err.message : "Could not process JSON-LD",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [input, mode, secondary, allowRemote, meta.needsSecondary]);

  useToolStatus(
    state.error
      ? { text: state.error, tone: "error" }
      : input.trim()
        ? allowRemote
          ? `Processed JSON-LD (${meta.label}) · remote @context enabled`
          : `Processed JSON-LD (${meta.label}) offline`
        : "Paste JSON-LD document",
  );

  const secondaryLabel = meta.needsSecondary === "frame" ? "Frame" : "Context";
  const gridCols = useMemo(
    () => (meta.needsSecondary ? "lg:grid-cols-3" : "lg:grid-cols-2"),
    [meta.needsSecondary],
  );

  return (
    <ToolViewport className="gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <Field label="Operation">
          <Select
            aria-label="JSON-LD operation"
            value={mode}
            onChange={(e) => {
              const next = e.target.value as JsonLdMode;
              setMode(next);
              const nextSec = JSONLD_MODE_META[next].needsSecondary;
              if (nextSec === "frame" && secondary === SAMPLE_CONTEXT) setSecondary(SAMPLE_FRAME);
              if (nextSec === "context" && secondary === SAMPLE_FRAME) setSecondary(SAMPLE_CONTEXT);
            }}
            className="w-[170px]"
          >
            {JSONLD_MODES.map((key) => (
              <option key={key} value={key}>
                {JSONLD_MODE_META[key].label}
              </option>
            ))}
          </Select>
        </Field>

        <Checkbox
          label="Allow remote @context"
          checked={allowRemote}
          onChange={setAllowRemote}
          className="mb-1.5"
        />
      </div>

      <div className={`grid min-h-0 flex-1 gap-3 ${gridCols}`}>
        <Pane
          title="JSON-LD Input"
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput("")}
          className="min-h-[220px]"
        >
          <PlainTextArea
            label="JSON-LD Input"
            value={input}
            onChange={setInput}
            placeholder='{"@context": {...}, ...}'
            onDropText={(text) => setInput(text)}
          />
        </Pane>

        {meta.needsSecondary && (
          <Pane
            title={secondaryLabel}
            onOpenFile={(text) => setSecondary(text)}
            onClear={() => setSecondary("")}
            className="min-h-[220px]"
          >
            <PlainTextArea
              label={secondaryLabel}
              value={secondary}
              onChange={setSecondary}
              placeholder={meta.needsSecondary === "frame" ? "JSON-LD frame object" : "JSON-LD @context object"}
              onDropText={(text) => setSecondary(text)}
            />
          </Pane>
        )}

        <Pane
          title={meta.outputLabel}
          meta={
            state.error ? (
              <span className="text-danger">{state.error}</span>
            ) : state.out ? (
              <span className="text-success">✓ Ready</span>
            ) : undefined
          }
          className="min-h-[220px]"
          actions={
            <>
              <CopyButton iconOnly size="xs" text={state.out} disabled={!state.out} label="Copy output" />
              <IconButton
                icon={Download}
                label="Download"
                size="xs"
                disabled={!state.out}
                onClick={() => downloadText(state.out, `output.${meta.ext}`)}
              />
            </>
          }
        >
          <PlainTextArea label={meta.outputLabel} value={state.out} readOnly />
        </Pane>
      </div>
    </ToolViewport>
  );
}
