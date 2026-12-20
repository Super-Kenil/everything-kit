import { accessSync, constants } from "node:fs";
import { cp, readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const rootCommands = new Set([
  "dev",
  "build",
  "serve",
  "export",
  "check",
  "generate",
  "test",
  "capture",
  "verify",
  "updates",
  "release",
  "feedback",
  "mcp",
  "data",
]);

const cmd = args[0];
const hasRootFlag = args.some((a) => a === "--root" || a.startsWith("--root="));
const argv =
  hasRootFlag || !cmd || !rootCommands.has(cmd) || args.includes("--help") || args.includes("-h")
    ? args
    : [...args, "--root", projectRoot];

if (process.platform !== "win32") {
  const cli = join(process.env.ONE_CLI_PREFIX || join(homedir(), ".local"), "bin", "one");
  let hasCli = false;
  try {
    accessSync(cli, constants.X_OK);
    hasCli = true;
  } catch {}

  if (!hasCli) {
    console.error(`One CLI not found at ${cli}. Install it in WSL/Linux with:`);
    console.error("  curl -fsSL https://onestack.dev/install.sh | sh");
    process.exit(1);
  }

  const env = { ...process.env };
  delete env.BUN_BE_BUN;
  const result = Bun.spawnSync([cli, ...argv], {
    cwd: projectRoot,
    env,
    stdin: "inherit",
    stdout: "inherit",
    stderr: "inherit",
  });
  process.exit(result.exitCode ?? (result.success ? 0 : 1));
}

const onePkgRoot = join(projectRoot, "node_modules", "one");
const pkgJson = JSON.parse(await readFile(join(onePkgRoot, "package.json"), "utf8"));
const cliUrl = pathToFileURL(
  join(onePkgRoot, "dist-lib", "packages", "one-native-engine", "src", "webCli.js"),
).href;

const { runOne } = await import(cliUrl);

await runOne(argv, {
  root: pathToFileURL(onePkgRoot + "/"),
  metadata: { version: pkgJson.version },
  async copyTypes(targetDir) {
    await cp(join(onePkgRoot, "types"), targetDir, { recursive: true });
  },
});
