import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, ".decompile");
const read = (f) => JSON.parse(fs.readFileSync(path.join(out, f), "utf8"));

async function status(cat) {
  const registry = read("registry.json");
  const toolmap = read("toolmap.json");
  const cats = JSON.parse(fs.readFileSync(path.join(root, "src/data/categories.json"), "utf8"));
  const { implementedImpls } = await import(path.join(root, "src/tools/implemented.ts"));
  const { aliases } = await import(path.join(root, "src/tools/presets.ts"));
  for (const c of cats.filter((c) => !cat || c.slug === cat)) {
    const impls = new Map();
    let live = 0;
    for (const s of c.tools) {
      const impl = registry[s]?.impl ?? s;
      const done = implementedImpls.has(aliases[s]?.impl ?? s);
      if (done) live++;
      if (!impls.has(impl)) impls.set(impl, { module: toolmap[impl] ?? null, slugs: [], done: implementedImpls.has(impl) });
      impls.get(impl).slugs.push(s);
    }
    const todo = [...impls].filter(([, v]) => !v.done);
    console.log(`\n${c.slug}: ${live}/${c.tools.length} live · ${todo.length} impls to port`);
    if (cat) for (const [k, v] of todo) console.log(`  ${k.padEnd(28)} ${String(v.module ?? "-").padEnd(8)} ${v.slugs.join(",")}`);
  }
}

async function dump(names) {
  const { decompile, exportsOf } = await import("./decompile.js");
  const mods = read("modules.json");
  const toolmap = read("toolmap.json");
  const dest = path.join(out, "src");
  fs.mkdirSync(dest, { recursive: true });
  const deps = {};
  for (const n of names) {
    const id = /^\d+$/.test(n) ? n : toolmap[n];
    if (!id || !mods[id]) {
      console.log("missing", n);
      continue;
    }
    fs.writeFileSync(path.join(dest, `${n}.jsx`), await decompile(id));
    for (const x of mods[id].code.matchAll(/e\.i\((\d+)\)/g)) (deps[x[1]] ||= new Set()).add(n);
  }
  const rows = Object.entries(deps)
    .map(([d, s]) => [d, mods[d]?.code.length ?? 0, s.size, exportsOf(d).slice(0, 8).join(",")])
    .filter((r) => !/^[A-Z]/.test(r[3]) || r[3].includes(","))
    .sort((a, b) => b[2] - a[2]);
  for (const r of rows) console.log(r.join("\t"));
  console.log(`→ ${dest}`);
}

function aliasesFor(cat) {
  const registry = read("registry.json");
  const cats = JSON.parse(fs.readFileSync(path.join(root, "src/data/categories.json"), "utf8"));
  for (const s of cats.find((c) => c.slug === cat).tools) {
    const o = registry[s];
    if (!o || ((o.impl ?? s) === s && !o.preset)) continue;
    console.log(`  "${s}": { impl: "${o.impl ?? s}"${o.preset ? `, preset: ${JSON.stringify(o.preset)}` : ""} },`);
  }
}

const [cmd, ...args] = process.argv.slice(2);
if (cmd === "status") await status(args[0]);
else if (cmd === "dump") await dump(args);
else if (cmd === "aliases") aliasesFor(args[0]);
else console.log("usage: bun run decompile <status [category] | dump <impl|moduleId>... | aliases <category>>");
