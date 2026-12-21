"use client";

import { useMemo, useState } from "react";
import emojiUnicodeData from "unicode-emoji-json";
import emojiKeywords from "emojilib";
import { Search } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Input } from "@/components/tool/kit/inputs";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { copyText } from "@/lib/design/helpers";

interface EmojiEntry {
  emoji: string;
  name: string;
  title: string;
  group: string;
  keywords: string[];
  codePoint: string;
  unicodeEscape: string;
  searchText: string;
}

function toUnicodeEscape(emoji: string): string {
  return Array.from(emoji)
    .flatMap((ch) => {
      const units: string[] = [];
      for (let i = 0; i < ch.length; i++) {
        units.push(`\\u${ch.charCodeAt(i).toString(16).padStart(4, "0")}`);
      }
      return units;
    })
    .join("");
}

function toCodePoints(emoji: string): string {
  return Array.from(emoji)
    .map((ch) => `U+${(ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0")}`)
    .join(" ");
}

const ALL_EMOJIS: EmojiEntry[] = Object.entries(emojiUnicodeData).map(([emoji, info]) => {
  const kw = emojiKeywords[emoji as keyof typeof emojiKeywords] ?? [];
  const title = info.name.charAt(0).toUpperCase() + info.name.slice(1);
  const codePoint = toCodePoints(emoji);
  const unicodeEscape = toUnicodeEscape(emoji);
  return {
    emoji,
    name: info.name,
    title,
    group: info.group,
    keywords: kw,
    codePoint,
    unicodeEscape,
    searchText: `${info.name} ${info.group} ${kw.join(" ")} ${codePoint} ${unicodeEscape} ${emoji}`.toLowerCase(),
  };
});

const GROUPS = ["All", ...Array.from(new Set(ALL_EMOJIS.map((e) => e.group)))];

export default function EmojiPickerTool() {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");
  const [limit, setLimit] = useState(180);
  const debouncedQuery = useDebounced(query, 120);

  const filtered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    const terms = q ? q.split(/\s+/) : [];
    return ALL_EMOJIS.filter((item) => {
      if (group !== "All" && item.group !== group) return false;
      if (!terms.length) return true;
      return terms.every((t) => item.searchText.includes(t));
    });
  }, [debouncedQuery, group]);

  const visible = filtered.slice(0, limit);

  useToolStatus(
    `${filtered.length.toLocaleString()} emoji${filtered.length === 1 ? "" : "s"} matching · click an emoji or code to copy`,
  );

  const handleCopy = async (val: string, label: string) => {
    if (await copyText(val)) {
      toast(`Copied ${label}`);
    } else {
      toast("Clipboard access blocked by browser", "error");
    }
  };

  return (
    <ToolPage wide>
      <div className="flex flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <Input
            aria-label="Search emojis"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(180);
            }}
            placeholder="Search emojis by name, keyword, group or code point (e.g. rocket, smile, U+1F680)…"
            className="h-11 pl-9 text-sm"
          />
        </div>

        <ToggleGroup
          aria-label="Emoji group"
          className="flex-wrap gap-1.5"
          value={[group]}
          onValueChange={(next) => {
            if (next[0]) {
              setGroup(next[0]);
              setLimit(180);
            }
          }}
        >
          {GROUPS.map((g) => (
            <Toggle key={g} value={g} variant="solid" size="xs" className="rounded-full">
              {g}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>

      {visible.length === 0 ? (
        <div className="card-flat p-10 text-center text-sm font-semibold text-secondary">
          No emojis matched “{debouncedQuery}”.
        </div>
      ) : (
        <>
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {visible.map((item) => (
              <div
                key={`${item.group}-${item.emoji}-${item.name}`}
                className="card-flat flex items-center gap-3 p-2.5 transition-colors hover:bg-hover"
              >
                <ShadcnButton
                  type="button"
                  variant="outline"
                  onClick={() => void handleCopy(item.emoji, item.emoji)}
                  title={`Copy ${item.emoji}`}
                  aria-label={`Copy ${item.title} (${item.emoji})`}
                  className="size-11 shrink-0 p-0 text-2xl transition-transform hover:scale-105 active:scale-95"
                >
                  {item.emoji}
                </ShadcnButton>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-xs font-extrabold">{item.title}</div>
                  <div className="mt-1 flex flex-wrap gap-2 font-mono text-[11px] text-muted">
                    <ShadcnButton
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => void handleCopy(item.codePoint, item.codePoint)}
                      className="h-auto p-0 font-mono text-[11px] font-normal text-muted-foreground hover:text-foreground"
                      title="Copy Unicode code point"
                    >
                      {item.codePoint}
                    </ShadcnButton>
                    <ShadcnButton
                      type="button"
                      variant="link"
                      size="xs"
                      onClick={() => void handleCopy(item.unicodeEscape, item.unicodeEscape)}
                      className="h-auto truncate p-0 font-mono text-[11px] font-normal text-muted-foreground hover:text-foreground"
                      title="Copy JS Unicode escape"
                    >
                      {item.unicodeEscape}
                    </ShadcnButton>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {filtered.length > limit && (
            <div className="flex justify-center pt-2">
              <Button size="md" onClick={() => setLimit((n) => n + 240)}>
                Show more ({filtered.length - limit} remaining)
              </Button>
            </div>
          )}
        </>
      )}
    </ToolPage>
  );
}
