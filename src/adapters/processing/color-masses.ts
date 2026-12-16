import type { ImageFrame } from "../../domain/models";
/** Smooth local colors, then cluster by color; boundaries follow the picture rather than a rectangle grid. */
export function colorMasses(
  frame: ImageFrame,
  count = 12,
  preserveInk = false,
): Uint8ClampedArray {
  const { width: w, height: h, pixels: p } = frame,
    radius = preserveInk ? 0 : 2,
    blur = new Float32Array(w * h * 3);
  // Alpha-weighted blur: removed background never contaminates the subject palette.
  const blurredAlpha = new Float32Array(w * h);
  for (const channel of [3, 0, 1, 2]) {
    const horizontal = new Float32Array(w * h);
    const value = (x: number, y: number) => {
      const i = (y * w + x) * 4;
      return channel === 3
        ? p[i + 3]! / 255
        : (p[i + channel]! * p[i + 3]!) / 255;
    };
    for (let y = 0; y < h; y++) {
      let sum = 0;
      for (let x = -radius; x <= radius; x++)
        sum += value(Math.max(0, Math.min(w - 1, x)), y);
      for (let x = 0; x < w; x++) {
        horizontal[y * w + x] = sum / (2 * radius + 1);
        sum -= value(Math.max(0, x - radius), y);
        sum += value(Math.min(w - 1, x + radius + 1), y);
      }
    }
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = -radius; y <= radius; y++)
        sum += horizontal[Math.max(0, Math.min(h - 1, y)) * w + x]!;
      for (let y = 0; y < h; y++) {
        const i = y * w + x,
          v = sum / (2 * radius + 1);
        if (channel === 3) blurredAlpha[i] = v;
        else
          blur[i * 3 + channel] =
            blurredAlpha[i]! > 1e-6 ? v / blurredAlpha[i]! : 0;
        sum -= horizontal[Math.max(0, y - radius) * w + x]!;
        sum += horizontal[Math.min(h - 1, y + radius + 1) * w + x]!;
      }
    }
  }
  const samples: number[][] = [];
  const stride = Math.max(1, Math.floor((w * h) / 2500));
  for (let i = 0; i < w * h; i += stride)
    if (p[i * 4 + 3]! >= 128)
      samples.push([blur[i * 3]!, blur[i * 3 + 1]!, blur[i * 3 + 2]!]);
  if (!samples.length) return new Uint8ClampedArray(p.length);
  const distance = (a: readonly number[], b: readonly number[]) =>
      a.reduce((sum, v, k) => sum + (v - b[k]!) ** 2, 0),
    centers = [samples[Math.floor(samples.length / 2)]!];
  while (centers.length < count) {
    let best = samples[0]!,
      largest = 0;
    for (const sample of samples) {
      const nearest = Math.min(...centers.map((c) => distance(sample, c)));
      if (nearest > largest) {
        largest = nearest;
        best = sample;
      }
    }
    if (largest < 1) break;
    centers.push([...best]);
  }
  const closest = (sample: readonly number[]) => {
    let index = 0,
      best = Infinity;
    centers.forEach((c, i) => {
      const d = distance(c, sample);
      if (d < best) {
        best = d;
        index = i;
      }
    });
    return index;
  };
  for (let step = 0; step < 7; step++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const sample of samples) {
      const sum = sums[closest(sample)]!;
      for (let k = 0; k < 3; k++) sum[k] = sum[k]! + sample[k]!;
      sum[3] = sum[3]! + 1;
    }
    sums.forEach((sum, i) => {
      if (sum[3]) centers[i] = sum.slice(0, 3).map((v) => v / sum[3]!);
    });
  }
  const out = new Uint8ClampedArray(p.length);
  for (let i = 0; i < w * h; i++) {
    if (p[i * 4 + 3] === 0) continue;
    const color =
      centers[closest([blur[i * 3]!, blur[i * 3 + 1]!, blur[i * 3 + 2]!])]!;
    out.set([...color, p[i * 4 + 3]!], i * 4);
  }
  return out;
}
/** Bilinear interpolation of coarse averages gives a soft composition view, not hard pixel tiles. */
export function softenedThumbnail(
  frame: ImageFrame,
  across: number,
): Uint8ClampedArray {
  const { width: w, height: h, pixels: p } = frame,
    nx = Math.min(w, across),
    ny = Math.max(1, Math.round((h / w) * nx)),
    small = new Float32Array(nx * ny * 3),
    out = new Uint8ClampedArray(p.length);
  for (let y = 0; y < ny; y++)
    for (let x = 0; x < nx; x++) {
      let n = 0;
      for (
        let yy = Math.floor((y * h) / ny);
        yy < Math.floor(((y + 1) * h) / ny);
        yy++
      )
        for (
          let xx = Math.floor((x * w) / nx);
          xx < Math.floor(((x + 1) * w) / nx);
          xx++
        ) {
          n++;
          for (let k = 0; k < 3; k++)
            small[(y * nx + x) * 3 + k] =
              small[(y * nx + x) * 3 + k]! + p[(yy * w + xx) * 4 + k]!;
        }
      for (let k = 0; k < 3; k++)
        small[(y * nx + x) * 3 + k] = small[(y * nx + x) * 3 + k]! / n;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const sx = Math.max(0, Math.min(nx - 1, ((x + 0.5) * nx) / w - 0.5)),
        sy = Math.max(0, Math.min(ny - 1, ((y + 0.5) * ny) / h - 0.5)),
        x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        fx = sx - x0,
        fy = sy - y0;
      for (let k = 0; k < 3; k++) {
        const a = small[(y0 * nx + x0) * 3 + k]!,
          b = small[(y0 * nx + Math.min(nx - 1, x0 + 1)) * 3 + k]!,
          c = small[(Math.min(ny - 1, y0 + 1) * nx + x0) * 3 + k]!,
          d =
            small[
              (Math.min(ny - 1, y0 + 1) * nx + Math.min(nx - 1, x0 + 1)) * 3 + k
            ]!;
        out[(y * w + x) * 4 + k] =
          (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
      }
      out[(y * w + x) * 4 + 3] = 255;
    }
  return out;
}
