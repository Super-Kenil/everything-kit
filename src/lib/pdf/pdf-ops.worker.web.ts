import { exposeWorker } from "@/lib/workers/expose";
import { withTransfer } from "@/lib/workers/transfer";
import { assemblePdf, imagesToPdf, optimizePdf, pdfInfo } from "./doc";
import { layoutPdf } from "./layout";
import {
  addPageNumbers,
  editorExport,
  extractPdfImagesRaw,
  flattenForms,
  inspectStructure,
  pdfMeta,
  pdfProtect,
  pdfSecurity,
  pdfSizes,
  pdfUnlock,
  stampPdf,
  textToPdf,
  writePdfMeta,
} from "./ops-impl";

exposeWorker({
  info: async ({ file }: { file: Blob }) => pdfInfo(await file.arrayBuffer()),

  async assemble(args: Parameters<typeof assemblePdf>[0], ctx) {
    const out = await assemblePdf(args, (done, total) => {
      ctx.progress(done, total, `Page ${done} of ${total}`);
      ctx.check();
    });
    return withTransfer(out, [out.buffer]);
  },

  async assembleMany({ jobs }: { jobs: Array<Parameters<typeof assemblePdf>[0]> }, ctx) {
    const results: Uint8Array[] = [];
    for (let i = 0; i < jobs.length; i++) {
      ctx.check();
      results.push(await assemblePdf(jobs[i]));
      ctx.progress(i + 1, jobs.length, `File ${i + 1} of ${jobs.length}`);
    }
    return withTransfer(results, results.map((b) => b.buffer));
  },

  async images({ images, opts }: { images: Parameters<typeof imagesToPdf>[0]; opts: Parameters<typeof imagesToPdf>[1] }, ctx) {
    const out = await imagesToPdf(images, opts, (done, total) => {
      ctx.progress(done, total, `Image ${done} of ${total}`);
      ctx.check();
    });
    return withTransfer(out, [out.buffer]);
  },

  meta: async ({ file }: { file: Blob }) => pdfMeta(await file.arrayBuffer()),

  async writeMeta({ file, edit }: { file: Blob; edit: Parameters<typeof writePdfMeta>[1] }) {
    const out = await writePdfMeta(await file.arrayBuffer(), edit);
    return withTransfer(out, [out.buffer]);
  },

  sizes: async ({ file }: { file: Blob }) => pdfSizes(await file.arrayBuffer()),

  async stamp({ file, opts }: { file: Blob; opts: Parameters<typeof stampPdf>[1] }) {
    const res = await stampPdf(await file.arrayBuffer(), opts);
    return withTransfer(res, [res.bytes.buffer]);
  },

  async flatten({ file }: { file: Blob }) {
    const res = await flattenForms(await file.arrayBuffer());
    return withTransfer(res, [res.bytes.buffer]);
  },

  structure: async ({ file }: { file: Blob }) => inspectStructure(new Uint8Array(await file.arrayBuffer())),

  async textToPdf({ text, opts }: { text: string; opts: Parameters<typeof textToPdf>[1] }) {
    const res = await textToPdf(text, opts);
    return withTransfer(res, [res.bytes.buffer]);
  },

  async pageNumbers({ file, opts }: { file: Blob; opts: Parameters<typeof addPageNumbers>[1] }) {
    const out = await addPageNumbers(await file.arrayBuffer(), opts);
    return withTransfer(out, [out.buffer]);
  },

  async extractImages({ file }: { file: Blob }, ctx) {
    const { images, skipped } = await extractPdfImagesRaw(await file.arrayBuffer());
    const out: Array<{ name: string; blob: Blob; width: number; height: number }> = [];
    for (let i = 0; i < images.length; i++) {
      ctx.check();
      const img = images[i];
      if (img.rgba && typeof OffscreenCanvas !== "undefined") {
        const canvas = new OffscreenCanvas(img.width, img.height);
        canvas.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.rgba), img.width, img.height), 0, 0);
        out.push({
          name: img.name,
          blob: await canvas.convertToBlob({ type: "image/png" }),
          width: img.width,
          height: img.height,
        });
      } else if (!img.rgba) {
        out.push({
          name: img.name,
          blob: new Blob([new Uint8Array(img.bytes)], { type: img.mime }),
          width: img.width,
          height: img.height,
        });
      }
      ctx.progress(i + 1, images.length, `Image ${i + 1} of ${images.length}`);
    }
    return { images: out, skipped };
  },

  async optimize({ file }: { file: Blob }) {
    const out = await optimizePdf(await file.arrayBuffer());
    return withTransfer(out, [out.buffer]);
  },

  security: async ({ file }: { file: Blob }) => pdfSecurity(new Uint8Array(await file.arrayBuffer())),

  async unlock({ file, password }: { file: Blob; password: string }, ctx) {
    const res = await pdfUnlock(new Uint8Array(await file.arrayBuffer()), password, (done, total) => ctx.progress(done, total, "Decrypting"));
    return withTransfer(res, [res.bytes.buffer]);
  },

  async protect({ file, opts, current }: { file: Blob; opts: Parameters<typeof pdfProtect>[1]; current?: string }) {
    const res = await pdfProtect(new Uint8Array(await file.arrayBuffer()), opts, current);
    return withTransfer(res, [res.bytes.buffer]);
  },

  async editorExport(args: Parameters<typeof editorExport>[0]) {
    const res = await editorExport(args);
    return withTransfer(res, [res.bytes.buffer]);
  },

  async layout({ files, opts }: { files: Blob[]; opts: Parameters<typeof layoutPdf>[1] }) {
    const bufs = await Promise.all(files.map((f) => f.arrayBuffer()));
    const res = await layoutPdf(bufs, opts);
    return withTransfer(res, [res.bytes.buffer]);
  },
});
