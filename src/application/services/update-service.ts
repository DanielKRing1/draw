import type { AssetStore } from "../interfaces";
export type UpdatePhase =
  | "checking"
  | "downloading"
  | "saving"
  | "applying"
  | "reloading"
  | "current";
/** Service: one user action coordinates verified download, save, selection and restart. */
export class UpdateService {
  constructor(private assets: AssetStore) {}
  status() {
    return this.assets.status();
  }
  download(version: string) {
    return this.assets.install(version);
  }
  async update(
    runningVersion: string,
    save: () => Promise<void>,
    restart: () => void,
    progress: (phase: UpdatePhase) => void,
  ) {
    progress("checking");
    const latest = await this.assets.check();
    const current = await this.assets.status();
    if (
      latest.version === runningVersion &&
      current.selected === runningVersion &&
      current.ready
    ) {
      progress("current");
      return current;
    }
    progress("downloading");
    const downloaded = await this.assets.install(latest.version);
    progress("saving");
    await save();
    progress("applying");
    if (downloaded.pending === latest.version)
      await this.assets.apply(latest.version);
    else if (downloaded.selected !== latest.version || !downloaded.ready)
      throw Error("The update is not ready. Your running page has been kept.");
    progress("reloading");
    restart();
    return { selected: latest.version, pending: null, ready: true };
  }
}
