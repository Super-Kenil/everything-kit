import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wrangler = join(root, "node_modules", ".bin", process.platform === "win32" ? "wrangler.cmd" : "wrangler");

function run(cmd, args) {
  const result = spawnSync(cmd, args, { stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const branch = spawnSync("git", ["branch", "--show-current"], { encoding: "utf8" });
if (branch.error || branch.status !== 0) {
  console.error("Could not read the current git branch.");
  process.exit(1);
}

const current = branch.stdout.trim();
if (!current) {
  console.error("Could not determine the current git branch.");
  process.exit(1);
}

const mode = process.argv[2] ?? "staging";
if (mode !== "staging" && mode !== "prod") {
  console.error(`Unknown deploy target "${mode}". Use "staging" (bun run deploy) or "prod" (bun run deploy:prod).`);
  process.exit(1);
}

if (mode === "prod" && current !== "main") {
  console.error(
    `Refusing to deploy to production from "${current}". Merge into main and run bun run deploy:prod from main.`,
  );
  process.exit(1);
}

const targetBranch = mode === "prod" ? "main" : "staging";

run("bun", ["run", "export"]);
run(wrangler, ["pages", "deploy", "dist/static", "--project-name", "everything-kit", "--branch", targetBranch]);
