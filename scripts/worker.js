const prefix = "aura1000-shell-";
const cacheName = prefix + version;
const allowed = new Set(assets);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(cacheName)
      .then((cache) =>
        cache.addAll(
          assets.map(
            (path) =>
              new Request(new URL(path, self.location.origin), {
                credentials: "omit",
                cache: "reload",
                redirect: "error",
              }),
          ),
        ),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith(prefix) && name !== cacheName)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (
    request.method !== "GET" ||
    request.headers.has("authorization") ||
    request.headers.has("rsc")
  )
    return;
  const url = new URL(request.url);
  if (
    url.origin !== self.location.origin ||
    url.search ||
    !allowed.has(url.pathname)
  )
    return;
  if (url.pathname === "/" && request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const saved = await cache.match(url.pathname);
      if (url.pathname !== "/" && saved) return saved;
      try {
        return await fetch(request);
      } catch (error) {
        if (saved) return saved;
        throw error;
      }
    })(),
  );
});
