export interface JsToJsonOptions {
  indent?: number;
  undefinedMode?: "omit" | "null";
  nonFiniteMode?: "null" | "string";
}

// ---------------------------------------------------------------------------
// Safe recursive-descent JS value/object literal parser (ZERO eval / Function)
// Supports: unquoted keys, single/double/backtick strings (no ${} exprs),
// trailing commas, // and /* */ comments, hex/octal/binary/underscore numbers,
// leading +, undefined, NaN, Infinity, array holes, export default / const x =
// ---------------------------------------------------------------------------

class JsLiteralParser {
  private pos = 0;
  private readonly opts: Required<JsToJsonOptions>;

  constructor(private readonly src: string, opts: JsToJsonOptions = {}) {
    this.opts = {
      indent: opts.indent ?? 2,
      undefinedMode: opts.undefinedMode ?? "omit",
      nonFiniteMode: opts.nonFiniteMode ?? "null",
    };
  }

  private skipWsAndComments() {
    const { src } = this;
    while (this.pos < src.length) {
      const ch = src[this.pos];
      if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r" || ch === "\f" || ch === "\v") {
        this.pos++;
      } else if (ch === "/" && src[this.pos + 1] === "/") {
        this.pos += 2;
        while (this.pos < src.length && src[this.pos] !== "\n") this.pos++;
      } else if (ch === "/" && src[this.pos + 1] === "*") {
        const end = src.indexOf("*/", this.pos + 2);
        if (end === -1) throw new SyntaxError("Unterminated block comment");
        this.pos = end + 2;
      } else {
        break;
      }
    }
  }

  private stripWrapperPrefix() {
    this.skipWsAndComments();
    const rest = this.src.slice(this.pos);
    const patterns = [
      /^export\s+default\s+/,
      /^module\.exports\s*=\s*/,
      /^exports\.[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*/,
      /^(?:export\s+)?(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s*(?::[^=]+)?=\s*/,
    ];
    for (const re of patterns) {
      const m = rest.match(re);
      if (m) {
        this.pos += m[0].length;
        break;
      }
    }
  }

  private parseEscape(): string {
    const ch = this.src[this.pos++];
    switch (ch) {
      case "n": return "\n";
      case "r": return "\r";
      case "t": return "\t";
      case "b": return "\b";
      case "f": return "\f";
      case "v": return "\v";
      case "0": return "\0";
      case "\\": return "\\";
      case "'": return "'";
      case '"': return '"';
      case "`": return "`";
      case "\n": return "";
      case "\r":
        if (this.src[this.pos] === "\n") this.pos++;
        return "";
      case "x": {
        const hex = this.src.slice(this.pos, this.pos + 2);
        if (!/^[0-9a-fA-F]{2}$/.test(hex)) throw new SyntaxError(`Invalid \\x escape at position ${this.pos}`);
        this.pos += 2;
        return String.fromCharCode(parseInt(hex, 16));
      }
      case "u": {
        if (this.src[this.pos] === "{") {
          const end = this.src.indexOf("}", this.pos + 1);
          if (end === -1) throw new SyntaxError(`Unterminated \\u{ escape at position ${this.pos}`);
          const hex = this.src.slice(this.pos + 1, end);
          this.pos = end + 1;
          return String.fromCodePoint(parseInt(hex, 16));
        }
        const hex = this.src.slice(this.pos, this.pos + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) throw new SyntaxError(`Invalid \\u escape at position ${this.pos}`);
        this.pos += 4;
        return String.fromCharCode(parseInt(hex, 16));
      }
      default:
        return ch;
    }
  }

  private parseString(quote: string): string {
    this.pos++; // skip opening quote
    let out = "";
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos++];
      if (ch === quote) return out;
      if (ch === "\\") {
        out += this.parseEscape();
        continue;
      }
      if (quote === "`" && ch === "$" && this.src[this.pos] === "{") {
        throw new SyntaxError("Template literal interpolation (${...}) cannot be converted statically.");
      }
      out += ch;
    }
    throw new SyntaxError(`Unterminated string literal`);
  }

  private parseIdentifier(): string {
    const start = this.pos;
    if (!/[A-Za-z_$]/.test(this.src[this.pos] ?? "")) {
      throw new SyntaxError(`Expected identifier at position ${this.pos}`);
    }
    while (this.pos < this.src.length && /[A-Za-z0-9_$]/.test(this.src[this.pos])) {
      this.pos++;
    }
    return this.src.slice(start, this.pos);
  }

  private parseNumber(): number {
    const start = this.pos;
    let sign = 1;
    if (this.src[this.pos] === "-") {
      sign = -1;
      this.pos++;
    } else if (this.src[this.pos] === "+") {
      this.pos++;
    }

    if (this.src.startsWith("Infinity", this.pos)) {
      this.pos += 8;
      return sign * Infinity;
    }
    if (this.src.startsWith("NaN", this.pos)) {
      this.pos += 3;
      return NaN;
    }

    const rest = this.src.slice(this.pos);
    const special = rest.match(/^(0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+)(n?)/);
    if (special) {
      this.pos += special[0].length;
      return sign * Number(special[1].replace(/_/g, ""));
    }

    const dec = rest.match(/^(\d[\d_]*\.?[\d_]*|\.\d[\d_]*)([eE][+-]?\d[\d_]*)?(n?)/);
    if (!dec || !dec[1]) {
      throw new SyntaxError(`Invalid number at position ${start}`);
    }
    this.pos += dec[0].length;
    const cleaned = (dec[1] + (dec[2] ?? "")).replace(/_/g, "");
    const n = sign * Number(cleaned);
    if (Number.isNaN(n)) throw new SyntaxError(`Invalid number at position ${start}`);
    return n;
  }

  private parseObject(): Record<string, unknown> {
    this.pos++; // skip '{'
    const obj: Record<string, unknown> = {};
    this.skipWsAndComments();
    if (this.src[this.pos] === "}") {
      this.pos++;
      return obj;
    }

    while (this.pos < this.src.length) {
      this.skipWsAndComments();
      if (this.src[this.pos] === "}") {
        this.pos++;
        return obj;
      }

      let key: string;
      const ch = this.src[this.pos];
      if (ch === '"' || ch === "'" || ch === "`") {
        key = this.parseString(ch);
      } else if (/[0-9.]/.test(ch ?? "")) {
        key = String(this.parseNumber());
      } else {
        key = this.parseIdentifier();
      }

      this.skipWsAndComments();
      if (this.src[this.pos] !== ":") {
        throw new SyntaxError(`Expected ':' after key "${key}" at position ${this.pos}`);
      }
      this.pos++;
      const value = this.parseValue();

      if (value !== undefined) {
        obj[key] = value;
      } else if (this.opts.undefinedMode === "null") {
        obj[key] = null;
      }

      this.skipWsAndComments();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        continue;
      }
      if (next === "}") {
        this.pos++;
        return obj;
      }
      throw new SyntaxError(`Expected ',' or '}' at position ${this.pos}`);
    }
    throw new SyntaxError("Unterminated object literal");
  }

  private parseArray(): unknown[] {
    this.pos++; // skip '['
    const arr: unknown[] = [];
    this.skipWsAndComments();
    if (this.src[this.pos] === "]") {
      this.pos++;
      return arr;
    }

    while (this.pos < this.src.length) {
      this.skipWsAndComments();
      if (this.src[this.pos] === "]") {
        this.pos++;
        return arr;
      }
      // Handle sparse array elision `[1, , 3]`
      if (this.src[this.pos] === ",") {
        arr.push(null);
        this.pos++;
        continue;
      }
      const value = this.parseValue();
      arr.push(value === undefined ? null : value);

      this.skipWsAndComments();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        continue;
      }
      if (next === "]") {
        this.pos++;
        return arr;
      }
      throw new SyntaxError(`Expected ',' or ']' at position ${this.pos}`);
    }
    throw new SyntaxError("Unterminated array literal");
  }

  private parseValue(): unknown {
    this.skipWsAndComments();
    const ch = this.src[this.pos];
    if (ch === undefined) throw new SyntaxError("Unexpected end of input");
    if (ch === "{") return this.parseObject();
    if (ch === "[") return this.parseArray();
    if (ch === '"' || ch === "'" || ch === "`") return this.parseString(ch);
    if (ch === "-" || ch === "+" || ch === "." || (ch >= "0" && ch <= "9")) {
      const n = this.parseNumber();
      if (!Number.isFinite(n)) {
        return this.opts.nonFiniteMode === "string" ? String(n) : null;
      }
      return n;
    }

    const ident = this.parseIdentifier();
    if (ident === "true") return true;
    if (ident === "false") return false;
    if (ident === "null") return null;
    if (ident === "undefined") return undefined;
    if (ident === "NaN") return this.opts.nonFiniteMode === "string" ? "NaN" : null;
    if (ident === "Infinity") return this.opts.nonFiniteMode === "string" ? "Infinity" : null;
    throw new SyntaxError(`Unsupported identifier "${ident}" at position ${this.pos - ident.length}`);
  }

  parse(): unknown {
    this.stripWrapperPrefix();
    const val = this.parseValue();
    this.skipWsAndComments();
    // Allow optional trailing `as const` or semicolon
    const rest = this.src.slice(this.pos);
    const tailMatch = rest.match(/^(?:as\s+const\s*)?;?\s*$/);
    if (!tailMatch) {
      throw new SyntaxError(`Unexpected token at position ${this.pos}: ${rest.slice(0, 20)}`);
    }
    return val;
  }
}

export function convertJsToJson(input: string, options: JsToJsonOptions = {}): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  const parser = new JsLiteralParser(trimmed, options);
  const value = parser.parse();
  const normalized = value === undefined ? null : value;
  return JSON.stringify(normalized, null, options.indent ?? 2) + "\n";
}
