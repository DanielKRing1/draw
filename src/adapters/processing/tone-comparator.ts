import type { DrawingComparator } from "../../application/interfaces";
import type { ComparisonRequest, ImageFrame } from "../../domain/models";
export class ToneComparator implements DrawingComparator {
  compare({ reference, drawing }: ComparisonRequest) {
    const dark = (f: ImageFrame) => {
      let n = 0;
      for (let i = 0; i < f.pixels.length; i += 4)
        if (
          0.2126 * f.pixels[i]! +
            0.7152 * f.pixels[i + 1]! +
            0.0722 * f.pixels[i + 2]! <
          128
        )
          n++;
      return (100 * n) / (f.width * f.height);
    };
    const a = dark(reference),
      b = dark(drawing);
    return {
      referenceAspect: reference.width / reference.height,
      drawingAspect: drawing.width / drawing.height,
      referenceDarkPercent: a,
      drawingDarkPercent: b,
      explanation: `Dark areas cover ${a.toFixed(0)}% of the reference and ${b.toFixed(0)}% of your drawing. This describes overall tone coverage, not drawing quality. Paper lighting and crop affect this comparison.`,
    };
  }
}
