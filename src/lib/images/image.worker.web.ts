import { exposeWorker } from "@/lib/workers/expose";
import { imageOps } from "./image-ops";

exposeWorker(imageOps as unknown as Record<string, (args: any, ctx: any) => unknown>);
