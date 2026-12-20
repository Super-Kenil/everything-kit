import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { site } from "../src/lib/site.ts";
import { implementedSlugs } from "../src/tools/implemented.ts";
import toolsData from "../src/data/tools.json" with { type: "json" };
import catsData from "../src/data/categories.json" with { type: "json" };

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const labels = {
  images: "Images",
  pdf: "PDF",
  data: "Data",
  developer: "Developer",
  text: "Text",
  design: "Design",
  files: "Files",
  utilities: "Utilities",
  business: "Business",
  social: "Social",
  security: "Security",
  media: "Media",
  "it-tools": "IT Tools",
};

const toolBySlug = new Map(toolsData.map((t) => [t.s, t]));
const categories = catsData.map((c) => ({
  slug: c.slug,
  label: labels[c.slug] ?? c.slug,
  title: c.title,
  desc: c.desc,
  tools: c.tools.map((s) => toolBySlug.get(s)).filter(Boolean),
}));
const totalTools = toolsData.length;
const liveCount = toolsData.filter((t) => implementedSlugs.has(t.s)).length;
const toolUrl = (slug) => `${site.url}/tools/${slug}`;
const catUrl = (slug) => `${site.url}/${slug}`;
const toolLine = (t) => `- [${t.n}](${toolUrl(t.s)}): ${t.d}`;

export function buildLlmsFiles() {
  const categoryList = categories
    .map((c) => `- [${c.title}](${catUrl(c.slug)}): ${c.desc} (${c.tools.length} tools)`)
    .join("\n");

  const index = `# ${site.name}

> ${site.name} is a free collection of ${totalTools} browser-based tools across ${categories.length} categories: ${categories.map((c) => c.label).join(", ")}. Every tool runs locally in the browser, so files and text are never uploaded, there is no sign-up, and tools keep working offline after the first visit.

## Key facts

- Price: Free. No account, no watermark, no daily limits.
- Privacy: Files and text are processed on the user's device; nothing is uploaded.
- Tools: ${totalTools} tools in ${categories.length} categories (${liveCount} implemented and live).
- Offline: Works offline after the first load.
- Platforms: Any modern browser (Chrome, Safari, Edge, Firefox) on phone, tablet or desktop.
- Android: Native Android app is in development; the web app is the current production release.

## Key pages

- [Home](${site.url}/): Overview and category browser.
- [All tool reference](${site.url}/llms-full.txt): Every tool with its category and description.
- [Pricing](${site.url}/pricing.md): Machine-readable pricing facts.
- [Sitemap](${site.url}/sitemap.xml): XML list of all category and tool URLs.
- [Privacy](${site.url}/privacy): How local processing works and what leaves the browser.
- [Contact](${site.url}/contact): Feedback and bug reports for ${site.author}.
- [GitHub](${site.github}): Source code and issue tracker.
- [Report an issue](${site.issuesUrl}): Bug reports and tool requests.

## Categories

${categoryList}

## Tools

${categories
  .map(
    (c) =>
      `### ${c.title} (${c.tools.length} tools)\n\n${c.tools.map(toolLine).join("\n")}`,
  )
  .join("\n\n")}
`;

  const full = `# ${site.name} — Full tool reference

> ${site.description} Free, no sign-up, no upload: everything runs in the browser.

${categories
  .map(
    (c) =>
      `## ${c.title}\n\n${c.desc}\n\nCategory page: ${catUrl(c.slug)}\n\n${c.tools
        .map(
          (t) =>
            `### ${t.n}\n\n- URL: ${toolUrl(t.s)}\n- Category: ${c.label}\n- What it does: ${t.d}\n- Cost: Free\n- Account: Not required\n- Processing: Local in the browser (no upload)\n- Offline: Works after first visit\n- Live: ${implementedSlugs.has(t.s) ? "Yes" : "No (in development)"}`,
        )
        .join("\n\n")}`,
  )
  .join("\n\n")}
`;

  const pricing = `# Pricing — ${site.name}

${site.name} is free to use. There are no paid plans, subscriptions, accounts, watermarks or per-file limits.

## Free

- Price: $0
- Account: Not required
- Limits: No per-file or daily limits from the service; processing is limited only by the device's memory
- Tools: ${totalTools} tools in ${categories.length} categories
- Privacy: Runs in the browser; files and text are not uploaded
- Offline: Works offline after the first visit
- Website: ${site.url}/
`;

  return {
    "llms.txt": index,
    "llms-full.txt": full,
    "pricing.md": pricing,
  };
}

export async function writeLlmsFiles(outDir) {
  await mkdir(outDir, { recursive: true });
  const files = buildLlmsFiles();
  for (const [name, content] of Object.entries(files)) {
    await writeFile(join(outDir, name), content, "utf8");
  }
  return Object.keys(files);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const names = await writeLlmsFiles(join(root, "public"));
  console.log(`Generated ${names.join(", ")} in public/ (${totalTools} tools, ${categories.length} categories)`);
}
