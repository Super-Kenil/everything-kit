import { access, copyFile, readdir, readFile, writeFile } from "node:fs/promises";
import { execSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeLlmsFiles } from "./generate-llms.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "dist", "static");

function gitLastmod(relPath) {
  try {
    const out = execSync(`git log -1 --format=%cs -- "${relPath}"`, { cwd: root, encoding: "utf8" }).trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(out) ? out : null;
  } catch {
    return null;
  }
}

async function addSitemapLastmod() {
  const smPath = join(outDir, "sitemap.xml");
  let xml = await readFile(smPath, "utf8");
  const defaultMod = gitLastmod("src/data/tools.json") ?? new Date().toISOString().slice(0, 10);
  const seoMod = gitLastmod("src/data/tool-seo") ?? gitLastmod("src/lib/seo.ts") ?? defaultMod;
  const pageMods = {
    "/": gitLastmod("src/components/screens/HomeScreen.web.tsx") ?? defaultMod,
    "/all-tools": gitLastmod("src/components/screens/AllToolsScreen.web.tsx") ?? defaultMod,
    "/privacy": gitLastmod("src/components/screens/PrivacyScreen.web.tsx") ?? defaultMod,
    "/contact": gitLastmod("src/components/screens/ContactScreen.web.tsx") ?? defaultMod,
  };
  const catMod = gitLastmod("src/data/categories.json") ?? defaultMod;
  const toolMod = seoMod > defaultMod ? seoMod : defaultMod;

  xml = xml.replace(/<url>\s*<loc>([^<]+)<\/loc>([\s\S]*?)<\/url>/g, (match, loc, rest) => {
    if (rest.includes("<lastmod>")) return match;
    let pathname = "/";
    try {
      pathname = new URL(loc).pathname;
    } catch {}
    const lastmod =
      pageMods[pathname] ??
      (pathname.startsWith("/tools/") ? toolMod : catMod);
    return `<url>\n    <loc>${loc}</loc>\n    <lastmod>${lastmod}</lastmod>${rest}</url>`;
  });
  await writeFile(smPath, xml, "utf8");
}

async function collectHtmlFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectHtmlFiles(full)));
    } else if (entry.name.endsWith(".html")) {
      files.push(full);
    }
  }
  return files;
}

async function preloadPrimaryFont() {
  const chunksDir = join(outDir, "c");
  let fontFile = null;
  try {
    const items = await readdir(chunksDir);
    fontFile = items.find((f) => /geist-latin-wght-normal\.woff2$/.test(f)) ?? null;
  } catch {
    return;
  }
  if (!fontFile) return;
  const preloadTag = `<link rel="preload" as="font" type="font/woff2" crossorigin href="/c/${fontFile}"/>`;
  const htmlFiles = await collectHtmlFiles(outDir);
  let patched = 0;
  for (const file of htmlFiles) {
    if (file.endsWith("/offline.html") || file.endsWith("\\offline.html")) continue;
    const html = await readFile(file, "utf8");
    if (html.includes(fontFile) && html.includes('as="font"')) continue;
    const next = html.replace("</head>", `${preloadTag}</head>`);
    if (next !== html) {
      await writeFile(file, next, "utf8");
      patched++;
    }
  }
  console.log(`Post-export: added font preload for /c/${fontFile} to ${patched} HTML files`);
}

async function buildServiceWorker() {
  const versionRaw = JSON.parse(await readFile(join(outDir, "version.json"), "utf8"));
  const cacheVersion = `v1-${String(versionRaw.version ?? Date.now()).replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const indexHtml = await readFile(join(outDir, "index.html"), "utf8");
  const referencedChunks = [...new Set(indexHtml.match(/\/(?:c|assets)\/[A-Za-z0-9._-]+\.(?:js|css|woff2)/g) ?? [])].sort();

  const coreShell = [
    "/",
    "/offline",
    "/manifest.webmanifest",
    "/favicon.ico",
    "/favicon.svg",
    "/logo.svg",
    "/icons/favicon-16x16.png",
    "/icons/favicon-32x32.png",
    "/icons/apple-touch-icon.png",
    "/icons/icon-192.png",
    "/icons/icon-512.png",
    "/icons/icon-maskable-192.png",
    "/icons/icon-maskable-512.png",
  ];

  const candidates = [...new Set([...coreShell, ...referencedChunks])];
  const precacheUrls = [];
  for (const url of candidates) {
    const filePath =
      url === "/"
        ? join(outDir, "index.html")
        : url === "/offline"
          ? join(outDir, "offline.html")
          : join(outDir, url.slice(1));
    await access(filePath);
    precacheUrls.push(url);
  }

  const template = await readFile(join(root, "public", "sw.js"), "utf8");
  if (
    !template.includes('"__EK_CACHE_VERSION__"') ||
    !template.includes("/*__EK_PRECACHE_URLS__*/[]") ||
    !template.includes("const IS_STAMPED = false;")
  ) {
    throw new Error("Service worker template placeholders missing in public/sw.js");
  }

  const stamped = template
    .replace('"__EK_CACHE_VERSION__"', JSON.stringify(cacheVersion))
    .replace("/*__EK_PRECACHE_URLS__*/[]", JSON.stringify(precacheUrls, null, 2))
    .replace("const IS_STAMPED = false;", "const IS_STAMPED = true;");

  if (
    stamped.includes('"__EK_CACHE_VERSION__"') ||
    stamped.includes("/*__EK_PRECACHE_URLS__*/[]") ||
    stamped.includes("const IS_STAMPED = false;")
  ) {
    throw new Error("Failed to stamp all placeholders in dist/static/sw.js");
  }

  await writeFile(join(outDir, "sw.js"), stamped, "utf8");
  console.log(`Post-export: stamped dist/static/sw.js (${cacheVersion}, ${precacheUrls.length} precached URLs)`);
}

for (const file of ["+not-found.html", "sitemap.xml", "robots.txt", "_headers", "licenses", "offline.html", "manifest.webmanifest", "sw.js"]) {
  await access(join(outDir, file));
}

await copyFile(join(outDir, "+not-found.html"), join(outDir, "404.html"));
await copyFile(join(root, "LICENSE"), join(outDir, "LICENSE.txt"));
await copyFile(join(root, "THIRD_PARTY_NOTICES.md"), join(outDir, "THIRD_PARTY_NOTICES.md"));
await addSitemapLastmod();
await preloadPrimaryFont();
await buildServiceWorker();
await writeLlmsFiles(outDir);
console.log("Post-export: wrote dist/static/404.html, LICENSE.txt, THIRD_PARTY_NOTICES.md, sitemap.xml (with lastmod), sw.js, llms.txt, llms-full.txt, pricing.md");
