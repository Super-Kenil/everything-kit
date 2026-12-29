/** Regressions from layouts that resume builders commonly produce. */
import { describe, expect, test } from "bun:test";
import {
  collapseTracking,
  findColumnGutter,
  readAcross,
  readColumns,
  toTextItems,
  type TextItem,
} from "./extract/pdf-layout";
import { parseResumeText, withLinks } from "./resume/parse-text";

const line = (text: string, x: number, y: number, width: number): TextItem => ({
  text,
  x,
  y,
  width,
  height: 10,
});

describe("spaced-out letters", () => {
  const cases: [string, string][] = [
    ["S K I L L S", "SKILLS"],
    ["M E E R A   N A I R", "MEERA NAIR"],
    ["Plan B and C", "Plan B and C"],
    ["R C", "R C"],
  ];
  for (const [input, output] of cases) {
    test(`reads ${JSON.stringify(input)}`, () => expect(collapseTracking(input)).toBe(output));
  }

  test("keeps a space the file recorded between runs", () => {
    const raw = [
      { str: "Built", transform: [1, 0, 0, 10, 40, 700], width: 22, height: 10 },
      { str: " ", transform: [1, 0, 0, 10, 62, 700], width: 1.5, height: 0 },
      { str: "tools", transform: [1, 0, 0, 10, 63.5, 700], width: 20, height: 10 },
    ];
    expect(readAcross(toTextItems(raw))).toBe("Built tools");
  });
});

describe("sidebar layout with indented bullets", () => {
  // The main column starts at two edges: headings at 228 and bullets at 242.
  const items = Array.from({ length: 24 }, (_, i) => [
    line("Sidebar", 40, 780 - i * 16, 100),
    i % 2
      ? line("A wrapped achievement sentence", 242, 780 - i * 16, 290)
      : line("Role heading", 228, 780 - i * 16, 90),
  ]).flat();

  test("is recognised as two columns", () => {
    expect(findColumnGutter(items, 595)).not.toBeNull();
  });

  test("is not undone by a full-width footer", () => {
    const withFooter = [
      ...items,
      line("References available on request, written across the whole page", 40, 60, 500),
    ];
    const text = readColumns(withFooter, 190);
    expect(text.indexOf("Role heading")).toBeGreaterThan(text.lastIndexOf("Sidebar"));
  });
});

describe("parsing awkward layouts", () => {
  test("separates headings printed in a left margin", () => {
    const resume = parseResumeText(`Sam Lee
sam@example.com
EXPERIENCE   Analyst   Jan 2020 - Dec 2022
Acme Foods
Cut monthly report time by 40% across every regional team by
30%.
SKILLS   Excel, SQL
`);
    expect(resume.headline).toBe("");
    expect(resume.experience[0]).toMatchObject({ title: "Analyst", organization: "Acme Foods" });
    expect(resume.experience[0].bullets).toEqual([
      "Cut monthly report time by 40% across every regional team by 30%.",
    ]);
    expect(resume.skills[0].items).toBe("Excel, SQL");
  });

  test("splits contact lines joined by decorative separators", () => {
    const { contact } = parseResumeText("Sam Lee\nsam@example.com ⋄ +91 90000 11111 ⋄ Bengaluru, India\n");
    expect(contact.location).toBe("Bengaluru, India");
  });

  test("keeps a project's technology list together", () => {
    const [project] = parseResumeText(
      "Sam Lee\nProjects\nTracker | React, Node.js, MongoDB   2022\n• Built it.\n",
    ).projects;
    expect(project).toMatchObject({ organization: "React, Node.js, MongoDB", location: "" });
  });

  test("recovers profile addresses hidden behind clickable words", () => {
    const resume = withLinks(parseResumeText("Sam Lee\nsam@example.com | LinkedIn | GitHub\n"), [
      "https://www.linkedin.com/in/sam-lee/",
      "https://github.com/samlee/tracker",
      "https://github.com/samlee",
    ]);
    expect(resume.contact.linkedin).toBe("linkedin.com/in/sam-lee");
    expect(resume.contact.github).toBe("github.com/samlee");
  });
});
