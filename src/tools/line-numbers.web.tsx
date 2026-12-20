"use client";

import { Fragment, useMemo, useState } from "react";
import { Checkbox, Field, Input, NumberInput, SegmentedControl, TransformLayout, useTextHandoff, useToolStatus } from "@/components/tool/design-kit";
import { addLineNumbers, removeLineNumbers } from "@/lib/text/ops";

export default function LineNumbersTool() {
  const [input, setInput] = useState('function greet(name) {\n  return `Hello, ${name}!`;\n}\n\nconsole.log(greet("world"));');
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [start, setStart] = useState(1);
  const [separator, setSeparator] = useState(". ");
  const [pad, setPad] = useState(true);
  const [skipEmpty, setSkipEmpty] = useState(false);

  useTextHandoff((t) => setInput(t));

  const output = useMemo(
    () => (mode === "add" ? addLineNumbers(input, { start, separator, pad, skipEmpty }) : removeLineNumbers(input)),
    [input, mode, start, separator, pad, skipEmpty],
  );

  useToolStatus(`${input.split("\n").length} lines`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      downloadName="numbered.txt"
      options={
        <Fragment>
          <SegmentedControl
            label="Mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: "add", label: "Add numbers" },
              { value: "remove", label: "Remove numbers" },
            ]}
          />
          {mode === "add" && (
            <Fragment>
              <Field label="Start at">{(id) => <NumberInput id={id} value={start} onChange={setStart} className="w-20" />}</Field>
              <Field label="Separator">{(id) => <Input id={id} value={separator} onChange={(e) => setSeparator(e.target.value)} className="w-20 font-mono" />}</Field>
              <div className="flex gap-4 pb-1.5">
                <Checkbox label="Align numbers" checked={pad} onChange={setPad} />
                <Checkbox label="Skip empty lines" checked={skipEmpty} onChange={setSkipEmpty} />
              </div>
            </Fragment>
          )}
        </Fragment>
      }
    />
  );
}
