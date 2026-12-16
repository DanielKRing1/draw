import type { ImageFrame } from "../../domain/models";
export const SKETCH_SIDE = 512;
/** Image conversion component owned by Anime2SketchInterpreter; white matte preserves cutout semantics. */
export function sketchInput(frame: ImageFrame): Float32Array {
  const source = new OffscreenCanvas(frame.width, frame.height);
  const ctx = source.getContext("2d")!;
  ctx.putImageData(
    new ImageData(frame.pixels.slice(), frame.width, frame.height),
    0,
    0,
  );
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, frame.width, frame.height);
  const resized = new OffscreenCanvas(SKETCH_SIDE, SKETCH_SIDE);
  const target = resized.getContext("2d")!;
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = "high";
  target.drawImage(source, 0, 0, SKETCH_SIDE, SKETCH_SIDE);
  const rgba = target.getImageData(0, 0, SKETCH_SIDE, SKETCH_SIDE).data;
  const area = SKETCH_SIDE * SKETCH_SIDE;
  const tensor = new Float32Array(area * 3);
  for (let p = 0; p < area; p++)
    for (let c = 0; c < 3; c++)
      tensor[c * area + p] = rgba[p * 4 + c]! / 127.5 - 1;
  return tensor;
}
export function sketchOutput(
  prediction: Float32Array,
  source: ImageFrame,
): ImageFrame {
  if (
    prediction.length !== SKETCH_SIDE * SKETCH_SIDE ||
    !prediction.every(Number.isFinite)
  )
    throw Error("Invalid sketch model output");
  const pixels = new Uint8ClampedArray(prediction.length * 4);
  for (let p = 0; p < prediction.length; p++) {
    const value = Math.max(
      0,
      Math.min(255, Math.floor((prediction[p]! + 1) * 127.5)),
    );
    pixels.set([value, value, value, 255], p * 4);
  }
  const small = new OffscreenCanvas(SKETCH_SIDE, SKETCH_SIDE);
  small
    .getContext("2d")!
    .putImageData(new ImageData(pixels, SKETCH_SIDE, SKETCH_SIDE), 0, 0);
  const full = new OffscreenCanvas(source.width, source.height);
  const context = full.getContext("2d")!;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(small, 0, 0, source.width, source.height);
  const restored = context.getImageData(0, 0, source.width, source.height).data;
  for (let i = 3; i < restored.length; i += 4) restored[i] = source.pixels[i]!;
  return { width: source.width, height: source.height, pixels: restored };
}
