import { interpretLines, geometricRanker } from "./line-interpreter";
import { effectiveRequest } from "../../domain/modes";
import { interpret } from "./algorithms";
import type { ReductionRequest } from "../../domain/models";
import { Anime2SketchInterpreter } from "./anime2sketch-interpreter";
import { VerifiedModelStore } from "../offline/verified-model-store";
self.onmessage = async (event: MessageEvent<ReductionRequest>) => {
  try {
    const request = effectiveRequest(event.data);
    const result =
      request.mode === "edges"
        ? request.lineMethod === "anime2sketch"
          ? await new Anime2SketchInterpreter(new VerifiedModelStore()).reduce(
              request,
              new AbortController().signal,
            )
          : await interpretLines(request, geometricRanker("strength"))
        : interpret(request);
    const transfer: Transferable[] = [result.frame.pixels.buffer];
    if (result.layers) {
      transfer.push(result.layers.membership.buffer);
      if (result.layers.outline) transfer.push(result.layers.outline.buffer);
    }
    self.postMessage({ result }, { transfer });
  } catch (error) {
    self.postMessage({
      error: error instanceof Error ? error.message : "Processing failed",
    });
  }
};
