import { site } from "@/lib/site";
import { getToolSeo } from "@/data/tool-seo";
import type { Category, CategorySlug, Tool } from "@/lib/registry";
import {
  authorId,
  breadcrumb,
  categoryAppCategories,
  categoryNouns,
  categoryPath,
  homeUrl,
  ogImageUrl,
  orgId,
  sentence,
  toolPath,
  trimMeta,
  uploadHeavyCats,
  websiteId,
} from "@/lib/seo";

const brandSuffixLen = ` | ${site.name}`.length;

export const toolPageTitle = (tool: Tool) => {
  const custom = getToolSeo(tool.slug)?.t;
  if (custom) return custom;
  const name = tool.name.trim();
  const lower = name.toLowerCase();
  const hasFree = /\bfree\b/.test(lower);
  const hasTool = /\btools?\b/.test(lower);
  const candidates = [
    ...(uploadHeavyCats.has(tool.cat) && !hasFree ? [`${name} Free Online, No Upload`] : []),
    ...(!hasFree && !hasTool ? [`${name} Free Online Tool`] : []),
    ...(!hasFree ? [`${name} Free Online`, `${name} (Free)`] : []),
    name,
  ];
  return candidates.find((c) => c.length + brandSuffixLen <= 60) ?? name;
};

export const toolMetaDescription = (tool: Tool) => {
  const custom = getToolSeo(tool.slug)?.d;
  if (custom) return custom;
  const body = sentence(tool.desc);
  const base = `${tool.name}: ${body}`;
  const expanded = `${base} Free online ${categoryNouns[tool.cat]} tool. No signup, no upload, runs privately in your browser.`;
  if (base.length < 55 && expanded.length <= 155) return expanded;
  const suffixes = [
    "Free and private. Runs in your browser with no upload.",
    "Free, runs in your browser.",
    "Free browser tool.",
  ];
  for (const suffix of suffixes) {
    const candidate = `${base} ${suffix}`;
    if (candidate.length <= 155) return candidate;
  }
  return trimMeta(base);
};

export const toolIntro = (tool: Tool): string => {
  const custom = getToolSeo(tool.slug)?.i;
  if (custom) return custom;
  return `${tool.name} is a free ${categoryNouns[tool.cat]} tool that runs inside your browser. ${sentence(tool.desc)} No signup and no upload required.`;
};

export const toolKeywords = (tool: Tool): string[] => getToolSeo(tool.slug)?.k ?? [];

const descPhrase = (text: string) => text.trim().replace(/[.!?]+$/, "");

export const faqsFor = (tool: Tool): [string, string][] => {
  const custom = getToolSeo(tool.slug)?.f;
  if (custom && custom.length > 0) return custom.map(([q = "", a = ""]) => [q, a]);
  return [
    [
      `What does ${tool.name} do?`,
      `${tool.name} is a browser ${categoryNouns[tool.cat]} tool: ${descPhrase(tool.desc)}. It runs locally on your device with no signup or upload.`,
    ],
    [
      `Are my files uploaded when I use ${tool.name}?`,
      `No. ${tool.name} runs inside your browser, so your files and text stay on your device.`,
    ],
  ];
};

const toolFirstStep: Record<CategorySlug, string> = {
  images: "Choose or drop an image (or several files) in the tool above.",
  pdf: "Choose or drop a PDF file in the tool above.",
  data: "Paste your data or choose a CSV/JSON file in the tool above.",
  developer: "Paste, type or generate your input in the tool above.",
  text: "Paste or type your text in the tool above.",
  design: "Adjust the controls in the tool above to design and preview the result.",
  files: "Choose or drop your file or files in the tool above.",
  utilities: "Enter your numbers or values in the tool above.",
  business: "Enter your figures or details in the tool above.",
  social: "Enter your text, image or link in the tool above.",
  security: "Enter or generate your secret or input in the tool above.",
  media: "Choose or drop your audio or video file, or pick a generator option above.",
  "it-tools": "Enter or paste your input in the tool above.",
};

export const toolSteps = (tool: Tool): string[] => {
  const custom = getToolSeo(tool.slug)?.s;
  if (custom && custom.length > 0) return [...custom];
  return [
    toolFirstStep[tool.cat],
    "Adjust the options and see the result update instantly in this tab.",
    "Copy the result or download it to your device.",
  ];
};

export const toolJsonLd = (tool: Tool, cat: Category, faqs: [string, string][]) => {
  const url = toolPath(tool.slug);
  const pageId = `${url}#webpage`;
  const appId = `${url}#app`;
  const faqId = `${url}#faq`;
  const breadcrumbId = `${url}#breadcrumb`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": pageId,
        url,
        name: tool.name,
        description: toolMetaDescription(tool),
        isPartOf: { "@id": websiteId },
        about: { "@id": appId },
        mainEntity: { "@id": appId },
        breadcrumb: { "@id": breadcrumbId },
        inLanguage: "en",
      },
      {
        "@type": "WebApplication",
        "@id": appId,
        name: tool.name,
        description: sentence(tool.desc),
        url,
        image: ogImageUrl,
        applicationCategory: categoryAppCategories[cat.slug],
        operatingSystem: "Any (runs in a web browser)",
        browserRequirements: "Requires JavaScript. Works in Chrome, Safari, Edge and Firefox.",
        isAccessibleForFree: true,
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
        isPartOf: { "@id": websiteId },
        publisher: { "@id": orgId },
        author: { "@id": authorId },
        about: { "@type": "Thing", name: cat.title },
        mainEntityOfPage: { "@id": pageId },
      },
      {
        "@type": "FAQPage",
        "@id": faqId,
        isPartOf: { "@id": pageId },
        mainEntity: faqs.map(([q, a]) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
      breadcrumb(
        [
          { name: site.name, url: homeUrl },
          { name: cat.title, url: categoryPath(cat.slug) },
          { name: tool.name, url },
        ],
        breadcrumbId,
      ),
    ],
  };
};
