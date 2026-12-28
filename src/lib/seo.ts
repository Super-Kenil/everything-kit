import { site } from "@/lib/site";
import type { Category, CategorySlug, Tool } from "@/lib/registry";

export const homeUrl = `${site.url}/`;
export const contactUrl = `${site.url}/contact`;
export const privacyUrl = `${site.url}/privacy`;
export const ogImageUrl = `${site.url}/og-image.png`;
export const ogImageAlt = `${site.name}: Free online tools that run on your device`;
export const twitterCreator = (() => {
  const handle = site.authorX.split("/").filter(Boolean).pop();
  return handle ? `@${handle}` : undefined;
})();
export const homeTitle = `Free Online Browser Tools, No Upload | ${site.name}`;
export const privacyDescription = `Read the ${site.name} privacy policy: files stay in your browser with no uploads, no account and no cloud processing. Analytics details included.`;
export const contactDescription = `Contact ${site.author}, the developer of ${site.name}. Email ${site.email}, report bugs, request tools or ask questions on GitHub.`;
export const toolPath = (slug: string) => `${site.url}/tools/${slug}`;
export const categoryPath = (slug: string) => `${site.url}/${slug}`;

export const orgId = `${site.url}/#organization`;
export const websiteId = `${site.url}/#website`;
export const authorId = `${site.url}/#author`;
export const logoId = `${site.url}/#logo`;

const categoryNouns: Record<CategorySlug, string> = {
  images: "image",
  pdf: "PDF",
  data: "data",
  developer: "developer",
  text: "text",
  design: "design",
  files: "file",
  utilities: "utility",
  business: "business",
  social: "social media",
  security: "security",
  media: "media",
  "it-tools": "IT",
};

const categoryPageTitles: Record<CategorySlug, string> = {
  images: "Free Online Image Tools, No Upload",
  pdf: "Free Online PDF Tools, No Upload",
  data: "Free Online Data, CSV & JSON Tools",
  developer: "Free Online Developer Tools, Private",
  text: "Free Online Text Tools, No Upload",
  design: "Free Online Design & CSS Tools",
  files: "Free Online File Tools, No Upload",
  utilities: "Free Online Calculators & Utilities",
  business: "Free Online Business Tools, Private",
  social: "Free Online Social Media Tools",
  security: "Free Privacy & Security Tools",
  media: "Free Online Audio & Video Tools",
  "it-tools": "Free Online IT Tools, No Upload",
};

const categoryAppCategories: Record<CategorySlug, string> = {
  images: "MultimediaApplication",
  pdf: "UtilitiesApplication",
  data: "DeveloperApplication",
  developer: "DeveloperApplication",
  text: "UtilitiesApplication",
  design: "DesignApplication",
  files: "UtilitiesApplication",
  utilities: "UtilitiesApplication",
  business: "BusinessApplication",
  social: "UtilitiesApplication",
  security: "SecurityApplication",
  media: "MultimediaApplication",
  "it-tools": "DeveloperApplication",
};

const uploadHeavyCats = new Set<CategorySlug>(["images", "pdf", "files", "media", "data", "security"]);
const brandSuffixLen = ` | ${site.name}`.length;

export const categoryNoun = (cat: Category) => categoryNouns[cat.slug];
export const categoryPageTitle = (cat: Category) => categoryPageTitles[cat.slug];

export const toolPageTitle = (tool: Tool) => {
  const name = tool.name.trim();
  const lower = name.toLowerCase();
  const hasFree = /\bfree\b/.test(lower);
  const hasTool = /\btools?\b/.test(lower);
  const candidates = [
    ...(uploadHeavyCats.has(tool.cat) && !hasFree ? [`${name} - Free Online, No Upload`] : []),
    ...(!hasFree && !hasTool ? [`${name} - Free Online Tool`] : []),
    ...(!hasFree ? [`${name} - Free Online`, `${name} (Free)`] : []),
    name,
  ];
  return candidates.find((c) => c.length + brandSuffixLen <= 60) ?? name;
};

export const sentence = (text: string) => {
  const clean = text.trim().replace(/[.!?]+$/, "");
  return clean ? `${clean}.` : "";
};

export const trimMeta = (text: string, max = 155) => {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > 80 ? space : max - 1).replace(/[\s,.;:!?-]+$/, "")}…`;
};

export const categoryMetaDescription = (cat: Category, count: number) => {
  const base = `${count} free ${categoryNoun(cat)} tools. ${sentence(cat.desc)}`;
  const suffixes = [
    "No sign-up, no upload, runs in your browser.",
    "No upload, runs in your browser.",
    "Runs in your browser.",
  ];
  for (const suffix of suffixes) {
    const candidate = `${base} ${suffix}`;
    if (candidate.length <= 155) return candidate;
  }
  return trimMeta(`${base} ${suffixes[suffixes.length - 1]}`);
};

export const toolMetaDescription = (tool: Tool) => {
  const body = sentence(tool.desc);
  const base = `${tool.name}: ${body}`;
  const expanded = `${base} Free online ${categoryNouns[tool.cat]} tool. No sign-up, no upload, runs privately in your browser.`;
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

const descPhrase = (text: string) => text.trim().replace(/[.!?]+$/, "");

export const faqsFor = (tool: Tool): [string, string][] => [
  [
    `What does ${tool.name} do?`,
    `${tool.name} is a browser-based ${categoryNouns[tool.cat]} tool: ${descPhrase(tool.desc)}. It runs locally on your device with no sign-up or upload.`,
  ],
  [
    `Is ${tool.name} free?`,
    `Yes. ${tool.name} is free to use with no account, watermark or daily limits.`,
  ],
  [
    `Are my files uploaded when I use ${tool.name}?`,
    `No. ${tool.name} runs entirely in your browser, so your files and text stay on your device and are never uploaded.`,
  ],
  [
    `Does ${tool.name} work on phones and offline?`,
    `Yes. ${tool.name} works in Chrome, Safari, Edge and Firefox on iPhone, Android, Mac, Windows and Linux, and keeps working offline after the first visit.`,
  ],
];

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
  media: "Choose or drop your audio/video file, or use a generator option, in the tool above.",
  "it-tools": "Enter or paste your input in the tool above.",
};

export const toolSteps = (tool: Tool): string[] => [
  toolFirstStep[tool.cat],
  "Adjust the options and see the result update instantly in this tab.",
  "Copy the result or download it to your device.",
];

export const siteJsonLd = () => ({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": orgId,
      name: site.name,
      url: homeUrl,
      logo: {
        "@type": "ImageObject",
        "@id": logoId,
        url: `${site.url}/icons/icon-512.png`,
        contentUrl: `${site.url}/icons/icon-512.png`,
        width: 512,
        height: 512,
        caption: site.name,
      },
      image: { "@id": logoId },
      description: site.description,
      email: site.email,
      founder: { "@id": authorId },
      sameAs: [site.github],
    },
    {
      "@type": "Person",
      "@id": authorId,
      name: site.author,
      url: site.authorUrl,
      email: site.email,
      sameAs: [site.authorUrl, site.authorX],
      worksFor: { "@id": orgId },
    },
    {
      "@type": "WebSite",
      "@id": websiteId,
      name: site.name,
      url: homeUrl,
      description: site.description,
      inLanguage: "en",
      publisher: { "@id": orgId },
      author: { "@id": authorId },
    },
  ],
});

const breadcrumb = (items: { name: string; url: string }[], id?: string) => ({
  "@type": "BreadcrumbList",
  ...(id ? { "@id": id } : {}),
  itemListElement: items.map((item, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: item.name,
    item: item.url,
  })),
});

export const homeJsonLd = (categories: Category[], description = site.description) => {
  const pageId = `${site.url}/#webpage`;
  const listId = `${site.url}/#categories`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": pageId,
        url: homeUrl,
        name: homeTitle,
        description,
        isPartOf: { "@id": websiteId },
        about: { "@id": orgId },
        inLanguage: "en",
        mainEntity: { "@id": listId },
      },
      {
        "@type": "ItemList",
        "@id": listId,
        name: `${site.name} categories`,
        numberOfItems: categories.length,
        isPartOf: { "@id": websiteId },
        itemListElement: categories.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: c.title,
          url: categoryPath(c.slug),
        })),
      },
    ],
  };
};

export const categoryJsonLd = (cat: Category, tools: Tool[]) => {
  const url = categoryPath(cat.slug);
  const pageId = `${url}#webpage`;
  const listId = `${url}#tools`;
  const breadcrumbId = `${url}#breadcrumb`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": pageId,
        name: cat.title,
        description: categoryMetaDescription(cat, tools.length),
        url,
        isPartOf: { "@id": websiteId },
        about: { "@type": "Thing", name: cat.title },
        inLanguage: "en",
        mainEntity: { "@id": listId },
        breadcrumb: { "@id": breadcrumbId },
      },
      {
        "@type": "ItemList",
        "@id": listId,
        numberOfItems: tools.length,
        isPartOf: { "@id": pageId },
        itemListElement: tools.map((t, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: t.name,
          description: t.desc,
          url: toolPath(t.slug),
        })),
      },
      breadcrumb(
        [
          { name: site.name, url: homeUrl },
          { name: cat.title, url },
        ],
        breadcrumbId,
      ),
    ],
  };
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

export const contactJsonLd = () => {
  const url = contactUrl;
  const breadcrumbId = `${url}#breadcrumb`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ContactPage",
        "@id": `${url}#webpage`,
        url,
        name: `Contact ${site.author} & Report Issues | ${site.name}`,
        description: contactDescription,
        isPartOf: { "@id": websiteId },
        about: { "@id": authorId },
        mainEntity: { "@id": authorId },
        breadcrumb: { "@id": breadcrumbId },
        inLanguage: "en",
      },
      breadcrumb(
        [
          { name: site.name, url: homeUrl },
          { name: "Contact", url },
        ],
        breadcrumbId,
      ),
    ],
  };
};

export const privacyJsonLd = () => {
  const url = privacyUrl;
  const breadcrumbId = `${url}#breadcrumb`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: `Privacy Policy & Local Processing | ${site.name}`,
        description: privacyDescription,
        isPartOf: { "@id": websiteId },
        about: { "@id": orgId },
        breadcrumb: { "@id": breadcrumbId },
        inLanguage: "en",
      },
      breadcrumb(
        [
          { name: site.name, url: homeUrl },
          { name: "Privacy", url },
        ],
        breadcrumbId,
      ),
    ],
  };
};
