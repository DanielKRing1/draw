import type { ImageInterpreter } from "../../application/interfaces";
import type { Interpretation, ReductionRequest } from "../../domain/models";
import { ENGINE_ID, ENGINE_VERSION } from "./algorithms";
export class WorkerImageInterpreter implements ImageInterpreter {
  readonly id = ENGINE_ID;
  readonly version = ENGINE_VERSION;
  private stop: (() => void) | null = null;
  reduce(
    request: ReductionRequest,
    signal: AbortSignal,
  ): Promise<Interpretation> {
    signal.throwIfAborted();
    this.stop?.();
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL("./processing.worker.ts", import.meta.url),
        { type: "module" },
      );
      const clean = () => {
        worker.terminate();
        signal.removeEventListener("abort", abort);
        this.stop = null;
      };
      const abort = () => {
        clean();
        reject(new DOMException("Superseded", "AbortError"));
      };
      this.stop = abort;
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = (
        event: MessageEvent<{ result?: Interpretation; error?: string }>,
      ) => {
        clean();
        if (event.data.result) resolve(event.data.result);
        else reject(Error(event.data.error ?? "Processing failed"));
      };
      worker.onerror = () => {
        clean();
        reject(Error("Image processing could not run."));
      };
      worker.postMessage(request);
    });
  }
  dispose() {
    this.stop?.();
  }
}
