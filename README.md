# Everything Kit

629 free, private browser tools across 13 categories (PDF, images, data, developer, text, design, files, utilities, business, social, security, media and IT tools). Everything runs client-side; nothing is uploaded.

An open-source version of [jellykit.site](https://jellykit.site) and a faster version of [transform.tools](https://transform.tools).

Live site: [https://everything.sknl.dev](https://everything.sknl.dev)

Some tools are network clients by design (for example HTTP Client sends the request you compose directly from your browser to the URL you choose). See the in-app [Privacy](https://everything.sknl.dev/privacy) page for details.

## Trailer

[Watch the trailer (`everything-kit-reel.mp4`)](./assets/everything-kit-reel.mp4)

<video src="./assets/everything-kit-reel.mp4" controls width="480"></video>

## Highlights

- **Private by default:** Every tool runs client-side in your browser; files and text are never uploaded to a server.
- **Fast static export:** Built with [One](https://onestack.dev) (`ssg` render mode) and React 19, with each tool lazy-loaded via `src/tools/loader.web.tsx`.
- **Self-contained assets:** Fonts (`Geist`, `Geist Mono`), FIGlet fonts, and the `pdf.js` worker (`public/pdf.worker.min.mjs`) are bundled locally instead of fetched from CDNs.
- **Transparent licensing:** Licensed under GPL-3.0, with third-party licenses collected in `public/licenses/` (served at `/licenses/`) and documented in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Getting started

Requires [Bun](https://bun.sh) `>= 1.5.0` (the `postinstall` script copies the `pdf.js` worker into `public/`).

```bash
bun install
bun run dev        # http://localhost:3003
```

### Common commands

```bash
bun run build          # production build
bun run export         # static export to dist/static/ + post-export files
bun run start          # serve the built app locally
bun run check          # type/lint/build checks (also check:web)
bun run seo            # regenerate public/llms.txt, llms-full.txt and pricing.md
bun run deploy         # export and deploy staging branch to Cloudflare Pages
bun run deploy:prod    # export and deploy main branch to Cloudflare Pages (main only)
```

## Adding a tool

1. Create the tool component in `src/tools/<slug>.web.tsx`.
2. Add its metadata entry (`s`, `c`, `n`, `d`, `i`, and optional `f: 1` for featured) to [`src/data/tools.json`](src/data/tools.json).
3. Add the slug to the appropriate category (and any cross-listed categories) in [`src/data/categories.json`](src/data/categories.json).
4. Add the slug to `implementedSlugs` in [`src/tools/implemented.ts`](src/tools/implemented.ts).
5. Register a lazy loader entry for the slug in [`src/tools/loader.web.tsx`](src/tools/loader.web.tsx).
6. Run `bun run seo` to update `public/llms.txt`, `public/llms-full.txt`, and `public/pricing.md`, then verify with `bun run check`.

## Self-hosting & configuration

Site branding, URLs, author links, and storage prefix live in [`src/lib/site.ts`](src/lib/site.ts). App routes, SSG sitemap exclusions, and build-time security scan are configured in [`one.config.ts`](one.config.ts).

### Deploying

`bun run export` builds a complete static site into `dist/static/` and runs [`scripts/post-export.mjs`](scripts/post-export.mjs), which copies `404.html`, `LICENSE.txt`, and `THIRD_PARTY_NOTICES.md` and regenerates `llms.txt`, `llms-full.txt`, and `pricing.md`.

- **Cloudflare Pages:** [`wrangler.jsonc`](wrangler.jsonc) points `pages_build_output_dir` to `./dist/static`. Use `bun run deploy` (from any branch, targets `staging`) or `bun run deploy:prod` (enforces `main`). Security and cache headers are applied from [`public/_headers`](public/_headers).
- **Other static hosts:** Serve `dist/static/` with clean URLs / directory indexes, `404.html`, and the headers defined in [`public/_headers`](public/_headers) (including `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Cross-Origin-Opener-Policy`, `Referrer-Policy`, `Permissions-Policy`, and HSTS).

## Tools

Browse all 629 tools by category:

<details>
<summary><strong>Image Tools</strong> (86)</summary>

Edit, convert, optimize and transform images on-device.

- [Photo Editor](https://everything.sknl.dev/tools/photo-editor) — Crop, adjust, filter, annotate and layer photos
- [Screenshot Studio](https://everything.sknl.dev/tools/screenshot-studio) — Frame screenshots with backgrounds, shadows and annotations
- [Image Compressor](https://everything.sknl.dev/tools/image-compress) — Make images smaller with a live quality preview
- [Image Converter](https://everything.sknl.dev/tools/image-convert) — Convert between PNG, JPEG, WebP and AVIF
- [Image Resizer](https://everything.sknl.dev/tools/image-resize) — Resize by pixels or percentage with aspect lock
- [Remove Metadata](https://everything.sknl.dev/tools/remove-metadata) — Strip EXIF and GPS data without re-encoding
- [Image Cropper](https://everything.sknl.dev/tools/image-crop) — Crop to any aspect ratio, then export
- [Image Rotator](https://everything.sknl.dev/tools/image-rotate) — Rotate, flip and straighten images
- [Image Metadata](https://everything.sknl.dev/tools/image-metadata) — Inspect EXIF, camera, GPS and dimensions
- [Image Optimizer](https://everything.sknl.dev/tools/image-optimizer) — One-click WebP optimization for the web
- [Batch Resize](https://everything.sknl.dev/tools/batch-resize) — Resize dozens of images at once
- [Batch Converter](https://everything.sknl.dev/tools/batch-convert) — Convert many images to one format
- [Batch Compressor](https://everything.sknl.dev/tools/batch-compress) — Compress a whole folder of images
- [Blur & Redact](https://everything.sknl.dev/tools/image-redact) — Hide faces, names and numbers before sharing
- [Pixelate](https://everything.sknl.dev/tools/image-pixelate) — Pixelate selected areas of an image
- [Image Splitter](https://everything.sknl.dev/tools/image-split) — Cut an image into a grid of tiles
- [Image Combiner](https://everything.sknl.dev/tools/image-combine) — Join images side by side or stacked
- [Contact Sheet](https://everything.sknl.dev/tools/contact-sheet) — Lay out many images in a captioned grid
- [Color Extractor](https://everything.sknl.dev/tools/color-extractor) — Pull the dominant colors out of an image
- [Palette from Image](https://everything.sknl.dev/tools/image-palette) — Turn a photo into a CSS-ready palette
- [Image Dimensions](https://everything.sknl.dev/tools/image-dimensions) — Width, height, aspect ratio and megapixels
- [Image Compare](https://everything.sknl.dev/tools/image-compare) — Compare two images with a slider or difference view
- [Image Watermark](https://everything.sknl.dev/tools/image-watermark) — Stamp text across one or many images
- [Image Filters](https://everything.sknl.dev/tools/image-filters) — Apply film looks like Noir, Warm and Matte
- [Image Effects](https://everything.sknl.dev/tools/image-effects) — 21 effects: duotone, halftone, sketch, emboss, edges, posterize and more
- [Grayscale Image](https://everything.sknl.dev/tools/grayscale-image) — Convert a photo to black and white
- [Sepia Filter](https://everything.sknl.dev/tools/sepia-filter) — Warm vintage brown tones
- [Invert Colors](https://everything.sknl.dev/tools/invert-image) — Negative of an image
- [Duotone Effect](https://everything.sknl.dev/tools/duotone-generator) — Map shadows and highlights to two colors
- [Posterize Image](https://everything.sknl.dev/tools/posterize-image) — Reduce to a few color levels
- [Black & White Threshold](https://everything.sknl.dev/tools/threshold-image) — Pure black and white, adjustable cutoff
- [Emboss Effect](https://everything.sknl.dev/tools/emboss-image) — Raised relief look
- [Edge Detection](https://everything.sknl.dev/tools/edge-detection) — Sobel edges: outlines of an image
- [Photo to Pencil Sketch](https://everything.sknl.dev/tools/photo-to-sketch) — Turn a photo into a pencil drawing
- [Halftone Generator](https://everything.sknl.dev/tools/halftone-generator) — Comic-style dot screens
- [Pixelate Image](https://everything.sknl.dev/tools/pixel-art-maker) — Blocky pixel-art look for the whole image
- [Colorize Image](https://everything.sknl.dev/tools/colorize-image) — Tint a whole image with one color
- [Vignette](https://everything.sknl.dev/tools/vignette-effect) — Darken the edges to focus attention
- [Film Grain](https://everything.sknl.dev/tools/film-grain) — Add analog grain and noise
- [Blur Image](https://everything.sknl.dev/tools/blur-image) — Blur a whole image (for backgrounds)
- [Sharpen Image](https://everything.sknl.dev/tools/sharpen-image) — Crisper detail
- [Gamma Correction](https://everything.sknl.dev/tools/gamma-correction) — Brighten or darken midtones
- [Hue Shift](https://everything.sknl.dev/tools/hue-shift) — Rotate every color around the color wheel
- [Solarize](https://everything.sknl.dev/tools/solarize-image) — Partially inverted, surreal tones
- [Color Blindness Check (Image)](https://everything.sknl.dev/tools/image-color-blindness) — Preview a screenshot or chart under four types of color blindness
- [Image Viewer](https://everything.sknl.dev/tools/image-viewer) — Zoom, pan and flip through images with the keyboard
- [Rotate, Flip & Crop (Batch)](https://everything.sknl.dev/tools/image-transform) — Rotate, flip, crop to a ratio and frame, one image or hundreds
- [Image Flipper](https://everything.sknl.dev/tools/image-flip) — Mirror an image horizontally or vertically
- [Batch Rotate](https://everything.sknl.dev/tools/batch-rotate) — Rotate or flip many images at once
- [Batch Crop to Ratio](https://everything.sknl.dev/tools/batch-crop) — Crop many images to 1:1, 4:5, 16:9 and more
- [Add Border & Frame](https://everything.sknl.dev/tools/image-border) — Borders, padding, shadows and a background around photos
- [Rounded Corners](https://everything.sknl.dev/tools/rounded-corners) — Round the corners of any image (transparent PNG)
- [Circle Crop](https://everything.sknl.dev/tools/circle-crop) — Crop to a circle, for avatars and profile photos
- [Stitch Screenshots (Vertical)](https://everything.sknl.dev/tools/screenshot-stitch-vertical) — Combine screenshots into one long image
- [Stitch Images (Side by Side)](https://everything.sknl.dev/tools/screenshot-stitch-horizontal) — Join images left to right
- [Browser Mockup](https://everything.sknl.dev/tools/browser-mockup) — Put a screenshot in a browser window
- [macOS Window Frame](https://everything.sknl.dev/tools/macos-window-frame) — Screenshot in a macOS window with traffic lights
- [Windows Window Frame](https://everything.sknl.dev/tools/windows-window-frame) — Screenshot in a Windows-style title bar
- [Phone Mockup](https://everything.sknl.dev/tools/phone-mockup) — Screenshot inside a modern phone frame
- [Laptop Mockup](https://everything.sknl.dev/tools/laptop-mockup) — Screenshot on a laptop screen
- [JPG to PNG](https://everything.sknl.dev/tools/jpg-to-png) — Convert JPG images to PNG, one or many
- [PNG to JPG](https://everything.sknl.dev/tools/png-to-jpg) — Convert PNG images to JPG, one or many
- [JPG to WebP](https://everything.sknl.dev/tools/jpg-to-webp) — Convert JPG images to WebP, one or many
- [PNG to WebP](https://everything.sknl.dev/tools/png-to-webp) — Convert PNG images to WebP, one or many
- [WebP to JPG](https://everything.sknl.dev/tools/webp-to-jpg) — Convert WebP images to JPG, one or many
- [WebP to PNG](https://everything.sknl.dev/tools/webp-to-png) — Convert WebP images to PNG, one or many
- [AVIF to JPG](https://everything.sknl.dev/tools/avif-to-jpg) — Convert AVIF images to JPG, one or many
- [AVIF to PNG](https://everything.sknl.dev/tools/avif-to-png) — Convert AVIF images to PNG, one or many
- [BMP to PNG](https://everything.sknl.dev/tools/bmp-to-png) — Convert BMP images to PNG, one or many
- [GIF to PNG](https://everything.sknl.dev/tools/gif-to-png) — Convert GIF images to PNG, one or many
- [GIF Maker](https://everything.sknl.dev/tools/gif-maker) — Animated GIFs from a sequence of images
- [Favicon Generator](https://everything.sknl.dev/tools/favicon-generator) — favicon.ico, PNG favicons, Apple touch and PWA icons from a logo or letter
- [Letter / Emoji Favicon](https://everything.sknl.dev/tools/text-favicon) — A favicon from a letter, initials or an emoji
- [Image to ICO](https://everything.sknl.dev/tools/image-to-ico) — Convert PNG, JPG or SVG to a multi-size .ico file
- [App Icon Generator](https://everything.sknl.dev/tools/app-icon-generator) — Every iOS and Android launcher icon size from one image
- [Remove Solid Background](https://everything.sknl.dev/tools/remove-background) — Make plain or white backgrounds transparent, logos, products, signatures
- [Remove White Background](https://everything.sknl.dev/tools/remove-white-background) — Turn white pixels transparent, including inside letters
- [Signature Extractor](https://everything.sknl.dev/tools/signature-extractor) — Lift a handwritten signature off paper as a transparent PNG
- [Green Screen Remover](https://everything.sknl.dev/tools/green-screen-remover) — Chroma-key green or blue backgrounds with spill suppression
- [Meme Generator](https://everything.sknl.dev/tools/meme-generator) — Classic top and bottom text on any image
- [Add Caption to Image](https://everything.sknl.dev/tools/add-caption) — A clean caption bar above or below an image
- [Add Text to Image](https://everything.sknl.dev/tools/add-text-to-image) — Place text with outline, font and position on a photo
- [Image to ASCII Art](https://everything.sknl.dev/tools/image-to-ascii) — Text art from an image, plain, Unicode blocks or coloured HTML
- [Sprite Sheet Generator](https://everything.sknl.dev/tools/sprite-sheet-generator) — Pack icons or frames into one PNG with CSS and JSON
- [Placeholder Image Generator](https://everything.sknl.dev/tools/placeholder-image) — Dummy images of any size as PNG, JPG, WebP or SVG
- [Image to Base64](https://everything.sknl.dev/tools/image-to-base64) — Encode an image as a Base64 data URI for HTML or CSS

</details>

<details>
<summary><strong>PDF Tools</strong> (60)</summary>

Work with PDFs privately. Merge, split, organize, sign and convert.

- [PDF to Images](https://everything.sknl.dev/tools/pdf-to-images) — Render pages to PNG or JPEG at any DPI
- [Images to PDF](https://everything.sknl.dev/tools/images-to-pdf) — Combine images into a single PDF
- [Extract PDF Images](https://everything.sknl.dev/tools/pdf-images) — Save the images embedded inside a PDF
- [PDF Studio](https://everything.sknl.dev/tools/pdf-studio) — Organize, annotate, sign and watermark, all in one workspace
- [Compress PDF](https://everything.sknl.dev/tools/pdf-compress) — Reduce PDF file size on-device
- [Merge PDF](https://everything.sknl.dev/tools/pdf-merge) — Combine multiple PDFs in any order
- [PDF Editor](https://everything.sknl.dev/tools/pdf-editor) — Add text, images and signatures, fill forms, organize pages and redact PDFs
- [Split PDF](https://everything.sknl.dev/tools/pdf-split) — Split by ranges, every page or every N pages
- [Unlock PDF](https://everything.sknl.dev/tools/pdf-unlock) — Remove a PDF’s password or printing/copying restrictions
- [Redact PDF (secure)](https://everything.sknl.dev/tools/pdf-redact) — Black out text so it’s truly removed, search or draw, then flatten
- [PDF Viewer](https://everything.sknl.dev/tools/pdf-viewer) — Fast, private PDF reading with zoom and search
- [Extract Pages](https://everything.sknl.dev/tools/pdf-extract) — Pick pages and save them as a new PDF
- [Delete Pages](https://everything.sknl.dev/tools/pdf-delete-pages) — Remove unwanted pages
- [Reorder Pages](https://everything.sknl.dev/tools/pdf-reorder) — Drag pages into a new order
- [Rotate Pages](https://everything.sknl.dev/tools/pdf-rotate) — Turn individual pages or all of them
- [Duplicate Pages](https://everything.sknl.dev/tools/pdf-duplicate) — Copy pages within a document
- [Reverse Pages](https://everything.sknl.dev/tools/pdf-reverse) — Flip the page order
- [Page Organizer](https://everything.sknl.dev/tools/pdf-organizer) — Visual page grid for any document
- [PDF Annotator](https://everything.sknl.dev/tools/pdf-annotate) — Highlight, underline, draw and comment
- [Sign PDF](https://everything.sknl.dev/tools/pdf-sign) — Draw or type a signature and place it
- [PDF to Text](https://everything.sknl.dev/tools/pdf-to-text) — Extract the text layer from every page
- [PDF Metadata](https://everything.sknl.dev/tools/pdf-inspector) — View and edit title, author and document info
- [Remove PDF Metadata](https://everything.sknl.dev/tools/pdf-remove-metadata) — Strip author, software and XMP metadata
- [PDF Size Analyzer](https://everything.sknl.dev/tools/pdf-size-analyzer) — See what makes a PDF large: images, fonts, pages
- [Add Watermark](https://everything.sknl.dev/tools/pdf-watermark) — Stamp text diagonally across pages
- [Add Page Numbers](https://everything.sknl.dev/tools/pdf-page-numbers) — Number pages with your choice of format and position
- [PDF Screenshot](https://everything.sknl.dev/tools/pdf-screenshot) — Capture a region of a page as a crisp PNG
- [Remove Pages by Range](https://everything.sknl.dev/tools/pdf-delete-blank) — Drop page ranges like 2-4, 9
- [Compare PDFs](https://everything.sknl.dev/tools/pdf-compare) — Side-by-side, overlay, blink and difference views with per-page change scores
- [PDF Header & Footer](https://everything.sknl.dev/tools/pdf-header-footer) — Add file name, dates and page numbers to the top and bottom
- [Add Date to PDF](https://everything.sknl.dev/tools/pdf-add-date) — Stamp today’s (or any) date on every page
- [Bates Numbering](https://everything.sknl.dev/tools/pdf-bates) — Sequential legal numbering like ACME-000001
- [Flatten PDF Form](https://everything.sknl.dev/tools/pdf-flatten) — Turn filled-in form fields into fixed page content
- [PDF Structure Inspector](https://everything.sknl.dev/tools/pdf-structure) — Version, pages, fonts, attachments, color spaces and annotations
- [PDF Page Counter](https://everything.sknl.dev/tools/pdf-page-counter) — How many pages: plus paper sizes and orientation
- [PDF Page Size & Orientation](https://everything.sknl.dev/tools/pdf-page-dimensions) — Exact size, paper name, rotation and boxes for every page
- [PDF Version Checker](https://everything.sknl.dev/tools/pdf-version) — PDF version, encryption, tagging and fast web view
- [PDF Font Inspector](https://everything.sknl.dev/tools/pdf-fonts) — Which fonts are used, embedded or substituted
- [PDF Attachment Extractor](https://everything.sknl.dev/tools/pdf-attachments) — List and save files embedded inside a PDF
- [PDF Color Space Inspector](https://everything.sknl.dev/tools/pdf-color-space) — Image color spaces (RGB, CMYK, gray) and annotation types
- [Text to PDF](https://everything.sknl.dev/tools/text-to-pdf) — Turn plain text into a clean, paginated PDF
- [Markdown to PDF](https://everything.sknl.dev/tools/markdown-to-pdf) — Print Markdown as a styled PDF (any language)
- [Word to PDF](https://everything.sknl.dev/tools/docx-to-pdf) — Convert Word documents (DOCX) to PDF with selectable text
- [HTML to PDF](https://everything.sknl.dev/tools/html-to-pdf) — Print sanitized HTML as a PDF via your browser
- [PDF Word Counter](https://everything.sknl.dev/tools/pdf-word-counter) — Words, characters, reading time and per-page counts
- [PDF to HTML](https://everything.sknl.dev/tools/pdf-to-html) — Convert the text layer into simple semantic HTML
- [PDF Presentation Mode](https://everything.sknl.dev/tools/pdf-presentation) — Full-screen slides with keyboard navigation
- [PDF to WebP](https://everything.sknl.dev/tools/pdf-to-webp) — Render pages as WebP images (where the browser supports it)
- [PDF to JPG](https://everything.sknl.dev/tools/pdf-to-jpg) — Render pages as JPEG images
- [PDF to PNG](https://everything.sknl.dev/tools/pdf-to-png) — Render pages as lossless PNG images
- [Extract Odd or Even Pages](https://everything.sknl.dev/tools/pdf-extract-odd-even) — Split out odd or even pages (e.g. for duplex scans)
- [Protect PDF](https://everything.sknl.dev/tools/pdf-protect) — Encrypt a PDF with a password (AES-256)
- [Change PDF Password](https://everything.sknl.dev/tools/pdf-change-password) — Replace the password or permissions of a protected PDF
- [Restrict PDF Permissions](https://everything.sknl.dev/tools/pdf-restrict) — Block copying, editing or printing without an open password
- [N-up PDF (Pages per Sheet)](https://everything.sknl.dev/tools/pdf-n-up) — Put 2, 4, 6, 9 or 16 pages on each sheet to save paper
- [PDF Booklet Maker](https://everything.sknl.dev/tools/pdf-booklet) — Impose pages for printing and folding into a booklet
- [Crop PDF](https://everything.sknl.dev/tools/pdf-crop) — Trim page margins, with automatic white-space detection
- [Resize PDF Pages](https://everything.sknl.dev/tools/pdf-resize) — Scale pages to A4, Letter, A3, A5 or Legal
- [Add Margins to PDF](https://everything.sknl.dev/tools/pdf-margins) — Add white space around pages for binding or notes
- [Merge Front & Back Scans](https://everything.sknl.dev/tools/pdf-interleave) — Interleave two PDFs: front 1, back 1, front 2…

</details>

<details>
<summary><strong>Data Tools</strong> (32)</summary>

Explore, clean, chart and convert CSV and JSON.

- [CSV Studio](https://everything.sknl.dev/tools/csv-studio) — Explore, profile, clean, chart and export tabular data
- [JSON Studio](https://everything.sknl.dev/tools/json-studio) — Format, validate, explore and convert JSON
- [JSON Formatter](https://everything.sknl.dev/tools/json-formatter) — Beautify or minify JSON with your indentation
- [CSV Analyzer](https://everything.sknl.dev/tools/csv-analyzer) — Column types, statistics, distributions and outliers
- [CSV Cleaner](https://everything.sknl.dev/tools/csv-cleaner) — Trim, dedupe, rename, split and convert columns
- [CSV Charts](https://everything.sknl.dev/tools/csv-chart) — Bar, line, histogram, scatter and pie charts
- [Duplicate Row Finder](https://everything.sknl.dev/tools/csv-duplicates) — Count and remove exact duplicate rows
- [Missing Value Analyzer](https://everything.sknl.dev/tools/csv-missing) — Find empty cells per column at a glance
- [Column Splitter](https://everything.sknl.dev/tools/csv-split-column) — Split one column into several by a delimiter
- [Column Merger](https://everything.sknl.dev/tools/csv-merge-columns) — Join columns into one with a separator
- [Sort & Filter Data](https://everything.sknl.dev/tools/csv-sort-filter) — Sort by any column and filter rows instantly
- [CSV to JSON](https://everything.sknl.dev/tools/csv-to-json) — Turn CSV rows into a JSON array of objects
- [JSON to CSV](https://everything.sknl.dev/tools/json-to-csv) — Flatten JSON arrays into a spreadsheet
- [JSON Validator](https://everything.sknl.dev/tools/json-validator) — Find syntax errors with exact line and column
- [JSON Viewer](https://everything.sknl.dev/tools/json-viewer) — Collapsible tree view for large documents
- [JSON Schema Generator](https://everything.sknl.dev/tools/json-schema) — Infer a JSON Schema from sample data
- [JSON Diff](https://everything.sknl.dev/tools/json-diff) — Compare two JSON documents, key order ignored
- [TSV to CSV](https://everything.sknl.dev/tools/tsv-to-csv) — Tab-separated to comma-separated, with correct quoting
- [CSV to TSV](https://everything.sknl.dev/tools/csv-to-tsv) — Comma-separated to tab-separated
- [CSV Delimiter Converter](https://everything.sknl.dev/tools/csv-delimiter-converter) — Switch between comma, semicolon, tab and pipe
- [CSV Validator](https://everything.sknl.dev/tools/csv-validator) — Find ragged rows, duplicate headers and parse errors
- [CSV Formatter](https://everything.sknl.dev/tools/csv-formatter) — Normalize quoting, trim cells and fix line endings
- [Statistics Calculator](https://everything.sknl.dev/tools/statistics-calculator) — Mean, median, mode, standard deviation, percentiles and outliers
- [Standard Deviation Calculator](https://everything.sknl.dev/tools/standard-deviation) — Sample and population standard deviation and variance
- [Percentile Calculator](https://everything.sknl.dev/tools/percentile-calculator) — Quartiles, IQR and P10–P99
- [JSON to BigQuery Schema](https://everything.sknl.dev/tools/json-to-bigquery) — Infer BigQuery JSON table schemas from sample data
- [JSON-LD Compacted](https://everything.sknl.dev/tools/jsonld-compacted) — Compact a JSON-LD document against a context (offline-first)
- [JSON-LD Expanded](https://everything.sknl.dev/tools/jsonld-expanded) — Expand a JSON-LD document by resolving all terms to IRIs
- [JSON-LD Flattened](https://everything.sknl.dev/tools/jsonld-flattened) — Flatten a JSON-LD graph into a normalized node list
- [JSON-LD Framed](https://everything.sknl.dev/tools/jsonld-framed) — Reshape a JSON-LD graph using a JSON-LD frame
- [JSON-LD to N-Quads](https://everything.sknl.dev/tools/jsonld-n-quads) — Serialize a JSON-LD document to RDF N-Quads triples
- [JSON-LD Normalized](https://everything.sknl.dev/tools/jsonld-normalized) — Canonicalize a JSON-LD document using URDNA2015

</details>

<details>
<summary><strong>Developer Tools</strong> (135)</summary>

Formatters, encoders, decoders, generators and references.

- [Mock Data Generator](https://everything.sknl.dev/tools/mock-data-generator) — Synthetic users, orders and more, JSON, CSV, SQL or TypeScript
- [YAML to JSON](https://everything.sknl.dev/tools/yaml-json) — Convert between YAML and JSON both ways
- [JSON Minifier](https://everything.sknl.dev/tools/json-minifier) — Remove whitespace and see the size saved
- [JSON Sort Keys](https://everything.sknl.dev/tools/json-sort-keys) — Alphabetize keys at every level
- [JSON Flatten](https://everything.sknl.dev/tools/json-flatten) — Nested objects to dot-path keys
- [JSON Unflatten](https://everything.sknl.dev/tools/json-unflatten) — Dot-path keys back to nested JSON
- [JSON Escape](https://everything.sknl.dev/tools/json-escape) — Turn text into a JSON string literal
- [JSON Unescape](https://everything.sknl.dev/tools/json-unescape) — Turn a JSON string literal back into text
- [JSONPath Tester](https://everything.sknl.dev/tools/json-path) — Query JSON with $.store.book[*].title and filters
- [JSON to TypeScript](https://everything.sknl.dev/tools/json-to-typescript) — Generate interfaces from a JSON sample
- [CSV to SQL INSERT](https://everything.sknl.dev/tools/csv-to-sql) — INSERT statements (and CREATE TABLE) from CSV
- [JSON to SQL INSERT](https://everything.sknl.dev/tools/json-to-sql) — INSERT statements from an array of JSON objects
- [Mock CSV Generator](https://everything.sknl.dev/tools/mock-csv) — Synthetic CSV datasets from a schema
- [Regex Tester](https://everything.sknl.dev/tools/regex-tester) — Live matching, capture groups and replace
- [Diff Checker](https://everything.sknl.dev/tools/diff-checker) — Compare text, JSON or code side by side
- [JWT Decoder](https://everything.sknl.dev/tools/jwt-decoder) — Decode header and claims, verify HMAC signatures
- [UUID Generator](https://everything.sknl.dev/tools/uuid-generator) — Generate UUID v4 and time-ordered v7 IDs
- [Base64 Encoder](https://everything.sknl.dev/tools/base64) — Encode text or files as Base64 and data URLs
- [Timestamp Converter](https://everything.sknl.dev/tools/timestamp-converter) — Unix time, ISO 8601 and time zones
- [URL Cleaner](https://everything.sknl.dev/tools/url-cleaner) — Strip utm_, fbclid, gclid and other tracking from links
- [Regex Patterns](https://everything.sknl.dev/tools/regex-library) — Ready-made patterns for emails, URLs, dates and more
- [Base64 Decoder](https://everything.sknl.dev/tools/base64-decode) — Decode Base64 back to text or a file
- [URL Encoder](https://everything.sknl.dev/tools/url-encoder) — Percent-encode text and parse query strings
- [URL Decoder](https://everything.sknl.dev/tools/url-decoder) — Decode percent-encoded URLs and parameters
- [HTML Encoder](https://everything.sknl.dev/tools/html-entities) — Escape text as HTML entities
- [HTML Decoder](https://everything.sknl.dev/tools/html-decode) — Turn `&amp;` and ' back into characters
- [Hash Generator](https://everything.sknl.dev/tools/hash-generator) — SHA-1, SHA-256, SHA-384, SHA-512 and HMAC
- [Nano ID Generator](https://everything.sknl.dev/tools/nanoid-generator) — Short, URL-safe random IDs with custom alphabets
- [SQL Formatter](https://everything.sknl.dev/tools/sql-formatter) — Format and highlight SQL for many dialects
- [SQL Minifier](https://everything.sknl.dev/tools/sql-minifier) — Collapse SQL onto a single line
- [YAML Formatter](https://everything.sknl.dev/tools/yaml-formatter) — Validate and format YAML, convert to JSON
- [XML Formatter](https://everything.sknl.dev/tools/xml-formatter) — Pretty-print, minify and validate XML
- [XML Validator](https://everything.sknl.dev/tools/xml-validator) — Check that XML is well-formed
- [Cron Expression Helper](https://everything.sknl.dev/tools/cron-helper) — Explain cron schedules and preview next runs
- [HTTP Status Codes](https://everything.sknl.dev/tools/http-status) — Every status code with meaning and usage
- [MIME Type Lookup](https://everything.sknl.dev/tools/mime-lookup) — Find the MIME type for an extension, or the reverse
- [User-Agent Inspector](https://everything.sknl.dev/tools/user-agent) — Parse browser, engine, OS and device from a UA string
- [Browser Info](https://everything.sknl.dev/tools/browser-info) — Screen, features and capabilities of this browser
- [Keyboard Inspector](https://everything.sknl.dev/tools/keyboard-tester) — See key, code and modifiers for any keypress, plus app shortcuts
- [Hex Encoder](https://everything.sknl.dev/tools/hex-encoder) — Text to hexadecimal UTF-8 bytes
- [Hex Decoder](https://everything.sknl.dev/tools/hex-decoder) — Hexadecimal bytes back to text
- [Text to Binary](https://everything.sknl.dev/tools/binary-converter) — Text to 8-bit binary and back
- [Text to ASCII Codes](https://everything.sknl.dev/tools/ascii-converter) — Characters to decimal byte values and back
- [Text to Octal](https://everything.sknl.dev/tools/octal-converter) — Characters to octal byte values
- [Unicode Escape Converter](https://everything.sknl.dev/tools/unicode-converter) — Text ⇄ \u escapes, code points and back
- [Text to Unicode Code Points](https://everything.sknl.dev/tools/code-point-converter) — U+0041 notation for every character
- [Base32 Encode / Decode](https://everything.sknl.dev/tools/base32-encoder) — RFC 4648 Base32 (used by TOTP secrets)
- [ROT13](https://everything.sknl.dev/tools/rot13) — The classic letter-rotation cipher
- [Morse Code Translator](https://everything.sknl.dev/tools/morse-code) — Text ⇄ Morse code
- [Unicode Character Inspector](https://everything.sknl.dev/tools/unicode-inspector) — Code point, UTF-8/16 bytes and type of every character
- [URL Parser](https://everything.sknl.dev/tools/url-parser) — Break a URL into protocol, host, path, query and fragment
- [UTM Cleaner](https://everything.sknl.dev/tools/utm-cleaner) — Remove UTM campaign parameters from a link
- [Query String Builder](https://everything.sknl.dev/tools/query-string-builder) — Build properly encoded ?key=value strings
- [Query String Parser](https://everything.sknl.dev/tools/query-string-parser) — See every parameter in a URL, decoded
- [UTM Link Builder](https://everything.sknl.dev/tools/utm-builder) — Campaign URLs with utm_source, medium and campaign
- [HTTP Client](https://everything.sknl.dev/tools/http-client) — Send GET, POST, PUT, PATCH and DELETE requests from your browser
- [cURL Converter](https://everything.sknl.dev/tools/curl-converter) — Turn a cURL command into fetch, Axios, Python, Go or PHP
- [cURL Generator](https://everything.sknl.dev/tools/curl-generator) — Build a cURL command from a request form
- [fetch() Code Generator](https://everything.sknl.dev/tools/fetch-generator) — JavaScript fetch code for any request
- [Axios Code Generator](https://everything.sknl.dev/tools/axios-generator) — Axios request code for any request
- [HTTPie Command Generator](https://everything.sknl.dev/tools/httpie-generator) — HTTPie commands for any request
- [HTTP Headers Reference](https://everything.sknl.dev/tools/http-headers-reference) — What every common request and response header does
- [Git Command Reference](https://everything.sknl.dev/tools/git-commands) — Everyday git commands, with undo recipes
- [ASCII Table](https://everything.sknl.dev/tools/ascii-table) — All 128 ASCII characters with decimal, hex, octal and binary
- [Gitignore Generator](https://everything.sknl.dev/tools/gitignore-generator) — Combine templates for Node, Python, Go, Rust, Next.js, IDEs and OSes
- [Conventional Commit Builder](https://everything.sknl.dev/tools/conventional-commit) — Well-formed commit messages with type, scope and breaking changes
- [Git Branch Name Generator](https://everything.sknl.dev/tools/git-branch-name) — Clean branch names from a ticket and description
- [SemVer Calculator](https://everything.sknl.dev/tools/semver-calculator) — Parse, compare and bump versions; check npm ranges
- [SemVer Parser](https://everything.sknl.dev/tools/semver-parser) — Major, minor, patch, pre-release and build parts
- [GitHub URL Parser](https://everything.sknl.dev/tools/github-url-parser) — Owner, repo, branch and path, plus raw, clone and ZIP links
- [SQL INSERT Generator](https://everything.sknl.dev/tools/sql-insert-generator) — Batch INSERTs for PostgreSQL, MySQL, SQLite and SQL Server
- [SQL IN Clause Generator](https://everything.sknl.dev/tools/sql-in-clause) — Turn a list of values into IN (…)
- [Mock JSON Generator](https://everything.sknl.dev/tools/mock-json) — Synthetic JSON records from a schema
- [HTML Formatter](https://everything.sknl.dev/tools/html-formatter) — Beautify HTML with consistent indentation
- [HTML Minifier](https://everything.sknl.dev/tools/html-minifier) — Remove whitespace and comments from HTML
- [CSS Formatter](https://everything.sknl.dev/tools/css-formatter) — Beautify CSS rules and media queries
- [CSS Minifier](https://everything.sknl.dev/tools/css-minifier) — Smaller CSS with strings and comments handled safely
- [HTML / CSS / JS Playground](https://everything.sknl.dev/tools/html-playground) — Write code and see it run in a locked-down sandbox
- [CSS Playground](https://everything.sknl.dev/tools/css-playground) — Try CSS against live HTML
- [JavaScript Playground](https://everything.sknl.dev/tools/javascript-playground) — Run JavaScript with a console, no network access
- [Regex Escape](https://everything.sknl.dev/tools/regex-escape) — Escape special characters so text matches literally
- [Regex Splitter](https://everything.sknl.dev/tools/regex-splitter) — Split text on a regular expression
- [Regex Match Extractor](https://everything.sknl.dev/tools/regex-match-extractor) — Pull every match or capture group into a list
- [JWT Generator / Signer](https://everything.sknl.dev/tools/jwt-generator) — Sign JWTs with HS256, RS256, PS256, ES256 or EdDSA
- [Subnet / CIDR Calculator](https://everything.sknl.dev/tools/subnet-calculator) — Network, broadcast, host range and mask for any IPv4 CIDR
- [Subnet Splitter](https://everything.sknl.dev/tools/cidr-splitter) — Divide a network into equal smaller subnets
- [IP Range to CIDR](https://everything.sknl.dev/tools/ip-range-to-cidr) — The smallest set of CIDR blocks covering a range
- [IPv6 Calculator](https://everything.sknl.dev/tools/ipv6-calculator) — Compress, expand and analyse IPv6 addresses and prefixes
- [IP Address Converter](https://everything.sknl.dev/tools/ip-converter) — IPv4 as integer, hex, binary and IPv4-mapped IPv6
- [chmod Calculator](https://everything.sknl.dev/tools/chmod-calculator) — Unix permissions: checkboxes, octal, symbolic and umask
- [Code to Image](https://everything.sknl.dev/tools/code-to-image) — Beautiful highlighted code screenshots for slides and posts
- [JSON to Zod](https://everything.sknl.dev/tools/json-to-zod) — Generate Zod validation schemas and inferred types from JSON
- [JSON to Go Struct](https://everything.sknl.dev/tools/json-to-go) — Generate Go structs with json tags from a JSON sample
- [JSON to Go Bson](https://everything.sknl.dev/tools/json-to-go-bson) — Generate Go structs with MongoDB bson tags from JSON
- [JSON to Rust Serde](https://everything.sknl.dev/tools/json-to-rust-serde) — Generate Rust structs with Serialize/Deserialize derives from JSON
- [JSON to Java](https://everything.sknl.dev/tools/json-to-java) — Generate Java record definitions from a JSON sample
- [JSON to Kotlin](https://everything.sknl.dev/tools/json-to-kotlin) — Generate Kotlin data classes from a JSON sample
- [JSON to Scala Case Class](https://everything.sknl.dev/tools/json-to-scala-case-class) — Generate Scala case classes from a JSON sample
- [JSON to GraphQL](https://everything.sknl.dev/tools/json-to-graphql) — Generate GraphQL SDL types from a JSON sample
- [JSON to MySQL DDL](https://everything.sknl.dev/tools/json-to-mysql) — Generate MySQL CREATE TABLE DDL from a JSON sample
- [JSON to Mongoose Schema](https://everything.sknl.dev/tools/json-to-mongoose) — Generate Mongoose MongoDB schemas from JSON
- [JSON to JSDoc](https://everything.sknl.dev/tools/json-to-jsdoc) — Generate JSDoc @typedef annotations from a JSON sample
- [JSON to React PropTypes](https://everything.sknl.dev/tools/json-to-proptypes) — Generate React PropTypes validators from JSON
- [JSON to io-ts](https://everything.sknl.dev/tools/json-to-io-ts) — Generate io-ts runtime codecs and static types from JSON
- [JSON to Flow](https://everything.sknl.dev/tools/json-to-flow) — Generate Flow type definitions from a JSON sample
- [JSON to MobX-State-Tree](https://everything.sknl.dev/tools/json-to-mobx-state-tree) — Generate MobX-State-Tree models from a JSON sample
- [JSON to Sarcastic](https://everything.sknl.dev/tools/json-to-sarcastic) — Generate Sarcastic validation shapes from a JSON sample
- [JSON Schema to TypeScript](https://everything.sknl.dev/tools/json-schema-to-typescript) — Convert JSON Schema definitions into TypeScript interfaces
- [JSON Schema to Zod](https://everything.sknl.dev/tools/json-schema-to-zod) — Convert JSON Schema with formats and constraints into Zod schemas
- [JSON Schema to OpenAPI](https://everything.sknl.dev/tools/json-schema-to-openapi) — Convert JSON Schema Draft-07/2020-12 to OpenAPI 3.0 schemas
- [JSON Schema to Protobuf](https://everything.sknl.dev/tools/json-schema-to-protobuf) — Convert JSON Schema objects into Protobuf v3 messages
- [HTML to JSX](https://everything.sknl.dev/tools/html-to-jsx) — Convert HTML markup into React JSX with camelCase props and style objects
- [CSS to JS Objects](https://everything.sknl.dev/tools/css-to-js-objects) — Convert CSS rules and declarations into JavaScript style objects
- [CSS to Template Literal](https://everything.sknl.dev/tools/css-to-template-literal) — Wrap CSS safely as a styled-components/Emotion template literal
- [JavaScript to JSON](https://everything.sknl.dev/tools/javascript-to-json) — Safely parse JS object literals to JSON without eval()
- [HTML to Pug](https://everything.sknl.dev/tools/html-to-pug) — Convert HTML markup into clean indented Pug templates
- [CSS to TailwindCSS](https://everything.sknl.dev/tools/css-to-tailwind) — Translate CSS rules, media queries and pseudo-classes to Tailwind utilities
- [GraphQL to TypeScript](https://everything.sknl.dev/tools/graphql-to-typescript) — Generate TypeScript types, enums and args from GraphQL SDL
- [GraphQL to Flow](https://everything.sknl.dev/tools/graphql-to-flow) — Generate Flow exact types and scalars from GraphQL SDL
- [GraphQL to Java](https://everything.sknl.dev/tools/graphql-to-java) — Generate Java classes, enums and interfaces from GraphQL SDL
- [GraphQL to Introspection JSON](https://everything.sknl.dev/tools/graphql-to-introspection-json) — Generate GraphQL introspection JSON directly from SDL
- [GraphQL to Schema AST](https://everything.sknl.dev/tools/graphql-to-schema-ast) — Parse GraphQL SDL or operations into a JSON AST
- [GraphQL to Resolvers Signature](https://everything.sknl.dev/tools/graphql-to-resolvers-signature) — Generate typed TypeScript GraphQL resolver maps
- [GraphQL to Fragment Matcher](https://everything.sknl.dev/tools/graphql-to-fragment-matcher) — Generate Apollo possibleTypes JSON for unions and interfaces
- [GraphQL to React Components](https://everything.sknl.dev/tools/graphql-to-components) — Generate typed Apollo React hook stubs from GraphQL operations or SDL
- [GraphQL to TypeScript MongoDB](https://everything.sknl.dev/tools/graphql-to-typescript-mongodb) — Generate MongoDB DbObject TypeScript interfaces from GraphQL directives
- [TypeScript to JavaScript](https://everything.sknl.dev/tools/typescript-to-javascript) — Strip TypeScript types and lower enums to clean JavaScript
- [TypeScript to Declaration](https://everything.sknl.dev/tools/typescript-to-dts) — Extract .d.ts type declaration files from TypeScript source
- [TypeScript to Flow](https://everything.sknl.dev/tools/typescript-to-flow) — Convert TypeScript types, Record, Partial and enums to Flow
- [TypeScript to JSON Schema](https://everything.sknl.dev/tools/typescript-to-json-schema) — Generate JSON Schema 2020-12 from TypeScript interfaces and types
- [TypeScript to Zod](https://everything.sknl.dev/tools/typescript-to-zod) — Generate Zod validation schemas from TypeScript interfaces and types
- [Flow to JavaScript](https://everything.sknl.dev/tools/flow-to-javascript) — Strip Flow type annotations and pragmas to plain JavaScript
- [Flow to TypeScript](https://everything.sknl.dev/tools/flow-to-typescript) — Convert Flow exact objects, maybe types and $utilities to TypeScript
- [Flow to Declaration](https://everything.sknl.dev/tools/flow-to-dts) — Generate TypeScript .d.ts declarations from Flow source
- [JavaScript to TypeScript](https://everything.sknl.dev/tools/javascript-to-typescript) — Infer TypeScript annotations from JavaScript values and JSDoc

</details>

<details>
<summary><strong>Text Tools</strong> (60)</summary>

Write, clean, count and transform text.

- [camelCase](https://everything.sknl.dev/tools/camel-case) — Convert text to camelCase
- [PascalCase](https://everything.sknl.dev/tools/pascal-case) — Convert text to PascalCase
- [snake_case](https://everything.sknl.dev/tools/snake-case) — Convert text to snake_case
- [kebab-case](https://everything.sknl.dev/tools/kebab-case) — Convert text to kebab-case
- [Slug Generator](https://everything.sknl.dev/tools/slug-generator) — Turn titles into clean URL slugs
- [Whitespace Visualizer](https://everything.sknl.dev/tools/whitespace-visualizer) — Reveal tabs, NBSPs and invisible characters
- [CONSTANT_CASE](https://everything.sknl.dev/tools/constant-case) — Convert text to CONSTANT_CASE
- [dot.case](https://everything.sknl.dev/tools/dot-case) — Convert text to dot.case
- [path/case](https://everything.sknl.dev/tools/path-case) — Convert text to path/case
- [lowercase](https://everything.sknl.dev/tools/lowercase) — Convert text to lowercase
- [UPPERCASE](https://everything.sknl.dev/tools/uppercase) — Convert text to UPPERCASE
- [Title Case](https://everything.sknl.dev/tools/title-case) — Convert text to Title Case
- [Sentence case](https://everything.sknl.dev/tools/sentence-case) — Convert text to Sentence case
- [Markdown Editor](https://everything.sknl.dev/tools/markdown-editor) — Write Markdown with a live, sanitized preview
- [Text Cleaner](https://everything.sknl.dev/tools/text-cleaner) — Trim, dedupe, sort and clean up messy text
- [Word Counter](https://everything.sknl.dev/tools/word-counter) — Count words as you type or paste
- [Case Converter](https://everything.sknl.dev/tools/case-converter) — UPPER, lower, Title, Sentence and code cases
- [Markdown Preview](https://everything.sknl.dev/tools/markdown-preview) — Render a Markdown file full-width
- [Text Analyzer](https://everything.sknl.dev/tools/text-analyzer) — Words, sentences, paragraphs, reading time
- [Character Counter](https://everything.sknl.dev/tools/character-counter) — Characters with and without spaces, bytes
- [Reading Time](https://everything.sknl.dev/tools/reading-time) — Estimate reading and speaking time
- [Remove Duplicate Lines](https://everything.sknl.dev/tools/remove-duplicate-lines) — Keep the first of every repeated line
- [Sort Lines](https://everything.sknl.dev/tools/sort-lines) — Alphabetical, natural or by length
- [Reverse Lines](https://everything.sknl.dev/tools/reverse-lines) — Flip the order of lines
- [Remove Empty Lines](https://everything.sknl.dev/tools/remove-empty-lines) — Delete blank lines
- [Extract URLs](https://everything.sknl.dev/tools/extract-urls) — Pull every link out of text
- [Extract Emails](https://everything.sknl.dev/tools/extract-emails) — Find every email address
- [Extract Hashtags](https://everything.sknl.dev/tools/extract-hashtags) — Collect #hashtags from posts
- [Extract Mentions](https://everything.sknl.dev/tools/extract-mentions) — Collect @mentions from posts
- [Lorem Ipsum](https://everything.sknl.dev/tools/lorem-ipsum) — Placeholder paragraphs, sentences or words
- [Text Diff](https://everything.sknl.dev/tools/text-diff) — Compare two versions of any text
- [Find & Replace](https://everything.sknl.dev/tools/find-replace) — Replace text with plain or regex search
- [Line Numbers](https://everything.sknl.dev/tools/line-numbers) — Add or remove line numbers
- [Markdown to HTML](https://everything.sknl.dev/tools/markdown-to-html) — Convert Markdown to clean, sanitized HTML
- [HTML to Markdown](https://everything.sknl.dev/tools/html-to-markdown) — Convert HTML (sanitized first) into Markdown
- [Markdown TOC Generator](https://everything.sknl.dev/tools/markdown-toc) — Table of contents with GitHub-style anchors
- [Markdown Link Extractor](https://everything.sknl.dev/tools/markdown-link-extractor) — Every link, image and reference in a Markdown file
- [Markdown Formatter](https://everything.sknl.dev/tools/markdown-formatter) — Consistent headings, bullets and spacing
- [Duplicate Word Finder](https://everything.sknl.dev/tools/duplicate-word-finder) — Overused words and accidental doubles like “the the”
- [Repeated Phrase Finder](https://everything.sknl.dev/tools/repeated-phrase-finder) — Phrases you used more than once
- [Shuffle Lines](https://everything.sknl.dev/tools/shuffle-lines) — Randomize the order of lines
- [Trim Whitespace](https://everything.sknl.dev/tools/trim-whitespace) — Remove spaces at the start and end of every line
- [Remove Extra Spaces](https://everything.sknl.dev/tools/remove-extra-spaces) — Collapse runs of spaces into one
- [Strip HTML Tags](https://everything.sknl.dev/tools/strip-html-tags) — Plain text from HTML markup
- [Smart Quotes to Straight](https://everything.sknl.dev/tools/smart-quotes) — Replace curly quotes and apostrophes with straight ones
- [Extract Numbers](https://everything.sknl.dev/tools/extract-numbers) — Pull every number out of text
- [Extract Phone Numbers](https://everything.sknl.dev/tools/extract-phone-numbers) — Find phone numbers in text
- [Sentence Counter](https://everything.sknl.dev/tools/sentence-counter) — Sentences, average length and readability
- [Paragraph Counter](https://everything.sknl.dev/tools/paragraph-counter) — How many paragraphs, words per paragraph
- [Line Counter](https://everything.sknl.dev/tools/line-counter) — Lines, blank lines and the longest line
- [Markdown Diff](https://everything.sknl.dev/tools/markdown-diff) — Compare two Markdown documents line by line
- [Fancy Text Generator](https://everything.sknl.dev/tools/fancy-text-generator) — 30 Unicode styles: bold, script, bubbles, upside-down, that paste anywhere
- [Bold Text Generator](https://everything.sknl.dev/tools/bold-text-generator) — 𝐁𝐨𝐥𝐝 Unicode text for posts and bios
- [Italic Text Generator](https://everything.sknl.dev/tools/italic-text-generator) — 𝘐𝘵𝘢𝘭𝘪𝘤 Unicode text that pastes anywhere
- [Cursive Text Generator](https://everything.sknl.dev/tools/cursive-text-generator) — 𝒮𝒸𝓇𝒾𝓅𝓉 and cursive Unicode letters
- [Strikethrough Text](https://everything.sknl.dev/tools/strikethrough-text) — S̶t̶r̶i̶k̶e̶ through text with combining marks
- [Upside Down Text](https://everything.sknl.dev/tools/upside-down-text) — Flip text upside down (ʇxǝʇ uʍop ǝpısdn)
- [Small Caps Text](https://everything.sknl.dev/tools/small-caps-text) — sᴍᴀʟʟ ᴄᴀᴘs Unicode text
- [Bubble Text](https://everything.sknl.dev/tools/bubble-text) — Ⓒⓘⓡⓒⓛⓔⓓ and squared letters
- [Fancy Text to Plain Text](https://everything.sknl.dev/tools/fancy-to-plain-text) — Turn Unicode-styled text back into normal letters

</details>

<details>
<summary><strong>Design Tools</strong> (35)</summary>

Color, gradients, CSS, SVG and typography.

- [SVG to PNG](https://everything.sknl.dev/tools/svg-to-png) — Rasterize SVG at any size
- [Color Blindness Simulator](https://everything.sknl.dev/tools/color-blindness-simulator) — See images and palettes as people with color vision deficiencies do
- [Background Generator](https://everything.sknl.dev/tools/background-generator) — Wallpapers: mesh, gradients, noise and patterns at any size
- [Mesh Gradient Generator](https://everything.sknl.dev/tools/mesh-gradient-generator) — Soft, blended multi-color gradients
- [Pattern Generator](https://everything.sknl.dev/tools/pattern-generator) — Dots, grids, stripes, waves, checks and geometric patterns
- [Noise Texture Generator](https://everything.sknl.dev/tools/noise-texture-generator) — Grainy textures as PNG
- [CSS Pattern Generator](https://everything.sknl.dev/tools/css-pattern-generator) — Patterns you can copy as pure CSS backgrounds
- [Color Picker](https://everything.sknl.dev/tools/color-tools) — Pick and convert HEX, RGB, HSL, HSV and OKLCH
- [Contrast Checker](https://everything.sknl.dev/tools/contrast-checker) — WCAG 2 contrast ratio for text and UI
- [CSS clamp() Generator](https://everything.sknl.dev/tools/clamp-generator) — Fluid font sizes and spacing between two viewport widths
- [px to rem / em Converter](https://everything.sknl.dev/tools/px-to-rem) — Pixels to rem and em (and back) for any root size
- [Viewport Unit Calculator](https://everything.sknl.dev/tools/viewport-calculator) — vw, vh, vmin and vmax to pixels
- [8px Grid Calculator](https://everything.sknl.dev/tools/grid-calculator) — Snap sizes to an 8-point (or any) grid
- [Golden Ratio Calculator](https://everything.sknl.dev/tools/golden-ratio) — Split a size by φ and build a golden type scale
- [Gradient Generator](https://everything.sknl.dev/tools/gradient-generator) — Linear, radial and conic CSS gradients
- [SVG Viewer](https://everything.sknl.dev/tools/svg-tools) — Preview and inspect SVG safely
- [Palette Generator](https://everything.sknl.dev/tools/palette-generator) — Harmonies, shades, tints and full scales
- [Shadow Generator](https://everything.sknl.dev/tools/css-shadow) — Layered CSS box-shadows with live preview
- [Border Radius](https://everything.sknl.dev/tools/border-radius) — Per-corner border-radius CSS
- [Type Scale](https://everything.sknl.dev/tools/type-scale) — Modular typographic scale as CSS
- [Font Pairing](https://everything.sknl.dev/tools/font-pairing) — Try heading and body font combinations
- [Font Preview](https://everything.sknl.dev/tools/font-inspector) — Preview local font files and type specimens
- [SVG Optimizer](https://everything.sknl.dev/tools/svg-optimizer) — Minify SVG and strip editor metadata
- [SVG Inspector](https://everything.sknl.dev/tools/svg-inspector) — viewBox, dimensions, elements and safety report
- [Spacing Calculator](https://everything.sknl.dev/tools/spacing-calculator) — px ⇄ rem and spacing scales as CSS tokens
- [Text Shadow Generator](https://everything.sknl.dev/tools/text-shadow-generator) — Layered, 3D and neo-brutal text shadows
- [Glassmorphism Generator](https://everything.sknl.dev/tools/glassmorphism-generator) — Frosted-glass cards with backdrop blur
- [Neumorphism Generator](https://everything.sknl.dev/tools/neumorphism-generator) — Soft UI surfaces: flat, concave, convex, pressed
- [Neo-Brutalism Generator](https://everything.sknl.dev/tools/neo-brutalism-generator) — Thick borders, hard shadows and tactile states
- [CSS Button Generator](https://everything.sknl.dev/tools/css-button-generator) — Solid, outline, soft and neo-brutal buttons with hover states
- [CSS Blob Generator](https://everything.sknl.dev/tools/css-blob-generator) — Organic blob shapes with pure border-radius
- [CSS Noise Generator](https://everything.sknl.dev/tools/css-noise-generator) — Grain texture as a tiny inline SVG
- [Responsive Font Calculator](https://everything.sknl.dev/tools/responsive-font-calculator) — Font size that scales with the viewport, as clamp()
- [SVG to JSX](https://everything.sknl.dev/tools/svg-to-jsx) — Convert SVG markup into clean React JSX/TSX components
- [SVG to React Native](https://everything.sknl.dev/tools/svg-to-react-native) — Convert SVG markup into react-native-svg components

</details>

<details>
<summary><strong>File Tools</strong> (12)</summary>

Inspect, archive, rename, compare and analyze files.

- [Batch Image Processor](https://everything.sknl.dev/tools/batch-images) — Resize, convert and compress many images to a ZIP
- [Hex Viewer](https://everything.sknl.dev/tools/hex-viewer) — Raw bytes of any file in hex and ASCII, with search and an inspector
- [File Inspector](https://everything.sknl.dev/tools/file-inspector) — Type, signature, metadata and hex for any file
- [ZIP Extractor](https://everything.sknl.dev/tools/zip-tool) — Browse a ZIP and extract selected files
- [ZIP Creator](https://everything.sknl.dev/tools/zip-create) — Bundle files and folders into a ZIP
- [File Type Detector](https://everything.sknl.dev/tools/file-type-detector) — Identify a file by its contents, not its name
- [File Size Analyzer](https://everything.sknl.dev/tools/file-size-analyzer) — See what takes up space in a folder
- [Batch Rename](https://everything.sknl.dev/tools/batch-rename) — Rename many files with patterns, then download as ZIP
- [Duplicate File Finder](https://everything.sknl.dev/tools/duplicate-files) — Find identical files by content hash
- [File Compare](https://everything.sknl.dev/tools/file-compare) — Check whether two files are byte-for-byte identical
- [Folder Overview](https://everything.sknl.dev/tools/folder-inspector) — Count files by type across a dropped folder
- [Archive Browser](https://everything.sknl.dev/tools/zip-browser) — Look inside ZIP files without extracting

</details>

<details>
<summary><strong>Utilities</strong> (78)</summary>

Unit converters and everyday calculators.

- [Unix Timestamp](https://everything.sknl.dev/tools/unix-timestamp) — Current epoch time and conversions
- [Number Base Converter](https://everything.sknl.dev/tools/number-base-converter) — Binary, octal, decimal, hex and any base 2–36, any size
- [Aspect Ratio Calculator](https://everything.sknl.dev/tools/aspect-ratio) — Calculate and scale dimensions by ratio
- [DPI & Print Size](https://everything.sknl.dev/tools/dpi-calculator) — Pixels, inches and DPI for printing
- [Unit Converter](https://everything.sknl.dev/tools/unit-converter) — Length, mass, temperature, data, speed and more
- [Compound Interest](https://everything.sknl.dev/tools/compound-interest) — Growth with contributions, year by year
- [QR Code Generator](https://everything.sknl.dev/tools/qr-generator) — Links, text, Wi-Fi, contacts and more, PNG or SVG
- [Length Converter](https://everything.sknl.dev/tools/length-converter) — Convert length units instantly
- [Weight Converter](https://everything.sknl.dev/tools/weight-converter) — Convert weight units instantly
- [Temperature Converter](https://everything.sknl.dev/tools/temperature-converter) — Convert temperature units instantly
- [Speed Converter](https://everything.sknl.dev/tools/speed-converter) — Convert speed units instantly
- [Area Converter](https://everything.sknl.dev/tools/area-converter) — Convert area units instantly
- [Volume Converter](https://everything.sknl.dev/tools/volume-converter) — Convert volume units instantly
- [Bytes Converter](https://everything.sknl.dev/tools/bytes-converter) — Convert bytes units instantly
- [Percentage Calculator](https://everything.sknl.dev/tools/percentage-calculator) — Percent of, what percent, change and difference
- [Percentage Change](https://everything.sknl.dev/tools/percentage-change) — Increase or decrease between two values
- [Ratio Calculator](https://everything.sknl.dev/tools/ratio-calculator) — Simplify ratios and solve a : b = c : x
- [CAGR Calculator](https://everything.sknl.dev/tools/cagr-calculator) — Compound annual growth rate between two values
- [Loan Calculator](https://everything.sknl.dev/tools/loan-calculator) — Monthly loan payment, total interest and amortization schedule
- [EMI Calculator](https://everything.sknl.dev/tools/emi-calculator) — Equated monthly installment for any loan
- [Discount Calculator](https://everything.sknl.dev/tools/discount-calculator) — Sale price, savings and stacked discounts
- [Tip Calculator](https://everything.sknl.dev/tools/tip-calculator) — Tip and split the bill
- [Time Calculator](https://everything.sknl.dev/tools/time-calculator) — Add and subtract hours, minutes and seconds
- [Date Difference](https://everything.sknl.dev/tools/date-difference) — Days, weeks and business days between dates
- [Time Zone Converter](https://everything.sknl.dev/tools/timezone-converter) — Compare a moment across time zones
- [Resolution Calculator](https://everything.sknl.dev/tools/resolution-calculator) — Megapixels, aspect ratio and pixel density
- [Scientific Calculator](https://everything.sknl.dev/tools/scientific-calculator) — Trigonometry, logs, powers, factorials and history
- [Simple Interest](https://everything.sknl.dev/tools/simple-interest) — Interest on a principal without compounding
- [SIP Calculator](https://everything.sknl.dev/tools/sip-calculator) — Future value of a monthly investment plan
- [Inflation Calculator](https://everything.sknl.dev/tools/inflation-calculator) — Future cost and purchasing power over time
- [Savings Goal Calculator](https://everything.sknl.dev/tools/savings-goal) — How long until you reach a savings target
- [Rule of 72](https://everything.sknl.dev/tools/rule-of-72) — Years for an investment to double
- [Unit Price Comparison](https://everything.sknl.dev/tools/unit-price) — Which pack is better value per gram, ml or piece
- [VAT / GST / Sales Tax](https://everything.sknl.dev/tools/vat-calculator) — Add or remove tax from a price
- [Average Calculator](https://everything.sknl.dev/tools/average-calculator) — Mean, sum and count of a list of numbers
- [Weighted Average](https://everything.sknl.dev/tools/weighted-average) — Average where each value has a weight
- [Prime Number Checker](https://everything.sknl.dev/tools/prime-checker) — Is it prime? Prime factorization and the next prime
- [GCD & LCM Calculator](https://everything.sknl.dev/tools/gcd-lcm) — Greatest common divisor and least common multiple
- [Factorial Calculator](https://everything.sknl.dev/tools/factorial-calculator) — Exact n! for large numbers
- [Exponent & Root Calculator](https://everything.sknl.dev/tools/exponent-calculator) — Powers and nth roots
- [Logarithm Calculator](https://everything.sknl.dev/tools/logarithm-calculator) — log in any base, ln and log₂
- [Modulo Calculator](https://everything.sknl.dev/tools/modulo-calculator) — Modulo vs. remainder, and the integer quotient
- [Quadratic Equation Solver](https://everything.sknl.dev/tools/quadratic-solver) — Real and complex roots of ax² + bx + c
- [Fraction Calculator](https://everything.sknl.dev/tools/fraction-calculator) — Add, subtract, multiply and divide fractions
- [Split Bill Calculator](https://everything.sknl.dev/tools/split-bill) — Split a bill and tip between people
- [Proportion Calculator](https://everything.sknl.dev/tools/proportion-calculator) — Solve a : b = c : x and simplify ratios
- [Mortgage Calculator](https://everything.sknl.dev/tools/mortgage-calculator) — Monthly payment, total interest and amortization
- [World Clock](https://everything.sknl.dev/tools/world-clock) — Current time across cities and time zones
- [Wi-Fi QR Code](https://everything.sknl.dev/tools/wifi-qr) — Let guests join your Wi-Fi by scanning
- [Contact QR Code (vCard)](https://everything.sknl.dev/tools/vcard-qr) — A scannable business card
- [QR Code Scanner](https://everything.sknl.dev/tools/qr-scanner) — Read QR codes from images, screenshots or your camera
- [Barcode Generator](https://everything.sknl.dev/tools/barcode-generator) — Code 128, EAN-13, UPC-A, EAN-8 and Code 39
- [EAN-13 Barcode](https://everything.sknl.dev/tools/ean-barcode) — Retail product barcodes with automatic check digit
- [UPC-A Barcode](https://everything.sknl.dev/tools/upc-barcode) — US/Canada retail barcodes
- [Week Number](https://everything.sknl.dev/tools/week-number) — ISO week number, day of year and week date ranges
- [ISO 8601 Formatter](https://everything.sknl.dev/tools/iso-8601-formatter) — A date in ISO 8601, RFC 2822, Unix and more
- [Relative Time](https://everything.sknl.dev/tools/relative-time) — “3 days ago” or “in 2 hours” for any date
- [Countdown](https://everything.sknl.dev/tools/countdown-timer) — Live countdown to (or time since) any date
- [Duration Calculator](https://everything.sknl.dev/tools/duration-calculator) — Add durations like 1h 30m + 2:20:00, convert to ISO 8601
- [Working Days Calculator](https://everything.sknl.dev/tools/working-days) — Business days between dates, skipping weekends and holidays
- [Add / Subtract Days](https://everything.sknl.dev/tools/add-days) — The date N days before or after another
- [Random Number Generator](https://everything.sknl.dev/tools/random-number) — Secure random numbers in any range, unique or sorted
- [Random Color Generator](https://everything.sknl.dev/tools/random-color) — Random colors with HEX, RGB and HSL
- [Random Name Generator](https://everything.sknl.dev/tools/random-name) — Made-up names and usernames for testing
- [Random Picker](https://everything.sknl.dev/tools/random-picker) — Pick winners or shuffle a list fairly
- [Dice Roller & Coin Flip](https://everything.sknl.dev/tools/dice-roller) — Roll any dice (d4–d100) or flip a coin
- [Roman Numeral Converter](https://everything.sknl.dev/tools/roman-numerals) — Numbers to Roman numerals and back (1–3999)
- [Number to Words](https://everything.sknl.dev/tools/number-to-words) — Write any number out in English words
- [Amount in Words (Cheque Writer)](https://everything.sknl.dev/tools/amount-in-words) — Money amounts written out for cheques and invoices
- [Stopwatch](https://everything.sknl.dev/tools/stopwatch) — Precise stopwatch with lap times
- [Countdown Timer](https://everything.sknl.dev/tools/timer) — Minutes-and-seconds timer with an alarm
- [Pomodoro Timer](https://everything.sknl.dev/tools/pomodoro-timer) — Focus and break rounds (25/5/15) with sound
- [BMI Calculator](https://everything.sknl.dev/tools/bmi-calculator) — Body mass index and the healthy weight range for your height
- [Calorie Calculator (TDEE)](https://everything.sknl.dev/tools/calorie-calculator) — Daily calories to maintain, lose or gain weight
- [Age Calculator](https://everything.sknl.dev/tools/age-calculator) — Exact age in years, months and days, and the next birthday
- [Fuel Cost Calculator](https://everything.sknl.dev/tools/fuel-cost-calculator) — Trip fuel cost from distance, economy and price
- [Electricity Cost Calculator](https://everything.sknl.dev/tools/electricity-cost-calculator) — Running cost of a device per day, month and year
- [Running Pace Calculator](https://everything.sknl.dev/tools/pace-calculator) — Pace, speed and race-time predictions

</details>

<details>
<summary><strong>Business Tools</strong> (23)</summary>

Invoices, receipts, quotes and the numbers behind a business.

- [Hourly to Annual Salary](https://everything.sknl.dev/tools/salary-calculator) — Convert between hourly, weekly, monthly and yearly pay
- [ROI Calculator](https://everything.sknl.dev/tools/roi-calculator) — Return on investment, with annualized return
- [Freelance Rate Calculator](https://everything.sknl.dev/tools/freelance-rate-calculator) — Hourly and day rate from your income goal, costs and tax
- [Invoice Generator](https://everything.sknl.dev/tools/invoice-generator) — Professional invoices with line items, tax and discounts, saved as PDF
- [Receipt Generator](https://everything.sknl.dev/tools/receipt-generator) — Payment receipts as printable PDFs
- [Quote / Estimate Generator](https://everything.sknl.dev/tools/quote-generator) — Price quotes with validity dates
- [Simple Bill Generator](https://everything.sknl.dev/tools/bill-generator) — A quick bill for a customer
- [Expense Report](https://everything.sknl.dev/tools/expense-report) — Itemized expenses for reimbursement
- [Packing Slip](https://everything.sknl.dev/tools/packing-slip) — Shipment contents without prices
- [Profit Margin Calculator](https://everything.sknl.dev/tools/profit-margin) — Margin, markup and profit from cost and price
- [Markup Calculator](https://everything.sknl.dev/tools/markup-calculator) — Selling price from cost and markup
- [Break-even Calculator](https://everything.sknl.dev/tools/break-even-calculator) — Units and revenue needed to cover costs
- [Revenue Calculator](https://everything.sknl.dev/tools/revenue-calculator) — Revenue now and projected with monthly growth
- [Commission Calculator](https://everything.sknl.dev/tools/commission-calculator) — Sales commission and total earnings
- [ROAS Calculator](https://everything.sknl.dev/tools/roas-calculator) — Return on ad spend
- [Conversion Rate Calculator](https://everything.sknl.dev/tools/conversion-rate) — Conversions as a share of visitors
- [CTR Calculator](https://everything.sknl.dev/tools/ctr-calculator) — Click-through rate from impressions and clicks
- [CPM Calculator](https://everything.sknl.dev/tools/cpm-calculator) — Cost per thousand impressions
- [CPC Calculator](https://everything.sknl.dev/tools/cpc-calculator) — Cost per click
- [Timesheet to Invoice](https://everything.sknl.dev/tools/invoice-hours) — Turn hours × rate into an invoice
- [Purchase Order Generator](https://everything.sknl.dev/tools/purchase-order) — Purchase orders to send to suppliers
- [Proforma Invoice](https://everything.sknl.dev/tools/proforma-invoice) — A preliminary invoice for quotes and customs
- [Credit Note](https://everything.sknl.dev/tools/credit-note) — Credit notes for refunds and invoice corrections

</details>

<details>
<summary><strong>Social Media Tools</strong> (17)</summary>

Post images, captions, hashtags and character limits for every platform.

- [Open Graph Image (1200x630)](https://everything.sknl.dev/tools/og-image-maker) — Link-preview images for websites and blogs
- [Social Image Maker](https://everything.sknl.dev/tools/social-image-maker) — Post images for every platform, photo, background, headline
- [Social Character Counter](https://everything.sknl.dev/tools/social-character-counter) — Live limits for X, Instagram, LinkedIn, TikTok, YouTube, SEO and SMS
- [Caption Formatter](https://everything.sknl.dev/tools/caption-formatter) — Instagram-safe line breaks and tidy hashtags
- [Social Image Resizer](https://everything.sknl.dev/tools/social-image-resizer) — Fit a photo to any platform size with safe areas
- [Instagram Post (1080x1080)](https://everything.sknl.dev/tools/instagram-post-image) — Square posts
- [Instagram Story (1080x1920)](https://everything.sknl.dev/tools/instagram-story-image) — Stories and Reels covers with safe areas
- [X / Twitter Post Image (1600x900)](https://everything.sknl.dev/tools/x-post-image) — In-feed images that don’t get cropped
- [X / Twitter Header (1500x500)](https://everything.sknl.dev/tools/x-header-image) — Profile header with avatar overlap guide
- [LinkedIn Post (1200x627)](https://everything.sknl.dev/tools/linkedin-post-image) — Feed images and article covers
- [LinkedIn Banner (1584x396)](https://everything.sknl.dev/tools/linkedin-banner-image) — Profile background banner
- [YouTube Thumbnail (1280x720)](https://everything.sknl.dev/tools/youtube-thumbnail-image) — Bold thumbnails with big readable text
- [YouTube Banner (2560x1440)](https://everything.sknl.dev/tools/youtube-banner-image) — Channel art with the TV/desktop/mobile safe area
- [Profile Picture Maker](https://everything.sknl.dev/tools/profile-picture-maker) — Square or round avatars from any photo
- [Line Break Formatter](https://everything.sknl.dev/tools/line-break-formatter) — Keep blank lines in Instagram and LinkedIn posts
- [Hashtag Formatter](https://everything.sknl.dev/tools/hashtag-formatter) — Turn words into clean, unique #CamelCase hashtags
- [Thread Splitter](https://everything.sknl.dev/tools/thread-splitter) — Split long text into numbered posts for X, Threads, Bluesky or Mastodon

</details>

<details>
<summary><strong>Privacy & Security</strong> (20)</summary>

Passwords, secrets, metadata removal and redaction.

- [Random String Generator](https://everything.sknl.dev/tools/random-string) — Random strings from any character set
- [Secret Key Generator](https://everything.sknl.dev/tools/secret-generator) — 256-bit keys as hex, Base64 or Base64URL
- [File Hash / Checksum](https://everything.sknl.dev/tools/file-hash) — SHA-256, SHA-384, SHA-512 and SHA-1 of any file, verify downloads
- [2FA Code Generator (TOTP)](https://everything.sknl.dev/tools/totp-generator) — Live authenticator codes from a secret or otpauth:// link, plus setup QR codes
- [Key Pair Generator](https://everything.sknl.dev/tools/key-pair-generator) — Ed25519, RSA and ECDSA keys as OpenSSH, PEM and JWK
- [SSH Key Generator](https://everything.sknl.dev/tools/ssh-key-generator) — id_ed25519 / id_rsa key pairs ready for ~/.ssh and GitHub
- [RSA Key Generator](https://everything.sknl.dev/tools/rsa-key-generator) — 2048–4096-bit RSA keys in PEM (SPKI / PKCS#8)
- [Text Redactor](https://everything.sknl.dev/tools/text-redactor) — Black out emails, phone numbers, cards and names
- [Encrypt Text](https://everything.sknl.dev/tools/encrypt-text) — Turn a message into password-protected Base64
- [Decrypt Text](https://everything.sknl.dev/tools/decrypt-text) — Read a message encrypted with Encrypt Text
- [Encrypt File](https://everything.sknl.dev/tools/encrypt-file) — Lock any file with a password (AES-256-GCM)
- [Decrypt File](https://everything.sknl.dev/tools/decrypt-file) — Open a .enc file encrypted with Encrypt File
- [Password Generator](https://everything.sknl.dev/tools/password-generator) — Strong random passwords with entropy estimate
- [Passphrase Generator](https://everything.sknl.dev/tools/passphrase-generator) — Memorable multi-word passphrases
- [EXIF Viewer](https://everything.sknl.dev/tools/exif-viewer) — See exactly what your photos reveal
- [EXIF Remover](https://everything.sknl.dev/tools/exif-remover) — Remove location and camera data from photos
- [Token Inspector](https://everything.sknl.dev/tools/jwt-inspect) — Check a JWT’s claims and expiry before using it
- [Random Hex Generator](https://everything.sknl.dev/tools/random-hex) — Secure random hexadecimal strings
- [Random Base64 / Key Generator](https://everything.sknl.dev/tools/random-base64) — Secure random bytes as hex, Base64 and Base64URL
- [PIN Generator](https://everything.sknl.dev/tools/pin-generator) — Random numeric PINs

</details>

<details>
<summary><strong>Media Tools</strong> (40)</summary>

Inspect and trim audio, extract video frames, make GIFs.

- [GIF Frame Extractor](https://everything.sknl.dev/tools/gif-frames) — Split an animated GIF into individual frames
- [Webcam Photo](https://everything.sknl.dev/tools/webcam-photo) — Take photos with your camera, with a countdown
- [Tone Generator](https://everything.sknl.dev/tools/tone-generator) — Sine, square, saw and triangle tones at any frequency
- [White / Pink / Brown Noise](https://everything.sknl.dev/tools/noise-generator) — Noise for focus, sleep or acoustic testing
- [Metronome](https://everything.sknl.dev/tools/metronome) — Accurate clicks with accents, 30–260 BPM
- [Audio Inspector](https://everything.sknl.dev/tools/audio-inspector) — Format, duration, sample rate, tags and waveform
- [Audio Trimmer](https://everything.sknl.dev/tools/audio-trimmer) — Cut a section of audio and save it as WAV
- [Video Frame Extractor](https://everything.sknl.dev/tools/video-frames) — Save frames at any time or interval as images
- [Trim Video](https://everything.sknl.dev/tools/video-trim) — Cut a clip out of a video and save it (re-encoded in real time)
- [Waveform Viewer](https://everything.sknl.dev/tools/audio-waveform) — Render a waveform image for any audio file
- [Video Metadata](https://everything.sknl.dev/tools/video-inspector) — Duration, resolution and frame preview
- [Video Thumbnails](https://everything.sknl.dev/tools/video-thumbnails) — A grid of evenly spaced thumbnails from a video
- [Video to GIF](https://everything.sknl.dev/tools/video-to-gif) — Turn a short clip into an animated GIF
- [Audio Spectrogram](https://everything.sknl.dev/tools/audio-spectrogram) — See frequencies over time; find the dominant pitch
- [Extract Audio from Video](https://everything.sknl.dev/tools/extract-audio) — Save a video’s soundtrack as WAV (trim and fade optional)
- [Change Audio Volume](https://everything.sknl.dev/tools/audio-volume) — Make audio louder or quieter, with fades
- [Audio Fade In / Out](https://everything.sknl.dev/tools/audio-fade) — Add smooth fades to a clip
- [Crop Video](https://everything.sknl.dev/tools/video-crop) — Crop to 1:1, 9:16, 4:5 or 16:9
- [Compress Video](https://everything.sknl.dev/tools/video-compress) — Smaller video by lowering resolution and bitrate
- [Resize Video](https://everything.sknl.dev/tools/video-resize) — Scale a video down to any size
- [Remove Audio from Video](https://everything.sknl.dev/tools/mute-video) — A silent copy of your video
- [Images to GIF](https://everything.sknl.dev/tools/gif-maker-media) — Turn a set of images into an animated GIF
- [Screen Recorder](https://everything.sknl.dev/tools/screen-recorder) — Record your screen, a window or a tab, with mic and system audio
- [Webcam Recorder](https://everything.sknl.dev/tools/webcam-recorder) — Record video from your camera and microphone
- [Voice Recorder](https://everything.sknl.dev/tools/voice-recorder) — Record audio from your microphone, save as WebM/M4A or WAV
- [Change Audio Speed](https://everything.sknl.dev/tools/audio-speed) — Speed up or slow down audio (pitch follows, like a tape)
- [Change Tempo (Keep Pitch)](https://everything.sknl.dev/tools/audio-tempo) — Faster or slower audio without the chipmunk effect
- [Pitch Shifter](https://everything.sknl.dev/tools/audio-pitch) — Shift pitch up or down in semitones, keeping the length
- [Reverse Audio](https://everything.sknl.dev/tools/reverse-audio) — Play a recording backwards
- [Normalize Audio](https://everything.sknl.dev/tools/normalize-audio) — Raise the level so the loudest peak hits a target
- [Remove Silence](https://everything.sknl.dev/tools/remove-silence) — Cut long pauses and trim silent starts and ends
- [Stereo to Mono](https://everything.sknl.dev/tools/stereo-to-mono) — Mix to mono, duplicate to stereo, swap or extract channels
- [Audio to WAV Converter](https://everything.sknl.dev/tools/audio-converter) — Convert MP3, M4A, Ogg, FLAC or video audio to WAV (16/24/32-bit, any sample rate)
- [Audio Joiner](https://everything.sknl.dev/tools/audio-joiner) — Merge several audio files into one, with gaps or crossfades
- [Frequency Sweep](https://everything.sknl.dev/tools/frequency-sweep) — A tone gliding from low to high, test speakers and hearing
- [Binaural Beats](https://everything.sknl.dev/tools/binaural-beats) — Slightly different tones in each ear (headphones)
- [DTMF Tone Generator](https://everything.sknl.dev/tools/dtmf-generator) — Telephone keypad tones for any number
- [Rotate / Flip Video](https://everything.sknl.dev/tools/video-rotate) — Turn a sideways video upright or mirror it
- [Change Video Speed](https://everything.sknl.dev/tools/video-speed) — Speed up or slow down a video (audio pitch is kept)
- [Video Converter (WebM / MP4)](https://everything.sknl.dev/tools/video-converter) — Re-encode a video to WebM or MP4, whatever this browser can encode

</details>

<details>
<summary><strong>IT Tools</strong> (31)</summary>

Bcrypt, ULID, BIP39, TOML/XML converters, MAC/IPv6 network, phone, IBAN and developer utilities.

- [HTML WYSIWYG Editor](https://everything.sknl.dev/tools/html-wysiwyg-editor) — Rich-text visual editor with live formatted HTML output
- [Docker Run to Compose](https://everything.sknl.dev/tools/docker-run-to-docker-compose-converter) — Convert docker run commands into docker-compose.yml
- [Emoji Picker](https://everything.sknl.dev/tools/emoji-picker) — Search emojis by keyword, group, code point or Unicode
- [Bcrypt Hash & Verify](https://everything.sknl.dev/tools/bcrypt) — Privacy-first bcrypt password hashing and verification
- [ULID Generator](https://everything.sknl.dev/tools/ulid-generator) — Generate and inspect lexicographically sortable ULIDs
- [BIP39 Passphrase Generator](https://everything.sknl.dev/tools/bip39-generator) — Generate and convert BIP39 mnemonic phrases and entropy
- [Password Strength Analyzer](https://everything.sknl.dev/tools/password-strength-analyzer) — Estimate password entropy, score and brute-force crack time
- [PDF Signature Checker](https://everything.sknl.dev/tools/pdf-signature-checker) — Inspect digital signatures and X.509 certificates in PDFs
- [Text to NATO Alphabet](https://everything.sknl.dev/tools/text-to-nato-alphabet) — Convert text into the NATO phonetic alphabet
- [YAML to TOML](https://everything.sknl.dev/tools/yaml-to-toml) — Convert YAML documents into TOML
- [JSON to TOML](https://everything.sknl.dev/tools/json-to-toml) — Convert JSON data into TOML
- [TOML to JSON](https://everything.sknl.dev/tools/toml-to-json) — Convert TOML configuration into JSON
- [TOML to YAML](https://everything.sknl.dev/tools/toml-to-yaml) — Convert TOML configuration into YAML
- [XML to JSON](https://everything.sknl.dev/tools/xml-to-json) — Parse XML markup into structured JSON
- [JSON to XML](https://everything.sknl.dev/tools/json-to-xml) — Serialize JSON objects into XML markup
- [List Converter](https://everything.sknl.dev/tools/list-converter) — Deduplicate, sort, trim, wrap and join lists
- [Basic Auth Generator](https://everything.sknl.dev/tools/basic-auth-generator) — Build and decode HTTP Basic Authorization headers
- [Meta Tag Generator](https://everything.sknl.dev/tools/meta-tag-generator) — Generate Open Graph and Twitter Card HTML meta tags
- [Outlook SafeLink Decoder](https://everything.sknl.dev/tools/safelink-decoder) — Extract the original destination URL from SafeLinks URLs
- [Random Port Generator](https://everything.sknl.dev/tools/random-port-generator) — Generate random TCP/UDP port numbers outside well-known ports
- [Email Normalizer](https://everything.sknl.dev/tools/email-normalizer) — Canonicalize email addresses by provider dot and plus rules
- [MAC Address Lookup](https://everything.sknl.dev/tools/mac-address-lookup) — Find hardware vendor details from a MAC address on-device
- [MAC Address Generator](https://everything.sknl.dev/tools/mac-address-generator) — Generate random MAC addresses with custom OUI prefixes
- [IPv6 ULA Generator](https://everything.sknl.dev/tools/ipv6-ula-generator) — Generate RFC 4193 IPv6 Unique Local Addresses from a MAC
- [ETA Calculator](https://everything.sknl.dev/tools/eta-calculator) — Estimate total duration and exact completion time from rate
- [Benchmark Builder](https://everything.sknl.dev/tools/benchmark-builder) — Compare execution samples with mean, variance and Markdown tables
- [String Obfuscator](https://everything.sknl.dev/tools/string-obfuscator) — Mask sensitive strings while keeping leading or trailing characters
- [Numeronym Generator](https://everything.sknl.dev/tools/numeronym-generator) — Shorten words into numeronyms like i18n and k8s
- [ASCII Art Text Generator](https://everything.sknl.dev/tools/ascii-text-drawer) — Render text banners in 300+ FIGlet ASCII fonts on-device
- [Phone Parser & Formatter](https://everything.sknl.dev/tools/phone-parser-and-formatter) — Parse, validate and format phone numbers worldwide
- [IBAN Validator & Parser](https://everything.sknl.dev/tools/iban-validator-and-parser) — Validate IBAN numbers, extract BBAN and check QR-IBAN

</details>

## Documentation

- [`SECURITY.md`](SECURITY.md): security architecture and private vulnerability reporting
- [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md): bundled assets and third-party dependency licenses
- [`LICENSE`](LICENSE): full GPL-3.0-only license text
- [Privacy](https://everything.sknl.dev/privacy): how local processing and network-client tools work
- [`public/llms.txt`](public/llms.txt) / [`public/llms-full.txt`](public/llms-full.txt) / [`public/pricing.md`](public/pricing.md): machine-readable site and tool summaries generated by `bun run seo`

## License

Everything Kit is licensed under the [GNU General Public License v3.0](LICENSE) (`GPL-3.0-only`).

Third-party libraries and bundled assets retain their own licenses, documented in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and published under `/licenses/`.
