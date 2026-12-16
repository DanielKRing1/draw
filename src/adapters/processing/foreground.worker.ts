import * as ort from "onnxruntime-web/wasm";
import wasmUrl from "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import loaderUrl from "../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import modelUrl from "../../assets/u2netp.onnx?url";
import type { ImageFrame } from "../../domain/models";
import { foregroundTensor, foregroundMask, MODEL_SIDE } from "./u2net-input";
self.onmessage = async (event: MessageEvent<ImageFrame>) => {
  let session: ort.InferenceSession | undefined;
  try {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    ort.env.wasm.wasmPaths = {
      wasm: new URL(wasmUrl, self.location.href).href,
      mjs: new URL(loaderUrl, self.location.href).href,
    };
    session = await ort.InferenceSession.create(modelUrl, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    const outputs = await session.run(
      {
        [session.inputNames[0]!]: new ort.Tensor(
          "float32",
          foregroundTensor(event.data),
          [1, 3, MODEL_SIDE, MODEL_SIDE],
        ),
      },
      [session.outputNames[0]!],
    );
    const output = outputs[session.outputNames[0]!]!.data;
    if (!(output instanceof Float32Array))
      throw Error("Unexpected mask format");
    const result = foregroundMask(output, event.data.width, event.data.height);
    self.postMessage({ result }, { transfer: [result.alpha.buffer] });
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error ? error.message : "Foreground extraction failed",
    });
  } finally {
    await session?.release();
  }
};
