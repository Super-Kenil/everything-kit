import type { FormatSignals } from "../ats/types";

export type Progress = (message: string) => void;

export interface Extraction {
  /** Text in the best reading order we could reconstruct. */
  text: string;
  /** What a simple left-to-right parser would read, when that differs. */
  parserText?: string;
  /** Addresses behind clickable words, which plain text extraction cannot see. */
  links?: string[];
  signals: FormatSignals;
}

export interface ResumeFile extends Extraction {
  fileName: string;
}

/** An error whose message is safe and useful to show to the person. */
export class ExtractError extends Error {}
