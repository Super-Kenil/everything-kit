"use client";

import { createWorkerClient } from "@/lib/workers/client";

export const csvWorker = createWorkerClient(
  () => new Worker(new URL("./csv.worker.web.ts", import.meta.url), { type: "module" }),
);
