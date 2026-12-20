# AI SEO / AI visibility plan — Everything Kit

Audited 2026-12-20 against the live site (https://everything.sknl.dev) and this repo (`migrate/one` branch).

## 1. Audit findings (live site)

| Item | Status | Evidence |
|---|---|---|
| Live build matches this repo | **No** | Live serves Next.js (`/_next/static/...`, RSC payload) while this repo is the One static export. The One export is not what is deployed. |
| `/sitemap.xml` | **404** | Live fetch returned 404; Google/Bing have no sitemap to discover all tool URLs. |
| `robots.txt` | Weak | Live only returns Cloudflare's content-signals comment block: no `User-agent` rules and no `Sitemap:` line. Repo `public/robots.txt` is correct but not deployed. |
| Canonical / Open Graph | Missing on live tool pages | No `rel="canonical"` and no `og:title` in `/tools/pdf-merge` HTML. |
| Structured data | Partial | Live has `WebApplication` only; no `FAQPage`, `BreadcrumbList`, `Organization`, `WebSite`, or `ItemList`. |
| `llms.txt` / `llms-full.txt` / `pricing.md` | **404** | Not present on live before this change. |
| Tool count drift | Minor | Live says 577 tools / 13 categories; repo data has 576. |
| AI crawler access | Allowed | Wildcard `Allow: /`; no WAF/bot challenge seen on HTML fetches. Cloudflare replaces live robots.txt — check **AI Crawl Control / Managed robots.txt** in Cloudflare dashboard so it does not override the sitemap line. |
| Indexing check | Inconclusive | External search endpoints (Bing RSS, DDG, Brave, Mojeek) were bot-blocked from this environment. Verify manually in Bing Webmaster Tools + Google Search Console. |

Content structure on tool pages (code review, One build): unique H1 per tool, "How to use" steps, FAQ accordion, related links, footer categories — all server-rendered (SSG) and extractable.

## 2. What was implemented in this repo

- **Structured data** (`src/lib/seo.ts`, `src/components/seo/JsonLd.tsx`)
  - Site-wide `Organization` + `WebSite` in root layout.
  - Tool pages: `WebApplication` (with `isAccessibleForFree`, `$0` offer, publisher, `isPartOf`) + `FAQPage` + `BreadcrumbList`.
  - Category pages: `CollectionPage` + `ItemList` of tools + `BreadcrumbList`.
  - Home: `ItemList` of 13 categories.
- **Tool page content**: direct-answer intro sentence and an "At a glance" facts block (price, privacy, platform, offline) — self-contained extractable facts.
- **Meta**: `robots` (`index,follow,max-image-preview:large,max-snippet:-1`), `og:type`, `og:site_name`, `og:locale`, `twitter:card`/`title`/`description`; canonical kept.
- **AI/machine-readable files**
  - `/llms.txt` and `/llms-full.txt` generated from `tools.json` + `categories.json` by `scripts/generate-llms.mjs` (`bun run seo`); regenerated into `dist/static` on every `bun run export` via `scripts/post-export.mjs`.
  - `/pricing.md`: free, no account, no limits, local processing.
  - `_headers`: correct `Content-Type` + 1h cache for those three files.
  - `robots.txt`: comments clarifying AI crawlers allowed under wildcard; sitemap kept.
- **Smoke checks** added to README for llms/pricing/canonical/JSON-LD after deploy.

Not changed: no content was written "for AI" separately from human pages; no crawler is blocked (all AI search/assistant/training bots allowed by wildcard, so ChatGPT/Perplexity/Claude can retrieve and cite tool pages).

## 3. Deploy blockers / next actions (in order)

1. **Deploy the One export** to the `everything-kit` Cloudflare Pages project (currently live is the old Next.js build). `bun run check:web && bun run export && bun run deploy` from `main` after merging `migrate/one`.
2. In Cloudflare dashboard, disable any managed robots.txt override that strips `Sitemap:` (or configure it to include the sitemap).
3. Submit `https://everything.sknl.dev/sitemap.xml` in Google Search Console and Bing Webmaster Tools (Bing powers ChatGPT/Copilot retrieval).
4. Re-run the README smoke checks; confirm `llms.txt`, `pricing.md`, `sitemap.xml` are 200 and tool HTML has canonical + JSON-LD.
5. Check Google Search Console → Search Console **Generative AI performance report** (impressions for AI Overviews/AI Mode) and Bing Webmaster Tools AI performance after indexing.

## 4. Monitoring & attribution

No analytics package is installed in this repo. Current live Next.js has only Cloudflare's beacon.

Minimum setup (privacy-friendly, no code):
- Enable **Cloudflare Web Analytics** for `everything.sknl.dev`; track referrals whose referrer contains `chatgpt.com`, `perplexity.ai`, `claude.ai`, `copilot.microsoft.com`, `gemini.google.com`, `google.com` (AI Mode params), `bing.com` (Copilot).
- Add GA4 only if deeper attribution is needed; create a custom channel group for the same referrers and a `Last non-direct click` report — AI answers often cause **branded search / direct visits later**, so also track branded search impressions/clicks in GSC and Bing.
- DIY AI citation check (monthly, 3-5 runs per prompt, record mention rate with sample size):
  - Problem-aware: "how to merge PDFs without uploading", "compress PDF free no upload", "remove image metadata online"
  - Solution-aware: "free online tools no upload", "browser based PDF tools privacy", "online tools that work offline"
  - Product-aware: "Everything Kit vs iLovePDF", "Is Everything Kit free?", "Everything Kit review"
  - Brand: "everything.sknl.dev", "Everything Kit PDF merge"
- Tools: Otterly AI / Peec AI / ZipTie / LLMrefs (or manual spreadsheet). Track: cited? which URL? which competitors cited? recommendation vs. mere citation?

## 5. Third-party presence (where AI looks besides the site)

Citation ≠ recommendation; shortlists lean on third-party consensus. For a free privacy-first toolkit:
- **Reddit** — participate genuinely in r/privacy, r/webdev, r/productivity, r/selfhosted with useful answers linking the tool when relevant.
- **Review/directory sites** — Product Hunt, AlternativeTo, Slant, SaaSHub, privacy tools lists (Privacy Guides community), Awesome lists on GitHub (self-hosted/privacy tools) via a PR.
- **Tech press / blogs** — pitch "free browser-only toolkit, 576 tools, no uploads" to privacy/productivity newsletters and dev blogs; offer a concrete testable claim (works offline, no upload, open source Apache-2.0).
- **YouTube** — no tool-specific videos exist; create short "how to X without uploading" demos; titles, descriptions, chapters and transcripts are what AI reads.
- **GitHub** — publish/link the repo from the site footer (check Apache-2.0 LICENSE is the only current reference; a public repo link is a trusted source AI can cite).
- Ensure every third-party profile uses the same one-line positioning: "576 free browser tools; files never uploaded; works offline."

## 6. Content roadmap (only after deploy)

- Top 20 commercial-intent tools: add tool-specific details from the actual implementation (input formats, file size limits, options, outputs, browser caveats). Current 3-step + 3-FAQ template is identical across 576 pages; thin/duplicated text is the main scaled-content risk and the biggest citation gap vs. dedicated competitors.
- Add comparison pages for high-intent queries (e.g., "Merge PDF in your browser vs upload-based tools", "Compress PDF without uploading") — factual, not self-promotional listicles (those backfire for recommendations).
- Add visible `Last updated` dates to tool/category pages once content is genuinely edited, and `dateModified` in schema.
- Watch ChatGPT's shift toward `site:`/official retrieval: keep official product/docs/pricing pages open and indexable (already done).
