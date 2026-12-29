import { yearsCovered } from "../resume/dates";
import type { Resume } from "../resume/schema";
import { startsWithAction } from "../resume/verbs";
import { keywordCredit } from "./keywords";
import { titleTokens } from "./taxonomy";
import type { Check, FormatSignals, KeywordResult } from "./types";

export interface Document {
  text: string;
  resume: Resume;
  words: number;
  bullets: string[];
}

const clamp = (value: number) => Math.max(0, Math.min(1, value));
const percent = (value: number) => `${Math.round(value * 100)}%`;
const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/* ------------------------------------------------------------------ match -- */

function coverage(results: KeywordResult[]): number {
  const total = results.reduce((sum, r) => sum + r.weight, 0);
  return total ? results.reduce((sum, r) => sum + r.weight * keywordCredit(r), 0) / total : 0;
}

function list(results: KeywordResult[], limit = 8): string {
  const names = results.slice(0, limit).map((r) => r.term);
  const rest = results.length - names.length;
  return names.join(", ") + (rest > 0 ? ` and ${rest} more` : "");
}

export function matchChecks(results: KeywordResult[]): Check[] {
  const groups = [
    { id: "required", label: "Must-have keywords", points: 70, items: results.filter((r) => r.required && r.kind !== "soft" && r.kind !== "phrase") },
    { id: "preferred", label: "Nice-to-have keywords", points: 15, items: results.filter((r) => !r.required && r.kind !== "soft" && r.kind !== "phrase") },
    { id: "domain", label: "Posting vocabulary", points: 8, items: results.filter((r) => r.kind === "phrase") },
    { id: "soft", label: "Working-style keywords", points: 7, items: results.filter((r) => r.kind === "soft") },
  ];

  return groups
    .filter((group) => group.items.length)
    .map((group) => {
      const missing = group.items.filter((r) => !r.found);
      const unproven = group.items.filter((r) => r.evidence === "listed" && keywordCredit(r) < 1);
      const found = group.items.length - missing.length;
      let fix = "";
      if (missing.length) {
        fix = `If you have used them, add: ${list(missing)}. Never add a skill you cannot discuss in an interview.`;
      } else if (unproven.length) {
        fix = `Show these inside a job or project bullet, not only in a list: ${list(unproven)}.`;
      }
      return {
        id: `match-${group.id}`,
        label: group.label,
        points: group.points,
        ratio: coverage(group.items),
        detail: `${found} of ${group.items.length} found${unproven.length ? `, ${unproven.length} not shown in any bullet` : ""}.`,
        fix,
      };
    });
}

/* -------------------------------------------------------------------- fit -- */

const EDUCATION_LEVELS = [
  { level: 4, label: "doctorate", pattern: /\b(ph\.?\s?d|doctorate|doctoral)\b/i },
  { level: 3, label: "master's degree", pattern: /\b(master(?:'|’)?s?(?: degree| of)|m\.?tech|m\.?sc|mba|mca|m\.?com|post[\s-]?graduate)\b/i },
  { level: 2, label: "bachelor's degree", pattern: /\b(bachelor(?:'|’)?s?(?: degree| of)?|b\.?tech|b\.?sc|bca|bba|b\.?com|b\.e\.|undergraduate degree|llb|mbbs)\b/i },
  { level: 1, label: "diploma", pattern: /\b(diploma|associate(?:'|’)?s degree)\b/i },
];

export function requiredYears(description: string): number | null {
  const matches = [
    ...description.matchAll(/(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?(?:years?|yrs?)\b(?=[^.\n]{0,60}\b(?:experience|exp)\b)/gi),
    ...description.matchAll(/\bexperience\b[^.\n\d]{0,30}(\d{1,2})\s*(?:\+|plus)?\s*(?:(?:-|–|to)\s*\d{1,2}\s*)?(?:years?|yrs?)/gi),
  ].map((m) => Number(m[1]));
  const sensible = matches.filter((n) => n > 0 && n <= 30);
  return sensible.length ? Math.max(...sensible) : null;
}

export function fitChecks(doc: Document, targetTitle: string, description: string): Check[] {
  const checks: Check[] = [];
  const wanted = titleTokens(targetTitle);

  if (wanted.length) {
    const share = (text: string) => {
      const have = new Set(titleTokens(text));
      return wanted.filter((t) => have.has(t)).length / wanted.length;
    };
    const headline = share(doc.resume.headline);
    const anywhere = Math.max(headline, ...doc.resume.experience.map((e) => share(e.title)), share(doc.resume.summary));
    const ratio = clamp(headline * 0.5 + anywhere * 0.5);
    checks.push({
      id: "fit-title",
      label: "Job title alignment",
      points: 50,
      ratio,
      detail:
        ratio >= 0.99
          ? `Your headline and history both reflect "${targetTitle}".`
          : anywhere >= 0.99
            ? `"${targetTitle}" appears in your resume but not in the headline.`
            : `Your resume does not clearly say "${targetTitle}".`,
      fix: ratio >= 0.99 ? "" : `Put "${targetTitle}" in the headline under your name, if it honestly describes the work you do or are moving into.`,
    });
  }

  const years = requiredYears(description);
  if (years !== null) {
    const have = yearsCovered(doc.resume.experience);
    checks.push({
      id: "fit-years",
      label: "Years of experience",
      points: 35,
      ratio: clamp(have / years),
      detail: `The posting asks for ${years}+ years. Dated roles on your resume add up to about ${have}.`,
      fix: have >= years ? "" : "Give every role a month and year for start and end. Include internships and freelance work that count. If you are short, lead with projects that show the same level of work.",
    });
  }

  const wantedLevel = [...EDUCATION_LEVELS].reverse().find((e) => e.pattern.test(description));
  if (wantedLevel) {
    const educationText = doc.resume.education.map((e) => `${e.title} ${e.organization} ${e.bullets.join(" ")}`).join(" ") || doc.text;
    const have = EDUCATION_LEVELS.find((e) => e.pattern.test(educationText));
    const meets = (have?.level ?? 0) >= wantedLevel.level;
    checks.push({
      id: "fit-education",
      label: "Education requirement",
      points: 15,
      ratio: meets ? 1 : have ? 0.5 : 0,
      detail: meets ? `Meets the ${wantedLevel.label} the posting mentions.` : `The posting mentions a ${wantedLevel.label} and none was clearly found.`,
      fix: meets ? "" : "Write the degree in full (for example, Bachelor of Technology in Computer Science) with the institution and year.",
    });
  }
  return checks;
}

/* ---------------------------------------------------------------- content -- */

const WEAK_PHRASES = /\b(responsible for|duties includ(?:ed|e)|worked on|working on|helped (?:with|to)?|involved in|tasked with|assisted with|participated in|in charge of)\b/i;
const CLICHES = /\b(hard[\s-]?working|team player|go[\s-]getter|self[\s-]motivated|results[\s-]driven|detail[\s-]oriented|synergy|think outside the box|dynamic individual|passionate individual|rockstar|ninja|guru)\b/gi;
const PRONOUNS = /(?<![\w/])(I|me|my|myself|I(?:'|’)m|I(?:'|’)ve)(?![\w/])/g;
const QUANTIFIED = /(?:\d+(?:\.\d+)?\s?(?:%|x\b|k\b|m\b|\+|percent|lakh|crore|million|billion|hours?|days?|weeks?|ms\b|users?|customers?|clients?|people|members?|projects?|requests?))|[$₹€£]\s?\d|\b\d{2,}\b/i;

export function isQuantified(bullet: string): boolean {
  return QUANTIFIED.test(bullet.replace(/\b(?:19|20)\d{2}\b/g, ""));
}

export function contentChecks(doc: Document): Check[] {
  const { bullets, text } = doc;
  const checks: Check[] = [];

  if (bullets.length < 3) {
    checks.push({
      id: "content-bullets",
      label: "Achievement bullets",
      points: 70,
      ratio: bullets.length / 6,
      detail: `Only ${plural(bullets.length, "bullet point")} detected under experience and projects.`,
      fix: "Describe each role and project with 3 to 5 bullet points, one result per bullet.",
    });
  } else {
    const strong = bullets.filter(startsWithAction);
    const numbers = bullets.filter(isQuantified);
    const lengths = bullets.map((b) => b.split(/\s+/).length);
    const awkward = bullets.filter((_, i) => lengths[i] < 6 || lengths[i] > 35);
    const weak = bullets.filter((b) => WEAK_PHRASES.test(b));

    checks.push(
      {
        id: "content-numbers",
        label: "Measurable results",
        points: 35,
        ratio: clamp(numbers.length / bullets.length / 0.5),
        detail: `${numbers.length} of ${bullets.length} bullets include a number (${percent(numbers.length / bullets.length)}). Aim for half.`,
        fix: "Add scale or outcome: how many users, how much faster, how much money, how often. Use only figures you can defend.",
        examples: bullets.filter((b) => !isQuantified(b)).slice(0, 3),
      },
      {
        id: "content-verbs",
        label: "Strong opening verbs",
        points: 25,
        ratio: clamp(strong.length / bullets.length / 0.8),
        detail: `${strong.length} of ${bullets.length} bullets open with an action verb.`,
        fix: "Start each bullet with what you did: Built, Reduced, Led, Launched, Reconciled.",
        examples: bullets.filter((b) => !startsWithAction(b)).slice(0, 3),
      },
      {
        id: "content-weak",
        label: "Passive phrasing",
        points: 15,
        ratio: clamp(1 - (weak.length / bullets.length) * 3),
        detail: weak.length ? `${plural(weak.length, "bullet")} use phrases such as "responsible for" or "worked on".` : "No passive filler found.",
        fix: weak.length ? "Replace the duty with the result. 'Responsible for reports' becomes 'Built 12 weekly reports used by the sales team'." : "",
        examples: weak.slice(0, 3),
      },
      {
        id: "content-length",
        label: "Bullet length",
        points: 10,
        ratio: clamp(1 - (awkward.length / bullets.length) * 1.5),
        detail: awkward.length ? `${plural(awkward.length, "bullet")} are shorter than 6 or longer than 35 words.` : "Bullets are a readable length.",
        fix: awkward.length ? "Keep each bullet to one or two lines: action, scope, result." : "",
        examples: awkward.slice(0, 2),
      },
    );
  }

  const pronouns = text.match(PRONOUNS)?.length ?? 0;
  const cliches = [...new Set((text.match(CLICHES) ?? []).map((c) => c.toLowerCase()))];
  checks.push(
    {
      id: "content-pronouns",
      label: "First-person wording",
      points: 7,
      ratio: clamp(1 - Math.max(0, pronouns - 1) / 6),
      detail: pronouns > 1 ? `Found ${pronouns} uses of I, me or my.` : "Written without personal pronouns.",
      fix: pronouns > 1 ? "Drop the pronouns: 'I managed a team' becomes 'Managed a team'." : "",
    },
    {
      id: "content-cliches",
      label: "Empty buzzwords",
      points: 8,
      ratio: clamp(1 - cliches.length / 3),
      detail: cliches.length ? `Found: ${cliches.join(", ")}.` : "No stock buzzwords found.",
      fix: cliches.length ? "Cut them and show the quality through a specific result." : "",
    },
  );
  return checks;
}

/* -------------------------------------------------------------- structure -- */

export function structureChecks(doc: Document): Check[] {
  const { resume, words } = doc;
  const { contact } = resume;
  const dated = resume.experience.filter((e) => e.start && e.end);
  const links = contact.linkedin || contact.github || contact.website;
  const check = (id: string, label: string, points: number, ratio: number, detail: string, fix: string): Check => ({
    id: `structure-${id}`,
    label,
    points,
    ratio,
    detail,
    fix: ratio >= 1 ? "" : fix,
  });

  const lengthRatio = words < 150 ? 0.2 : words < 300 ? 0.65 : words <= 900 ? 1 : words <= 1200 ? 0.7 : 0.3;

  return [
    check("name", "Name at the top", 8, resume.name ? 1 : 0, resume.name ? `Read as "${resume.name}".` : "No name could be read at the top.", "Put your full name on the first line, on its own."),
    check("email", "Email address", 14, contact.email ? 1 : 0, contact.email || "No email address found.", "Add a plain-text email near your name."),
    check("phone", "Phone number", 10, contact.phone ? 1 : 0, contact.phone || "No phone number found.", "Add a phone number with country code."),
    check("location", "Location", 5, contact.location ? 1 : 0, contact.location || "No city found.", "Add your city and country or state. Many searches filter by location."),
    check("links", "LinkedIn or portfolio", 5, links ? 1 : 0, links || "No profile link found.", "Add your LinkedIn URL as visible text, not hidden behind an icon."),
    check(
      "experience",
      "Experience section",
      18,
      resume.experience.length ? 1 : resume.projects.length ? 0.6 : 0,
      resume.experience.length ? `${plural(resume.experience.length, "role")} read.` : "No experience section was recognised.",
      "Use the heading 'Experience'. Without work history, add internships and keep a strong 'Projects' section.",
    ),
    check("education", "Education section", 10, resume.education.length ? 1 : 0, resume.education.length ? `${plural(resume.education.length, "entry")} read.` : "No education section was recognised.", "Add a section headed 'Education'."),
    check("skills", "Skills section", 12, resume.skills.length ? 1 : 0, resume.skills.length ? "Skills section found." : "No skills section was recognised.", "Add a section headed 'Skills' listing tools and abilities as plain text."),
    check("summary", "Summary", 6, resume.summary ? 1 : 0, resume.summary ? "Summary found." : "No summary at the top.", "Add two or three lines naming your role, years of experience and strongest results."),
    ...(resume.experience.length
      ? [check("dates", "Dated roles", 12, dated.length / resume.experience.length, `${dated.length} of ${resume.experience.length} roles have a start and end date.`, "Write dates as 'Mar 2022 - Present' on the same line as each role.")]
      : []),
    check(
      "length",
      "Length",
      10,
      lengthRatio,
      `${words} words.`,
      words < 300 ? "Add detail: most strong one-page resumes run 350 to 700 words." : "Trim older or weaker material. Aim for under 900 words.",
    ),
  ];
}

/* ----------------------------------------------------------------- format -- */

const FILE_SCORES: Record<string, number> = {
  docx: 1, pdf: 1, txt: 0.8, odt: 0.6, rtf: 0.6, md: 0.4, html: 0.3,
};

export function formatChecks(doc: Document, signals: FormatSignals): Check[] {
  // Pasted text says nothing about the file, so there is nothing to judge.
  if (signals.fileKind === "paste") return [];

  const garbled = (doc.text.match(/[-�]|\(cid:\d+\)/g) ?? []).length;
  const checks: Check[] = [
    {
      id: "format-text",
      label: "Selectable text",
      points: 35,
      ratio: 1,
      detail: "Text can be read directly from the file.",
      fix: "",
    },
    {
      id: "format-file",
      label: "File type",
      points: 15,
      ratio: FILE_SCORES[signals.fileKind] ?? 0.5,
      detail: `Uploaded as ${signals.fileKind.toUpperCase()}.`,
      fix: (FILE_SCORES[signals.fileKind] ?? 0) < 1 ? "Send a DOCX or a text-based PDF unless the posting asks for something else." : "",
    },
    {
      id: "format-columns",
      label: "Single column layout",
      points: 25,
      ratio: signals.multiColumn ? 0.25 : 1,
      detail: signals.multiColumn ? "Text appears to be arranged in side-by-side columns, which can be read in the wrong order." : "Reads top to bottom in one column.",
      fix: signals.multiColumn ? "Move sidebar content into the main column." : "",
    },
    {
      id: "format-characters",
      label: "Clean characters",
      points: 15,
      ratio: clamp(1 - garbled / 10),
      detail: garbled ? `${plural(garbled, "character")} could not be decoded, often from icon fonts.` : "No unreadable symbols.",
      fix: garbled ? "Remove icon fonts and decorative symbols. Use standard fonts and round bullets." : "",
    },
  ];

  if (signals.hiddenRegions.length) {
    checks.push({
      id: "format-hidden",
      label: "Text in skipped areas",
      points: 15,
      ratio: 0.2,
      detail: `Text sits in a ${signals.hiddenRegions.join(" and ")}, which many parsers ignore.`,
      fix: "Move names, contact details and content into the main body of the page.",
    });
  }
  if (signals.tableCount || signals.fileKind === "docx") {
    checks.push({
      id: "format-tables",
      label: "No tables",
      points: 10,
      ratio: signals.tableCount ? 0.3 : 1,
      detail: signals.tableCount ? `Found ${plural(signals.tableCount, "table")}.` : "No tables found.",
      fix: signals.tableCount ? "Replace tables with ordinary paragraphs and bullets." : "",
    });
  }
  if (signals.imageCount) {
    checks.push({
      id: "format-images",
      label: "Photos and graphics",
      points: 8,
      ratio: 0.4,
      detail: `Found ${plural(signals.imageCount, "image")}. Anything inside an image is invisible to the parser.`,
      fix: "Remove photos, logos and skill bars. Write the information as text.",
    });
  }
  if (signals.pageCount) {
    checks.push({
      id: "format-pages",
      label: "Page count",
      points: 10,
      ratio: signals.pageCount <= 2 ? 1 : signals.pageCount === 3 ? 0.5 : 0.2,
      detail: `${plural(signals.pageCount, "page")}.`,
      fix: signals.pageCount > 2 ? "Cut to one or two pages." : "",
    });
  }
  return checks;
}
