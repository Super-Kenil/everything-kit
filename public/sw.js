/* Everything Kit Service Worker
 * Template stamped during `scripts/post-export.mjs` with the build version
 * and core app-shell precache list.
 */

const CACHE_VERSION = "__EK_CACHE_VERSION__";
const PRECACHE_URLS = /*__EK_PRECACHE_URLS__*/[];

const IS_STAMPED = false;
const SHELL_CACHE = `ek-shell-${CACHE_VERSION}`;
const PAGES_CACHE = `ek-pages-${CACHE_VERSION}`;
const ASSETS_CACHE = "ek-assets-v1";
const STATIC_CACHE = "ek-static-v1";

const KEEP_CACHES = new Set([SHELL_CACHE, PAGES_CACHE, ASSETS_CACHE, STATIC_CACHE]);

const MAX_PAGES = 60;
const MAX_ASSETS = 300;
const MAX_STATIC = 150;

const BYPASS_PATHS = new Set(["/sw.js", "/version.json", "/_headers", "/_redirects"]);
const STATIC_EXACT = new Set([
  "/favicon.ico",
  "/favicon.svg",
  "/logo.svg",
  "/og-image.png",
  "/pdf.worker.min.mjs",
  "/manifest.webmanifest",
]);

function isCacheableResponse(res, { requireHtml = false, forbidHtml = false, forbidRedirect = false } = {}) {
  if (!res || !res.ok || res.type !== "basic") return false;
  if (forbidRedirect && res.redirected) return false;
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (requireHtml && !ct.includes("text/html")) return false;
  if (forbidHtml && ct.includes("text/html")) return false;
  return true;
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  const excess = keys.length - maxEntries;
  if (excess <= 0) return;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

async function putTrimmed(cacheName, key, response, maxEntries) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(key, response);
    await trimCache(cacheName, maxEntries);
  } catch {
    // Ignore quota or storage errors so requests never fail.
  }
}

self.addEventListener("install", (event) => {
  if (!IS_STAMPED || PRECACHE_URLS.length === 0) {
    self.skipWaiting();
    return;
  }

  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      const requests = PRECACHE_URLS.map((url) =>
        url.startsWith("/c/") || url.startsWith("/assets/")
          ? new Request(url)
          : new Request(url, { cache: "reload" }),
      );
      await cache.addAll(requests);
      if (!self.registration.active) {
        await self.skipWaiting();
      }
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("ek-") && !KEEP_CACHES.has(key))
          .map((key) => caches.delete(key)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function handleNavigation(request, pathname) {
  let writePromise = Promise.resolve();
  const response = (async () => {
    try {
      const res = await fetch(request);
      if (isCacheableResponse(res, { requireHtml: true, forbidRedirect: true })) {
        writePromise = putTrimmed(PAGES_CACHE, pathname, res.clone(), MAX_PAGES);
      }
      return res;
    } catch {
      const pagesCache = await caches.open(PAGES_CACHE);
      const cachedPage = await pagesCache.match(pathname);
      if (cachedPage) return cachedPage;

      const shellCache = await caches.open(SHELL_CACHE);
      const cachedShell = await shellCache.match(pathname);
      if (cachedShell) return cachedShell;

      const offline = await shellCache.match("/offline.html");
      if (offline) return offline;

      return new Response("Offline", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  })();
  return { response, work: response.then(() => writePromise, () => writePromise) };
}

function handleImmutableAsset(request) {
  let writePromise = Promise.resolve();
  const response = (async () => {
    const cached =
      (await (await caches.open(ASSETS_CACHE)).match(request)) ||
      (await (await caches.open(SHELL_CACHE)).match(request));
    if (cached) return cached;

    const res = await fetch(request);
    if (isCacheableResponse(res, { forbidHtml: true })) {
      writePromise = putTrimmed(ASSETS_CACHE, request, res.clone(), MAX_ASSETS);
    }
    return res;
  })();
  return { response, work: response.then(() => writePromise, () => writePromise) };
}

function handleSemiStatic(request) {
  const networkWork = fetch(request)
    .then(async (res) => {
      if (isCacheableResponse(res, { forbidHtml: true })) {
        await putTrimmed(STATIC_CACHE, request, res.clone(), MAX_STATIC);
      }
      return res;
    })
    .catch(() => null);

  const response = (async () => {
    const cached =
      (await (await caches.open(STATIC_CACHE)).match(request)) ||
      (await (await caches.open(SHELL_CACHE)).match(request));
    if (cached) return cached;

    const fresh = await networkWork;
    if (fresh) return fresh;
    return new Response("Offline", { status: 503 });
  })();

  return { response, work: networkWork };
}

self.addEventListener("fetch", (event) => {
  if (!IS_STAMPED) return;

  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== "https:" && url.protocol !== "http:") return;
  if (BYPASS_PATHS.has(url.pathname) || url.searchParams.has("__one_skew")) return;

  let handled;
  if (request.mode === "navigate") {
    handled = handleNavigation(request, url.pathname);
  } else if (url.pathname.startsWith("/c/") || url.pathname.startsWith("/assets/")) {
    handled = handleImmutableAsset(request);
  } else if (
    url.pathname.startsWith("/fonts/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/screenshots/") ||
    STATIC_EXACT.has(url.pathname)
  ) {
    handled = handleSemiStatic(request);
  } else {
    return;
  }

  event.respondWith(handled.response);
  event.waitUntil(handled.work);
});
