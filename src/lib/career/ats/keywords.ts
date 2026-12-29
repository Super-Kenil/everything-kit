import { SKILLS, type Skill } from "./skills";
import { findRole, matchRole, titleTokens } from "./taxonomy";
import type { Keyword, KeywordResult, Target } from "./types";
import { LISTED_ONLY_CREDIT } from "./weights";

const URL_OR_EMAIL = /(?:https?:\/\/|www\.)\S+|\b[\w.+-]+@[\w-]+\.[\w.]+\b|\b(?:linkedin|github)\.com\/\S*/gi;

/** Aliases that need exact casing because the lowercase word means something else. */
const CASE_SENSITIVE: Record<string, RegExp[]> = {
  "REST APIs": [/(?<![A-Za-z])REST(?![A-Za-z])/g],
  React: [/(?<![A-Za-z])react(?:\.?js)?(?![A-Za-z])(?!\s+native)(?!\s+(?:quickly|to|well)\b)/gi],
};

function escape(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function aliasPattern(alias: string): RegExp {
  const body = escape(alias).replace(/(?:\\?[\s-])+/g, "[\\s-]+");
  const plural = /[a-z]{4,}$/i.test(alias) && !/s$/i.test(alias) ? "s?" : "";
  return new RegExp(`(?<![A-Za-z0-9+#])(?<![A-Za-z0-9]\\.)${body}${plural}(?![A-Za-z0-9+#])`, "gi");
}

const patternCache = new Map<string, RegExp[]>();

export function skillPatterns(skill: Skill): RegExp[] {
  let patterns = patternCache.get(skill.name);
  if (!patterns) {
    if (skill.patterns) {
      patterns = skill.patterns;
    } else if (skill.name === "React") {
      patterns = CASE_SENSITIVE.React;
    } else {
      patterns = [...skill.aliases.map(aliasPattern), ...(CASE_SENSITIVE[skill.name] ?? [])];
    }
    patternCache.set(skill.name, patterns);
  }
  return patterns;
}

export function countMatches(text: string, patterns: RegExp[]): number {
  let most = 0;
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    most = Math.max(most, text.match(pattern)?.length ?? 0);
  }
  return most;
}

export function stripLinks(text: string): string {
  return text.replace(URL_OR_EMAIL, " ");
}

/* ---------------------------------------------------------------- JD side -- */

const PREFERRED_MARK = /\b(nice[\s-]to[\s-]have|preferred|good[\s-]to[\s-]have|bonus|a plus|is a plus|added advantage|desirable|optional)\b/i;
const REQUIRED_MARK = /\b(requirements?|required|must[\s-]haves?|qualifications|what you(?:'|’)?ll (?:need|bring|do)|responsibilities|what we(?:'|’)?re looking for|key skills|about the role)\b/i;
const BOILERPLATE = /equal opportunity|without regard to|reasonable accommodation|follow us|privacy (?:policy|notice)/i;

const STOPWORDS = new Set(
  ("a about above across after all also an and any are as at be been being best both but by can candidate candidates " +
    "company day days description do does driven each ensure environment etc excellent experience experienced fast first for from " +
    "good great have help high how if in including into is it its job join knowledge least like looking make may " +
    "more most must new not of on one or other our out over own paced part plus position preferred related required " +
    "requirements responsibilities responsible role skills so some strong such team teams than that the their them " +
    "then there these they this those through time to understanding up us use using various we well what when " +
    "where which while who will with within work working would year years you your ability able based key level " +
    "apply benefits salary location remote hybrid office full part-time full-time degree bachelor master equivalent " +
    "minimum maximum qualification qualifications overview summary opportunity career growth").split(" "),
);

/** Capitalised tokens that appear in postings but are not skills. */
const NOT_SKILLS = new Set(
  ("US USA UK EU UAE IN CTC LPA USD INR EEO HQ IT HR CEO CTO CFO COO VP AM PM OR AND THE WE YOU OUR ALL NEW " +
    "JD ID NA FAQ PTO LLC LTD INC PVT BTech MTech BE ME BSc MSc BCA MCA MBA BBA PhD LinkedIn WFH EST PST IST GMT " +
    "ASAP CV NOTE ROLE JOB WHAT WHO WHY HOW ABOUT").split(" "),
);

interface JdLine {
  text: string;
  preferred: boolean;
}

function readDescription(description: string): JdLine[] {
  let preferredBlock = false;
  const lines: JdLine[] = [];
  for (const raw of description.split(/\n|(?<=[.;])\s+(?=[A-Z])/)) {
    const text = raw.trim();
    if (!text || BOILERPLATE.test(text)) continue;
    const isHeading = text.length < 60 && !/[.]$/.test(text);
    if (isHeading && PREFERRED_MARK.test(text)) preferredBlock = true;
    else if (isHeading && REQUIRED_MARK.test(text)) preferredBlock = false;
    lines.push({ text, preferred: preferredBlock || PREFERRED_MARK.test(text) });
  }
  return lines;
}

const KIND_WEIGHT = { hard: 1, tool: 1, credential: 0.8, soft: 0.35, phrase: 0.4 } as const;

function frequencyBoost(count: number): number {
  return 1 + 0.2 * Math.min(Math.max(count - 1, 0), 3);
}

/** Blanks out recognised skills so their fragments are not reported twice. */
function withoutSkills(text: string): string {
  return SKILLS.reduce(
    (rest, skill) => skillPatterns(skill).reduce((value, pattern) => value.replace(pattern, " . "), rest),
    text,
  );
}

function extraTerms(lines: JdLine[], known: Keyword[]): Keyword[] {
  const cleaned = lines.map((line) => withoutSkills(stripLinks(line.text)));
  const full = cleaned.join("\n");
  const covered = (term: string) => known.some((k) => countMatches(term, k.patterns) > 0);
  const results = new Map<string, number>();

  // Product and tool names usually carry unusual casing: "NetSuite", "SOC2".
  for (const [token] of full.matchAll(/\b(?:[A-Z]{2,6}\d?|[A-Z][a-z]+[A-Z][A-Za-z]*|[a-z]+[A-Z][A-Za-z]+)\b/g)) {
    if (NOT_SKILLS.has(token) || STOPWORDS.has(token.toLowerCase())) continue;
    results.set(token, (results.get(token) ?? 0) + 1);
  }

  // Two-word phrases the posting repeats are usually domain vocabulary.
  const phrases = new Map<string, number>();
  for (const line of cleaned) {
    // Phrases never span punctuation, which also keeps removed skills apart.
    for (const clause of line.toLowerCase().split(/[.,;:()|/]+/)) {
    const words = clause.split(/[^a-z0-9+#-]+/).filter(Boolean);
      for (let i = 0; i < words.length - 1; i++) {
        const [a, b] = [words[i], words[i + 1]];
        if (a.length < 3 || b.length < 3 || STOPWORDS.has(a) || STOPWORDS.has(b) || /^\d/.test(a)) continue;
        const phrase = `${a} ${b}`;
        phrases.set(phrase, (phrases.get(phrase) ?? 0) + 1);
      }
    }
  }
  for (const [phrase, count] of phrases) {
    if (count >= 2) results.set(phrase, count);
  }

  return [...results]
    .filter(([term]) => !covered(term))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([term, count]) => ({
      term,
      kind: "phrase" as const,
      weight: KIND_WEIGHT.phrase * frequencyBoost(count),
      required: false,
      patterns: [aliasPattern(term)],
    }));
}

let lastDescription: { key: string; keywords: Keyword[] } | null = null;

/**
 * Reading a posting is the slow part of scoring, and the editor re-scores on
 * every keystroke while the posting stays the same, so the last result is kept.
 */
export function keywordsFromDescription(description: string, jobTitle = ""): Keyword[] {
  const key = JSON.stringify([jobTitle, description]);
  if (lastDescription?.key !== key) lastDescription = { key, keywords: readKeywords(description, jobTitle) };
  return lastDescription.keywords;
}

function readKeywords(description: string, jobTitle: string): Keyword[] {
  const lines = readDescription(description);
  const required = stripLinks(lines.filter((l) => !l.preferred).map((l) => l.text).join("\n"));
  const preferred = stripLinks(lines.filter((l) => l.preferred).map((l) => l.text).join("\n"));
  // Only a short opening line is a heading. A sentence there is not a title.
  const opening = lines[0]?.text ?? "";
  const title = jobTitle || (opening.split(/\s+/).length <= 7 && !/[.:,]/.test(opening) ? opening : "");

  const keywords: Keyword[] = [];
  for (const skill of SKILLS) {
    const patterns = skillPatterns(skill);
    const inRequired = countMatches(required, patterns);
    const inPreferred = countMatches(preferred, patterns);
    if (!inRequired && !inPreferred) continue;
    const weight =
      KIND_WEIGHT[skill.kind] *
      frequencyBoost(inRequired + inPreferred) *
      (inRequired ? 1 : 0.5) *
      (countMatches(title, patterns) ? 1.4 : 1);
    keywords.push({ term: skill.name, kind: skill.kind, weight, required: inRequired > 0, patterns });
  }
  // The job title has its own check, so it is not also a missing phrase.
  const titleWords = new Set(titleTokens(title));
  keywords.push(
    ...extraTerms(lines, keywords).filter((k) => !titleTokens(k.term).every((word) => titleWords.has(word))),
  );
  return keywords.sort((a, b) => b.weight - a.weight);
}

/* ------------------------------------------------------------- title side -- */

function keywordFor(name: string, weight: number, required: boolean): Keyword {
  const skill = SKILLS.find((s) => s.name === name);
  return skill
    ? { term: name, kind: skill.kind, weight: weight * KIND_WEIGHT[skill.kind], required, patterns: skillPatterns(skill) }
    : { term: name, kind: "hard", weight, required, patterns: [aliasPattern(name)] };
}

export function keywordsFromTitle(target: Pick<Target, "roleId" | "jobTitle" | "fieldId">): {
  keywords: Keyword[];
  roleTitle: string;
} {
  const chosen = findRole(target.roleId)?.role ?? matchRole(target.jobTitle, target.fieldId);
  if (!chosen) return { keywords: [], roleTitle: target.jobTitle };
  return {
    roleTitle: target.jobTitle.trim() || chosen.title,
    keywords: [
      ...chosen.core.map((name) => keywordFor(name, 1, true)),
      ...chosen.plus.map((name) => keywordFor(name, 0.4, false)),
    ],
  };
}

/* ------------------------------------------------------------ resume side -- */

export function matchKeywords(keywords: Keyword[], resumeText: string, evidenceText: string): KeywordResult[] {
  const whole = stripLinks(resumeText);
  const proof = stripLinks(evidenceText);
  return keywords.map((keyword) => {
    const found = countMatches(whole, keyword.patterns) > 0;
    const proven = found && countMatches(proof, keyword.patterns) > 0;
    return { ...keyword, found, evidence: proven ? "experience" : found ? "listed" : "none" };
  });
}

export function keywordCredit(result: KeywordResult): number {
  if (!result.found) return 0;
  // Nobody expects a bullet that "demonstrates" a degree or a soft skill by name.
  if (result.evidence === "experience" || result.kind === "soft" || result.kind === "credential") return 1;
  return LISTED_ONLY_CREDIT;
}
