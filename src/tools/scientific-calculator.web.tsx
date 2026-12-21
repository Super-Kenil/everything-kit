"use client";

import { useMemo, useRef, useState } from "react";
import { Delete, History } from "lucide-react";
import { CopyButton } from "@/components/tool/kit/buttons";
import { useToolStatus } from "@/components/tool/kit/chrome";
import { SegmentedControl } from "@/components/tool/kit/segmented-control";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

class ExprError extends Error {}

const FUNCTIONS: Record<string, (v: number, degrees?: boolean) => number> = {
  sin: (v, deg) => Math.sin(deg ? (v * Math.PI) / 180 : v),
  cos: (v, deg) => Math.cos(deg ? (v * Math.PI) / 180 : v),
  tan: (v, deg) => Math.tan(deg ? (v * Math.PI) / 180 : v),
  asin: (v, deg) => (deg ? (180 * Math.asin(v)) / Math.PI : Math.asin(v)),
  acos: (v, deg) => (deg ? (180 * Math.acos(v)) / Math.PI : Math.acos(v)),
  atan: (v, deg) => (deg ? (180 * Math.atan(v)) / Math.PI : Math.atan(v)),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};

const CONSTANTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

function formatResult(value: number) {
  if (!Number.isFinite(value)) return Number.isNaN(value) ? "Not a number" : value > 0 ? "∞" : "−∞";
  if (Math.abs(value) >= 1e15 || (Math.abs(value) < 1e-9 && value !== 0)) return value.toExponential(10).replace(/\.?0+e/, "e");
  return String(Number(value.toPrecision(14)));
}

type Token = { t: "num" | "id" | "op"; v: string | number };

function tokenize(source: string): Token[] {
  const text = source.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/√/g, "sqrt");
  const tokens: Token[] = [];
  let at = 0;
  while (at < text.length) {
    const ch = text[at];
    if (/\s/.test(ch)) at++;
    else if (/[0-9.]/.test(ch)) {
      const match = text.slice(at).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i)!;
      tokens.push({ t: "num", v: Number(match[0]) });
      at += match[0].length;
    } else if (/[a-zπ]/i.test(ch)) {
      const match = text.slice(at).match(/^(π|[a-z][a-z0-9]*)/i)!;
      tokens.push({ t: "id", v: match[0].toLowerCase() });
      at += match[0].length;
    } else if ("+-*/^%()!,".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      at++;
    } else throw new ExprError(`Unexpected “${ch}”`);
  }
  return tokens;
}

function evaluate(source: string, options: { degrees?: boolean; ans?: number } = {}) {
  const tokens = tokenize(source);
  let at = 0;
  const peek = () => tokens[at];
  const isOp = (op: string) => peek()?.t === "op" && peek().v === op;
  const expect = (op: string) => {
    if (!isOp(op)) throw new ExprError(`Expected “${op}”`);
    at++;
  };

  function sum(): number {
    let value = product();
    while (isOp("+") || isOp("-")) value = tokens[at++].v === "+" ? value + product() : value - product();
    return value;
  }

  function product(): number {
    let value = power();
    for (;;) {
      if (isOp("*")) {
        at++;
        value *= power();
      } else if (isOp("/")) {
        at++;
        value /= power();
      } else if (isOp("%")) {
        at++;
        value %= power();
      } else {
        const next = peek();
        if (!(next && (next.t === "num" || next.t === "id" || isOp("(")))) return value;
        value *= power();
      }
    }
  }

  function power(): number {
    let value: number;
    if (isOp("-")) {
      at++;
      value = -power();
    } else if (isOp("+")) {
      at++;
      value = power();
    } else {
      value = atom();
      while (isOp("!")) {
        at++;
        if (!Number.isInteger(value) || value < 0 || value > 170) throw new ExprError("Factorial needs a whole number from 0 to 170");
        let fact = 1;
        for (let i = 2; i <= value; i++) fact *= i;
        value = fact;
      }
      if (isOp("^")) {
        at++;
        value = Math.pow(value, power());
      }
    }
    return value;
  }

  function atom(): number {
    const token = tokens[at++];
    if (!token) throw new ExprError("Expression ends unexpectedly");
    if (token.t === "num") return token.v as number;
    if (token.t === "op" && token.v === "(") {
      const value = sum();
      expect(")");
      return value;
    }
    if (token.t === "id") {
      const name = token.v as string;
      if (name === "ans") return options.ans ?? 0;
      if (name in CONSTANTS) return CONSTANTS[name];
      const fn = FUNCTIONS[name];
      if (!fn) throw new ExprError(`Unknown name “${name}”`);
      expect("(");
      const value = sum();
      if (name === "log" && isOp(",")) {
        at++;
        const base = sum();
        expect(")");
        return Math.log(value) / Math.log(base);
      }
      expect(")");
      return fn(value, !!options.degrees);
    }
    throw new ExprError(`Unexpected “${token.v}”`);
  }

  if (!tokens.length) throw new ExprError("Empty expression");
  const result = sum();
  if (at < tokens.length) throw new ExprError(`Unexpected “${tokens[at].v}”`);
  return result;
}

const KEYPAD: [string, string, "fn" | "op" | "num"][] = [
  ["sin(", "sin", "fn"],
  ["cos(", "cos", "fn"],
  ["tan(", "tan", "fn"],
  ["(", "(", "op"],
  [")", ")", "op"],
  ["⌫", "⌫", "op"],
  ["asin(", "sin⁻¹", "fn"],
  ["acos(", "cos⁻¹", "fn"],
  ["atan(", "tan⁻¹", "fn"],
  ["^", "xʸ", "op"],
  ["sqrt(", "√", "fn"],
  ["C", "AC", "op"],
  ["ln(", "ln", "fn"],
  ["log(", "log", "fn"],
  ["!", "n!", "fn"],
  ["7", "7", "num"],
  ["8", "8", "num"],
  ["9", "9", "num"],
  ["pi", "π", "fn"],
  ["e", "e", "fn"],
  ["%", "mod", "op"],
  ["4", "4", "num"],
  ["5", "5", "num"],
  ["6", "6", "num"],
  ["abs(", "|x|", "fn"],
  ["exp(", "eˣ", "fn"],
  ["/", "÷", "op"],
  ["1", "1", "num"],
  ["2", "2", "num"],
  ["3", "3", "num"],
  ["ans", "ANS", "fn"],
  ["*", "×", "op"],
  ["-", "−", "op"],
  ["0", "0", "num"],
  [".", ".", "num"],
  ["+", "+", "op"],
];

type HistoryItem = { expr: string; result: string; value: number };

export default function ScientificCalculator() {
  const [expression, setExpression] = useState("");
  const [angle, setAngle] = useState("deg");
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastAnswer = history[0]?.value ?? 0;

  const evaluation = useMemo(() => {
    if (!expression.trim()) return { value: null, error: null } as const;
    try {
      return { value: evaluate(expression, { degrees: angle === "deg", ans: lastAnswer }), error: null } as const;
    } catch (error) {
      return { value: null, error: error instanceof ExprError ? error.message : "Invalid expression" } as const;
    }
  }, [expression, angle, lastAnswer]);

  const commit = () => {
    if (evaluation.value === null) return;
    const result = formatResult(evaluation.value);
    setHistory((items) => [{ expr: expression, result, value: evaluation.value! }, ...items].slice(0, 30));
    setExpression(Number.isFinite(evaluation.value) ? result : "");
  };

  useToolStatus(
    evaluation.error
      ? { text: evaluation.error, tone: "error" }
      : evaluation.value !== null
        ? `= ${formatResult(evaluation.value)}`
        : `Angles in ${angle === "deg" ? "degrees" : "radians"}`,
  );

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-4 p-4">
          <div className="flex items-center gap-3">
            <SegmentedControl
              label="Angle unit"
              size="xs"
              value={angle}
              onChange={setAngle}
              options={[
                { value: "deg", label: "DEG" },
                { value: "rad", label: "RAD" },
              ]}
            />
            <span className="ml-auto text-xs text-secondary">Type freely: Enter to evaluate</span>
          </div>
          <div className="rounded-md border border-input bg-inset p-3 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <Input
              ref={inputRef}
              aria-label="Expression"
              value={expression}
              onValueChange={setExpression}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commit();
                }
              }}
              placeholder="e.g. 2^10 + sqrt(81) × sin(30)"
              spellCheck={false}
              autoFocus
              className="h-auto w-full border-0 bg-transparent p-0 text-right font-mono text-[20px] text-primary shadow-none focus-visible:ring-0 dark:bg-transparent md:text-[20px]"
            />
            <output
              aria-live="polite"
              className={cn("mt-1 block min-h-[44px] text-right font-mono text-[34px] leading-tight font-black break-all text-primary", evaluation.error && "text-[18px] text-danger")}
            >
              {evaluation.error ?? (evaluation.value !== null ? formatResult(evaluation.value) : "0")}
            </output>
          </div>
          <div className="grid grid-cols-6 gap-2">
            {KEYPAD.map(([insert, label, kind]) => (
              <Button
                type="button"
                variant={kind === "num" ? "outline" : kind === "fn" ? "secondary" : "default"}
                onClick={() => {
                  if (insert === "C") setExpression("");
                  else if (insert === "⌫") setExpression((text) => text.slice(0, -1));
                  else setExpression((text) => text + insert);
                  inputRef.current?.focus();
                }}
                aria-label={insert === "⌫" ? "Backspace" : insert === "C" ? "Clear" : label}
                className={cn(
                  "h-12 font-mono text-[15px] font-semibold",
                  kind === "fn" && "text-[13px]",
                  kind === "op" && "bg-cat text-[#111] hover:bg-cat/90",
                )}
                key={label}
              >
                {insert === "⌫" ? <Delete className="size-4" strokeWidth={2.5} aria-hidden="true" /> : label}
              </Button>
            ))}
            <Button
              type="button"
              onClick={commit}
              className="col-span-6 h-12 font-mono text-[18px] font-semibold"
            >
              =
            </Button>
          </div>
        </section>
        <section className="card flex flex-col p-4">
          <h2 className="label mb-2 flex items-center gap-2">
            <History className="size-3.5" strokeWidth={3} aria-hidden="true" />
            History
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-secondary">Results appear here. Use ANS to reuse the last one.</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {history.map((item, index) => (
                <li className="flex items-center gap-2 py-2" key={index}>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setExpression(item.expr)}
                    className="h-auto min-w-0 flex-1 flex-col items-start p-1 text-left font-normal hover:underline"
                  >
                    <span className="block w-full truncate font-mono text-xs text-secondary">{item.expr}</span>
                    <span className="block w-full truncate font-mono text-[17px] font-black text-primary">= {item.result}</span>
                  </Button>
                  <CopyButton iconOnly size="xs" text={item.result} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-auto pt-4 text-2xs text-secondary">
            Functions: sin cos tan asin acos atan sinh cosh tanh sqrt cbrt abs ln log log2 exp floor ceil round · constants: pi e tau phi · log(x, base)
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
