import type { CSSProperties } from "react";
import type { InterpretationLayers, LayerView } from "../domain/models";
import { layerRangeView, rankLayers } from "../domain/layers";
import styles from "./App.module.css";
/** Presentation component: select a frequency range and toggle individual layers within it. */
export function LayerControls({
  layers,
  view,
  onChange,
  loading = false,
  groupCount,
}: {
  layers: InterpretationLayers;
  view: LayerView;
  onChange: (view: LayerView) => void;
  loading?: boolean;
  groupCount?: {
    value: number;
    label: string;
    min: number;
    max: number;
    skipped: number;
    onChange: (count: number) => void;
  };
}) {
  const ranked = rankLayers(layers);
  const selected = layerRangeView(layers, view.range, view.excluded);
  const { start, end } = selected.range!;
  const excluded = selected.excluded!;
  const total = ranked.reduce((sum, layer) => sum + layer.pixels, 0);
  const count = ranked.length;
  const sliderMax = groupCount?.max ?? count;
  const sliderEnd = groupCount?.value ?? end;
  const sliderStart =
    groupCount && loading ? Math.min(groupCount.skipped, sliderEnd) : start;
  const description =
    start === end
      ? "No layers"
      : start + 1 === end
        ? `Layer ${end} of ${count}`
        : `Layers ${start + 1}–${end} of ${count}`;
  return (
    <section className={styles.layerPanel} aria-label="Layer controls">
      <div className={styles.layerHeading}>
        <h3>Layers by image area</h3>
        <output aria-live="polite">
          {groupCount ? `${groupCount.value} layers` : description}
        </output>
      </div>
      <div
        className={styles.layerRange}
        data-collapsed={sliderStart === sliderEnd}
        style={
          {
            "--range-start": `${sliderMax ? (sliderStart / sliderMax) * 100 : 0}%`,
            "--range-end": `${sliderMax ? (sliderEnd / sliderMax) * 100 : 0}%`,
          } as CSSProperties
        }
      >
        <div className={styles.rangeTrack}>
          <div />
        </div>
        <input
          aria-label="Skip most common layers"
          aria-valuetext={`Skip ${start} layers`}
          type="range"
          min="0"
          max={sliderMax}
          step="1"
          value={sliderStart}
          disabled={loading}
          onChange={(e) =>
            onChange(
              layerRangeView(
                layers,
                {
                  start: Math.min(Number(e.target.value), end),
                  end,
                },
                excluded,
              ),
            )
          }
        />
        <input
          aria-label={groupCount ? groupCount.label : "Include through layer"}
          aria-valuetext={
            groupCount
              ? `${groupCount.value} layers`
              : `Include through layer ${end}`
          }
          type="range"
          min="0"
          max={sliderMax}
          step="1"
          value={sliderEnd}
          onChange={(e) => {
            const value = Number(e.target.value);
            if (groupCount)
              groupCount.onChange(
                Math.max(groupCount.min, Math.min(groupCount.max, value)),
              );
            else
              onChange(
                layerRangeView(
                  layers,
                  { start, end: Math.max(start, value) },
                  excluded,
                ),
              );
          }}
        />
      </div>
      <div className={styles.rangeLabels}>
        <span>Most common</span>
        <span>Least common</span>
      </div>
      <p className={styles.small}>
        {groupCount
          ? `Right handle: condense into ${groupCount.min}–${groupCount.max} layers. Left handle: skip the most common layers. Changing the total resets hidden layers.`
          : "Left handle skips common layers. Right handle includes less common layers."}
      </p>
      {loading && (
        <p className={styles.layerHint} role="status">
          Rebuilding layers…
        </p>
      )}
      {!loading && start < end && (
        <>
          <p className={styles.layerHint}>
            {selected.visible.length} of {count} layers shown · Tap a layer to
            hide or restore it.
          </p>
          <ol
            className={styles.layerRanks}
            aria-label="Layers in selected range"
            start={start + 1}
          >
            {ranked.slice(start, end).map((layer, index) => {
              const rank = start + index + 1;
              const shown = !excluded.includes(layer.id);
              return (
                <li key={layer.id}>
                  <button
                    type="button"
                    className={styles.layerChip}
                    aria-label={`Layer ${rank}`}
                    aria-pressed={shown}
                    title={`${shown ? "Hide" : "Restore"} layer ${rank}`}
                    onClick={() =>
                      onChange(
                        layerRangeView(
                          layers,
                          selected.range,
                          shown
                            ? [...excluded, layer.id]
                            : excluded.filter((id) => id !== layer.id),
                        ),
                      )
                    }
                  >
                    <span
                      className={styles.swatch}
                      style={{ background: `rgb(${layer.color.join(" ")})` }}
                      aria-hidden="true"
                    />
                    <span className={styles.layerName}>Layer {rank}</span>
                    <span className={styles.small}>
                      {total ? ((layer.pixels / total) * 100).toFixed(1) : 0}%
                    </span>
                    <span className={styles.layerState} aria-hidden="true">
                      {shown ? "✓" : "−"}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
