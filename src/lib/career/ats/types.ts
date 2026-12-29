import type { SkillKind } from "./skills";

export type FileKind = "pdf" | "docx" | "odt" | "rtf" | "txt" | "md" | "html" | "paste";

/** What the file itself reveals about how easily software can read it. */
export interface FormatSignals {
  fileKind: FileKind;
  pageCount: number | null;
  multiColumn: boolean;
  tableCount: number;
  imageCount: number;
  /** Places holding text that many parsers skip, such as "page header". */
  hiddenRegions: string[];
}

export function plainSignals(fileKind: FileKind): FormatSignals {
  return {
    fileKind,
    pageCount: null,
    multiColumn: false,
    tableCount: 0,
    imageCount: 0,
    hiddenRegions: [],
  };
}

export type Mode = "jd" | "title" | "general";

export interface Target {
  mode: Mode;
  jobDescription: string;
  jobTitle: string;
  fieldId: string;
  roleId: string;
}

export type CategoryId = "match" | "fit" | "content" | "structure" | "format";

export interface Check {
  id: string;
  label: string;
  /** 0 is failing, 1 is fully passing. */
  ratio: number;
  /** Importance relative to the other checks in the same category. */
  points: number;
  detail: string;
  fix: string;
  /** Lines from the resume that triggered the finding. */
  examples?: string[];
}

export interface CategoryResult {
  id: CategoryId;
  label: string;
  score: number;
  weight: number;
  checks: Check[];
}

export interface Keyword {
  term: string;
  kind: SkillKind | "phrase";
  weight: number;
  required: boolean;
  patterns: RegExp[];
}

export interface KeywordResult extends Omit<Keyword, "patterns"> {
  found: boolean;
  /** "experience" means a job or project bullet proves it. */
  evidence: "experience" | "listed" | "none";
  patterns: RegExp[];
}

export interface Fix {
  id: string;
  category: CategoryId;
  title: string;
  detail: string;
  /** Overall score points recovered if this check passes fully. */
  points: number;
  examples: string[];
}

export interface Report {
  mode: Mode;
  overall: number;
  /** Set when low relevance limits the score regardless of polish. */
  cappedAt: number | null;
  verdict: { tone: "strong" | "good" | "weak" | "poor"; label: string; summary: string };
  categories: CategoryResult[];
  fixes: Fix[];
  keywords: KeywordResult[];
  /** Reads naturally after "Scored for". */
  targetLabel: string;
  /** The job title being scored against, or empty when there is none. */
  targetTitle: string;
  stats: {
    words: number;
    bullets: number;
    quantified: number;
    years: number;
    pages: number | null;
  };
}
