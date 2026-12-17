import type { AssetStore } from "../../application/interfaces";
import type { ReleaseStatus, ReleaseInfo } from "../../domain/models";
export class BrowserAssetStore implements AssetStore {
  private async message(
    type: string,
    version?: string,
  ): Promise<ReleaseStatus> {
    if (!import.meta.env.PROD)
      throw Error("Offline installation is available in the built app.");
    if (!("serviceWorker" in navigator))
      throw Error("This browser does not support offline installation.");
    await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    const registration = await navigator.serviceWorker.ready;
    return new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => {
        channel.port1.close();
        reject(
          Error("Offline operation timed out. Check storage and connection."),
        );
      }, 60000);
      channel.port1.onmessage = (event) => {
        clearTimeout(timer);
        channel.port1.close();
        if (event.data.ok) resolve(event.data.result);
        else reject(Error(event.data.error));
      };
      registration.active!.postMessage({ type, version }, [channel.port2]);
    });
  }
  status() {
    return this.message("STATUS");
  }
  install(version: string) {
    return this.message("INSTALL", version);
  }
  async check(): Promise<ReleaseInfo> {
    const response = await fetch("/latest.json", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Cannot check for updates while offline.");
    const data = (await response.json()) as ReleaseInfo;
    if (!/^[a-zA-Z0-9-]+$/.test(data.version))
      throw Error("Invalid release metadata");
    return data;
  }
  async apply(version: string) {
    await this.message("APPLY", version);
  }
}
