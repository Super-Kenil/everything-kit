"use client";

import { useMemo, useState } from "react";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useTextHandoff } from "@/components/tool/kit/files";
import { Field, Input } from "@/components/tool/kit/inputs";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { TransformLayout } from "@/components/tool/kit/transform";

type SortMode = "none" | "asc" | "desc";

const SAMPLE_LIST = `apple
banana
cherry
banana
  date
elderberry`;

export default function ListConverterTool({ initial }: { initial?: { files?: File[]; text?: string } }) {
  const [input, setInput] = useState(SAMPLE_LIST);
  const [trimItems, setTrimItems] = useState(true);
  const [removeDuplicates, setRemoveDuplicates] = useState(true);
  const [lowerCase, setLowerCase] = useState(false);
  const [keepLineBreaks, setKeepLineBreaks] = useState(false);
  const [reverseList, setReverseList] = useState(false);
  const [sortList, setSortList] = useState<SortMode>("none");
  const [separator, setSeparator] = useState(", ");
  const [itemPrefix, setItemPrefix] = useState("");
  const [itemSuffix, setItemSuffix] = useState("");
  const [listPrefix, setListPrefix] = useState("");
  const [listSuffix, setListSuffix] = useState("");

  useTextHandoff(initial, setInput);

  const result = useMemo(() => {
    const raw = lowerCase ? input.toLowerCase() : input;
    let items = raw.split(/\r?\n/);
    if (trimItems) items = items.map((item) => item.trim());
    items = items.filter((item) => item !== "");
    if (removeDuplicates) items = Array.from(new Set(items));
    if (reverseList) items = [...items].reverse();
    if (!reverseList && sortList !== "none") {
      items = [...items].sort((a, b) =>
        sortList === "asc" ? a.localeCompare(b) : b.localeCompare(a),
      );
    }

    const wrapped = items.map((item) => `${itemPrefix}${item}${itemSuffix}`);
    const nl = keepLineBreaks ? "\n" : "";
    const joined = wrapped.join(`${separator}${nl}`);
    const out = [listPrefix, joined, listSuffix].filter((part, idx) => idx === 1 || part !== "").join(nl);
    return { out, count: items.length };
  }, [
    input,
    trimItems,
    removeDuplicates,
    lowerCase,
    keepLineBreaks,
    reverseList,
    sortList,
    separator,
    itemPrefix,
    itemSuffix,
    listPrefix,
    listSuffix,
  ]);

  useToolStatus(`${result.count} list item${result.count === 1 ? "" : "s"} converted · on-device`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      inputLabel="List items (one per line)"
      outputLabel="Transformed list"
      inputMeta={`${input.split(/\r?\n/).filter(Boolean).length} lines`}
      outputMeta={`${result.count} items`}
      downloadName="list.txt"
      options={
        <div className="flex w-full flex-col gap-3">
          <div className="flex flex-wrap items-center gap-4">
            <Checkbox label="Trim items" checked={trimItems} onChange={setTrimItems} />
            <Checkbox label="Remove duplicates" checked={removeDuplicates} onChange={setRemoveDuplicates} />
            <Checkbox label="Lowercase" checked={lowerCase} onChange={setLowerCase} />
            <Checkbox label="Keep line breaks" checked={keepLineBreaks} onChange={setKeepLineBreaks} />
            <Checkbox label="Reverse order" checked={reverseList} onChange={setReverseList} />
            <Field label="Sort">
              <SegmentedControl
                label="Sort order"
                size="xs"
                value={sortList}
                onChange={setSortList}
                options={[
                  { value: "none", label: "None" },
                  { value: "asc", label: "A → Z", disabled: reverseList },
                  { value: "desc", label: "Z → A", disabled: reverseList },
                ]}
              />
            </Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Field label="Separator">
              {(id) => (
                <Input
                  id={id}
                  value={separator}
                  onChange={(e) => setSeparator(e.target.value)}
                  placeholder=", "
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="Item prefix">
              {(id) => (
                <Input
                  id={id}
                  value={itemPrefix}
                  onChange={(e) => setItemPrefix(e.target.value)}
                  placeholder='e.g. "'
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="Item suffix">
              {(id) => (
                <Input
                  id={id}
                  value={itemSuffix}
                  onChange={(e) => setItemSuffix(e.target.value)}
                  placeholder='e.g. "'
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="List prefix">
              {(id) => (
                <Input
                  id={id}
                  value={listPrefix}
                  onChange={(e) => setListPrefix(e.target.value)}
                  placeholder="e.g. ["
                  className="font-mono"
                />
              )}
            </Field>
            <Field label="List suffix">
              {(id) => (
                <Input
                  id={id}
                  value={listSuffix}
                  onChange={(e) => setListSuffix(e.target.value)}
                  placeholder="e.g. ]"
                  className="font-mono"
                />
              )}
            </Field>
          </div>
        </div>
      }
    />
  );
}
