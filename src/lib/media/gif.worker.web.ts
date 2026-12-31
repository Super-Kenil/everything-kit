import { encodeGif } from "./gif";
import { exposeWorker } from "@/lib/workers/expose";
import { withTransfer } from "@/lib/workers/transfer";

exposeWorker({
  encode(
    args: {
      frames: ArrayBuffer[];
      width: number;
      height: number;
      delayMs: number;
      loop: boolean;
      colors: number;
    },
    ctx,
  ) {
    ctx.check();
    ctx.progress(0, 1, "Quantizing palette & encoding GIF…");
    const frames = args.frames.map((buf) => new Uint8ClampedArray(buf));
    const bytes = encodeGif({
      frames,
      width: args.width,
      height: args.height,
      delayMs: args.delayMs,
      loop: args.loop,
      colors: args.colors,
    });
    ctx.check();
    ctx.progress(1, 1, "GIF ready");
    return withTransfer(bytes, [bytes.buffer]);
  },
});
