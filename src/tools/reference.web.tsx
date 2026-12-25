"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { Badge } from "@/components/tool/kit/display";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Input, InputClear, InputGroup } from "@/components/ui/input";
import { Toggle, ToggleGroup } from "@/components/ui/toggle";
import { presetString } from "@/lib/design/helpers";

interface RefEntry {
  key: string;
  title: string;
  detail: string;
  group: string;
  example?: string;
}

const entry = (title: string, group: string, detail: string, example?: string): RefEntry => ({
  key: title,
  title,
  detail,
  group,
  example,
});

const HTTP_HEADERS: RefEntry[] = [
  entry("Accept", "Request", "Media types the client can handle, in preference order.", "Accept: application/json, text/plain;q=0.8"),
  entry("Accept-Encoding", "Request", "Compression the client supports.", "Accept-Encoding: gzip, br, zstd"),
  entry("Accept-Language", "Request", "Preferred natural languages.", "Accept-Language: en-GB, en;q=0.9"),
  entry("Authorization", "Request", "Credentials for the target resource.", "Authorization: Bearer eyJhbGci…"),
  entry("Cache-Control", "Caching", "Caching directives for requests and responses.", "Cache-Control: public, max-age=31536000, immutable"),
  entry("Connection", "General", "Whether the connection stays open (HTTP/1.1; forbidden in HTTP/2).", "Connection: keep-alive"),
  entry("Content-Disposition", "Response", "Show inline or download as an attachment with a filename.", 'Content-Disposition: attachment; filename="report.pdf"'),
  entry("Content-Encoding", "Representation", "Compression applied to the body.", "Content-Encoding: br"),
  entry("Content-Length", "Representation", "Body size in bytes.", "Content-Length: 3495"),
  entry("Content-Security-Policy", "Security", "Restricts where scripts, styles, images and frames may load from.", "Content-Security-Policy: default-src 'self'; img-src 'self' data:"),
  entry("Content-Type", "Representation", "Media type of the body.", "Content-Type: application/json; charset=utf-8"),
  entry("Cookie", "Request", "Cookies previously set by the server.", "Cookie: session=abc; theme=dark"),
  entry("Cross-Origin-Embedder-Policy", "Security", "Requires embedded resources to opt in (needed for SharedArrayBuffer).", "Cross-Origin-Embedder-Policy: require-corp"),
  entry("Cross-Origin-Opener-Policy", "Security", "Isolates the browsing context from cross-origin windows.", "Cross-Origin-Opener-Policy: same-origin"),
  entry("Cross-Origin-Resource-Policy", "Security", "Who may embed this resource.", "Cross-Origin-Resource-Policy: same-site"),
  entry("Access-Control-Allow-Origin", "CORS", "Which origins may read the response.", "Access-Control-Allow-Origin: https://app.example.com"),
  entry("Access-Control-Allow-Methods", "CORS", "Methods allowed in a preflight response.", "Access-Control-Allow-Methods: GET, POST, OPTIONS"),
  entry("Access-Control-Allow-Headers", "CORS", "Request headers allowed in a preflight response.", "Access-Control-Allow-Headers: Content-Type, Authorization"),
  entry("Access-Control-Allow-Credentials", "CORS", "Whether cookies/credentials may be included.", "Access-Control-Allow-Credentials: true"),
  entry("Access-Control-Expose-Headers", "CORS", "Response headers scripts are allowed to read.", "Access-Control-Expose-Headers: X-Request-Id"),
  entry("Access-Control-Max-Age", "CORS", "How long a preflight result can be cached (seconds).", "Access-Control-Max-Age: 600"),
  entry("Origin", "Request", "Origin that initiated a fetch (sent with CORS and POST).", "Origin: https://example.com"),
  entry("ETag", "Caching", "Version identifier of a resource for conditional requests.", 'ETag: "33a64df5"'),
  entry("If-None-Match", "Caching", "Return 304 if the ETag still matches.", 'If-None-Match: "33a64df5"'),
  entry("If-Modified-Since", "Caching", "Return 304 if unchanged since this date.", "If-Modified-Since: Wed, 21 Oct 2025 07:28:00 GMT"),
  entry("Last-Modified", "Caching", "When the resource last changed.", "Last-Modified: Wed, 21 Oct 2025 07:28:00 GMT"),
  entry("Expires", "Caching", "Absolute expiry date (Cache-Control max-age wins).", "Expires: Thu, 01 Jan 2026 00:00:00 GMT"),
  entry("Age", "Caching", "Seconds the response has been in a proxy cache.", "Age: 24"),
  entry("Vary", "Caching", "Request headers that change the response (for caches).", "Vary: Accept-Encoding, Origin"),
  entry("Host", "Request", "Domain (and port) of the server.", "Host: api.example.com"),
  entry("Location", "Response", "Redirect target or URL of a created resource.", "Location: /items/42"),
  entry("Referer", "Request", "Address of the page that linked here (spelling is historical).", "Referer: https://example.com/page"),
  entry("Referrer-Policy", "Security", "How much referrer information is sent.", "Referrer-Policy: strict-origin-when-cross-origin"),
  entry("Retry-After", "Response", "How long to wait before retrying (429/503).", "Retry-After: 120"),
  entry("Range", "Request", "Request part of a resource.", "Range: bytes=0-1023"),
  entry("Content-Range", "Response", "Which part of the resource is in the body.", "Content-Range: bytes 0-1023/146515"),
  entry("Accept-Ranges", "Response", "Whether range requests are supported.", "Accept-Ranges: bytes"),
  entry("Server", "Response", "Software handling the request.", "Server: nginx"),
  entry("Set-Cookie", "Response", "Sets a cookie on the client.", "Set-Cookie: id=a3f; Secure; HttpOnly; SameSite=Lax; Max-Age=3600"),
  entry("Strict-Transport-Security", "Security", "Forces HTTPS for future visits (HSTS).", "Strict-Transport-Security: max-age=63072000; includeSubDomains; preload"),
  entry("Transfer-Encoding", "General", "How the body is framed (HTTP/1.1).", "Transfer-Encoding: chunked"),
  entry("User-Agent", "Request", "Client software identification.", "User-Agent: Mozilla/5.0 …"),
  entry("WWW-Authenticate", "Response", "Authentication method required (with 401).", 'WWW-Authenticate: Bearer realm="api"'),
  entry("X-Content-Type-Options", "Security", "Disable MIME sniffing.", "X-Content-Type-Options: nosniff"),
  entry("X-Frame-Options", "Security", "Legacy clickjacking protection (use CSP frame-ancestors).", "X-Frame-Options: DENY"),
  entry("Permissions-Policy", "Security", "Enable or disable browser features (camera, geolocation…).", "Permissions-Policy: camera=(), geolocation=(self)"),
  entry("X-Forwarded-For", "Proxy", "Original client IP behind proxies (de-facto).", "X-Forwarded-For: 203.0.113.7, 198.51.100.2"),
  entry("X-Forwarded-Proto", "Proxy", "Original protocol behind a proxy.", "X-Forwarded-Proto: https"),
  entry("Forwarded", "Proxy", "Standard form of the X-Forwarded-* headers.", "Forwarded: for=203.0.113.7;proto=https"),
  entry("X-Request-Id", "Proxy", "Correlation ID for tracing a request (convention).", "X-Request-Id: 3f2a…"),
  entry("Idempotency-Key", "Request", "Lets servers safely deduplicate retried POSTs (draft standard).", "Idempotency-Key: 8e03978e-40d5-43e8-bc93-6894a57f9324"),
  entry("Link", "Response", "Related resources: preload, pagination, canonical.", "Link: </style.css>; rel=preload; as=style"),
  entry("Content-Language", "Representation", "Language of the content.", "Content-Language: de-DE"),
  entry("Date", "General", "When the message was sent.", "Date: Wed, 21 Oct 2025 07:28:00 GMT"),
  entry("Upgrade", "General", "Switch protocols (e.g. to WebSocket).", "Upgrade: websocket"),
  entry("Sec-Fetch-Site", "Request", "Relationship between initiator and target origin (sent by browsers).", "Sec-Fetch-Site: same-origin"),
  entry("Sec-Fetch-Mode", "Request", "Mode of the request: navigate, cors, no-cors…", "Sec-Fetch-Mode: cors"),
  entry("Alt-Svc", "Response", "Advertises alternative protocols such as HTTP/3.", 'Alt-Svc: h3=":443"; ma=86400'),
  entry("Server-Timing", "Response", "Backend timing metrics visible in dev tools.", "Server-Timing: db;dur=53, app;dur=47.2"),
];

const GIT_COMMANDS: RefEntry[] = [
  entry("git init", "Start", "Create a new repository in the current folder."),
  entry("git clone <url>", "Start", "Copy a remote repository.", "git clone git@github.com:org/repo.git"),
  entry('git config --global user.name "Name"', "Start", "Set your name for commits (also user.email)."),
  entry("git status", "Everyday", "What changed, what is staged, which branch you're on."),
  entry("git add <path>", "Everyday", "Stage changes. Use -p to stage hunks interactively.", "git add -p"),
  entry('git commit -m "msg"', "Everyday", "Record staged changes.", 'git commit -m "fix: handle empty input"'),
  entry("git commit --amend", "Everyday", "Change the last commit (message or content). Don't amend pushed commits."),
  entry("git diff", "Inspect", "Unstaged changes. --staged for staged; git diff main...HEAD for branch changes."),
  entry("git log --oneline --graph --decorate", "Inspect", "Compact history graph."),
  entry("git show <commit>", "Inspect", "Details and diff of a commit."),
  entry("git blame <file>", "Inspect", "Who last changed each line.", "git blame -L 10,40 src/app.ts"),
  entry("git branch", "Branches", "List branches. -d to delete merged, -D to force delete."),
  entry("git switch -c <branch>", "Branches", "Create and switch to a branch.", "git switch -c feature/login"),
  entry("git switch <branch>", "Branches", "Switch branches (modern alternative to checkout)."),
  entry("git merge <branch>", "Branches", "Merge a branch into the current one. --no-ff keeps a merge commit."),
  entry("git rebase <branch>", "Branches", "Replay your commits on top of another branch. Don't rebase shared history."),
  entry("git rebase -i HEAD~3", "Rewrite", "Interactively squash, reorder or edit the last commits."),
  entry("git cherry-pick <commit>", "Branches", "Apply a single commit onto the current branch."),
  entry("git fetch", "Remote", "Download remote changes without merging. --prune removes deleted branches."),
  entry("git pull --rebase", "Remote", "Fetch and rebase your local commits on top."),
  entry("git push -u origin <branch>", "Remote", "Push and set upstream tracking."),
  entry("git push --force-with-lease", "Remote", "Safer force push: refuses if the remote moved since you fetched."),
  entry("git remote -v", "Remote", "List remotes and their URLs."),
  entry("git stash", "Save work", "Shelve uncommitted changes. git stash pop to restore; -u includes untracked."),
  entry("git restore <file>", "Undo", "Discard unstaged changes to a file. --staged to unstage."),
  entry("git reset --soft HEAD~1", "Undo", "Undo the last commit, keep changes staged."),
  entry("git reset --hard <commit>", "Undo", "Move the branch and discard all changes. Destructive."),
  entry("git revert <commit>", "Undo", "Create a new commit that undoes a previous one (safe for shared history)."),
  entry("git reflog", "Undo", "Every position HEAD has been, recover “lost” commits."),
  entry("git clean -fd", "Undo", "Delete untracked files and folders. Use -n first for a dry run."),
  entry('git tag -a v1.2.0 -m "msg"', "Release", "Create an annotated tag. Push with git push --tags."),
  entry("git bisect start", "Inspect", "Binary-search history to find the commit that introduced a bug."),
  entry("git worktree add ../dir <branch>", "Advanced", "Check out another branch in a second folder."),
  entry("git sparse-checkout set <dir>", "Advanced", "Only check out part of a large repo."),
  entry("git submodule update --init --recursive", "Advanced", "Fetch submodules after cloning."),
  entry("git shortlog -sn", "Inspect", "Commit counts per author."),
  entry("git grep <pattern>", "Inspect", "Search tracked files quickly."),
  entry("git archive -o out.zip HEAD", "Release", "Export the tree as a ZIP without .git."),
];

const CTRL_NAMES = [
  "NUL", "SOH", "STX", "ETX", "EOT", "ENQ", "ACK", "BEL", "BS", "HT", "LF", "VT", "FF", "CR", "SO", "SI",
  "DLE", "DC1", "DC2", "DC3", "DC4", "NAK", "SYN", "ETB", "CAN", "EM", "SUB", "ESC", "FS", "GS", "RS", "US",
];
const CTRL_NOTES: Record<number, string> = {
  0: "Null", 7: "Bell", 8: "Backspace", 9: "Tab", 10: "Line feed (\\n)", 13: "Carriage return (\\r)", 27: "Escape", 127: "Delete",
};

const DATASETS = {
  "http-headers": {
    id: "http-headers",
    label: "HTTP headers",
    searchHint: "Search headers, e.g. cache, cors, cookie",
    entries: HTTP_HEADERS,
  },
  git: {
    id: "git",
    label: "Git commands",
    searchHint: "Search commands, e.g. undo, stash, rebase",
    entries: GIT_COMMANDS,
  },
  ascii: {
    id: "ascii",
    label: "ASCII table",
    searchHint: "Search a character, number or name",
    entries: Array.from({ length: 128 }, (_, code): RefEntry => {
      const ch = code < 32 ? CTRL_NAMES[code] : code === 127 ? "DEL" : code === 32 ? "Space" : String.fromCharCode(code);
      return {
        key: String(code),
        title: ch,
        detail: `Dec ${code} · Hex 0x${code.toString(16).toUpperCase().padStart(2, "0")} · Oct ${code.toString(8).padStart(3, "0")} · Bin ${code.toString(2).padStart(8, "0")}${CTRL_NOTES[code] ? ` · ${CTRL_NOTES[code]}` : ""}`,
        group: code < 32 || code === 127 ? "Control" : /[0-9]/.test(ch) ? "Digits" : /[A-Za-z]/.test(ch) ? "Letters" : "Symbols",
        example: code >= 32 && code < 127 ? `&#${code};` : undefined,
      };
    }),
  },
} as const;

export default function ReferenceTool({ preset }: { preset?: Record<string, unknown> }) {
  const key = (presetString(preset, "set") ?? "") as keyof typeof DATASETS;
  const dataset = DATASETS[key] ?? DATASETS["http-headers"];
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("All");

  const groups = useMemo(() => ["All", ...new Set(dataset.entries.map((e) => e.group))], [dataset]);
  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dataset.entries.filter(
      (item) =>
        (group === "All" || item.group === group) &&
        (!q ||
          item.key.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.detail.toLowerCase().includes(q) ||
          (q.length === 1 && item.title === query.trim())),
    );
  }, [dataset, query, group]);

  useToolStatus(`${matches.length} of ${dataset.entries.length} entries`);

  const isAscii = dataset.id === "ascii";

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <InputGroup className="h-11 min-w-[260px] flex-1 rounded-md border border-input bg-background px-3 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
          <Search className="mr-2 size-4 shrink-0 text-muted-foreground" strokeWidth={2.5} aria-hidden="true" />
          <Input
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={dataset.searchHint}
            aria-label={`Search ${dataset.label}`}
            className="h-full border-0 bg-transparent px-0 text-[15px] font-medium shadow-none focus-visible:ring-0 dark:bg-transparent md:text-[15px]"
          />
          <InputClear />
        </InputGroup>
        <ToggleGroup
          aria-label="Filter by group"
          value={[group]}
          onValueChange={(next) => {
            if (next[0]) setGroup(next[0]);
          }}
        >
          {groups.map((g) => (
            <Toggle key={g} value={g} variant="solid" size="xs" className="rounded-full">
              {g}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      {isAscii ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
          {matches.map((item) => (
            <li key={item.key} className="card flex flex-col items-center gap-1 p-2 text-center">
              <span className={cn("font-mono font-black", item.title.length > 1 ? "text-[13px]" : "text-[26px] leading-none")}>
                {item.title}
              </span>
              <span className="font-mono text-[11px]">
                {item.key} · 0x{Number(item.key).toString(16).toUpperCase().padStart(2, "0")}
              </span>
              {item.example && <CopyButton iconOnly size="xs" text={item.title === "Space" ? " " : item.title} />}
            </li>
          ))}
        </ul>
      ) : (
        <ul className="card divide-y divide-border p-2">
          {matches.map((item) => (
            <li key={item.key} className="grid gap-x-4 gap-y-1 px-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div className="flex items-start gap-2">
                <code className="font-mono text-[13.5px] font-semibold break-all">{item.title}</code>
                <Badge className="ml-auto shrink-0 font-mono text-[10px] uppercase">
                  {item.group}
                </Badge>
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="text-[14px]">{item.detail}</p>
                {item.example && (
                  <div className="flex items-center gap-2">
                    <code className="min-w-0 flex-1 truncate rounded-[4px] bg-[var(--surface-2)] px-2 py-1 font-mono text-[12px]">
                      {item.example}
                    </code>
                    <CopyButton iconOnly size="xs" text={item.example} />
                  </div>
                )}
                {!item.example && dataset.id === "git" && <CopyButton size="xs" text={item.title} label="Copy command" />}
              </div>
            </li>
          ))}
          {!matches.length && <li className="p-6 text-center font-bold">Nothing matches “{query}”.</li>}
        </ul>
      )}
    </ToolPage>
  );
}
