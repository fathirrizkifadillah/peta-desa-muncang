/* ==========================================================================
   Peta Digital Desa Muncang — Service Worker (PWA Offline & Tile Cache)
   100% statis: mem-precache shell aplikasi, Leaflet lokal, ikon & semua data
   GeoJSON/JSON Desa Muncang agar tetap berjalan saat sinyal desa lemah/offline.
   ========================================================================== */

const VERSION = "v2";
const SHELL_CACHE = `muncang-shell-${VERSION}`;
const DATA_CACHE = `muncang-data-${VERSION}`;
const TILE_CACHE = `muncang-tiles-${VERSION}`;
const MAX_TILE_ENTRIES = 180;

const PRECACHE_SHELL = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./css/styles.css",
  "./js/config.js",
  "./js/app.js",
  "./vendor/leaflet/leaflet.css",
  "./vendor/leaflet/leaflet.js",
  "./assets/icon-muncang.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-512.png",
  "./assets/apple-touch-icon.png",
  "./assets/qr-peta-muncang.svg"
];

const PRECACHE_DATA = [
  "./data/batas-desa-muncang.geojson",
  "./data/batas-dusun-muncang.geojson",
  "./data/lokasi-desa.geojson",
  "./data/jalan-muncang.geojson",
  "./data/sungai-muncang.geojson",
  "./data/profil-desa-muncang.json"
];

const TILE_HOSTS = new Set([
  "tile.openstreetmap.org",
  "a.tile.openstreetmap.org",
  "b.tile.openstreetmap.org",
  "c.tile.openstreetmap.org",
  "tile.opentopomap.org",
  "a.tile.opentopomap.org",
  "b.tile.opentopomap.org",
  "c.tile.opentopomap.org",
  "server.arcgisonline.com"
]);

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    const data = await caches.open(DATA_CACHE);
    await Promise.all([
      shell.addAll(PRECACHE_SHELL),
      data.addAll(PRECACHE_DATA)
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  const valid = new Set([SHELL_CACHE, DATA_CACHE, TILE_CACHE]);
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys.map((key) => (valid.has(key) ? null : caches.delete(key)))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

async function trimTileCache() {
  const cache = await caches.open(TILE_CACHE);
  const keys = await cache.keys();
  if (keys.length <= MAX_TILE_ENTRIES) return;
  const excess = keys.length - MAX_TILE_ENTRIES;
  await Promise.all(keys.slice(0, excess).map((req) => cache.delete(req)));
}

async function networkFirstHtml(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) {
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (_err) {
    return (
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match("./index.html")) ||
      (await cache.match("./")) ||
      Response.error()
    );
  }
}

async function staleWhileRevalidate(request, cacheName, options = {}) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request, { ignoreSearch: Boolean(options.ignoreSearch) });

  const networkPromise = fetch(request)
    .then(async (res) => {
      if (res && (res.ok || res.type === "opaque")) {
        await cache.put(request, res.clone());
        if (options.trimTiles) {
          await trimTileCache();
        }
      }
      return res;
    })
    .catch(() => null);

  if (cached) {
    return cached;
  }

  const net = await networkPromise;
  return net || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // Live Copernicus DEM elevation API: never serve stale elevation
  if (url.hostname === "api.open-meteo.com") return;

  // Same-origin resources
  if (url.origin === self.location.origin) {
    // Admin portal stays network-first
    if (url.pathname.endsWith("/kelola.html") || url.pathname.endsWith("/kelola")) {
      event.respondWith(fetch(request).catch(() => caches.match(request)));
      return;
    }

    if (request.mode === "navigate" || (request.headers.get("accept") || "").includes("text/html")) {
      event.respondWith(networkFirstHtml(request));
      return;
    }

    if (url.pathname.includes("/data/")) {
      event.respondWith(staleWhileRevalidate(request, DATA_CACHE, { ignoreSearch: true }));
      return;
    }

    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
    return;
  }

  // Basemap tiles: cache up to MAX_TILE_ENTRIES for smooth offline panning
  if (TILE_HOSTS.has(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request, TILE_CACHE, { trimTiles: true }));
    return;
  }

  // Google Fonts: cache gracefully when available
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
  }
});
