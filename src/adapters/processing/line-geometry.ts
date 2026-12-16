import type { ImageFrame, LineDrawing, LineContour } from "../../domain/models";

/** Helpers owned by the line interpretation component. Work uses the existing bounded working frame, without another resampling step. */
export function extractLines(source: ImageFrame): LineDrawing {
  const { width, height, pixels } = source;
  const gray = new Float32Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4,
      alpha = pixels[p + 3]! / 255;
    gray[i] =
      alpha *
        (0.2126 * pixels[p]! +
          0.7152 * pixels[p + 1]! +
          0.0722 * pixels[p + 2]!) +
      (1 - alpha) * 255;
  }
  const fine = gradient(gaussian(gray, width, height), width, height);
  const strength = new Float32Array(gray.length);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x,
        magnitude = fine.magnitude[i]!;
      if (magnitude < 60) continue;
      const angle =
        ((Math.atan2(fine.gy[i]!, fine.gx[i]!) * 180) / Math.PI + 180) % 180;
      const offset =
        angle < 22.5 || angle >= 157.5
          ? 1
          : angle < 67.5
            ? width + 1
            : angle < 112.5
              ? width
              : width - 1;
      // Thin non-maximum suppression: retain only the edge ridge, not a thick Sobel band.
      if (
        magnitude < fine.magnitude[i - offset]! ||
        magnitude <= fine.magnitude[i + offset]!
      )
        continue;
      strength[i] = magnitude;
    }
  retainSupportedEdges(strength, width, height);
  return {
    width,
    height,
    strength,
    contours: trace(strength, width, height),
  };
}

/** Separable Gaussian smoothing avoids the flat plateaus from box filtering. */
function gaussian(input: Float32Array, width: number, height: number) {
  const kernel = [1, 4, 6, 4, 1],
    horizontal = new Float32Array(input.length),
    out = new Float32Array(input.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let d = -2; d <= 2; d++)
        sum +=
          input[y * width + Math.max(0, Math.min(width - 1, x + d))]! *
          kernel[d + 2]!;
      horizontal[y * width + x] = sum / 16;
    }
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let d = -2; d <= 2; d++)
        sum +=
          horizontal[Math.max(0, Math.min(height - 1, y + d)) * width + x]! *
          kernel[d + 2]!;
      out[y * width + x] = sum / 16;
    }
  return out;
}
/** Hysteresis: weak ridges survive only in a connected component with strong evidence. */
function retainSupportedEdges(
  strength: Float32Array,
  width: number,
  height: number,
) {
  const seen = new Uint8Array(strength.length);
  for (let seed = 0; seed < strength.length; seed++) {
    if (seen[seed] || !strength[seed]) continue;
    const component = [seed];
    seen[seed] = 1;
    let strong = false;
    for (let head = 0; head < component.length; head++) {
      const p = component[head]!,
        x = p % width,
        y = Math.floor(p / width);
      if (strength[p]! >= 140) strong = true;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height)
            continue;
          const next = p + dy * width + dx;
          if (!seen[next] && strength[next]) {
            seen[next] = 1;
            component.push(next);
          }
        }
    }
    if (!strong || component.length < 4)
      for (const p of component) strength[p] = 0;
  }
}

function gradient(input: Float32Array, width: number, height: number) {
  const gx = new Float32Array(input.length),
    gy = new Float32Array(input.length),
    magnitude = new Float32Array(input.length);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      gx[i] =
        input[i - width + 1]! +
        2 * input[i + 1]! +
        input[i + width + 1]! -
        input[i - width - 1]! -
        2 * input[i - 1]! -
        input[i + width - 1]!;
      gy[i] =
        input[i + width - 1]! +
        2 * input[i + width]! +
        input[i + width + 1]! -
        input[i - width - 1]! -
        2 * input[i - width]! -
        input[i - width + 1]!;
      magnitude[i] = Math.hypot(gx[i]!, gy[i]!);
    }
  return { gx, gy, magnitude };
}
function trace(
  strength: Float32Array,
  width: number,
  height: number,
): LineContour[] {
  const neighbors = (i: number) => {
    const x = i % width,
      y = Math.floor(i / width),
      found: number[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (
          (!dx && !dy) ||
          x + dx < 0 ||
          x + dx >= width ||
          y + dy < 0 ||
          y + dy >= height
        )
          continue;
        const j = i + dy * width + dx;
        if (!strength[j]) continue;
        // Avoid diagonal shortcuts across a right-angle connection.
        if (dx && dy && (strength[i + dx] || strength[i + dy * width]))
          continue;
        found.push(j);
      }
    return found;
  };
  const seen = new Uint8Array(strength.length),
    contours: LineContour[] = [];
  const walk = (start: number) => {
    if (seen[start] || !strength[start]) return;
    const pixels: number[] = [];
    let current = start,
      junctions = 0,
      closed = false;
    while (!seen[current]) {
      seen[current] = 1;
      pixels.push(current);
      const adjacent = neighbors(current);
      if (adjacent.length > 2) junctions++;
      const next = adjacent.find((i) => !seen[i]);
      if (next === undefined) {
        closed = pixels.length > 2 && adjacent.includes(start);
        break;
      }
      if (pixels.length > 1 && adjacent.length > 2) break;
      current = next;
    }
    contours.push({ pixels, junctions, closed });
  };
  // Start at endpoints/junctions, then handle closed loops.
  for (let i = 0; i < strength.length; i++)
    if (strength[i] && neighbors(i).length !== 2) walk(i);
  for (let i = 0; i < strength.length; i++) walk(i);
  return contours;
}

export function renderLines(
  drawing: LineDrawing,
  selected: readonly number[],
  source?: ImageFrame,
): ImageFrame {
  const pixels = new Uint8ClampedArray(drawing.width * drawing.height * 4).fill(
    255,
  );
  for (const id of selected)
    for (const p of drawing.contours[id]!.pixels) {
      // Faint measured boundaries stay faint instead of becoming invented black ink.
      const shade = Math.round(
        255 - 220 * Math.min(1, drawing.strength[p]! / 280),
      );
      pixels[p * 4] = pixels[p * 4 + 1] = pixels[p * 4 + 2] = shade;
    }
  if (!source) return { width: drawing.width, height: drawing.height, pixels };
  const output = new Uint8ClampedArray(source.pixels.length);
  for (let y = 0; y < source.height; y++)
    for (let x = 0; x < source.width; x++) {
      const from =
        (Math.min(
          drawing.height - 1,
          Math.floor((y * drawing.height) / source.height),
        ) *
          drawing.width +
          Math.min(
            drawing.width - 1,
            Math.floor((x * drawing.width) / source.width),
          )) *
        4;
      const to = (y * source.width + x) * 4;
      output.set(pixels.subarray(from, from + 3), to);
      output[to + 3] = source.pixels[to + 3]!;
    }
  return { width: source.width, height: source.height, pixels: output };
}
