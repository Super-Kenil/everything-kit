/**
 * One shape for a parsed resume. Missing values are empty strings or empty
 * arrays so every consumer can read fields without null checks.
 */
export interface ResumeEntry {
  /** Job title, degree, or project name. */
  title: string;
  /** Company, school, or client. */
  organization: string;
  location: string;
  /** Start date as written, e.g. "Mar 2022". */
  start: string;
  /** End date as written, or "Present". */
  end: string;
  bullets: string[];
}

export interface ResumeSkillGroup {
  /** Group name, or empty for a flat list. */
  label: string;
  /** Comma separated skills. */
  items: string;
}

export interface ResumeExtra {
  title: string;
  lines: string[];
}

export interface Resume {
  name: string;
  /** Professional title shown under the name. */
  headline: string;
  contact: {
    email: string;
    phone: string;
    location: string;
    linkedin: string;
    github: string;
    website: string;
  };
  summary: string;
  skills: ResumeSkillGroup[];
  experience: ResumeEntry[];
  projects: ResumeEntry[];
  education: ResumeEntry[];
  certifications: string[];
  extras: ResumeExtra[];
}

export function emptyEntry(): ResumeEntry {
  return { title: "", organization: "", location: "", start: "", end: "", bullets: [] };
}

export function emptyResume(): Resume {
  return {
    name: "",
    headline: "",
    contact: { email: "", phone: "", location: "", linkedin: "", github: "", website: "" },
    summary: "",
    skills: [],
    experience: [],
    projects: [],
    education: [],
    certifications: [],
    extras: [],
  };
}
