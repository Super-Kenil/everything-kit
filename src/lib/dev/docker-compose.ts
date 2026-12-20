import { dump } from "js-yaml";

export interface DockerComposeResult {
  yaml: string;
  notTranslatable: string[];
  notImplemented: string[];
  errors: string[];
}

function tokenizeCommand(input: string): string[] {
  const normalized = input.replace(/\\\r?\n/g, " ");
  const tokens: string[] = [];
  let current = "";
  let quote: "'" | '"' | null = null;
  let hasToken = false;

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (quote) {
      if (ch === "\\" && quote === '"' && i + 1 < normalized.length) {
        current += normalized[++i];
      } else if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      hasToken = true;
      continue;
    }

    if (ch === "'" || ch === '"') {
      quote = ch;
      hasToken = true;
    } else if (ch === "\\" && i + 1 < normalized.length) {
      current += normalized[++i];
      hasToken = true;
    } else if (/\s/.test(ch)) {
      if (hasToken) {
        tokens.push(current);
        current = "";
        hasToken = false;
      }
    } else {
      current += ch;
      hasToken = true;
    }
  }

  if (quote) {
    throw new Error(`Unterminated ${quote} quote in command.`);
  }
  if (hasToken) tokens.push(current);
  return tokens;
}

const VALUE_FLAGS = new Set([
  "--name",
  "-p",
  "--publish",
  "-v",
  "--volume",
  "--mount",
  "-e",
  "--env",
  "--env-file",
  "-w",
  "--workdir",
  "-u",
  "--user",
  "-h",
  "--hostname",
  "--restart",
  "--network",
  "--net",
  "--entrypoint",
  "--cap-add",
  "--cap-drop",
  "--device",
  "--dns",
  "--add-host",
  "--expose",
  "-l",
  "--label",
  "--cpus",
  "-m",
  "--memory",
  "--platform",
  "--pull",
  "--pid",
  "--ipc",
  "--shm-size",
  "--log-driver",
  "--log-opt",
]);

function deriveServiceName(image: string): string {
  const noDigest = image.split("@")[0];
  const lastSegment = noDigest.split("/").pop() ?? "app";
  const base = lastSegment.split(":")[0].toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/^-+|-+$/g, "");
  return base || "app";
}

function parseMount(spec: string): string | null {
  const parts = Object.fromEntries(
    spec
      .split(",")
      .map((kv) => kv.split("="))
      .filter((pair) => pair.length === 2),
  );
  const src = parts.source || parts.src;
  const dst = parts.target || parts.dst || parts.destination;
  if (!src || !dst) return null;
  const ro = parts.readonly === "true" || spec.split(",").includes("readonly") || spec.split(",").includes("ro");
  return ro ? `${src}:${dst}:ro` : `${src}:${dst}`;
}

/** Convert a `docker run` CLI command into a `docker-compose.yml` string using js-yaml. */
export function convertDockerRunToCompose(command: string, composeVersion = "3.9"): DockerComposeResult {
  const notTranslatable: string[] = [];
  const notImplemented: string[] = [];
  const tokens = tokenizeCommand(command.trim());

  if (!tokens.length) {
    return { yaml: "", notTranslatable, notImplemented, errors: [] };
  }

  let idx = 0;
  if (tokens[idx] === "docker") idx++;
  if (tokens[idx] === "container") idx++;
  if (tokens[idx] === "run") idx++;
  else if (tokens[0] !== "docker" && tokens[0].startsWith("-")) {
    // Allow pasting flags + image directly
  } else if (tokens[0] === "docker") {
    return { yaml: "", notTranslatable, notImplemented, errors: ["Expected a `docker run` command."] };
  }

  const service: Record<string, unknown> = {};
  const ports: string[] = [];
  const volumes: string[] = [];
  const environment: string[] = [];
  const envFiles: string[] = [];
  const networks: string[] = [];
  const capAdd: string[] = [];
  const capDrop: string[] = [];
  const devices: string[] = [];
  const dns: string[] = [];
  const extraHosts: string[] = [];
  const expose: string[] = [];
  const labels: string[] = [];
  const logOpts: Record<string, string> = {};
  let logDriver: string | undefined;
  let containerName: string | undefined;
  const positionals: string[] = [];

  const applyFlag = (flag: string, value?: string) => {
    switch (flag) {
      case "--name":
        if (value) {
          containerName = value;
          service.container_name = value;
        }
        break;
      case "-p":
      case "--publish":
        if (value) ports.push(value);
        break;
      case "-v":
      case "--volume":
        if (value) volumes.push(value);
        break;
      case "--mount":
        if (value) {
          const parsed = parseMount(value);
          if (parsed) volumes.push(parsed);
          else notImplemented.push(`--mount=${value}`);
        }
        break;
      case "-e":
      case "--env":
        if (value) environment.push(value);
        break;
      case "--env-file":
        if (value) envFiles.push(value);
        break;
      case "-w":
      case "--workdir":
        if (value) service.working_dir = value;
        break;
      case "-u":
      case "--user":
        if (value) service.user = value;
        break;
      case "-h":
      case "--hostname":
        if (value) service.hostname = value;
        break;
      case "--restart":
        if (value) service.restart = value;
        break;
      case "--network":
      case "--net":
        if (value) networks.push(value);
        break;
      case "--entrypoint":
        if (value) service.entrypoint = value;
        break;
      case "--privileged":
        service.privileged = true;
        break;
      case "--read-only":
        service.read_only = true;
        break;
      case "-i":
      case "--interactive":
        service.stdin_open = true;
        break;
      case "-t":
      case "--tty":
        service.tty = true;
        break;
      case "--init":
        service.init = true;
        break;
      case "--cap-add":
        if (value) capAdd.push(value);
        break;
      case "--cap-drop":
        if (value) capDrop.push(value);
        break;
      case "--device":
        if (value) devices.push(value);
        break;
      case "--dns":
        if (value) dns.push(value);
        break;
      case "--add-host":
        if (value) extraHosts.push(value);
        break;
      case "--expose":
        if (value) expose.push(value);
        break;
      case "-l":
      case "--label":
        if (value) labels.push(value);
        break;
      case "--cpus":
        if (value) service.cpus = Number(value) || value;
        break;
      case "-m":
      case "--memory":
        if (value) service.mem_limit = value;
        break;
      case "--platform":
        if (value) service.platform = value;
        break;
      case "--pull":
        if (value) service.pull_policy = value;
        break;
      case "--pid":
        if (value) service.pid = value;
        break;
      case "--ipc":
        if (value) service.ipc = value;
        break;
      case "--shm-size":
        if (value) service.shm_size = value;
        break;
      case "--log-driver":
        if (value) logDriver = value;
        break;
      case "--log-opt":
        if (value) {
          const eq = value.indexOf("=");
          if (eq > 0) logOpts[value.slice(0, eq)] = value.slice(eq + 1);
        }
        break;
      case "-d":
      case "--detach":
        notTranslatable.push(`${flag} (use \`docker compose up -d\` when starting)`);
        break;
      case "--rm":
        notTranslatable.push("--rm (not supported in Compose service definitions)");
        break;
      default:
        notImplemented.push(value !== undefined ? `${flag} ${value}` : flag);
        break;
    }
  };

  while (idx < tokens.length) {
    const tok = tokens[idx];
    if (positionals.length > 0 || tok === "--") {
      if (tok === "--") {
        idx++;
        positionals.push(...tokens.slice(idx));
        break;
      }
      positionals.push(tok);
      idx++;
      continue;
    }

    if (tok.startsWith("--")) {
      const eq = tok.indexOf("=");
      if (eq !== -1) {
        applyFlag(tok.slice(0, eq), tok.slice(eq + 1));
        idx++;
      } else if (VALUE_FLAGS.has(tok)) {
        const val = tokens[idx + 1];
        if (val === undefined) {
          return { yaml: "", notTranslatable, notImplemented, errors: [`Missing value for ${tok}.`] };
        }
        applyFlag(tok, val);
        idx += 2;
      } else {
        applyFlag(tok);
        idx++;
      }
    } else if (tok.startsWith("-") && tok.length > 1) {
      if (tok.length === 2) {
        if (VALUE_FLAGS.has(tok)) {
          const val = tokens[idx + 1];
          if (val === undefined) {
            return { yaml: "", notTranslatable, notImplemented, errors: [`Missing value for ${tok}.`] };
          }
          applyFlag(tok, val);
          idx += 2;
        } else {
          applyFlag(tok);
          idx++;
        }
      } else {
        const first = `-${tok[1]}`;
        if (VALUE_FLAGS.has(first)) {
          applyFlag(first, tok.slice(2));
          idx++;
        } else {
          for (let j = 1; j < tok.length; j++) {
            const shortFlag = `-${tok[j]}`;
            if (VALUE_FLAGS.has(shortFlag)) {
              const rest = tok.slice(j + 1);
              if (rest) {
                applyFlag(shortFlag, rest);
                idx++;
              } else {
                const val = tokens[idx + 1];
                if (val === undefined) {
                  return { yaml: "", notTranslatable, notImplemented, errors: [`Missing value for ${shortFlag}.`] };
                }
                applyFlag(shortFlag, val);
                idx += 2;
              }
              break;
            }
            applyFlag(shortFlag);
            if (j === tok.length - 1) idx++;
          }
        }
      }
    } else {
      positionals.push(tok);
      idx++;
    }
  }

  const image = positionals[0];
  if (!image) {
    return { yaml: "", notTranslatable, notImplemented, errors: ["Could not find a Docker image in the command."] };
  }

  const serviceName = containerName || deriveServiceName(image);
  const orderedService: Record<string, unknown> = { image, ...service };
  if (ports.length) orderedService.ports = ports;
  if (volumes.length) orderedService.volumes = volumes;
  if (environment.length) orderedService.environment = environment;
  if (envFiles.length) orderedService.env_file = envFiles.length === 1 ? envFiles[0] : envFiles;
  if (networks.length) orderedService.networks = networks;
  if (capAdd.length) orderedService.cap_add = capAdd;
  if (capDrop.length) orderedService.cap_drop = capDrop;
  if (devices.length) orderedService.devices = devices;
  if (dns.length) orderedService.dns = dns;
  if (extraHosts.length) orderedService.extra_hosts = extraHosts;
  if (expose.length) orderedService.expose = expose;
  if (labels.length) orderedService.labels = labels;
  if (logDriver || Object.keys(logOpts).length) {
    orderedService.logging = {
      ...(logDriver ? { driver: logDriver } : {}),
      ...(Object.keys(logOpts).length ? { options: logOpts } : {}),
    };
  }
  if (positionals.length > 1) {
    orderedService.command = positionals.slice(1).join(" ");
  }

  const doc: Record<string, unknown> = {};
  if (composeVersion !== "latest") doc.version = composeVersion;
  doc.services = { [serviceName]: orderedService };
  if (networks.length) {
    doc.networks = Object.fromEntries(networks.map((n) => [n, { external: true }]));
  }

  return {
    yaml: dump(doc, { lineWidth: 120, noRefs: true }),
    notTranslatable,
    notImplemented,
    errors: [],
  };
}
