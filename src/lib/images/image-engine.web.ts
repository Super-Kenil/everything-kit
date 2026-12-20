import { createWorkerClient, type WorkerCallOptions } from "@/lib/workers/client";
import { isWithTransfer } from "@/lib/workers/transfer";

function canUseImageWorker(): boolean {
  return (
    typeof Worker !== "undefined" &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof OffscreenCanvas.prototype.convertToBlob === "function" &&
    typeof createImageBitmap === "function"
  );
}

const workerClient = createWorkerClient(
  () => new Worker(new URL("./image.worker.web.ts", import.meta.url), { type: "module", name: "image" })
);

let fallbackOpsPromise: Promise<typeof import("./image-ops").imageOps> | null = null;

export const imageEngine = {
  get offMainThread() {
    return canUseImageWorker();
  },

  async call<T = unknown>(method: string, args: unknown, opts: WorkerCallOptions = {}): Promise<T> {
    if (canUseImageWorker()) {
      return workerClient.call<T>(method, args, opts);
    }
    fallbackOpsPromise ??= import("./image-ops").then((m) => m.imageOps);
    const ops = await fallbackOpsPromise;
    await new Promise((r) => setTimeout(r, 0));
    const fn = (ops as unknown as Record<string, (a: any, ctx: any) => unknown>)[method];
    const result = await fn(args, {
      progress: (done: number, total: number, label?: string) => opts.onProgress?.({ done, total, label }),
      get cancelled() {
        return Boolean(opts.signal?.aborted);
      },
      check() {
        if (opts.signal?.aborted) throw new DOMException("Operation cancelled", "AbortError");
      },
    });
    return (isWithTransfer(result) ? result.value : result) as T;
  },

  terminate() {
    workerClient.terminate();
  },
};
