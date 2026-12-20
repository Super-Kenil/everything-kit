import { isWithTransfer } from "./transfer";

export interface WorkerContext {
  progress: (done: number, total: number, label?: string) => void;
  readonly cancelled: boolean;
  check: () => void;
}

class WorkerAbortError extends Error {
  override name = "AbortError";
  constructor() {
    super("Operation cancelled");
  }
}

export const yieldToEventLoop = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

type WorkerHandler = (args: never, ctx: WorkerContext) => unknown | Promise<unknown>;

interface WorkerScope {
  addEventListener: (type: "message", listener: (e: MessageEvent) => void) => void;
  postMessage: (message: unknown, transfer?: Transferable[]) => void;
}

export function exposeWorker(handlers: Record<string, (args: any, ctx: WorkerContext) => unknown>) {
  const scope = self as unknown as WorkerScope;
  const cancelledIds = new Set<number>();

  scope.addEventListener("message", async (event: MessageEvent) => {
    const data = event.data as { type?: string; id: number; method: string; args: unknown };
    if (data.type === "cancel") {
      cancelledIds.add(data.id);
      return;
    }

    const { id, method, args } = data;
    let lastProgressAt = 0;

    try {
      const fn = handlers[method] as WorkerHandler | undefined;
      if (!fn) throw new Error(`Unknown worker method: ${method}`);

      const ctx: WorkerContext = {
        progress(done, total, label) {
          const now = performance.now();
          if (done < total && now - lastProgressAt < 50) return;
          lastProgressAt = now;
          scope.postMessage({ type: "progress", id, progress: { done, total, label } });
        },
        get cancelled() {
          return cancelledIds.has(id);
        },
        check() {
          if (cancelledIds.has(id)) throw new WorkerAbortError();
        },
      };

      const result = await fn(args as never, ctx);
      if (isWithTransfer(result)) {
        scope.postMessage({ type: "result", id, value: result.value }, result.transfer);
      } else {
        scope.postMessage({ type: "result", id, value: result });
      }
    } catch (err) {
      const e = err as { name?: string; message?: string; code?: string } | undefined;
      scope.postMessage({
        type: "error",
        id,
        error: {
          name: e?.name ?? "Error",
          message: e?.message ?? String(err),
          code: e?.code,
        },
      });
    } finally {
      cancelledIds.delete(id);
    }
  });
}
