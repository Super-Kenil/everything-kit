# Third-party notices

Everything Kit is licensed under the GNU General Public License v3.0 (see `LICENSE`). It depends on and redistributes third-party software and assets under their respective licenses.

Copies of the third-party license texts are in `public/licenses/` and are included with the exported site at `/licenses/`. The project `LICENSE` and this file are copied to the exported site as `/LICENSE.txt` and `/THIRD_PARTY_NOTICES.md` by `scripts/post-export.mjs`.

## Source attribution

- **ATS Resume Checker** (`src/lib/career/`, `src/tools/ats-resume-checker.web.tsx`) is adapted from [vanshul22/resume-ats-finder](https://github.com/vanshul22/resume-ats-finder), created by **Vanshul Kesharwani** ([@vanshul22](https://github.com/vanshul22)). The upstream project provided the reference implementation for the ATS scoring, keyword matching, resume parsing, and document-extraction approach. Everything Kit's version reworks it to run fully in the browser with no AI or server calls. The upstream repository did not include a license file or package license field at the time of adaptation; this notice credits the original author's work.

## Bundled assets

- **Figlet fonts** (`public/fonts/figlet/`) come from [figlet.js](https://github.com/patorjk/figlet.js) and are distributed under the MIT License. A copy of that license is in `public/licenses/figlet.txt`. Individual `.flf` files may also contain their own author notices.
- **PDF.js worker** (`public/pdf.worker.min.mjs`) comes from `pdfjs-dist` and is distributed under the Apache License, Version 2.0. A copy of that license is in `public/licenses/pdfjs.txt`.
- **Geist and Geist Mono fonts** (`@fontsource-variable/geist`, `@fontsource-variable/geist-mono`) are distributed under the SIL Open Font License, Version 1.1. Copies are in `public/licenses/geist-OFL.txt` and `public/licenses/geist-mono-OFL.txt`.

## Dependencies

The tables cover the installed production dependency graph (direct and transitive). License texts for every package listed are in `public/licenses/`; the packages also include them in `node_modules` after `bun install`. An Apache 2.0 `NOTICE` file for TypeScript is included at `public/licenses/typescript-NOTICE.txt`.

### Direct dependencies

| Package | Version | License | License file |
| --- | --- | --- | --- |
| `@cantoo/pdf-lib` | 2.11.1 | MIT | `cantoo-pdf-lib.txt` |
| `@fontsource-variable/geist` | 5.3.1 | OFL-1.1 | `geist-OFL.txt` |
| `@fontsource-variable/geist-mono` | 5.3.1 | OFL-1.1 | `geist-mono-OFL.txt` |
| `@scure/bip39` | 2.4.0 | MIT | `scure-bip39.txt` |
| `@ui-sdk/core` | 0.1.0-beta.24 | Apache-2.0 | `ui-sdk-core.txt` |
| `@ui-sdk/react` | 0.1.0-beta.24 | Apache-2.0 | `ui-sdk-react.txt` |
| `bcryptjs` | 3.0.3 | BSD-3-Clause | `bcryptjs.txt` |
| `diff` | 9.0.0 | BSD-3-Clause | `diff.txt` |
| `docx-preview` | 0.4.1 | Apache-2.0 | `docx-preview.txt` |
| `dompurify` | 3.5.1 | (MPL-2.0 OR Apache-2.0) | `dompurify.txt` |
| `email-normalizer` | 1.0.0 | MIT | `email-normalizer.txt` |
| `emojilib` | 4.0.3 | MIT | `emojilib.txt` |
| `fflate` | 0.8.4 | MIT | `fflate.txt` |
| `figlet` | 1.13.0 | MIT | `figlet.txt` |
| `ibantools` | 4.5.4 | MIT or MPL-2.0 (using MIT) | `ibantools.txt` |
| `js-yaml` | 5.5.1 | MIT | `js-yaml.txt` |
| `jsqr` | 1.4.0 | Apache-2.0 | `jsqr.txt` |
| `libphonenumber-js` | 1.13.18 | MIT | `libphonenumber-js.txt` |
| `lucide-react` | 1.89.0 | ISC | `lucide-react.txt` |
| `marked` | 18.4.1 | MIT | `marked.txt` |
| `node-forge` | 1.4.4 | (BSD-3-Clause OR GPL-2.0) | `node-forge.txt` |
| `one` | 3.9.1 | MIT | `one.txt` |
| `oui-data` | 2.1.74 | BSD-2-Clause | `oui-data.txt` |
| `papaparse` | 5.7.1 | MIT | `papaparse.txt` |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | `pdfjs.txt` |
| `qrcode` | 1.5.4 | MIT | `qrcode.txt` |
| `react` | 19.3.1 | MIT | `react.txt` |
| `react-dom` | 19.3.1 | MIT | `react-dom.txt` |
| `smol-toml` | 1.9.1 | BSD-3-Clause | `smol-toml.txt` |
| `sql-formatter` | 15.10.0 | MIT | `sql-formatter.txt` |
| `unicode-emoji-json` | 0.9.0 | MIT | `unicode-emoji-json.txt` |

### Transitive dependencies

| Package | Version | License | License file |
| --- | --- | --- | --- |
| `@noble/hashes` | 2.4.0 | MIT | `noble-hashes.txt` |
| `ansi-regex` | 5.0.1 | MIT | `ansi-regex.txt` |
| `ansi-styles` | 4.3.0 | MIT | `ansi-styles.txt` |
| `argparse` | 3.0.4 | PSF-2.0 | `argparse.txt` |
| `camelcase` | 5.3.1 | MIT | `camelcase.txt` |
| `cliui` | 6.0.0 | ISC | `cliui.txt` |
| `color-convert` | 2.0.1 | MIT | `color-convert.txt` |
| `color-name` | 1.1.4 | MIT | `color-name.txt` |
| `commander` | 14.0.3 | MIT | `commander.txt` |
| `core-util-is` | 1.0.3 | MIT | `core-util-is.txt` |
| `culori` | 4.0.2 | MIT | `culori.txt` |
| `decamelize` | 1.2.0 | MIT | `decamelize.txt` |
| `dijkstrajs` | 1.0.3 | MIT | `dijkstrajs.txt` |
| `discontinuous-range` | 1.0.0 | MIT | `discontinuous-range.txt` |
| `emoji-regex` | 8.0.0 | MIT | `emoji-regex.txt` |
| `find-up` | 4.1.0 | MIT | `find-up.txt` |
| `get-caller-file` | 2.0.5 | ISC | `get-caller-file.txt` |
| `html-entities` | 2.6.0 | MIT | `html-entities.txt` |
| `immediate` | 3.0.6 | MIT | `immediate.txt` |
| `inherits` | 2.0.4 | ISC | `inherits.txt` |
| `is-fullwidth-code-point` | 3.0.0 | MIT | `is-fullwidth-code-point.txt` |
| `isarray` | 1.0.0 | MIT | `isarray.txt` |
| `jszip` | 3.10.2 | (MIT OR GPL-3.0-or-later) | `jszip.txt` |
| `lie` | 3.3.0 | MIT | `lie.txt` |
| `locate-path` | 5.0.0 | MIT | `locate-path.txt` |
| `moo` | 0.5.3 | BSD-3-Clause | `moo.txt` |
| `nearley` | 2.20.1 | MIT | `nearley.txt` |
| `node-html-better-parser` | 1.5.9 | MIT | `node-html-better-parser.txt` |
| `p-limit` | 2.3.0 | MIT | `p-limit.txt` |
| `p-locate` | 4.1.0 | MIT | `p-locate.txt` |
| `p-try` | 2.2.0 | MIT | `p-try.txt` |
| `pako` | 1.0.11 | (MIT AND Zlib) | `pako.txt` |
| `path-exists` | 4.0.0 | MIT | `path-exists.txt` |
| `pngjs` | 5.0.0 | MIT | `pngjs.txt` |
| `process-nextick-args` | 2.0.1 | MIT | `process-nextick-args.txt` |
| `railroad-diagrams` | 1.0.0 | CC0-1.0 (package.json); upstream LICENSE is MIT | `railroad-diagrams.txt` |
| `randexp` | 0.4.6 | MIT | `randexp.txt` |
| `readable-stream` | 2.3.8 | MIT | `readable-stream.txt` |
| `require-directory` | 2.1.1 | MIT | `require-directory.txt` |
| `require-main-filename` | 2.0.0 | ISC | `require-main-filename.txt` |
| `ret` | 0.1.15 | MIT | `ret.txt` |
| `safe-buffer` | 5.1.2 | MIT | `safe-buffer.txt` |
| `scheduler` | 0.28.0 | MIT | `scheduler.txt` |
| `set-blocking` | 2.0.0 | ISC | `set-blocking.txt` |
| `setimmediate` | 1.0.5 | MIT | `setimmediate.txt` |
| `string_decoder` | 1.1.1 | MIT | `string_decoder.txt` |
| `string-width` | 4.2.3 | MIT | `string-width.txt` |
| `strip-ansi` | 6.0.1 | MIT | `strip-ansi.txt` |
| `tslib` | 2.9.1 | 0BSD | `tslib.txt` |
| `typescript` | 7.0.2 | Apache-2.0 | `typescript.txt` |
| `util-deprecate` | 1.0.2 | MIT | `util-deprecate.txt` |
| `which-module` | 2.0.1 | ISC | `which-module.txt` |
| `wrap-ansi` | 6.2.0 | MIT | `wrap-ansi.txt` |
| `y18n` | 4.0.3 | ISC | `y18n.txt` |
| `yargs` | 15.4.1 | MIT | `yargs.txt` |
| `yargs-parser` | 18.1.3 | ISC | `yargs-parser.txt` |

### License notes

- `ibantools` is dual-licensed ("MIT or MPL-2.0"); Everything Kit uses it under the MIT License, reproduced in `public/licenses/ibantools.txt`.
- `pako` is licensed `(MIT AND Zlib)`: the MIT text and the Zlib license for its `lib/zlib` content are both included in `public/licenses/pako.txt`.
- `railroad-diagrams` declares CC0-1.0 in its `package.json`; the upstream repository `LICENSE` text, which is MIT, is preserved in `public/licenses/railroad-diagrams.txt`.
- Where a package is offered under a choice of licenses, Everything Kit relies on: `dompurify` under Apache-2.0, `ibantools` under MIT, `jszip` under MIT, and `node-forge` under BSD-3-Clause. The license files in `public/licenses/` contain the upstream texts bundled with each package (including alternative options where the package ships them).
