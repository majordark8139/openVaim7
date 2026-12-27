#!/usr/bin/env node
/* Builds a pure static GitHub Pages bundle (dist-pages/) for real unkwsr/open-aim (openVaim).
 * Output runs anywhere (including https://<user>.github.io/<repo>/) with zero backend server!
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const OPEN_AIM_ROOT = path.join(ROOT, "open-aim");
const APP_DIR = path.join(OPEN_AIM_ROOT, "app");
const BASE_DIR = path.join(OPEN_AIM_ROOT, "base");
const MODS_DIR = path.join(APP_DIR, "site");
const STUDIO_DIR = path.join(APP_DIR, "studio");
const EXT_DIR = path.join(ROOT, "open-aim-browser");
const OUT_DIR = path.join(ROOT, "dist-pages");

// Detect GitHub Pages subpath automatically (e.g. "/openVaim7" for <user>.github.io/openVaim7, "" for root user site)
function detectBasePath() {
  if (typeof process.env.PAGES_BASE_PATH === "string") {
    const p = process.env.PAGES_BASE_PATH.trim().replace(/\/+$/, "");
    return p === "/" ? "" : p;
  }
  const ghRepo = process.env.GITHUB_REPOSITORY || "";
  if (ghRepo.includes("/")) {
    const [owner, repo] = ghRepo.split("/");
    if (repo.toLowerCase() === `${owner.toLowerCase()}.github.io`) return "";
    return `/${repo}`;
  }
  return "";
}
const BASE_PATH = detectBasePath();
const ROOT_PREFIXES = [
  "_assets","aim-ads","aim-agents","aim-audio","aim-impact","aim-legacy","aim-maps",
  "aim-occlusion","aim-sprays","aim-tracers","aim-ui","aim-viewmodel","aim-weapons",
  "aimval","api","assets","basis","fonts","i18n","images","img","local","local-api",
  "media","next","openaim-ext","prod-api","studio","webp",
  "icon-aim-192.png","site-aim.webmanifest","site-manifest.json","sw.js",
];
const PREFIX_ALT = ROOT_PREFIXES.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
const RE_CSS_URL = new RegExp(`url\\(\\s*(["']?)\\/(?!\\/)(${PREFIX_ALT})(?=[/"')?#]|$)`, "g");
const RE_HTML_ATTR = new RegExp(`(\\b(?:src|href|content|poster)=["'])\\/(?!\\/)(${PREFIX_ALT})(?=[/"'?#]|$)`, "gi");
const RE_JS_STR = new RegExp(`(["'\`])\\/(?!\\/)(${PREFIX_ALT})(?=[/"'\`?#]|$)`, "g");
const RE_JS_IMPORT = new RegExp(`(\\bimport\\s*\\(\\s*["'\`])\\/(?!\\/)(${PREFIX_ALT})(?=[/"'\`?#]|$)`, "g");

function rewriteCssSubpath(css) {
  return BASE_PATH ? css.replace(RE_CSS_URL, `url($1${BASE_PATH}/$2`) : css;
}
function rewriteHtmlSubpath(html) {
  if (!BASE_PATH) return html;
  return html
    .replace(RE_HTML_ATTR, `$1${BASE_PATH}/$2`)
    .replace(RE_CSS_URL, `url($1${BASE_PATH}/$2`)
    .replace(RE_JS_IMPORT, `$1${BASE_PATH}/$2`);
}
function rewriteJsSubpath(js) {
  if (!BASE_PATH) return js;
  return js
    .replace(/\bhistory:m_e\(\)/g, `history:m_e(${JSON.stringify(BASE_PATH + "/")})`)
    .replace(/(location\.assign\(\s*["'`])\/(?!\/)(aim|studio|course)(?=[/"'`?#]|$)/g, `$1${BASE_PATH}/$2`)
    .replace(RE_JS_IMPORT, `$1${BASE_PATH}/$2`)
    .replace(RE_JS_STR, `$1${BASE_PATH}/$2`);
}

function buildBasePathShim() {
  if (!BASE_PATH) return "";
  const cfg = JSON.stringify({ base: BASE_PATH, prefixes: ROOT_PREFIXES });
  return `<script>(function(){
  var C=${cfg},B=C.base,P=C.prefixes,M=Object.create(null);
  for(var i=0;i<P.length;i++)M[P[i]]=1;
  var O=location.origin;
  function rw(u){
    if(typeof u!=="string"||!u)return u;
    if(u.indexOf(O+"/")===0){var p=rw(u.slice(O.length));return p===u.slice(O.length)?u:O+p;}
    if(u[0]!=="/"||u[1]==="/")return u;
    if(u===B||u.indexOf(B+"/")===0)return u;
    var rest=u.slice(1),s=rest.search(/[/?#]/),seg=s>=0?rest.slice(0,s):rest;
    return M[seg]?B+u:u;
  }
  window.__OA_BASE_PATH__=B;
  window.__oaRewriteUrl=rw;
  var f0=window.fetch;
  if(typeof f0==="function"){
    window.fetch=function(input,init){
      if(typeof input==="string")input=rw(input);
      else if(input instanceof URL){var nu=rw(input.href);if(nu!==input.href)input=nu;}
      else if(typeof Request==="function"&&input instanceof Request){
        var ru=rw(input.url);
        if(ru!==input.url)input=new Request(ru,input);
      }
      return f0.call(this,input,init);
    };
  }
  var xo=XMLHttpRequest&&XMLHttpRequest.prototype&&XMLHttpRequest.prototype.open;
  if(typeof xo==="function"){
    XMLHttpRequest.prototype.open=function(m,u){
      var a=Array.prototype.slice.call(arguments);
      if(typeof u==="string")a[1]=rw(u);
      else if(u instanceof URL)a[1]=rw(u.href);
      return xo.apply(this,a);
    };
  }
  var W0=window.Worker;
  if(typeof W0==="function"){
    window.Worker=function(u,o){return new W0(typeof u==="string"?rw(u):u,o);};
    window.Worker.prototype=W0.prototype;
  }
  var sa=Element.prototype.setAttribute;
  Element.prototype.setAttribute=function(k,v){
    if(typeof v==="string"&&(k==="src"||k==="href"||k==="poster"||k==="data"))v=rw(v);
    return sa.call(this,k,v);
  };
  [["HTMLImageElement","src"],["HTMLScriptElement","src"],["HTMLLinkElement","href"],["HTMLMediaElement","src"],["HTMLSourceElement","src"],["HTMLIFrameElement","src"]].forEach(function(pair){
    var Ctor=window[pair[0]];
    if(!Ctor||!Ctor.prototype)return;
    var d=Object.getOwnPropertyDescriptor(Ctor.prototype,pair[1]);
    if(d&&d.set&&d.configurable){
      Object.defineProperty(Ctor.prototype,pair[1],{
        configurable:true,
        enumerable:d.enumerable,
        get:d.get,
        set:function(v){return d.set.call(this,typeof v==="string"?rw(v):v);}
      });
    }
  });
  function rwRoute(u){
    if(typeof u!=="string"||!u)return u;
    if(u.indexOf(O+"/")===0){var p=rwRoute(u.slice(O.length));return p===u.slice(O.length)?u:O+p;}
    if(u[0]!=="/"||u[1]==="/")return u;
    if(u===B||u.indexOf(B+"/")===0)return u;
    return B+u;
  }
  ["pushState","replaceState"].forEach(function(fn){
    var orig=history&&history[fn];
    if(typeof orig==="function"){
      history[fn]=function(s,t,u){
        return orig.call(this,s,t,typeof u==="string"?rwRoute(u):u);
      };
    }
  });
})();</script>`;
}

function rewriteBundleForSubpath(dir, rel="") {
  if (!BASE_PATH) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      rewriteBundleForSubpath(full, r);
    } else if (e.isFile()) {
      if (r === "sw.js" || r === "site-manifest.json" || r === "index.html" || r === "404.html" || r === "aim/index.html") continue;
      const lower = e.name.toLowerCase();
      if (lower.endsWith(".css")) {
        const orig = fs.readFileSync(full, "utf-8");
        const next = rewriteCssSubpath(orig);
        if (next !== orig) fs.writeFileSync(full, next);
      } else if (lower.endsWith(".js") || lower.endsWith(".mjs")) {
        const orig = fs.readFileSync(full, "utf-8");
        const next = rewriteJsSubpath(orig);
        if (next !== orig) fs.writeFileSync(full, next);
      } else if (lower === "site-aim.webmanifest") {
        const orig = fs.readFileSync(full, "utf-8");
        const next = orig
          .replace(/"start_url"\s*:\s*"\/(?!\/)/g, `"start_url":"${BASE_PATH}/`)
          .replace(/"scope"\s*:\s*"\/(?!\/)/g, `"scope":"${BASE_PATH}/`)
          .replace(/"src"\s*:\s*"\/(?!\/)/g, `"src":"${BASE_PATH}/`);
        if (next !== orig) fs.writeFileSync(full, next);
      }
    }
  }
}

const enemyRank = require(path.join(APP_DIR, "enemy-rank.js"));
const drillShuffle = require(path.join(APP_DIR, "drill-shuffle.js"));
const drillTweaks = require(path.join(APP_DIR, "drill-tweaks.js"));
const drill3d = require(path.join(APP_DIR, "drill-3d.js"));
const drillPlan = require(path.join(APP_DIR, "drill-plan.js"));

// Chrome 109 color-mix() fallback transformer (same logic as server.ts)
function hexToRgb(hex) {
  const h = hex.trim().replace(/^#/, "");
  if (h.length === 3) return [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)];
  if (h.length === 6) return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  return null;
}

function fallbackColorMix(inner) {
  const cleaned = inner.replace(/^in\s+[\w-]+\s*,\s*/i, "");
  const parts = [];
  let depth = 0, cur = "";
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (ch === "," && depth === 0) { parts.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  if (parts.length < 2) return "rgba(255, 70, 85, 0.25)";
  const parsePart = (p) => {
    const m = /^([\s\S]+?)\s+(\d+(?:\.\d+)?)%$/.exec(p.trim());
    return m ? { color: m[1].trim(), pct: Math.max(0, Math.min(100, Number(m[2]))) } : { color: p.trim(), pct: null };
  };
  const a = parsePart(parts[0]), b = parsePart(parts[1]);
  const alpha = a.pct !== null ? a.pct / 100 : b.pct !== null ? 1 - b.pct / 100 : 0.5;
  const rgbA = a.color.startsWith("#") ? hexToRgb(a.color) : null;
  if (rgbA && b.color === "transparent") return `rgba(${rgbA[0]}, ${rgbA[1]}, ${rgbA[2]}, ${alpha.toFixed(2)})`;
  const rgbB = b.color.startsWith("#") ? hexToRgb(b.color) : null;
  if (rgbA && rgbB) {
    return `rgb(${Math.round(rgbA[0] * alpha + rgbB[0] * (1 - alpha))}, ${Math.round(rgbA[1] * alpha + rgbB[1] * (1 - alpha))}, ${Math.round(rgbA[2] * alpha + rgbB[2] * (1 - alpha))})`;
  }
  if (rgbA && /rgba\(/.test(b.color)) return b.color;
  if (b.color !== "transparent" && /^var\(/.test(b.color)) return b.color;
  if (/^var\(--(?:verdict|mf-c|au-c|pk1|dc|h-accent|aim-difficulty|difficulty-tone)/i.test(a.color)) {
    return b.color === "transparent" ? `rgba(255, 70, 85, ${(alpha * 0.6).toFixed(2)})` : b.color;
  }
  return b.color === "transparent" ? `rgba(20, 26, 36, ${Math.min(0.95, alpha).toFixed(2)})` : b.color;
}

function chrome109Css(css) {
  if (!css.includes("color-mix(")) return css;
  let out = "", i = 0;
  while (i < css.length) {
    const idx = css.indexOf("color-mix(", i);
    if (idx === -1) { out += css.slice(i); break; }
    out += css.slice(i, idx);
    let depth = 1, j = idx + "color-mix(".length;
    while (j < css.length && depth > 0) {
      if (css[j] === "(") depth++;
      else if (css[j] === ")") depth--;
      j++;
    }
    if (depth === 0) { out += fallbackColorMix(css.slice(idx + "color-mix(".length, j - 1)); i = j; }
    else { out += css.slice(idx); break; }
  }
  return out;
}

function copyTree(src, dst, filterFn) {
  if (!fs.existsSync(src)) return;
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dst, entry.name);
    if (filterFn && !filterFn(s, entry)) continue;
    if (entry.isDirectory()) {
      fs.mkdirSync(d, { recursive: true });
      copyTree(s, d, filterFn);
    } else if (entry.isFile()) {
      fs.mkdirSync(path.dirname(d), { recursive: true });
      fs.copyFileSync(s, d);
    }
  }
}

function writeFile(rel, content) {
  const target = path.join(OUT_DIR, rel);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

console.log("Building static GitHub Pages bundle -> dist-pages/ ...");
fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

// 1. Copy base/ (skip __self__ / .__file__ placeholders that we regenerate cleanly)
copyTree(BASE_DIR, OUT_DIR, (_s, e) => e.name !== "__self__" && !e.name.endsWith(".__file__"));
// 2. Overlay already-downloaded app/site/ files
copyTree(MODS_DIR, OUT_DIR);
// 3. Copy studio/ -> dist-pages/studio/
copyTree(STUDIO_DIR, path.join(OUT_DIR, "studio"));
// 4. Copy open-aim-browser/ -> dist-pages/openaim-ext/
copyTree(EXT_DIR, path.join(OUT_DIR, "openaim-ext"));

// 5. Critical GitHub Pages marker so Jekyll never drops _assets/
writeFile(".nojekyll", "");

// 6. Write Service Worker & compact manifest array
fs.copyFileSync(path.join(EXT_DIR, "sw-pages.js"), path.join(OUT_DIR, "sw.js"));
const siteManifestObj = JSON.parse(fs.readFileSync(path.join(OPEN_AIM_ROOT, "site-manifest.json"), "utf-8"));
writeFile("site-manifest.json", JSON.stringify(Object.keys(siteManifestObj)));

// 7. Patch OkAdunfX.js (shot graph) and Hwnlm6zD.js (scene titles)
const SHOT_LOOP_FROM = 'xe.kind==="shot"&&(Kt.push(xe.tick*ve)';
const SHOT_LOOP_TO = 'xe.kind==="shot"&&(window.__aimShot?.(xe),Kt.push(xe.tick*ve)';
for (const rel of ["_assets/r20261021-1/next/js/OkAdunfX.js", "next/js/OkAdunfX.js"]) {
  const f = path.join(OUT_DIR, rel);
  if (fs.existsSync(f)) {
    const src = fs.readFileSync(f, "utf-8");
    if (src.includes(SHOT_LOOP_FROM)) fs.writeFileSync(f, src.replace(SHOT_LOOP_FROM, SHOT_LOOP_TO));
  }
}
for (const rel of ["_assets/r20261021-1/next/js/Hwnlm6zD.js", "next/js/Hwnlm6zD.js"]) {
  const f = path.join(OUT_DIR, rel);
  if (fs.existsSync(f)) {
    let source = fs.readFileSync(f, "utf-8");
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
    fs.writeFileSync(f, source);
  }
}

// 8. Empty stubs for removed ad/account/diagnostic scripts & styles
for (const s of [
  "_assets/r20261021-1/js/account.js",
  "_assets/r20261021-1/js/performance-access.js",
  "_assets/r20261021-1/js/performance-diagnostics-ui.mjs",
  "_assets/r20261021-1/js/diagnostic-delivery.mjs",
  "_assets/r20261021-1/css/account.css",
]) {
  writeFile(s, "");
}

// 9. Run Chrome 109 color-mix() fallback transform over every .css file in dist-pages/
function transformAllCss(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) transformAllCss(full);
    else if (e.isFile() && e.name.toLowerCase().endsWith(".css")) {
      const orig = fs.readFileSync(full, "utf-8");
      const next = chrome109Css(orig);
      if (next !== orig) fs.writeFileSync(full, next);
    }
  }
}
transformAllCss(OUT_DIR);

// 10. Pre-generate static API JSON files (all 123 drills + 119 scenarios + plans + 3D thumbnails)
const trainingSet = JSON.parse(fs.readFileSync(path.join(APP_DIR, "training-set.json"), "utf-8"));
const baseListPath = path.join(BASE_DIR, "prod-api/api/v1/public/val/aimlab/workshop");
const baseList = JSON.parse(fs.readFileSync(baseListPath, "utf-8"));
const exported = (code) =>
  !!trainingSet.scenes[crypto.createHash("sha256").update(`creator-to-lobby:${code}`).digest("hex").slice(0, 16)];
const seen = new Set();
baseList.data = [...baseList.data, ...trainingSet.items].filter(
  (item) => item && item.shareCode && !exported(item.shareCode) && !seen.has(item.shareCode) && seen.add(item.shareCode)
);
writeFile("prod-api/api/v1/public/val/aimlab/workshop", JSON.stringify(baseList));
writeFile("prod-api/api/v1/public/val/aimlab/polls", JSON.stringify({ code: "00000", data: { running: [], ended: [] }, msg: "", local: true }));
writeFile("api/local/account", JSON.stringify({ success: true, user: null, scoreSync: null }));
writeFile("api/local/ranking", JSON.stringify({ success: true, mapId: "", mode: "desc", window: "ALL", since: 0, ranking: [] }));
writeFile("api/local/workshop/status", JSON.stringify({ signedIn: false, offline: true }));

const cardsMeta = {};
for (const [code, rawScene] of Object.entries(trainingSet.scenes)) {
  const item = trainingSet.items.find((i) => i.shareCode === code);
  const shaped = drillTweaks.apply(
    enemyRank.sceneWithRank(
      drillShuffle.shuffleScene(rawScene, Math.random, code),
      undefined,
      enemyRank.isHoldSite(rawScene, item?.type),
      false
    ),
    {}
  );
  writeFile(`prod-api/api/v1/public/val/aimlab/scenes/${code}`, JSON.stringify({ code: "00000", data: shaped, msg: "", local: true }));

  const info = enemyRank.info(rawScene);
  if (rawScene.aimShuffle) info.isNew = true;
  if (info.eligible) info.healFrom = enemyRank.healFrom(rawScene, item?.type);
  cardsMeta[code] = info;

  writeFile(`api/local/drill-tweaks/${code}.json`, JSON.stringify({ tweaks: {}, lengths: drillTweaks.LENGTHS, tracking: drillTweaks.isTracking(rawScene) }));
  try {
    const plan = drillPlan.plan(rawScene);
    if (plan) writeFile(`api/local/drill-plans/${code}.json`, JSON.stringify(plan));
  } catch {}
  try {
    const d3 = drill3d.shape(rawScene);
    if (d3) writeFile(`api/local/drill-3d/${code}.json`, JSON.stringify(d3));
  } catch {}
}

writeFile("api/local/enemy-rank-meta.json", JSON.stringify({
  canRename: false,
  ranks: enemyRank.RANKS.map(([id, name, r, color]) => ({
    id, name, color, reaction: r ? r.reaction : null, heads: r ? r.heads : false,
  })),
  cards: cardsMeta,
}));

// 11. Build injected aim/index.html (identical to server.ts)
const readAppFile = (rel) => fs.existsSync(path.join(APP_DIR, rel)) ? fs.readFileSync(path.join(APP_DIR, rel), "utf-8") : "";
const HIDE_CSS = `.aim-ad-dock, .aim-ad-label, .aim-result-ad, .al-wk-ad-card, .map-ad-anchor, body > iframe.map-ad-unit, body > iframe.aim-ad-direct-banner, aside.aim-game-credit, details.contact-credit { display: none !important; }`;
const UI_CSS = chrome109Css(readAppFile("ui.css"));
const THEME_CSS = chrome109Css(["theme-esports.css", "match-lobby.css", "playlist.css", "workshop-layout.css", "movement-hud.css"].map(readAppFile).join("\n"));
const OFFLINE_CSS = chrome109Css(readAppFile("offline.css"));
const VALORANT_IMPORT_CSS = chrome109Css(readAppFile("valorant-import.css"));
const PERF_HEAD_JS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf-head.js"), "utf-8");
const PERF_UI_JS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf-ui.js"), "utf-8");
const PERF_CSS = fs.readFileSync(path.join(EXT_DIR, "chrome109-perf.css"), "utf-8");

const UI_SCRIPT_FILES = [
  ["PAGE WATCH", "page-watch.js"], ["HAS CLASSES", "has-classes.js"], ["AUDIO MIX", "audio-mix.js"],
  ["LANGUAGE", "language.js"], ["SNIPER SCOPES", "sniper-scopes.js"], ["FAN AUDIO", "fan-audio.js"],
  ["ADVANCED TRACERS", "advanced-tracers.js"], ["LOCAL CUSTOMIZATION", "local-customization.js"],
  ["HIT SOUND", "hit-sound.js"], ["ANGLE AIDS", "angle-aids.js"], ["PLAYER TOOLS", "player-tools.js"],
  ["INTERFACE MODE", "interface-mode.js"], ["FRAME METER", "frame-meter.js"], ["VIDEO SETTINGS", "video-settings.js"],
  ["LOBBY BAR", "lobby-bar.js"], ["AIMVAL CARD", "aimval-card.js"], ["COLLECTION", "collection.js"],
  ["LEADERBOARDS", "leaderboards.js"], ["TARGET WORKSHOP", "target-workshop.js"], ["ENEMY RANK CARDS", "enemy-rank-cards.js"],
  ["KEY LAYOUT", "key-layout.js"], ["BUDDY COLLECTION", "buddy-collection.js"], ["AIM RUSH BOTS", "aim-rush-bots-ui.js"],
  ["MATCH LOBBY", "match-lobby.js"], ["PLAYLIST", "playlist.js"], ["AGENT PICKER", "agent-picker.js"],
  ["SCOPE ZOOM SETTING", "scope-zoom-setting.js"], ["NATIVE VIDEO SETTING", "native-video-setting.js"],
  ["AUTO EQUIP SETTING", "auto-equip-setting.js"], ["SKIP DEATH SETTING", "skip-death-setting.js"],
  ["STUDIO LAUNCH", "studio-launch.js"], ["COMMUNITY WORKSHOP", "community-workshop.js"],
  ["WORKSHOP LAYOUT", "workshop-layout.js"], ["WORKSHOP 3D COVERS", "workshop-3d-covers.js"],
  ["SHOT GRAPH", "shooting-error.js"], ["MOVEMENT HUD", "movement-hud.js"],
  ["VALORANT IMPORT", "valorant-import.js"], ["VALORANT IMPORT UI", "valorant-import-ui.js"],
  ["BRAND NAME", "brand-name.js"],
];

const uiScriptRun = (name, source) => `try {\n${source}\n} catch (err) { console.warn(${JSON.stringify(name)} + ":", err); }`;
const STARTUP_SCREEN_RUN = uiScriptRun("STARTUP SCREEN", readAppFile("startup-screen.js"));
const UI_SCRIPT_BATCH = [["NATIVE SKIN CATALOG", "window.__aimFolderSkins = [];"], ...UI_SCRIPT_FILES.map(([n, f]) => [n, readAppFile(f)])]
  .filter(([, s]) => s.length > 0)
  .map(([n, s]) => uiScriptRun(n, s))
  .join("\n");

const noCloseTag = (text, tag) => text.replace(new RegExp(`</${tag}`, "gi"), `<\\/${tag}`);
const LANG_HEAD = `<script>window.__aimLang = { ready: true, code: "en", t: s => s, protect() {} };</script>`;

const SW_BOOT_SNIPPET = `<script>(function(){
  if (!("serviceWorker" in navigator)) return;
  var base = location.pathname.replace(/\\/aim(\\/index\\.html)?\\/?$/, "/").replace(/\\/index\\.html$/, "/");
  if (!base.endsWith("/")) base += "/";
  if (!navigator.serviceWorker.controller) {
    navigator.serviceWorker.register(base + "sw.js", { scope: base }).then(function(){
      if (!sessionStorage.getItem("oa-sw-reloaded")) {
        sessionStorage.setItem("oa-sw-reloaded", "1");
        var wait = navigator.serviceWorker.ready;
        wait.then(function(){ location.reload(); });
      }
    }).catch(function(){});
  }
})();</script>`;

const HEAD_START = buildBasePathShim() + SW_BOOT_SNIPPET +
  `<script>${noCloseTag(PERF_HEAD_JS, "script")}</script>` +
  LANG_HEAD +
  `<style id="oa-perf-css">${noCloseTag(PERF_CSS, "style")}</style>`;
const HEAD_END = `<style id="aim-browser-theme">${noCloseTag([HIDE_CSS, UI_CSS, THEME_CSS, OFFLINE_CSS, VALORANT_IMPORT_CSS].join("\n"), "style")}</style>`;
const BODY_END = `<script>${noCloseTag(STARTUP_SCREEN_RUN, "script")}</script>` +
  `<script>${noCloseTag(UI_SCRIPT_BATCH, "script")}</script>` +
  `<script>${noCloseTag(PERF_UI_JS, "script")}</script>`;

let aimHtml = fs.readFileSync(path.join(BASE_DIR, "aim.__file__"), "utf-8");
aimHtml = aimHtml
  .replace(/<html([^>]*)lang="vi"/i, '<html$1lang="en"')
  .replace(/<link[^>]+i18n\/vi\.css[^>]*>/gi, "")
  .replace(/<title>[^<]*<\/title>/i, "<title>openVaim — open-aim (Chrome 109 / HD 4400 60 FPS)</title>")
  .replace(/<\/head>/i, (m) => HEAD_END + m);
aimHtml = /<\/body>/i.test(aimHtml)
  ? aimHtml.replace(/<\/body>(?![\s\S]*<\/body>)/i, (m) => BODY_END + m)
  : aimHtml + BODY_END;
aimHtml = rewriteHtmlSubpath(aimHtml)
  .replace(/<head[^>]*>/i, (m) => m + HEAD_START);

writeFile("aim/index.html", aimHtml);
if (BASE_PATH) {
  console.log(`Rewriting static bundle URLs for subpath ${BASE_PATH} ...`);
  rewriteBundleForSubpath(OUT_DIR);
}

// Root bootstrap index.html activates Service Worker first so all /_assets & GitHub raw assets resolve cleanly
const BOOTSTRAP_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>openVaim — Launching…</title>
<style>
  html, body { height: 100%; margin: 0; background: #0f141c; color: #f0f3f7; font: 15px/1.5 "Bahnschrift","Segoe UI",system-ui,sans-serif; display: grid; place-items: center; }
  .card { text-align: center; padding: 30px 36px; background: #131924; border: 1px solid #2b3444; border-top: 3px solid #ff4655; border-radius: 3px; }
  h1 { margin: 0 0 8px; font-size: 24px; letter-spacing: 0.14em; }
  p { margin: 0; color: #9aa6b8; font-size: 13px; }
  a { color: #ff6b77; }
</style>
</head>
<body>
<div class="card">
  <h1>OPENVAIM</h1>
  <p id="status">Starting Chrome 109 browser engine…</p>
</div>
<script>
(function () {
  var statusEl = document.getElementById("status");
  var target = "./aim/";
  function go() { location.replace(target); }
  if (!("serviceWorker" in navigator)) {
    statusEl.innerHTML = 'Service Workers are required. <a href="./aim/">Open anyway</a>';
    setTimeout(go, 1200);
    return;
  }
  navigator.serviceWorker.register("./sw.js", { scope: "./" })
    .then(function () { return navigator.serviceWorker.ready; })
    .then(function () {
      if (navigator.serviceWorker.controller) {
        go();
      } else {
        navigator.serviceWorker.addEventListener("controllerchange", go, { once: true });
        setTimeout(go, 1500);
      }
    })
    .catch(function (err) {
      statusEl.textContent = "Could not start cache worker: " + (err && err.message || err);
      setTimeout(go, 1500);
    });
})();
</script>
</body>
</html>`;

writeFile("index.html", BOOTSTRAP_HTML);
writeFile("404.html", BOOTSTRAP_HTML);

console.log(`Done! Generated dist-pages/ (basePath="${BASE_PATH || "/"}") with ${baseList.data.length} drills and ${Object.keys(trainingSet.scenes).length} scenes.`);
