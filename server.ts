import crypto from "crypto";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";

const OPEN_AIM_ROOT = path.resolve(__dirname, "open-aim");
const APP_DIR = path.join(OPEN_AIM_ROOT, "app");
const OUT = path.join(OPEN_AIM_ROOT, "base");
const MODS_LOCAL = path.join(APP_DIR, "site");
const MODS_CACHE = path.join(OPEN_AIM_ROOT, "cache", "site");
const DATA_DIR = path.join(OPEN_AIM_ROOT, "data");
const EXT_DIR = path.resolve(__dirname, "open-aim-browser");
const STUDIO_DIR = path.join(APP_DIR, "studio");
const STUDIO_PATH = "/studio/";
const SELF_NAME = "__self__";
const START_PATH = "/aim";
const GITHUB_SITE_RAW = "https://raw.githubusercontent.com/unkwsr/open-aim/main/app/site";

fs.mkdirSync(MODS_CACHE, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

// MIME map matching open-aim/app/main.js
const MIME: Record<string, string> = {
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".cjs": "text/javascript; charset=utf-8",
  ".wasm": "application/wasm",
  ".ktx2": "image/ktx2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".webmanifest": "application/manifest+json",
  ".html": "text/html; charset=utf-8",
  ".htm": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "text/xml; charset=utf-8",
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

const IMMUTABLE_EXTS = new Set([
  ".glb", ".gltf", ".bin", ".ktx2", ".wasm",
  ".ogg", ".mp3", ".wav", ".mp4", ".webm",
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".svg", ".ico",
  ".woff", ".woff2", ".ttf", ".otf",
]);

// Load site_meta.json, training-set.json, and complete app/site manifest (3,141 files)
let meta: Record<string, { mime?: string; headers?: Record<string, string> }> = {};
try {
  meta = JSON.parse(fs.readFileSync(path.join(OPEN_AIM_ROOT, "site_meta.json"), "utf-8"));
} catch (err) {
  console.warn("Failed to load site_meta.json:", err);
}

let siteManifest: Record<string, number> = {};
try {
  siteManifest = JSON.parse(fs.readFileSync(path.join(OPEN_AIM_ROOT, "site-manifest.json"), "utf-8"));
} catch (err) {
  console.warn("Failed to load site-manifest.json:", err);
}

interface TrainingSet {
  items: Array<{ shareCode: string; name: string; type?: string; [k: string]: unknown }>;
  scenes: Record<string, Record<string, unknown>>;
}

let trainingSet: TrainingSet = { items: [], scenes: {} };
try {
  trainingSet = JSON.parse(fs.readFileSync(path.join(APP_DIR, "training-set.json"), "utf-8"));
} catch (err) {
  console.warn("Failed to load training-set.json:", err);
}

// Pure-Node helpers straight from open-aim/app/
const enemyRank = require(path.join(APP_DIR, "enemy-rank.js"));
const drillShuffle = require(path.join(APP_DIR, "drill-shuffle.js"));
const drillTweaks = require(path.join(APP_DIR, "drill-tweaks.js"));
const aimRushRoom = require(path.join(APP_DIR, "aim-rush-room.js"));
const communityFeed = require(path.join(APP_DIR, "community-feed.js"));
const drill3d = require(path.join(APP_DIR, "drill-3d.js"));
const drillPlan = require(path.join(APP_DIR, "drill-plan.js"));
const { cssContentRules } = require(path.join(APP_DIR, "i18n", "css-content.cjs"));

// Local persistent user preferences for browser server routes
function loadJsonFile<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf-8")) as T;
  } catch {
    return fallback;
  }
}

function saveJsonFile(file: string, value: unknown): void {
  try {
    fs.writeFileSync(file, JSON.stringify(value));
  } catch (err) {
    console.warn(`Save failed for ${file}:`, err);
  }
}

const ENEMY_RANK_FILE = path.join(DATA_DIR, "enemy-ranks.json");
const DRILL_TWEAKS_FILE = path.join(DATA_DIR, "drill-tweaks.json");
const AIM_RUSH_ROOM_FILE = path.join(DATA_DIR, "aim-rush-room.json");
const DRILL_NAMES_FILE = path.join(DATA_DIR, "drill-names.json");

const enemyRanks: Record<string, string> = loadJsonFile(ENEMY_RANK_FILE, {});
const drillTweakPicks: Record<string, unknown> = loadJsonFile(DRILL_TWEAKS_FILE, {});
const aimRushPicks: Record<string, unknown> = loadJsonFile(AIM_RUSH_ROOM_FILE, {});
const drillNames: Record<string, string> = loadJsonFile(DRILL_NAMES_FILE, {});

// Chrome 109 CSS compatibility transformer:
// Adds valid fallback declarations before any rule using color-mix(in srgb, ...) so Chrome 109
// doesn't drop backgrounds, borders, or text shadows.
function hexToRgb(hex: string): [number, number, number] | null {
  const h = hex.trim().replace(/^#/, "");
  if (h.length === 3) {
    return [
      parseInt(h[0] + h[0], 16),
      parseInt(h[1] + h[1], 16),
      parseInt(h[2] + h[2], 16),
    ];
  }
  if (h.length === 6) {
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ];
  }
  return null;
}

function fallbackColorMix(inner: string): string {
  // Expected: "in srgb, <colorA> <pct>%, <colorB>"
  const cleaned = inner.replace(/^in\s+[\w-]+\s*,\s*/i, "");
  // Split top-level commas (respecting nested var()/rgba())
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());
  if (parts.length < 2) return "rgba(255, 70, 85, 0.25)";

  const parsePart = (p: string) => {
    const m = /^([\s\S]+?)\s+(\d+(?:\.\d+)?)%$/.exec(p.trim());
    if (m) return { color: m[1].trim(), pct: Math.max(0, Math.min(100, Number(m[2]))) };
    return { color: p.trim(), pct: null as number | null };
  };

  const a = parsePart(parts[0]);
  const b = parsePart(parts[1]);
  const alpha = a.pct !== null ? a.pct / 100 : b.pct !== null ? 1 - b.pct / 100 : 0.5;

  const rgbA = a.color.startsWith("#") ? hexToRgb(a.color) : null;
  if (rgbA && b.color === "transparent") {
    return `rgba(${rgbA[0]}, ${rgbA[1]}, ${rgbA[2]}, ${alpha.toFixed(2)})`;
  }
  const rgbB = b.color.startsWith("#") ? hexToRgb(b.color) : null;
  if (rgbA && rgbB) {
    const r = Math.round(rgbA[0] * alpha + rgbB[0] * (1 - alpha));
    const g = Math.round(rgbA[1] * alpha + rgbB[1] * (1 - alpha));
    const bl = Math.round(rgbA[2] * alpha + rgbB[2] * (1 - alpha));
    return `rgb(${r}, ${g}, ${bl})`;
  }
  if (rgbA && /rgba\(/.test(b.color)) {
    return b.color;
  }
  if (b.color !== "transparent" && /^var\(/.test(b.color)) {
    return b.color;
  }
  if (/^var\(--(?:verdict|mf-c|au-c|pk1|dc|h-accent|aim-difficulty|difficulty-tone)/i.test(a.color)) {
    if (b.color === "transparent") return `rgba(255, 70, 85, ${(alpha * 0.6).toFixed(2)})`;
    return b.color;
  }
  if (b.color === "transparent") {
    return `rgba(20, 26, 36, ${Math.min(0.95, alpha).toFixed(2)})`;
  }
  return b.color;
}

function chrome109Css(css: string): string {
  if (!css.includes("color-mix(")) return css;
  // Replace every color-mix(...) occurrence inside a Chrome 109-safe pass while preserving Chrome 111+
  // by directly rewriting balanced color-mix() calls with their resolved fallback (clean & compact).
  let out = "";
  let i = 0;
  while (i < css.length) {
    const idx = css.indexOf("color-mix(", i);
    if (idx === -1) {
      out += css.slice(i);
      break;
    }
    out += css.slice(i, idx);
    let depth = 1;
    let j = idx + "color-mix(".length;
    while (j < css.length && depth > 0) {
      if (css[j] === "(") depth++;
      else if (css[j] === ")") depth--;
      j++;
    }
    if (depth === 0) {
      const inner = css.slice(idx + "color-mix(".length, j - 1);
      out += fallbackColorMix(inner);
      i = j;
    } else {
      out += css.slice(idx);
      break;
    }
  }
  return out;
}

// Read open-aim's authentic CSS and UI JS modules
function readAppFile(rel: string): string {
  try {
    return fs.readFileSync(path.join(APP_DIR, rel), "utf-8");
  } catch (err) {
    console.warn(`Optional open-aim file missing: ${rel}`, err);
    return "";
  }
}

const HIDE_CSS = `
  .aim-ad-dock, .aim-ad-label, .aim-result-ad, .al-wk-ad-card, .map-ad-anchor,
  body > iframe.map-ad-unit, body > iframe.aim-ad-direct-banner,
  aside.aim-game-credit, details.contact-credit { display: none !important; }
`;

const UI_CSS = chrome109Css(readAppFile("ui.css"));
const THEME_CSS = chrome109Css(
  ["theme-esports.css", "match-lobby.css", "playlist.css", "workshop-layout.css", "movement-hud.css"]
    .map((f) => readAppFile(f))
    .join("\n")
);
const OFFLINE_CSS = chrome109Css(readAppFile("offline.css"));
const VALORANT_IMPORT_CSS = chrome109Css(readAppFile("valorant-import.css"));
const RELEASE_UPDATES_CSS = chrome109Css(readAppFile("release-updates.css"));

const PERF_HEAD_JS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf-head.js"), "utf-8");
const PERF_UI_JS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf-ui.js"), "utf-8");
const PERF_CSS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf.css"), "utf-8");

const LANG_CODES = ["en", "ko", "ja", "zh", "ru", "pt-BR"];
const LANG_PACK = "/_aim_lang/";
const LANG_DIR = path.join(APP_DIR, "i18n");
const LANG_RUNTIME = fs.readFileSync(path.join(LANG_DIR, "runtime.js"), "utf-8");
const langStrings = new Map<string, Record<string, string>>();
const langScripts = new Map<string, Buffer>();

function stringsFor(code: string): Record<string, string> {
  if (!langStrings.has(code)) {
    langStrings.set(code, loadJsonFile<Record<string, string>>(path.join(LANG_DIR, `${code}.json`), {}));
  }
  return langStrings.get(code)!;
}

const langCssRules = [HIDE_CSS, UI_CSS, THEME_CSS, OFFLINE_CSS, VALORANT_IMPORT_CSS, RELEASE_UPDATES_CSS]
  .map((c) => {
    try { return cssContentRules(c); } catch { return ""; }
  })
  .filter(Boolean)
  .join("\n");

function langScript(code: string): Buffer {
  if (!langScripts.has(code)) {
    let stockDrills: Record<string, string> | undefined;
    if (code === "ru") {
      let targets: Array<{ shareCode: string; name: string }> = [];
      const [, listFile] = resolveBase(WORKSHOP_LIST);
      if (listFile) {
        try {
          targets = JSON.parse(fs.readFileSync(listFile, "utf-8")).data || [];
        } catch {}
      }
      stockDrills = Object.fromEntries([...targets, ...trainingSet.items].map((item) => [item.shareCode, item.name]));
    }
    const pack = JSON.stringify({ code, strings: stringsFor(code), stockDrills, css: langCssRules }).replace(/</g, "\\u003c");
    langScripts.set(code, Buffer.from(`window.__aimLangPack = ${pack};\n${LANG_RUNTIME}`, "utf-8"));
  }
  return langScripts.get(code)!;
}

const LANG_HEAD = `<script>(() => { let c = "en";
try { const saved = localStorage.getItem("aim-ui-lang"); if (${JSON.stringify(LANG_CODES)}.includes(saved)) c = saved; } catch {}
document.documentElement.lang = c === "zh" ? "zh-CN" : c;
if (c !== "en") document.write('<script src="${LANG_PACK}' + c + '.js"><\\/script>');
else window.__aimLang = { ready: true, code: "en", t: s => s, protect() {} }; })();</script>`;

// Authentic open-aim UI scripts (browser-safe subset; skips Electron-only exit-button & updater)
const UI_SCRIPT_FILES: Array<[string, string]> = [
  ["PAGE WATCH", "page-watch.js"],
  ["HAS CLASSES", "has-classes.js"],
  ["AUDIO MIX", "audio-mix.js"],
  ["LANGUAGE", "language.js"],
  ["SNIPER SCOPES", "sniper-scopes.js"],
  ["FAN AUDIO", "fan-audio.js"],
  ["ADVANCED TRACERS", "advanced-tracers.js"],
  ["LOCAL CUSTOMIZATION", "local-customization.js"],
  ["HIT SOUND", "hit-sound.js"],
  ["ANGLE AIDS", "angle-aids.js"],
  ["PLAYER TOOLS", "player-tools.js"],
  ["INTERFACE MODE", "interface-mode.js"],
  ["FRAME METER", "frame-meter.js"],
  ["VIDEO SETTINGS", "video-settings.js"],
  ["LOBBY BAR", "lobby-bar.js"],
  ["AIMVAL CARD", "aimval-card.js"],
  ["COLLECTION", "collection.js"],
  ["LEADERBOARDS", "leaderboards.js"],
  ["TARGET WORKSHOP", "target-workshop.js"],
  ["ENEMY RANK CARDS", "enemy-rank-cards.js"],
  ["KEY LAYOUT", "key-layout.js"],
  ["BUDDY COLLECTION", "buddy-collection.js"],
  ["AIM RUSH BOTS", "aim-rush-bots-ui.js"],
  ["MATCH LOBBY", "match-lobby.js"],
  ["PLAYLIST", "playlist.js"],
  ["AGENT PICKER", "agent-picker.js"],
  ["SCOPE ZOOM SETTING", "scope-zoom-setting.js"],
  ["NATIVE VIDEO SETTING", "native-video-setting.js"],
  ["AUTO EQUIP SETTING", "auto-equip-setting.js"],
  ["SKIP DEATH SETTING", "skip-death-setting.js"],
  ["STUDIO LAUNCH", "studio-launch.js"],
  ["COMMUNITY WORKSHOP", "community-workshop.js"],
  ["WORKSHOP LAYOUT", "workshop-layout.js"],
  ["WORKSHOP 3D COVERS", "workshop-3d-covers.js"],
  ["SHOT GRAPH", "shooting-error.js"],
  ["MOVEMENT HUD", "movement-hud.js"],
  ["VALORANT IMPORT", "valorant-import.js"],
  ["VALORANT IMPORT UI", "valorant-import-ui.js"],
  ["BRAND NAME", "brand-name.js"],
];

const uiScriptRun = (name: string, source: string) =>
  `try {\n${source}\n} catch (err) { console.warn(${JSON.stringify(name)} + ":", err); }`;

const STARTUP_SCREEN_RUN = uiScriptRun("STARTUP SCREEN", readAppFile("startup-screen.js"));
const UI_SCRIPT_BATCH = [
  ["NATIVE SKIN CATALOG", "window.__aimFolderSkins = [];"],
  ...UI_SCRIPT_FILES.map(([name, file]): [string, string] => [name, readAppFile(file)]),
]
  .filter(([, src]) => src.length > 0)
  .map(([name, src]) => uiScriptRun(name, src))
  .join("\n");

const noCloseTag = (text: string, tag: string) =>
  text.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);

const BROWSER_HEAD_START =
  `<script>${noCloseTag(PERF_HEAD_JS, "script")}</script>` +
  LANG_HEAD +
  `<style id="oa-perf-css">${noCloseTag(PERF_CSS, "style")}</style>`;

const BROWSER_HEAD_END =
  `<style id="aim-browser-theme">${noCloseTag([HIDE_CSS, UI_CSS, THEME_CSS, OFFLINE_CSS, VALORANT_IMPORT_CSS].join("\n"), "style")}</style>`;

const BROWSER_BODY_END =
  `<script>${noCloseTag(STARTUP_SCREEN_RUN, "script")}</script>` +
  `<script>${noCloseTag(UI_SCRIPT_BATCH, "script")}</script>` +
  `<script>${noCloseTag(PERF_UI_JS, "script")}</script>`;

function injectAimHtml(html: string): string {
  // Update language attribute to English (openVaim's direct-english build)
  let out = html.replace(/<html([^>]*)lang="vi"/i, '<html$1lang="en"');
  // Remove Vietnamese stylesheet override and ad/account scripts that don't exist offline
  out = out.replace(/<link[^>]+i18n\/vi\.css[^>]*>/gi, "");
  out = out.replace(/<title>[^<]*<\/title>/i, "<title>openVaim — open-aim (Chrome 109 / HD 4400 60 FPS)</title>");
  // Inject polyfills + WebGL2 high-perf hook + LANG_HEAD at very top of <head>
  out = out.replace(/<head[^>]*>/i, (m) => m + BROWSER_HEAD_START);
  // Inject openVaim theme CSS right before </head>
  out = out.replace(/<\/head>/i, (m) => BROWSER_HEAD_END + m);
  // Inject startup screen + openVaim UI scripts + Chrome 109 Perf/Resolution menu before </body>
  out = /<\/body>/i.test(out)
    ? out.replace(/<\/body>(?![\s\S]*<\/body>)/i, (m) => BROWSER_BODY_END + m)
    : out + BROWSER_BODY_END;
  return out;
}

const REMOVED_SCRIPTS = new Set([
  "/_assets/r20261021-1/js/account.js",
  "/_assets/r20261021-1/js/performance-access.js",
  "/_assets/r20261021-1/js/performance-diagnostics-ui.mjs",
  "/_assets/r20261021-1/js/diagnostic-delivery.mjs",
]);

const REMOVED_STYLES = new Set([
  "/_assets/r20261021-1/css/account.css",
]);

const WORKSHOP_LIST = "/prod-api/api/v1/public/val/aimlab/workshop";
const SCENE_PREFIX = "/prod-api/api/v1/public/val/aimlab/scenes/";
const COMMUNITY_ITEMS = "/prod-api/api/v1/public/val/aimlab/pw/items";
const COMMUNITY_LOOKUP = "/prod-api/api/v1/val/aimlab/pw/items/lookup";
const SHOT_LOOP_FILE = "/next/js/OkAdunfX.js";
const SHOT_LOOP_FROM = 'xe.kind==="shot"&&(Kt.push(xe.tick*ve)';
const SHOT_LOOP_TO = 'xe.kind==="shot"&&(window.__aimShot?.(xe),Kt.push(xe.tick*ve)';
const RUN_VIEW_FILE = "/next/js/Hwnlm6zD.js";

function markSceneTitles(source: string): string {
  for (const [tag, props, title, brief] of [
    ["div", "Kl", "cf['value']['name']", "cf['value']"],
    ["h1", "null", "cf['value']['name']", "cf['value']"],
    ["h2", "null", "cA['value']", "cd['value']"],
  ]) {
    const attrs = `{...${props},'data-aim-no-translate':window.__aimLang?.sceneTitleAttr?.(${brief})}`;
    source = source.replace(
      `bz('${tag}',${props},bC(${title}),0x1)`,
      `bz('${tag}',${attrs},bC(${title}),0x9,['data-aim-no-translate'])`
    );
  }
  return source;
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}

function safeJoin(root: string, urlPath: string, fallback = "index.html"): string | null {
  const base = path.resolve(root);
  let p = String(urlPath);
  if (p.includes("\0")) return null;
  if (p.endsWith("/") || p.endsWith("\\")) p += fallback;
  const parts = p.split(/[\\/]+/).filter((x) => x !== "" && x !== "." && x !== ".." && !x.includes(":"));
  if (!parts.length && !fallback) return null;
  const full = path.resolve(base, ...(parts.length ? parts : [fallback]));
  return full.startsWith(base + path.sep) ? full : null;
}

function isFile(p: string | null): p is string {
  if (!p) return false;
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

function isDir(p: string | null): p is string {
  if (!p) return false;
  try { return fs.statSync(p).isDirectory(); } catch { return false; }
}

function resolveBase(urlPath: string): [string, string | null] {
  const clean = safeDecode(urlPath);
  const p = safeJoin(OUT, clean);
  if (!p) return [clean, null];
  if (isDir(p)) {
    for (const name of [SELF_NAME, "index.html"]) {
      const candidate = path.join(p, name);
      if (isFile(candidate)) return [clean, candidate];
    }
    const dotFile = p + ".__file__";
    if (isFile(dotFile)) return [clean, dotFile];
    return [clean, null];
  }
  if (isFile(p)) return [clean, p];
  const dotFile = p + ".__file__";
  if (isFile(dotFile)) return [clean, dotFile];
  return [clean, null];
}

// Deduplicated streaming download + atomic disk cache for app/site/* files from GitHub
const inFlightDownloads = new Map<string, Promise<string | null>>();

function encodeUrlPathForGithub(urlPath: string): string {
  return urlPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

async function ensureSiteAssetCached(urlPath: string): Promise<string | null> {
  const localMod = safeJoin(MODS_LOCAL, urlPath, "");
  if (isFile(localMod)) return localMod;

  const cacheFile = safeJoin(MODS_CACHE, urlPath, "");
  if (!cacheFile) return null;
  if (isFile(cacheFile)) return cacheFile;

  // O(1) manifest check: never waste GitHub round-trips on non-existent files
  if (!Object.prototype.hasOwnProperty.call(siteManifest, urlPath)) {
    return null;
  }

  const existing = inFlightDownloads.get(urlPath);
  if (existing) return existing;

  const job = (async (): Promise<string | null> => {
    const rawUrl = GITHUB_SITE_RAW + encodeUrlPathForGithub(urlPath);
    const tmpFile = `${cacheFile}.${process.pid}.${Date.now()}.part`;
    try {
      const resp = await fetch(rawUrl, {
        headers: { "User-Agent": "openVaim-Browser-Cache/1.0" },
      });
      if (!resp.ok || !resp.body) {
        console.warn(`Asset fetch failed (${resp.status}): ${urlPath}`);
        return null;
      }
      fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
      const buf = Buffer.from(await resp.arrayBuffer());
      fs.writeFileSync(tmpFile, buf);
      fs.renameSync(tmpFile, cacheFile);
      return cacheFile;
    } catch (err) {
      try { if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile); } catch {}
      console.warn(`Asset download error for ${urlPath}:`, err);
      return null;
    } finally {
      inFlightDownloads.delete(urlPath);
    }
  })();

  inFlightDownloads.set(urlPath, job);
  return job;
}

function cacheControlFor(urlPath: string, filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (IMMUTABLE_EXTS.has(ext) && !urlPath.startsWith("/prod-api/")) {
    return "public, max-age=604800, immutable";
  }
  return "no-cache";
}

function sendFileWithRange(req: Request, res: Response, filePath: string, urlPath: string, mimeOverride?: string): void {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mime = mimeOverride || MIME[ext] || "application/octet-stream";
  const cacheControl = cacheControlFor(urlPath, filePath);

  const rangeHeader = req.headers.range;
  if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
    const [startStr, endStr] = rangeHeader.replace(/^bytes=/, "").split("-");
    const start = startStr ? parseInt(startStr, 10) : 0;
    const end = endStr ? Math.min(stat.size - 1, parseInt(endStr, 10)) : stat.size - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < stat.size) {
      res.writeHead(206, {
        "Content-Type": mime,
        "Content-Range": `bytes ${start}-${end}/${stat.size}`,
        "Accept-Ranges": "bytes",
        "Content-Length": end - start + 1,
        "Cache-Control": cacheControl,
      });
      if (req.method === "HEAD") { res.end(); return; }
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }

  res.writeHead(200, {
    "Content-Type": mime,
    "Accept-Ranges": "bytes",
    "Content-Length": stat.size,
    "Cache-Control": cacheControl,
  });
  if (req.method === "HEAD") { res.end(); return; }
  fs.createReadStream(filePath).pipe(res);
}

const app = express();
app.disable("x-powered-by");

// Minimal local workshop cache (works completely offline with bundled 119 scenarios)
const WORKSHOP_API = (process.env.AIM_WORKSHOP_API || "https://aimtrainer-workshop.aimtw-hub.workers.dev").replace(/\/$/, "");
let communityCache: { at: number; cards: unknown[] } = { at: 0, cards: [] };

async function getCommunityCards(): Promise<unknown[]> {
  if (Date.now() - communityCache.at < 300_000 && communityCache.cards.length > 0) {
    return communityCache.cards;
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const resp = await fetch(`${WORKSHOP_API}/v1/workshop?page=1&size=100`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) return communityCache.cards;
    const json = await resp.json() as { code?: string; data?: Array<{ shareCode: string; facts?: unknown }> };
    if (json?.code !== "00000" || !Array.isArray(json.data)) return communityCache.cards;
    const uploads = json.data.filter((item) => !trainingSet.scenes[item.shareCode]);
    const cards = communityFeed.catalog(uploads.map((item) => ({ item, scene: null })));
    communityCache = { at: Date.now(), cards };
    return cards;
  } catch {
    return communityCache.cards;
  }
}

// POST lookup route for Favorites > Community Workshop
app.post(COMMUNITY_LOOKUP, express.json({ limit: "128kb" }), async (req: Request, res: Response) => {
  const list = Array.isArray(req.body) ? req.body : Array.isArray(req.body?.codes) ? req.body.codes : [];
  const codes = new Set<string>(list.filter((c: unknown): c is string => typeof c === "string").slice(0, 500));
  const cards = (await getCommunityCards()) as Array<{ code?: string }>;
  res.json(communityFeed.OK(cards.filter((card) => card.code && codes.has(card.code))));
});

// Serve our browser extension files (Chrome 109 polyfills + HD 4400 optimizer)
app.use("/openaim-ext", express.static(EXT_DIR, { maxAge: 0 }));

// Main request handler matching open-aim/app/main.js
app.use(async (req: Request, res: Response) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.status(404).end();
    return;
  }

  const parsedUrl = new URL(req.originalUrl, `http://127.0.0.1:${PORT}`);
  const requested = safeDecode(parsedUrl.pathname);

  // Redirect root -> real open-aim lobby (/aim)
  if (requested === "/" || requested === "/index.html") {
    res.redirect(302, START_PATH);
    return;
  }

  // Redirect legacy /aim/studio -> /studio/
  if (requested === "/aim/studio" || requested.startsWith("/aim/studio/") || requested === "/studio") {
    res.redirect(302, STUDIO_PATH);
    return;
  }

  // Default arena cover redirect
  if (/^\/prod-api\/api\/v1\/public\/val\/aimlab\/pw\/covers\/default-arena(?:-s)?\.jpg$/.test(requested)) {
    res.redirect(302, "/local/training-range-thumb.png");
    return;
  }

  // Empty responses for removed ad/account/diagnostics scripts & styles
  if (REMOVED_STYLES.has(requested)) {
    res.writeHead(200, { "Content-Type": "text/css; charset=utf-8", "Content-Length": 0, "Cache-Control": "no-cache" });
    res.end();
    return;
  }
  if (REMOVED_SCRIPTS.has(requested)) {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Content-Length": 0, "Cache-Control": "no-cache" });
    res.end();
    return;
  }

  // Local stub routes matching open-aim offline behavior
  if (requested === "/prod-api/api/v1/public/val/aimlab/polls") {
    res.json({ code: "00000", data: { running: [], ended: [] }, msg: "", local: true });
    return;
  }
  if (requested.startsWith("/api/local/ranking")) {
    res.json({ success: true, mapId: parsedUrl.searchParams.get("mapId") || "", mode: parsedUrl.searchParams.get("mode") || "desc", window: "ALL", since: 0, ranking: [] });
    return;
  }
  if (requested === "/api/local/account") {
    res.json({ success: true, user: null, scoreSync: null });
    return;
  }
  if (requested === "/api/local/workshop/status") {
    res.json({ signedIn: false, offline: true });
    return;
  }
  if (requested.startsWith("/api/local/workshop/")) {
    res.status(404).end();
    return;
  }

  // Studio static routes
  if (requested.startsWith(STUDIO_PATH)) {
    const file = safeJoin(STUDIO_DIR, requested.slice(STUDIO_PATH.length) || "/");
    if (!isFile(file)) {
      res.status(404).end();
      return;
    }
    if (path.extname(file).toLowerCase() === ".html") {
      const html = fs.readFileSync(file, "utf-8").replace(/<head[^>]*>/i, (m) => m + BROWSER_HEAD_START);
      const buf = Buffer.from(html, "utf-8");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Content-Length": buf.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : buf);
      return;
    }
    sendFileWithRange(req, res, file, requested);
    return;
  }

  // Language pack route
  if (requested.startsWith(LANG_PACK)) {
    const code = requested.slice(LANG_PACK.length).replace(/\.js$/, "");
    if (!LANG_CODES.includes(code) || code === "en") {
      res.status(404).end();
      return;
    }
    const body = langScript(code);
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-cache" });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }

  // Community Workshop items
  if (requested === COMMUNITY_ITEMS || requested === `${COMMUNITY_ITEMS}/home` || requested.startsWith(`${COMMUNITY_ITEMS}/`)) {
    const cards = (await getCommunityCards()) as Array<{ code?: string }>;
    let payload: unknown;
    if (requested === `${COMMUNITY_ITEMS}/home`) payload = communityFeed.home(cards);
    else if (requested === COMMUNITY_ITEMS) payload = communityFeed.page(cards, parsedUrl.searchParams);
    else if (requested.startsWith(`${COMMUNITY_ITEMS}/batch/`)) {
      const codes = new Set(requested.slice(`${COMMUNITY_ITEMS}/batch/`.length).split(","));
      payload = communityFeed.OK(cards.filter((c) => c.code && codes.has(c.code)));
    } else {
      payload = communityFeed.OK(cards.find((c) => c.code === requested.slice(COMMUNITY_ITEMS.length + 1)) || null);
    }
    res.json(payload);
    return;
  }

  // Official + bundled 119 training scenarios list
  if (requested === WORKSHOP_LIST) {
    const [, listFile] = resolveBase(requested);
    if (listFile) {
      try {
        const list = JSON.parse(fs.readFileSync(listFile, "utf-8"));
        const exported = (code: string) =>
          !!trainingSet.scenes[crypto.createHash("sha256").update(`creator-to-lobby:${code}`).digest("hex").slice(0, 16)];
        const seen = new Set<string>();
        list.data = [
          ...list.data,
          ...trainingSet.items.map((i) => (drillNames[i.shareCode] ? { ...i, name: drillNames[i.shareCode] } : i)),
        ].filter((item) => item && item.shareCode && !exported(item.shareCode) && !seen.has(item.shareCode) && seen.add(item.shareCode));
        res.json(list);
        return;
      } catch {}
    }
  }

  // Drill tweaks API
  if (requested === "/api/local/drill-tweaks") {
    const code = parsedUrl.searchParams.get("code") || "";
    const set = parsedUrl.searchParams.get("set");
    if (!drillTweaks.okCode(code)) { res.status(400).end(); return; }
    if (set !== null) {
      try {
        const cleaned = drillTweaks.clean(JSON.parse(set));
        if (Object.keys(cleaned).length) drillTweakPicks[code] = cleaned;
        else delete drillTweakPicks[code];
        saveJsonFile(DRILL_TWEAKS_FILE, drillTweakPicks);
      } catch {
        res.status(400).end();
        return;
      }
    }
    res.json({
      tweaks: drillTweaks.clean(drillTweakPicks[code]),
      lengths: drillTweaks.LENGTHS,
      tracking: drillTweaks.isTracking(trainingSet.scenes[code]),
    });
    return;
  }

  // Aim Rush room bot count API
  if (requested === "/api/local/aim-rush-room") {
    const code = parsedUrl.searchParams.get("code") || "";
    const set = parsedUrl.searchParams.get("set");
    if (!aimRushRoom.isCard(code)) { res.status(404).end(); return; }
    if (set !== null) {
      try {
        aimRushPicks[code] = aimRushRoom.clean(JSON.parse(set));
        saveJsonFile(AIM_RUSH_ROOM_FILE, aimRushPicks);
      } catch {
        res.status(400).end();
        return;
      }
    }
    res.json({ picks: aimRushRoom.clean(aimRushPicks[code]), max: aimRushRoom.MAX });
    return;
  }

  // Drill 3D thumbnail geometry API
  if (requested === "/api/local/drill-3d") {
    const code = parsedUrl.searchParams.get("code") || "";
    if (!/^[a-f0-9]{16}$/i.test(code)) { res.status(400).end(); return; }
    let scene: Record<string, unknown> | null = trainingSet.scenes[code] || null;
    if (!scene) {
      const [, f] = resolveBase(SCENE_PREFIX + code);
      if (f) {
        try {
          const j = JSON.parse(fs.readFileSync(f, "utf-8"));
          scene = j?.data ? j.data : j;
        } catch {}
      }
    }
    if (!scene) { res.status(404).end(); return; }
    try {
      const out = drill3d.shape(scene);
      if (!out) { res.status(404).end(); return; }
      res.json(out);
    } catch {
      res.status(404).end();
    }
    return;
  }

  // Enemy rank & Drill plan APIs
  if (requested === "/api/local/enemy-rank" || requested === "/api/local/drill-plan") {
    const localScene = (code: string): Record<string, unknown> | null => {
      if (trainingSet.scenes[code]) return trainingSet.scenes[code];
      const [, file] = resolveBase(SCENE_PREFIX + code);
      if (!file) return null;
      try {
        const j = JSON.parse(fs.readFileSync(file, "utf-8"));
        return j?.data ? j.data : j;
      } catch {
        return null;
      }
    };
    const set = parsedUrl.searchParams.get("set");
    const code = parsedUrl.searchParams.get("code") || "";
    if (requested === "/api/local/drill-plan") {
      const scene = /^[a-z0-9-]{1,64}$/i.test(code) ? localScene(code) : null;
      if (!scene) { res.status(404).end(); return; }
      try { res.json(drillPlan.plan(scene) || { error: "No plan." }); }
      catch { res.json({ error: "No plan." }); }
      return;
    }
    if (set !== null) {
      if (!enemyRank.isRank(set) || !/^[a-z0-9-]{1,64}$/i.test(code)) { res.status(400).end(); return; }
      const scene = localScene(code);
      const made = scene ? enemyRank.info(scene).made : null;
      if (made && set === made) delete enemyRanks[code];
      else enemyRanks[code] = set;
      saveJsonFile(ENEMY_RANK_FILE, enemyRanks);
      res.json({ [code]: scene ? enemyRank.info(scene, enemyRanks[code]) : { eligible: true, rank: set } });
      return;
    }
    const out: Record<string, unknown> = {};
    for (const c of (parsedUrl.searchParams.get("codes") || "").split(",").slice(0, 200)) {
      if (!/^[a-z0-9-]{1,64}$/i.test(c)) continue;
      const scene = localScene(c);
      const info = scene ? enemyRank.info(scene, enemyRanks[c]) : { eligible: false };
      if (scene && (scene as { aimShuffle?: unknown }).aimShuffle && trainingSet.scenes[c]) info.isNew = true;
      if (trainingSet.scenes[c]) info.renamable = true;
      if (scene && info.eligible) {
        const item = trainingSet.items.find((i) => i.shareCode === c);
        info.healFrom = enemyRank.healFrom(scene, item?.type);
      }
      out[c] = info;
    }
    res.json({
      canRename: false,
      ranks: enemyRank.RANKS.map(([id, name, r, color]: [string, string, { reaction?: number; heads?: boolean } | null, string]) => ({
        id,
        name,
        color,
        reaction: r ? r.reaction : null,
        heads: r ? r.heads : false,
      })),
      cards: out,
    });
    return;
  }

  // Drill rename API (browser-local persisted in open-aim/data/drill-names.json)
  if (requested === "/api/local/drill-rename") {
    const code = parsedUrl.searchParams.get("code") || "";
    const name = (parsedUrl.searchParams.get("name") || "").replace(/\s+/g, " ").trim().slice(0, 60);
    if (!/^[a-f0-9]{16}$/.test(code) || !name) { res.status(400).end(); return; }
    const item = trainingSet.items.find((i) => i.shareCode === code);
    if (!item) { res.json({ error: "This drill can't be renamed here." }); return; }
    if (name === item.name) delete drillNames[code];
    else drillNames[code] = name;
    saveJsonFile(DRILL_NAMES_FILE, drillNames);
    res.json({ name });
    return;
  }

  // Scenario JSON route (with real enemy rank, shuffle, aim rush bots, and tweaks!)
  if (requested.startsWith(SCENE_PREFIX)) {
    const code = requested.slice(SCENE_PREFIX.length);
    const bundled = trainingSet.scenes[code];
    if (bundled) {
      let scene = bundled as Record<string, unknown>;
      if (aimRushRoom.isCard(code)) scene = aimRushRoom.apply(scene, aimRushPicks[code]);
      if (drillNames[code]) scene = { ...scene, name: drillNames[code] };
      const item = trainingSet.items.find((i) => i.shareCode === code);
      const shaped = drillTweaks.apply(
        enemyRank.sceneWithRank(
          drillShuffle.shuffleScene(scene, Math.random, code),
          enemyRanks[code],
          enemyRank.isHoldSite(scene, item?.type),
          false
        ),
        drillTweakPicks[code]
      );
      res.json({ code: "00000", data: shaped, msg: "", local: true });
      return;
    }
    const [, shipped] = resolveBase(requested);
    if (shipped) {
      try {
        const j = JSON.parse(fs.readFileSync(shipped, "utf-8"));
        if (j?.data) {
          res.json({ ...j, data: drillTweaks.apply(enemyRank.sceneWithRank(j.data, enemyRanks[code]), drillTweakPicks[code]) });
          return;
        }
      } catch {}
    }
  }

  // Special rewritten JS bundles (shot graph + scene title protection)
  if (requested.endsWith(SHOT_LOOP_FILE)) {
    const file = (await ensureSiteAssetCached(requested)) || resolveBase(requested)[1];
    if (file) {
      const source = fs.readFileSync(file, "utf-8");
      const patched = source.includes(SHOT_LOOP_FROM) ? source.replace(SHOT_LOOP_FROM, SHOT_LOOP_TO) : source;
      const body = Buffer.from(patched, "utf-8");
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }
  }

  if (requested.endsWith(RUN_VIEW_FILE)) {
    const file = (await ensureSiteAssetCached(requested)) || resolveBase(requested)[1];
    if (file) {
      const body = Buffer.from(markSceneTitles(fs.readFileSync(file, "utf-8")), "utf-8");
      res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Content-Length": body.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }
  }

  // 1. Check app/site/ override layer (local -> cache -> streaming GitHub proxy)
  const modFile = await ensureSiteAssetCached(requested);
  if (modFile) {
    const ext = path.extname(modFile).toLowerCase();
    if (ext === ".css") {
      const css = chrome109Css(fs.readFileSync(modFile, "utf-8"));
      const buf = Buffer.from(css, "utf-8");
      res.writeHead(200, { "Content-Type": "text/css; charset=utf-8", "Content-Length": buf.length, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : buf);
      return;
    }
    sendFileWithRange(req, res, modFile, requested);
    return;
  }

  // 2. Fallback to open-aim/base/
  const [urlPath, file] = resolveBase(requested);
  if (!file) {
    console.warn(`MISSING: ${urlPath}`);
    res.status(404).type("html").send("<h1>404 Not Found</h1>");
    return;
  }

  const info = meta[urlPath] || {};
  let mime = info.mime || MIME[path.extname(file).toLowerCase()];
  if (!mime) mime = path.basename(urlPath).includes(".") ? "application/octet-stream" : "text/html; charset=utf-8";

  // HTML entry injection for /aim
  if (/^\/aim\/?$/.test(urlPath) && mime.startsWith("text/html")) {
    const html = injectAimHtml(fs.readFileSync(file, "utf-8"));
    const body = Buffer.from(html, "utf-8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }

  if (/^\/aim\//.test(urlPath) && mime.startsWith("text/html")) {
    const html = fs.readFileSync(file, "utf-8").replace(/<head[^>]*>/i, (m) => m + BROWSER_HEAD_START);
    const body = Buffer.from(html, "utf-8");
    res.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }

  // Apply Chrome 109 CSS compatibility transformer to served CSS files
  if (mime.startsWith("text/css") || path.extname(file).toLowerCase() === ".css") {
    const css = chrome109Css(fs.readFileSync(file, "utf-8"));
    const body = Buffer.from(css, "utf-8");
    res.writeHead(200, {
      "Content-Type": "text/css; charset=utf-8",
      "Content-Length": body.length,
      "Cache-Control": "no-cache",
      ...(info.headers || {}),
    });
    res.end(req.method === "HEAD" ? undefined : body);
    return;
  }

  sendFileWithRange(req, res, file, urlPath, mime);
});

app.listen(PORT, HOST, () => {
  console.log(`openVaim (real unkwsr/open-aim) server ready on http://localhost:${PORT}/aim`);
  console.log(`  Local scenarios: ${trainingSet.items.length} | Site cache manifest: ${Object.keys(siteManifest).length} files`);
});
