import type { DetailControl, LineMethod } from "./models";
/** User-facing capability metadata; no library-specific choices in the UI. */
export const lineMethods: Record<
  LineMethod,
  {
    label: string;
    description: string;
    detail: DetailControl;
    experimental?: boolean;
  }
> = {
  strength: {
    label: "Strong edges",
    detail: {
      kind: "steps",
      label: "Line coverage",
      values: [0, 20, 40, 60, 80, 100],
      initial: 40,
      unit: "%",
    },
    description:
      "Prioritize high-contrast boundaries after noise filtering. Line coverage adds weaker supported edges; 100% is every retained edge, not all original drawing detail. Texture may still appear.",
  },
  anime2sketch: {
    label: "Anime2Sketch",
    detail: { kind: "none" },
    description:
      "Generate a sketch using the improved Anime2Sketch model. First selection downloads about 192 MB, saved separately for offline use. Processing stays on this device and may be slow on phones. There is no coverage slider; faint or missing outlines are possible.",
  },
};
