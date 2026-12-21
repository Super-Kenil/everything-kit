"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Download, Image as ImageIcon, X } from "lucide-react";
import { Button } from "@/components/tool/kit/buttons";
import { ToolActions, useToolStatus } from "@/components/tool/kit/chrome";
import { FileDropZone } from "@/components/tool/kit/files";
import { Field, Textarea } from "@/components/tool/kit/inputs";
import { ToolPage } from "@/components/tool/kit/tool-page";
import { simulateCvd, simulateCvdPixel, type CvdType } from "@/lib/design/cvd";
import { downloadBlob } from "@/lib/design/helpers";
import { useIncomingFiles } from "@/lib/use-files";

type VisionMode = { id: "normal" | CvdType; label: string; share: string };

const VISION_MODES: VisionMode[] = [
  { id: "normal", label: "Typical vision", share: "" },
  { id: "deuteranopia", label: "Deuteranopia", share: "green-blind · ~6% of men" },
  { id: "protanopia", label: "Protanopia", share: "red-blind · ~2% of men" },
  { id: "tritanopia", label: "Tritanopia", share: "blue-blind · rare" },
  { id: "achromatopsia", label: "Achromatopsia", share: "no color · very rare" },
];

const rgbTupleToHex = ([r, g, b]: [number, number, number]) =>
  `#${[r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;

function parseHexTuple(raw: string): [number, number, number] | null {
  const m = raw.trim().match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (!m) return null;
  const full = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  const v = parseInt(full, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function bitmapPixels(bmp: ImageBitmap, maxSide = Infinity): ImageData {
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.max(1, Math.round(bmp.width * scale));
  const h = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

function CvdCanvas({ img, mode }: { img: ImageData; mode: "normal" | CvdType }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d")!;
    if (mode === "normal") {
      ctx.putImageData(img, 0, 0);
    } else {
      const cloned = new Uint8ClampedArray(img.data);
      simulateCvd(mode, cloned);
      ctx.putImageData(new ImageData(cloned, img.width, img.height), 0, 0);
    }
  }, [img, mode]);

  return <canvas ref={ref} className="w-full border border-border" aria-label={`Image as seen with ${mode}`} />;
}

export default function ColorBlindnessSimulator() {
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [nameStem, setNameStem] = useState("image");
  const [paletteText, setPaletteText] = useState("#FF6B5E #5CE1A3 #4D6FFF #FFD84D #111111 #E35BFF");

  const previewData = useMemo(() => (bmp ? bitmapPixels(bmp, 700) : null), [bmp]);
  const swatches = paletteText
    .split(/[\s,]+/)
    .map(parseHexTuple)
    .filter((x): x is [number, number, number] => Boolean(x))
    .slice(0, 16);

  const openFiles = useCallback(async (files: File[]) => {
    if (!files[0]) return;
    try {
      const next = await createImageBitmap(files[0], { imageOrientation: "from-image" });
      setBmp(next);
      setNameStem(files[0].name.replace(/\.[^.]+$/, "") || "image");
    } catch {
      // Ignore invalid image files
    }
  }, []);

  useIncomingFiles(openFiles);

  useToolStatus(bmp ? `${bmp.width} × ${bmp.height} · simulations are approximations` : `${swatches.length} colors`);

  const exportMode = async (mode: CvdType) => {
    if (!bmp) return;
    const full = bitmapPixels(bmp);
    simulateCvd(mode, full.data);
    const canvas = document.createElement("canvas");
    canvas.width = full.width;
    canvas.height = full.height;
    canvas.getContext("2d")!.putImageData(full, 0, 0);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/png")
    );
    downloadBlob(blob, `${nameStem}-${mode}.png`);
  };

  return (
    <ToolPage wide>
      {bmp && (
        <ToolActions>
          <Button variant="ghost" icon={X} onClick={() => setBmp(null)}>
            Remove image
          </Button>
        </ToolActions>
      )}

      <section className="card p-4">
        <Field label="Palette (hex colors)" hint="Separate with spaces or commas">
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              mono
              value={paletteText}
              onChange={(e) => setPaletteText(e.target.value)}
            />
          )}
        </Field>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <tbody>
              {VISION_MODES.map((m) => (
                <tr key={m.id}>
                  <th scope="row" className="w-44 py-1 pr-3 text-left align-middle">
                    <span className="block font-black">{m.label}</span>
                    <span className="block font-normal text-secondary">{m.share}</span>
                  </th>
                  {swatches.map((rgb, idx) => {
                    const out = m.id === "normal" ? rgb : simulateCvdPixel(m.id, rgb[0], rgb[1], rgb[2]);
                    const hex = rgbTupleToHex(out);
                    return (
                      <td key={idx} className="p-0.5">
                        <div
                          className="flex h-10 min-w-12 items-end justify-center rounded-[4px] border border-border pb-0.5 font-mono text-[9px] font-bold"
                          style={{
                            background: hex,
                            color: 0.299 * out[0] + 0.587 * out[1] + 0.114 * out[2] > 140 ? "#111" : "#fff",
                          }}
                        >
                          {hex}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {previewData ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {VISION_MODES.map((m) => (
            <figure key={m.id} className="card flex flex-col gap-2 p-3">
              <CvdCanvas img={previewData} mode={m.id} />
              <figcaption className="flex items-center gap-2">
                <span className="text-sm font-black">{m.label}</span>
                {m.id !== "normal" && (
                  <Button
                    size="xs"
                    variant="ghost"
                    icon={Download}
                    className="ml-auto"
                    onClick={() => void exportMode(m.id as CvdType)}
                  >
                    PNG
                  </Button>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <FileDropZone
          onFiles={openFiles}
          accept="image/*"
          title="Drop an image or screenshot"
          hint="See your design the way people with color blindness do."
          icon={ImageIcon}
        />
      )}
    </ToolPage>
  );
}
