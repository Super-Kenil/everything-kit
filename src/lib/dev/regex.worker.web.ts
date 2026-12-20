import { exposeWorker } from "@/lib/workers/expose";
import { runRegex } from "./regex";

exposeWorker({
  run: (args: { pattern: string; flags: string; input: string; replacement?: string; maxMatches?: number }) =>
    runRegex(args.pattern, args.flags, args.input, { replacement: args.replacement, maxMatches: args.maxMatches }),
});
