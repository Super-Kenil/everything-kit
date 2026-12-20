import { exposeWorker } from "@/lib/workers/expose";
import { computeDiff } from "./diff";

exposeWorker({
  diff: (args: { a: string; b: string; json: boolean; opts: Parameters<typeof computeDiff>[3] }) =>
    computeDiff(args.a, args.b, args.json, args.opts),
});
