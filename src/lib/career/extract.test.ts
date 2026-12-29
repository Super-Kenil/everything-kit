import { describe, expect, test } from "bun:test";
import { strToU8, zipSync } from "fflate";
import { ACCEPTED, MAX_FILE_BYTES, extractResume, sniffKind } from "./extract";
import {
  decodeEntities,
  extractDocx,
  extractOdt,
  markupToText,
  wordXmlToText,
} from "./extract/office";
import { markdownToText, rtfToText } from "./extract/plain";
import { ExtractError } from "./extract/types";

const bytes = (value: string) => new TextEncoder().encode(value);
const file = (name: string, content: string | Uint8Array, type = "") =>
  new File([content], name, { type });

function zip(files: Record<string, string>): ArrayBuffer {
  const out = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, content]) => [name, strToU8(content)])),
  );
  return out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
}

async function rejection(promise: Promise<unknown>): Promise<ExtractError> {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ExtractError);
  return caught as ExtractError;
}

describe("file type sniffing", () => {
  test("uses magic bytes before extensions", () => {
    expect(sniffKind("resume.bin", bytes("%PDF-1.7\n"))).toBe("pdf");
    expect(sniffKind("resume.bin", bytes("{\\rtf1\\ansi"))).toBe("rtf");
    expect(sniffKind("notes.docx", bytes("PK\x03\x04"))).toBe("docx");
    expect(sniffKind("notes.odt", bytes("PK\x03\x04"))).toBe("odt");
    expect(sniffKind("resume.docx", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]))).toBe("doc");
    expect(sniffKind("photo.txt", new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      "image",
    );
    expect(sniffKind("photo.bin", new Uint8Array([0xff, 0xd8, 0xff, 0xdb]))).toBe("image");
    expect(sniffKind("photo.bin", bytes("GIF89a"))).toBe("image");
    expect(sniffKind("photo.bin", bytes("RIFF1234WEBP"))).toBe("image");
  });

  test("falls back to text extensions and rejects unknown files", () => {
    expect(sniffKind("resume.txt", bytes("hello"))).toBe("txt");
    expect(sniffKind("resume.md", bytes("hello"))).toBe("md");
    expect(sniffKind("resume.html", bytes("hello"))).toBe("html");
    expect(sniffKind("resume.htm", bytes("hello"))).toBe("html");
    expect(sniffKind("resume.csv", bytes("hello"))).toBeNull();
    expect(ACCEPTED.split(",")).not.toContain(".doc");
    expect(ACCEPTED).not.toContain("png");
  });
});

describe("extraction guards", () => {
  test("rejects empty and oversized files", async () => {
    expect((await rejection(extractResume(file("empty.txt", "")))).message).toMatch(/empty/);
    expect(
      (
        await rejection(
          extractResume(file("big.txt", new Uint8Array(MAX_FILE_BYTES + 1))),
        )
      ).message,
    ).toMatch(/over 10 MB/);
  });

  test("rejects .doc files by extension and by OLE signature", async () => {
    expect(
      (
        await rejection(
          extractResume(file("resume.doc", bytes("a long enough resume text for the test"))),
        )
      ).message,
    ).toMatch(/\.doc files are not supported/);
    expect(
      (
        await rejection(
          extractResume(
            file("resume.docx", new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, ...new Array(24).fill(0)])),
          ),
        )
      ).message,
    ).toMatch(/\.doc files are not supported/);
  });

  test("rejects images even when they use a text extension", async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect((await rejection(extractResume(file("scan.png", png)))).message).toMatch(
      /Image files cannot be scanned/,
    );
    expect((await rejection(extractResume(file("scan.txt", png)))).message).toMatch(
      /Image files cannot be scanned/,
    );
  });

  test("rejects unsupported, damaged and too-short files", async () => {
    expect(
      (await rejection(extractResume(file("resume.xyz", bytes("plain text content here"))))).message,
    ).toMatch(/not supported/);
    expect(
      (await rejection(extractResume(file("resume.docx", bytes("PK\x03\x04not a real zip archive")))))
        .message,
    ).toMatch(/damaged/);
    expect((await rejection(extractResume(file("short.txt", bytes("Too short"))))).message).toMatch(
      /No readable text/,
    );
  });
});

describe("plain text extraction", () => {
  const resume = `Jane Doe
jane@example.com
Experience
• Built accessible React apps used by 20,000 customers.
`;

  test("extracts text files and reports progress", async () => {
    const messages: string[] = [];
    const result = await extractResume(file("resume.txt", resume, "text/plain"), (message) =>
      messages.push(message),
    );
    expect(result.fileName).toBe("resume.txt");
    expect(result.text).toBe(resume);
    expect(result.signals.fileKind).toBe("txt");
    expect(messages).toContain("Opening the file");
  });

  test("converts markdown and rtf to readable text", async () => {
    expect(markdownToText("# Jane Doe\n\n- Built **React** apps\n\n[Portfolio](https://example.com)")).toBe(
      "Jane Doe\n• Built React apps\n\nPortfolio https://example.com",
    );
    expect(
      rtfToText("{\\rtf1\\ansi{\\fonttbl\\f0 Arial;}Jane Doe\\par Built things\\par}"),
    ).toBe("Jane Doe\nBuilt things");
    const md = await extractResume(
      file("resume.md", "# Jane Doe\n\n- Built **React** apps for 20,000 customers.\n"),
    );
    expect(md.signals.fileKind).toBe("md");
    expect(md.text).toContain("• Built React apps for 20,000 customers.");
  });

  test("extracts html text and table signals", async () => {
    const html = `<html><body><h1>Jane Doe</h1><p>Built accessible web apps with React and TypeScript for five years.</p><table><tr><td>Skills</td></tr></table></body></html>`;
    const out = await extractResume(file("resume.html", html, "text/html"));
    expect(out.signals.fileKind).toBe("html");
    expect(out.signals.tableCount).toBe(1);
    expect(out.text).toContain("Jane Doe");
  });
});

describe("office markup helpers", () => {
  test("decodes common entities", () => {
    expect(decodeEntities("A &amp; B &#39; &#x2014; &nbsp;")).toBe("A & B ' —  ");
    expect(decodeEntities("&unknown;")).toBe("&unknown;");
  });

  test("converts markup to lines with bullets while skipping scripts", () => {
    const html = `<html><head><title>Hidden</title><style>p{color:red}</style></head><body><h1>Jane Doe</h1><p>Built &amp; shipped <strong>APIs</strong></p><ul><li>React</li><li>Node</li></ul><script>alert(1)</script><table><tr><td>A</td><td>B</td></tr></table></body></html>`;
    expect(markupToText(html)).toBe("Jane Doe\nBuilt & shipped APIs\n• React\n• Node\nA B");
  });

  test("converts WordprocessingML paragraphs and list bullets", () => {
    const xml = `<w:document><w:body><w:p><w:r><w:t>Jane Doe</w:t></w:r></w:p><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>Built </w:t></w:r><w:r><w:t>APIs</w:t></w:r></w:p></w:body></w:document>`;
    expect(wordXmlToText(xml)).toBe("Jane Doe\n• Built APIs");
  });

  test("extracts docx text, headers and layout signals", async () => {
    const archive = zip({
      "word/document.xml": `<w:document><w:body><w:p><w:r><w:t>Jane Doe</w:t></w:r></w:p><w:p><w:pPr><w:numPr/></w:pPr><w:r><w:t>Built React apps</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Skills</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:sectPr><w:cols w:num="2"/></w:sectPr><w:p><w:r><w:pict><v:imagedata src="x"/></w:pict></w:r></w:p><w:txbxContent><w:p><w:r><w:t>In box</w:t></w:r></w:p></w:txbxContent></w:body></w:document>`,
      "word/header1.xml": `<w:hdr><w:p><w:r><w:t>Jane Doe · jane@example.com</w:t></w:r></w:p></w:hdr>`,
      "word/footer1.xml": `<w:ftr><w:p><w:r><w:t>Page 1 of 1</w:t></w:r></w:p></w:ftr>`,
    });
    const out = await extractDocx(archive);
    expect(out.text).toContain("Jane Doe\n• Built React apps");
    expect(out.text).toContain("jane@example.com");
    expect(out.signals).toMatchObject({
      fileKind: "docx",
      tableCount: 1,
      imageCount: 1,
      multiColumn: true,
    });
    expect(out.signals.hiddenRegions).toContain("page header or footer");
    expect(out.signals.hiddenRegions).toContain("text box");
  });

  test("rejects a docx without a document part", async () => {
    const archive = zip({ "word/styles.xml": "<w:styles/>" });
    expect((await rejection(extractDocx(archive))).message).toMatch(/not a Word document/);
  });

  test("extracts odt text and layout signals", () => {
    const archive = zip({
      "content.xml": `<office:document-content><office:body><office:text><text:h>Jane Doe</text:h><text:p>Built <text:span>APIs</text:span></text:p><text:list><text:list-item><text:p>React</text:p></text:list-item></text:list><table:table><table:table-row><table:table-cell><text:p>Cell</text:p></table:table-cell></table:table-row></table:table><draw:image href="x"/></office:text></office:body></office:document-content>`,
    });
    const out = extractOdt(archive);
    expect(out.text).toContain("Jane Doe");
    expect(out.text).toContain("Built APIs");
    expect(out.text).toContain("• React");
    expect(out.signals).toMatchObject({ fileKind: "odt", tableCount: 1, imageCount: 1 });
  });

  test("rejects an odt without text content", () => {
    const archive = zip({ "styles.xml": "<office:styles/>" });
    expect(() => extractOdt(archive)).toThrow(ExtractError);
  });
});
