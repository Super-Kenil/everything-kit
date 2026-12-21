"use client";

import { Fragment, useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field } from "@/components/tool/kit/inputs";
import { NumberInput } from "@/components/tool/kit/number-input";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";
import { slugify } from "@/lib/text/ops";

export default function SlugGeneratorTool() {
  const [input, setInput] = useState("10 Things I Learned Building a Local-First App (2025 Edition)\nCrème Brûlée: A Café Guide");
  const [opts, setOpts] = useState({ separator: "-", lowercase: true, maxLength: 0, stopWords: false });

  useTextHandoff((t) => setInput(t));

  const output = useMemo(
    () =>
      input
        .split("\n")
        .map((line) => slugify(line, opts))
        .join("\n"),
    [input, opts],
  );

  const count = input.split("\n").filter(Boolean).length;
  useToolStatus(`${count} slug${count === 1 ? "" : "s"}`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel="Titles (one per line)"
      outputLabel="Slugs"
      mono={false}
      downloadName="slugs.txt"
      options={
        <Fragment>
          <Field label="Separator">
            <SegmentedControl
              label="Separator"
              value={opts.separator}
              onChange={(separator) => setOpts({ ...opts, separator })}
              options={[
                { value: "-", label: "hyphen -" },
                { value: "_", label: "underscore _" },
                { value: ".", label: "dot ." },
              ]}
            />
          </Field>
          <Field label="Max length">
            {(id) => (
              <NumberInput
                id={id}
                value={opts.maxLength}
                min={0}
                max={200}
                onChange={(maxLength) => setOpts({ ...opts, maxLength })}
                className="w-24"
                suffix="0 = ∞"
              />
            )}
          </Field>
          <Checkbox label="Lowercase" checked={opts.lowercase} onChange={(lowercase) => setOpts({ ...opts, lowercase })} />
          <Checkbox label="Drop stop words (a, the, of…)" checked={opts.stopWords} onChange={(stopWords) => setOpts({ ...opts, stopWords })} />
        </Fragment>
      }
    />
  );
}
