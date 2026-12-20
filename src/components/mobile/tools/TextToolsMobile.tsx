import { useMemo, useState } from "react";
import figlet, { type FontName } from "figlet";
import bannerFont from "figlet/importable-fonts/Banner.js";
import bigFont from "figlet/importable-fonts/Big.js";
import doomFont from "figlet/importable-fonts/Doom.js";
import shadowFont from "figlet/importable-fonts/Shadow.js";
import slantFont from "figlet/importable-fonts/Slant.js";
import smallFont from "figlet/importable-fonts/Small.js";
import standardFont from "figlet/importable-fonts/Standard.js";
import { marked } from "marked";
import * as UI from "one/ui";
import { analyzeText, formatMinutes } from "@/lib/text/analyze";
import { CASE_PRESET_MAP, convertCaseText, FANCY_PRESET_MAP, FANCY_STYLES, fancyToPlainText, TEXT_CASES, toFancyText, type FancyStyleId, type TextCaseId } from "@/lib/text/cases";
import {
  applyCleanOp,
  CLEAN_OPS,
  CLEAN_PRESET_MAP,
  convertListFormat,
  EXTRACTORS,
  extractTextMatches,
  findRepeatedWords,
  generateLoremIpsum,
  makeNumeronym,
  natoToText,
  obfuscateText,
  redactText,
  textToNato,
  type ObfuscateMode,
  type TextCleanOp,
  type TextExtractOp,
} from "@/lib/text/cleaner-ops";
import { computeDiff } from "@/lib/text/diff";
import { addLineNumbers, cleanInvisibles, countInvisibles, findReplace, invisibleInfo, removeLineNumbers, slugify, trailingWhitespaceLines } from "@/lib/text/ops";
import { formatCaption, formatHashtags, lengthFor, PLATFORM_LIMITS } from "@/lib/social/text";
import {
  ActionButton,
  CopyShareBar,
  ErrorBanner,
  FieldBlock,
  ResultBox,
  SegmentedChips,
  SliderRow,
  StatGrid,
  SwitchRow,
  ToolCard,
  uiPalette,
  uiStyles,
} from "../MobileToolParts";

const FIGLET_FONTS: Record<string, string> = {
  Standard: standardFont,
  Big: bigFont,
  Slant: slantFont,
  Small: smallFont,
  Banner: bannerFont,
  Doom: doomFont,
  Shadow: shadowFont,
};

let figletLoaded = false;
function ensureFigletFonts() {
  if (figletLoaded) return;
  for (const [name, data] of Object.entries(FIGLET_FONTS)) {
    figlet.parseFont(name, data);
  }
  figletLoaded = true;
}

const SAMPLE_TEXT = `Everything Kit turns complex file and text tasks into fast local workflows.
No uploads, no external redirects, everything runs right inside your app!
Contact support@example.org or visit https://example.com/docs for notes #tools @mobile.`;

function htmlToMarkdownSimple(html: string): string {
  return html
    .replace(/\r\n?/g, "\n")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvl: string, inner: string) => `\n\n${"#".repeat(Number(lvl))} ${inner.replace(/<[^>]+>/g, "").trim()}\n\n`)
    .replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, (_, code: string) => `\n\n\`\`\`\n${code.replace(/<[^>]+>/g, "")}\n\`\`\`\n\n`)
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_, code: string) => `\`${code}\``)
    .replace(/<(?:strong|b)[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_, inner: string) => `**${inner}**`)
    .replace(/<(?:em|i)[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_, inner: string) => `*${inner}*`)
    .replace(/<(?:del|s)[^>]*>([\s\S]*?)<\/(?:del|s)>/gi, (_, inner: string) => `~~${inner}~~`)
    .replace(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, text: string) => `[${text.replace(/<[^>]+>/g, "")}](${href})`)
    .replace(/<img[^>]+alt=["']([^"']*)["'][^>]+src=["']([^"']+)["'][^>]*\/?>/gi, (_, alt: string, src: string) => `![${alt}](${src})`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_, inner: string) => `- ${inner.replace(/<[^>]+>/g, "").trim()}\n`)
    .replace(/<\/?(?:ul|ol)[^>]*>/gi, "\n")
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner: string) => `\n> ${inner.replace(/<[^>]+>/g, "").trim()}\n`)
    .replace(/<hr[^>]*\/?>/gi, "\n\n---\n\n")
    .replace(/<br\s*\/?>/gi, "  \n")
    .replace(/<\/?(?:p|div|section|article)[^>]*>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildMarkdownToc(md: string): string {
  const counts = new Map<string, number>();
  const items: string[] = [];
  let inFence = false;
  for (const line of md.split("\n")) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const level = m[1].length;
    const label = m[2].replace(/[`*_[\]]/g, "");
    const base = slugify(label, { separator: "-", lowercase: true, maxLength: 80, stopWords: false }) || "section";
    const n = counts.get(base) ?? 0;
    counts.set(base, n + 1);
    const anchor = n ? `${base}-${n}` : base;
    items.push(`${"  ".repeat(level - 1)}- [${label}](#${anchor})`);
  }
  return items.join("\n");
}

function extractMarkdownLinks(md: string): string {
  const rows: string[] = [];
  for (const m of md.matchAll(/(!?\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\))/g)) {
    const kind = m[1].startsWith("!") ? "IMAGE" : "LINK";
    rows.push(`[${kind}] ${m[2] || "(no label)"} → ${m[3]}`);
  }
  for (const m of md.matchAll(/^\s*\[([^\]]+)\]:\s*(\S+)/gm)) {
    rows.push(`[REF:${m[1]}] → ${m[2]}`);
  }
  return rows.join("\n");
}

function WordAnalyzerMobile() {
  const [text, setText] = useState(SAMPLE_TEXT);
  const [wpm, setWpm] = useState(238);
  const stats = useMemo(() => analyzeText(text, { wpm }), [text, wpm]);

  return (
    <ToolCard
      title="Text & Word Analyzer"
      right={<ActionButton label="Sample" onPress={() => setText(SAMPLE_TEXT)} />}
    >
      <UI.TextArea value={text} onValueChange={setText} rows={5} placeholder="Paste or type text..." style={uiStyles.textArea} />
      <StatGrid
        items={[
          { label: "Words", value: stats.words },
          { label: "Characters", value: stats.characters },
          { label: "No spaces", value: stats.charactersNoSpaces },
          { label: "Sentences", value: stats.sentences },
          { label: "Paragraphs", value: stats.paragraphs },
          { label: "Lines", value: stats.lines },
          { label: "Unique words", value: stats.uniqueWords },
          { label: "Bytes", value: stats.bytes },
          { label: "Read time", value: formatMinutes(stats.readingTimeMin), sub: `${wpm} wpm` },
          { label: "Speak time", value: formatMinutes(stats.speakingTimeMin), sub: "150 wpm" },
        ]}
      />
      <SliderRow label="Reading speed (WPM)" value={wpm} min={120} max={400} step={10} onChange={setWpm} />
      {stats.topWords.length > 0 && (
        <div style={uiStyles.subCard}>
          <span style={uiStyles.label}>Top keywords</span>
          <span style={uiStyles.body}>{stats.topWords.map(([w, c]) => `${w} (${c})`).join(" · ")}</span>
        </div>
      )}
      <CopyShareBar text={text} onClear={() => setText("")} />
    </ToolCard>
  );
}

function CaseConverterMobile({ slug }: { slug: string }) {
  const initialCase = CASE_PRESET_MAP[slug] ?? "camel";
  const [text, setText] = useState("helloWorld example_text Title-Here");
  const [mode, setMode] = useState<TextCaseId>(initialCase);
  const isSlug = slug === "slug-generator";
  const [sep, setSep] = useState("-");
  const [lowercase, setLowercase] = useState(true);
  const [stopWords, setStopWords] = useState(false);

  const output = useMemo(() => {
    if (isSlug) return slugify(text, { separator: sep || "-", lowercase, maxLength: 100, stopWords });
    return convertCaseText(text, mode);
  }, [text, mode, isSlug, sep, lowercase, stopWords]);

  return (
    <ToolCard title={isSlug ? "URL Slug Generator" : "Case Converter"}>
      <FieldBlock label="Input text">
        <UI.TextArea value={text} onValueChange={setText} rows={4} placeholder="Type text..." style={uiStyles.textArea} />
      </FieldBlock>
      {isSlug ? (
        <div style={uiStyles.subCard}>
          <SegmentedChips
            options={[
              { id: "-", label: "Hyphen (-)" },
              { id: "_", label: "Underscore (_)" },
              { id: ".", label: "Dot (.)" },
            ]}
            value={sep}
            onChange={setSep}
          />
          <SwitchRow label="Lowercase" checked={lowercase} onChange={setLowercase} />
          <SwitchRow label="Remove English stop words" checked={stopWords} onChange={setStopWords} />
        </div>
      ) : (
        <SegmentedChips options={TEXT_CASES} value={mode} onChange={setMode} />
      )}
      <ResultBox label="Converted output" value={output} mono={isSlug} />
    </ToolCard>
  );
}

function FancyTextMobile({ slug }: { slug: string }) {
  const isPlainMode = slug === "fancy-to-plain-text";
  const [text, setText] = useState(isPlainMode ? "𝐄𝐯𝐞𝐫𝐲𝐭𝐡𝐢𝐧𝐠 𝘒𝘪𝘵 𝕋𝕠𝕠𝕝𝕤" : "Everything Kit");
  const [selected, setSelected] = useState<FancyStyleId>(FANCY_PRESET_MAP[slug] ?? "bold");

  const styled = useMemo(
    () => (isPlainMode ? fancyToPlainText(text) : toFancyText(text, selected)),
    [text, selected, isPlainMode],
  );

  return (
    <ToolCard title={isPlainMode ? "Fancy Text to Plain Text" : "Unicode & Fancy Text Generator"}>
      <FieldBlock label="Text">
        <UI.Input value={text} onValueChange={setText} placeholder="Type text..." style={uiStyles.input} />
      </FieldBlock>
      {!isPlainMode && <SegmentedChips options={FANCY_STYLES} value={selected} onChange={setSelected} />}
      <ResultBox label={isPlainMode ? "Normalized plain text" : "Preview"} value={styled} />
      {!isPlainMode && (
        <div style={uiStyles.subCard}>
          <span style={uiStyles.label}>All styles preview (tap to select)</span>
          {FANCY_STYLES.slice(0, 10).map((s) => (
            <UI.Button
              key={s.id}
              onClick={() => setSelected(s.id)}
              style={s.id === selected ? uiStyles.chipActive : uiStyles.chip}
            >
              <span style={uiStyles.body}>{toFancyText(text || s.label, s.id)}</span>
            </UI.Button>
          ))}
        </div>
      )}
    </ToolCard>
  );
}

function CleanerExtractorMobile({ slug }: { slug: string }) {
  const preset = CLEAN_PRESET_MAP[slug];
  const [tab, setTab] = useState<"clean" | "extract">(preset?.kind ?? "clean");
  const [cleanOp, setCleanOp] = useState<TextCleanOp>(preset?.kind === "clean" ? preset.op : "collapse-spaces");
  const [extractOp, setExtractOp] = useState<TextExtractOp>(preset?.kind === "extract" ? preset.op : "extract-emails");
  const [uniqueOnly, setUniqueOnly] = useState(true);
  const [text, setText] = useState(
    "  Alice <alice@example.com>  \n  alice@example.com\nVisit https://example.org/app #tools @dev 192.168.1.10 on 2026-04-01  ",
  );

  const result = useMemo(() => {
    if (tab === "clean") return applyCleanOp(text, cleanOp);
    return extractTextMatches(text, extractOp, uniqueOnly).join("\n");
  }, [text, tab, cleanOp, extractOp, uniqueOnly]);

  return (
    <ToolCard title={tab === "clean" ? "Text Cleaner & Line Tools" : "Pattern Extractor"}>
      <SegmentedChips
        options={[
          { id: "clean", label: "Clean / Sort" },
          { id: "extract", label: "Extract Matches" },
        ]}
        value={tab}
        onChange={setTab}
      />
      <FieldBlock label="Input text">
        <UI.TextArea value={text} onValueChange={setText} rows={5} placeholder="Paste text..." style={uiStyles.textArea} />
      </FieldBlock>
      {tab === "clean" ? (
        <SegmentedChips options={CLEAN_OPS} value={cleanOp} onChange={setCleanOp} />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <SegmentedChips options={EXTRACTORS} value={extractOp} onChange={setExtractOp} />
          <SwitchRow label="Unique matches only" checked={uniqueOnly} onChange={setUniqueOnly} />
        </div>
      )}
      <ResultBox label="Output" value={result} mono />
    </ToolCard>
  );
}

function FindReplaceMobile() {
  const [text, setText] = useState("const apiUrl = 'http://localhost:3000';\nconst cdnUrl = 'http://localhost:8080';");
  const [query, setQuery] = useState("http://localhost:(\\d+)");
  const [replacement, setReplacement] = useState("https://app.example:$1");
  const [regex, setRegex] = useState(true);
  const [caseSensitive, setCaseSensitive] = useState(true);
  const [wholeWord, setWholeWord] = useState(false);

  const res = useMemo(() => {
    try {
      return { ok: true as const, ...findReplace(text, query, replacement, { regex, caseSensitive, wholeWord }) };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : "Invalid pattern" };
    }
  }, [text, query, replacement, regex, caseSensitive, wholeWord]);

  return (
    <ToolCard title="Find & Replace">
      <FieldBlock label="Source text">
        <UI.TextArea value={text} onValueChange={setText} rows={5} style={uiStyles.textArea} />
      </FieldBlock>
      <FieldBlock label="Find">
        <UI.Input value={query} onValueChange={setQuery} placeholder="Search..." style={uiStyles.input} />
      </FieldBlock>
      <FieldBlock label="Replace with">
        <UI.Input value={replacement} onValueChange={setReplacement} placeholder="Replacement ($1, $&)..." style={uiStyles.input} />
      </FieldBlock>
      <div style={uiStyles.subCard}>
        <SwitchRow label="Regular expression" checked={regex} onChange={setRegex} />
        <SwitchRow label="Case sensitive" checked={caseSensitive} onChange={setCaseSensitive} />
        <SwitchRow label="Whole word" checked={wholeWord} onChange={setWholeWord} />
      </div>
      {!res.ok ? (
        <ErrorBanner message={res.error} />
      ) : (
        <ResultBox label={`Output (${res.count} replacements)`} value={res.text} mono />
      )}
    </ToolCard>
  );
}

function LineNumbersMobile() {
  const [text, setText] = useState("alpha\nbeta\n\ngamma\ndelta");
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [start, setStart] = useState(1);
  const [sep, setSep] = useState(". ");
  const [pad, setPad] = useState(true);
  const [skipEmpty, setSkipEmpty] = useState(false);

  const out = useMemo(
    () => (mode === "add" ? addLineNumbers(text, { start, separator: sep, pad, skipEmpty }) : removeLineNumbers(text)),
    [text, mode, start, sep, pad, skipEmpty],
  );

  return (
    <ToolCard title="Line Numbers">
      <SegmentedChips
        options={[
          { id: "add", label: "Add numbers" },
          { id: "remove", label: "Strip numbers" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <UI.TextArea value={text} onValueChange={setText} rows={5} style={uiStyles.textArea} />
      {mode === "add" && (
        <div style={uiStyles.subCard}>
          <FieldBlock label="Start at">
            <UI.Input
              value={String(start)}
              onValueChange={(v) => setStart(Math.max(0, Number(v) || 0))}
              inputMode="numeric"
              style={uiStyles.input}
            />
          </FieldBlock>
          <SegmentedChips
            options={[
              { id: ". ", label: "1. " },
              { id: ": ", label: "1: " },
              { id: " | ", label: "1 | " },
              { id: "\t", label: "Tab" },
            ]}
            value={sep}
            onChange={setSep}
          />
          <SwitchRow label="Right-align numbers" checked={pad} onChange={setPad} />
          <SwitchRow label="Skip blank lines" checked={skipEmpty} onChange={setSkipEmpty} />
        </div>
      )}
      <ResultBox label="Result" value={out} mono />
    </ToolCard>
  );
}

function WhitespaceMobile() {
  const [text, setText] = useState("Hello\u200B world\u00A0!\tTrailing   \nSecond\u200D line");
  const findings = useMemo(() => countInvisibles(text), [text]);
  const trailing = useMemo(() => trailingWhitespaceLines(text), [text]);
  const cleaned = useMemo(() => cleanInvisibles(text), [text]);
  const visualized = useMemo(
    () =>
      [...text]
        .map((ch) => {
          const cp = ch.codePointAt(0);
          const info = invisibleInfo(cp);
          return info ? info.symbol : ch;
        })
        .join(""),
    [text],
  );

  return (
    <ToolCard title="Whitespace & Hidden Char Inspector">
      <UI.TextArea value={text} onValueChange={setText} rows={4} style={uiStyles.textArea} />
      <StatGrid
        items={[
          { label: "Suspicious chars", value: findings.filter((f) => f.char.suspicious).reduce((a, b) => a + b.count, 0) },
          { label: "Trailing ws lines", value: trailing },
        ]}
      />
      {findings.length > 0 && (
        <div style={uiStyles.subCard}>
          <span style={uiStyles.label}>Detected invisible characters</span>
          {findings.map((f) => (
            <div key={f.char.code} style={uiStyles.between}>
              <span style={uiStyles.body}>
                {f.char.symbol} {f.char.name} (U+{f.char.code.toString(16).toUpperCase().padStart(4, "0")})
              </span>
              <span style={uiStyles.mono}>×{f.count}</span>
            </div>
          ))}
        </div>
      )}
      <ResultBox label="Visualized markers" value={visualized} mono />
      <ResultBox label="Cleaned text (suspicious removed)" value={cleaned} />
    </ToolCard>
  );
}

function MarkdownToolsMobile({ slug }: { slug: string }) {
  const initialMode =
    slug === "html-to-markdown"
      ? "from-html"
      : slug === "markdown-toc"
        ? "toc"
        : slug === "markdown-link-extractor"
          ? "links"
          : slug === "markdown-to-html"
            ? "to-html"
            : slug === "markdown-table-generator"
              ? "table"
              : "preview";

  const [mode, setMode] = useState<"preview" | "to-html" | "from-html" | "toc" | "links" | "table">(initialMode);
  const [input, setInput] = useState(
    initialMode === "from-html"
      ? "<h1>Release Notes</h1><p>Works <strong>100% offline</strong> with <a href='https://example.org'>links</a>.</p><ul><li>Fast native UI</li><li>Zero browser redirects</li></ul>"
      : "# Everything Kit\n\nLocal **offline** tools on Android.\n\n## Features\n- Text & markdown\n- PDF & image utilities\n\nSee [Reference](https://example.org/ref).",
  );
  const [cols, setCols] = useState(3);
  const [rows, setRows] = useState(3);

  const output = useMemo(() => {
    if (mode === "to-html") return marked.parse(input, { async: false }) as string;
    if (mode === "from-html") return htmlToMarkdownSimple(input);
    if (mode === "toc") return buildMarkdownToc(input) || "(No headings found)";
    if (mode === "links") return extractMarkdownLinks(input) || "(No links found)";
    if (mode === "table") {
      const header = `| ${Array.from({ length: cols }, (_, c) => `Col ${c + 1}`).join(" | ")} |`;
      const sep = `| ${Array.from({ length: cols }, () => "---").join(" | ")} |`;
      const body = Array.from({ length: rows }, (_, r) => `| ${Array.from({ length: cols }, (__, c) => `R${r + 1}C${c + 1}`).join(" | ")} |`).join("\n");
      return `${header}\n${sep}\n${body}`;
    }
    return "";
  }, [input, mode, cols, rows]);

  const tokens = useMemo(() => (mode === "preview" ? marked.lexer(input) : []), [input, mode]);

  return (
    <ToolCard title="Markdown Toolkit">
      <SegmentedChips
        options={[
          { id: "preview", label: "Preview" },
          { id: "to-html", label: "MD → HTML" },
          { id: "from-html", label: "HTML → MD" },
          { id: "toc", label: "TOC" },
          { id: "links", label: "Links" },
          { id: "table", label: "Table Gen" },
        ]}
        value={mode}
        onChange={setMode}
      />
      {mode === "table" ? (
        <div style={uiStyles.subCard}>
          <SliderRow label="Columns" value={cols} min={1} max={8} onChange={setCols} />
          <SliderRow label="Data rows" value={rows} min={1} max={15} onChange={setRows} />
          <ResultBox label="Markdown table" value={output} mono />
        </div>
      ) : (
        <>
          <FieldBlock label={mode === "from-html" ? "HTML input" : "Markdown source"}>
            <UI.TextArea value={input} onValueChange={setInput} rows={6} style={uiStyles.textArea} />
          </FieldBlock>
          {mode === "preview" ? (
            <div style={uiStyles.subCard}>
              <span style={uiStyles.label}>Rendered preview</span>
              {tokens.map((tok, idx) => {
                if (tok.type === "heading") {
                  const depth = "depth" in tok ? Number(tok.depth) : 1;
                  const text = "text" in tok ? String(tok.text) : "";
                  return (
                    <span
                      key={idx}
                      style={{
                        fontSize: Math.max(14, 24 - depth * 2),
                        fontWeight: "700",
                        color: uiPalette.text,
                      }}
                    >
                      {text}
                    </span>
                  );
                }
                if (tok.type === "code") {
                  const raw = "text" in tok ? String(tok.text) : "";
                  const lang = "lang" in tok && tok.lang ? String(tok.lang) : "text";
                  return <UI.Code key={idx} code={raw} language={lang} showLineNumbers />;
                }
                if (tok.type === "list" && "items" in tok && Array.isArray(tok.items)) {
                  return (
                    <div key={idx} style={{ display: "flex", flexDirection: "column", gap: 3, paddingLeft: 8 }}>
                      {tok.items.map((item: { text?: string }, j: number) => (
                        <span key={j} style={uiStyles.body}>
                          • {String(item.text ?? "")}
                        </span>
                      ))}
                    </div>
                  );
                }
                if (tok.type === "space") return null;
                const fallback = "text" in tok ? String(tok.text) : tok.raw;
                return (
                  <p key={idx} style={uiStyles.body}>
                    {fallback}
                  </p>
                );
              })}
              <CopyShareBar text={input} />
            </div>
          ) : (
            <ResultBox label="Output" value={output} mono />
          )}
        </>
      )}
    </ToolCard>
  );
}

function DiffCheckerMobile({ slug }: { slug: string }) {
  const [left, setLeft] = useState("const version = 1;\nconst mode = 'web';\nconst offline = false;");
  const [right, setRight] = useState("const version = 2;\nconst mode = 'android';\nconst offline = true;");
  const [jsonMode, setJsonMode] = useState(slug === "json-diff");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const diff = useMemo(
    () => computeDiff(left, right, jsonMode, { ignoreWhitespace, ignoreCase, foldThreshold: 20, context: 3 }),
    [left, right, jsonMode, ignoreWhitespace, ignoreCase],
  );

  return (
    <ToolCard title={jsonMode ? "JSON Diff" : "Text Diff Checker"}>
      <FieldBlock label="Original">
        <UI.TextArea value={left} onValueChange={setLeft} rows={4} style={uiStyles.textArea} />
      </FieldBlock>
      <FieldBlock label="Modified">
        <UI.TextArea value={right} onValueChange={setRight} rows={4} style={uiStyles.textArea} />
      </FieldBlock>
      <div style={uiStyles.subCard}>
        <SwitchRow label="Canonical JSON diff" checked={jsonMode} onChange={setJsonMode} />
        <SwitchRow label="Ignore whitespace" checked={ignoreWhitespace} onChange={setIgnoreWhitespace} />
        <SwitchRow label="Ignore case" checked={ignoreCase} onChange={setIgnoreCase} />
      </div>
      {!diff.ok ? (
        <ErrorBanner message={`Invalid JSON on ${diff.side} side.`} />
      ) : (
        <>
          <StatGrid
            items={[
              { label: "Additions", value: `+${diff.result.additions}` },
              { label: "Deletions", value: `-${diff.result.deletions}` },
              { label: "Unchanged", value: diff.result.unchanged },
            ]}
          />
          <UI.Diff patch={diff.patch} layout="stacked" showLineNumbers />
          <ResultBox label="Unified Patch" value={diff.patch} mono />
        </>
      )}
    </ToolCard>
  );
}

function SocialTextMobile({ slug }: { slug: string }) {
  const initialMode =
    slug === "caption-formatter" || slug === "line-break-formatter"
      ? "caption"
      : slug === "hashtag-formatter"
        ? "hashtags"
        : slug === "thread-splitter"
          ? "thread"
          : "counter";
  const [mode, setMode] = useState<"counter" | "caption" | "hashtags" | "thread">(initialMode);
  const [text, setText] = useState(
    "Launching local offline tools right inside our Android app.\n\nNo browser hops needed anymore!\n\n#AndroidDev #LocalFirst #OfflineTools",
  );
  const [threadLimit, setThreadLimit] = useState(280);
  const [hashtagStyle, setHashtagStyle] = useState<"camel" | "lower" | "keep">("camel");

  const captionOut = useMemo(
    () => formatCaption(text, { trimLines: true, collapseSpaces: true, keepBlankLines: true, hashtagsAtEnd: true, separator: "dots" }),
    [text],
  );
  const tagsOut = useMemo(() => formatHashtags(text, { style: hashtagStyle, sort: false, max: 30 }), [text, hashtagStyle]);
  const threadPosts = useMemo(() => {
    const words = text.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    let cur = "";
    for (const w of words) {
      const next = cur ? `${cur} ${w}` : w;
      if (next.length + 7 > threadLimit && cur) {
        chunks.push(cur);
        cur = w;
      } else {
        cur = next;
      }
    }
    if (cur) chunks.push(cur);
    return chunks.map((c, i) => `${c} (${i + 1}/${chunks.length})`);
  }, [text, threadLimit]);

  return (
    <ToolCard title="Social Text Toolkit">
      <SegmentedChips
        options={[
          { id: "counter", label: "Limits" },
          { id: "caption", label: "Caption" },
          { id: "hashtags", label: "Hashtags" },
          { id: "thread", label: "Thread" },
        ]}
        value={mode}
        onChange={setMode}
      />
      <UI.TextArea value={text} onValueChange={setText} rows={5} style={uiStyles.textArea} />
      {mode === "counter" && (
        <div style={uiStyles.subCard}>
          {PLATFORM_LIMITS.slice(0, 10).map((p) => {
            const len = lengthFor(p, text);
            const over = len > p.limit;
            return (
              <div key={p.id} style={uiStyles.between}>
                <span style={uiStyles.body}>{p.label}</span>
                <span style={{ fontSize: 13, fontWeight: "600", color: over ? uiPalette.danger : uiPalette.accent }}>
                  {len} / {p.limit}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {mode === "caption" && <ResultBox label="Formatted caption (preserved line breaks)" value={captionOut} />}
      {mode === "hashtags" && (
        <>
          <SegmentedChips
            options={[
              { id: "camel", label: "#CamelCase" },
              { id: "lower", label: "#lowercase" },
              { id: "keep", label: "Keep case" },
            ]}
            value={hashtagStyle}
            onChange={setHashtagStyle}
          />
          <ResultBox label={`${tagsOut.tags.length} hashtags`} value={tagsOut.tags.join(" ")} />
        </>
      )}
      {mode === "thread" && (
        <>
          <SliderRow label="Characters per post" value={threadLimit} min={100} max={500} step={20} onChange={setThreadLimit} />
          <ResultBox label={`${threadPosts.length} thread posts`} value={threadPosts.join("\n\n---\n\n")} />
        </>
      )}
    </ToolCard>
  );
}

function AsciiBannerMobile() {
  const [text, setText] = useState("HELLO");
  const [font, setFont] = useState<string>("Standard");

  const ascii = useMemo(() => {
    try {
      ensureFigletFonts();
      return figlet.textSync(text || " ", { font: font as FontName });
    } catch {
      return text;
    }
  }, [text, font]);

  return (
    <ToolCard title="ASCII Text Banner">
      <FieldBlock label="Text">
        <UI.Input value={text} onValueChange={setText} placeholder="Type short text..." style={uiStyles.input} />
      </FieldBlock>
      <SegmentedChips
        options={Object.keys(FIGLET_FONTS).map((f) => ({ id: f, label: f }))}
        value={font}
        onChange={setFont}
      />
      <ResultBox label={`Font: ${font}`} value={ascii} mono />
    </ToolCard>
  );
}

function MiscTextMobile({ slug }: { slug: string }) {
  const [input, setInput] = useState("apple\nbanana\ncherry\ndate");
  const [inDelim, setInDelim] = useState<"newline" | "comma" | "space" | "semicolon">("newline");
  const [outDelim, setOutDelim] = useState<"newline" | "comma" | "comma-space" | "semicolon" | "pipe" | "bullets" | "numbered">("comma-space");
  const [natoDir, setNatoDir] = useState<"encode" | "decode">("encode");
  const [obfMode, setObfMode] = useState<ObfuscateMode>("rot13");
  const [loremCount, setLoremCount] = useState(3);
  const [loremUnit, setLoremUnit] = useState<"paragraphs" | "sentences" | "words">("paragraphs");
  const [maskEmail, setMaskEmail] = useState(true);
  const [maskPhone, setMaskPhone] = useState(true);
  const [maskIp, setMaskIp] = useState(true);
  const [customMask, setCustomMask] = useState("");

  if (slug === "lorem-ipsum" || slug === "lorem-ipsum-generator") {
    const out = generateLoremIpsum(loremCount, loremUnit);
    return (
      <ToolCard title="Lorem Ipsum Generator">
        <SegmentedChips
          options={[
            { id: "paragraphs", label: "Paragraphs" },
            { id: "sentences", label: "Sentences" },
            { id: "words", label: "Words" },
          ]}
          value={loremUnit}
          onChange={setLoremUnit}
        />
        <SliderRow label="Count" value={loremCount} min={1} max={loremUnit === "words" ? 150 : 20} onChange={setLoremCount} />
        <ResultBox label="Generated text" value={out} />
      </ToolCard>
    );
  }

  if (slug === "nato-alphabet" || slug === "text-to-nato-alphabet") {
    const out = natoDir === "encode" ? textToNato(input) : natoToText(input);
    return (
      <ToolCard title="NATO Phonetic Alphabet">
        <SegmentedChips
          options={[
            { id: "encode", label: "Text → NATO" },
            { id: "decode", label: "NATO → Text" },
          ]}
          value={natoDir}
          onChange={setNatoDir}
        />
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
        <ResultBox label="Output" value={out} />
      </ToolCard>
    );
  }

  if (slug === "string-obfuscator" || slug === "text-reverser") {
    const activeMode: ObfuscateMode = slug === "text-reverser" ? "reverse" : obfMode;
    const out = obfuscateText(input, activeMode);
    return (
      <ToolCard title={slug === "text-reverser" ? "Text Reverser" : "String Obfuscator"}>
        <SegmentedChips
          options={[
            { id: "rot13", label: "ROT13" },
            { id: "rot47", label: "ROT47" },
            { id: "reverse", label: "Reverse" },
            { id: "leet", label: "L33t" },
            { id: "zero-width", label: "ZWJ Split" },
          ]}
          value={activeMode}
          onChange={setObfMode}
        />
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
        <ResultBox label="Output" value={out} mono />
      </ToolCard>
    );
  }

  if (slug === "numeronym" || slug === "numeronym-generator") {
    return (
      <ToolCard title="Numeronym Generator (i18n / k8s)">
        <FieldBlock label="Words">
          <UI.TextArea value={input} onValueChange={setInput} rows={3} placeholder="internationalization\nkubernetes" style={uiStyles.textArea} />
        </FieldBlock>
        <ResultBox label="Numeronyms" value={makeNumeronym(input)} mono />
      </ToolCard>
    );
  }

  if (slug === "text-redactor") {
    const res = redactText(input, { emails: maskEmail, phones: maskPhone, ips: maskIp, urls: true, cards: true, custom: customMask });
    return (
      <ToolCard title="Text Redactor">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} placeholder="Paste text containing emails, phones, IPs..." style={uiStyles.textArea} />
        <div style={uiStyles.subCard}>
          <SwitchRow label="Redact emails" checked={maskEmail} onChange={setMaskEmail} />
          <SwitchRow label="Redact phone numbers" checked={maskPhone} onChange={setMaskPhone} />
          <SwitchRow label="Redact IPv4 addresses" checked={maskIp} onChange={setMaskIp} />
          <FieldBlock label="Custom regex (optional)">
            <UI.Input value={customMask} onValueChange={setCustomMask} placeholder="e.g. secret-\w+" style={uiStyles.input} />
          </FieldBlock>
        </div>
        <ResultBox label={`Redacted (${res.count} hidden)`} value={res.output} />
      </ToolCard>
    );
  }

  if (slug === "duplicate-word-finder" || slug === "repeated-phrase-finder") {
    const res = findRepeatedWords(input);
    return (
      <ToolCard title="Repeated Word Finder">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} placeholder="Paste text to check repeated words..." style={uiStyles.textArea} />
        <ResultBox
          label="Consecutive & Frequent words"
          value={
            `Consecutive duplicates:\n` +
            (res.consecutive.length ? res.consecutive.map((c) => `Line ${c.line}: "${c.word} ${c.word}"`).join("\n") : "None") +
            `\n\nMost repeated:\n` +
            res.frequent.slice(0, 20).map((f) => `${f.word}: ×${f.count}`).join("\n")
          }
          mono
        />
      </ToolCard>
    );
  }

  return (
    <ToolCard title="List Delimiter Converter">
      <FieldBlock label="Items">
        <UI.TextArea value={input} onValueChange={setInput} rows={4} style={uiStyles.textArea} />
      </FieldBlock>
      <FieldBlock label="Input separator">
        <SegmentedChips
          options={[
            { id: "newline", label: "Newline" },
            { id: "comma", label: "Comma" },
            { id: "space", label: "Space" },
            { id: "semicolon", label: "Semicolon" },
          ]}
          value={inDelim}
          onChange={setInDelim}
        />
      </FieldBlock>
      <FieldBlock label="Output format">
        <SegmentedChips
          options={[
            { id: "newline", label: "Newline" },
            { id: "comma", label: "," },
            { id: "comma-space", label: ", " },
            { id: "semicolon", label: ";" },
            { id: "pipe", label: "|" },
            { id: "bullets", label: "Bullets" },
            { id: "numbered", label: "1. 2. 3." },
          ]}
          value={outDelim}
          onChange={setOutDelim}
        />
      </FieldBlock>
      <ResultBox label="Converted list" value={convertListFormat(input, inDelim, outDelim)} mono />
    </ToolCard>
  );
}

export const TEXT_TOOL_SLUGS = new Set([
  "word-counter",
  "character-counter",
  "reading-time",
  "sentence-counter",
  "paragraph-counter",
  "line-counter",
  "text-analyzer",
  "text-statistics",
  ...Object.keys(CASE_PRESET_MAP),
  "slug-generator",
  ...Object.keys(FANCY_PRESET_MAP),
  "fancy-to-plain-text",
  ...Object.keys(CLEAN_PRESET_MAP),
  "extract-emails",
  "extract-urls",
  "duplicate-remover",
  "line-numbers",
  "find-and-replace",
  "find-replace",
  "whitespace-visualizer",
  "duplicate-word-finder",
  "repeated-phrase-finder",
  "text-redactor",
  "lorem-ipsum",
  "lorem-ipsum-generator",
  "nato-alphabet",
  "text-to-nato-alphabet",
  "string-obfuscator",
  "text-reverser",
  "numeronym",
  "numeronym-generator",
  "list-converter",
  "ascii-text-drawer",
  "markdown-editor",
  "markdown-preview",
  "markdown-to-html",
  "html-to-markdown",
  "markdown-toc",
  "markdown-link-extractor",
  "markdown-formatter",
  "markdown-table-generator",
  "diff-checker",
  "text-diff",
  "markdown-diff",
  "json-diff",
  "code-diff",
  "side-by-side-diff",
  "social-character-counter",
  "caption-formatter",
  "line-break-formatter",
  "hashtag-formatter",
  "thread-splitter",
]);

export function TextToolsMobile({ slug }: { slug: string }) {
  if (
    slug === "word-counter" ||
    slug === "character-counter" ||
    slug === "reading-time" ||
    slug === "sentence-counter" ||
    slug === "paragraph-counter" ||
    slug === "line-counter" ||
    slug === "text-analyzer" ||
    slug === "text-statistics"
  ) {
    return <WordAnalyzerMobile />;
  }
  if (slug in CASE_PRESET_MAP || slug === "slug-generator") return <CaseConverterMobile slug={slug} />;
  if (slug in FANCY_PRESET_MAP || slug === "fancy-to-plain-text") return <FancyTextMobile slug={slug} />;
  if (slug in CLEAN_PRESET_MAP || slug === "extract-emails" || slug === "extract-urls" || slug === "duplicate-remover") {
    return <CleanerExtractorMobile slug={slug} />;
  }
  if (slug === "find-and-replace" || slug === "find-replace") return <FindReplaceMobile />;
  if (slug === "line-numbers") return <LineNumbersMobile />;
  if (slug === "whitespace-visualizer") return <WhitespaceMobile />;
  if (slug === "ascii-text-drawer") return <AsciiBannerMobile />;
  if (slug.startsWith("markdown-") || slug === "html-to-markdown") return <MarkdownToolsMobile slug={slug} />;
  if (slug.endsWith("-diff") || slug === "diff-checker") return <DiffCheckerMobile slug={slug} />;
  if (
    slug === "social-character-counter" ||
    slug === "caption-formatter" ||
    slug === "line-break-formatter" ||
    slug === "hashtag-formatter" ||
    slug === "thread-splitter"
  ) {
    return <SocialTextMobile slug={slug} />;
  }
  return <MiscTextMobile slug={slug} />;
}
