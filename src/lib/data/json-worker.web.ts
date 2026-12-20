import { createWorkerClient } from "@/lib/workers/client";

export const jsonWorker = createWorkerClient(
  () => new Worker(new URL("./json.worker.web.ts", import.meta.url), { type: "module", name: "json" })
);
