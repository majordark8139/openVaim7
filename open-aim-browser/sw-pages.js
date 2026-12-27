/* Service Worker for static GitHub Pages hosting of real unkwsr/open-aim (openVaim).
 * - Maps root-relative URLs cleanly under any GitHub Pages subpath (e.g. /<repo>/).
 * - Fetches app/site/* assets on-demand from raw.githubusercontent.com/unkwsr/open-aim/main/app/site/
 *   and rewrites MIME types so Chrome 109 accepts ES modules, WASM, CSS, and GLB assets.
 * - Caches downloaded assets in Cache API for fast repeat loads on HDD / low-spec PCs.
 * - Answers /api/local/* and /prod-api/* queries from pre-baked static JSON files.
 */
"use strict";

var CACHE_NAME = "openvaim-site-v1";
var GITHUB_RAW = "https://raw.githubusercontent.com/unkwsr/open-aim/main/app/site";

var MIME = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".ktx2": "image/ktx2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".ico": "image/vnd.microsoft.icon",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
  ".wav": "audio/x-wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".bin": "application/octet-stream",
};

var BASE_PATH = new URL("./", self.registration.scope).pathname.replace(/\/$/, "");
var manifestPromise = null;
var enemyMetaPromise = null;

function getExt(p) {
  var q = p.indexOf("?");
  var clean = q >= 0 ? p.slice(0, q) : p;
  var dot = clean.lastIndexOf(".");
  return dot >= 0 ? clean.slice(dot).toLowerCase() : "";
}

function getManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(BASE_PATH + "/site-manifest.json")
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (list) { return new Set(Array.isArray(list) ? list : []); })
      .catch(function () { return new Set(); });
  }
  return manifestPromise;
}

function getEnemyMeta() {
  if (!enemyMetaPromise) {
    enemyMetaPromise = fetch(BASE_PATH + "/api/local/enemy-rank-meta.json")
      .then(function (r) { return r.ok ? r.json() : { canRename: false, ranks: [], cards: {} }; })
      .catch(function () { return { canRename: false, ranks: [], cards: {} }; });
  }
  return enemyMetaPromise;
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

function encodeGithubPath(p) {
  return p.split("/").map(function (seg) { return encodeURIComponent(seg); }).join("/");
}

function withFixedMime(resp, appPath) {
  var ext = getExt(appPath);
  var mime = MIME[ext] || resp.headers.get("Content-Type") || "application/octet-stream";
  var headers = new Headers();
  headers.set("Content-Type", mime);
  headers.set("Cache-Control", "public, max-age=604800, immutable");
  return resp.arrayBuffer().then(function (buf) {
    return new Response(buf, { status: resp.status, statusText: resp.statusText, headers: headers });
  });
}

async function fetchFromGithubCached(appPath) {
  var cache = await caches.open(CACHE_NAME);
  var cacheKey = GITHUB_RAW + encodeGithubPath(appPath);
  var cached = await cache.match(cacheKey);
  if (cached) return cached;

  var resp = await fetch(cacheKey, { mode: "cors", credentials: "omit" });
  if (!resp.ok) return resp;

  var fixed = await withFixedMime(resp, appPath);
  // Cache for instant repeat loads (skip huge failed responses)
  try { await cache.put(cacheKey, fixed.clone()); } catch (e) {}
  return fixed;
}

async function handleApi(appPath, url, method) {
  if (appPath === "/prod-api/api/v1/public/val/aimlab/pw/items/lookup" && method === "POST") {
    return jsonResponse({ code: "00000", data: [], msg: "" });
  }
  if (appPath === "/prod-api/api/v1/public/val/aimlab/pw/items/home") {
    return jsonResponse({ code: "00000", data: { featured: [], recent: [], popular: [], shelves: [] }, msg: "" });
  }
  if (appPath === "/prod-api/api/v1/public/val/aimlab/pw/items" || appPath.startsWith("/prod-api/api/v1/public/val/aimlab/pw/items/")) {
    return jsonResponse({ code: "00000", data: [], msg: "" });
  }
  if (appPath === "/api/local/enemy-rank") {
    var meta = await getEnemyMeta();
    var codes = (url.searchParams.get("codes") || "").split(",").filter(Boolean).slice(0, 200);
    var cards = {};
    for (var i = 0; i < codes.length; i++) {
      var c = codes[i];
      cards[c] = meta.cards && meta.cards[c] ? meta.cards[c] : { eligible: false };
    }
    return jsonResponse({ canRename: false, ranks: meta.ranks || [], cards: cards });
  }
  if (appPath === "/api/local/drill-tweaks") {
    var tc = url.searchParams.get("code") || "";
    var r = await fetch(BASE_PATH + "/api/local/drill-tweaks/" + encodeURIComponent(tc) + ".json");
    if (r.ok) return new Response(await r.text(), { headers: { "Content-Type": "application/json; charset=utf-8" } });
    return jsonResponse({ tweaks: {}, lengths: [30, 60, 90, 120, 180], tracking: false });
  }
  if (appPath === "/api/local/drill-plan") {
    var pc = url.searchParams.get("code") || "";
    var pr = await fetch(BASE_PATH + "/api/local/drill-plans/" + encodeURIComponent(pc) + ".json");
    if (pr.ok) return new Response(await pr.text(), { headers: { "Content-Type": "application/json; charset=utf-8" } });
    return jsonResponse({ error: "No plan." }, 404);
  }
  if (appPath === "/api/local/drill-3d") {
    var dc = url.searchParams.get("code") || "";
    var dr = await fetch(BASE_PATH + "/api/local/drill-3d/" + encodeURIComponent(dc) + ".json");
    if (dr.ok) return new Response(await dr.text(), { headers: { "Content-Type": "application/json; charset=utf-8" } });
    return jsonResponse({}, 404);
  }
  if (appPath === "/api/local/aim-rush-room") {
    return jsonResponse({ picks: {}, max: 12 });
  }
  if (appPath.startsWith("/api/local/ranking")) {
    return jsonResponse({ success: true, mapId: url.searchParams.get("mapId") || "", mode: "desc", window: "ALL", since: 0, ranking: [] });
  }
  if (appPath === "/api/local/account") {
    return jsonResponse({ success: true, user: null, scoreSync: null });
  }
  if (appPath === "/api/local/workshop/status") {
    return jsonResponse({ signedIn: false, offline: true });
  }
  if (appPath === "/api/local/drill-rename") {
    return jsonResponse({ error: "Rename unavailable on static host." });
  }
  return null;
}

self.addEventListener("install", function () {
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  var pathname = decodeURIComponent(url.pathname);
  var appPath = BASE_PATH && (pathname === BASE_PATH || pathname.startsWith(BASE_PATH + "/"))
    ? pathname.slice(BASE_PATH.length) || "/"
    : pathname;

  // Don't intercept sw.js itself
  if (appPath === "/sw.js" || appPath === "/site-manifest.json") return;

  // Handle API routes
  if (appPath.startsWith("/api/local/") || appPath.startsWith("/prod-api/api/v1/public/val/aimlab/pw/")) {
    event.respondWith(
      handleApi(appPath, url, req.method).then(function (resp) {
        return resp || fetch(req);
      })
    );
    return;
  }

  if (req.method !== "GET" && req.method !== "HEAD") return;

  // Default arena cover redirect
  if (/^\/prod-api\/api\/v1\/public\/val\/aimlab\/pw\/covers\/default-arena(?:-s)?\.jpg$/.test(appPath)) {
    event.respondWith(fetch(BASE_PATH + "/local/training-range-thumb.png"));
    return;
  }

  // Rewritten /aim route
  if (appPath === "/aim" || appPath === "/aim/") {
    event.respondWith(fetch(BASE_PATH + "/aim/index.html"));
    return;
  }

  event.respondWith(
    (async function () {
      // 1. Try local GitHub Pages static bundle first (already subpath-mapped)
      var localUrl = BASE_PATH + appPath;
      // Skip local fetch if known GitHub-only remote asset and not bundled
      var manifest = await getManifest();
      var localResp = await fetch(localUrl, { cache: "default" }).catch(function () { return null; });
      if (localResp && localResp.ok) {
        // Ensure .js/.mjs served with right MIME
        var ext = getExt(appPath);
        if (ext === ".mjs" || ext === ".wasm" || ext === ".ktx2" || ext === ".glb") {
          var ct = localResp.headers.get("Content-Type") || "";
          if (!ct || ct.includes("text/plain") || ct === "application/octet-stream") {
            return withFixedMime(localResp, appPath);
          }
        }
        return localResp;
      }

      // 2. Fallback to GitHub raw app/site/* with MIME fix + Cache API persistence
      if (manifest.has(appPath)) {
        try {
          var ghResp = await fetchFromGithubCached(appPath);
          if (ghResp && ghResp.ok) return ghResp;
        } catch (e) {}
      }

      return localResp || new Response("Not Found", { status: 404 });
    })()
  );
});
