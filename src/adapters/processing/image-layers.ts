import type { ImageFrame, InterpretationLayers } from "../../domain/models";
const lightness = (c: readonly number[]) =>
  0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
/** Worker helper for the local interpreter: describe its existing flat colors without re-clustering. */
export function buildLayers(frame: ImageFrame): InterpretationLayers {
  const colors = new Map<
    number,
    { color: [number, number, number]; pixels: number }
  >();
  const p = frame.pixels;
  const key = (i: number) => (p[i]! << 16) | (p[i + 1]! << 8) | p[i + 2]!;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue;
    const code = key(i),
      entry = colors.get(code);
    if (entry) entry.pixels++;
    else colors.set(code, { color: [p[i]!, p[i + 1]!, p[i + 2]!], pixels: 1 });
  }
  const entries = [...colors.entries()].sort(
    (a, b) => lightness(b[1].color) - lightness(a[1].color) || a[0] - b[0],
  );
  if (entries.length > 254)
    throw Error("Layer palette exceeds its indexed-color capacity");
  const lookup = new Map(entries.map(([code], id) => [code, id]));
  const membership = new Uint8Array(frame.width * frame.height).fill(255);
  for (let i = 0; i < membership.length; i++)
    if (p[i * 4 + 3]) membership[i] = lookup.get(key(i * 4))!;
  return {
    palette: entries.map(([, entry], id) => ({ id, ...entry })),
    membership,
    outlineDescription:
      "Character outlines are unavailable pending semantic-model evaluation.",
  };
}
