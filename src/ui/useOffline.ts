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
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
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
