"use client";

import { useState } from "react";
import { Download, Layers, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { ErrorNotice } from "@/components/tool/kit/display";
import { FileDropZone } from "@/components/tool/kit/files";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { usePdfFile } from "@/components/tool/pdf-kit";
import { baseName } from "@/lib/files";
import { COMMON_ERRORS, describeError, downloadBlob, formatBytes } from "@/lib/files/helpers";
import { pdfBlob, pdfOps } from "@/lib/pdf/ops";

export default function PdfFlattenTool({ initial }: { initial?: { files?: File[] } }) {
  const pdf = usePdfFile(initial);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ fields: number; size: number } | null>(null);

  useToolStatus(
    result
      ? `${result.fields} form field${result.fields === 1 ? "" : "s"} flattened`
      : pdf.file
        ? `${pdf.pages} pages`
        : "Open a PDF",
  );

  const handleFlatten = async () => {
    if (!pdf.file) return;
    setBusy(true);
    pdf.setError(null);
    try {
      const res = await pdfOps.call<{ bytes: Uint8Array; fields: number }>("flatten", { file: pdf.file });
      setResult({ fields: res.fields, size: res.bytes.length });
      downloadBlob(pdfBlob(res.bytes), `${baseName(pdf.file.name)}-flattened.pdf`);
    } catch (err) {
      pdf.setError(
        describeError(err, {
          ...COMMON_ERRORS.pdfExport,
          reason: (err as Error)?.message || COMMON_ERRORS.pdfExport.reason,
        }),
      );
    } finally {
      setBusy(false);
    }
  };

  if (!pdf.file) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => {
            if (files[0]) pdf.setFile(files[0]);
            setResult(null);
          }}
          accept=".pdf,application/pdf"
          title="Drop a filled-in PDF form"
          hint="Text fields, checkboxes and dropdowns become part of the page."
          icon={Layers}
        />
        {pdf.error && <ErrorNotice error={pdf.error} />}
      </ToolPage>
    );
  }

  return (
    <ToolPage>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => {
            pdf.reset();
            setResult(null);
          }}
        >
          Close
        </Button>
        <Button variant="primary" icon={Download} loading={busy} onClick={() => void handleFlatten()}>
          Flatten & download
        </Button>
      </ToolActions>
      {pdf.error && <ErrorNotice error={pdf.error} />}
      <section className="card flex flex-col gap-3 p-5">
        <p>
          <b>{pdf.file.name}</b> · {pdf.pages} pages · {formatBytes(pdf.file.size)}
        </p>
        <p className="text-sm">
          Flattening turns form fields into regular page content: values stay visible and print correctly, but can no
          longer be edited. Comments and other annotations are left as they are.
        </p>
        {result && (
          <p className="rounded-md border border-success/30 bg-success-muted p-3 text-sm font-semibold text-success" role="status">
            {result.fields
              ? `${result.fields} field${result.fields === 1 ? "" : "s"} flattened · ${formatBytes(result.size)}`
              : "This PDF has no form fields, the downloaded copy is unchanged apart from being re-saved."}
          </p>
        )}
      </section>
    </ToolPage>
  );
}
