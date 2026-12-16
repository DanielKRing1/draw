import type { LineRanker } from "../../application/interfaces";
import { LineSelectionService } from "../../application/services/line-selection-service";
import type {
  Interpretation,
  ReductionRequest,
  LineMethod,
} from "../../domain/models";
import { cacheKey, effectiveRequest } from "../../domain/modes";
import { lineMethods } from "../../domain/line-methods";
import { ENGINE_ID, ENGINE_VERSION } from "./algorithms";
import { extractLines, renderLines } from "./line-geometry";
import { StrongEdgeRanker } from "./line-rankers";

export function geometricRanker(_method: LineMethod): LineRanker {
  return new StrongEdgeRanker();
}
/** Line processing component: same request/result contract and cache identity as every image mode. */
export async function interpretLines(
  input: ReductionRequest,
  ranker: LineRanker,
): Promise<Interpretation> {
  const request = effectiveRequest(input);
  const drawing = extractLines(request.frame);
  const selected = await new LineSelectionService(ranker).select(
    drawing,
    request.frame,
    request.detail ?? 40,
  );
  const method = request.lineMethod ?? "strength";
  const shown = selected.reduce(
    (sum, i) => sum + drawing.contours[i]!.pixels.length,
    0,
  );
  const total = drawing.contours.reduce(
    (sum, line) => sum + line.pixels.length,
    0,
  );
  return {
    key: cacheKey(request, ENGINE_ID, ENGINE_VERSION),
    sourceId: request.sourceId,
    mode: request.mode,
    implementation: ENGINE_ID,
    version: ENGINE_VERSION,
    detail: request.detail,
    lineMethod: method,
    frame: renderLines(drawing, selected, request.frame),
    guides: [],
    explanation: lineMethods[method].description,
    effectiveDetail: total
      ? `${lineMethods[method].label} · ${Math.round((shown / total) * 100)}% of filtered line pixels`
      : "No clear lines detected",
  };
}
