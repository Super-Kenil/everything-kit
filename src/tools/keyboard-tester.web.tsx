"use client";

import { useEffect, useState } from "react";
import { Kbd } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, MiniTable } from "@/components/tool/kit/display";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";

interface KeyRecord {
  key: string;
  code: string;
  keyCode: number;
  location: number;
  mods: string[];
  repeat: boolean;
  t: number;
}

const LOCATIONS = ["Standard", "Left", "Right", "Numpad"];
const APP_SHORTCUTS: Array<[string, string]> = [
  ["mod+k", "Search everything"],
  ["mod+o", "Open a file"],
  ["mod+v", "Paste a file or text"],
  ["mod+s", "Save / export (in tools that support it)"],
  ["mod+z", "Undo"],
  ["mod+shift+z", "Redo"],
  ["mod+e", "Export (Photo Editor, Screenshot Studio)"],
  ["?", "Show keyboard shortcuts"],
  ["esc", "Close dialogs, clear selection"],
  ["v / c / t / r / o / a / l / b / e", "Photo Editor tools"],
  ["r / shift+r", "Rotate selected PDF pages"],
  ["alt+left / alt+right", "Move selected PDF pages"],
];

export default function KeyboardTesterTool() {
  const [last, setLast] = useState<KeyRecord | null>(null);
  const [history, setHistory] = useState<KeyRecord[]>([]);
  const [held, setHeld] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.key === "Tab" || e.key === "Escape" || (e.metaKey && ["k", "w", "t", "r", "q"].includes(e.key.toLowerCase())))) {
        e.preventDefault();
      }
      const record: KeyRecord = {
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        location: e.location,
        mods: [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean) as string[],
        repeat: e.repeat,
        t: performance.now(),
      };
      setLast(record);
      setHeld((prev) => new Set(prev).add(e.code));
      if (!e.repeat) setHistory((prev) => [record, ...prev].slice(0, 20));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      setHeld((prev) => {
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };

    const onBlur = () => setHeld(new Set());

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useToolStatus(last ? `event.key = "${last.key}" · event.code = "${last.code}"` : "Press any key");

  const display = last ? (last.key === " " ? "Space" : last.key) : "Press a key";

  return (
    <ToolPage wide>
      <section className={cn("card flex flex-col items-center justify-center gap-3 p-10 text-center", last && "card-accent")} aria-live="polite">
        <span className="font-mono text-[64px] leading-none font-black break-all">{display}</span>
        {last && (
          <div className="flex flex-wrap justify-center gap-2">
            {last.mods.map((m) => (
              <Badge key={m} tone="accent">
                {m}
              </Badge>
            ))}
            {last.repeat && <Badge>repeating</Badge>}
          </div>
        )}
      </section>
      {last && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ["event.key", JSON.stringify(last.key)],
            ["event.code", JSON.stringify(last.code)],
            ["keyCode (legacy)", String(last.keyCode)],
            ["Location", LOCATIONS[last.location] ?? String(last.location)],
          ].map(([k, v]) => (
            <div key={k} className="card p-4">
              <span className="label">{k}</span>
              <p className="mt-1 font-mono text-[18px] font-bold break-all">{v}</p>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <h2 className="label mb-2">
            Recent keys{" "}
            {held.size > 0 && <span className="normal-case">· held: {[...held].join(" + ")}</span>}
          </h2>
          <MiniTable
            caption="Key log"
            columns={["key", "code", "modifiers"]}
            rows={history.map((item) => [
              <b key="k" className="font-mono">
                {item.key === " " ? "Space" : item.key}
              </b>,
              <span key="c" className="font-mono">
                {item.code}
              </span>,
              item.mods.join(" + ") || "-",
            ])}
            maxHeight={320}
          />
        </section>
        <section>
          <h2 className="label mb-2">Shortcuts in this app</h2>
          <MiniTable
            caption="App shortcuts"
            columns={["Keys", "Action"]}
            rows={APP_SHORTCUTS.map(([combo, desc]) => [
              combo.includes("/") ? (
                <span key="k" className="font-mono text-xs">
                  {combo}
                </span>
              ) : (
                <Kbd key="k" combo={combo} />
              ),
              desc,
            ])}
            maxHeight={320}
          />
        </section>
      </div>
    </ToolPage>
  );
}
