import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import {
  JSON_CODE_TARGETS,
  convertJsonToCode,
} from "./json-to-code";
import {
  JSON_SCHEMA_TARGETS,
  convertJsonSchema,
} from "./json-schema-convert";
import { convertMarkupToJsx } from "./markup-to-jsx";
import { convertCss, cssToJsObjects, cssToTemplateLiteral } from "./css-convert";
import { convertJsToJson } from "./js-to-json";

const SAMPLE_JSON = JSON.stringify({
  id: 101,
  userName: "kenil",
  "kebab-key": true,
  score: 98.5,
  bigNum: 900719925474099,
  createdAt: "2026-12-24T09:00:00Z",
  bio: null,
  tags: ["dev", "tools"],
  emptyList: [],
  emptyObj: {},
  profile: {
    role: "admin",
    type: "owner",
  },
  orders: [
    { orderId: 1, total: 10.5 },
    { orderId: 2, total: 20, coupon: "SAVE10" },
  ],
});

describe("JSON -> Code / Schema (all 17 targets)", () => {
  test("every target produces non-empty output without throwing", () => {
    expect(JSON_CODE_TARGETS.length).toBe(17);
    for (const target of JSON_CODE_TARGETS) {
      const out = convertJsonToCode(SAMPLE_JSON, target, { rootName: "UserPayload" });
      expect(out.trim().length).toBeGreaterThan(20);
    }
  });

  test("zod schema includes inferred types, datetime, optional merged field, and optionalFields toggle", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "zod", { rootName: "User" });
    expect(out).toContain('import { z } from "zod";');
    expect(out).toContain("export const UserSchema = z.object({");
    expect(out).toContain("createdAt: z.string().datetime()");
    expect(out).toContain("coupon: z.string().optional()");
    expect(out).toContain("export type User = z.infer<typeof UserSchema>;");
    expect(out).toContain('"kebab-key": z.boolean()');

    const allOpt = convertJsonToCode('{"a": 1}', "zod", { rootName: "Small", optionalFields: true });
    expect(allOpt).toContain("a: z.number().int().optional()");
  });

  test("go struct and go bson use proper tags and initialisms", () => {
    const go = convertJsonToCode(SAMPLE_JSON, "go", { rootName: "User" });
    expect(go).toContain("package main");
    expect(go).toContain('import "time"');
    expect(go).toContain('ID int64 `json:"id"`');
    expect(go).toContain('OrderID int64 `json:"orderId"`');
    expect(go).toContain('Coupon string `json:"coupon,omitempty"`');

    const bson = convertJsonToCode(SAMPLE_JSON, "go-bson", { rootName: "User" });
    expect(bson).toContain('`bson:"userName"`');
    expect(bson).toContain('`bson:"coupon,omitempty"`');
  });

  test("rust serde derives, renames non-snake keys, and escapes keywords", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "rust-serde", { rootName: "User" });
    expect(out).toContain("use serde::{Deserialize, Serialize};");
    expect(out).toContain("#[derive(Debug, Clone, Serialize, Deserialize)]");
    expect(out).toContain('#[serde(rename = "userName")]');
    expect(out).toContain("pub r#type: String,");
    expect(out).toContain('#[serde(skip_serializing_if = "Option::is_none")]');
  });

  test("java generates records with List/Map imports and keyword safety", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "java", { rootName: "User" });
    expect(out).toContain("import java.util.List;");
    expect(out).toContain("public record User(");
    expect(out).toContain("long bigNum");
    expect(out).toContain("double score");
  });

  test("kotlin generates data classes with nullable optional fields", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "kotlin", { rootName: "User" });
    expect(out).toContain("data class User(");
    expect(out).toContain("val coupon: String? = null");
    expect(out).toContain("val bigNum: Long");
  });

  test("scala generates case classes with Option and keyword backticks", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "scala-case-class", { rootName: "User" });
    expect(out).toContain("case class User(");
    expect(out).toContain("coupon: Option[String] = None");
    expect(out).toContain("`type`: String");
  });

  test("graphql generates SDL types and scalar JSON when needed", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "graphql", { rootName: "User" });
    expect(out).toContain("scalar JSON");
    expect(out).toContain("type User {");
    expect(out).toContain("id: Int!");
    expect(out).toContain("score: Float!");
    expect(out).toContain("coupon: String");
  });

  test("bigquery outputs valid JSON schema array with modes and nested RECORD", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "bigquery");
    const fields = JSON.parse(out) as Array<{ name: string; type: string; mode: string; fields?: unknown[] }>;
    expect(Array.isArray(fields)).toBe(true);
    const orders = fields.find((f) => f.name === "orders");
    expect(orders?.type).toBe("RECORD");
    expect(orders?.mode).toBe("REPEATED");
    expect(fields.find((f) => f.name === "created_at")?.type).toBe("TIMESTAMP");
  });

  test("mysql generates CREATE TABLE DDL with proper column types", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "mysql", { rootName: "users" });
    expect(out).toContain("CREATE TABLE `users` (");
    expect(out).toContain("`id` INT NOT NULL PRIMARY KEY");
    expect(out).toContain("`big_num` BIGINT NOT NULL");
    expect(out).toContain("`score` DOUBLE NOT NULL");
    expect(out).toContain("`created_at` DATETIME NOT NULL");
    expect(out).toContain("`orders` JSON NOT NULL");
  });

  test("mongoose generates Schema and model", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "mongoose", { rootName: "User" });
    expect(out).toContain('import mongoose, { Schema } from "mongoose";');
    expect(out).toContain("const UserSchema = new Schema({");
    expect(out).toContain('mongoose.model("User", UserSchema)');
  });

  test("jsdoc generates @typedef blocks with optional brackets", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "jsdoc", { rootName: "User" });
    expect(out).toContain("@typedef {Object} User");
    expect(out).toContain("@property {string} [coupon]");
  });

  test("proptypes generates PropTypes.shape with isRequired", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "proptypes", { rootName: "User" });
    expect(out).toContain('import PropTypes from "prop-types";');
    expect(out).toContain("PropTypes.shape({");
    expect(out).toContain("id: PropTypes.number.isRequired");
  });

  test("io-ts generates intersection for mixed required/optional fields", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "io-ts", { rootName: "User" });
    expect(out).toContain('import * as t from "io-ts";');
    expect(out).toContain("t.intersection([");
    expect(out).toContain("t.partial({");
  });

  test("flow generates @flow typed objects", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "flow", { rootName: "User" });
    expect(out).toContain("// @flow");
    expect(out).toContain("export type User = {");
    expect(out).toContain("coupon?: string,");
  });

  test("mobx-state-tree generates types.model definitions", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "mobx-state-tree", { rootName: "User" });
    expect(out).toContain('import { types } from "mobx-state-tree";');
    expect(out).toContain('types.model("User", {');
    expect(out).toContain("types.maybe(types.string)");
  });

  test("sarcastic generates validation shape", () => {
    const out = convertJsonToCode(SAMPLE_JSON, "sarcastic", { rootName: "User" });
    expect(out).toContain('import * as s from "sarcastic";');
    expect(out).toContain("s.shape({");
    expect(out).toContain("s.maybe(s.string)");
  });

  test("handles root array and primitive inputs gracefully", () => {
    expect(convertJsonToCode('[1, 2, 3]', "go", { rootName: "Nums" })).toContain("type Nums []int64");
    expect(convertJsonToCode('"hello"', "zod", { rootName: "Greeting" })).toContain("z.string()");
    expect(() => convertJsonToCode("{bad json", "zod")).toThrow();
  });
});

describe("JSON Schema converters (all 4 targets)", () => {
  const SAMPLE_SCHEMA = JSON.stringify({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    title: "User",
    description: "User account",
    type: "object",
    required: ["id", "email"],
    properties: {
      id: { type: "integer", minimum: 1 },
      email: { type: "string", format: "email" },
      name: { type: "string", minLength: 2, maxLength: 80 },
      role: { type: "string", enum: ["admin", "user"], default: "user" },
      address: { $ref: "#/$defs/Address" },
      tags: { type: "array", items: { type: "string" } },
    },
    additionalProperties: false,
    $defs: {
      Address: {
        type: "object",
        required: ["city"],
        properties: {
          city: { type: "string" },
          zip: { type: ["string", "null"] },
        },
      },
    },
  });

  test("all targets succeed", () => {
    expect(JSON_SCHEMA_TARGETS.length).toBe(4);
    for (const target of JSON_SCHEMA_TARGETS) {
      const out = convertJsonSchema(SAMPLE_SCHEMA, target);
      expect(out.trim().length).toBeGreaterThan(20);
    }
  });

  test("typescript output handles $defs, required, enum, and nullable", () => {
    const out = convertJsonSchema(SAMPLE_SCHEMA, "typescript");
    expect(out).toContain("export interface Address {");
    expect(out).toContain("zip?: string | null;");
    expect(out).toContain("export interface User {");
    expect(out).toContain('role?: "admin" | "user";');
    expect(out).toContain("address?: Address;");
  });

  test("zod output includes formats, constraints, strict(), and defaults", () => {
    const out = convertJsonSchema(SAMPLE_SCHEMA, "zod");
    expect(out).toContain("z.number().int().min(1)");
    expect(out).toContain("z.string().email()");
    expect(out).toContain("z.string().min(2).max(80)");
    expect(out).toContain('z.enum(["admin", "user"]).default("user")');
    expect(out).toContain(".strict()");
    expect(out).toContain("AddressSchema.optional()");
  });

  test("openapi rewrites $ref and type arrays to OpenAPI 3.0", () => {
    const out = convertJsonSchema(SAMPLE_SCHEMA, "openapi");
    const doc = JSON.parse(out);
    expect(doc.openapi).toBe("3.0.3");
    expect(doc.components.schemas.User.properties.address.$ref).toBe("#/components/schemas/Address");
    expect(doc.components.schemas.Address.properties.zip.nullable).toBe(true);
    expect(doc.components.schemas.User.$schema).toBeUndefined();
    expect(doc.components.schemas.User.$defs).toBeUndefined();
  });

  test("protobuf emits proto3 messages with tags and repeated/optional qualifiers", () => {
    const out = convertJsonSchema(SAMPLE_SCHEMA, "protobuf");
    expect(out).toContain('syntax = "proto3";');
    expect(out).toContain("message Address {");
    expect(out).toContain("message User {");
    expect(out).toContain("int64 id = 1;");
    expect(out).toContain("optional Address address = 5;");
    expect(out).toContain("repeated string tags = 6;");
  });

  test("rejects non-object schema roots", () => {
    expect(() => convertJsonSchema("[1, 2]", "typescript")).toThrow();
  });
});

describe("SVG / HTML -> JSX converters (all 3 tools)", () => {
  const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" class="icon" stroke-width="2" style="color: red; max-width: 100%;"><!-- arrow --><path d="M5 12h14" stroke-linecap="round" /></svg>`;

  test("svg-to-jsx converts attributes, comments, style, and wraps TS component", () => {
    const out = convertMarkupToJsx(SAMPLE_SVG, "svg-to-jsx", {
      componentName: "ArrowIcon",
      typescript: true,
      memo: true,
    });
    expect(out).toContain('import type { SVGProps } from "react";');
    expect(out).toContain("className=\"icon\"");
    expect(out).toContain("strokeWidth=\"2\"");
    expect(out).toContain("strokeLinecap=\"round\"");
    expect(out).toContain("style={{ color: \"red\", maxWidth: \"100%\" }}");
    expect(out).toContain("{/* arrow */}");
    expect(out).toContain("export default React.memo(ArrowIcon);");
  });

  test("svg-to-react-native maps tags and generates react-native-svg imports", () => {
    const out = convertMarkupToJsx(SAMPLE_SVG, "svg-to-react-native", {
      componentName: "ArrowIcon",
      typescript: true,
    });
    expect(out).toContain('import Svg, { Path, type SvgProps } from "react-native-svg";');
    expect(out).toContain("<Svg");
    expect(out).toContain("<Path");
    expect(out).not.toContain("xmlns=");
    expect(out).not.toContain("{/*");
  });

  test("html-to-jsx handles void tags, class/for, boolean attrs, style, and tabIndex", () => {
    const html = `<div class="box" style="padding: 12px; z-index: 5;"><label for="a">Name</label><input id="a" type="text" tabindex="2" readonly><br><button disabled>Go</button></div>`;
    const out = convertMarkupToJsx(html, "html-to-jsx", { wrapComponent: false });
    expect(out).toContain('className="box"');
    expect(out).toContain('htmlFor="a"');
    expect(out).toContain("style={{ padding: \"12px\", zIndex: 5 }}");
    expect(out).toContain("tabIndex={2}");
    expect(out).toContain("readOnly");
    expect(out).toContain("<br />");
    expect(out).toContain("disabled");
  });
});

describe("CSS converters (both tools)", () => {
  const SAMPLE_CSS = `
    /* Card styles */
    .card {
      background-color: #fff;
      line-height: 1.5;
      z-index: 10;
      -webkit-font-smoothing: antialiased;
      --accent: #2563eb;
      background-image: url("data:image/svg+xml;utf8,<svg/>");
    }
    @media (max-width: 640px) {
      .card { padding: 8px; }
    }
  `;

  test("css-to-js-objects converts camelCase, vendor prefixes, custom props, numbers, and media queries", () => {
    const out = cssToJsObjects(SAMPLE_CSS, { quotes: "single", indent: 2, wrapExport: true });
    expect(out).toContain("export const styles = {");
    expect(out).toContain("backgroundColor: '#fff'");
    expect(out).toContain("lineHeight: 1.5");
    expect(out).toContain("zIndex: 10");
    expect(out).toContain("WebkitFontSmoothing: 'antialiased'");
    expect(out).toContain("'--accent': '#2563eb'");
    expect(out).toContain("backgroundImage: 'url(\"data:image/svg+xml;utf8,<svg/>\")'");
    expect(out).toContain("'@media (max-width: 640px)': {");
  });

  test("css-to-template-literal escapes backticks and interpolations", () => {
    const out = cssToTemplateLiteral(`.a { content: "\${foo}\`bar"; }`);
    expect(out).toContain("const styles = css`");
    expect(out).toContain("\\${foo}\\`bar");
  });

  test("convertCss dispatches both modes", () => {
    expect(convertCss(".a { color: red; }", "js-objects")).toContain("color: \"red\"");
    expect(convertCss(".a { color: red; }", "template-literal")).toContain("const styles = css`");
  });
});

describe("JavaScript -> JSON (safe parser, no eval)", () => {
  test("parses unquoted keys, single quotes, backticks, comments, hex, underscores, trailing commas, and wrapper", () => {
    const js = `
      export default {
        // comment
        name: 'Everything Kit',
        /* block comment */
        port: 0x0bbb,
        count: 1_000,
        note: \`hello world\`,
        opt: undefined,
        arr: [1, , 3,],
        neg: -42.5,
        bool: true,
        nil: null,
      } as const;
    `;
    const parsed = JSON.parse(convertJsToJson(js));
    expect(parsed.name).toBe("Everything Kit");
    expect(parsed.port).toBe(3003);
    expect(parsed.count).toBe(1000);
    expect(parsed.note).toBe("hello world");
    expect("opt" in parsed).toBe(false);
    expect(parsed.arr).toEqual([1, null, 3]);
    expect(parsed.neg).toBe(-42.5);
  });

  test("supports undefinedMode=null and nonFiniteMode=string", () => {
    const out = convertJsToJson("{ a: undefined, b: NaN, c: Infinity }", {
      undefinedMode: "null",
      nonFiniteMode: "string",
    });
    expect(JSON.parse(out)).toEqual({ a: null, b: "NaN", c: "Infinity" });
  });

  test("rejects arbitrary code execution and template interpolation", () => {
    expect(() => convertJsToJson("{ a: process.exit(1) }")).toThrow();
    expect(() => convertJsToJson("{ a: `hi ${name}` }")).toThrow();
    expect(() => convertJsToJson("(() => 1)()")).toThrow();
  });
});

describe("Registry integrity for all 27 new tools", () => {
  const expectedSlugs = [
    "json-to-zod",
    "json-to-go",
    "json-to-go-bson",
    "json-to-rust-serde",
    "json-to-java",
    "json-to-kotlin",
    "json-to-scala-case-class",
    "json-to-graphql",
    "json-to-bigquery",
    "json-to-mysql",
    "json-to-mongoose",
    "json-to-jsdoc",
    "json-to-proptypes",
    "json-to-io-ts",
    "json-to-flow",
    "json-to-mobx-state-tree",
    "json-to-sarcastic",
    "json-schema-to-typescript",
    "json-schema-to-zod",
    "json-schema-to-openapi",
    "json-schema-to-protobuf",
    "svg-to-jsx",
    "svg-to-react-native",
    "html-to-jsx",
    "css-to-js-objects",
    "css-to-template-literal",
    "javascript-to-json",
  ];

  test("every slug exists in tools.json, categories.json, implemented.ts, and loader.web.tsx", () => {
    const tools = JSON.parse(fs.readFileSync("src/data/tools.json", "utf8")) as Array<{ s: string; c: string }>;
    const cats = JSON.parse(fs.readFileSync("src/data/categories.json", "utf8")) as Array<{ slug: string; tools: string[] }>;
    const impl = fs.readFileSync("src/tools/implemented.ts", "utf8");
    const loader = fs.readFileSync("src/tools/loader.web.tsx", "utf8");

    expect(tools.length).toBeGreaterThanOrEqual(603);
    for (const slug of expectedSlugs) {
      const entry = tools.find((t) => t.s === slug);
      expect(entry).toBeDefined();
      const cat = cats.find((c) => c.slug === entry!.c);
      expect(cat?.tools.includes(slug)).toBe(true);
      expect(impl.includes(`"${slug}"`)).toBe(true);
      expect(loader.includes(`"${slug}":`)).toBe(true);
    }
  });
});
