import { site } from "@/lib/site";
import type { Category, CategorySlug, Tool } from "@/lib/registry";

export const homeUrl = `${site.url}/`;
export const allToolsUrl = `${site.url}/all-tools`;
export const contactUrl = `${site.url}/contact`;
export const privacyUrl = `${site.url}/privacy`;
export const ogImageUrl = `${site.url}/og-image.png`;
export const ogImageAlt = `${site.name}: Free online tools that run on your device`;
export const twitterCreator = (() => {
  const handle = site.authorX.split("/").filter(Boolean).pop();
  return handle ? `@${handle}` : undefined;
})();
export const homeTitle = `Free Online Browser Tools, No Upload | ${site.name}`;
export const allToolsDescription = (count: number, catCount: number) =>
  `Browse all ${count} free online tools across ${catCount} categories. Every tool runs privately in your browser with no signup and no file upload.`;
export const privacyDescription = `Read the ${site.name} privacy policy: files stay in your browser with no uploads, no account and no cloud processing. Analytics details included.`;
export const contactDescription = `Contact ${site.author}, the developer of ${site.name}. Email ${site.email}, report bugs, request tools or ask questions on GitHub.`;
export const toolPath = (slug: string) => `${site.url}/tools/${slug}`;
export const categoryPath = (slug: string) => `${site.url}/${slug}`;

export const orgId = `${site.url}/#organization`;
export const websiteId = `${site.url}/#website`;
export const authorId = `${site.url}/#author`;
export const logoId = `${site.url}/#logo`;

export const categoryNouns: Record<CategorySlug, string> = {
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

export const categoryAppCategories: Record<CategorySlug, string> = {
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

export const uploadHeavyCats = new Set<CategorySlug>(["images", "pdf", "files", "media", "data", "security"]);

export const categoryNoun = (cat: Category) => categoryNouns[cat.slug];
export const categoryPageTitle = (cat: Category) => categoryPageTitles[cat.slug];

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
    "No signup, no upload, runs in your browser.",
    "No upload, runs in your browser.",
    "Runs in your browser.",
  ];
  for (const suffix of suffixes) {
    const candidate = `${base} ${suffix}`;
    if (candidate.length <= 155) return candidate;
  }
  return trimMeta(`${base} ${suffixes[suffixes.length - 1]}`);
};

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

export const breadcrumb = (items: { name: string; url: string }[], id?: string) => ({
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

export const allToolsJsonLd = (categories: Category[]) => {
  const url = allToolsUrl;
  const breadcrumbId = `${url}#breadcrumb`;
  const listId = `${url}#categories`;
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${url}#webpage`,
        url,
        name: `All Free Online Tools | ${site.name}`,
        description: allToolsDescription(
          new Set(categories.flatMap((c) => c.tools)).size,
          categories.length,
        ),
        isPartOf: { "@id": websiteId },
        inLanguage: "en",
        mainEntity: { "@id": listId },
        breadcrumb: { "@id": breadcrumbId },
      },
      {
        "@type": "ItemList",
        "@id": listId,
        name: `${site.name} tool categories`,
        numberOfItems: categories.length,
        itemListElement: categories.map((c, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: c.title,
          url: categoryPath(c.slug),
        })),
      },
      breadcrumb(
        [
          { name: site.name, url: homeUrl },
          { name: "All tools", url },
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
