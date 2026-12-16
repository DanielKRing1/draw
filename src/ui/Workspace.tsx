import { useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type {
  SourceImage,
  Study,
  Interpretation,
  Point,
  LayerView,
} from "../domain/models";
import { lineMethods } from "../domain/line-methods";
import { visibleModes, modeById, detailControl } from "../domain/modes";
import {
  composeLayers,
  layerRangeView,
  groupedLayerView,
} from "../domain/layers";
import { LayerControls } from "./LayerControls";
import { ImageView } from "./ImageView";
import styles from "./App.module.css";
const emptyLayers = {
  palette: [],
  membership: new Uint8Array(),
  outlineDescription: "",
};
export function Workspace({
  source,
  study,
  result,
  busy,
  status,
  setStudy,
}: {
  source: SourceImage;
  study: Study;
  result: Interpretation | null;
  busy: boolean;
  status: string;
  setStudy: Dispatch<SetStateAction<Study | null>>;
}) {
  const [expanded, setExpanded] = useState(true);
  const mode = modeById(study.mode),
    storedPoints =
      mode.guide === "none" ? [] : (study.guides[study.mode] ?? []),
    points =
      mode.id === "perspective" && !storedPoints.length
        ? (result?.guides
            .filter((g) => g.kind === "point")
            .flatMap((g) => g.points) ?? [])
        : storedPoints;
  const control = detailControl(mode, study.lineMethod);
  const groupControl =
    control.kind === "steps" && control.placement === "layer-range"
      ? control
      : undefined;
  const groupSelection = study.groupedLayerSelections?.[mode.id];
  const storedView = result ? study.layerViews?.[result.key] : undefined;
  const layerView = useMemo<LayerView>(
    () =>
      result?.layers
        ? groupControl
          ? groupedLayerView(result, groupSelection)
          : layerRangeView(
              result.layers,
              storedView?.range,
              storedView?.excluded,
            )
        : { visible: [], outline: false },
    [result, storedView, groupControl, groupSelection],
  );
  const displayFrame = useMemo(
    () => (result ? composeLayers(result, layerView) : source.frame),
    [result, layerView, source.frame],
  );
  const changeLayers = (view: LayerView) => {
    if (!result || busy) return;
    setStudy((current) =>
      current
        ? {
            ...current,
            ...(groupControl
              ? {
                  groupedLayerSelections: {
                    ...current.groupedLayerSelections,
                    [mode.id]: {
                      skipped: view.range?.start ?? 0,
                      excluded: view.excluded ?? [],
                      interpretationKey: result.layerSelectionKey ?? result.key,
                    },
                  },
                }
              : { layerViews: { ...current.layerViews, [result.key]: view } }),
          }
        : current,
    );
  };
  const detail =
    control.kind === "steps" ? (study?.details[mode.id] ?? control.initial) : 0;
  const changeGroupCount = (count: number) => {
    if (!groupControl || count === detail) return;
    setStudy((current) =>
      current
        ? {
            ...current,
            details: { ...current.details, [mode.id]: count },
            groupedLayerSelections: {
              ...current.groupedLayerSelections,
              [mode.id]: {
                skipped: Math.min(
                  current.groupedLayerSelections?.[mode.id]?.skipped ?? 0,
                  count,
                ),
                excluded: [],
              },
            },
          }
        : current,
    );
  };
  const changePoints = (next: Point[]) =>
    setStudy((current) =>
      current
        ? { ...current, guides: { ...current.guides, [current.mode]: next } }
        : current,
    );
  const addPoint = (p: Point) => {
    const max =
      mode?.guide === "vanishing" ? 3 : mode?.guide === "joints" ? 12 : 100;
    if (storedPoints.length < max) changePoints([...storedPoints, p]);
  };
  return (
    <>
      <section className={styles.modeSection}>
        <div className={styles.sectionTitle}>
          <span className={styles.step}>02</span>
          <h2>Choose what to notice</h2>
          <span className={styles.small}>Same image. A different focus.</span>
        </div>
        <div
          className={styles.modes}
          role="group"
          aria-label="Visualization modes"
        >
          {visibleModes.map((m) => (
            <button
              key={m.id}
              aria-pressed={study.mode === m.id}
              className={study.mode === m.id ? styles.selected : ""}
              onClick={() => setStudy({ ...study, mode: m.id })}
            >
              <span aria-hidden="true" className={styles.modeIcon}>
                {
                  {
                    tones: "◐",
                    shapes: "◩",
                    thumbnail: "▦",
                    values: "◐",
                    grayscale: "▤",
                    negative: "◒",
                    gesture: "⌁",
                    perspective: "⌗",
                    edges: "⌇",
                    budget: "▤",
                  }[m.id]
                }
              </span>
              {m.label}

              {m.id === "perspective" && <small>experimental</small>}
            </button>
          ))}
        </div>
      </section>
      <section className={styles.workspace}>
        <div className={styles.controls}>
          <div>
            <h2>{mode.label}</h2>
            <p>{mode.description}</p>
          </div>
          {control.kind === "steps" && !groupControl && (
            <label className={styles.detail}>
              {control.label}
              <output>
                {detail} {control.unit}
              </output>
              <input
                aria-label={control.label}
                type="range"
                min="0"
                max={control.values.length - 1}
                step="1"
                value={control.values.indexOf(detail)}
                onChange={(e) => {
                  if (control.kind === "steps")
                    setStudy({
                      ...study,
                      details: {
                        ...study.details,
                        [mode.id]: control.values[Number(e.target.value)]!,
                      },
                    });
                }}
              />
              <span>Less</span>
              <span>More</span>
            </label>
          )}
        </div>
        {mode.lineMethods && (
          <label className={styles.paletteControl}>
            Prioritize lines
            <select
              aria-label="Prioritize lines"
              value={study.lineMethod ?? mode.lineMethods[0]}
              onChange={(e) => {
                const method = mode.lineMethods?.find(
                  (value) => value === e.target.value,
                );
                if (method)
                  setStudy((current) =>
                    current ? { ...current, lineMethod: method } : current,
                  );
              }}
            >
              {mode.lineMethods.map((method) => (
                <option key={method} value={method}>
                  {lineMethods[method].label}
                  {lineMethods[method].experimental ? " (experimental)" : ""}
                </option>
              ))}
            </select>
            <span>
              {
                lineMethods[study.lineMethod ?? mode.lineMethods[0]!]
                  .description
              }
            </span>
          </label>
        )}
        {mode.palettes && (
          <label className={styles.paletteControl}>
            Palette
            <select
              aria-label="Palette"
              value={study.palette ?? "grayscale"}
              onChange={(event) =>
                setStudy((current) =>
                  current
                    ? {
                        ...current,
                        palette:
                          event.target.value === "dominant"
                            ? "dominant"
                            : "grayscale",
                      }
                    : current,
                )
              }
            >
              <option value="grayscale">Grayscale</option>
              <option value="dominant">Dominant color</option>
            </select>
            <span className={styles.small}>
              Same brightness layers, shown in gray or a common original color
              from each layer.
            </span>
          </label>
        )}
        {mode.background === "optional" && (
          <div className={styles.cutoutControl}>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={study.removeBackground ?? false}
                onChange={(e) =>
                  setStudy({ ...study, removeBackground: e.target.checked })
                }
              />
              Remove background first
            </label>
            <p className={styles.small}>
              Automatic foreground estimate, processed on this device. The first
              cutout may take a few seconds; changing modes or detail reuses its
              mask. For ink or manga, start with this OFF: automatic cutout can
              erase hair, clothing and drawn marks.
            </p>
          </div>
        )}
        {(result?.layers || groupControl) && (
          <LayerControls
            layers={result?.layers ?? emptyLayers}
            loading={busy || !result}
            groupCount={
              groupControl
                ? {
                    value: detail,
                    label: groupControl.label,
                    min: groupControl.values[0]!,
                    max: groupControl.values.at(-1)!,
                    skipped: groupSelection?.skipped ?? 0,
                    onChange: changeGroupCount,
                  }
                : undefined
            }
            view={layerView}
            onChange={changeLayers}
          />
        )}
        {mode.guide !== "none" && (
          <div className={styles.guideHelp}>
            <p>
              {mode.guide === "joints"
                ? points.length < 12
                  ? `Place joint ${points.length + 1}: ${mode.guideLabels?.[points.length]}`
                  : "All joints placed. Drag a point to adjust it."
                : mode.guide === "vanishing"
                  ? "Points are estimated automatically. Drag a point to correct it, or tap to place your own. Reset to return to automatic estimates."
                  : "Trace on the REFERENCE image. It remains visible while the silhouette updates."}
              <span> Drag points to move them.</span>
            </p>
            <button
              disabled={!points.length}
              onClick={() => changePoints(points.slice(0, -1))}
            >
              Undo point
            </button>
            <button disabled={!points.length} onClick={() => changePoints([])}>
              {mode.id === "perspective"
                ? "Reset to automatic"
                : "Clear guides"}
            </button>
          </div>
        )}
        {mode.id === "perspective" && (
          <>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={expanded}
                onChange={(e) => setExpanded(e.target.checked)}
              />
              Show space outside the photo
            </label>
            <p className={styles.small}>{result?.explanation}</p>
          </>
        )}
        <div
          className={
            mode.id === "perspective"
              ? `${styles.views} ${styles.perspectiveViews}`
              : styles.views
          }
        >
          <figure>
            <figcaption>
              <span>REFERENCE</span>
              <span>Look closely</span>
            </figcaption>
            <ImageView
              frame={source.frame}
              label="Original image"
              points={mode.guide === "polygon" ? points : []}
              guides={mode.guide === "polygon" ? result?.guides : []}
              onPoint={mode.guide === "polygon" ? addPoint : undefined}
              onMove={(i, p) =>
                changePoints(points.map((v, j) => (i === j ? p : v)))
              }
            />
          </figure>
          <figure
            aria-label="Processed view"
            aria-busy={busy}
            data-output-mode={result?.mode}
          >
            <figcaption>
              <span>YOUR FOCUS</span>
              <span>{busy ? "Processing…" : result?.effectiveDetail}</span>
            </figcaption>
            <ImageView
              frame={displayFrame}
              showTransparency={Boolean(result?.layers)}
              guides={result?.guides}
              points={points}
              expanded={mode.id === "perspective" && expanded}
              onPoint={mode.guide === "vanishing" ? addPoint : undefined}
              onMove={(i, p) =>
                changePoints(points.map((v, j) => (i === j ? p : v)))
              }
              label="Interpretation"
            />
          </figure>
        </div>
        {result?.layers && (
          <p className={styles.small}>
            Checkerboard shows hidden or removed areas. White is a visible tone.
          </p>
        )}
        <div className={styles.resultFooter}>
          <p role="status">
            {busy
              ? mode.background === "required" ||
                (mode.background === "optional" && study.removeBackground)
                ? "Preparing subject mask and view…"
                : "Creating this view…"
              : status}
          </p>
          <span>Processed locally · original preserved</span>
        </div>
      </section>
    </>
  );
}
