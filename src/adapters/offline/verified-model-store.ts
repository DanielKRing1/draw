import type { ModelResourceStore } from "../../application/interfaces";
import type { ModelResource } from "../../domain/models";

/** Adapter: optional model bytes live separately from releases and disposable results. */
export class VerifiedModelStore implements ModelResourceStore {
  private readonly cacheName = "drawing-optional-models-v1";
  async storedBytes() {
    const cache = await caches.open(this.cacheName);
    let total = 0;
    for (const key of await cache.keys()) {
      const response = await cache.match(key);
      if (response) total += (await response.blob()).size;
    }
    return total;
  }
  async clear() {
    await caches.delete(this.cacheName);
  }
  async read(
    resource: ModelResource,
    signal: AbortSignal,
  ): Promise<Uint8Array> {
    const url = new URL(resource.url, globalThis.location.origin);
    if (
      url.origin !== globalThis.location.origin ||
      !/^\/models\/[\w.-]+$/.test(url.pathname) ||
      !/^[a-f0-9]{64}$/.test(resource.sha256)
    )
      throw Error("Invalid model resource");
    const cache = await caches.open(this.cacheName);
    const verify = async (response: Response) => {
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      signal.throwIfAborted();
      if (bytes.byteLength !== resource.bytes) return null;
      const digest = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (b) => b.toString(16).padStart(2, "0"),
      ).join("");
      return digest === resource.sha256 ? new Uint8Array(bytes) : null;
    };
    signal.throwIfAborted();
    const cached = await cache.match(url.href);
    if (cached) {
      const data = await verify(cached);
      if (data) return data;
      await cache.delete(url.href);
    }
    let response: Response;
    try {
      response = await fetch(url, { cache: "no-store", signal });
    } catch (error) {
      signal.throwIfAborted();
      throw Error(
        "This model is not saved offline yet. Reconnect and select it again to download it.",
        { cause: error },
      );
    }
    const data = await verify(response);
    if (!data)
      throw Error(
        "Model download failed verification. Reconnect and select it again.",
      );
    signal.throwIfAborted();
    try {
      // A complete verified Response is committed atomically; aborted downloads never enter the cache.
      await cache.put(url.href, new Response(data.slice().buffer));
    } catch (error) {
      throw Error(
        "There is not enough browser storage to save this model for offline use. Free space and try again.",
        { cause: error },
      );
    }
    signal.throwIfAborted();
    return data;
  }
}
