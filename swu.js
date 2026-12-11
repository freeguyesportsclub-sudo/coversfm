/* =====================================================================
   Lovify service worker
   ---------------------------------------------------------------------
   ON EVERY DEPLOY: change BUILD below (any new string). That is the ONLY
   version number you maintain. Changing it makes the browser install this
   worker, which cleans up old caches and takes over open pages.

   What this worker does
   - App code (HTML, JS modules, CSS, JSON): always asks the server first,
     with { cache: "no-cache" } so the browser HTTP cache must revalidate
     (cheap 304 when unchanged, full download when changed). It never serves
     a stale copy while the network works, so HTML / CSS / every ES module
     always come from the same live deployment.
   - Cache Storage is used ONLY as an offline fallback, and only the current
     build's cache exists: every older "lovify-*" cache is deleted.
   - Images, video, fonts, Supabase, audio, CDN scripts: left alone
     (not intercepted at all).
   - Never touches localStorage / IndexedDB / cookies, so Supabase auth
     sessions are untouched. Never reloads pages itself, so playback is
     never interrupted by the worker (the page decides when to reload).
   ===================================================================== */

const BUILD = "2026-11-07.3";
const CACHE_PREFIX = "lovify-5";
const CACHE = `${CACHE_PREFIX}${BUILD}`;

/* ---------- install: take over as soon as possible ---------- */
self.addEventListener("install", (event) => {
  // Do not sit in "waiting" behind open tabs / the installed PWA window.
  self.skipWaiting();

  // Best-effort offline copy of the homepage. A failure here must never
  // block the update, so it is fully swallowed.
  event.waitUntil(
    (async () => {
      try {
        const response = await fetch("/", { cache: "reload" });
        if (response.ok) {
          const cache = await caches.open(CACHE);
          await cache.put("/", response);
        }
      } catch (error) {
        /* offline during install: fine */
      }
    })()
  );
});

/* ---------- activate: remove outdated Lovify caches, claim pages ---------- */
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

/* ---------- messages from the page ---------- */
self.addEventListener("message", (event) => {
  const data = event.data || {};

  if (data.type === "SKIP_WAITING") {
    self.skipWaiting(); // kept for compatibility with older page code
  }

  if (data.type === "GET_BUILD" && event.source) {
    event.source.postMessage({ type: "BUILD", build: BUILD });
  }
});

/* ---------- fetch ---------- */
function isAppCode(request, url) {
  if (request.mode === "navigate") return true;

  const destination = request.destination;
  if (
    destination === "script" ||
    destination === "style" ||
    destination === "manifest" ||
    destination === "worker"
  ) {
    return true;
  }

  return /\.(?:m?js|css|json|webmanifest|html?)$/i.test(url.pathname);
}

async function remember(request, url, response) {
  try {
    const cache = await caches.open(CACHE);
    const forHome = response.clone();

    await cache.put(request.url, response);

    // Keep the homepage under "/" ONLY when the homepage itself was loaded
    // (not about.html, terms.html, ...), so the offline fallback is right.
    if (
      request.mode === "navigate" &&
      (url.pathname === "/" || url.pathname === "/index.html")
    ) {
      await cache.put("/", forHome);
    }
  } catch (error) {
    /* storage full / unsupported Vary: skip caching, never fail the page */
  }
}

async function offlineFallback(request) {
  const cache = await caches.open(CACHE);
  const options = { ignoreVary: true };

  let hit = await cache.match(request.url, options);
  if (!hit) hit = await cache.match(request.url, { ...options, ignoreSearch: true });
  if (!hit && request.mode === "navigate") hit = await cache.match("/", options);

  return hit || null;
}

async function networkFirst(event, request, url) {
  try {
    // "no-cache" = the HTTP cache may hold a copy but MUST revalidate it.
    const response = await fetch(request, { cache: "no-cache" });

    if (response.ok && response.type === "basic") {
      event.waitUntil(remember(request, url, response.clone()));
      return response;
    }

    // Server hiccup (5xx): prefer a known-good offline copy if we have one.
    if (response.status >= 500) {
      const fallback = await offlineFallback(request);
      if (fallback) return fallback;
    }

    return response; // 404, redirects, etc.: pass through honestly
  } catch (error) {
    const fallback = await offlineFallback(request);
    if (fallback) return fallback;

    return new Response("Lovify is offline.", {
      status: 503,
      statusText: "Service Unavailable",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Supabase, audio/CDN, Google Fonts, jsDelivr ...: not our business.
  if (url.origin !== self.location.origin) return;

  // Media seeking (Range) must go straight to the network stack.
  if (request.headers.has("range")) return;

  // Only app code needs freshness guarantees; everything else uses the
  // normal browser cache rules from .htaccess.
  if (!isAppCode(request, url)) return;

  event.respondWith(networkFirst(event, request, url));
});