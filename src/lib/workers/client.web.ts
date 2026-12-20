export interface WorkerProgress {
  done: number;
  total: number;
  label?: string;
}

export interface WorkerCallOptions {
  signal?: AbortSignal;
  onProgress?: (p: WorkerProgress) => void;
  timeoutMs?: number;
  transfer?: Transferable[];
  hardCancel?: boolean;
}

export class WorkerRemoteError extends Error {
  code?: string;
  constructor(message: string, code?: string, name = "WorkerCallError") {
    super(message);
    this.name = name || "Error";
    if (code) this.code = code;
  }
}

export function isAbortError(error: unknown): boolean {
  return (error as { name?: string } | null)?.name === "AbortError";
}

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  onProgress?: (p: WorkerProgress) => void;
}

export interface WorkerClient {
  call<T = unknown>(method: string, args: unknown, opts?: WorkerCallOptions, transfer?: Transferable[]): Promise<T>;
  warm(): void;
  terminate(reason?: Error): void;
}

export function createWorkerClient(factory: () => Worker): WorkerClient {
  let worker: Worker | null = null;
  let seq = 1;
  const pending = new Map<number, PendingJob>();

  const rejectAll = (reason: Error) => {
    for (const job of pending.values()) job.reject(reason);
    pending.clear();
  };

  const terminate = (reason: Error = new DOMException("Operation cancelled", "AbortError")) => {
    worker?.terminate();
    worker = null;
    rejectAll(reason);
  };

  const ensureWorker = () => {
    if (worker) return worker;
    const instance = factory();
    instance.addEventListener("message", (event: MessageEvent) => {
      const msg = event.data as
        | { type: "progress"; id: number; progress: WorkerProgress }
        | { type: "result"; id: number; value: unknown }
        | { type: "error"; id: number; error: { name?: string; message?: string; code?: string } };
      const job = pending.get(msg.id);
      if (!job) return;
      if (msg.type === "progress") {
        job.onProgress?.(msg.progress);
        return;
      }
      pending.delete(msg.id);
      if (msg.type === "result") {
        job.resolve(msg.value);
      } else {
        job.reject(new WorkerRemoteError(msg.error.message ?? "Worker error", msg.error.code, msg.error.name ?? "Error"));
      }
    });

    instance.addEventListener("error", (event: ErrorEvent) => {
      event.preventDefault();
      rejectAll(new WorkerRemoteError(event.message || "The background worker stopped unexpectedly.", "worker-crash"));
      instance.terminate();
      if (worker === instance) worker = null;
    });

    instance.addEventListener("messageerror", () => {
      rejectAll(new WorkerRemoteError("Data could not be transferred to the background worker.", "transfer"));
    });

    worker = instance;
    return instance;
  };

  return {
    call<T = unknown>(
      method: string,
      args: unknown,
      opts: WorkerCallOptions = {},
      transfer?: Transferable[]
    ): Promise<T> {
      if (opts.signal?.aborted) {
        return Promise.reject(new DOMException("Operation cancelled", "AbortError"));
      }
      const instance = ensureWorker();
      const id = seq++;

      return new Promise<T>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;

        const cleanup = () => {
          if (timer !== undefined) clearTimeout(timer);
          opts.signal?.removeEventListener("abort", onAbort);
        };

        const onAbort = () => {
          cleanup();
          if (opts.hardCancel) {
            pending.delete(id);
            terminate();
          } else {
            instance.postMessage({ type: "cancel", id });
          }
          pending.delete(id);
          reject(new DOMException("Operation cancelled", "AbortError"));
        };

        pending.set(id, {
          resolve: (value) => {
            cleanup();
            resolve(value as T);
          },
          reject: (err) => {
            cleanup();
            reject(err);
          },
          onProgress: opts.onProgress,
        });

        opts.signal?.addEventListener("abort", onAbort, { once: true });

        if (opts.timeoutMs) {
          timer = setTimeout(() => {
            pending.delete(id);
            const timeoutErr = new WorkerRemoteError("The operation took too long and was stopped.", "timeout");
            terminate(timeoutErr);
            reject(timeoutErr);
          }, opts.timeoutMs);
        }

        try {
          instance.postMessage({ type: "call", id, method, args }, opts.transfer ?? transfer ?? []);
        } catch (err) {
          pending.delete(id);
          cleanup();
          reject(err);
        }
      });
    },
    warm() {
      if (typeof Worker !== "undefined") ensureWorker();
    },
    terminate() {
      terminate();
    },
  };
}
