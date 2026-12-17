/* Browser adapter: immutable app files, verified release installation, deliberate updates. */
const ASSETS = "drawing-app-assets-v1",
  MANIFESTS = "drawing-manifests-v1";
const database = new Promise((resolve, reject) => {
  const req = indexedDB.open("drawing-release-meta", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("state");
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function state(change) {
  const db = await database;
  return new Promise((resolve, reject) => {
    const tx = db.transaction("state", change ? "readwrite" : "readonly"),
      store = tx.objectStore("state"),
      req = store.get("release");
    let result;
    req.onsuccess = () => {
      try {
        result = req.result ?? { selected: null, pending: null };
        if (change) {
          result = change(result);
          store.put(result, "release");
        }
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
const hash = async (buffer) =>
  Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
const manifestUrl = (version) => `/releases/${version}.json`;
async function manifest(version) {
  const response = await (
    await caches.open(MANIFESTS)
  ).match(manifestUrl(version));
  return response ? response.json() : null;
}
async function valid(response, asset) {
  if (!response?.ok) return false;
  const data = await response.clone().arrayBuffer();
  return data.byteLength === asset.bytes && (await hash(data)) === asset.sha256;
}
async function complete(version) {
  if (!version) return false;
  const m = await manifest(version);
  if (!m) return false;
  const cache = await caches.open(ASSETS);
  for (const asset of m.assets)
    if (!(await valid(await cache.match(asset.url), asset))) return false;
  return true;
}
async function status() {
  const s = await state();
  return { ...s, ready: await complete(s.selected) };
}
async function install(version) {
  if (!/^[a-zA-Z0-9-]+$/.test(version)) throw Error("Invalid release version");
  const response = await fetch(manifestUrl(version), { cache: "no-store" });
  if (!response.ok) throw Error("Release files are unavailable");
  const m = await response.json();
  if (
    m.version !== version ||
    !Array.isArray(m.assets) ||
    !m.assets.length ||
    !m.assets.some((a) => a.url === m.entry)
  )
    throw Error("Invalid release manifest");
  const cache = await caches.open(ASSETS);
  for (const asset of m.assets) {
    if (
      typeof asset.url !== "string" ||
      !asset.url.startsWith("/") ||
      asset.url.startsWith("//") ||
      asset.url.includes("..") ||
      new URL(asset.url, self.location.origin).origin !==
        self.location.origin ||
      !/^[a-f0-9]{64}$/.test(asset.sha256) ||
      !Number.isSafeInteger(asset.bytes) ||
      asset.bytes < 0
    )
      throw Error("Invalid asset");
    if (await valid(await cache.match(asset.url), asset)) continue;
    const file = await fetch(asset.url, { cache: "no-store" });
    if (!(await valid(file, asset)))
      throw Error(
        "A downloaded file failed verification. Your current release is unchanged.",
      );
    await cache.put(asset.url, file);
  }
  await (
    await caches.open(MANIFESTS)
  ).put(
    manifestUrl(version),
    new Response(JSON.stringify(m), {
      headers: { "Content-Type": "application/json" },
    }),
  );
  if (!(await complete(version)))
    throw Error("Release installation is incomplete");
  await state((s) =>
    !s.selected
      ? { selected: version, pending: null }
      : s.selected === version
        ? s
        : { ...s, pending: version },
  );
  return status();
}
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("message", (event) => {
  event.waitUntil(
    (async () => {
      try {
        let result;
        const { type, version } = event.data;
        if (type === "STATUS") result = await status();
        else if (type === "INSTALL") result = await install(version);
        else if (type === "APPLY") {
          if (!(await complete(version)))
            throw Error("Download the complete update first");
          await state((s) => {
            if (s.selected === version) return s;
            if (s.pending !== version)
              throw Error("This update is no longer pending");
            return { selected: version, pending: null };
          });
          result = await status();
        } else throw Error("Unknown offline operation");
        event.ports[0]?.postMessage({ ok: true, result });
      } catch (error) {
        event.ports[0]?.postMessage({ ok: false, error: error.message });
      }
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== "GET")
    return;
  if (url.pathname === "/latest.json") {
    event.respondWith(fetch(event.request, { cache: "no-store" }));
    return;
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(ASSETS);
      let path = url.pathname;
      if (event.request.mode === "navigate") {
        const s = await state();
        if (!s.selected) return fetch(event.request);
        let m = await manifest(s.selected);
        if (!m) {
          try {
            await install(s.selected);
            m = await manifest(s.selected);
          } catch {
            /* Keep selected version; never substitute an unrelated HTML release. */
          }
        }
        if (!m)
          return new Response(
            "Offline app files are missing. Reconnect to repair this installation.",
            { status: 503 },
          );
        path = m.entry;
      }
      const cached = await cache.match(path);
      if (cached) return cached;
      const response = await fetch(
        path === url.pathname ? event.request : path,
      );
      const s = await state();
      for (const version of [s.selected, s.pending]) {
        if (!version) continue;
        const m = await manifest(version),
          asset = m?.assets.find((a) => a.url === path);
        if (asset) {
          if (!(await valid(response, asset)))
            return new Response("App file verification failed", {
              status: 503,
            });
          await cache.put(path, response.clone());
          break;
        }
      }
      return response;
    })(),
  );
});
