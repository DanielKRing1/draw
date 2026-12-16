import type {
  ImageFrame,
  InterpretationLayers,
  TonePalette,
} from "../../domain/models";
/** Local interpreter helper: identical brightness bands with two palette renderings, without spatial smoothing. */
export function reduceToneLayers(
  source: ImageFrame,
  count: number,
  palette: TonePalette,
): { frame: ImageFrame; layers: InterpretationLayers } {
  const input = source.pixels;
  const membership = new Uint8Array(source.width * source.height).fill(255);
  const populations = new Uint32Array(count);
  // RGB bins find the most common color neighborhood without an unbounded pixel-color map.
  const histogram =
    palette === "dominant" ? new Uint32Array(count * 32768) : undefined;
  const winners = new Uint16Array(count);
  const rgbBin = (i: number) =>
    ((input[i]! >> 3) << 10) |
    ((input[i + 1]! >> 3) << 5) |
    (input[i + 2]! >> 3);
  for (let pixel = 0; pixel < membership.length; pixel++) {
    const i = pixel * 4;
    if (!input[i + 3]) continue;
    const brightness =
      0.2126 * input[i]! + 0.7152 * input[i + 1]! + 0.0722 * input[i + 2]!;
    const band = Math.round((brightness / 255) * (count - 1));
    membership[pixel] = band;
    populations[band] = populations[band]! + 1;
    if (histogram) {
      const bin = rgbBin(i),
        index = band * 32768 + bin;
      histogram[index] = histogram[index]! + 1;
      const winner = winners[band]!;
      if (
        histogram[index]! > histogram[band * 32768 + winner]! ||
        (histogram[index] === histogram[band * 32768 + winner] && bin < winner)
      )
        winners[band] = bin;
    }
  }
  // At most 512 exact RGB colors per winning bin. Choose an actual source color, not a blend.
  const colors = Array.from({ length: count }, () => new Map<number, number>());
  if (histogram)
    for (let pixel = 0; pixel < membership.length; pixel++) {
      const band = membership[pixel]!,
        i = pixel * 4;
      if (band === 255 || rgbBin(i) !== winners[band]) continue;
      const code = (input[i]! << 16) | (input[i + 1]! << 8) | input[i + 2]!;
      colors[band]!.set(code, (colors[band]!.get(code) ?? 0) + 1);
    }
  const entries = Array.from({ length: count }, (_, band) => {
    const gray = Math.round((band * 255) / (count - 1));
    let code = (gray << 16) | (gray << 8) | gray,
      best = 0;
    for (const [candidate, frequency] of colors[band]!) {
      if (frequency > best || (frequency === best && candidate < code)) {
        code = candidate;
        best = frequency;
      }
    }
    return {
      id: band,
      pixels: populations[band]!,
      color: [code >> 16, (code >> 8) & 255, code & 255] as const,
    };
  });
  const pixels = new Uint8ClampedArray(input.length);
  for (let pixel = 0; pixel < membership.length; pixel++) {
    const band = membership[pixel]!,
      i = pixel * 4;
    if (band !== 255) pixels.set([...entries[band]!.color, input[i + 3]!], i);
  }
  return {
    frame: { width: source.width, height: source.height, pixels },
    layers: {
      palette: entries.filter((entry) => entry.pixels > 0),
      membership,
      outlineDescription:
        "Brightness bands; these are not semantic object outlines.",
    },
  };
}
