import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { convertHtmlToPug } from "./html-to-pug";
import { convertCssToTailwind } from "./css-to-tailwind";
import { GRAPHQL_TARGETS, convertGraphql } from "./graphql-convert";
import { JSONLD_MODES, convertJsonLd } from "./jsonld-convert";
import { CODE_CONVERT_MODES, convertCode } from "./ts-flow-js-convert";

describe("HTML -> Pug", () => {
  test("converts doctype, shorthand id/class, comments, attributes, and void tags", () => {
    const html = `<!DOCTYPE html><div id="main" class="card p-4"><!-- hi --><h1>Hello</h1><a href="/x" target="_blank">Go</a><input type="text" disabled></div>`;
    const out = convertHtmlToPug(html);
    expect(out).toContain("doctype html");
    expect(out).toContain("#main.card.p-4");
    expect(out).toContain("// hi");
    expect(out).toContain("h1 Hello");
    expect(out).toContain('a(href="/x", target="_blank") Go');
    expect(out).toContain('input(type="text", disabled)');
  });

  test("fragment mode strips doctype and respects commas=false", () => {
    const out = convertHtmlToPug(`<!DOCTYPE html><img src="a.png" alt="pic">`, {
      fragment: true,
      commas: false,
      doubleQuotes: false,
    });
    expect(out).not.toContain("doctype");
    expect(out).toContain("img(src='a.png' alt='pic')");
  });
});

describe("CSS -> TailwindCSS", () => {
  test("maps rules, hover pseudo-class, and @media breakpoints", () => {
    const css = `
      .card { display: flex; flex-direction: column; padding: 16px 24px; color: #ffffff; border-radius: 12px; border: 1px solid #e5e7eb; }
      .card:hover { cursor: pointer; }
      @media (min-width: 768px) { .card { flex-direction: row; } }
    `;
    const res = convertCssToTailwind(css, { outputFormat: "rules" });
    expect(res.output).toContain("@apply");
    expect(res.classes).toContain("flex");
    expect(res.classes).toContain("flex-col");
    expect(res.classes).toContain("py-4");
    expect(res.classes).toContain("px-6");
    expect(res.classes).toContain("text-white");
    expect(res.classes).toContain("rounded-xl");
    expect(res.classes).toContain("border");
    expect(res.classes).toContain("border-solid");
    expect(res.classes).toContain("border-gray-200");
    expect(res.classes).toContain("hover:cursor-pointer");
    expect(res.classes).toContain("md:flex-row");

    expect(convertCssToTailwind(css, { outputFormat: "jsx" }).output).toMatch(/^className="/);
  });
});

describe("GraphQL converters (all 9 targets)", () => {
  const SDL = `
    scalar DateTime
    enum Role { ADMIN MEMBER }
    interface Node { id: ID! }
    type User implements Node @entity {
      id: ID! @id
      name: String!
      role: Role!
      createdAt: DateTime
    }
    type Post implements Node @entity {
      id: ID! @id
      author: User! @link
    }
    union SearchResult = User | Post
    type Query {
      user(id: ID!): User
      search(term: String!): [SearchResult!]!
    }
  `;

  test("all 9 targets produce non-empty valid output", () => {
    expect(GRAPHQL_TARGETS.length).toBe(9);
    for (const t of GRAPHQL_TARGETS) {
      const out = convertGraphql(SDL, t);
      expect(out.trim().length).toBeGreaterThan(20);
    }
  });

  test("specific output checks for all 9 targets", () => {
    expect(convertGraphql(SDL, "typescript")).toContain("export enum Role");
    expect(convertGraphql(SDL, "typescript")).toContain("export type QueryUserArgs");
    expect(convertGraphql(SDL, "flow")).toContain("// @flow");
    expect(convertGraphql(SDL, "flow")).toContain("$ReadOnlyArray");
    expect(convertGraphql(SDL, "java")).toContain("public class User implements Node");
    const intro = JSON.parse(convertGraphql(SDL, "introspection-json"));
    expect(intro.__schema.queryType.name).toBe("Query");
    const ast = JSON.parse(convertGraphql(SDL, "schema-ast", { stripLoc: true }));
    expect(ast.kind).toBe("Document");
    expect(ast.loc).toBeUndefined();
    expect(convertGraphql(SDL, "resolvers-signature")).toContain("export type Resolvers<");
    const fm = JSON.parse(convertGraphql(SDL, "fragment-matcher"));
    expect(fm.possibleTypes.SearchResult).toEqual(["User", "Post"]);
    expect(fm.possibleTypes.Node).toEqual(["User", "Post"]);
    expect(convertGraphql(SDL, "components")).toContain("useUserQuery");
    expect(convertGraphql(SDL, "typescript-mongodb")).toContain("author: ObjectId;");
    expect(convertGraphql(SDL, "typescript-mongodb")).toContain("_id: ObjectId;");
  });

  test("handles operations in components mode", () => {
    const ops = `query GetUser($id: ID!) { user(id: $id) { id name } }`;
    const out = convertGraphql(ops, "components");
    expect(out).toContain("export const GetUserDocument = gql`");
    expect(out).toContain("export function useGetUserQuery(");
  });
});

describe("JSON-LD converters (all 6 modes)", () => {
  const DOC = JSON.stringify({
    "@context": {
      name: "http://schema.org/name",
      knows: { "@id": "http://schema.org/knows", "@type": "@id" },
    },
    "@id": "https://example.org/alice",
    "@type": "http://schema.org/Person",
    name: "Alice",
    knows: {
      "@id": "https://example.org/bob",
      "@type": "http://schema.org/Person",
      name: "Bob",
    },
  });

  const CTX = JSON.stringify({
    schema: "http://schema.org/",
    name: "schema:name",
    knows: { "@id": "schema:knows", "@type": "@id" },
  });

  const FRAME = JSON.stringify({
    "@context": { name: "http://schema.org/name" },
    "@type": "http://schema.org/Person",
    name: "Alice",
  });

  test("all 6 JSON-LD modes succeed offline with inline @context", async () => {
    expect(JSONLD_MODES.length).toBe(6);
    const compacted = JSON.parse(await convertJsonLd(DOC, "compacted", { secondary: CTX }));
    expect(compacted["@context"]).toBeDefined();

    const expanded = JSON.parse(await convertJsonLd(DOC, "expanded"));
    expect(Array.isArray(expanded)).toBe(true);
    expect(expanded[0]["http://schema.org/name"][0]["@value"]).toBe("Alice");

    const flattened = JSON.parse(await convertJsonLd(DOC, "flattened", { secondary: CTX }));
    expect(Array.isArray(flattened["@graph"])).toBe(true);

    const framed = JSON.parse(await convertJsonLd(DOC, "framed", { secondary: FRAME }));
    expect(framed["@context"]).toBeDefined();

    const nquads = await convertJsonLd(DOC, "n-quads");
    expect(nquads).toContain("<http://schema.org/name>");

    const normalized = await convertJsonLd(DOC, "normalized");
    expect(normalized).toContain('"Alice"');
  });

  test("blocks remote @context by default in offline mode", async () => {
    const remoteDoc = JSON.stringify({ "@context": "https://schema.org", name: "Alice" });
    await expect(convertJsonLd(remoteDoc, "expanded")).rejects.toThrow("offline mode");
  });
});

describe("TypeScript / Flow / JavaScript converters (all 9 tools)", () => {
  const TS_SAMPLE = `
    /** Account owner */
    export interface User {
      id: number;
      /** @format email */
      email: string;
      role: "admin" | "member";
      bio?: string;
    }
    export enum Status {
      Active = "active",
      Paused = "paused",
    }
    export function greet(user: User, msg = "Hi"): string {
      return \`\${msg} \${user.email}\` as string;
    }
    export class Service {
      constructor(public name: string) {}
    }
  `;

  const FLOW_SAMPLE = `
    // @flow
    export type User = {|
      +id: number,
      bio: ?string,
      tags: $ReadOnlyArray<string>,
    |};
    export type PartialUser = $Shape<User>;
    export function label(user: User): string {
      return (user.bio: any);
    }
  `;

  const JS_SAMPLE = `
    /**
     * @param {string} name
     * @returns {string}
     */
    export function greet(name) {
      return "Hello, " + name;
    }
    export const port = 3003;
    export const double = x => x * 2;
  `;

  test("all 9 modes execute without throwing", () => {
    expect(CODE_CONVERT_MODES.length).toBe(9);
    expect(convertCode(TS_SAMPLE, "typescript-to-javascript")).toContain("Object.freeze(");
    expect(convertCode(TS_SAMPLE, "typescript-to-javascript")).not.toContain("interface User");
    expect(convertCode(TS_SAMPLE, "typescript-to-javascript")).toContain("this.name = name;");
    expect(convertCode(TS_SAMPLE, "typescript-to-dts")).toContain("export declare function greet");
    expect(convertCode(TS_SAMPLE, "typescript-to-flow")).toContain("// @flow");
    const jsSchema = JSON.parse(convertCode(TS_SAMPLE, "typescript-to-json-schema"));
    expect(jsSchema.title).toBe("User");
    expect(jsSchema.properties.email.format).toBe("email");
    expect(jsSchema.$defs.Status.enum).toEqual(["active", "paused"]);
    const zod = convertCode(TS_SAMPLE, "typescript-to-zod");
    expect(zod).toContain("export const UserSchema = z.object({");
    expect(zod).toContain(".email()");
    expect(zod).toContain("z.nativeEnum(Status)");

    const flowJs = convertCode(FLOW_SAMPLE, "flow-to-javascript");
    expect(flowJs).not.toContain("@flow");
    expect(flowJs).not.toContain("export type User");
    expect(flowJs).toContain("export function label(user)");

    const flowTs = convertCode(FLOW_SAMPLE, "flow-to-typescript");
    expect(flowTs).toContain("readonly id: number");
    expect(flowTs).toContain("ReadonlyArray<string>");
    expect(flowTs).toContain("Partial<User>");
    expect(flowTs).toContain("string | null | undefined");

    const flowDts = convertCode(FLOW_SAMPLE, "flow-to-dts");
    expect(flowDts).toContain("export declare function label");

    const jsTs = convertCode(JS_SAMPLE, "javascript-to-typescript");
    expect(jsTs).toContain("greet(name: string): string");
    expect(jsTs).toContain("port: number = 3003");
    expect(jsTs).toContain("(x: unknown): number =>");
  });
});

describe("Registry integrity for all 53 transform.tools additions (total 629)", () => {
  const possibleSlugs = [
    "html-to-pug",
    "css-to-tailwind",
    "graphql-to-typescript",
    "graphql-to-flow",
    "graphql-to-java",
    "graphql-to-introspection-json",
    "graphql-to-schema-ast",
    "graphql-to-resolvers-signature",
    "graphql-to-fragment-matcher",
    "graphql-to-components",
    "graphql-to-typescript-mongodb",
    "jsonld-compacted",
    "jsonld-expanded",
    "jsonld-flattened",
    "jsonld-framed",
    "jsonld-n-quads",
    "jsonld-normalized",
    "typescript-to-javascript",
    "typescript-to-dts",
    "typescript-to-flow",
    "typescript-to-json-schema",
    "typescript-to-zod",
    "flow-to-javascript",
    "flow-to-typescript",
    "flow-to-dts",
    "javascript-to-typescript",
  ];

  test("all 26 new tools exist in tools.json, categories.json, implemented.ts, loader.web.tsx, and tool-icons.web.ts", () => {
    const tools = JSON.parse(fs.readFileSync("src/data/tools.json", "utf8")) as Array<{ s: string; c: string; i: string }>;
    const cats = JSON.parse(fs.readFileSync("src/data/categories.json", "utf8")) as Array<{ slug: string; tools: string[] }>;
    const impl = fs.readFileSync("src/tools/implemented.ts", "utf8");
    const loader = fs.readFileSync("src/tools/loader.web.tsx", "utf8");
    const icons = fs.readFileSync("src/data/tool-icons.web.ts", "utf8");

    expect(tools.length).toBe(629);
    for (const slug of possibleSlugs) {
      const entry = tools.find((t) => t.s === slug);
      expect(entry).toBeDefined();
      const cat = cats.find((c) => c.slug === entry!.c);
      expect(cat?.tools.includes(slug)).toBe(true);
      expect(impl.includes(`"${slug}"`)).toBe(true);
      expect(loader.includes(`"${slug}":`)).toBe(true);
      expect(icons.includes(`"${entry!.i}":`)).toBe(true);
    }
  });
});
