import type { LineRanker } from "../../application/interfaces";
import type { LineDrawing } from "../../domain/models";

/** Concrete implementation: rank contours by mean measured edge strength. */
export class StrongEdgeRanker implements LineRanker {
  async rank(drawing: LineDrawing) {
    return Float32Array.from(
      drawing.contours,
      (line) =>
        line.pixels.reduce((s, p) => s + drawing.strength[p]!, 0) /
        line.pixels.length,
    );
  }
}
