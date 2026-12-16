import type {
  ImageFrame,
  Interpretation,
  ReductionRequest,
  VisualGuide,
} from "../../domain/models";
import { cacheKey, effectiveRequest, modeById } from "../../domain/modes";
import { colorMasses, softenedThumbnail } from "./color-masses";
import { reduceToneLayers } from "./tone-layers";
import { buildLayers } from "./image-layers";
import { perspectiveGuides } from "./perspective";
export const ENGINE_ID = "local-vision",
  ENGINE_VERSION = "15";
const gray = (p: Uint8ClampedArray, i: number) =>
  0.2126 * p[i]! + 0.7152 * p[i + 1]! + 0.0722 * p[i + 2]!;
interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
  depth: number;
  color: number[];
  error: number;
}
/** Concrete processing implementation. Helpers belong to this deterministic raster interpreter. */
export function interpret(input: ReductionRequest): Interpretation {
  const r = effectiveRequest(input),
    { width: w, height: h, pixels: p } = r.frame,
    detail = r.detail ?? 0;
  if (r.mode === "tones") {
    const result = reduceToneLayers(r.frame, detail, r.palette ?? "grayscale");
    return {
      ...result,
      key: cacheKey(r, ENGINE_ID, ENGINE_VERSION),
      layerSelectionKey: cacheKey(
        { ...r, palette: "grayscale" },
        ENGINE_ID,
        ENGINE_VERSION,
      ),
      sourceId: r.sourceId,
      mode: r.mode,
      implementation: ENGINE_ID,
      version: ENGINE_VERSION,
      detail,
      palette: r.palette,
      guides: [],
      explanation: modeById(r.mode).description,
      effectiveDetail: `${result.layers.palette.length} tone layers`,
    };
  }
  const out = new Uint8ClampedArray(p.length);
  out.fill(255);
  const guides: VisualGuide[] = [];
  let effectiveDetail = "",
    explanation = modeById(r.mode).description;
  const paint = (x: number, y: number, color: readonly number[]) => {
    const i = (y * w + x) * 4;
    out[i] = color[0]!;
    out[i + 1] = color[1]!;
    out[i + 2] = color[2]!;
    out[i + 3] = p[i + 3]!;
  };
  const block = (c: Cell) => {
    for (let y = c.y; y < c.y + c.h; y++)
      for (let x = c.x; x < c.x + c.w; x++) paint(x, y, c.color);
  };
  const cell = (
    x: number,
    y: number,
    cw: number,
    ch: number,
    depth: number,
  ): Cell => {
    const sum = [0, 0, 0];
    let square = 0,
      n = 0;
    const stride = Math.max(1, Math.floor(Math.min(cw, ch) / 20));
    for (let yy = y; yy < y + ch; yy += stride)
      for (let xx = x; xx < x + cw; xx += stride) {
        const i = (yy * w + xx) * 4;
        const alpha = p[i + 3]! / 255;
        for (let k = 0; k < 3; k++) sum[k] = sum[k]! + p[i + k]! * alpha;
        const v = gray(p, i);
        square += v * v * alpha;
        n += alpha;
      }
    const color = sum.map((v) => v / Math.max(n, 1e-8)),
      mean = 0.2126 * color[0]! + 0.7152 * color[1]! + 0.0722 * color[2]!;
    return {
      x,
      y,
      w: cw,
      h: ch,
      depth,
      color,
      error: Math.max(0, square / Math.max(n, 1e-8) - mean * mean) * cw * ch,
    };
  };
  const split = (c: Cell) => {
    const a = Math.floor(c.w / 2),
      b = Math.floor(c.h / 2);
    return [
      cell(c.x, c.y, a, b, c.depth + 1),
      cell(c.x + a, c.y, c.w - a, b, c.depth + 1),
      cell(c.x, c.y + b, a, c.h - b, c.depth + 1),
      cell(c.x + a, c.y + b, c.w - a, c.h - b, c.depth + 1),
    ];
  };
  if (r.mode === "shapes") {
    out.set(colorMasses(r.frame, detail, r.preserveInk));
  } else if (r.mode === "perspective") {
    out.set(p);
    const detected = perspectiveGuides(r.frame, r.guides);
    guides.push(...detected.guides);
    explanation = detected.explanation;
    effectiveDetail = detected.effectiveDetail;
  } else if (r.mode === "budget") {
    const cells = [cell(0, 0, w, h, 0)];
    while (cells.length + 3 <= detail) {
      let index = -1,
        best = 0;
      cells.forEach((c, i) => {
        if (c.w > 1 && c.h > 1 && c.error > best) {
          best = c.error;
          index = i;
        }
      });
      if (index < 0) break;
      cells.splice(index, 1, ...split(cells[index]!));
    }
    cells.forEach(block);
    effectiveDetail = `${cells.length} rectangles`;
  } else if (r.mode === "thumbnail") {
    out.set(softenedThumbnail(r.frame, detail));
    effectiveDetail = `${detail} samples across`;
  } else if (r.mode === "values" || r.mode === "grayscale") {
    // Fixed bands for visibility filtering; adjustable bands rebuild the entire image.
    const toneCount = r.mode === "grayscale" ? detail : 9;
    for (let i = 0; i < p.length; i += 4) {
      const v = Math.round(
        (Math.round((gray(p, i) / 255) * (toneCount - 1)) * 255) /
          (toneCount - 1),
      );
      out[i] = out[i + 1] = out[i + 2] = v;
      out[i + 3] = p[i + 3]!;
    }
    if (r.mode === "grayscale") effectiveDetail = `${toneCount} gray shades`;
  } else if (r.mode === "edges") {
    throw Error("Line modes require the line interpretation component");
  } else if (r.mode === "negative") {
    // The shared preparation service supplies alpha; this view makes surrounding space visible.
    for (let i = 0; i < p.length; i += 4) {
      const alpha = p[i + 3]! / 255;
      for (let k = 0; k < 3; k++)
        out[i + k] =
          [74, 105, 94][k]! * (1 - alpha) + [250, 248, 241][k]! * alpha;
    }
    effectiveDetail = "Automatic subject silhouette";
  } else {
    for (let i = 0; i < p.length; i += 4)
      for (let k = 0; k < 3; k++) out[i + k] = p[i + k]! * 0.35 + 255 * 0.65;
    const pts = r.guides;
    if (r.mode === "gesture") {
      const bones = [
        [0, 1],
        [0, 2],
        [2, 4],
        [1, 3],
        [3, 5],
        [0, 6],
        [1, 7],
        [6, 7],
        [6, 8],
        [8, 10],
        [7, 9],
        [9, 11],
      ];
      bones.forEach(([a, b], i) => {
        if (pts[a!] && pts[b!])
          guides.push({
            id: `bone-${i}`,
            kind: "line",
            points: [pts[a!]!, pts[b!]!],
            color: "#bd5635",
          });
      });
      effectiveDetail = `${pts.length}/12 joints placed`;
    }
    if (!pts.length)
      explanation += " Place guides on the interpretation below to begin.";
  }
  const frame: ImageFrame = { width: w, height: h, pixels: out };
  const layers = modeById(r.mode).layers ? buildLayers(frame) : undefined;
  if (r.mode === "shapes")
    effectiveDetail = `${layers!.palette.length} color layers`;
  if (r.mode === "values")
    effectiveDetail = `${layers!.palette.length} tone layers`;
  return {
    key: cacheKey(r, ENGINE_ID, ENGINE_VERSION),
    sourceId: r.sourceId,
    mode: r.mode,
    implementation: ENGINE_ID,
    version: ENGINE_VERSION,
    ...(r.detail === undefined ? {} : { detail: r.detail }),
    frame,
    guides,
    explanation,
    effectiveDetail,
    ...(layers ? { layers } : {}),
  };
}
