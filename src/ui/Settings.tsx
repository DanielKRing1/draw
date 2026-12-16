import { useEffect, useState } from "react";
import type {
  ModelResourceStore,
  ProcessingCache,
} from "../application/interfaces";
import type { CacheStats } from "../domain/models";
import type { OfflineControls } from "./useOffline";
import styles from "./App.module.css";
const mb = (n: number) => (n / 1024 / 1024).toFixed(1);
export function Settings({
  cache,
  models,
  offline,
  revision,
}: {
  cache: ProcessingCache;
  models: ModelResourceStore;
  offline: OfflineControls;
  revision: string;
}) {
  const [stats, setStats] = useState<CacheStats | null>(null),
    [modelBytes, setModelBytes] = useState<number | null>(null),
    [limit, setLimit] = useState("96"),
    [message, setMessage] = useState("");
  const report = (e: unknown) =>
    setMessage(e instanceof Error ? e.message : "Storage operation failed.");
  useEffect(() => {
    void cache
      .stats()
      .then((value) => {
        setStats(value);
        setLimit(String(value.limit / 1024 / 1024));
      })
      .catch(report);
  }, [cache]);
  useEffect(() => {
    void cache.stats().then(setStats).catch(report);
    void models.storedBytes().then(setModelBytes).catch(report);
  }, [cache, models, revision]);
  const refresh = () => cache.stats().then(setStats);
  return (
    <section className={styles.settings} aria-label="Settings">
      <div>
        <h2>Local storage</h2>
        <p>
          {stats
            ? `${mb(stats.bytes)} MB used · ${stats.entries} cached items`
            : "Reading storage…"}
        </p>
        <label>
          Result cache limit (MB)
          <input
            type="number"
            min="0"
            max="2048"
            value={limit}
            disabled={!stats}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <button
          disabled={!stats}
          onClick={() => {
            const n = Number(limit);
            if (!Number.isFinite(n) || n < 0 || n > 2048) {
              setMessage("Choose a cache limit from 0 to 2048 MB.");
              return;
            }
            void cache
              .setLimit(n * 1024 * 1024)
              .then(() => refresh())
              .catch(report);
          }}
        >
          Save limit
        </button>{" "}
        <button
          onClick={() =>
            void cache
              .clear()
              .then(() => refresh())
              .catch(report)
          }
        >
          Clear processed views
        </button>
        <p className={styles.small}>
          Processed views and cutout masks share this limit. Least recently used
          items are removed when it is reached. Originals and drawings are
          stored separately and kept when views are cleared. A view larger than
          the limit stays visible without being cached.
        </p>
        <button
          onClick={() =>
            void (navigator.storage?.persist?.() ?? Promise.resolve(false))
              .then((ok) =>
                setMessage(
                  ok
                    ? "Browser granted persistent storage."
                    : "Browser did not grant persistent storage.",
                ),
              )
              .catch(report)
          }
        >
          Request persistent storage
        </button>
        <p className={styles.small}>
          Your browser can otherwise clear local data. Keep your original files.
        </p>
        <h3>Optional processing models</h3>
        <p>
          {modelBytes === null
            ? "Reading model storage…"
            : `${mb(modelBytes)} MB saved separately`}
        </p>
        <button
          onClick={() =>
            void models
              .clear()
              .then(() => models.storedBytes())
              .then(setModelBytes)
              .catch(report)
          }
        >
          Remove downloaded models
        </button>
        <p className={styles.small}>
          Selecting a model downloads it when needed. After a successful
          download it can process new images offline. Removing models keeps
          originals, drawings and processed views; new processing with that
          model needs another download. The app's offline indicator covers its
          core files, not optional models.
        </p>
        {message && <p role="status">{message}</p>}
      </div>
      <div>
        <h2>Offline app & updates</h2>
        <p role="status">{offline.text}</p>
        <p className={styles.small}>
          One click checks for updates, downloads missing files, saves your
          study and reloads if needed. If you are already up to date, nothing
          reloads. Failed downloads keep the working version.
        </p>
        <button disabled={offline.busy} onClick={() => void offline.update()}>
          Check, download & apply updates
        </button>
        {!offline.state?.ready && (
          <button disabled={offline.busy} onClick={() => void offline.repair()}>
            Repair offline files
          </button>
        )}
        <p className={styles.small}>
          All image processing stays on this device. No account or application
          server.
        </p>
      </div>
    </section>
  );
}
