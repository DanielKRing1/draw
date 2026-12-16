import type { ImageFrame, Point } from "./models";
/** Model: virtual view in source coordinates. Source pixels are never padded or resampled. */
export interface ViewBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function viewBounds(
  frame: ImageFrame,
  points: readonly Point[],
  expanded: boolean,
): ViewBounds {
  if (!expanded)
    return { x: 0, y: 0, width: frame.width, height: frame.height };
  const xs = [
      0,
      frame.width,
      ...points.filter((p) => Number.isFinite(p.x)).map((p) => p.x),
    ],
    ys = [
      0,
      frame.height,
      ...points.filter((p) => Number.isFinite(p.y)).map((p) => p.y),
    ];
  const padding = Math.max(frame.width, frame.height) * 0.15,
    x = Math.min(...xs) - padding,
    y = Math.min(...ys) - padding;
  return {
    x,
    y,
    width: Math.max(...xs) + padding - x,
    height: Math.max(...ys) + padding - y,
  };
}
