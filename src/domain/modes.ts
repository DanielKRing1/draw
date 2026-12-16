import type { DrawingMode, ModeId, ReductionRequest, Study } from "./models";
import { lineMethods } from "./line-methods";
export const modes: readonly DrawingMode[] = [
  {
    id: "tones",
    label: "Tone layers",
    layers: "tones",
    palettes: ["grayscale", "dominant"],
    background: "optional",
    guide: "none",
    description:
      "Condense the image into brightness layers, then choose which to show. Grayscale and dominant color use the same layer boundaries. No blur is applied.",
    detail: {
      kind: "steps",
      label: "Total layers",
      values: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      initial: 3,
      unit: "layers",
      placement: "layer-range",
    },
  },
  {
    id: "shapes",
    layers: "colors",
    background: "optional",
    label: "Big shapes",
    description:
      "Group similar colors into broad regions so you can focus on the main shapes before details. Move the right handle to merge colors into fewer groups or separate them into more groups. These are color areas, not recognized objects or body parts.",
    detail: {
      kind: "steps",
      label: "Color groups",
      values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      initial: 12,
      unit: "groups",
      placement: "layer-range",
    },
    guide: "none",
  },
  {
    id: "thumbnail",
    background: "original",
    label: "Thumbnail",
    description:
      "See a softened, small-scale composition. Increase resolution to bring the image gradually into focus.",
    detail: {
      kind: "steps",
      label: "Detail",
      values: [8, 16, 32, 64, 128, 256],
      initial: 32,
      unit: "samples across",
    },
    guide: "none",
  },
  {
    id: "values",
    layers: "tones",
    background: "optional",
    label: "Light & dark",
    description:
      "Notice shapes of brightness. These groups describe visible tones, not necessarily physical shadows.",
    detail: { kind: "none" },
    guide: "none",
  },
  {
    id: "grayscale",
    background: "optional",
    label: "Gray layers",
    description:
      "Rebuild the whole image with a few uniform gray shades. Two layers give black and white; three add middle gray. More layers reveal finer brightness differences. Every visible pixel stays included; some shades may be unused.",
    detail: {
      kind: "steps",
      label: "Gray layers",
      values: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      initial: 3,
      unit: "layers",
    },
    guide: "none",
  },
  {
    id: "negative",
    background: "required",
    label: "Negative space",
    description:
      "Automatically isolate the subject and highlight the space around it. Notice gaps, angles and surrounding shapes instead of drawing the object itself. The estimated silhouette can miss parts.",
    detail: { kind: "none" },
    guide: "none",
  },
  {
    id: "gesture",
    background: "original",
    label: "Gesture",
    description:
      "Place the named joints to reveal the pose. These are your editable observations, not automatic anatomy predictions.",
    detail: { kind: "none" },
    guide: "joints",
    guideLabels: [
      "Left shoulder",
      "Right shoulder",
      "Left elbow",
      "Right elbow",
      "Left wrist",
      "Right wrist",
      "Left hip",
      "Right hip",
      "Left knee",
      "Right knee",
      "Left ankle",
      "Right ankle",
    ],
  },
  {
    id: "perspective",
    background: "original",
    label: "Perspective",
    description:
      "Explore rough vanishing-point estimates from converging edges. Automatic points are frequently wrong or missing; inspect the supporting lines and correct them. Black space reveals points outside the photo.",
    detail: { kind: "none" },
    guide: "vanishing",
  },
  {
    id: "edges",
    background: "optional",
    label: "Important lines",
    lineMethods: ["strength", "anime2sketch"],
    description:
      "Choose how to prioritize lines, then reveal more or fewer. Each approach offers a different way to see structure; none guarantees the minimum lines needed to recognize a drawing.",
    detail: lineMethods.strength.detail,
    guide: "none",
  },
  {
    id: "budget",
    background: "optional",
    label: "Shape budget",
    description:
      "Explore a rectangle-based approximation. Each refinement subdivides an existing shape; the shapes are not 3D construction forms.",
    detail: {
      kind: "steps",
      label: "Shape budget",
      values: [8, 16, 32, 64, 128, 256, 512, 1024],
      initial: 32,
      unit: "shapes maximum",
    },
    guide: "none",
  },
];
// Older modes remain readable for saved studies, but are not offered as new choices.
export const visibleModes = modes.filter(
  (mode) =>
    !["gesture", "thumbnail", "shapes", "values", "grayscale"].includes(
      mode.id,
    ),
);
export const modeById = (id: ModeId): DrawingMode =>
  modes.find((m) => m.id === id)!;
/** Capabilities depend on the selected method, without vendor branches in the UI. */
export function detailControl(
  mode: DrawingMode,
  method?: import("./models").LineMethod,
) {
  return mode.lineMethods
    ? lineMethods[
        mode.lineMethods.includes(method!) ? method! : mode.lineMethods[0]!
      ].detail
    : mode.detail;
}
export function effectiveRequest(request: ReductionRequest): ReductionRequest {
  const mode = modeById(request.mode);
  if (!mode) throw Error("Unsupported drawing mode");
  const outside = mode.guide === "vanishing";
  const guides = (mode.guide === "none" ? [] : request.guides)
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
    .map((p) => ({
      x: Math.max(
        outside ? -6 * request.frame.width : 0,
        Math.min((outside ? 7 : 1) * request.frame.width, p.x),
      ),
      y: Math.max(
        outside ? -6 * request.frame.height : 0,
        Math.min((outside ? 7 : 1) * request.frame.height, p.y),
      ),
    }));
  const {
    detail: ignored,
    removeBackground: cutout,
    preserveInk,
    palette,
    lineMethod,
    ...rest
  } = request;
  const base = {
    ...rest,
    ...(mode.lineMethods
      ? {
          lineMethod: mode.lineMethods.includes(lineMethod!)
            ? lineMethod!
            : mode.lineMethods[0]!,
        }
      : {}),
    ...(mode.palettes
      ? {
          palette:
            palette === "dominant"
              ? ("dominant" as const)
              : ("grayscale" as const),
        }
      : {}),
    ...(mode.id === "shapes" && preserveInk ? { preserveInk: true } : {}),
    ...(mode.background === "required" ||
    (mode.background === "optional" && cutout)
      ? { removeBackground: true }
      : {}),
  };
  void ignored;
  const control = detailControl(mode, base.lineMethod);
  if (control.kind === "none") return { ...base, guides };
  const target = Number.isFinite(request.detail)
    ? request.detail!
    : control.initial;
  const detail = control.values.reduce((a, b) =>
    Math.abs(a - target) <= Math.abs(b - target) ? a : b,
  );
  return { ...base, detail, guides };
}
export const cacheKey = (
  r: ReductionRequest,
  implementation: string,
  version: string,
): string =>
  JSON.stringify([
    r.sourceId,
    r.mode,
    implementation,
    version,
    r.detail ?? null,
    r.guides,
    r.removeBackground ?? false,
    r.preserveInk ?? false,
    r.palette ?? null,
    r.lineMethod ?? null,
  ]);
export function interpretationBytes(
  r: import("./models").Interpretation,
): number {
  const { frame, layers, ...metadata } = r;
  const layerMetadata = layers
    ? { palette: layers.palette, outlineDescription: layers.outlineDescription }
    : undefined;
  return (
    frame.pixels.byteLength +
    (layers?.membership.byteLength ?? 0) +
    (layers?.outline?.byteLength ?? 0) +
    new TextEncoder().encode(
      JSON.stringify({
        ...metadata,
        layers: layerMetadata,
        width: frame.width,
        height: frame.height,
      }),
    ).byteLength
  );
}

/** Compatibility rule: consolidate old study modes without deleting source, drawings or old settings. */
export function migrateStudy(study: Study): Study {
  // Removed experiments reopen with the retained method; sources and other choices survive.
  if (study.lineMethod && !Object.hasOwn(lineMethods, study.lineMethod))
    study = { ...study, lineMethod: "strength" };
  if (["shapes", "values", "grayscale", "gesture"].includes(study.mode)) {
    const count =
      study.mode === "values"
        ? 9
        : (study.details[study.mode] ?? (study.mode === "shapes" ? 12 : 3));
    return {
      ...study,
      mode: "tones",
      palette: study.mode === "shapes" ? "dominant" : "grayscale",
      details: {
        ...study.details,
        tones: Math.max(2, Math.min(12, Math.round(count))),
      },
    };
  }
  return study.mode === "thumbnail" ? { ...study, mode: "budget" } : study;
}
