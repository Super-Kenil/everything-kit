import { readFileSync } from "node:fs";
import { join } from "node:path";

const tools = JSON.parse(readFileSync("src/data/tools.json", "utf8"));
const byCat = new Map();
for (const t of tools) {
  if (!byCat.has(t.c)) byCat.set(t.c, []);
  byCat.get(t.c).push(t.s);
}

const dashRe = /[-–—]/;
const aiWordsRe =
  /\b(delve|leverage|utilize|utilise|robust|comprehensive|seamless|seamlessly|crucial|vital|pivotal|streamline|enhance|elevate|empower|game changer|cutting edge|moreover|furthermore|in today's|whether you're|effortless|effortlessly|ultimately|undoubtedly|transformative|groundbreaking|innovative|meticulous|paramount|tapestry|unlock)\b/i;

const targetCats = process.argv.slice(2);
const cats = targetCats.length ? targetCats : [...byCat.keys()];

let totalErrors = 0;
let totalChecked = 0;
const seenTitles = new Map();
const seenDescs = new Map();
const seenIntros = new Map();

for (const cat of cats) {
  const expected = byCat.get(cat) ?? [];
  const file = join("src/data/tool-seo", `${cat}.json`);
  let data;
  try {
    data = JSON.parse(readFileSync(file, "utf8"));
  } catch (e) {
    console.error(`[${cat}] INVALID JSON: ${e.message}`);
    totalErrors++;
    continue;
  }
  const actual = Object.keys(data);
  const missing = expected.filter((s) => !(s in data));
  const extra = actual.filter((s) => !expected.includes(s));
  const errs = [];
  if (missing.length) errs.push(`missing ${missing.length}: ${missing.slice(0, 8).join(", ")}`);
  if (extra.length) errs.push(`extra ${extra.length}: ${extra.slice(0, 8).join(", ")}`);

  for (const slug of actual) {
    totalChecked++;
    const e = data[slug];
    if (!e || typeof e !== "object") {
      errs.push(`${slug}: not an object`);
      continue;
    }
    const checkProse = (field, text) => {
      if (typeof text !== "string" || !text.trim()) {
        errs.push(`${slug}.${field}: empty`);
        return;
      }
      if (dashRe.test(text)) {
        const hit = text.match(/[^\s]*[-–—][^\s]*/g)?.slice(0, 3).join(", ");
        errs.push(`${slug}.${field}: contains hyphen/dash (${hit})`);
      }
      const ai = text.match(aiWordsRe);
      if (ai) errs.push(`${slug}.${field}: AI word "${ai[0]}"`);
    };

    checkProse("t", e.t);
    checkProse("d", e.d);
    checkProse("i", e.i);

    if (typeof e.t === "string" && e.t.length + 17 > 65) {
      errs.push(`${slug}.t: too long (${e.t.length + 17} chars with brand)`);
    }
    if (typeof e.d === "string" && (e.d.length < 95 || e.d.length > 160)) {
      errs.push(`${slug}.d: length ${e.d.length} outside 95..160`);
    }
    if (!Array.isArray(e.k) || e.k.length < 3 || e.k.some((w) => typeof w !== "string" || !w.trim())) {
      errs.push(`${slug}.k: need >=3 non-empty keywords`);
    }
    if (!Array.isArray(e.s) || e.s.length !== 3) {
      errs.push(`${slug}.s: need exactly 3 steps`);
    } else {
      e.s.forEach((step, idx) => checkProse(`s[${idx}]`, step));
    }
    if (!Array.isArray(e.f) || e.f.length !== 2) {
      errs.push(`${slug}.f: need exactly 2 FAQ pairs`);
    } else {
      e.f.forEach((pair, idx) => {
        if (!Array.isArray(pair) || pair.length !== 2) errs.push(`${slug}.f[${idx}]: invalid pair`);
        else {
          checkProse(`f[${idx}][0]`, pair[0]);
          checkProse(`f[${idx}][1]`, pair[1]);
        }
      });
    }
    if (typeof e.i === "string") {
      const wc = e.i.trim().split(/\s+/).length;
      if (wc < 22 || wc > 70) errs.push(`${slug}.i: word count ${wc} outside 22..70`);
    }

    if (typeof e.t === "string") {
      const k = e.t.toLowerCase().trim();
      seenTitles.set(k, [...(seenTitles.get(k) ?? []), slug]);
    }
    if (typeof e.d === "string") {
      const k = e.d.toLowerCase().trim();
      seenDescs.set(k, [...(seenDescs.get(k) ?? []), slug]);
    }
    if (typeof e.i === "string") {
      const k = e.i.toLowerCase().trim();
      seenIntros.set(k, [...(seenIntros.get(k) ?? []), slug]);
    }
  }

  if (errs.length) {
    totalErrors += errs.length;
    console.error(`[${cat}] ${errs.length} issues (checked ${actual.length}/${expected.length}):`);
    for (const err of errs.slice(0, 25)) console.error(`  - ${err}`);
    if (errs.length > 25) console.error(`  ... and ${errs.length - 25} more`);
  } else {
    console.log(`[${cat}] OK (${actual.length}/${expected.length} tools)`);
  }
}

if (!targetCats.length) {
  const dupT = [...seenTitles.entries()].filter(([, v]) => v.length > 1);
  const dupD = [...seenDescs.entries()].filter(([, v]) => v.length > 1);
  const dupI = [...seenIntros.entries()].filter(([, v]) => v.length > 1);
  if (dupT.length) {
    totalErrors += dupT.length;
    console.error("Duplicate titles:", dupT.slice(0, 10));
  }
  if (dupD.length) {
    totalErrors += dupD.length;
    console.error("Duplicate descriptions:", dupD.slice(0, 10));
  }
  if (dupI.length) {
    totalErrors += dupI.length;
    console.error("Duplicate intros:", dupI.slice(0, 10));
  }
}

console.log(`Checked ${totalChecked} entries, ${totalErrors} issues.`);
process.exit(totalErrors > 0 ? 1 : 0);
