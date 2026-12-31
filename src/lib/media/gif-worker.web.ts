import { createWorkerClient } from "@/lib/workers/client";

export const gifWorker = createWorkerClient(
  () => new Worker(new URL("./gif.worker.web.ts", import.meta.url), { type: "module", name: "gif" }),
);
