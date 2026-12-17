import { useEffect, useRef, useState } from "react";
import type { ReleaseStatus } from "../domain/models";
import type { UpdateService } from "../application/services/update-service";
/** UI workflow state; file policy stays behind UpdateService/AssetStore. */
export function useOffline(updates: UpdateService, save: () => Promise<void>) {
  const [state, setState] = useState<ReleaseStatus | null>(null),
    [text, setText] = useState("Preparing offline files…"),
    [busy, setBusy] = useState(true);
  const running = useRef(false);
  useEffect(() => {
    let active = true;
    let initialized = false;
    let lastCheck = -Infinity;
    const intervalMs = 5 * 60 * 1000;
    const check = async () => {
      if (
        !active ||
        !initialized ||
        running.current ||
        !navigator.onLine ||
        document.visibilityState !== "visible" ||
        performance.now() - lastCheck < intervalMs
      )
        return;
      running.current = true;
      lastCheck = performance.now();
      setBusy(true);
      try {
        const next = await updates.stageUpdate();
        if (active && next.ready) {
          setState(next);
          setText(
            next.selected === __APP_VERSION__
              ? "Ready to use offline"
              : "Update ready. It will open the next time you load the app.",
          );
        }
      } catch {
        // Optional background update: keep the current page and usable files.
      } finally {
        running.current = false;
        if (active) setBusy(false);
      }
    };
    void (async () => {
      try {
        let next = await updates.status();
        if (!next.selected) next = await updates.download(__APP_VERSION__);
        if (active) {
          setState(next);
          setText(
            next.ready ? "Ready to use offline" : "Offline files need repair",
          );
        }
      } catch (e) {
        if (active)
          setText(
            e instanceof Error ? e.message : "Offline installation unavailable",
          );
      } finally {
        if (active) {
          initialized = true;
          setBusy(false);
          void check();
        }
      }
    })();
    const visibility = () => void check();
    const online = () => {
      lastCheck = -Infinity;
      void check();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", online);
    const timer = setInterval(visibility, intervalMs);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", online);
    };
  }, [updates]);
  const run = async (action: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setText(e instanceof Error ? e.message : "Offline operation failed");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  return {
    state,
    text,
    busy,
    update: () =>
      run(async () => {
        setState(
          await updates.update(
            __APP_VERSION__,
            save,
            () => location.reload(),
            (phase) => {
              setText(
                {
                  checking: "Checking for updates…",
                  downloading: "Downloading and verifying update files…",
                  saving: "Saving your study…",
                  applying: "Applying update…",
                  reloading: "Reloading the updated app…",
                  current: "You have the latest version.",
                }[phase],
              );
            },
          ),
        );
      }),
    repair: () =>
      run(async () => {
        const next = await updates.download(state?.selected ?? __APP_VERSION__);
        setState(next);
        setText(
          next.ready ? "Ready to use offline" : "Offline files need repair",
        );
      }),
  };
}
export type OfflineControls = ReturnType<typeof useOffline>;
