import toolsData from "@/data/tools.json";
import catsData from "@/data/categories.json";
import { implementedSlugs } from "@/tools/implemented";

export type CategorySlug =
  | "images"
  | "pdf"
  | "data"
  | "developer"
  | "text"
  | "design"
  | "files"
  | "utilities"
  | "business"
  | "social"
  | "security"
  | "media"
  | "it-tools";

export type Tool = {
  slug: string;
  cat: CategorySlug;
  name: string;
  desc: string;
  icon: string;
  featured: boolean;
  live: boolean;
};

export type Category = {
  slug: CategorySlug;
  index: number;
  label: string;
  title: string;
  desc: string;
  icon: string;
  tools: string[];
};

type RawTool = { s: string; c: string; n: string; d: string; i: string; f?: number };
type RawCat = { slug: string; title: string; desc: string; tools: string[] };

const catLabels: Record<CategorySlug, { label: string; icon: string }> = {
  images: { label: "Images", icon: "image" },
  pdf: { label: "PDF", icon: "file-text" },
  data: { label: "Data", icon: "database" },
  developer: { label: "Developer", icon: "braces" },
  text: { label: "Text", icon: "type" },
  design: { label: "Design", icon: "palette" },
  files: { label: "Files", icon: "folder-open" },
  utilities: { label: "Utilities", icon: "calculator" },
  business: { label: "Business", icon: "briefcase" },
  social: { label: "Social", icon: "megaphone" },
  security: { label: "Security", icon: "shield-check" },
  media: { label: "Media", icon: "film" },
  "it-tools": { label: "IT Tools", icon: "wrench" },
};

export const tools: Tool[] = (toolsData as RawTool[]).map((t) => ({
  slug: t.s,
  cat: t.c as CategorySlug,
  name: t.n,
  desc: t.d,
  icon: t.i,
  featured: !!t.f,
  live: implementedSlugs.has(t.s),
}));

const toolMap = new Map(tools.map((t) => [t.slug, t]));

export const categories: Category[] = (catsData as RawCat[]).map((c, i) => {
  const slug = c.slug as CategorySlug;
  return {
    slug,
    index: i + 1,
    label: catLabels[slug].label,
    title: c.title,
    desc: c.desc,
    icon: catLabels[slug].icon,
    tools: c.tools,
  };
});

const catMap = new Map(categories.map((c) => [c.slug, c]));

export const getTool = (slug: string) => toolMap.get(slug);
export const toolHref = (slug: string) => `/tools/${slug}` as `/tools/${string}`;
export const getCategory = (slug: string) => catMap.get(slug as CategorySlug);

export const toolsIn = (cat: CategorySlug) =>
  (catMap.get(cat)?.tools ?? []).map((s) => toolMap.get(s)).filter((t): t is Tool => !!t);

export const featuredIn = (cat: CategorySlug) => tools.filter((t) => t.cat === cat && t.featured);

export const pick = (slugs: string[]) => slugs.map((s) => toolMap.get(s)).filter((t): t is Tool => !!t);

export const quickActions = pick([
  "photo-editor",
  "image-compress",
  "image-convert",
  "pdf-merge",
  "pdf-split",
  "pdf-compress",
  "csv-studio",
  "json-formatter",
  "password-generator",
  "unit-converter",
  "zip-create",
  "word-counter",
]);

export const mostUsed = pick([
  "photo-editor",
  "image-compress",
  "image-convert",
  "pdf-merge",
  "pdf-editor",
  "pdf-compress",
  "pdf-split",
  "pdf-unlock",
  "json-formatter",
  "regex-tester",
  "diff-checker",
  "qr-generator",
  "password-generator",
  "uuid-generator",
  "base64",
  "timestamp-converter",
]);

export const canonicalAliases: Record<string, string> = {};

export const canonicalSlug = (slug: string) => canonicalAliases[slug] ?? slug;

export const relatedTools = (tool: Tool, n = 8) => {
  const allSame = toolsIn(tool.cat).filter((t) => t.cat === tool.cat);
  const idx = Math.max(0, allSame.findIndex((t) => t.slug === tool.slug));
  const same = allSame.filter((t) => t.slug !== tool.slug && !canonicalAliases[t.slug]);
  const words = new Set(tool.name.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const semantic = [...same]
    .map((t) => ({
      t,
      score: t.name.toLowerCase().split(/\W+/).filter((w) => words.has(w)).length * 3,
    }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.t);

  const picked: Tool[] = [];
  const seen = new Set<string>([tool.slug]);
  const add = (t: Tool | undefined) => {
    if (!t || seen.has(t.slug) || canonicalAliases[t.slug]) return false;
    seen.add(t.slug);
    picked.push(t);
    return true;
  };

  // Reserve guaranteed ring neighbors in the tool's primary category so every page receives steady inlinks.
  const ringTarget = Math.min(4, Math.max(3, Math.floor(n / 2)));
  for (let offset = 1; picked.length < ringTarget && offset < allSame.length; offset++) {
    add(allSame[(idx + offset) % allSame.length]);
  }
  for (const t of semantic) {
    if (picked.length >= n) break;
    add(t);
  }
  for (let offset = 1; picked.length < n && offset < allSame.length; offset++) {
    add(allSame[(idx + offset) % allSame.length]);
  }
  return picked;
};

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\w\s]/g, " ");

export const searchTools = (q: string, limit = 40) => {
  const query = norm(q).trim();
  if (!query) return [];
  const terms = query.split(/\s+/);
  const scored: { t: Tool; s: number }[] = [];
  for (const t of tools) {
    const name = norm(t.name);
    const hay = `${name} ${norm(t.desc)} ${t.cat} ${t.slug.replace(/-/g, " ")}`;
    if (!terms.every((w) => hay.includes(w))) continue;
    let s = 0;
    if (name === query) s += 100;
    if (name.startsWith(query)) s += 50;
    if (name.includes(query)) s += 25;
    for (const w of terms) if (name.split(/\s+/).some((p) => p.startsWith(w))) s += 10;
    if (t.live) s += 4;
    if (t.featured) s += 2;
    scored.push({ t, s });
  }
  return scored.sort((a, b) => b.s - a.s).slice(0, limit).map((x) => x.t);
};

export const totalTools = tools.length;
export const liveCount = tools.filter((t) => t.live).length;
