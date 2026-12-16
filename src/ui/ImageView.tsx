import { useEffect, useRef } from "react";
import type { ImageFrame, Point, VisualGuide } from "../domain/models";
import { viewBounds } from "../domain/view-bounds";
import styles from "./App.module.css";
export function ImageView({
  frame,
  guides = [],
  points = [],
  onPoint,
  onMove,
  label,
  expanded = false,
  showTransparency = false,
}: {
  frame: ImageFrame;
  guides?: VisualGuide[];
  points?: readonly Point[];
  onPoint?: (p: Point) => void;
  onMove?: (index: number, p: Point) => void;
  label: string;
  expanded?: boolean;
  showTransparency?: boolean;
}) {
  const bounds = viewBounds(
    frame,
    [
      ...points,
      ...guides.filter((g) => g.kind === "point").flatMap((g) => g.points),
    ],
    expanded,
  );
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<number | null>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    context?.putImageData(
      new ImageData(
        new Uint8ClampedArray(frame.pixels),
        frame.width,
        frame.height,
      ),
      0,
      0,
    );
  }, [frame]);
  const point = (event: React.PointerEvent<SVGSVGElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: bounds.x + ((event.clientX - rect.left) / rect.width) * bounds.width,
      y: bounds.y + ((event.clientY - rect.top) / rect.height) * bounds.height,
    };
  };
  return (
    <div
      className={`${styles.image} ${showTransparency ? styles.transparency : ""}`}
      style={{
        aspectRatio: `${bounds.width}/${bounds.height}`,
        background: expanded ? "#161b1c" : undefined,
        width: expanded
          ? `min(100%, ${(70 * bounds.width) / bounds.height}vh)`
          : undefined,
        margin: expanded ? "0 auto" : undefined,
      }}
    >
      <canvas
        style={{
          left: `${(-bounds.x / bounds.width) * 100}%`,
          top: `${(-bounds.y / bounds.height) * 100}%`,
          width: `${(frame.width / bounds.width) * 100}%`,
          height: `${(frame.height / bounds.height) * 100}%`,
        }}
        ref={canvas}
        width={frame.width}
        height={frame.height}
        role="img"
        aria-label={label}
      />
      <svg
        aria-label={`${label} guides`}
        viewBox={`${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}`}
        className={onPoint ? styles.editable : undefined}
        onPointerDown={
          onPoint
            ? (event) => {
                const p = point(event);
                const radius = bounds.width * 0.028;
                const index = points.findIndex(
                  (a) => Math.hypot(a.x - p.x, a.y - p.y) < radius,
                );
                if (index >= 0) {
                  drag.current = index;
                  event.currentTarget.setPointerCapture(event.pointerId);
                } else onPoint(p);
              }
            : undefined
        }
        onPointerUp={(event) => {
          if (drag.current !== null) {
            onMove?.(drag.current, point(event));
            drag.current = null;
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {guides.map((g) =>
          g.kind === "point" ? (
            <g key={g.id}>
              <circle
                cx={g.points[0]!.x}
                cy={g.points[0]!.y}
                r={bounds.width / 130}
                fill={g.color}
                stroke="#172324"
              />
              <text
                x={g.points[0]!.x + bounds.width / 70}
                y={g.points[0]!.y - bounds.width / 70}
                fontSize={bounds.width / 43}
                fill={g.color}
                stroke="#172324"
                strokeWidth={bounds.width / 500}
                paintOrder="stroke"
              >
                {g.label}
              </text>
            </g>
          ) : (
            <polyline
              key={g.id}
              points={[
                ...g.points,
                ...(g.kind === "polygon" && g.points.length >= 3
                  ? [g.points[0]!]
                  : []),
              ]
                .map((p) => `${p.x},${p.y}`)
                .join(" ")}
              fill="none"
              stroke={g.color}
              strokeWidth={Math.max(1.5, frame.width / 350)}
              opacity={g.dashed ? 0.45 : 0.95}
              strokeDasharray={
                g.dashed
                  ? `${bounds.width / 160} ${bounds.width / 220}`
                  : undefined
              }
            />
          ),
        )}
        {!expanded &&
          points.map((p, i) => (
            <g key={i}>
              <circle
                cx={p.x}
                cy={p.y}
                r={frame.width / 85}
                fill="#be5939"
                stroke="white"
                strokeWidth={frame.width / 350}
              />
              <text
                x={p.x + frame.width / 60}
                y={p.y - frame.width / 70}
                fontSize={frame.width / 35}
                fill="#74311e"
                stroke="white"
                strokeWidth={frame.width / 500}
                paintOrder="stroke"
              >
                {i + 1}
              </text>
            </g>
          ))}
      </svg>
    </div>
  );
}
