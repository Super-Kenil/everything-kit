import { DATE_RANGE, SINGLE_DATE } from "./dates";
import { emptyEntry, emptyResume, type Resume, type ResumeEntry } from "./schema";
import { splitSections } from "./sections";
import { startsWithAction } from "./verbs";

export const BULLET_PREFIX = /^\s*(?:[•●▪■◦‣⁃∙·➢➤►▶✓✔❖*]|-(?=\s)|–(?=\s)|\d{1,2}[.)](?=\s))\s*/;

export const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
export const PHONE = /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?)?\d{3,5}[\s.-]?\d{3,5}(?:[\s.-]?\d{2,4})?/;
export const LINKEDIN = /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[^\s|,;)]+/i;
export const GITHUB = /(?:https?:\/\/)?(?:www\.)?github\.com\/[^\s|,;)]+/i;
const WEBSITE = /(?:https?:\/\/|www\.)[^\s|,;)]+|\b[a-z0-9-]+\.(?:dev|io|me|design|portfolio|app|tech|xyz|vercel\.app|netlify\.app|github\.io)\b(?:\/[^\s|,;)]*)?/i;
const CITY_REGION = /\b[A-Z][a-zA-Z.]+(?:[ -][A-Z][a-zA-Z]+)*,\s*(?:[A-Z]{2}\b|[A-Z][a-zA-Z]+(?:[ -][A-Z][a-zA-Z]+)*)/;

const ROLE_WORDS = /\b(engineer|developer|manager|analyst|designer|consultant|intern|lead|specialist|director|associate|executive|officer|architect|scientist|administrator|coordinator|accountant|nurse|teacher|recruiter|marketer|writer|head|president|founder|assistant|representative|technician|trainee|advisor|strategist|supervisor)\b/i;
const SCHOOL_WORDS = /\b(university|college|institute|school|academy|polytechnic|vidyalaya|iit|nit|iiit)\b/i;
const DEGREE_WORDS = /\b(bachelor|master|b\.?tech|m\.?tech|b\.?e\b|b\.?sc|m\.?sc|bca|mca|mba|bba|b\.?com|m\.?com|ph\.?d|doctorate|diploma|associate degree|high school|higher secondary|senior secondary|b\.?a\b|m\.?a\b|llb|mbbs)/i;

const COMPANY_SUFFIX = /\b(ltd|inc|co|llc|corp|pvt)\.$/i;

type EntryKind = "work" | "school" | "project";

/** Fills profile addresses that the file only held behind clickable words. */
export function withLinks(resume: Resume, links: string[] = []): Resume {
  const find = (pattern: RegExp) => links.find((link) => pattern.test(link))?.replace(/^https?:\/\/(?:www\.)?|\/$/g, "") ?? "";
  const { contact } = resume;
  return {
    ...resume,
    contact: { ...contact, linkedin: contact.linkedin || find(LINKEDIN), github: contact.github || find(/github\.com\/[^/]+\/?$/i) },
  };
}

export function toLines(text: string): string[] {
  return (
    text
      .replace(/\r\n?/g, "\n")
      .replace(/ /g, " ")
      // Some files place the bullet symbol on its own line, above its text.
      .replace(/^[ \t]*([•●▪■◦‣➢►✓❖])[ \t]*\n+(?=\S)/gm, "$1 ")
      .split("\n")
      .map((line) => line.replace(/\t+/g, "  ").replace(/\s+$/g, ""))
  );
}

/** Counts words, ignoring bullet marks and separators. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).length;
}

function stripBullet(line: string): string {
  return line.replace(BULLET_PREFIX, "").trim();
}

function isPhone(candidate: string): boolean {
  const digits = candidate.replace(/\D/g, "").length;
  return digits >= 8 && digits <= 15 && !DATE_RANGE.test(candidate);
}

function findPhone(text: string): string {
  for (const match of text.matchAll(new RegExp(PHONE.source, "g"))) {
    if (isPhone(match[0])) return match[0].trim();
  }
  return "";
}

function parseHeader(header: string[], whole: string, resume: Resume): string[] {
  const headerText = header.join("\n");
  const scope = headerText || whole.slice(0, 600);

  resume.contact.email = (scope.match(EMAIL) ?? whole.match(EMAIL))?.[0] ?? "";
  resume.contact.phone = findPhone(scope) || findPhone(whole.slice(0, 1200));
  resume.contact.linkedin = whole.match(LINKEDIN)?.[0] ?? "";
  resume.contact.github = whole.match(GITHUB)?.[0] ?? "";

  const leftovers: string[] = [];
  const fragments = header
    .flatMap((line) => line.split(/\s*[|•·●♦⋄◇◆∙▪]\s*|\s{3,}/))
    .map((part) => part.trim())
    .filter(Boolean);

  for (const part of fragments) {
    if (EMAIL.test(part) || LINKEDIN.test(part) || GITHUB.test(part)) continue;
    if (findPhone(part)) continue;
    const site = part.match(WEBSITE)?.[0];
    if (site) {
      resume.contact.website ||= site;
      continue;
    }
    if (/^(linkedin|github|portfolio|email|phone|mobile|contact|resume|curriculum vitae|cv)\b:?$/i.test(part)) {
      continue;
    }
    leftovers.push(part);
  }

  const nameIndex = leftovers.findIndex(
    (part) => /^[\p{L}][\p{L}.'’-]*(?:\s+[\p{L}][\p{L}.'’-]*){0,4}$/u.test(part) && part.length <= 48,
  );
  if (nameIndex !== -1) resume.name = leftovers.splice(nameIndex, 1)[0];

  const locationIndex = leftovers.findIndex((part) => CITY_REGION.test(part) && part.length < 60);
  if (locationIndex !== -1) {
    resume.contact.location = leftovers.splice(locationIndex, 1)[0].replace(/^(address|location):\s*/i, "");
  }

  const headlineIndex = leftovers.findIndex((part) => part.length <= 90 && !/[.!?]$/.test(part));
  if (headlineIndex !== -1) resume.headline = leftovers.splice(headlineIndex, 1)[0];

  // Long text sitting above the first heading is usually an unlabelled summary.
  return leftovers.filter((part) => part.split(/\s+/).length > 8);
}

/** Splits "Senior Engineer at Acme, Pune" into its parts. */
function assignTitleLine(entry: ResumeEntry, parts: string[], kind: EntryKind) {
  const pieces = parts
    .flatMap((part) => part.split(/\s*[|•·]\s*|\s+[–—-]\s+|\s+at\s+|\s{2,}/))
    .map((p) => p.replace(/^[,;:()\s]+|[,;:(\s]+$/g, "").trim())
    .filter(Boolean);

  const location = pieces.findIndex(isPlace);
  if (location !== -1) entry.location = pieces.splice(location, 1)[0];

  const titleWords = kind === "school" ? DEGREE_WORDS : ROLE_WORDS;
  let titleIndex = pieces.findIndex((p) => titleWords.test(p) && !(kind === "school" && SCHOOL_WORDS.test(p)));
  if (titleIndex === -1) titleIndex = kind === "school" ? pieces.findIndex((p) => !SCHOOL_WORDS.test(p)) : 0;
  if (titleIndex !== -1 && pieces[titleIndex] !== undefined) entry.title = pieces.splice(titleIndex, 1)[0];
  if (pieces.length) entry.organization = pieces.shift()!;
  if (pieces.length && !entry.location) entry.location = pieces.join(", ");

  // "Engineer, Acme Corp" written on one line with only a comma between them.
  if (!entry.organization && entry.title.includes(",")) {
    const [first, ...rest] = entry.title.split(",");
    entry.title = first.trim();
    entry.organization = rest.join(",").trim();
  }
  // "Acme Corp, Pune" keeps the employer and moves the city to its own field.
  // Projects are skipped: their commas usually list technologies.
  if (kind !== "project" && !entry.location && entry.organization.includes(",")) {
    const [first, ...rest] = entry.organization.split(",");
    const tail = rest.join(",").trim();
    if (!/^(inc|llc|ltd|llp|plc|gmbh|pvt)\b/i.test(tail)) {
      entry.organization = first.trim();
      entry.location = tail;
    }
  }
}

const REGION = /,\s*(?:[A-Z]{2}|India|USA|United States|UK|United Kingdom|Canada|Australia|Germany|France|Singapore|UAE|Netherlands|Ireland|Maharashtra|Karnataka|Delhi|Telangana|Tamil Nadu|Gujarat|Haryana|Uttar Pradesh|West Bengal|Rajasthan|Kerala|Punjab|Madhya Pradesh)$/;

/** True when a fragment of an entry heading is only a place. */
function isPlace(piece: string): boolean {
  if (/^(remote|hybrid|on-?site)$/i.test(piece)) return true;
  if (ROLE_WORDS.test(piece) || SCHOOL_WORDS.test(piece) || DEGREE_WORDS.test(piece)) return false;
  return REGION.test(piece) && new RegExp(`^${CITY_REGION.source}$`).test(piece);
}

/** True when a line is the rest of the bullet above it, wrapped by the layout. */
function continues(bullet: string, line: string): boolean {
  if (/^[a-z(]/.test(line)) return true;
  if (/[.!?:]$/.test(bullet) || ROLE_WORDS.test(line)) return false;
  const words = line.split(/\s+/).length;
  // A long line, or the short tail of a sentence such as "30%."
  return words > 6 || (/[.!?]$/.test(line) && !COMPANY_SUFFIX.test(line));
}

/**
 * Recognises achievement lines even when the file lost its bullet symbols: long
 * prose, a full sentence, or a line that opens with an action verb.
 */
function isDescription(line: string): boolean {
  const words = line.split(/\s+/).length;
  if (words > 14) return true;
  if (words < 5) return false;
  const sentence = /\.$/.test(line) && !COMPANY_SUFFIX.test(line);
  return sentence || startsWithAction(line);
}

/**
 * Groups the lines of a section into entries. A line holding a date, or a short
 * non-bullet line following bullets, starts the next entry.
 */
export function parseEntries(lines: string[], kind: EntryKind): ResumeEntry[] {
  const entries: ResumeEntry[] = [];
  let titleBuffer: string[] = [];
  // The cast stops TypeScript narrowing to null, since `open` assigns inside a closure.
  let entry = null as ResumeEntry | null;
  let hasDate = false;

  const flushTitle = () => {
    if (!entry || !titleBuffer.length) return;
    assignTitleLine(entry, titleBuffer, kind);
    titleBuffer = [];
  };
  const open = () => {
    entry = emptyEntry();
    entries.push(entry);
    hasDate = false;
    return entry;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    if (BULLET_PREFIX.test(raw)) {
      if (!entry) open();
      flushTitle();
      entry!.bullets.push(stripBullet(raw));
      continue;
    }

    const range = line.match(DATE_RANGE);
    const single = range ? null : kind !== "work" || line.length < 60 ? line.match(SINGLE_DATE) : null;
    const dated = range ?? (line.length < 110 ? single : null);

    const last: string | undefined = entry?.bullets.at(-1);
    if (last !== undefined && !dated && continues(last, line)) {
      entry!.bullets[entry!.bullets.length - 1] = `${last} ${line}`;
      continue;
    }

    if (dated) {
      const startsNew = !entry || hasDate || entry.bullets.length > 0;
      if (startsNew) {
        flushTitle();
        open();
      }
      hasDate = true;
      if (range) {
        entry!.start = range[1];
        entry!.end = range[2];
      } else {
        entry!.end = dated[1];
      }
      const rest = line.replace(dated[0], " ").replace(/\(\s*\)/g, " ").trim();
      if (rest) titleBuffer.push(rest);
      continue;
    }

    if (isDescription(line) && entry) {
      flushTitle();
      entry.bullets.push(line);
      continue;
    }

    // A new heading line after bullets (or after a complete entry) opens a new entry.
    if (!entry || entry.bullets.length > 0) {
      flushTitle();
      open();
    } else if (titleBuffer.length >= 3) {
      flushTitle();
    }
    titleBuffer.push(line);
  }
  flushTitle();

  return entries.filter((e) => e.title || e.organization || e.bullets.length);
}

function parseSkills(lines: string[]): Resume["skills"] {
  const groups: Resume["skills"] = [];
  const loose: string[] = [];
  for (const raw of lines) {
    const line = stripBullet(raw);
    if (!line) continue;
    const labelled = line.match(/^([^:]{2,40}):\s*(.+)$/);
    if (labelled) {
      groups.push({ label: labelled[1].trim(), items: labelled[2].trim() });
    } else {
      loose.push(...line.split(/\s*[,|•·;]\s*|\s{3,}/).filter(Boolean));
    }
  }
  if (loose.length) groups.push({ label: "", items: loose.join(", ") });
  return groups;
}

/** Best-effort offline parser. The editor lets the user correct what it misses. */
export function parseResumeText(text: string): Resume {
  const resume = emptyResume();
  const lines = toLines(text);
  const { header, sections } = splitSections(lines);

  // Without any recognised headings only the top few lines are a header.
  const headerLines = sections.length ? header : header.slice(0, 6);
  const unlabelled = parseHeader(headerLines.filter((l) => l.trim()), text, resume);
  const summary: string[] = [...unlabelled];

  for (const section of sections) {
    switch (section.key) {
      case "summary":
        summary.push(...section.lines.map(stripBullet).filter(Boolean));
        break;
      case "experience":
        resume.experience.push(...parseEntries(section.lines, "work"));
        break;
      case "education":
        resume.education.push(...parseEntries(section.lines, "school"));
        break;
      case "projects":
        resume.projects.push(...parseEntries(section.lines, "project"));
        break;
      case "skills":
        resume.skills.push(...parseSkills(section.lines));
        break;
      case "certifications":
        resume.certifications.push(...section.lines.map(stripBullet).filter(Boolean));
        break;
      default: {
        const body = section.lines.map(stripBullet).filter(Boolean);
        if (body.length) resume.extras.push({ title: section.heading, lines: body });
      }
    }
  }

  resume.summary = summary.join(" ").trim();
  return resume;
}
