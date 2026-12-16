import type { ForegroundExtractor } from "../../application/interfaces";
import type { ForegroundMask, ImageFrame } from "../../domain/models";
export class WorkerForegroundExtractor implements ForegroundExtractor {
  readonly id = "u2netp";
  readonly version = "309c8469-input1";
  extract(frame: ImageFrame, signal: AbortSignal): Promise<ForegroundMask> {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
      const worker = new Worker(
        new URL("./foreground.worker.ts", import.meta.url),
        { type: "module" },
      );
      const clean = () => {
        worker.terminate();
        signal.removeEventListener("abort", abort);
      };
      const abort = () => {
        clean();
        reject(new DOMException("Superseded", "AbortError"));
      };
      signal.addEventListener("abort", abort, { once: true });
      worker.onmessage = (
        event: MessageEvent<{ result?: ForegroundMask; error?: string }>,
      ) => {
        clean();
        if (event.data.result) resolve(event.data.result);
        else reject(Error(event.data.error ?? "Background cutout failed."));
      };
      worker.onerror = () => {
        clean();
        reject(
          Error(
            "Background cutout could not run. Check that offline files are installed, or switch it off.",
          ),
        );
      };
      worker.postMessage(frame);
    });
  }
}
