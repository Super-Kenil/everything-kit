import { yearsCovered } from "../resume/dates";
import { BULLET_PREFIX, countWords, parseResumeText, toLines, withLinks } from "../resume/parse-text";
import type { Resume } from "../resume/schema";
import { splitSections } from "../resume/sections";
import { contentChecks, fitChecks, formatChecks, isQuantified, matchChecks, structureChecks, type Document } from "./checks";
import { keywordsFromDescription, keywordsFromTitle, matchKeywords } from "./keywords";
import { findRole } from "./taxonomy";
import type { CategoryId, CategoryResult, Check, Fix, FormatSignals, Report, Target } from "./types";
import { CATEGORY_WEIGHTS, relevanceCeiling } from "./weights";

const CATEGORY_LABELS: Record<CategoryId, string> = {
  match: "Keyword match",
  fit: "Role fit",
  content: "Writing impact",
  structure: "Sections and contact",
  format: "File readability",
};

export interface AnalyzeInput {
  text: string;
  signals: FormatSignals;
  target: Target;
  /** Clickable addresses extracted from a PDF, used when visible text omits them. */
  links?: string[];
  /** Supplied when a structured resume has already been parsed. */
  resume?: Resume;
}

function buildDocument(text: string, resume: Resume): Document {
  const parsed = [...resume.experience, ...resume.projects].flatMap((e) => e.bullets);
  // Fall back to bullet characters when the parser could not group any entries.
  const bullets = parsed.length >= 3 ? parsed : toLines(text).filter((l) => BULLET_PREFIX.test(l)).map((l) => l.replace(BULLET_PREFIX, ""));
  return { text, resume, bullets, words: countWords(text) };
}

/** Text where a skill counts as demonstrated: work and project descriptions. */
function evidenceText(text: string, resume: Resume): string {
  const fromSections = splitSections(toLines(text))
    .sections.filter((s) => s.key === "experience" || s.key === "projects")
    .flatMap((s) => s.lines);
  const fromEntries = [...resume.experience, ...resume.projects].flatMap((e) => [e.title, ...e.bullets]);
  return [...fromSections, ...fromEntries].join("\n");
}

function scoreOf(checks: Check[]): number {
  const total = checks.reduce((sum, c) => sum + c.points, 0);
  return total ? (checks.reduce((sum, c) => sum + c.points * c.ratio, 0) / total) * 100 : 0;
}

function verdictFor(overall: number): Report["verdict"] {
  if (overall >= 80) return { tone: "strong", label: "Strong match", summary: "Likely to pass automated screening. Polish the remaining items." };
  if (overall >= 65) return { tone: "good", label: "Competitive", summary: "A solid base. The fixes at the top of the list will lift it." };
  if (overall >= 45) return { tone: "weak", label: "Needs work", summary: "Likely to rank below better-tailored resumes." };
  return { tone: "poor", label: "At risk", summary: "Likely to be filtered out. Start with the largest fixes." };
}

export function analyze({ text, signals, target, links, resume: given }: AnalyzeInput): Report {
  const resume = given ?? withLinks(parseResumeText(text), links);
  const doc = buildDocument(text, resume);

  let keywordList: ReturnType<typeof keywordsFromDescription> = [];
  let targetTitle = target.jobTitle.trim();
  if (target.mode === "jd") {
    keywordList = keywordsFromDescription(target.jobDescription, targetTitle);
  } else if (target.mode === "title") {
    const fromTitle = keywordsFromTitle(target);
    keywordList = fromTitle.keywords;
    targetTitle = fromTitle.roleTitle || findRole(target.roleId)?.role.title || targetTitle;
  }
  const keywords = matchKeywords(keywordList, text, evidenceText(text, resume));

  const checksBy: Record<CategoryId, Check[]> = {
    match: keywords.length ? matchChecks(keywords) : [],
    fit: target.mode === "general" ? [] : fitChecks(doc, targetTitle, target.mode === "jd" ? target.jobDescription : ""),
    content: contentChecks(doc),
    structure: structureChecks(doc),
    format: formatChecks(doc, signals),
  };

  const weights = CATEGORY_WEIGHTS[target.mode];
  const active = (Object.keys(weights) as CategoryId[]).filter((id) => checksBy[id].length);
  const weightTotal = active.reduce((sum, id) => sum + weights[id]!, 0);

  const categories: CategoryResult[] = active.map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    checks: checksBy[id],
    score: Math.round(scoreOf(checksBy[id])),
    weight: (weights[id]! / weightTotal) * 100,
  }));

  const raw = categories.reduce((sum, c) => sum + (scoreOf(c.checks) * c.weight) / 100, 0);
  let ceiling = 100;
  const match = categories.find((c) => c.id === "match");
  if (match) ceiling = relevanceCeiling(match.score);
  // A file with almost no readable text cannot score well whatever else is true.
  if (doc.words < 60) ceiling = Math.min(ceiling, 20);
  const overall = Math.round(Math.min(raw, ceiling));

  const fixes: Fix[] = categories
    .flatMap((category) => {
      const total = category.checks.reduce((sum, c) => sum + c.points, 0);
      return category.checks
        .filter((c) => c.fix && c.ratio < 0.995)
        .map((c) => ({
          id: c.id,
          category: category.id,
          title: c.label,
          detail: `${c.detail} ${c.fix}`,
          points: Math.round((((1 - c.ratio) * c.points) / total) * category.weight * 10) / 10,
          examples: c.examples ?? [],
        }));
    })
    .filter((f) => f.points >= 0.1)
    .sort((a, b) => b.points - a.points);

  return {
    mode: target.mode,
    overall,
    cappedAt: ceiling < Math.round(raw) ? ceiling : null,
    verdict: verdictFor(overall),
    categories,
    fixes,
    keywords,
    targetLabel: target.mode === "general" ? "a general health check" : targetTitle || "your job description",
    targetTitle: target.mode === "general" ? "" : targetTitle,
    stats: {
      words: doc.words,
      bullets: doc.bullets.length,
      quantified: doc.bullets.filter(isQuantified).length,
      years: yearsCovered(resume.experience),
      pages: signals.pageCount,
    },
  };
}
