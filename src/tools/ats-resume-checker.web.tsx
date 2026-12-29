"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronRight,
  FileCheck,
  FileText,
  Loader2,
  RotateCcw,
  X,
} from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge, ErrorNotice, KeyValue, Stat } from "@/components/tool/kit/display";
import { FileDropZone, useFilePicker } from "@/components/tool/kit/files";
import { Field, Input, Textarea } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { Tabs } from "@/components/tool/kit/tabs";
import { toast } from "@/components/tool/kit/toast";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { analyze } from "@/lib/career/ats/analyze";
import { highlight } from "@/lib/career/ats/highlight";
import { FIELDS, findRole, matchRole } from "@/lib/career/ats/taxonomy";
import { plainSignals } from "@/lib/career/ats/types";
import type { CategoryResult, KeywordResult, Mode, Report, Target } from "@/lib/career/ats/types";
import { ACCEPTED, extractResume, ExtractError } from "@/lib/career/extract";
import type { ResumeFile } from "@/lib/career/extract";
import { countWords, parseResumeText, withLinks } from "@/lib/career/resume/parse-text";
import { SAMPLE_DESCRIPTION, SAMPLE_RESUME } from "@/lib/career/sample";
import { useStored } from "@/lib/store";
import { useIncomingFiles } from "@/lib/use-files";
import { cn } from "@/lib/utils";

const MAX_DESCRIPTION = 15000;
const MAX_TITLE = 200;
const MIN_DESCRIPTION = 80;
const ANY_ROLE = "other";

const EMPTY_TARGET: Target = {
  mode: "general",
  jobDescription: "",
  jobTitle: "",
  fieldId: "software",
  roleId: "",
};

const MODE_TABS: { value: Mode; label: string }[] = [
  { value: "jd", label: "Job description" },
  { value: "title", label: "Job title" },
  { value: "general", label: "No job yet" },
];

type ReportTab = "fixes" | "keywords" | "marked" | "parser";

const REPORT_TABS: { value: ReportTab; label: string }[] = [
  { value: "fixes", label: "What to fix" },
  { value: "keywords", label: "Keywords" },
  { value: "marked", label: "Marked resume" },
  { value: "parser", label: "What software reads" },
];

const TONE_TEXT: Record<Report["verdict"]["tone"], string> = {
  strong: "text-success",
  good: "text-primary",
  weak: "text-warning",
  poor: "text-danger",
};

interface HistoryEntry {
  id: string;
  at: number;
  fileName: string;
  target: string;
  score: number;
}

const EMPTY_HISTORY: HistoryEntry[] = [];

const WHEN = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function sameTarget(a: Target | null, b: Target): boolean {
  return (
    !!a &&
    a.mode === b.mode &&
    a.jobDescription === b.jobDescription &&
    a.jobTitle === b.jobTitle &&
    a.fieldId === b.fieldId &&
    a.roleId === b.roleId
  );
}

function targetProblem(target: Target): string {
  if (target.mode === "jd" && target.jobDescription.trim().length < MIN_DESCRIPTION) {
    return "Paste the job description, including its requirements.";
  }
  if (target.mode === "title") {
    if (!target.roleId && !target.jobTitle.trim()) return "Choose a role or type a job title.";
    if (!findRole(target.roleId) && !matchRole(target.jobTitle, target.fieldId)) {
      return "That title is not in our list yet. Choose the closest role, or paste a job description.";
    }
  }
  return "";
}

function ResumeIntake({
  file,
  onFile,
  onSample,
}: {
  file: ResumeFile | null;
  onFile: (file: ResumeFile | null) => void;
  onSample: () => void;
}) {
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const read = useCallback(
    async (chosen: File | undefined) => {
      if (!chosen || busy.current) return;
      busy.current = true;
      setError(null);
      setProgress("Opening the file");
      try {
        const next = await extractResume(chosen, setProgress);
        onFile(next);
        setPasting(false);
      } catch (cause) {
        const message =
          cause instanceof ExtractError
            ? cause.message
            : "The file could not be read. Try another format.";
        setError(message);
        toast(message, "error", 3600);
      } finally {
        busy.current = false;
        setProgress("");
      }
    },
    [onFile],
  );

  useIncomingFiles((files) => {
    const first = files[0];
    if (first) void read(first);
  });

  const { open, input } = useFilePicker({
    accept: ACCEPTED,
    onFiles: (files) => {
      void read(files[0]);
    },
  });

  const loadSample = () => {
    setError(null);
    setPasting(false);
    onSample();
  };

  const pastedText = pasted.trim();

  return (
    <section aria-labelledby="resume-heading" className="card flex flex-col gap-4 p-5 sm:p-6">
      <div className="flex items-center justify-between gap-2">
        <h2 id="resume-heading" className="font-display text-xl font-bold tracking-tight">
          1. Your resume
        </h2>
        {file && (
          <Badge tone="default">
            {file.signals.fileKind === "paste" ? "Pasted text" : file.signals.fileKind.toUpperCase()}
          </Badge>
        )}
      </div>

      {pasting ? (
        <div className="flex flex-1 flex-col gap-3">
          <Textarea
            aria-label="Resume text"
            autoFocus
            className="max-h-96 min-h-56 flex-1"
            placeholder="Paste the whole resume, including headings such as Experience and Skills."
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="primary"
              size="lg"
              disabled={pastedText.length < 100}
              onClick={() => {
                onFile({
                  fileName: "Pasted resume",
                  text: pastedText,
                  signals: plainSignals("paste"),
                });
                setPasting(false);
                setError(null);
              }}
            >
              Use this text
            </Button>
            <Button variant="ghost" size="lg" onClick={() => setPasting(false)}>
              Cancel
            </Button>
            <span className="text-xs text-muted-foreground">
              {pastedText.length > 0 && pastedText.length < 100
                ? `${100 - pastedText.length} more characters needed`
                : pastedText.length >= 100
                  ? `${countWords(pastedText)} words`
                  : ""}
            </span>
          </div>
        </div>
      ) : progress ? (
        <div className="flex min-h-56 flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-field p-6 text-center">
          <Loader2 className="size-6 animate-spin text-muted-foreground" aria-hidden="true" />
          <p role="status" className="text-sm font-medium">
            {progress}
          </p>
        </div>
      ) : file ? (
        <div className="flex min-h-56 flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-field p-6 text-center">
          <FileText className="size-8 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 max-w-full">
            <p className="text-base font-semibold break-all">{file.fileName}</p>
            <p className="mt-1 text-sm text-secondary">
              {countWords(file.text)} words read
              {file.signals.pageCount
                ? ` from ${file.signals.pageCount} ${file.signals.pageCount === 1 ? "page" : "pages"}`
                : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="secondary" size="sm" icon={FileText} onClick={open}>
              Choose a different file
            </Button>
            <Button variant="ghost" size="sm" icon={X} onClick={() => onFile(null)}>
              Remove
            </Button>
          </div>
          {input}
        </div>
      ) : (
        <FileDropZone
          compact
          paste={false}
          accept={ACCEPTED}
          icon={FileText}
          title="Drop your resume here"
          hint="PDF, DOCX, ODT, RTF, TXT, Markdown or HTML — up to 10 MB. No .doc, images or scanned PDFs."
          chooseLabel="Choose file"
          className="flex-1"
          onFiles={(files) => {
            void read(files[0]);
          }}
        />
      )}

      {error && (
        <ErrorNotice
          error={{ title: "Couldn't read that file", reason: error }}
          onDismiss={() => setError(null)}
        />
      )}

      {!pasting && !progress && (
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          <Button variant="ghost" size="sm" className="h-auto px-0" onClick={() => setPasting(true)}>
            Paste text instead
          </Button>
          <Button variant="ghost" size="sm" className="h-auto px-0" onClick={loadSample}>
            Try a sample resume
          </Button>
        </div>
      )}
    </section>
  );
}

function TargetForm({
  target,
  onChange,
}: {
  target: Target;
  onChange: (patch: Partial<Target>) => void;
}) {
  const field = FIELDS.find((f) => f.id === target.fieldId) ?? FIELDS[0];
  const role = findRole(target.roleId)?.role;
  const guessed = !role ? matchRole(target.jobTitle, target.fieldId) : null;
  const roleValue = role ? role.id : target.jobTitle ? ANY_ROLE : "";
  const compared = role ?? guessed;

  return (
    <section aria-labelledby="target-heading" className="card flex flex-col gap-4 p-5 sm:p-6">
      <h2 id="target-heading" className="font-display text-xl font-bold tracking-tight">
        2. The job you want
      </h2>
      <Tabs
        label="Job target mode"
        value={target.mode}
        onChange={(mode) => onChange({ mode })}
        items={MODE_TABS}
      />

      {target.mode === "jd" && (
        <div className="grid content-start gap-3">
          <Field label="Job title (optional)">
            {(id) => (
              <Input
                id={id}
                maxLength={MAX_TITLE}
                placeholder="Frontend Developer"
                value={target.jobTitle}
                onChange={(e) => onChange({ jobTitle: e.target.value })}
              />
            )}
          </Field>
          <Field
            label="Job description"
            hint={`${target.jobDescription.trim().length.toLocaleString()} / ${MAX_DESCRIPTION.toLocaleString()} characters · at least ${MIN_DESCRIPTION} needed for a targeted score`}
          >
            {(id) => (
              <Textarea
                id={id}
                className="max-h-72 min-h-40"
                maxLength={MAX_DESCRIPTION}
                placeholder="Paste the full posting, especially the requirements."
                value={target.jobDescription}
                onChange={(e) => onChange({ jobDescription: e.target.value })}
              />
            )}
          </Field>
        </div>
      )}

      {target.mode === "title" && (
        <div className="grid content-start gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Field">
              {(id) => (
                <Select
                  id={id}
                  value={field.id}
                  onChange={(e) => onChange({ fieldId: e.target.value, roleId: "" })}
                >
                  {FIELDS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Role">
              {(id) => (
                <Select
                  id={id}
                  value={roleValue}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next === ANY_ROLE) {
                      onChange({ roleId: "" });
                    } else if (next) {
                      onChange({ roleId: next, jobTitle: findRole(next)?.role.title ?? target.jobTitle });
                    } else {
                      onChange({ roleId: "" });
                    }
                  }}
                >
                  <option value="">Choose a role</option>
                  {field.roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                  <option value={ANY_ROLE}>Something else</option>
                </Select>
              )}
            </Field>
          </div>
          <Field label="Post name, as the employer writes it">
            {(id) => (
              <Input
                id={id}
                maxLength={MAX_TITLE}
                placeholder="Senior Frontend Engineer"
                value={target.jobTitle}
                onChange={(e) => onChange({ jobTitle: e.target.value })}
              />
            )}
          </Field>
          <p className="text-sm text-secondary">
            {compared
              ? `Compared with the skills usually asked of a ${compared.title}: ${compared.core.join(", ")}.`
              : "A real job description gives a sharper score than a title alone."}
          </p>
        </div>
      )}

      {target.mode === "general" && (
        <div className="grid content-start gap-3 text-sm text-secondary">
          <p>
            Checks the writing, the sections, your contact details and how readable the file is.
            Keywords are skipped, because they depend on the job.
          </p>
          <p>
            Come back with a posting before you apply: keyword match is the largest part of a
            targeted score.
          </p>
        </div>
      )}
    </section>
  );
}

function ScoreMark({ score, tone }: { score: number; tone: Report["verdict"]["tone"] }) {
  return (
    <div
      className="relative mx-auto grid h-36 w-52 place-items-center"
      role="img"
      aria-label={`ATS score ${score} out of 100`}
    >
      <svg aria-hidden viewBox="0 0 200 140" className={cn("absolute inset-0 size-full", TONE_TEXT[tone])}>
        <path
          key={score}
          className="score-circle"
          pathLength={1}
          d="M150 22C112 4 42 10 22 52C2 98 56 130 108 128C160 126 192 100 188 68C184 34 140 14 82 18"
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>
      <p aria-hidden className="font-display leading-none">
        <span className="text-7xl font-extrabold tracking-tighter tabular-nums">{score}</span>
        <span className="text-lg text-muted-foreground">/100</span>
      </p>
    </div>
  );
}

function CategoryRow({ category }: { category: CategoryResult }) {
  const meter =
    category.score >= 80
      ? "bg-success"
      : category.score >= 60
        ? "bg-primary"
        : category.score >= 40
          ? "bg-warning"
          : "bg-danger";

  return (
    <details className="group border-t border-border">
      <summary className="flex cursor-pointer list-none items-start gap-2 py-3 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        <span className="grid flex-1 gap-1.5">
          <span className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-medium">{category.label}</span>
            <span className="text-xs tabular-nums text-secondary">
              <strong className="text-foreground">{category.score}</strong> of 100, worth{" "}
              {Math.round(category.weight)}%
            </span>
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-muted">
            <span
              className={cn("block h-full rounded-full", meter)}
              style={{ width: `${category.score}%` }}
            />
          </span>
        </span>
      </summary>
      <ul className="grid gap-2.5 pb-4 pl-6">
        {category.checks.map((check) => (
          <li key={check.id} className="flex gap-2 text-sm">
            {check.ratio >= 0.8 ? (
              <Check aria-label="Passed" className="mt-0.5 size-4 shrink-0 text-success" />
            ) : (
              <X aria-label="Needs attention" className="mt-0.5 size-4 shrink-0 text-danger" />
            )}
            <span>
              <span className="font-medium">{check.label}.</span>{" "}
              <span className="text-secondary">{check.detail}</span>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function ScoreSummary({ report }: { report: Report }) {
  const { stats } = report;
  return (
    <section aria-label="Score summary" className="card grid gap-4 p-5">
      <p className="text-center text-sm text-secondary">Scored for {report.targetLabel}</p>
      <ScoreMark score={report.overall} tone={report.verdict.tone} />
      <div className="text-center">
        <p className={cn("font-display text-2xl font-bold", TONE_TEXT[report.verdict.tone])}>
          {report.verdict.label}
        </p>
        <p className="mt-1 text-sm text-secondary">{report.verdict.summary}</p>
      </div>
      {report.cappedAt !== null && (
        <p className="rounded-md border border-danger/40 bg-danger-muted p-3 text-xs text-danger">
          Limited to {report.cappedAt} because too few of the job&rsquo;s keywords appear. Tidy
          formatting cannot make up for missing skills.
        </p>
      )}
      <div>
        {report.categories.map((category) => (
          <CategoryRow key={category.id} category={category} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2 border-t border-border pt-4">
        <Stat label="Words" value={stats.words} className="items-center" />
        <Stat
          label="Bullets with numbers"
          value={`${stats.quantified}/${stats.bullets}`}
          className="items-center"
        />
        <Stat label="Years dated" value={stats.years} className="items-center" />
      </div>
    </section>
  );
}

function FixList({ report }: { report: Report }) {
  if (!report.fixes.length) {
    return (
      <p className="text-sm text-secondary">
        Nothing left to fix on these checks. Read it once aloud, then send it.
      </p>
    );
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm text-secondary">
        Largest gains first. The number on the left is how many points each fix adds to this score
        {report.cappedAt !== null ? " once enough keywords match to lift the limit" : ""}.
      </p>
      <ol className="divide-y divide-border">
        {report.fixes.map((fix) => (
          <li key={fix.id} className="grid grid-cols-[3.75rem_1fr] gap-3 py-4 first:pt-0 last:pb-0">
            <p className="font-display text-2xl font-bold text-danger tabular-nums">
              +{fix.points >= 10 ? Math.round(fix.points) : fix.points}
              <span className="sr-only"> points</span>
            </p>
            <div className="grid gap-1.5">
              <h3 className="text-base font-semibold">{fix.title}</h3>
              <p className="max-w-prose text-sm text-secondary">{fix.detail}</p>
              {fix.examples.length > 0 && (
                <ul className="mt-1 grid gap-1 border-l-2 border-danger/40 pl-3">
                  {fix.examples.map((example, index) => (
                    <li key={index} className="text-sm text-muted-foreground">
                      {example}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

const KIND_LABEL: Record<KeywordResult["kind"], string> = {
  hard: "Skill",
  tool: "Tool",
  soft: "Working style",
  credential: "Credential",
  phrase: "Phrase",
};

function KeywordGroup({ title, items }: { title: string; items: KeywordResult[] }) {
  if (!items.length) return null;
  return (
    <section className="grid gap-2">
      <h3 className="text-base font-semibold">
        {title}{" "}
        <span className="font-normal text-muted-foreground">
          ({items.filter((i) => i.found).length} of {items.length})
        </span>
      </h3>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="sr-only">
            <tr>
              <th>Keyword</th>
              <th>Type</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border border-y border-border">
            {[...items]
              .sort((a, b) => Number(a.found) - Number(b.found) || b.weight - a.weight)
              .map((item) => (
                <tr key={item.term}>
                  <td className="py-2 pr-3 font-medium">
                    {item.found ? (
                      <mark className="found">{item.term}</mark>
                    ) : (
                      <span className="text-danger">{item.term}</span>
                    )}
                  </td>
                  <td className="hidden py-2 pr-3 text-muted-foreground sm:table-cell">
                    {KIND_LABEL[item.kind]}
                  </td>
                  <td className="py-2 text-right">
                    <Badge
                      tone={
                        item.evidence === "experience"
                          ? "success"
                          : item.evidence === "listed"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {item.evidence === "experience"
                        ? "Shown in your work"
                        : item.evidence === "listed"
                          ? "Listed only"
                          : "Missing"}
                    </Badge>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function KeywordBoard({ report }: { report: Report }) {
  if (!report.keywords.length) {
    return (
      <p className="text-sm text-secondary">
        {report.mode === "general"
          ? "Keywords depend on the job. Add a job description or title to compare."
          : "No recognisable skills were found in that posting. Paste the requirements section."}
      </p>
    );
  }
  return (
    <div className="grid gap-6">
      <KeywordGroup title="Must have" items={report.keywords.filter((k) => k.required)} />
      <KeywordGroup
        title="Nice to have and other terms"
        items={report.keywords.filter((k) => !k.required)}
      />
    </div>
  );
}

function MarkedResume({ text, report }: { text: string; report: Report }) {
  const found = useMemo(() => report.keywords.filter((k) => k.found), [report.keywords]);
  const segments = useMemo(() => highlight(text, found), [text, found]);
  const missing = report.keywords.filter((k) => !k.found);

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_11rem]">
      <div className="max-w-prose text-sm leading-relaxed break-words whitespace-pre-wrap">
        {segments.map((segment, index) =>
          segment.term ? (
            <mark key={index} className="found" title={`Matches ${segment.term}`}>
              {segment.text}
            </mark>
          ) : (
            <span key={index}>{segment.text}</span>
          ),
        )}
      </div>
      {missing.length > 0 && (
        <aside className="order-first border-danger/40 xl:order-none xl:border-l-2 xl:pl-4">
          <h3 className="text-base font-semibold text-danger">Not on the page</h3>
          <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm text-danger xl:flex-col">
            {missing.map((keyword) => (
              <li key={keyword.term}>{keyword.term}</li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}

function ParserView({ file }: { file: ResumeFile }) {
  const resume = useMemo(
    () => withLinks(parseResumeText(file.text), file.links),
    [file.text, file.links],
  );
  const fields: [string, string][] = [
    ["Name", resume.name],
    ["Headline", resume.headline],
    ["Email", resume.contact.email],
    ["Phone", resume.contact.phone],
    ["Location", resume.contact.location],
    ["LinkedIn", resume.contact.linkedin],
    ["GitHub", resume.contact.github],
    ["Roles", resume.experience.map((e) => [e.title, e.organization].filter(Boolean).join(", ")).join("; ")],
    ["Education", resume.education.map((e) => [e.title, e.organization].filter(Boolean).join(", ")).join("; ")],
    ["Skills", resume.skills.map((g) => g.items).join(", ")],
  ];

  return (
    <div className="grid gap-6">
      <section className="grid gap-2">
        <h3 className="text-base font-semibold">Fields an application form would fill in</h3>
        <p className="text-sm text-secondary">
          A blank or wrong value here is what you would have to retype on many job sites.
        </p>
        <dl className="rounded-md border border-border bg-field px-3 py-1.5">
          {fields.map(([label, value]) => (
            <KeyValue
              key={label}
              k={label}
              v={
                <span className={cn("break-words", !value && "text-danger")}>
                  {value || "Not found"}
                </span>
              }
            />
          ))}
        </dl>
      </section>
      <section className="grid gap-2">
        <h3 className="text-base font-semibold">Raw text from your file</h3>
        <p className="text-sm text-secondary">
          {file.parserText
            ? "Your file uses columns. This is how software reading straight across the page sees it. Look for sentences that jump between columns."
            : "If words are missing, merged or out of order here, software sees them that way too."}
        </p>
        <pre className="max-h-[32rem] overflow-auto rounded-md border border-border bg-field p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
          {file.parserText ?? file.text}
        </pre>
      </section>
    </div>
  );
}

function ReportView({ report, file }: { report: Report; file: ResumeFile }) {
  const [tab, setTab] = useState<ReportTab>("fixes");
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[22rem_minmax(0,1fr)]">
      <ScoreSummary report={report} />
      <section className="card min-w-0 overflow-hidden">
        <div className="border-b border-border p-3 sm:px-4">
          <Tabs label="Report sections" value={tab} onChange={setTab} items={REPORT_TABS} />
        </div>
        <div className="p-4 sm:p-6">
          {tab === "fixes" && <FixList report={report} />}
          {tab === "keywords" && <KeywordBoard report={report} />}
          {tab === "marked" && <MarkedResume text={file.text} report={report} />}
          {tab === "parser" && <ParserView file={file} />}
        </div>
      </section>
    </div>
  );
}

function ScoreHistory({
  entries,
  onClear,
}: {
  entries: HistoryEntry[];
  onClear: () => void;
}) {
  if (!entries.length) return null;
  return (
    <section aria-labelledby="history-heading" className="card grid max-w-4xl gap-2 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 id="history-heading" className="font-display text-lg font-bold tracking-tight">
            Recent scores on this device
          </h2>
          <p className="text-xs text-muted-foreground">
            Only the score, target and file name are stored — never the resume text.
          </p>
        </div>
        <Button variant="ghost" size="xs" onClick={onClear}>
          Clear history
        </Button>
      </div>
      <ul className="divide-y divide-border border-y border-border text-sm">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-baseline gap-3 py-2"
          >
            <strong className="font-display text-lg tabular-nums">{entry.score}</strong>
            <span className="min-w-0">
              <span className="font-medium">{entry.target}</span>{" "}
              <span className="break-all text-muted-foreground">{entry.fileName}</span>
            </span>
            <time className="text-xs text-muted-foreground" dateTime={new Date(entry.at).toISOString()}>
              {WHEN.format(entry.at)}
            </time>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AtsResumeChecker() {
  const [file, setFile] = useState<ResumeFile | null>(null);
  const [target, setTarget] = useState<Target>(EMPTY_TARGET);
  const [checked, setChecked] = useState<Target | null>(null);
  const [history, setHistory] = useStored<HistoryEntry[]>("ats-history", EMPTY_HISTORY);
  const resultsRef = useRef<HTMLDivElement>(null);
  const wantsScroll = useRef(false);

  const setResume = useCallback((next: ResumeFile | null) => {
    setFile(next);
    setChecked(null);
  }, []);

  const patchTarget = useCallback((patch: Partial<Target>) => {
    setTarget((prev) => ({ ...prev, ...patch }));
  }, []);

  const loadSample = useCallback(() => {
    setFile({
      fileName: "Sample resume",
      text: SAMPLE_RESUME,
      signals: plainSignals("paste"),
    });
    setTarget({
      ...EMPTY_TARGET,
      mode: "jd",
      jobTitle: "Frontend Developer",
      jobDescription: SAMPLE_DESCRIPTION,
    });
    setChecked(null);
  }, []);

  const reset = () => {
    setFile(null);
    setTarget(EMPTY_TARGET);
    setChecked(null);
  };

  const report = useMemo(
    () =>
      file && checked
        ? analyze({ text: file.text, signals: file.signals, target: checked, links: file.links })
        : null,
    [file, checked],
  );

  const record = useCallback(
    (entry: Omit<HistoryEntry, "id" | "at">) => {
      setHistory((entries) => {
        const [latest] = entries;
        if (
          latest &&
          latest.fileName === entry.fileName &&
          latest.target === entry.target &&
          latest.score === entry.score
        ) {
          return entries;
        }
        return [{ ...entry, id: newId(), at: Date.now() }, ...entries].slice(0, 12);
      });
    },
    [setHistory],
  );

  useEffect(() => {
    if (!report || !file) return;
    record({ fileName: file.fileName, target: report.targetLabel, score: report.overall });
    if (wantsScroll.current) {
      wantsScroll.current = false;
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      resultsRef.current?.focus({ preventScroll: true });
    }
  }, [report, file, record]);

  useToolStatus(
    report && file
      ? `ATS score ${report.overall}/100 for ${report.targetLabel}`
      : file
        ? `${file.fileName} loaded · ${countWords(file.text)} words`
        : "Add a resume and a target job to check ATS readiness",
  );

  const problem = !file ? "Add your resume to continue." : targetProblem(target);
  const stale = checked !== null && !sameTarget(checked, target);

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <ResumeIntake file={file} onFile={setResume} onSample={loadSample} />
        <TargetForm target={target} onChange={patchTarget} />
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          variant="primary"
          size="lg"
          icon={FileCheck}
          className="h-11 w-full px-8 text-base font-semibold sm:w-auto"
          disabled={Boolean(problem)}
          onClick={() => {
            wantsScroll.current = true;
            setChecked({ ...target });
          }}
        >
          {stale ? "Update my score" : "Check my score"}
        </Button>
        <p role="status" className="text-sm text-secondary">
          {problem || (stale ? "The job details changed since the last score." : "")}
        </p>
        {file && (
          <Button
            variant="ghost"
            size="sm"
            icon={RotateCcw}
            className="sm:ml-auto"
            onClick={reset}
          >
            Start over
          </Button>
        )}
      </div>

      {report && file && checked && (
        <div
          ref={resultsRef}
          tabIndex={-1}
          aria-label="Your results"
          className="scroll-mt-[calc(var(--header-height)+1rem)] outline-none"
        >
          <ReportView report={report} file={file} />
        </div>
      )}

      <ScoreHistory entries={history} onClear={() => setHistory([])} />
    </ToolPage>
  );
}
