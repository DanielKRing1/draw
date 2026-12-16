import type { LineRanker } from "../interfaces";
import type { ImageFrame, LineDrawing } from "../../domain/models";
/** Service: rank once per request, then retain a nested prefix by ink budget. */
export class LineSelectionService {
  constructor(private readonly ranker: LineRanker) {}
  async select(
    drawing: LineDrawing,
    source: ImageFrame,
    detail: number,
  ): Promise<number[]> {
    const scores = await this.ranker.rank(drawing, source);
    if (
      scores.length !== drawing.contours.length ||
      scores.some((n) => !Number.isFinite(n))
    )
      throw Error("Invalid line ranking");
    const ranked = drawing.contours
      .map((_, i) => i)
      .sort((a, b) => scores[b]! - scores[a]! || a - b);
    const total = drawing.contours.reduce(
      (n, line) => n + line.pixels.length,
      0,
    );
    const target =
      total * (0.08 + (0.92 * Math.max(0, Math.min(100, detail))) / 100);
    const selected: number[] = [];
    let used = 0;
    for (const index of ranked) {
      if (used >= target) break;
      selected.push(index);
      used += drawing.contours[index]!.pixels.length;
    }
    return selected;
  }
}
