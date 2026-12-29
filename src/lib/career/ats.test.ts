import { describe, expect, test } from "bun:test";
import { analyze } from "./ats/analyze";
import { requiredYears } from "./ats/checks";
import { countMatches, keywordsFromDescription, skillPatterns } from "./ats/keywords";
import { SKILLS } from "./ats/skills";
import { FIELDS, matchRole } from "./ats/taxonomy";
import { plainSignals, type Target } from "./ats/types";
import { CATEGORY_WEIGHTS } from "./ats/weights";
import { FRONTEND_JD, NURSE_JD, STRONG_RESUME, WEAK_RESUME } from "./test-fixtures";

const jd = (jobDescription: string): Target => ({
  mode: "jd",
  jobDescription,
  jobTitle: "",
  fieldId: "software",
  roleId: "",
});
const run = (text: string, target: Target, signals = plainSignals("pdf")) =>
  analyze({ text, target, signals });
const skill = (name: string) => skillPatterns(SKILLS.find((s) => s.name === name)!);

describe("taxonomy", () => {
  test("only references skills that exist", () => {
    const known = new Set(SKILLS.map((s) => s.name));
    const unknown = FIELDS.flatMap((f) => f.roles.flatMap((r) => [...r.core, ...r.plus])).filter(
      (n) => !known.has(n),
    );
    expect(unknown).toEqual([]);
  });

  test("has no duplicate skill names", () => {
    const names = SKILLS.map((s) => s.name);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  test("matches typed job titles to known roles", () => {
    expect(matchRole("Sr. Front End Engineer", "software")?.id).toBe("frontend");
    expect(matchRole("Underwater Basket Weaver")).toBeNull();
  });

  test("keeps each weight row at 100", () => {
    for (const row of Object.values(CATEGORY_WEIGHTS)) {
      expect(Object.values(row).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });
});

describe("keyword matching", () => {
  const cases: [string, string, number][] = [
    ["Java", "JavaScript developer", 0],
    ["Java", "Java, Spring", 1],
    ["JavaScript", "Built with Node.js", 0],
    ["C++", "C++ and Python", 1],
    ["Go", "Ready to go the extra mile", 0],
    ["Go", "Languages: Python, Go, Rust", 1],
    ["REST APIs", "the rest of the team", 0],
    ["REST APIs", "Designed REST services", 1],
    ["Excel", "We want you to excel in sales", 0],
    ["React", "Built apps in React Native", 0],
    ["Kubernetes", "Deployed on k8s", 1],
  ];
  for (const [name, text, expected] of cases) {
    test(`${name} in ${JSON.stringify(text)}`, () => {
      expect(Math.min(countMatches(text, skill(name)), 1)).toBe(expected);
    });
  }

  test("separates required skills from nice-to-haves", () => {
    const keywords = keywordsFromDescription(FRONTEND_JD);
    const find = (term: string) => keywords.find((k) => k.term === term);
    expect(find("React")?.required).toBe(true);
    expect(find("GraphQL")?.required).toBe(false);
    expect(find("React")!.weight).toBeGreaterThan(find("GraphQL")!.weight);
    expect(find("Recruitment")).toBeUndefined();
  });

  test("does not report pieces of a recognised skill as extra keywords", () => {
    const terms = keywordsFromDescription(
      "Requirements: CI/CD pipelines, Next.js and REST APIs. Good CI/CD habits.",
    ).map((k) => k.term);
    expect(terms).toContain("CI/CD");
    expect(terms).not.toEqual(expect.arrayContaining(["CI"]));
    expect(terms).not.toEqual(expect.arrayContaining(["CD"]));
  });

  test("does not list the job title as a missing phrase", () => {
    const terms = keywordsFromDescription(
      "Frontend Developer\nWe need a Frontend Developer who knows React.",
      "Frontend Developer",
    ).map((k) => k.term);
    expect(terms).not.toContain("frontend developer");
  });

  test("still picks up unfamiliar product names", () => {
    const terms = keywordsFromDescription(
      "Requirements: experience with PostHog and cold chain compliance, cold chain audits.",
    ).map((k) => k.term);
    expect(terms).toEqual(expect.arrayContaining(["PostHog", "cold chain"]));
  });

  test("reads the years asked for", () => {
    expect(requiredYears("3+ years of experience with React")).toBe(3);
    expect(requiredYears("Experience: 5-8 years")).toBe(5);
    expect(requiredYears("We were founded 12 years ago.")).toBeNull();
  });
});

describe("scoring", () => {
  const strong = run(STRONG_RESUME, jd(FRONTEND_JD));

  test("scores a well matched resume highly", () => {
    expect(strong.overall).toBeGreaterThanOrEqual(80);
  });

  test("ranks a weak resume far below it", () => {
    expect(run(WEAK_RESUME, jd(FRONTEND_JD)).overall).toBeLessThan(35);
  });

  test("caps a polished resume aimed at the wrong job", () => {
    const wrong = run(STRONG_RESUME, jd(NURSE_JD));
    expect(wrong.overall).toBeLessThan(45);
    expect(wrong.cappedAt).not.toBeNull();
  });

  test("reports missing keywords", () => {
    const missing = strong.keywords.filter((k) => !k.found).map((k) => k.term);
    expect(missing).toEqual(expect.arrayContaining(["GraphQL", "AWS"]));
    expect(missing).not.toContain("React");
  });

  test("raises the score when a missing keyword is added", () => {
    const better = STRONG_RESUME.replace("REST APIs\n", "REST APIs, GraphQL, AWS\n");
    expect(run(better, jd(FRONTEND_JD)).overall).toBeGreaterThan(strong.overall);
  });

  test("lowers the score for a multi-column file", () => {
    const signals = { ...plainSignals("pdf"), multiColumn: true };
    expect(run(STRONG_RESUME, jd(FRONTEND_JD), signals).overall).toBeLessThan(strong.overall);
  });

  test("orders fixes by the points they recover", () => {
    const points = run(WEAK_RESUME, jd(FRONTEND_JD)).fixes.map((f) => f.points);
    expect(points).toEqual([...points].sort((a, b) => b - a));
  });

  test("never promises more points than are missing", () => {
    for (const report of [strong, run(WEAK_RESUME, jd(FRONTEND_JD))]) {
      const raw = report.categories.reduce((sum, c) => sum + (c.score * c.weight) / 100, 0);
      const promised = report.fixes.reduce((sum, f) => sum + f.points, 0);
      expect(promised).toBeLessThanOrEqual(100 - raw + 1.5);
    }
  });

  test("scores against a job title alone", () => {
    const report = run(STRONG_RESUME, { ...jd(""), mode: "title", roleId: "frontend" });
    expect(report.targetLabel).toBe("Frontend Developer");
    expect(report.overall).toBeGreaterThan(70);
  });

  test("skips keyword and file checks when there is nothing to judge", () => {
    const report = run(STRONG_RESUME, { ...jd(""), mode: "general" }, plainSignals("paste"));
    expect(report.categories.map((c) => c.id)).toEqual(["content", "structure"]);
    expect(report.categories.reduce((sum, c) => sum + c.weight, 0)).toBeCloseTo(100);
  });

  test("includes file checks for a general check on an uploaded file", () => {
    const report = run(STRONG_RESUME, { ...jd(""), mode: "general" }, plainSignals("pdf"));
    expect(report.categories.map((c) => c.id)).toEqual(["content", "structure", "format"]);
  });

  test("stays within 0 and 100 for empty input", () => {
    const report = run("", jd(""));
    expect(report.overall).toBeGreaterThanOrEqual(0);
    expect(report.overall).toBeLessThanOrEqual(20);
  });

  test("uses extracted links when visible text hides profile addresses", () => {
    const hidden = STRONG_RESUME.replace(
      "linkedin.com/in/asha-verma | github.com/ashaverma",
      "LinkedIn | GitHub",
    );
    const report = analyze({
      text: hidden,
      target: jd(FRONTEND_JD),
      signals: plainSignals("pdf"),
      links: ["https://www.linkedin.com/in/asha-verma/", "https://github.com/ashaverma"],
    });
    const structure = report.categories.find((c) => c.id === "structure");
    const links = structure?.checks.find((c) => c.id === "structure-links");
    expect(links?.ratio).toBe(1);
  });
});
