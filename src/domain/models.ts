/** Models and scalars shared by every mode; no vendor or DOM types. */
export type ModeId =
  | "tones"
  | "shapes"
  | "values"
  | "grayscale"
  | "negative"
  | "gesture"
  | "perspective"
  | "edges"
  | "budget"
  | "thumbnail";
export interface Point {
  x: number;
  y: number;
}
export interface ImageFrame {
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
}
export interface ForegroundMask {
  width: number;
  height: number;
  alpha: Uint8ClampedArray;
}
export interface EncodedImage {
  name: string;
  mime: string;
  bytes: Uint8Array;
}
/** Entity: content identity survives reopening. Canonical frame uses oriented image coordinates. */
export interface SourceImage {
  id: string;
  name: string;
  original: EncodedImage;
  frame: ImageFrame;
  createdAt: number;
}
export type DetailControl =
  | { kind: "none" }
  | {
      kind: "steps";
      label: string;
      values: readonly number[];
      initial: number;
      unit: string;
      placement?: "layer-range";
    };
export interface DrawingMode {
  id: ModeId;
  label: string;
  description: string;
  detail: DetailControl;
  background: "optional" | "required" | "original";
  layers?: "colors" | "tones";
  palettes?: readonly TonePalette[];
  lineMethods?: readonly LineMethod[];
  guide: "none" | "polygon" | "joints" | "vanishing";
  guideLabels?: readonly string[];
}
export type LineMethod = "strength" | "anime2sketch";
/** Immutable optional processing resource, verified before use or local storage. */
export interface ModelResource {
  url: string;
  sha256: string;
  bytes: number;
}
/** Model: one connected chain of edge pixels in analysis coordinates. */
export interface LineContour {
  pixels: number[];
  junctions: number;
  closed: boolean;
}
export interface LineDrawing {
  width: number;
  height: number;
  strength: Float32Array;
  contours: LineContour[];
}
export type TonePalette = "grayscale" | "dominant";
export interface ReductionRequest {
  sourceId: string;
  frame: ImageFrame;
  mode: ModeId;
  detail?: number;
  guides: readonly Point[];
  removeBackground?: boolean;
  preserveInk?: boolean;
  palette?: TonePalette;
  lineMethod?: LineMethod;
}
/** Models: disjoint color bands from one fixed interpretation, not source-file layers. */
export interface ColorLayer {
  id: number;
  color: readonly [number, number, number];
  pixels: number;
}
export interface InterpretationLayers {
  palette: ColorLayer[];
  /** One palette ID per pixel; 255 means transparent / outside the interpretation. */
  membership: Uint8Array;
  /** Optional outer contour, computed once in the processing worker. */
  outline?: Uint8Array;
  outlineDescription: string;
}
/** Frequency ranks: skip `start` layers, include through `end` (exclusive). */
export interface LayerRange {
  start: number;
  end: number;
}
export interface LayerView {
  range?: LayerRange;
  /** Palette IDs hidden individually, retained when the range moves. */
  excluded?: number[];
  focus?: number;
  selection?: "through" | "only" | "custom";
  visible: number[];
  outline: boolean;
}
/** Model: reference-linked geometric annotation, always in source-pixel coordinates. */
export interface VisualGuide {
  id: string;
  kind: "line" | "polygon" | "point";
  points: Point[];
  label?: string;
  color: string;
  dashed?: boolean;
}
/** Entity: deterministic key identifies one source/settings/implementation result. */
export interface Interpretation {
  key: string;
  sourceId: string;
  mode: ModeId;
  implementation: string;
  version: string;
  detail?: number;
  frame: ImageFrame;
  guides: VisualGuide[];
  explanation: string;
  effectiveDetail: string;
  /** Stable grouping identity across palette-only changes. */
  layerSelectionKey?: string;
  palette?: TonePalette;
  lineMethod?: LineMethod;
  layers?: InterpretationLayers;
}
export interface CacheStats {
  bytes: number;
  limit: number;
  entries: number;
}
export interface ComparisonRequest {
  reference: ImageFrame;
  drawing: ImageFrame;
}
export interface ComparisonResult {
  explanation: string;
  referenceAspect: number;
  drawingAspect: number;
  referenceDarkPercent: number;
  drawingDarkPercent: number;
}
/** Model: visibility for regrouped output; exclusions belong to one interpretation only. */
export interface GroupedLayerSelection {
  skipped: number;
  excluded: number[];
  interpretationKey?: string;
}
/** Entity: saved user guides and view choices are independent of disposable results. */
export interface Study {
  id: string;
  sourceId: string;
  mode: ModeId;
  details: Partial<Record<ModeId, number>>;
  guides: Partial<Record<ModeId, Point[]>>;
  drawing?: SourceImage;
  removeBackground?: boolean;
  preserveInk?: boolean;
  palette?: TonePalette;
  lineMethod?: LineMethod;
  /** Keyed by interpretation identity so a detail change cannot reinterpret a layer number. */
  layerViews?: Record<string, LayerView>;
  groupedLayerSelections?: Partial<Record<ModeId, GroupedLayerSelection>>;
}
export interface ReleaseStatus {
  selected: string | null;
  pending: string | null;
  ready: boolean;
}
export interface ReleaseInfo {
  version: string;
  manifestUrl: string;
}
