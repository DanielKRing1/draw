import type { ImageFrame, Point, VisualGuide } from "../../domain/models";
/** Models internal to the local line-consensus implementation. */
export interface Segment {
  a: Point;
  b: Point;
  length: number;
  nx: number;
  ny: number;
  c: number;
}
export interface VanishingEstimate {
  point: Point;
  segments: Segment[];
}
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
/** Gradient-directed Hough voting, followed by contiguous segment extraction. */
export function detectSegments(frame: ImageFrame): Segment[] {
  const scale = Math.min(1, 360 / Math.max(frame.width, frame.height)),
    w = Math.round(frame.width * scale),
    h = Math.round(frame.height * scale);
  const gray = new Float32Array(w * h),
    smooth = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i =
        (Math.min(frame.height - 1, Math.floor(y / scale)) * frame.width +
          Math.min(frame.width - 1, Math.floor(x / scale))) *
        4;
      gray[y * w + x] =
        0.2126 * frame.pixels[i]! +
        0.7152 * frame.pixels[i + 1]! +
        0.0722 * frame.pixels[i + 2]!;
    }
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) sum += gray[(y + dy) * w + x + dx]!;
      smooth[y * w + x] = sum / 9;
    }
  const diagonal = Math.ceil(Math.hypot(w, h)),
    bins = diagonal * 2 + 1,
    acc = new Uint32Array(180 * bins),
    cos = Array.from({ length: 180 }, (_, a) => Math.cos((a * Math.PI) / 180)),
    sin = Array.from({ length: 180 }, (_, a) => Math.sin((a * Math.PI) / 180));
  const edges: { x: number; y: number; angle: number }[] = [];
  for (let y = 2; y < h - 2; y++)
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x,
        gx =
          smooth[i - w + 1]! +
          2 * smooth[i + 1]! +
          smooth[i + w + 1]! -
          smooth[i - w - 1]! -
          2 * smooth[i - 1]! -
          smooth[i + w - 1]!,
        gy =
          smooth[i + w - 1]! +
          2 * smooth[i + w]! +
          smooth[i + w + 1]! -
          smooth[i - w - 1]! -
          2 * smooth[i - w]! -
          smooth[i - w + 1]!;
      if (Math.hypot(gx, gy) < 65) continue;
      const angle =
        (Math.round((Math.atan2(gy, gx) * 180) / Math.PI) + 180) % 180;
      edges.push({ x, y, angle });
      for (let offset = -4; offset <= 4; offset++) {
        const a = (angle + offset + 180) % 180,
          rho = Math.round(x * cos[a]! + y * sin[a]!) + diagonal;
        acc[a * bins + rho] = acc[a * bins + rho]! + 1;
      }
    }
  const peaks: { angle: number; rho: number; votes: number }[] = [];
  const minimum = Math.max(18, Math.min(w, h) * 0.09);
  for (let a = 0; a < 180; a++)
    for (let rho = 0; rho < bins; rho++) {
      const votes = acc[a * bins + rho]!;
      if (votes >= minimum)
        peaks.push({ angle: a, rho: rho - diagonal, votes });
    }
  peaks.sort((a, b) => b.votes - a.votes);
  const selected: typeof peaks = [];
  for (const p of peaks) {
    if (
      selected.some(
        (q) => Math.abs(q.angle - p.angle) < 3 && Math.abs(q.rho - p.rho) < 6,
      )
    )
      continue;
    selected.push(p);
    if (selected.length >= 90) break;
  }
  const segments: Segment[] = [];
  for (const peak of selected) {
    const nx = cos[peak.angle]!,
      ny = sin[peak.angle]!,
      support = edges
        .filter((e) => {
          const diff = Math.abs(e.angle - peak.angle);
          return (
            Math.min(diff, 180 - diff) < 8 &&
            Math.abs(e.x * nx + e.y * ny - peak.rho) < 1.5
          );
        })
        .map((e) => -e.x * ny + e.y * nx)
        .sort((a, b) => a - b);
    if (!support.length) continue;
    let start = support[0]!,
      last = start;
    const add = () => {
      if (last - start < minimum) return;
      const a = {
          x: (nx * peak.rho - ny * start) / scale,
          y: (ny * peak.rho + nx * start) / scale,
        },
        b = {
          x: (nx * peak.rho - ny * last) / scale,
          y: (ny * peak.rho + nx * last) / scale,
        };
      const candidate = {
        a,
        b,
        length: distance(a, b),
        nx,
        ny,
        c: peak.rho / scale,
      };
      if (
        segments.some(
          (s) =>
            Math.abs(s.nx * nx + s.ny * ny) > 0.998 &&
            Math.abs(s.nx * a.x + s.ny * a.y - s.c) < 5 / scale &&
            Math.abs(s.nx * b.x + s.ny * b.y - s.c) < 5 / scale,
        )
      )
        return;
      segments.push(candidate);
    };
    for (const t of support.slice(1)) {
      if (t - last > 7) {
        add();
        start = t;
      }
      last = t;
    }
    add();
  }
  return segments.sort((a, b) => b.length - a.length).slice(0, 60);
}
function intersection(a: Segment, b: Segment): Point | null {
  const det = a.nx * b.ny - a.ny * b.nx;
  if (Math.abs(det) < 0.07) return null;
  return {
    x: (a.c * b.ny - a.ny * b.c) / det,
    y: (a.nx * b.c - a.c * b.nx) / det,
  };
}
function matches(s: Segment, p: Point) {
  const mid = { x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 };
  const d = distance(mid, p);
  return (
    d > s.length * 0.55 && Math.abs(s.nx * p.x + s.ny * p.y - s.c) / d < 0.022
  );
}
/** Pair hypotheses + consensus + least-squares refinement; no assumed camera calibration. */
export function estimateVanishingPoints(
  segments: Segment[],
  width: number,
  height: number,
): VanishingEstimate[] {
  let remaining = [...segments];
  const result: VanishingEstimate[] = [];
  for (let group = 0; group < 3; group++) {
    let best: VanishingEstimate | null = null,
      bestScore = 0;
    for (let i = 0; i < remaining.length; i++)
      for (let j = i + 1; j < remaining.length; j++) {
        const p = intersection(remaining[i]!, remaining[j]!);
        if (
          !p ||
          p.x < -6 * width ||
          p.x > 7 * width ||
          p.y < -6 * height ||
          p.y > 7 * height
        )
          continue;
        const support = remaining.filter((s) => matches(s, p));
        if (support.length < 4) continue;
        const spread = Math.max(
          ...support.map((s) =>
            Math.abs(s.nx * support[0]!.ny - s.ny * support[0]!.nx),
          ),
        );
        if (spread < 0.12) continue;
        const score = support.reduce((n, s) => n + s.length, 0);
        if (score > bestScore) {
          bestScore = score;
          best = { point: p, segments: support };
        }
      }
    if (!best) break;
    let aa = 0,
      ab = 0,
      bb = 0,
      ac = 0,
      bc = 0;
    for (const s of best.segments) {
      const weight = s.length;
      aa += weight * s.nx * s.nx;
      ab += weight * s.nx * s.ny;
      bb += weight * s.ny * s.ny;
      ac += weight * s.nx * s.c;
      bc += weight * s.ny * s.c;
    }
    const det = aa * bb - ab * ab;
    if (det > 1e-6) {
      const p = { x: (ac * bb - bc * ab) / det, y: (bc * aa - ac * ab) / det };
      const support = remaining.filter((s) => matches(s, p));
      if (
        support.length >= 4 &&
        p.x >= -6 * width &&
        p.x <= 7 * width &&
        p.y >= -6 * height &&
        p.y <= 7 * height
      )
        best = { point: p, segments: support };
    }
    if (
      result.some(
        (r) => distance(r.point, best!.point) < Math.min(width, height) * 0.12,
      )
    )
      break;
    result.push(best);
    const used = new Set(best.segments);
    remaining = remaining.filter((s) => !used.has(s));
  }
  return result;
}
export function perspectiveGuides(
  frame: ImageFrame,
  manual: readonly Point[],
): { guides: VisualGuide[]; explanation: string; effectiveDetail: string } {
  const segments = detectSegments(frame),
    estimates = manual.length
      ? manual.map((point) => ({
          point,
          segments: segments.filter((s) => matches(s, point)),
        }))
      : estimateVanishingPoints(segments, frame.width, frame.height);
  const guides: VisualGuide[] = [];
  const colors = ["#ffb65b", "#6edbd4", "#d8a5ff"];
  estimates.forEach((estimate, index) => {
    const color = colors[index % colors.length]!,
      point = estimate.point;
    guides.push({
      id: `vp-${index}`,
      kind: "point",
      points: [point],
      label: `${manual.length ? "Placed" : "Estimated"} VP ${index + 1}`,
      color,
    });
    for (const [j, s] of estimate.segments.entries()) {
      guides.push({
        id: `evidence-${index}-${j}`,
        kind: "line",
        points: [s.a, s.b],
        color,
      });
      guides.push({
        id: `extension-${index}-${j}`,
        kind: "line",
        points: [
          distance(s.a, point) > distance(s.b, point) ? s.a : s.b,
          point,
        ],
        color,
        dashed: true,
      });
    }
    if (manual.length && !estimate.segments.length)
      for (const x of [0, frame.width / 2, frame.width])
        for (const y of [0, frame.height])
          guides.push({
            id: `manual-${index}-${x}-${y}`,
            kind: "line",
            points: [{ x, y }, point],
            color,
            dashed: true,
          });
  });
  return {
    guides,
    effectiveDetail: estimates.length
      ? `${estimates.length} ${manual.length ? "placed" : "estimated"} vanishing point${estimates.length === 1 ? "" : "s"}`
      : "No reliable convergence found",
    explanation: manual.length
      ? "User-placed points. Solid lines are detected image edges; dashed lines extend them. These points do not establish a verified horizon."
      : estimates.length
        ? "Experimental estimates from groups of straight image edges. Solid lines show supporting edges; dashed lines extend toward each point. Different objects can have different vanishing points. No horizon is assumed."
        : "Not enough consistent converging edges to estimate a finite vanishing point. Try a room, street or building. Parallel lines may converge at infinity; organic subjects may have no useful straight-edge cues.",
  };
}
