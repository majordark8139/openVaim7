# openVaim Web (Chrome 109 / Intel HD 4400 Edition)

Browser-based edition of the real [`unkwsr/open-aim`](https://github.com/unkwsr/open-aim) (**openVaim**) tactical FPS aim trainer, engineered for **Chrome 109 on Windows 7** and **low-spec hardware** with a streaming asset cache, resolution scaling, rendering quality controls, and a **1-click Lock 60 FPS Performance Mode**.

> This repository wraps and patches the upstream `unkwsr/open-aim` web frontend and all **119 bundled training scenarios** (123 total lobby drills). Large `app/site/` assets (~2.34 GB of maps, viewmodels, skins, and audio) are fetched on demand from GitHub and cached locally so the repository stays compact.

---

## Screenshots

### Lobby — All Maps (90+ Drills)
![openVaim Lobby](docs/screenshots/lobby.png)

### Display & 60 FPS Engine Menu (`F8` / `60 FPS / GFX`)
![Display & 60 FPS Engine Settings](docs/screenshots/performance-settings.png)

### Drill Preview & Tactical Minimap (Aim Reflex — Rush)
![Aim Reflex Drill Preview](docs/screenshots/drill-preview.png)

### On-Demand 3D Map Streaming & Loading
![3D Map Loading Screen](docs/screenshots/loading-3d.png)

### Live 3D Gameplay (WebGL2)
![3D Gameplay View](docs/screenshots/gameplay-3d.png)

---

## Target Hardware & Software Limitations

This build is specifically tuned around the following **legacy software and hardware ceiling**:

| Component | Target Constraint | Why It Matters |
| --- | --- | --- |
| **Operating System** | **Windows 7 (SP1)** | End-of-life OS with older WDDM/GPU drivers and no Chromium updates past v109 |
| **Browser** | **Google Chrome 109** | Final Chrome release for Win7; lacks ES2023/ES2024 JS methods and CSS `color-mix()` (added in Chrome 111) |
| **CPU** | **Intel Core i3-4005U** (2C / 4T @ 1.7 GHz, Haswell) | Low single-thread clock and no Turbo Boost — heavy DOM reflows, CSS blur, or unculled draw calls cause frame spikes |
| **GPU** | **Intel HD Graphics 4400** (20 EUs, shared DDR3) | Very limited pixel fill-rate and memory bandwidth — MSAA, extra point/spot lights, high resolution, and `backdrop-filter` choke frame time |
| **Storage** | **Mechanical HDD** | Slow random reads cause long cold-load stalls unless assets and compiled shaders are aggressively cached |
| **Target** | **Locked 60 FPS** (`16.6 ms` frame budget) | Prioritizes consistent frame pacing and input responsiveness over visual effects |

### How Each Limitation Is Handled

- **Chrome 109 JS Compatibility (`open-aim-browser/chrome109-perf-head.js`)**
  - Installs guarded polyfills *before* any `open-aim` module runs: `Array.prototype.toSorted`, `toReversed`, `toSpliced`, `with`, `findLast`, `findLastIndex`, matching `%TypedArray%.prototype` methods, `Object.groupBy`, `Map.groupBy`, `Promise.withResolvers`, `URL.canParse`, and `AbortSignal.timeout`.
  - Supplies minimal browser shims for Electron-only globals (`window.aimDesktop`, `window.__aimDesktop`) so upstream UI scripts load without uncaught errors.
- **Chrome 109 CSS Compatibility (`server.ts` & `scripts/build-pages.mjs`)**
  - Transforms `color-mix(in srgb, ...)` rules into valid Chrome 109 `rgba(...)` / color fallbacks so backgrounds, borders, highlights, and shadows are never dropped.
  - Strips `backdrop-filter` / `-webkit-backdrop-filter`, box shadows, and text glows when Performance Mode / **Disable CSS Blur & Glow** is active (`html.oa-no-blur`).
  - The injected settings menu uses zero `color-mix()`, `oklch()`, `:has()`, or `backdrop-filter`.
- **Intel HD 4400 & i3-4005U Optimization (`open-aim-browser/chrome109-perf-ui.js`)**
  - Forces `powerPreference: "high-performance"` on both `HTMLCanvasElement` and `OffscreenCanvas` WebGL2 contexts.
  - Forces `antialias: false` when Anti-Aliasing is set to Off or Lock 60 FPS is enabled.
  - Syncs directly with openVaim's native rendering controls: **Map Culling** (`aim-map-culling-v1`), **Map Lamps** (`aim-map-lamps-v1` → 2 nearest, no spotlights), **Map Textures** (`aim-map-textures-v1` → flat colors), **Bot Ragdoll** (`aim-bot-ragdoll-v1` → off), **Anti-Aliasing** (`aim-native-video-v1.aa`), and **UI Mode** (`es-ui-mode` → `performance`).
  - Adds **dynamic resolution scaling** via `window.devicePixelRatio` interception and an EWMA frame-time monitor that steps render scale down toward `50%` under load and gently back up when frames stay under `13.0 ms`.
- **HDD-Friendly Caching**
  - **Express server (`server.ts`)**: Atomically caches streamed `app/site/` assets in `open-aim/cache/site/` using a local O(1) manifest (`open-aim/site-manifest.json`) with HTTP `Range` support and `Cache-Control: public, max-age=604800, immutable` for binaries, GLBs, textures, audio, fonts, and WASM.
  - **Static GitHub Pages build (`open-aim-browser/sw-pages.js`)**: Service Worker caches downloaded assets in the browser's `Cache API` (`openvaim-site-v1`) and rewrites MIME types (`text/javascript`, `application/wasm`, `model/gltf-binary`, etc.) so Chrome 109 accepts assets fetched from `raw.githubusercontent.com`.

---

## Display & 60 FPS Engine Controls

Click **`60 FPS / GFX`** (bottom-right) or press **`F8`** at any time (`Esc` to close):

- **1-Click Lock 60 FPS Mode**: Instantly applies `Perf 60` — `1280×720` (or `960×540` on smaller displays), `75%` render scale, Adaptive 60 FPS scaling ON, Anti-Aliasing Off, 2 Nearest Lamps, Flat Map Textures, Map Culling ON, Bot Ragdoll Off, CSS Blur/Glow Disabled, Performance UI mode, and 60 FPS cap.
- **Quality Presets**: `Perf 60`, `Low`, `Balanced`, `High`.
- **Resolution & Scaling**:
  - Presets: `Auto (Display)`, `640×360`, `854×480`, `960×540` (HD 4400 sweet spot), `1024×576`, `1280×720`, `1366×768`, `1600×900`, `1920×1080`.
  - Render Scale slider: `50%` – `125%` (5% steps).
  - Aspect Ratio: `Native`, `16:9`, `4:3 Stretched`, `16:10`.
  - Adaptive 60 FPS Scaling toggle & Crisp Upscale (nearest-neighbor) toggle.
- **Rendering Quality (synced with openVaim)**: Anti-Aliasing (`Off` / `FXAA` / `MSAA 2x` / `MSAA 4x`), Map Lamps (`2 Nearest` / `All`), Map Textures (`Flat` / `Normal`), Map Culling (`On` / `Off`), Bot Ragdoll (`Off` / `On`), Disable CSS Blur & Glow (`On` / `Off`).
- **Frame Rate & Monitor**: Frame cap (`Display`, `30`, `60`, `75`, `120`, `Max`), Live Perf Counter (`Off`, `Compact`, `Detailed` with FPS, frame ms, 1% low, worst frame, buffer resolution, scale %), and active WebGL2 GPU/software renderer readout.

---

## Recommended Chrome 109 (Windows 7) Settings

For real hardware acceleration on Intel HD 4400:

1. Open `chrome://settings/system` → enable **Use hardware acceleration when available** and relaunch.
2. Open `chrome://flags/#use-angle` → set **Choose ANGLE graphics backend** to **D3D11** and relaunch.
3. Open the app, press **`F8`**, and click **1-Click Lock 60 FPS Mode** (then click **Reload for Shaders** once after toggling lamps/textures/AA).
4. Close background tabs and keep power plan on **High Performance** so the i3-4005U stays at its full 1.7 GHz clock.

---

## Running Locally

Requires **Node.js 20+** (22 recommended).

```bash
npm install
npm run dev
```

Open **`http://localhost:3000`** (redirects to `/aim`). The first time you pick a map or weapon skin, the server downloads the needed file from `raw.githubusercontent.com/unkwsr/open-aim/main/app/site/` into `open-aim/cache/site/` so subsequent launches load locally from disk.

### Available Scripts

- `npm run dev` — Starts the Express server (`tsx server.ts`) on port `3000`
- `npm run build` — Bundles `server.ts` to `dist/server.mjs`
- `npm run build:pages` — Generates the pure static GitHub Pages bundle in `dist-pages/`
- `npm run lint` — Runs `tsc --noEmit`

---

## Hosting on GitHub Pages

This repo includes a static build script (`scripts/build-pages.mjs`) and a GitHub Actions workflow (`.github/workflows/pages.yml`) so other players can open it from a public GitHub Pages link without running Node.js:

1. Push this repository to a public GitHub repo named **`<your-username>.github.io`**.
   - Using the root `<your-username>.github.io` domain is important so root-relative `/_assets/`, `/aim-maps/`, and `/prod-api/` paths are cleanly intercepted by the Service Worker (`sw.js`).
2. In your repo on GitHub, go to **Settings → Pages → Source** and select **GitHub Actions**.
3. Wait for the **Deploy openVaim to GitHub Pages** workflow to finish — your game will be live at `https://<your-username>.github.io/`.

---

## Notes & Limitations

- **Ping vs. FPS**: Aiming, movement, hit detection, and rendering run entirely client-side in your browser once loaded. Server distance only affects initial asset download speed, not gameplay latency.
- **Automated Verification**: Screenshots above were captured in headless Chromium using **SwiftShader software WebGL** (as shown by the software-rendering warning in the gameplay screenshot). Real-world locked 60 FPS requires hardware acceleration enabled on actual Windows 7 / Intel HD 4400 hardware.
- **Static Hosting (GitHub Pages)**: Online accounts, server-side drill renaming, and Discord OAuth are disabled offline/static; local preferences and training history stay in browser `localStorage`.
- **Optional Baked Occlusion Data**: Some arena maps (such as `fastreflex`) do not ship an occlusion JSON file upstream in `unkwsr/open-aim`; the game safely ignores the missing file.

---

## Project Structure

```text
server.ts                     # Express server + GitHub asset caching proxy + Chrome 109 CSS transform
open-aim/                     # Upstream unkwsr/open-aim core files, 119 scenarios & manifest
open-aim-browser/
  chrome109-perf-head.js      # Synchronous Chrome 109 polyfills, WebGL2 hook, DPR scaler & shims
  chrome109-perf-ui.js        # Display & 60 FPS Engine menu + adaptive scaler + FPS counter
  chrome109-perf.css          # Chrome 109-safe UI stylesheet (zero backdrop-filter / color-mix)
  sw-pages.js                 # Service Worker for static GitHub Pages caching & MIME fixing
scripts/build-pages.mjs       # Static GitHub Pages generator (-> dist-pages/)
.github/workflows/pages.yml   # GitHub Actions workflow for Pages deployment
docs/screenshots/             # README screenshots
```

---

## Credits

All core aim trainer code, maps, models, scenarios, and UI come from **[`unkwsr/open-aim`](https://github.com/unkwsr/open-aim)** (**openVaim**). This repository adds Chrome 109 / Windows 7 compatibility patches, low-spec performance tooling, on-demand asset caching, and static GitHub Pages deployment support.
