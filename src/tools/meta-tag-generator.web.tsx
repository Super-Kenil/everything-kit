"use client";

import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { Button, CopyButton } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { Field, Input } from "@/components/tool/kit/inputs";
import { Select } from "@/components/tool/kit/select";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { Pane, PlainTextArea } from "@/components/tool/kit/transform";
import { downloadText } from "@/lib/files/helpers";

type FieldDef = {
  key: string;
  label: string;
  placeholder: string;
  kind?: "input" | "select";
  options?: Array<{ label: string; value: string }>;
};

const PAGE_TYPES = [
  { label: "Website", value: "website" },
  { label: "Article", value: "article" },
  { label: "Book", value: "book" },
  { label: "Profile", value: "profile" },
  { label: "Music · Song", value: "music.song" },
  { label: "Music · Album", value: "music.album" },
  { label: "Music · Playlist", value: "music.playlist" },
  { label: "Video · Movie", value: "video.movie" },
  { label: "Video · Episode", value: "video.episode" },
  { label: "Video · TV show", value: "video.tv_show" },
];

const EXTRA_SECTIONS: Record<string, { title: string; fields: FieldDef[] }> = {
  article: {
    title: "Article metadata",
    fields: [
      { key: "article:published_time", label: "Published time", placeholder: "2026-01-15T10:00:00Z" },
      { key: "article:modified_time", label: "Modified time", placeholder: "2026-01-20T12:00:00Z" },
      { key: "article:author", label: "Author", placeholder: "Ada Lovelace" },
      { key: "article:section", label: "Section", placeholder: "Engineering" },
      { key: "article:tag", label: "Tags", placeholder: "web, privacy, tools" },
    ],
  },
  book: {
    title: "Book metadata",
    fields: [
      { key: "book:author", label: "Author", placeholder: "Author name" },
      { key: "book:isbn", label: "ISBN", placeholder: "978-3-16-148410-0" },
      { key: "book:release_date", label: "Release date", placeholder: "2026-01-01" },
      { key: "book:tag", label: "Tag", placeholder: "programming" },
    ],
  },
  profile: {
    title: "Profile metadata",
    fields: [
      { key: "profile:first_name", label: "First name", placeholder: "Ada" },
      { key: "profile:last_name", label: "Last name", placeholder: "Lovelace" },
      { key: "profile:username", label: "Username", placeholder: "adalovelace" },
      { key: "profile:gender", label: "Gender", placeholder: "female" },
    ],
  },
  "music.song": {
    title: "Song metadata",
    fields: [
      { key: "music:duration", label: "Duration (sec)", placeholder: "210" },
      { key: "music:album", label: "Album", placeholder: "Album URL or name" },
      { key: "music:musician", label: "Musician", placeholder: "Artist URL or name" },
    ],
  },
  "music.album": {
    title: "Album metadata",
    fields: [
      { key: "music:song", label: "Song", placeholder: "Track URL" },
      { key: "music:musician", label: "Musician", placeholder: "Artist URL" },
      { key: "music:release_date", label: "Release date", placeholder: "2026-01-01" },
    ],
  },
  "music.playlist": {
    title: "Playlist metadata",
    fields: [
      { key: "music:song", label: "Song", placeholder: "Track URL" },
      { key: "music:creator", label: "Creator", placeholder: "Profile URL" },
    ],
  },
  "video.movie": {
    title: "Video metadata",
    fields: [
      { key: "video:director", label: "Director", placeholder: "Director name" },
      { key: "video:duration", label: "Duration (sec)", placeholder: "5400" },
      { key: "video:release_date", label: "Release date", placeholder: "2026-01-01" },
      { key: "video:tag", label: "Tag", placeholder: "documentary" },
    ],
  },
};
EXTRA_SECTIONS["video.episode"] = EXTRA_SECTIONS["video.movie"];
EXTRA_SECTIONS["video.tv_show"] = EXTRA_SECTIONS["video.movie"];

function escAttr(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export default function MetaTagGeneratorTool() {
  const [values, setValues] = useState<Record<string, string>>({
    type: "website",
    title: "Everything Kit",
    description: "Free browser-native tools for developers and everyday workflows.",
    url: "https://everything.sknl.dev/",
    image: "https://everything.sknl.dev/og.png",
    "image:alt": "Everything Kit preview",
    "image:width": "1200",
    "image:height": "630",
    "twitter:card": "summary_large_image",
    "twitter:site": "@everythingkit",
    "twitter:creator": "",
  });

  const setField = (k: string, v: string) => setValues((prev) => ({ ...prev, [k]: v }));

  const html = useMemo(() => {
    const lines: string[] = [];
    const addName = (name: string, val?: string) => {
      if (val?.trim()) lines.push(`<meta name="${name}" content="${escAttr(val.trim())}" />`);
    };
    const addProp = (prop: string, val?: string) => {
      if (val?.trim()) lines.push(`<meta property="${prop}" content="${escAttr(val.trim())}" />`);
    };

    if (values.title?.trim()) lines.push(`<title>${escAttr(values.title.trim())}</title>`);
    addName("description", values.description);

    lines.push("", "<!-- Open Graph -->");
    addProp("og:type", values.type);
    addProp("og:url", values.url);
    addProp("og:title", values.title);
    addProp("og:description", values.description);
    addProp("og:image", values.image);
    addProp("og:image:alt", values["image:alt"]);
    addProp("og:image:width", values["image:width"]);
    addProp("og:image:height", values["image:height"]);

    const extra = EXTRA_SECTIONS[values.type];
    if (extra) {
      for (const f of extra.fields) {
        addProp(f.key, values[f.key]);
      }
    }

    lines.push("", "<!-- Twitter / X -->");
    addName("twitter:card", values["twitter:card"]);
    addName("twitter:url", values.url);
    addName("twitter:title", values.title);
    addName("twitter:description", values.description);
    addName("twitter:image", values.image);
    addName("twitter:image:alt", values["image:alt"]);
    addName("twitter:site", values["twitter:site"]);
    addName("twitter:creator", values["twitter:creator"]);

    return lines.join("\n").trim();
  }, [values]);

  const tagCount = html.split("\n").filter((l) => l.startsWith("<")).length;
  useToolStatus(`${tagCount} HTML meta & title tags generated`);

  const extraSection = EXTRA_SECTIONS[values.type];

  return (
    <ToolPage wide>
      <ToolActions>
        <CopyButton text={html} label="Copy HTML" />
        <Button
          variant="primary"
          icon={Download}
          onClick={() => downloadText(`${html}\n`, "meta-tags.html")}
        >
          Export
        </Button>
      </ToolActions>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <section className="card flex flex-col gap-3 p-4">
            <h2 className="label">General information</h2>
            <Field label="Page type (og:type)">
              {(id) => (
                <Select
                  id={id}
                  value={values.type}
                  onChange={(e) => setField("type", e.target.value)}
                >
                  {PAGE_TYPES.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Title">
              {(id) => (
                <Input
                  id={id}
                  value={values.title ?? ""}
                  onChange={(e) => setField("title", e.target.value)}
                  placeholder="Page title…"
                />
              )}
            </Field>
            <Field label="Description">
              {(id) => (
                <Input
                  id={id}
                  value={values.description ?? ""}
                  onChange={(e) => setField("description", e.target.value)}
                  placeholder="Page description…"
                />
              )}
            </Field>
            <Field label="Canonical URL">
              {(id) => (
                <Input
                  id={id}
                  value={values.url ?? ""}
                  onChange={(e) => setField("url", e.target.value)}
                  placeholder="https://example.com/"
                />
              )}
            </Field>
          </section>

          <section className="card flex flex-col gap-3 p-4">
            <h2 className="label">Social image</h2>
            <Field label="Image URL">
              {(id) => (
                <Input
                  id={id}
                  value={values.image ?? ""}
                  onChange={(e) => setField("image", e.target.value)}
                  placeholder="https://example.com/og.png"
                />
              )}
            </Field>
            <Field label="Image alt text">
              {(id) => (
                <Input
                  id={id}
                  value={values["image:alt"] ?? ""}
                  onChange={(e) => setField("image:alt", e.target.value)}
                  placeholder="Accessible description…"
                />
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Width (px)">
                {(id) => (
                  <Input
                    id={id}
                    value={values["image:width"] ?? ""}
                    onChange={(e) => setField("image:width", e.target.value)}
                    placeholder="1200"
                  />
                )}
              </Field>
              <Field label="Height (px)">
                {(id) => (
                  <Input
                    id={id}
                    value={values["image:height"] ?? ""}
                    onChange={(e) => setField("image:height", e.target.value)}
                    placeholder="630"
                  />
                )}
              </Field>
            </div>
          </section>

          <section className="card flex flex-col gap-3 p-4">
            <h2 className="label">Twitter / X</h2>
            <Field label="Card type">
              {(id) => (
                <Select
                  id={id}
                  value={values["twitter:card"] ?? "summary_large_image"}
                  onChange={(e) => setField("twitter:card", e.target.value)}
                >
                  <option value="summary_large_image">Summary with large image</option>
                  <option value="summary">Summary</option>
                  <option value="app">App</option>
                  <option value="player">Player</option>
                </Select>
              )}
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Site handle">
                {(id) => (
                  <Input
                    id={id}
                    value={values["twitter:site"] ?? ""}
                    onChange={(e) => setField("twitter:site", e.target.value)}
                    placeholder="@site"
                  />
                )}
              </Field>
              <Field label="Creator handle">
                {(id) => (
                  <Input
                    id={id}
                    value={values["twitter:creator"] ?? ""}
                    onChange={(e) => setField("twitter:creator", e.target.value)}
                    placeholder="@author"
                  />
                )}
              </Field>
            </div>
          </section>

          {extraSection && (
            <section className="card flex flex-col gap-3 p-4">
              <h2 className="label">{extraSection.title}</h2>
              {extraSection.fields.map((f) => (
                <Field key={f.key} label={f.label}>
                  {(id) => (
                    <Input
                      id={id}
                      value={values[f.key] ?? ""}
                      onChange={(e) => setField(f.key, e.target.value)}
                      placeholder={f.placeholder}
                    />
                  )}
                </Field>
              ))}
            </section>
          )}
        </div>

        <Pane
          title="Generated <head> meta tags"
          meta={`${tagCount} tags`}
          className="min-h-[420px]"
          actions={<CopyButton iconOnly size="xs" text={html} label="Copy meta tags" />}
        >
          <PlainTextArea
            label="Generated HTML meta tags"
            value={html}
            readOnly
            className="min-h-[420px]"
          />
        </Pane>
      </div>
    </ToolPage>
  );
}
