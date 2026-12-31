"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Play, RotateCcw, Terminal, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, ToolViewport, useToolStatus } from "@/components/tool/kit/chrome";
import { CodeEditor } from "@/components/tool/kit/code-editor";
import { readTextFile } from "@/components/tool/kit/files";
import { useDebounced } from "@/components/tool/kit/hooks";
import { Tabs } from "@/components/tool/kit/tabs";
import { presetString, type ToolPreset } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type TabId = "html" | "css" | "js";

interface ConsoleEntry {
  id: number;
  level: "log" | "info" | "warn" | "error";
  text: string;
}

const DEFAULT_HTML = `<article class="card">
  <span class="badge">Live CSS</span>
  <h1>Interactive Card</h1>
  <p>Edit the CSS, HTML or JS and watch it update live.</p>
  <button id="countBtn" type="button">Clicked <span id="num">0</span> times</button>
</article>`;

const DEFAULT_CSS = `:root {
  color-scheme: light;
}
body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  background: #f5f3ec;
  font-family: system-ui, -apple-system, sans-serif;
  color: #111;
}
.card {
  width: min(340px, 90vw);
  padding: 24px;
  border: 2px solid #111;
  border-radius: 12px;
  background: #fff;
  box-shadow: 5px 5px 0 #111;
}
.badge {
  display: inline-block;
  padding: 3px 8px;
  border: 1.5px solid #111;
  border-radius: 6px;
  background: #ffd84d;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
}
h1 { margin: 12px 0 6px; font-size: 20px; }
p { margin: 0 0 16px; color: #444; font-size: 14px; line-height: 1.5; }
button {
  width: 100%;
  padding: 10px 14px;
  border: 2px solid #111;
  border-radius: 8px;
  background: #111;
  color: #fff;
  font-weight: 700;
  cursor: pointer;
}
button:hover { background: #262626; }`;

const DEFAULT_JS = `let clicks = 0;
const btn = document.getElementById("countBtn");
const num = document.getElementById("num");
btn?.addEventListener("click", () => {
  clicks++;
  if (num) num.textContent = String(clicks);
  console.log("Clicked:", clicks);
});
console.info("Playground ready");`;

const DRAFT_KEY = "ek:draft:code-playground";

function buildSrcDoc(html: string, css: string, js: string): string {
  const safeJs = js.replace(/<\/script>/gi, "<\\/script>");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>${css}</style>
</head>
<body>
${html}
<script>
(function(){
  function fmt(v){
    if(v instanceof Error) return v.stack || (v.name + ": " + v.message);
    if(typeof v === "string") return v;
    if(v === null || typeof v !== "object") return String(v);
    try { return JSON.stringify(v); } catch(_) { return String(v); }
  }
  function send(level, args){
    try {
      parent.postMessage({ __playground: 1, level: level, text: Array.from(args).map(fmt).join(" ") }, "*");
    } catch(_) {}
  }
  ["log","info","warn","error"].forEach(function(lv){
    var orig = console[lv];
    console[lv] = function(){
      send(lv, arguments);
      if(orig) orig.apply(console, arguments);
    };
  });
  window.addEventListener("error", function(ev){
    send("error", [ev.message + (ev.lineno ? " (line " + ev.lineno + ")" : "")]);
  });
  window.addEventListener("unhandledrejection", function(ev){
    send("error", ["Unhandled rejection:", ev.reason]);
  });
})();
</script>
<script>
try {
${safeJs}
} catch (err) {
  console.error(err);
}
</script>
</body>
</html>`;
}

export default function CodePlayground({ preset }: { preset?: ToolPreset }) {
  const initialFocus = presetString(preset, "focus", ["html", "css", "js"]) ?? "css";

  const [tab, setTab] = useState<TabId>(initialFocus);
  const [html, setHtml] = useState(DEFAULT_HTML);
  const [css, setCss] = useState(DEFAULT_CSS);
  const [js, setJs] = useState(DEFAULT_JS);
  const [autoRun, setAutoRun] = useState(true);
  const [runNonce, setRunNonce] = useState(0);
  const [appliedDoc, setAppliedDoc] = useState(() =>
    buildSrcDoc(DEFAULT_HTML, DEFAULT_CSS, DEFAULT_JS)
  );
  const [logs, setLogs] = useState<ConsoleEntry[]>([]);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const hydratedRef = useRef(false);
  const logSeqRef = useRef(0);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<{ html: string; css: string; js: string }>;
        if (typeof parsed.html === "string") setHtml(parsed.html);
        if (typeof parsed.css === "string") setCss(parsed.css);
        if (typeof parsed.js === "string") setJs(parsed.js);
      }
    } catch {
      // ignore storage failure
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!hydratedRef.current) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ html, css, js }));
    } catch {
      // ignore storage quota errors
    }
  }, [html, css, js]);

  const debounced = useDebounced(`${html}\0${css}\0${js}`, 280);

  useEffect(() => {
    if (!autoRun) return;
    setLogs([]);
    setAppliedDoc(buildSrcDoc(html, css, js));
  }, [debounced, autoRun]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.data?.__playground !== 1) return;
      if (iframeRef.current && e.source !== iframeRef.current.contentWindow) return;
      setLogs((prev) => [
        ...prev.slice(-99),
        {
          id: ++logSeqRef.current,
          level: e.data.level || "log",
          text: String(e.data.text ?? ""),
        },
      ]);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const runNow = useCallback(() => {
    setLogs([]);
    setRunNonce((n) => n + 1);
    setAppliedDoc(buildSrcDoc(html, css, js));
  }, [html, css, js]);

  const reset = () => {
    setHtml(DEFAULT_HTML);
    setCss(DEFAULT_CSS);
    setJs(DEFAULT_JS);
    setLogs([]);
    setRunNonce((n) => n + 1);
    setAppliedDoc(buildSrcDoc(DEFAULT_HTML, DEFAULT_CSS, DEFAULT_JS));
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
  };

  useIncomingFiles(async (files) => {
    const f = files[0];
    if (!f) return;
    const text = await readTextFile(f);
    if (text === null) return;
    if (/\.css$/i.test(f.name)) {
      setCss(text);
      setTab("css");
    } else if (/\.js$/i.test(f.name)) {
      setJs(text);
      setTab("js");
    } else {
      setHtml(text);
      setTab("html");
    }
  });

  const errorCount = logs.filter((l) => l.level === "error").length;

  useToolStatus(
    errorCount > 0
      ? { text: `${errorCount} runtime error${errorCount === 1 ? "" : "s"} in sandbox`, tone: "error" }
      : "Preview runs in a sandbox with no network or storage access"
  );

  return (
    <>
      <ToolActions>
        <Checkbox checked={autoRun} onChange={setAutoRun} label="Auto-run" />
        <Button variant="ghost" icon={RotateCcw} onClick={reset}>
          Reset
        </Button>
        <Button variant="primary" icon={Play} onClick={runNow}>
          Run
        </Button>
      </ToolActions>

      <ToolViewport className="grid gap-3 p-3 md:p-4 lg:grid-cols-2">
        <section className="card-flat flex min-h-[300px] flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-border bg-surface px-3">
            <Tabs
              label="Code language"
              value={tab}
              onChange={setTab}
              items={[
                { value: "css", label: "CSS" },
                { value: "html", label: "HTML" },
                { value: "js", label: "JavaScript" },
              ]}
            />
            <span className="font-mono text-[11px] font-semibold text-muted uppercase">{tab}</span>
          </div>
          <CodeEditor
            label={`${tab.toUpperCase()} editor`}
            value={tab === "css" ? css : tab === "html" ? html : js}
            language={tab}
            onChange={(val) => {
              if (tab === "css") setCss(val);
              else if (tab === "html") setHtml(val);
              else setJs(val);
            }}
            className="min-h-0 flex-1"
          />
        </section>

        <section className="flex min-h-[300px] flex-col gap-3">
          <div className="card-flat flex min-h-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
              <span className="label">Live Preview</span>
              <span className="font-mono text-[11px] text-muted">sandbox=&quot;allow-scripts&quot;</span>
            </header>
            <iframe
              key={runNonce}
              ref={iframeRef}
              title="Live HTML/CSS/JS preview"
              sandbox="allow-scripts allow-modals"
              srcDoc={appliedDoc}
              className="min-h-0 w-full flex-1 bg-white"
            />
          </div>

          <div className="card-flat flex h-44 shrink-0 flex-col overflow-hidden">
            <header className="flex h-9 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
              <span className="flex items-center gap-1.5 label">
                <Terminal className="size-3.5" strokeWidth={2.5} aria-hidden />
                Console ({logs.length})
              </span>
              <IconButton
                icon={Trash2}
                label="Clear console"
                size="xs"
                onClick={() => setLogs([])}
              />
            </header>
            <div className="flex-1 overflow-auto bg-inset p-2 font-mono text-xs">
              {logs.length === 0 ? (
                <p className="px-1 py-0.5 text-disabled">Console output appears here…</p>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`border-b border-subtle px-1 py-1 last:border-b-0 ${
                      entry.level === "error"
                        ? "bg-danger-muted text-danger"
                        : entry.level === "warn"
                          ? "bg-k-yellow/20 text-primary"
                          : entry.level === "info"
                            ? "text-secondary"
                            : "text-primary"
                    }`}
                  >
                    <span className="mr-2 font-bold uppercase opacity-70">[{entry.level}]</span>
                    <span className="break-all whitespace-pre-wrap">{entry.text}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </section>
      </ToolViewport>
    </>
  );
}
