/**
 * The judgement calls behind the score live in this file. The defaults are
 * shared by every run so the same resume and posting always get the same score.
 */
import type { CategoryId, Mode } from "./types";

/** Share of the overall score per category. Each row must add up to 100. */
export const CATEGORY_WEIGHTS: Record<Mode, Partial<Record<CategoryId, number>>> = {
  jd: { match: 45, fit: 15, content: 18, structure: 12, format: 10 },
  title: { match: 40, fit: 10, content: 22, structure: 16, format: 12 },
  general: { content: 45, structure: 30, format: 25 },
};

/**
 * The highest overall score allowed for a given keyword match (both 0 to 100).
 * Without a ceiling, a tidy resume from an unrelated field still scores around
 * 50 on polish alone, which misleads the person reading it.
 *
 * TODO(you): decide how strict this should be.
 *   Strict:  25 + matchScore        (no matching keywords means at most 25)
 *   Lenient: 55 + matchScore * 0.7  (polish still counts for a lot)
 */
export function relevanceCeiling(matchScore: number): number {
  return Math.min(100, Math.round(30 + matchScore));
}

/**
 * Credit given when a keyword appears only in a skills list or summary and no
 * experience or project bullet demonstrates it. 1 means no penalty.
 */
export const LISTED_ONLY_CREDIT = 0.8;
