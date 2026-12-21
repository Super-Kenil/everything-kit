import { site } from "@/lib/site";
import type { Category, CategorySlug, Tool } from "@/lib/registry";

export const homeUrl = `${site.url}/`;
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

export const categoryNoun = (cat: Category) => categoryNouns[cat.slug];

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

export const categoryMetaDescription = (cat: Category, count: number) =>
  trimMeta(`${count} free ${categoryNoun(cat)} tools. ${sentence(cat.desc)} No sign-up, no upload, runs in your browser.`);

export const toolMetaDescription = (tool: Tool) =>
  trimMeta(`${tool.name}: ${sentence(tool.desc)} Free and private. Runs in your browser with no upload.`);

export const faqsFor = (tool: Tool): [string, string][] => [
  [
    `Is ${tool.name} free?`,
    `Yes. ${tool.name} is free with no account, no watermark and no daily limits. The only limit is your device's memory.`,
  ],
  [
    "Is my data sent to a server?",
    `No. ${tool.name} runs entirely in your browser on your own device, so your files and text are never uploaded. After the first visit it even works offline.`,
  ],
  [
    "Does it work on phones?",
    "Yes. It works in any modern browser, Chrome, Safari, Edge or Firefox, on iPhone, Android, Mac, Windows and Linux, with nothing to install.",
  ],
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
      founder: { "@id": authorId },
      sameAs: [site.github, site.authorUrl, site.authorX],
    },
    {
      "@type": "Person",
      "@id": authorId,
      name: site.author,
      url: site.authorUrl,
      email: site.email,
      sameAs: [site.authorUrl, site.authorX, site.github],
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

export const homeJsonLd = (categories: Category[]) => {
  const pageId = `${site.url}/#webpage`;
  const listId = `${site.url}/#categories`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": pageId,
        url: homeUrl,
        name: `${site.name}: Free Online Tools`,
        description: site.description,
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
        description: sentence(cat.desc),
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
        applicationCategory: "UtilitiesApplication",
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
  const url = `${site.url}/contact`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ContactPage",
        "@id": `${url}#webpage`,
        url,
        name: `Contact ${site.author}`,
        description: `Contact ${site.author}, the developer of ${site.name}. Email ${site.email}, report bugs, request tools or ask questions on GitHub.`,
        isPartOf: { "@id": websiteId },
        about: { "@id": authorId },
        mainEntity: { "@id": authorId },
        inLanguage: "en",
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: site.name, item: homeUrl },
            { "@type": "ListItem", position: 2, name: "Contact", item: url },
          ],
        },
      },
    ],
  };
};

export const privacyJsonLd = () => {
  const url = `${site.url}/privacy`;
  const description = `How ${site.name} keeps your files on your device: no uploads, no account and no cloud processing.`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        "@id": `${url}#webpage`,
        url,
        name: `Privacy — ${site.name}`,
        description,
        isPartOf: { "@id": websiteId },
        about: { "@id": orgId },
        inLanguage: "en",
        breadcrumb: {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: site.name, item: homeUrl },
            { "@type": "ListItem", position: 2, name: "Privacy", item: url },
          ],
        },
      },
    ],
  };
};
