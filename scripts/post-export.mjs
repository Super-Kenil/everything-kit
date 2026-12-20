import { access, copyFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { writeLlmsFiles } from "./generate-llms.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "dist", "static");

for (const file of ["+not-found.html", "sitemap.xml", "robots.txt", "_headers", "licenses"]) {
  await access(join(outDir, file));
}

await copyFile(join(outDir, "+not-found.html"), join(outDir, "404.html"));
await copyFile(join(root, "LICENSE"), join(outDir, "LICENSE.txt"));
await copyFile(join(root, "THIRD_PARTY_NOTICES.md"), join(outDir, "THIRD_PARTY_NOTICES.md"));
await writeLlmsFiles(outDir);
console.log("Post-export: wrote dist/static/404.html, LICENSE.txt, THIRD_PARTY_NOTICES.md, llms.txt, llms-full.txt, pricing.md");
