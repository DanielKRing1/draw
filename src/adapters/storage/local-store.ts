import { openDB, type DBSchema } from "idb";
import type {
  ProcessingCache,
  StudyRepository,
} from "../../application/interfaces";
import type {
  ForegroundMask,
  Interpretation,
  SourceImage,
  Study,
} from "../../domain/models";
import { interpretationBytes } from "../../domain/modes";
interface CacheEntry {
  key: string;
  result?: Interpretation;
  mask?: ForegroundMask;
  bytes: number;
  touched: number;
}
interface DrawingDB extends DBSchema {
  cache: { key: string; value: CacheEntry };
  sources: { key: string; value: SourceImage };
  studies: { key: string; value: Study };
  settings: { key: string; value: number };
}
const DEFAULT_LIMIT = 96 * 1024 * 1024;
/** Storage adapter: transactionally byte-bounded LRU; personal data is stored separately. */
export class LocalStore implements ProcessingCache, StudyRepository {
  private db;
  constructor(name = "drawing-personal-v1") {
    this.db = openDB<DrawingDB>(name, 1, {
      upgrade(db) {
        db.createObjectStore("cache", { keyPath: "key" });
        db.createObjectStore("sources", { keyPath: "id" });
        db.createObjectStore("studies", { keyPath: "sourceId" });
        db.createObjectStore("settings");
      },
    });
  }
  private async entry(key: string) {
    const db = await this.db,
      tx = db.transaction(["cache", "settings"], "readwrite"),
      entry = await tx.objectStore("cache").get(key);
    if (entry) {
      const tick = ((await tx.objectStore("settings").get("clock")) ?? 0) + 1;
      await tx.objectStore("settings").put(tick, "clock");
      await tx.objectStore("cache").put({ ...entry, touched: tick });
    }
    await tx.done;
    return entry;
  }
  async get(key: string) {
    return (await this.entry(key))?.result ?? null;
  }
  async getMask(key: string) {
    return (await this.entry(key))?.mask ?? null;
  }
  async put(result: Interpretation) {
    return this.putEntry({
      key: result.key,
      result,
      bytes: interpretationBytes(result),
    });
  }
  async putMask(key: string, mask: ForegroundMask) {
    const bytes =
      mask.alpha.byteLength +
      new TextEncoder().encode(
        JSON.stringify({ key, width: mask.width, height: mask.height }),
      ).byteLength;
    return this.putEntry({ key, mask, bytes });
  }
  private async putEntry(entry: Omit<CacheEntry, "touched">) {
    const db = await this.db,
      tx = db.transaction(["cache", "settings"], "readwrite"),
      store = tx.objectStore("cache"),
      settings = tx.objectStore("settings");
    const limit = (await settings.get("limit")) ?? DEFAULT_LIMIT,
      bytes = entry.bytes;
    if (bytes > limit) {
      await tx.done;
      return false;
    }
    const tick = ((await settings.get("clock")) ?? 0) + 1;
    await settings.put(tick, "clock");
    await store.put({ ...entry, touched: tick });
    const all = (await store.getAll()).sort((a, b) => a.touched - b.touched);
    let used = all.reduce((n, e) => n + e.bytes, 0);
    for (const e of all) {
      if (used <= limit) break;
      await store.delete(e.key);
      used -= e.bytes;
    }
    await tx.done;
    return true;
  }
  async stats() {
    const db = await this.db,
      tx = db.transaction(["cache", "settings"], "readonly");
    const entries = await tx.objectStore("cache").getAll(),
      limit = (await tx.objectStore("settings").get("limit")) ?? DEFAULT_LIMIT;
    await tx.done;
    return {
      bytes: entries.reduce((n, e) => n + e.bytes, 0),
      entries: entries.length,
      limit,
    };
  }
  async setLimit(bytes: number) {
    if (!Number.isFinite(bytes) || bytes < 0)
      throw Error("Invalid cache limit");
    bytes = Math.floor(bytes);
    const db = await this.db,
      tx = db.transaction(["cache", "settings"], "readwrite");
    await tx.objectStore("settings").put(bytes, "limit");
    const all = (await tx.objectStore("cache").getAll()).sort(
      (a, b) => a.touched - b.touched,
    );
    let used = all.reduce((n, e) => n + e.bytes, 0);
    for (const e of all) {
      if (used <= bytes) break;
      await tx.objectStore("cache").delete(e.key);
      used -= e.bytes;
    }
    await tx.done;
    return this.stats();
  }
  async clear() {
    await (await this.db).clear("cache");
  }
  async saveSource(source: SourceImage) {
    await (await this.db).put("sources", source);
  }
  async sources() {
    return (await (await this.db).getAll("sources")).sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  }
  async saveStudy(study: Study) {
    await (await this.db).put("studies", study);
  }
  async study(id: string) {
    return (await (await this.db).get("studies", id)) ?? null;
  }
  async close() {
    (await this.db).close();
  }
}
