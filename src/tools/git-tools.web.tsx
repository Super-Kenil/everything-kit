"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { Checkbox } from "@/components/tool/kit/checkbox";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { presetString } from "@/lib/design/helpers";
import { downloadText } from "@/lib/files/helpers";

interface SemVer {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<string | number>;
  build: string[];
}

const SEMVER_RE =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

function parseSemver(raw: string): SemVer | null {
  const m = raw.trim().match(SEMVER_RE);
  if (!m) return null;
  return {
    major: +m[1],
    minor: +m[2],
    patch: +m[3],
    prerelease: m[4] ? m[4].split(".").map((p) => (/^\d+$/.test(p) ? +p : p)) : [],
    build: m[5] ? m[5].split(".") : [],
  };
}

const fmtSemver = (v: SemVer) =>
  `${v.major}.${v.minor}.${v.patch}${v.prerelease.length ? `-${v.prerelease.join(".")}` : ""}${v.build.length ? `+${v.build.join(".")}` : ""}`;

function cmpSemver(a: SemVer, b: SemVer): -1 | 0 | 1 {
  for (const k of ["major", "minor", "patch"] as const) {
    if (a[k] !== b[k]) return a[k] < b[k] ? -1 : 1;
  }
  if (!a.prerelease.length || !b.prerelease.length) {
    return a.prerelease.length === b.prerelease.length ? 0 : a.prerelease.length ? -1 : 1;
  }
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const x = a.prerelease[i];
    const y = b.prerelease[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x !== y) {
      if (typeof x === "number" && typeof y === "number") return x < y ? -1 : 1;
      if (typeof x === "number") return -1;
      if (typeof y === "number") return 1;
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

function cmpOp(v: SemVer, op: string, rhs: string): boolean {
  const parsed = parseSemver(rhs) ?? parseSemver(`${rhs}.0`.replace(/^(\d+\.\d+)\.0\.0$/, "$1.0")) ?? parseSemver(`${rhs}.0.0`);
  if (!parsed) return false;
  const c = cmpSemver(v, parsed);
  if (op === ">") return c > 0;
  if (op === ">=") return c >= 0;
  if (op === "<") return c < 0;
  if (op === "<=") return c <= 0;
  return c === 0;
}

function bumpSemver(
  v: SemVer,
  kind: "major" | "minor" | "patch" | "premajor" | "preminor" | "prepatch" | "prerelease",
  preId = "beta",
): SemVer {
  const base: SemVer = { ...v, prerelease: [], build: [] };
  switch (kind) {
    case "major":
      return v.prerelease.length && v.minor === 0 && v.patch === 0 ? base : { ...base, major: v.major + 1, minor: 0, patch: 0 };
    case "minor":
      return v.prerelease.length && v.patch === 0 ? base : { ...base, minor: v.minor + 1, patch: 0 };
    case "patch":
      return v.prerelease.length ? base : { ...base, patch: v.patch + 1 };
    case "premajor":
      return { ...base, major: v.major + 1, minor: 0, patch: 0, prerelease: [preId, 0] };
    case "preminor":
      return { ...base, minor: v.minor + 1, patch: 0, prerelease: [preId, 0] };
    case "prepatch":
      return { ...base, patch: v.patch + 1, prerelease: [preId, 0] };
    case "prerelease": {
      if (!v.prerelease.length) return { ...base, patch: v.patch + 1, prerelease: [preId, 0] };
      const nextPre = [...v.prerelease];
      const last = nextPre[nextPre.length - 1];
      if (typeof last === "number") nextPre[nextPre.length - 1] = last + 1;
      else nextPre.push(0);
      if (nextPre[0] !== preId && typeof nextPre[0] === "string") return { ...base, prerelease: [preId, 0] };
      return { ...base, prerelease: nextPre };
    }
  }
}

function satisfies(versionStr: string, rangeStr: string): boolean {
  const v = parseSemver(versionStr);
  if (!v) return false;
  return rangeStr.split("||").some((orPart) => {
    const clause = orPart.trim();
    if (
      v.prerelease.length &&
      !clause.split(/\s+/).some((tok) => {
        const t = parseSemver(tok.replace(/^(\^|~|>=|<=|>|<|=)/, ""));
        return Boolean(t && t.prerelease.length > 0 && t.major === v.major && t.minor === v.minor && t.patch === v.patch);
      })
    ) {
      return false;
    }
    if (!clause || clause === "*" || clause === "x") return !v.prerelease.length;
    const hyphen = clause.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hyphen) return cmpOp(v, ">=", hyphen[1]) && cmpOp(v, "<=", hyphen[2]);
    return clause.split(/\s+/).every((part) => {
      const m = part.match(/^(\^|~|>=|<=|>|<|=)?v?(.+)$/);
      if (!m) return false;
      const [, op = "", verRaw] = m;
      const segs = verRaw.split(/[.-]/)[0] !== undefined ? verRaw.split(".") : [];
      const isWild = (s?: string) => s === undefined || s === "x" || s === "X" || s === "*";
      if (isWild(segs[0])) return true;
      const maj = Number(segs[0]);
      const min = isWild(segs[1]) ? NaN : Number(segs[1]);
      const pat = isWild(segs[2]) ? NaN : Number(segs[2]?.split(/[-+]/)[0]);
      const floor = parseSemver(verRaw) ?? { major: maj, minor: min || 0, patch: pat || 0, prerelease: [], build: [] };
      if (op === "^") {
        const ceilStr =
          maj > 0 || Number.isNaN(min) ? `${maj + 1}.0.0` : min > 0 || Number.isNaN(pat) ? `0.${min + 1}.0` : `0.0.${pat + 1}`;
        const ceil = parseSemver(ceilStr)!;
        return cmpSemver(v, floor) >= 0 && cmpSemver(v, ceil) < 0;
      }
      if (op === "~" || Number.isNaN(min) || Number.isNaN(pat)) {
        const ceilStr = Number.isNaN(min) ? `${maj + 1}.0.0` : `${maj}.${min + 1}.0`;
        if (!op || op === "~" || op === "=") {
          const ceil = parseSemver(ceilStr)!;
          return cmpSemver(v, floor) >= 0 && cmpSemver(v, ceil) < 0;
        }
      }
      return cmpOp(v, op || "=", fmtSemver(floor));
    });
  });
}

const COMMIT_TYPES = [
  { value: "feat", label: "feat: a new feature", bump: "minor" },
  { value: "fix", label: "fix: a bug fix", bump: "patch" },
  { value: "docs", label: "docs: documentation only", bump: "none" },
  { value: "style", label: "style: formatting, no code change", bump: "none" },
  { value: "refactor", label: "refactor: neither fix nor feature", bump: "none" },
  { value: "perf", label: "perf: performance improvement", bump: "patch" },
  { value: "test", label: "test: adding or fixing tests", bump: "none" },
  { value: "build", label: "build: build system or dependencies", bump: "none" },
  { value: "ci", label: "ci: CI configuration", bump: "none" },
  { value: "chore", label: "chore: other maintenance", bump: "none" },
  { value: "revert", label: "revert: reverts a previous commit", bump: "patch" },
];

const GITIGNORE_TEMPLATES: Record<string, { label: string; lines: string[] }> = {
  node: { label: "Node.js", lines: ["node_modules/", "npm-debug.log*", "yarn-debug.log*", "yarn-error.log*", "pnpm-debug.log*", ".pnpm-store/", ".npm/", ".yarn/cache", ".eslintcache", "*.tsbuildinfo", "coverage/", ".env", ".env*.local", "dist/"] },
  nextjs: { label: "Next.js", lines: [".next/", "out/", "next-env.d.ts", ".vercel", "*.pem"] },
  react: { label: "React (Vite / CRA)", lines: ["build/", "dist/", "dist-ssr/", "*.local"] },
  python: { label: "Python", lines: ["__pycache__/", "*.py[cod]", "*$py.class", "*.so", ".Python", "build/", "dist/", "*.egg-info/", ".eggs/", ".venv/", "venv/", "env/", ".pytest_cache/", ".mypy_cache/", ".ruff_cache/", ".coverage", "htmlcov/", ".ipynb_checkpoints", ".env"] },
  go: { label: "Go", lines: ["*.exe", "*.exe~", "*.dll", "*.so", "*.dylib", "*.test", "*.out", "go.work", "go.work.sum", "vendor/", "bin/"] },
  rust: { label: "Rust", lines: ["target/", "**/*.rs.bk", "*.pdb"] },
  java: { label: "Java / Gradle / Maven", lines: ["*.class", "*.jar", "*.war", "*.ear", "*.log", "target/", ".gradle/", "build/", "!gradle/wrapper/gradle-wrapper.jar", ".mvn/wrapper/maven-wrapper.jar", "hs_err_pid*"] },
  dotnet: { label: ".NET", lines: ["bin/", "obj/", "*.user", "*.suo", ".vs/", "*.nupkg", "TestResults/"] },
  ruby: { label: "Ruby / Rails", lines: ["*.gem", ".bundle/", "vendor/bundle", "log/*.log", "tmp/", "coverage/", ".byebug_history", "/storage/*", "/public/assets"] },
  php: { label: "PHP / Composer", lines: ["vendor/", "composer.phar", ".phpunit.result.cache", ".env"] },
  swift: { label: "Swift / Xcode", lines: ["build/", "DerivedData/", "*.xcuserstate", "xcuserdata/", "*.ipa", "*.dSYM.zip", "*.dSYM", ".build/", "Pods/", "Carthage/Build/"] },
  android: { label: "Android", lines: ["*.apk", "*.aab", "*.ap_", ".gradle/", "local.properties", "build/", "captures/", ".externalNativeBuild", ".cxx/", "*.keystore"] },
  terraform: { label: "Terraform", lines: ["**/.terraform/*", "*.tfstate", "*.tfstate.*", "crash.log", "*.tfvars", "override.tf", ".terraformrc"] },
  docker: { label: "Docker", lines: [".docker/", "docker-compose.override.yml"] },
  macos: { label: "macOS", lines: [".DS_Store", ".AppleDouble", ".LSOverride", "._*", ".Spotlight-V100", ".Trashes", ".fseventsd"] },
  windows: { label: "Windows", lines: ["Thumbs.db", "ehthumbs.db", "Desktop.ini", "$RECYCLE.BIN/", "*.lnk"] },
  linux: { label: "Linux", lines: ["*~", ".fuse_hidden*", ".directory", ".Trash-*", ".nfs*"] },
  vscode: { label: "VS Code", lines: [".vscode/*", "!.vscode/settings.json", "!.vscode/tasks.json", "!.vscode/launch.json", "!.vscode/extensions.json", "*.code-workspace", ".history/"] },
  jetbrains: { label: "JetBrains IDEs", lines: [".idea/", "*.iml", "*.iws", "out/", ".idea_modules/"] },
  vim: { label: "Vim / Emacs", lines: ["*.swp", "*.swo", "Session.vim", "*~", "\\#*\\#", ".\\#*"] },
};

function CodeOutputBox({ label, text, file }: { label: string; text: string; file?: string }) {
  return (
    <section className="card flex min-w-0 flex-col gap-2 p-4">
      <div className="flex items-center gap-2">
        <span className="label">{label}</span>
        <span className="ml-auto flex gap-2">
          {file && (
            <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadText(text, file)}>
              {file}
            </Button>
          )}
          <CopyButton text={text} />
        </span>
      </div>
      <pre className="max-h-[520px] overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
        {text}
      </pre>
    </section>
  );
}

function GitignoreTool() {
  const [picked, setPicked] = useState(["node", "nextjs", "macos", "vscode"]);
  const [custom, setCustom] = useState("");
  const out = useMemo(() => {
    const seen = new Set<string>();
    const sections = picked
      .filter((k) => GITIGNORE_TEMPLATES[k])
      .map((k) => {
        const lines = GITIGNORE_TEMPLATES[k].lines.filter((l) => !seen.has(l) && (seen.add(l), true));
        return lines.length ? `# ${GITIGNORE_TEMPLATES[k].label}\n${lines.join("\n")}` : "";
      })
      .filter(Boolean);
    if (custom.trim()) sections.push(`# Custom\n${custom.trim()}`);
    return `${sections.join("\n\n")}\n`;
  }, [picked, custom]);

  useToolStatus(`${picked.length} templates · ${out.split("\n").filter((l) => l && !l.startsWith("#")).length} rules`);

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="primary" icon={Download} onClick={() => downloadText(out, ".gitignore")}>
          Download .gitignore
        </Button>
      </ToolActions>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="card flex flex-col gap-3 p-4">
          <span className="label">Templates</span>
          <ToggleGroup
            multiple
            aria-label="Templates"
            className="flex-wrap gap-1.5"
            value={picked}
            onValueChange={setPicked}
          >
            {Object.entries(GITIGNORE_TEMPLATES).map(([k, spec]) => (
              <Toggle key={k} value={k} variant="solid" size="xs" className="rounded-full">
                {spec.label}
              </Toggle>
            ))}
          </ToggleGroup>
          <Field label="Your own rules">
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                mono
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder={"*.local.json\n/tmp"}
              />
            )}
          </Field>
        </section>
        <CodeOutputBox label=".gitignore" text={out} />
      </div>
    </ToolPage>
  );
}

function CommitTool() {
  const [form, setForm] = useState({
    type: "feat",
    scope: "",
    subject: "add dark mode toggle",
    body: "",
    breaking: false,
    breakingNote: "",
    issues: "",
  });

  const built = useMemo(() => {
    const warnings: string[] = [];
    const subj = form.subject.trim().replace(/\.$/, "");
    if (!subj) warnings.push("Add a short summary.");
    if (/^[A-Z]/.test(subj)) warnings.push("Conventional style uses a lowercase summary.");
    const header = `${form.type}${form.scope.trim() ? `(${form.scope.trim()})` : ""}${form.breaking ? "!" : ""}: ${subj}`;
    if (header.length > 72) warnings.push(`Header is ${header.length} characters; keep it under 72.`);
    const sections = [header];
    if (form.body.trim()) {
      sections.push(
        form.body
          .trim()
          .split("\n")
          .map((line) => {
            const wrapped: string[] = [];
            let cur = "";
            for (const word of line.split(" ")) {
              if ((cur + " " + word).trim().length > 72 && cur) {
                wrapped.push(cur);
                cur = word;
              } else {
                cur = (cur ? cur + " " : "") + word;
              }
            }
            wrapped.push(cur);
            return wrapped.join("\n");
          })
          .join("\n"),
      );
    }
    const footers: string[] = [];
    if (form.breaking && form.breakingNote.trim()) footers.push(`BREAKING CHANGE: ${form.breakingNote.trim()}`);
    for (const iss of form.issues.split(/[\s,]+/).filter(Boolean)) {
      footers.push(`Refs: ${iss.startsWith("#") || /^[A-Z]+-\d+$/.test(iss) ? iss : `#${iss}`}`);
    }
    if (footers.length) sections.push(footers.join("\n"));
    return { message: sections.join("\n\n"), warnings };
  }, [form]);

  const bump = form.breaking ? "major" : COMMIT_TYPES.find((t) => t.value === form.type)?.bump;
  useToolStatus(
    built.warnings.length
      ? { text: built.warnings[0], tone: "error" }
      : `Next release: ${bump === "none" ? "no version bump" : `${bump} bump`}`,
  );

  const cmd = `git commit -m ${JSON.stringify(built.message.split("\n\n")[0])}${built.message
    .split("\n\n")
    .slice(1)
    .map((p) => ` -m ${JSON.stringify(p)}`)
    .join("")}`;

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              {(id) => (
                <Select id={id} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {COMMIT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Scope (optional)">
              {(id) => (
                <Input
                  id={id}
                  value={form.scope}
                  onChange={(e) => setForm({ ...form, scope: e.target.value })}
                  placeholder="api, ui, pdf"
                />
              )}
            </Field>
          </div>
          <Field label="Summary" hint="Imperative, lowercase, no period: “add”, not “added”">
            {(id) => <Input id={id} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />}
          </Field>
          <Field label="Body (optional)">
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
                placeholder="Why the change was made…"
              />
            )}
          </Field>
          <Checkbox
            label="Breaking change"
            checked={form.breaking}
            onChange={(breaking) => setForm({ ...form, breaking })}
          />
          {form.breaking && (
            <Field label="What breaks">
              {(id) => (
                <Input
                  id={id}
                  value={form.breakingNote}
                  onChange={(e) => setForm({ ...form, breakingNote: e.target.value })}
                />
              )}
            </Field>
          )}
          <Field label="Issues (optional)" hint="e.g. 123 ABC-45">
            {(id) => <Input id={id} value={form.issues} onChange={(e) => setForm({ ...form, issues: e.target.value })} />}
          </Field>
          {built.warnings.length > 0 && (
            <ul className="text-xs font-bold text-danger">
              {built.warnings.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          )}
        </section>
        <div className="flex flex-col gap-4">
          <CodeOutputBox label="Commit message" text={built.message} />
          <CodeOutputBox label="Command" text={cmd} />
        </div>
      </div>
    </ToolPage>
  );
}

function BranchTool() {
  const [kind, setKind] = useState("feature");
  const [desc, setDesc] = useState("Add password reset email");
  const [ticket, setTicket] = useState("APP-142");

  const slugDesc = desc
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const body = [ticket.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ""), slugDesc].filter(Boolean).join("-");
  let branch = [kind, body].filter(Boolean).join("/");
  if (branch.length > 60) branch = branch.slice(0, 60).replace(/-[^-]*$/, "");

  useToolStatus(`${branch.length} characters`);

  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-3">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}>
              {["feature", "fix", "bugfix", "hotfix", "chore", "docs", "refactor", "release", "experiment", ""].map(
                (t) => (
                  <option key={t} value={t}>
                    {t || "(none)"}
                  </option>
                ),
              )}
            </Select>
          )}
        </Field>
        <Field label="Ticket (optional)">
          {(id) => <Input id={id} value={ticket} onChange={(e) => setTicket(e.target.value)} />}
        </Field>
        <Field label="Description">
          {(id) => <Input id={id} value={desc} onChange={(e) => setDesc(e.target.value)} />}
        </Field>
      </section>
      <CodeOutputBox label="Branch name" text={branch} />
      <CodeOutputBox label="Command" text={`git switch -c ${branch}`} />
    </ToolPage>
  );
}

function SemverTool() {
  const [ver, setVer] = useState("1.4.2");
  const [other, setOther] = useState("1.5.0-rc.1");
  const [range, setRange] = useState("^1.2.0");
  const [preId, setPreId] = useState("beta");

  const parsed = parseSemver(ver);
  const parsedOther = parseSemver(other);

  useToolStatus(
    parsed
      ? `Valid SemVer${parsed.prerelease.length ? " (pre-release)" : ""}`
      : { text: "Not a valid SemVer version (MAJOR.MINOR.PATCH)", tone: "error" },
  );

  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-3">
        <Field label="Version">
          {(id) => (
            <Input
              id={id}
              value={ver}
              onChange={(e) => setVer(e.target.value)}
              className="font-mono"
              aria-invalid={!parsed}
            />
          )}
        </Field>
        <Field label="Compare with">
          {(id) => <Input id={id} value={other} onChange={(e) => setOther(e.target.value)} className="font-mono" />}
        </Field>
        <Field label="Range" hint="^ ~ >= < x || and hyphen ranges">
          {(id) => <Input id={id} value={range} onChange={(e) => setRange(e.target.value)} className="font-mono" />}
        </Field>
      </section>
      {parsed && (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="card p-4">
            <span className="label">Parts</span>
            <dl className="mt-2 grid grid-cols-[110px_1fr] gap-y-1 font-mono text-[14px]">
              <dt>major</dt>
              <dd className="font-black">{parsed.major}</dd>
              <dt>minor</dt>
              <dd className="font-black">{parsed.minor}</dd>
              <dt>patch</dt>
              <dd className="font-black">{parsed.patch}</dd>
              <dt>pre-release</dt>
              <dd>{parsed.prerelease.join(".") || "-"}</dd>
              <dt>build</dt>
              <dd>{parsed.build.join(".") || "-"}</dd>
            </dl>
          </section>
          <section className="card p-4">
            <div className="flex items-center gap-2">
              <span className="label">Next version</span>
              <Input
                aria-label="Pre-release id"
                value={preId}
                onChange={(e) => setPreId(e.target.value.replace(/[^0-9A-Za-z-]/g, ""))}
                className="ml-auto h-7 w-24 font-mono text-xs"
              />
            </div>
            <ul className="mt-2 flex flex-col gap-1">
              {(["major", "minor", "patch", "premajor", "preminor", "prepatch", "prerelease"] as const).map((k) => {
                const next = fmtSemver(bumpSemver(parsed, k, preId || "beta"));
                return (
                  <li key={k} className="flex items-center gap-2 font-mono text-[13px]">
                    <span className="w-24 text-secondary">{k}</span>
                    <b>{next}</b>
                    <span className="ml-auto">
                      <CopyButton iconOnly size="xs" text={next} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="card flex flex-col gap-3 p-4">
            <div>
              <span className="label">Comparison</span>
              <p className="mt-1 font-mono text-[18px] font-black">
                {parsedOther
                  ? `${fmtSemver(parsed)} ${["<", "=", ">"][cmpSemver(parsed, parsedOther) + 1]} ${fmtSemver(parsedOther)}`
                  : "Enter a valid version to compare"}
              </p>
            </div>
            <div>
              <span className="label">Range check</span>
              <p
                className={cn(
                  "mt-1 inline-block rounded-md border px-2 py-0.5 font-mono text-xs font-semibold",
                  satisfies(ver, range)
                    ? "border-success/30 bg-success-muted text-success"
                    : "border-destructive/40 bg-danger-muted text-destructive",
                )}
              >
                {satisfies(ver, range) ? "satisfies" : "does not satisfy"} {range}
              </p>
              {parsed.prerelease.length > 0 && (
                <p className="mt-1 text-xs text-secondary">
                  Like npm, pre-releases only match ranges that mention the same pre-release tuple.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </ToolPage>
  );
}

function GithubUrlTool({ initial }: { initial?: { text?: string } }) {
  const [urlStr, setUrlStr] = useState(
    initial?.text ?? "https://github.com/vercel/next.js/blob/canary/packages/next/package.json",
  );

  const parsed = useMemo(() => {
    try {
      const clean = urlStr.trim().replace(/\.git$/, "");
      const ssh = clean.match(/^git@github\.com:([^/]+)\/(.+)$/);
      const u = new URL(ssh ? `https://github.com/${ssh[1]}/${ssh[2]}` : /^https?:/.test(clean) ? clean : `https://${clean}`);
      if (!/(^|\.)github(usercontent)?\.com$/.test(u.hostname)) throw new Error("This isn't a github.com URL.");
      const segs = u.pathname.split("/").filter(Boolean);
      const owner = segs[0] ?? "";
      const repo = segs[1] ?? "";
      let info: { owner: string; repo: string; kind: string; ref?: string; path?: string; number?: number } = {
        owner,
        repo,
        kind: "repo",
      };
      if (u.hostname === "raw.githubusercontent.com") {
        info = { owner, repo, kind: "file", ref: segs[2], path: segs.slice(3).join("/") };
      } else if (segs[2] === "blob" || segs[2] === "tree") {
        info = { owner, repo, kind: segs[2] === "blob" ? "file" : "tree", ref: segs[3], path: segs.slice(4).join("/") };
      } else if (segs[2] === "issues" && segs[3]) {
        info = { owner, repo, kind: "issue", number: Number(segs[3]) };
      } else if (segs[2] === "pull" && segs[3]) {
        info = { owner, repo, kind: "pull", number: Number(segs[3]) };
      } else if (segs[2] === "commit" && segs[3]) {
        info = { owner, repo, kind: "commit", ref: segs[3] };
      } else if (segs[2] === "releases") {
        info = { owner, repo, kind: "release", ref: segs[4] };
      } else if (u.hostname === "gist.github.com") {
        info = { owner, repo: "", kind: "gist", ref: segs[1] };
      } else if (!repo) {
        info = { owner, repo, kind: "unknown" };
      }
      const repoUrl = `https://github.com/${info.owner}/${info.repo}`;
      const links = info.repo
        ? [
            { label: "Repository", url: repoUrl },
            { label: "Clone (HTTPS)", url: `${repoUrl}.git` },
            { label: "Clone (SSH)", url: `git@github.com:${info.owner}/${info.repo}.git` },
            ...(info.kind === "file" && info.ref && info.path
              ? [
                  { label: "Raw file", url: `https://raw.githubusercontent.com/${info.owner}/${info.repo}/${info.ref}/${info.path}` },
                  { label: "Blob", url: `${repoUrl}/blob/${info.ref}/${info.path}` },
                ]
              : []),
            ...(info.ref && info.kind !== "release" ? [{ label: "ZIP of this ref", url: `${repoUrl}/archive/${info.ref}.zip` }] : []),
            { label: "Issues", url: `${repoUrl}/issues` },
            { label: "Pull requests", url: `${repoUrl}/pulls` },
          ]
        : [];
      return { g: { ...info, links }, error: null as string | null };
    } catch (err) {
      const msg = (err as Error).message;
      return { g: null, error: msg.startsWith("This") ? msg : "That doesn't look like a URL." };
    }
  }, [urlStr]);

  useToolStatus(
    parsed.error ? { text: parsed.error, tone: "error" } : `${parsed.g!.kind} · ${parsed.g!.owner}/${parsed.g!.repo}`,
  );

  return (
    <ToolPage wide>
      <section className="card p-4">
        <Field label="GitHub URL" hint="Repository, file, folder, issue, PR, commit, release, gist or git@github.com:… remote">
          {(id) => <Input id={id} value={urlStr} onChange={(e) => setUrlStr(e.target.value)} className="font-mono" />}
        </Field>
      </section>
      {parsed.g && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-4">
            <span className="label">Parts</span>
            <dl className="mt-2 grid grid-cols-[100px_minmax(0,1fr)] gap-y-1 text-[14px]">
              {[
                ["Type", parsed.g.kind],
                ["Owner", parsed.g.owner],
                ["Repository", parsed.g.repo],
                ["Ref", parsed.g.ref],
                ["Path", parsed.g.path],
                ["Number", parsed.g.number],
              ]
                .filter(([, val]) => val !== undefined && val !== "")
                .map(([label, val]) => (
                  <div key={String(label)} className="contents">
                    <dt className="label">{label}</dt>
                    <dd className="font-mono font-bold break-all">{String(val)}</dd>
                  </div>
                ))}
            </dl>
          </section>
          <section className="card p-4">
            <span className="label">Useful links</span>
            <ul className="mt-2 flex flex-col gap-1.5">
              {parsed.g.links.map((item) => (
                <li key={item.label} className="flex items-center gap-2">
                  <span className="w-32 shrink-0 text-xs font-bold">{item.label}</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-xs">{item.url}</code>
                  <CopyButton iconOnly size="xs" text={item.url} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ToolPage>
  );
}

export default function GitToolsTool({
  preset,
  initial,
}: {
  preset?: Record<string, unknown>;
  initial?: { files?: File[]; text?: string };
}) {
  const mode = presetString(preset, "mode", ["gitignore", "commit", "branch", "semver", "github"] as const) ?? "gitignore";
  if (mode === "commit") return <CommitTool />;
  if (mode === "branch") return <BranchTool />;
  if (mode === "semver") return <SemverTool />;
  if (mode === "github") return <GithubUrlTool initial={initial} />;
  return <GitignoreTool />;
}
