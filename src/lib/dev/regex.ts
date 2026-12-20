class RegexCompileError extends Error {}

function compileRegex(pattern: string, flags: string): RegExp {
  try {
    return new RegExp(pattern, flags);
  } catch (err) {
    throw new RegexCompileError((err as Error).message.replace(/^Invalid regular expression: /, ""));
  }
}

export const REGEX_CHEATSHEET: Array<[string, string]> = [
  [".", "Any character except newline"],
  ["\\d \\w \\s", "Digit, word char, whitespace"],
  ["\\D \\W \\S", "Not digit / word / whitespace"],
  ["[abc] [^abc]", "Character set / negated set"],
  ["a* a+ a?", "0+, 1+, 0 or 1"],
  ["a{2,5}", "Between 2 and 5"],
  ["a*? a+?", "Lazy quantifiers"],
  ["^ $", "Start / end (of line with m)"],
  ["\\b", "Word boundary"],
  ["(abc)", "Capture group"],
  ["(?<name>abc)", "Named group"],
  ["(?:abc)", "Non-capturing group"],
  ["(?=a) (?!a)", "Lookahead / negative"],
  ["(?<=a) (?<!a)", "Lookbehind / negative"],
  ["$1 $<name>", "Replacement references"],
];

export const REGEX_FLAGS = [
  { flag: "g", name: "global", description: "Find all matches" },
  { flag: "i", name: "ignore case", description: "Case-insensitive" },
  { flag: "m", name: "multiline", description: "^ and $ match at line breaks" },
  { flag: "s", name: "dotAll", description: ". matches newlines" },
  { flag: "u", name: "unicode", description: "Unicode code points and \\p{…}" },
  { flag: "y", name: "sticky", description: "Match only at lastIndex" },
] as const;

export function captureGroupNames(pattern: string): Array<string | null> {
  const out: Array<string | null> = [];
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "\\") {
      i++;
      continue;
    }
    if (inClass) {
      if (ch === "]") inClass = false;
      continue;
    }
    if (ch === "[") inClass = true;
    else if (ch === "(") {
      if (pattern[i + 1] !== "?") out.push(null);
      else {
        const named = pattern.slice(i).match(/^\(\?<([A-Za-z_$][\w$]*)>/);
        if (named) out.push(named[1]);
      }
    }
  }
  return out;
}

export interface RegexMatchItem {
  index: number;
  end: number;
  text: string;
  groups: Array<string | undefined>;
  groupIndices: Array<[number, number] | undefined> | null;
  named: Record<string, string | undefined> | null;
}

export interface RegexRunResult {
  matches: RegexMatchItem[];
  truncated: boolean;
  groupNames: string[];
  replaced?: string;
  elapsedMs: number;
}

function advanceIndex(input: string, idx: number, unicode: boolean): number {
  if (!unicode || idx >= input.length) return idx + 1;
  const code = input.charCodeAt(idx);
  return code >= 0xd800 && code <= 0xdbff ? idx + 2 : idx + 1;
}

export function runRegex(
  pattern: string,
  flags: string,
  input: string,
  opts: { replacement?: string; maxMatches?: number } = {}
): RegexRunResult {
  const start = performance.now();
  const maxMatches = opts.maxMatches ?? 5000;
  let execFlags = flags;
  if (!flags.includes("d")) {
    try {
      new RegExp("", "d");
      execFlags = flags + "d";
    } catch {
      // indices flag not supported
    }
  }
  const re = compileRegex(pattern, execFlags);
  const groupNames = [...pattern.matchAll(/\(\?<([A-Za-z_$][\w$]*)>/g)].map((m) => m[1]);
  const matches: RegexMatchItem[] = [];
  let truncated = false;

  const toItem = (m: RegExpExecArray): RegexMatchItem => {
    const ind = (m as RegExpExecArray & { indices?: Array<[number, number] | undefined> }).indices;
    return {
      index: m.index,
      end: m.index + m[0].length,
      text: m[0],
      groups: m.slice(1),
      groupIndices: ind ? ind.slice(1) : null,
      named: m.groups ? { ...m.groups } : null,
    };
  };

  if (re.global || re.sticky) {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(input))) {
      if (matches.length >= maxMatches) {
        truncated = true;
        break;
      }
      matches.push(toItem(m));
      if (m[0].length === 0) {
        re.lastIndex = advanceIndex(input, re.lastIndex, re.unicode || (re as RegExp & { unicodeSets?: boolean }).unicodeSets || false);
      }
      if (!re.global) break;
    }
  } else {
    const m = re.exec(input);
    if (m) matches.push(toItem(m));
  }

  const replaced = opts.replacement !== undefined ? input.replace(compileRegex(pattern, flags), opts.replacement) : undefined;
  return { matches, truncated, groupNames, replaced, elapsedMs: performance.now() - start };
}
