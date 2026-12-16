import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import loaderUrl from "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import type {
  ImageInterpreter,
  ModelResourceStore,
} from "../../application/interfaces";
import type { Interpretation, ReductionRequest } from "../../domain/models";
import { cacheKey, effectiveRequest } from "../../domain/modes";
import { lineMethods } from "../../domain/line-methods";
import resource from "./anime2sketch-resource.json";
import { sketchInput, sketchOutput, SKETCH_SIDE } from "./anime2sketch-images";

/** ML adapter executed only in the processing worker; receives verified model storage through a contract. */
export class Anime2SketchInterpreter implements ImageInterpreter {
  readonly id = "anime2sketch-improved";
  readonly version = `${resource.sha256.slice(0, 16)}-resize1`;
  constructor(private models: ModelResourceStore) {}
  async reduce(
    input: ReductionRequest,
    signal: AbortSignal,
  ): Promise<Interpretation> {
    const request = effectiveRequest(input);
    const bytes = await this.models.read(resource, signal);
    signal.throwIfAborted();
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = {
      wasm: new URL(wasmUrl, self.location.href).href,
      mjs: new URL(loaderUrl, self.location.href).href,
    };
    const session = await ort.InferenceSession.create(bytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    try {
      signal.throwIfAborted();
      const outputs = await session.run({
        image: new ort.Tensor("float32", sketchInput(request.frame), [
          1,
          3,
          SKETCH_SIDE,
          SKETCH_SIDE,
        ]),
      });
      signal.throwIfAborted();
      const prediction = outputs.sketch?.data;
      if (!(prediction instanceof Float32Array))
        throw Error("Unexpected sketch output");
      return {
        key: cacheKey(request, this.id, this.version),
        sourceId: request.sourceId,
        mode: request.mode,
        implementation: this.id,
        version: this.version,
        lineMethod: request.lineMethod,
        frame: sketchOutput(prediction, request.frame),
        guides: [],
        explanation: lineMethods.anime2sketch.description,
        effectiveDetail: "Anime2Sketch · improved model · 512 × 512 analysis",
      };
    } finally {
      await session.release();
    }
  }
  dispose() {
    /* The owning worker is terminated on cancellation; sessions release after each run. */
  }
}
