import type {
  ForegroundExtractor,
  ImageInterpreter,
  ProcessingCache,
} from "../interfaces";
import type { ReductionRequest } from "../../domain/models";
import { applyForegroundMask } from "../../domain/foreground";
import { cacheKey } from "../../domain/modes";
/** Concrete interpreter decorator: optional cutout -> shared mode engine. */
export class PreparedImageInterpreter implements ImageInterpreter {
  readonly id: string;
  readonly version: string;
  constructor(
    private engine: ImageInterpreter,
    private foreground: ForegroundExtractor,
    private cache: ProcessingCache,
  ) {
    this.id = engine.id;
    this.version = `${engine.version}+${foreground.id}@${foreground.version}`;
  }
  async reduce(request: ReductionRequest, signal: AbortSignal) {
    let frame = request.frame;
    if (request.removeBackground) {
      const key = JSON.stringify([
        "foreground",
        request.sourceId,
        this.foreground.id,
        this.foreground.version,
      ]);
      let mask = null;
      try {
        mask = await this.cache.getMask(key);
      } catch {
        /* Cache unavailability must not disable processing. */
      }
      signal.throwIfAborted();
      if (!mask) {
        mask = await this.foreground.extract(frame, signal);
        signal.throwIfAborted();
        try {
          await this.cache.putMask(key, mask);
        } catch {
          /* The main result cache reports storage failure separately. */
        }
      }
      signal.throwIfAborted();
      frame = applyForegroundMask(frame, mask);
    }
    const result = await this.engine.reduce({ ...request, frame }, signal);
    signal.throwIfAborted();
    return {
      ...result,
      key: cacheKey(request, this.id, this.version),
      ...(result.layerSelectionKey
        ? {
            layerSelectionKey: cacheKey(
              { ...request, palette: "grayscale" },
              this.id,
              this.version,
            ),
          }
        : {}),
      implementation: this.id,
      version: this.version,
      explanation: request.removeBackground
        ? `${result.explanation} Background removed using an estimated foreground mask; inspect edges and missing areas.`
        : result.explanation,
    };
  }
  dispose() {
    this.engine.dispose();
  }
}
