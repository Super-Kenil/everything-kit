"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { TransformLayout } from "@/components/tool/kit/transform";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import {
  GRAPHQL_TARGETS,
  GRAPHQL_TARGET_META,
  convertGraphql,
  type GraphqlTarget,
} from "@/lib/dev/transform/graphql-convert";

const SAMPLE_SDL = `scalar DateTime

enum Role {
  ADMIN
  MEMBER
  GUEST
}

interface Node {
  id: ID!
}

type User implements Node @entity {
  id: ID! @id
  name: String!
  email: String!
  role: Role!
  createdAt: DateTime
}

type Post implements Node @entity {
  id: ID! @id
  title: String!
  author: User! @link
}

union SearchResult = User | Post

type Query {
  user(id: ID!): User
  search(term: String!): [SearchResult!]!
}
`;

export default function GraphqlConvertTool({
  initial,
  preset,
}: {
  initial?: { files?: File[]; text?: string };
  preset?: ToolPreset;
}) {
  const initialTarget = presetString(preset, "target", GRAPHQL_TARGETS) ?? "typescript";
  const [target, setTarget] = useState<GraphqlTarget>(initialTarget);
  const [stripLoc, setStripLoc] = useState(true);
  const [contextType, setContextType] = useState("Context");
  const [input, setInput] = useState(SAMPLE_SDL);

  useTextHandoff(initial, (text) => setInput(text));

  const meta = GRAPHQL_TARGET_META[target];

  const result = useMemo(() => {
    if (!input.trim()) return { out: "", error: null as string | null };
    try {
      return {
        out: convertGraphql(input, target, { stripLoc, contextType }),
        error: null,
      };
    } catch (err) {
      return {
        out: "",
        error: err instanceof Error ? err.message : "Invalid GraphQL schema or query",
      };
    }
  }, [input, target, stripLoc, contextType]);

  useToolStatus(
    result.error
      ? { text: result.error, tone: "error" }
      : input.trim()
        ? `Converted GraphQL → ${meta.label} on-device`
        : "Paste GraphQL SDL or operations",
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="GraphQL"
      outputLabel={meta.outputLabel}
      outputMeta={
        result.error ? (
          <span className="text-danger">{result.error}</span>
        ) : result.out ? (
          <span className="text-success">✓ Converted</span>
        ) : undefined
      }
      downloadName={`schema.${meta.ext}`}
      options={
        <>
          <Field label="Target">
            <Select
              aria-label="Target format"
              value={target}
              onChange={(e) => setTarget(e.target.value as GraphqlTarget)}
              className="w-[210px]"
            >
              {GRAPHQL_TARGETS.map((key) => (
                <option key={key} value={key}>
                  {GRAPHQL_TARGET_META[key].label}
                </option>
              ))}
            </Select>
          </Field>

          {target === "schema-ast" && (
            <Checkbox
              label="Strip source locations (loc)"
              checked={stripLoc}
              onChange={setStripLoc}
              className="mb-1.5"
            />
          )}

          {target === "resolvers-signature" && (
            <Field label="Context type">
              {(id) => (
                <Input
                  id={id}
                  value={contextType}
                  onChange={(e) => setContextType(e.target.value)}
                  placeholder="Context"
                  className="w-[130px]"
                />
              )}
            </Field>
          )}
        </>
      }
    />
  );
}
