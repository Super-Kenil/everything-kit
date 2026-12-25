"use client";

import { useMemo, useState } from "react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Button } from "@/components/ui/button";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";

interface ModeState {
  bits: [boolean[], boolean[], boolean[]];
  setuid: boolean;
  setgid: boolean;
  sticky: boolean;
}

function parseOctal(raw: string): ModeState {
  const clean = raw.trim().replace(/^0o?/i, (m) => (raw.trim().length > 3 ? "" : m));
  if (!/^[0-7]{1,4}$/.test(clean)) throw new Error("Use 3 or 4 octal digits, e.g. 755 or 4755.");
  const num = parseInt(clean, 8);
  return {
    bits: [6, 3, 0].map((shift) => [Boolean((num >> (shift + 2)) & 1), Boolean((num >> (shift + 1)) & 1), Boolean((num >> shift) & 1)]) as ModeState["bits"],
    setuid: Boolean(num & 0o4000),
    setgid: Boolean(num & 0o2000),
    sticky: Boolean(num & 0o1000),
  };
}

function parseSymbolicString(raw: string): ModeState {
  const clean = raw.trim().replace(/^[-dlcbps](?=[-r][-w])/, "");
  if (!/^([-r][-w][-xsS]){2}[-r][-w][-xtT]$/.test(clean)) {
    throw new Error("Use 9 characters like rwxr-xr-x (s/S/t/T allowed).");
  }
  const next: ModeState = {
    bits: [
      [false, false, false],
      [false, false, false],
      [false, false, false],
    ],
    setuid: false,
    setgid: false,
    sticky: false,
  };
  for (let idx = 0; idx < 3; idx++) {
    const [r, w, x] = clean.slice(3 * idx, 3 * idx + 3);
    next.bits[idx] = [r === "r", w === "w", /[xst]/.test(x)];
    if (/[sS]/.test(x)) {
      if (idx === 0) next.setuid = true;
      else next.setgid = true;
    }
    if (/[tT]/.test(x)) next.sticky = true;
  }
  return next;
}

function formatOctal(m: ModeState): string {
  const base = m.bits.map(([r, w, x]) => 4 * +r + 2 * +w + +x).join("");
  const special = 4 * +m.setuid + 2 * +m.setgid + +m.sticky;
  return special ? `${special}${base}` : base;
}

function formatSymbolic(m: ModeState): string {
  return m.bits
    .map(([r, w, x], idx) => {
      const sp = idx === 0 ? m.setuid : idx === 1 ? m.setgid : m.sticky;
      const execChar = sp ? (idx === 2 ? (x ? "t" : "T") : x ? "s" : "S") : x ? "x" : "-";
      return `${r ? "r" : "-"}${w ? "w" : "-"}${execChar}`;
    })
    .join("");
}

function applyExpression(m: ModeState, expr: string, isDir = false): ModeState {
  const out: ModeState = { ...m, bits: [m.bits[0].slice(), m.bits[1].slice(), m.bits[2].slice()] };
  for (const part of expr
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const match = part.match(/^([ugoa]*)([-+=])([rwxXst]*)$/);
    if (!match) throw new Error(`“${part}” isn't a chmod expression (e.g. u+x, go-w, a=r).`);
    const who = (match[1] || "a").replace(/a/g, "ugo");
    const op = match[2];
    const flags = match[3];
    const anyExec = out.bits.some((row) => row[2]);
    for (const target of new Set(who)) {
      const row = "ugo".indexOf(target);
      const mask = [flags.includes("r"), flags.includes("w"), flags.includes("x") || (flags.includes("X") && (isDir || anyExec))];
      if (op === "=") {
        out.bits[row] = mask;
      } else {
        mask.forEach((bit, col) => {
          if (bit) out.bits[row][col] = op === "+";
        });
      }
      const enabled = op !== "-";
      if (flags.includes("s")) {
        if (row === 0) out.setuid = enabled;
        if (row === 1) out.setgid = enabled;
      } else if (op === "=") {
        if (row === 0) out.setuid = false;
        if (row === 1) out.setgid = false;
      }
      if (flags.includes("t")) out.sticky = enabled;
    }
  }
  return out;
}

const GROUPS = ["Owner", "Group", "Others"] as const;
const PERMS = ["Read", "Write", "Execute"] as const;
const CHMOD_PRESETS: Array<[string, string]> = [
  ["644", "Files"],
  ["755", "Scripts & folders"],
  ["600", "Private keys"],
  ["700", "Private folders"],
  ["775", "Shared folders"],
  ["1777", "/tmp"],
];

export default function ChmodCalculatorTool() {
  const [mode, setMode] = useState<ModeState>(() => parseOctal("755"));
  const [octalText, setOctalText] = useState("755");
  const [symText, setSymText] = useState("rwxr-xr-x");
  const [expr, setExpr] = useState("u+x,go-w");
  const [umaskText, setUmaskText] = useState("022");
  const [filePath, setFilePath] = useState("file");
  const [error, setError] = useState<string | null>(null);

  const commitMode = (next: ModeState) => {
    setMode(next);
    setOctalText(formatOctal(next));
    setSymText(formatSymbolic(next));
    setError(null);
  };

  const tryCommit = (fn: () => ModeState) => {
    try {
      commitMode(fn());
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const exprResult = useMemo(() => {
    try {
      return { mode: applyExpression(mode, expr), error: null as string | null };
    } catch (err) {
      return { mode: null, error: (err as Error).message };
    }
  }, [mode, expr]);

  const umaskResult = useMemo(() => {
    try {
      if (!/^0?[0-7]{3}$/.test(umaskText.trim())) throw new Error("A umask is 3 octal digits, e.g. 022.");
      const val = parseInt(umaskText, 8);
      return {
        file: (0o666 & ~val).toString(8).padStart(3, "0"),
        dir: (0o777 & ~val).toString(8).padStart(3, "0"),
      };
    } catch {
      return null;
    }
  }, [umaskText]);

  const oct = formatOctal(mode);
  const sym = formatSymbolic(mode);
  const command = `chmod ${oct} ${filePath || "file"}`;

  useToolStatus(error ? { text: error, tone: "error" } : `${oct} · ${sym}`);

  const summaryItems = mode.bits.map(([r, w, x], idx) => {
    const allowed = [r && "read", w && "write", x && "execute"].filter(Boolean);
    return `${GROUPS[idx]} can ${allowed.length ? allowed.join(", ") : "do nothing"}`;
  });
  if (mode.setuid) summaryItems.push("Runs with the owner's privileges (setuid)");
  if (mode.setgid) summaryItems.push("Runs with the group's privileges / new files inherit the group (setgid)");
  if (mode.sticky) summaryItems.push("Only owners can delete their files in this directory (sticky)");

  return (
    <ToolPage>
      <section className="card overflow-x-auto p-4">
        <table className="w-full min-w-[300px] text-sm">
          <thead>
            <tr>
              <th className="w-16 sm:w-24" />
              {PERMS.map((perm) => (
                <th key={perm} className="label pb-2 text-center">
                  {perm}
                </th>
              ))}
              <th className="label pb-2 text-center">Octal</th>
            </tr>
          </thead>
          <tbody>
            {GROUPS.map((group, row) => (
              <tr key={group} className="border-t-2 border-[var(--line-soft)]">
                <th scope="row" className="py-2 text-left font-bold">
                  {group}
                </th>
                {PERMS.map((perm, col) => (
                  <td key={perm} className="text-center">
                    <Checkbox
                      aria-label={`${group} ${perm}`}
                      checked={mode.bits[row][col]}
                      onChange={(checked) =>
                        commitMode({
                          ...mode,
                          bits: mode.bits.map((r, ri) =>
                            ri === row ? r.map((v, ci) => (ci === col ? checked : v)) : r,
                          ) as ModeState["bits"],
                        })
                      }
                    />
                  </td>
                ))}
                <td className="text-center font-mono text-lg font-black">{oct.slice(-3)[row]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex flex-wrap gap-4 border-t-2 border-[var(--line-soft)] pt-3">
          <Checkbox label="setuid" checked={mode.setuid} onChange={(setuid) => commitMode({ ...mode, setuid })} />
          <Checkbox label="setgid" checked={mode.setgid} onChange={(setgid) => commitMode({ ...mode, setgid })} />
          <Checkbox label="sticky" checked={mode.sticky} onChange={(sticky) => commitMode({ ...mode, sticky })} />
        </div>
      </section>

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <Field label="Octal">
          {(id) => (
            <Input
              id={id}
              value={octalText}
              onChange={(e) => {
                setOctalText(e.target.value);
                tryCommit(() => parseOctal(e.target.value));
              }}
              className="font-mono text-lg"
              aria-invalid={!!error}
            />
          )}
        </Field>
        <Field label="Symbolic">
          {(id) => (
            <Input
              id={id}
              value={symText}
              onChange={(e) => {
                setSymText(e.target.value);
                tryCommit(() => parseSymbolicString(e.target.value));
              }}
              className="font-mono text-lg"
            />
          )}
        </Field>
        <ToggleGroup
          aria-label="Mode presets"
          className="flex-wrap sm:col-span-2"
          value={[oct]}
          onValueChange={(next) => {
            const code = next[0];
            if (code) commitMode(parseOctal(code));
          }}
        >
          {CHMOD_PRESETS.map(([code, desc]) => (
            <Toggle key={code} value={code} variant="solid" size="xs" className="rounded-full">
              {code} · {desc}
            </Toggle>
          ))}
        </ToggleGroup>
        {error && <p className="text-sm font-semibold text-danger sm:col-span-2">{error}</p>}
      </section>

      <section className="card flex flex-col gap-2 p-4">
        <ul className="text-sm">
          {summaryItems.map((line) => (
            <li key={line}>• {line}</li>
          ))}
        </ul>
        <div className="flex items-end gap-2">
          <Field label="File" className="flex-1">
            {(id) => <Input id={id} value={filePath} onChange={(e) => setFilePath(e.target.value)} className="font-mono" />}
          </Field>
          <code className="mb-2 font-mono text-sm font-bold">{command}</code>
          <CopyButton text={command} iconOnly label="Copy command" />
        </div>
      </section>

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Field label="Apply a chmod expression" hint="u, g, o, a with + - = and r w x X s t">
            {(id) => <Input id={id} value={expr} onChange={(e) => setExpr(e.target.value)} className="font-mono" />}
          </Field>
          {exprResult.mode ? (
            <p className="font-mono text-sm">
              {oct} → <b>{formatOctal(exprResult.mode)}</b> ({formatSymbolic(exprResult.mode)}){" "}
              <Button
                type="button"
                variant="link"
                size="xs"
                className="h-auto p-0 font-sans text-xs font-bold underline"
                onClick={() => exprResult.mode && commitMode(exprResult.mode)}
              >
                Use
              </Button>
            </p>
          ) : (
            <p className="text-sm font-semibold text-danger">{exprResult.error}</p>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <Field label="umask">
            {(id) => <Input id={id} value={umaskText} onChange={(e) => setUmaskText(e.target.value)} className="font-mono" />}
          </Field>
          {umaskResult ? (
            <p className="font-mono text-sm">
              New files {umaskResult.file} ({formatSymbolic(parseOctal(umaskResult.file))}) · folders {umaskResult.dir} (
              {formatSymbolic(parseOctal(umaskResult.dir))})
            </p>
          ) : (
            <p className="text-sm font-semibold text-danger">A umask is 3 octal digits, e.g. 022.</p>
          )}
        </div>
      </section>
    </ToolPage>
  );
}
