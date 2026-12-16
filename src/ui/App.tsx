import { useEffect, useRef, useState } from "react";
import type {
  ImageSource,
  StudyRepository,
  ProcessingCache,
  DrawingComparator,
  ModelResourceStore,
} from "../application/interfaces";
import type { InterpretationService } from "../application/services/interpretation-service";
import type { UpdateService } from "../application/services/update-service";
import type { SourceImage, Study, Interpretation } from "../domain/models";
import { migrateStudy } from "../domain/modes";
import { Workspace } from "./Workspace";
import { Settings } from "./Settings";
import { Comparison } from "./Comparison";
import { useOffline } from "./useOffline";
import styles from "./App.module.css";
interface Dependencies {
  source: ImageSource;
  repository: StudyRepository;
  cache: ProcessingCache;
  models: ModelResourceStore;
  interpretation: InterpretationService;
  comparator: DrawingComparator;
  updates: UpdateService;
}
const fresh = (source: SourceImage): Study => ({
  id: source.id,
  sourceId: source.id,
  mode: "tones",
  details: {},
  guides: {},
});
export function App({ services: s }: { services: Dependencies }) {
  const [source, setSource] = useState<SourceImage | null>(null),
    [saved, setSaved] = useState<SourceImage[]>([]),
    [study, setStudy] = useState<Study | null>(null),
    [result, setResult] = useState<Interpretation | null>(null);
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState(""),
    [settings, setSettings] = useState(false),
    [comparison, setComparison] = useState(false);
  const epoch = useRef(0),
    studyRef = useRef(study);
  studyRef.current = study;
  const offline = useOffline(s.updates, async () => {
    if (studyRef.current) await s.repository.saveStudy(studyRef.current);
  });
  const report = (e: unknown) =>
    setError(
      e instanceof Error ? e.message : "Something could not be completed.",
    );
  const activate = async (image: SourceImage) => {
    const ticket = ++epoch.current;
    s.interpretation.cancel();
    setResult(null);
    const previous = await s.repository.study(image.id);
    if (ticket !== epoch.current) return;
    setSource(image);
    setStudy(previous ? migrateStudy(previous) : fresh(image));
  };
  useEffect(() => {
    void s.repository
      .sources()
      .then(async (images) => {
        setSaved(images);
        if (images[0] && epoch.current === 0) await activate(images[0]);
      })
      .catch(report);
    return () => s.interpretation.cancel();
  }, [s]);
  useEffect(() => {
    if (!source || !study) return;
    let active = true;
    setBusy(true);
    setStatus("");
    setError("");
    setResult(null);
    const timer = setTimeout(() => {
      void s.interpretation
        .reduce({
          sourceId: source.id,
          frame: source.frame,
          mode: study.mode,
          detail: study.details[study.mode],
          removeBackground: study.removeBackground,
          preserveInk: study.preserveInk,
          palette: study.palette,
          lineMethod: study.lineMethod,
          guides: study.guides[study.mode] ?? [],
        })
        .then(({ result: next, cached, stored, cacheError }) => {
          if (!active) return;
          setResult(next);
          setStatus(
            cached
              ? "From local cache"
              : stored
                ? "Processed on your device · cached"
                : "Processed on your device · not cached",
          );
          if (cacheError) setError(cacheError);
        })
        .catch((e) => {
          if (active && e?.name !== "AbortError") report(e);
        })
        .finally(() => {
          if (active) {
            setBusy(false);
          }
        });
    }, 120);
    return () => {
      active = false;
      clearTimeout(timer);
      s.interpretation.cancel();
    };
  }, [
    source,
    study?.mode,
    study?.details,
    study?.guides,
    study?.removeBackground,
    study?.preserveInk,
    study?.palette,
    study?.lineMethod,
    s,
  ]);
  useEffect(() => {
    if (study)
      void s.repository
        .saveStudy(study)
        .catch(() =>
          setError(
            "Your work is visible, but could not be saved locally. Browser storage may be full.",
          ),
        );
  }, [study, s]);
  const importImage = async (file: File, drawing = false) => {
    const ticket = ++epoch.current;
    setError("");
    try {
      const image = await s.source.read({
        name: file.name,
        mime: file.type,
        bytes: new Uint8Array(await file.arrayBuffer()),
      });
      if (ticket !== epoch.current) return;
      if (drawing) {
        setStudy((current) =>
          current ? { ...current, drawing: image } : current,
        );
        setComparison(true);
        return;
      }
      const previous = await s.repository.study(image.id);
      if (ticket !== epoch.current) return;
      s.interpretation.cancel();
      setSource(image);
      setStudy(previous ? migrateStudy(previous) : fresh(image));
      setResult(null);
      try {
        await s.repository.saveSource(image);
        setSaved(await s.repository.sources());
      } catch {
        setError(
          "Image is open but could not be saved locally. Browser storage may be full.",
        );
      }
    } catch (e) {
      report(e);
    }
  };
  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <a className={styles.brand} href="/" aria-label="Perspectives home">
          <span className={styles.mark}>◒</span> perspectives
          <span className={styles.edition}>A DRAWING COMPANION</span>
        </a>
        <button
          onClick={() => {
            setSettings(!settings);
          }}
          aria-expanded={settings}
        >
          Settings
        </button>
      </header>
      <main>
        <section className={styles.intro}>
          <div>
            <p className={styles.eyebrow}>LEARN TO SEE, YOUR WAY</p>
            <h1>
              One image.
              <br />
              <em>Many ways to notice.</em>
            </h1>
          </div>
          <p>
            Find the big shapes. Follow an edge. Notice the space between
            things. Choose a view that helps you begin.
          </p>
        </section>
        {settings && (
          <Settings
            cache={s.cache}
            models={s.models}
            offline={offline}
            revision={result?.key ?? ""}
          />
        )}
        <section className={styles.sourceBar}>
          <div>
            <span className={styles.step}>01</span>
            <strong>Your image</strong>
            <span className={styles.filename}>
              {source?.name ?? "Choose a photo or an image to begin"}
            </span>
          </div>
          <div className={styles.sourceActions}>
            {saved.length > 0 && (
              <select
                aria-label="Saved images"
                value={source?.id ?? ""}
                onChange={(e) => {
                  const image = saved.find((a) => a.id === e.target.value);
                  if (image) void activate(image).catch(report);
                }}
              >
                <option value="" disabled>
                  Saved images
                </option>
                {saved.map((image) => (
                  <option key={image.id} value={image.id}>
                    {image.name}
                  </option>
                ))}
              </select>
            )}
            <label className={styles.upload}>
              {source ? "Change image" : "Choose image"}
              <input
                aria-label="Choose reference image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importImage(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </section>
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        {!source && (
          <section className={styles.empty}>
            <div className={styles.stillLife}>
              <i />
              <b />
              <span />
            </div>
            <h2>Start with something you’re curious about.</h2>
            <p>
              A face, a room, a plant, an everyday object.
              <br />
              Your image stays on this device.
            </p>
            <p className={styles.small}>PNG, JPEG or WebP · up to 25 MB</p>
          </section>
        )}
        {source && study && (
          <>
            <Workspace
              source={source}
              study={study}
              result={result}
              busy={busy}
              status={status}
              setStudy={setStudy}
            />
            <section className={styles.draw}>
              <div>
                <p className={styles.eyebrow}>03 / MAKE IT YOUR OWN</p>
                <h2>Take a look. Then take a pencil.</h2>
                <p>
                  Draw on paper or in your favorite drawing app. Switch views
                  whenever you need a new way in.
                </p>
              </div>
              <label className={styles.upload}>
                Upload your drawing
                <input
                  aria-label="Upload drawing"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void importImage(f, true);
                    e.target.value = "";
                  }}
                />
              </label>
              {study.drawing && (
                <button onClick={() => setComparison(!comparison)}>
                  {comparison ? "Hide comparison" : "Show comparison"}
                </button>
              )}
            </section>
            {study.drawing && comparison && (
              <Comparison
                key={`${source.id}-${study.drawing.id}`}
                source={source}
                drawing={study.drawing}
                comparator={s.comparator}
              />
            )}
          </>
        )}
      </main>
      <footer className={styles.footer}>
        <span>perspectives / a different way in</span>
        <span>
          {offline.state?.ready ? "Available offline" : "On-device processing"}
        </span>
      </footer>
    </div>
  );
}
