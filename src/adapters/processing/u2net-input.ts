import type { ForegroundMask, ImageFrame } from "../../domain/models";
export const MODEL_SIDE = 320;
/** Adapter helpers: U2Net RGB/ImageNet normalization and bilinear alpha reconstruction. */
export function foregroundTensor(frame: ImageFrame): Float32Array {
  const size = MODEL_SIDE,
    area = size * size,
    buffer = new Float32Array(area * 3),
    means = [0.485, 0.456, 0.406],
    std = [0.229, 0.224, 0.225];
  let max = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const sx = Math.max(
          0,
          Math.min(frame.width - 1, ((x + 0.5) * frame.width) / size - 0.5),
        ),
        sy = Math.max(
          0,
          Math.min(frame.height - 1, ((y + 0.5) * frame.height) / size - 0.5),
        ),
        x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        fx = sx - x0,
        fy = sy - y0;
      for (let c = 0; c < 3; c++) {
        const value =
          (frame.pixels[(y0 * frame.width + x0) * 4 + c]! * (1 - fx) +
            frame.pixels[
              (y0 * frame.width + Math.min(frame.width - 1, x0 + 1)) * 4 + c
            ]! *
              fx) *
            (1 - fy) +
          (frame.pixels[
            (Math.min(frame.height - 1, y0 + 1) * frame.width + x0) * 4 + c
          ]! *
            (1 - fx) +
            frame.pixels[
              (Math.min(frame.height - 1, y0 + 1) * frame.width +
                Math.min(frame.width - 1, x0 + 1)) *
                4 +
                c
            ]! *
              fx) *
            fy;
        buffer[c * area + y * size + x] = value;
        max = Math.max(max, value);
      }
    }
  for (let c = 0; c < 3; c++)
    for (let i = 0; i < area; i++)
      buffer[c * area + i] =
        (buffer[c * area + i]! / Math.max(1, max) - means[c]!) / std[c]!;
  return buffer;
}
export function foregroundMask(
  prediction: Float32Array,
  width: number,
  height: number,
): ForegroundMask {
  if (prediction.length !== MODEL_SIDE * MODEL_SIDE)
    throw Error("Unexpected foreground model output.");
  let min = Infinity,
    max = -Infinity;
  for (const p of prediction) {
    if (!Number.isFinite(p)) throw Error("Invalid foreground prediction.");
    min = Math.min(min, p);
    max = Math.max(max, p);
  }
  if (max - min < 1e-5)
    throw Error(
      "No distinct foreground found. Try another photo or switch off background cutout.",
    );
  const alpha = new Uint8ClampedArray(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = Math.max(
          0,
          Math.min(MODEL_SIDE - 1, ((x + 0.5) * MODEL_SIDE) / width - 0.5),
        ),
        sy = Math.max(
          0,
          Math.min(MODEL_SIDE - 1, ((y + 0.5) * MODEL_SIDE) / height - 0.5),
        ),
        x0 = Math.floor(sx),
        y0 = Math.floor(sy),
        fx = sx - x0,
        fy = sy - y0;
      const a = prediction[y0 * MODEL_SIDE + x0]!,
        b = prediction[y0 * MODEL_SIDE + Math.min(MODEL_SIDE - 1, x0 + 1)]!,
        c = prediction[Math.min(MODEL_SIDE - 1, y0 + 1) * MODEL_SIDE + x0]!,
        d =
          prediction[
            Math.min(MODEL_SIDE - 1, y0 + 1) * MODEL_SIDE +
              Math.min(MODEL_SIDE - 1, x0 + 1)
          ]!;
      const value =
        ((a * (1 - fx) + b * fx) * (1 - fy) +
          (c * (1 - fx) + d * fx) * fy -
          min) /
        (max - min);
      alpha[y * width + x] = value * 255;
    }
  return { width, height, alpha };
}
