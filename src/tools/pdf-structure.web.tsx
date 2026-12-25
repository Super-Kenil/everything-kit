"use client";

import { useEffect, useState } from "react";
import { Download, FileSearch, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice, MiniTable } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { Tabs } from "@/components/tool/kit/tabs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { usePdfFile } from "@/components/tool/pdf-kit";
import { presetString } from "@/lib/design/helpers";
import { downloadBlob, formatBytes, sanitizeFilename } from "@/lib/files/helpers";
import { pdfErrorInfo, pdfOps } from "@/lib/pdf/ops";
import type { inspectStructure } from "@/lib/pdf/ops-impl";

type StructureReport = Awaited<ReturnType<typeof inspectStructure>>;
type TabKey = "overview" | "pages" | "fonts" | "attachments" | "images";

export default function PdfStructureTool({
  initial,
  preset,
}: {
  initial?: { files?: File[] };
  preset?: Record<string, unknown>;
}) {
  const pdf = usePdfFile(initial);
  const [report, setReport] = useState<StructureReport | null>(null);
  const [tab, setTab] = useState<TabKey>(
    presetString(preset, "tab", ["overview", "pages", "fonts", "attachments", "images"] as const) ?? "overview",
  );

  useEffect(() => {
    if (!pdf.file) {
      setReport(null);
      return;
    }
    pdfOps.call<StructureReport>("structure", { file: pdf.file }).then(setReport, (err) => pdf.setError(pdfErrorInfo(err)));
  }, [pdf.file]); // eslint-disable-line react-hooks/exhaustive-deps

  useToolStatus(
    report
      ? `PDF ${report.version} · ${report.pageCount} pages · ${report.fonts.length} fonts · ${report.attachments.length} attachments`
      : pdf.file
        ? "Reading…"
        : "Open a PDF",
  );

  if (!pdf.file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => files[0] && pdf.setFile(files[0])}
          accept=".pdf,application/pdf"
          title="Drop a PDF to inspect"
          hint="Pages, sizes, fonts, attachments, color spaces and more."
          icon={FileSearch}
        />
        {pdf.error && <ErrorNotice error={pdf.error} />}
      </ToolPage>
    );
  }

  const pageFormats = report ? [...new Set(report.pages.map((p) => `${p.paper} ${p.orientation}`))] : [];

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={pdf.reset}>
          Close
        </Button>
      </ToolActions>
      {pdf.error && <ErrorNotice error={pdf.error} />}
      <p className="text-sm">
        <b>{pdf.file.name}</b> · {formatBytes(pdf.file.size)}
      </p>
      <Tabs
        label="Inspector sections"
        value={tab}
        onChange={setTab}
        items={[
          { value: "overview", label: "Overview" },
          { value: "pages", label: `Pages${report ? ` (${report.pageCount})` : ""}` },
          { value: "fonts", label: `Fonts${report ? ` (${report.fonts.length})` : ""}` },
          { value: "attachments", label: `Attachments${report ? ` (${report.attachments.length})` : ""}` },
          { value: "images", label: "Images & annotations" },
        ]}
      />
      {report ? (
        tab === "overview" ? (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ["PDF version", report.version],
              ["Pages", String(report.pageCount)],
              ["Page sizes", pageFormats.slice(0, 3).join(", ") + (pageFormats.length > 3 ? "…" : "")],
              ["Objects", report.objects.toLocaleString()],
              ["Encrypted", report.encrypted ? "Yes" : "No"],
              ["Form fields", String(report.hasForms)],
              ["JavaScript", report.hasJavaScript ? "Present" : "None found"],
              ["Tagged (accessible)", report.tagged ? "Yes" : "No"],
              ["Fast web view", report.linearized ? "Yes (linearized)" : "No"],
              ["Fonts", `${report.fonts.length} (${report.fonts.filter((f) => !f.embedded).length} not embedded)`],
              ["Attachments", String(report.attachments.length)],
              ["Annotations", String(report.annotations.reduce((acc, a) => acc + a.count, 0))],
            ].map(([label, val]) => (
              <div key={label} className="card p-3">
                <span className="label">{label}</span>
                <p className="mt-1 text-[17px] font-black">{val}</p>
              </div>
            ))}
            {report.hasJavaScript && (
              <p className="col-span-full text-sm font-bold">
                This file contains JavaScript. Everything here only reads it, scripts are never run.
              </p>
            )}
          </div>
        ) : tab === "pages" ? (
          <MiniTable
            caption="Pages"
            columns={["Page", "Size (pt)", "Paper", "Orientation", "Rotation", "Media box", "Crop box"]}
            numeric={[0, 4]}
            maxHeight={640}
            rows={report.pages.map((p) => [
              String(p.index + 1),
              `${p.widthPt} × ${p.heightPt}`,
              p.paper,
              p.orientation,
              `${p.rotation}°`,
              p.boxes.media,
              p.boxes.crop,
            ])}
          />
        ) : tab === "fonts" ? (
          report.fonts.length ? (
            <MiniTable
              caption="Fonts"
              columns={["Font", "Type", "Embedded", "Subset", "Encoding", "Pages"]}
              rows={report.fonts.map((f) => [
                f.name,
                f.subtype,
                f.embedded ? "Yes" : "No: viewer substitutes",
                f.subset ? "Yes" : "No",
                f.encoding,
                f.pages.length > 8 ? `${f.pages.slice(0, 8).join(", ")}…` : f.pages.join(", "),
              ])}
            />
          ) : (
            <p className="card p-6">No fonts: the pages may be scanned images.</p>
          )
        ) : tab === "attachments" ? (
          report.attachments.length ? (
            <ul className="card divide-y divide-border p-2">
              {report.attachments.map((att, idx) => (
                <li key={idx} className="flex items-center gap-3 p-2">
                  <span className="min-w-0 flex-1">
                    <b className="block truncate">{att.name}</b>
                    <span className="text-xs text-secondary">
                      {[att.mime, att.size !== null ? formatBytes(att.size) : null, att.description]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {att.data ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={Download}
                      onClick={() =>
                        downloadBlob(
                          new Blob([new Uint8Array(att.data!)], { type: att.mime ?? "application/octet-stream" }),
                          sanitizeFilename(att.name),
                        )
                      }
                    >
                      Save
                    </Button>
                  ) : (
                    <span className="text-xs">Can't extract (encoding not supported)</span>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="card p-6">No embedded file attachments.</p>
          )
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <MiniTable
              caption="Image color spaces"
              columns={["Color space", "Images"]}
              numeric={[1]}
              rows={
                report.colorSpaces.length
                  ? report.colorSpaces.map((c) => [c.name, String(c.count)])
                  : [["No images", ""]]
              }
            />
            <MiniTable
              caption="Annotations"
              columns={["Type", "Count"]}
              numeric={[1]}
              rows={
                report.annotations.length
                  ? report.annotations.map((a) => [a.type, String(a.count)])
                  : [["None", ""]]
              }
            />
          </div>
        )
      ) : (
        <p className="card p-6 font-bold">Reading the document structure…</p>
      )}
    </ToolPage>
  );
}
