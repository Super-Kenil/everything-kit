export type SectionKey =
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "projects"
  | "certifications"
  | "other";

/** Headings an ATS commonly recognises, mapped to the section they open. */
const HEADINGS: Record<Exclude<SectionKey, "other">, string[]> = {
  summary: [
    "summary", "professional summary", "career summary", "executive summary", "profile",
    "professional profile", "about", "about me", "objective", "career objective",
  ],
  experience: [
    "experience", "work experience", "professional experience", "employment",
    "employment history", "work history", "career history", "relevant experience",
    "internships", "internship experience", "internship", "experience and internships",
  ],
  education: [
    "education", "academic background", "academics", "academic qualifications",
    "educational qualifications", "education and training", "qualifications",
  ],
  skills: [
    "skills", "technical skills", "core skills", "key skills", "core competencies",
    "competencies", "skills and tools", "technologies", "tools and technologies",
    "areas of expertise", "expertise", "skill set", "skillset", "tech stack",
  ],
  projects: [
    "projects", "personal projects", "academic projects", "key projects",
    "selected projects", "side projects", "portfolio projects",
  ],
  certifications: [
    "certifications", "certificates", "licenses", "licenses and certifications",
    "certifications and licenses", "courses", "training and certifications",
    "courses and certifications",
  ],
};

const OTHER_HEADINGS = [
  "awards", "honors", "honours", "achievements", "accomplishments", "publications",
  "languages", "volunteer", "volunteering", "volunteer experience", "interests", "hobbies",
  "activities", "extracurricular activities", "leadership", "references",
  "positions of responsibility", "awards and achievements", "additional information",
  "personal details", "declaration",
];

const LOOKUP = new Map<string, SectionKey>();
for (const [key, names] of Object.entries(HEADINGS)) {
  for (const name of names) LOOKUP.set(name, key as SectionKey);
}
for (const name of OTHER_HEADINGS) LOOKUP.set(name, "other");

export function normaliseHeading(line: string): string {
  return line
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Returns the section a line opens, or null when the line is ordinary text. */
export function detectHeading(line: string): SectionKey | null {
  const trimmed = line.trim();
  if (trimmed.length < 3 || trimmed.length > 45) return null;
  const direct = LOOKUP.get(normaliseHeading(trimmed));
  if (direct) return direct;
  // Letter-spaced headings such as "E X P E R I E N C E".
  if (/^(?:[A-Za-z&]\s){3,}[A-Za-z]$/.test(trimmed)) {
    const squashed = trimmed.replace(/\s/g, "").toLowerCase();
    for (const [name, key] of LOOKUP) {
      if (name.replace(/\s/g, "") === squashed) return key;
    }
  }
  return null;
}

export interface TextSection {
  key: SectionKey;
  heading: string;
  lines: string[];
}

export interface SectionedText {
  header: string[];
  sections: TextSection[];
}

/**
 * Some layouts put headings in a left margin, so the extracted line reads
 * "EXPERIENCE   Software Developer". Those become two lines.
 */
function separateMarginHeadings(lines: string[]): string[] {
  return lines.flatMap((line) => {
    const parts = line.match(/^\s*(\S.*?)\s{3,}(\S.*)$/);
    // Capitals only, so a sentence that happens to start "Skills" is left alone.
    return parts && parts[1] === parts[1].toUpperCase() && detectHeading(parts[1]) ? [parts[1], parts[2]] : [line];
  });
}

export function splitSections(lines: string[]): SectionedText {
  const header: string[] = [];
  const sections: TextSection[] = [];
  let current: TextSection | null = null;

  for (const line of separateMarginHeadings(lines)) {
    const key = detectHeading(line);
    if (key) {
      current = { key, heading: line.trim().replace(/[:\s]+$/, ""), lines: [] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      header.push(line);
    }
  }
  return { header, sections };
}
