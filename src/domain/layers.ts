import type {
  ImageFrame,
  Interpretation,
  InterpretationLayers,
  LayerRange,
  LayerView,
  GroupedLayerSelection,
} from "./models";
/** Pure presentation rule. Cached interpretation and source buffers stay owned by their producers. */
export function composeLayers(
  result: Interpretation,
  view?: LayerView,
): ImageFrame {
  if (!result.layers || !view) return result.frame;
  const layers = result.layers,
    visible = new Set(view.visible);
  if (!view.outline && layers.palette.every((layer) => visible.has(layer.id)))
    return result.frame;
  const pixels = new Uint8ClampedArray(result.frame.pixels);
  for (let i = 0; i < layers.membership.length; i++) {
    const offset = i * 4;
    // Missing bands are transparent, so hiding white differs from showing white.
    // Visible bands retain their original alpha, including soft cutout edges.
    if (!visible.has(layers.membership[i]!)) pixels[offset + 3] = 0;
    if (view.outline && layers.outline?.[i]) {
      pixels[offset] = pixels[offset + 1] = pixels[offset + 2] = 35;
      pixels[offset + 3] = 255;
    }
  }
  return { width: result.frame.width, height: result.frame.height, pixels };
}

/** Stable frequency order without changing cached palette IDs or pixel membership. */
export function rankLayers(layers: InterpretationLayers) {
  return [...layers.palette].sort((a, b) => b.pixels - a.pixels || a.id - b.id);
}
/** Canonical selection; older lightness-based selections reopen with all layers. */
export function layerRangeView(
  layers: InterpretationLayers,
  range?: LayerRange,
  excluded: readonly number[] = [],
): LayerView {
  const ranked = rankLayers(layers);
  const bound = (value: number, fallback: number) =>
    Number.isFinite(value)
      ? Math.max(0, Math.min(ranked.length, Math.round(value)))
      : fallback;
  const end = bound(range?.end ?? ranked.length, ranked.length);
  const start = Math.min(end, bound(range?.start ?? 0, 0));
  const hidden = ranked
    .filter((layer) => excluded.includes(layer.id))
    .map((layer) => layer.id);
  return {
    range: { start, end },
    excluded: hidden,
    visible: ranked
      .slice(start, end)
      .filter((layer) => !hidden.includes(layer.id))
      .map((layer) => layer.id),
    outline: false,
  };
}

/** Regrouping preserves the skip count but never applies exclusions to a different palette. */
export function groupedLayerView(
  result: Interpretation,
  selection?: GroupedLayerSelection,
): LayerView {
  if (!result.layers) return { visible: [], outline: false };
  return layerRangeView(
    result.layers,
    { start: selection?.skipped ?? 0, end: result.layers.palette.length },
    selection?.interpretationKey === (result.layerSelectionKey ?? result.key)
      ? selection.excluded
      : [],
  );
}
