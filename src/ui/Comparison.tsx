import { useState } from "react";
import type { SourceImage } from "../domain/models";
import type { DrawingComparator } from "../application/interfaces";
import { ImageView } from "./ImageView";
import styles from "./App.module.css";
export function Comparison({
  source,
  drawing,
  comparator,
}: {
  source: SourceImage;
  drawing: SourceImage;
  comparator: DrawingComparator;
}) {
  const [aligned, setAligned] = useState(false),
    [blend, setBlend] = useState(50);
  return (
    <section className={styles.compare}>
      <h2>Look at them together</h2>
      <p>
        Compare the overall shapes and spaces. Differences can be deliberate
        choices.
      </p>
      <div className={styles.views}>
        <figure>
          <figcaption>REFERENCE</figcaption>
          <ImageView frame={source.frame} label="Comparison reference" />
        </figure>
        <figure>
          <figcaption>YOUR DRAWING</figcaption>
          <ImageView frame={drawing.frame} label="Your drawing" />
        </figure>
      </div>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={aligned}
          onChange={(e) => setAligned(e.target.checked)}
        />
        I used the same crop and orientation for both images.
      </label>
      {aligned && (
        <>
          <div
            className={styles.overlay}
            style={{
              aspectRatio: `${source.frame.width}/${source.frame.height}`,
            }}
          >
            <ImageView frame={source.frame} label="Overlay reference" />
            <div style={{ opacity: blend / 100 }}>
              <ImageView frame={drawing.frame} label="Overlay drawing" />
            </div>
          </div>
          <label>
            Drawing overlay: {blend}%
            <input
              aria-label="Drawing overlay"
              type="range"
              min="0"
              max="100"
              value={blend}
              onChange={(e) => setBlend(Number(e.target.value))}
            />
          </label>
          <p>
            {
              comparator.compare({
                reference: source.frame,
                drawing: drawing.frame,
              }).explanation
            }
          </p>
          {Math.abs(
            source.frame.width / source.frame.height -
              drawing.frame.width / drawing.frame.height,
          ) > 0.1 && (
            <p className={styles.error}>
              These images have different proportions. Crop them to match before
              interpreting the overlay; the drawing is fitted inside the
              reference here.
            </p>
          )}
        </>
      )}
    </section>
  );
}
