/* Floating Resolution Settings, Rendering Quality Menu, Adaptive 60 FPS Scaler,
 * and 1-Click Lock 60 FPS Performance Mode for the REAL open-aim / openVaim app.
 * Pure ES2020 + Chrome 109 safe DOM/CSS. Zero backdrop-filter, zero color-mix().
 */
(function () {
  "use strict";
  if (window.__oaPerfUiLoaded) return;
  window.__oaPerfUiLoaded = true;

  var state = window.__oaPerfState;
  if (!state) return;
  var cfg = state.cfg;

  var RESOLUTIONS = [
    { id: "auto", label: "Auto (Display)" },
    { id: "640x360", label: "640 x 360 (Ultra Perf)" },
    { id: "854x480", label: "854 x 480 (FWVGA)" },
    { id: "960x540", label: "960 x 540 (qHD - HD 4400 Sweet Spot)" },
    { id: "1024x576", label: "1024 x 576 (WSVGA)" },
    { id: "1280x720", label: "1280 x 720 (720p HD)" },
    { id: "1366x768", label: "1366 x 768 (Laptop Native)" },
    { id: "1600x900", label: "1600 x 900 (900p)" },
    { id: "1920x1080", label: "1920 x 1080 (1080p FHD)" },
  ];

  function lsSet(k, v) {
    try {
      if (v === null || v === undefined) localStorage.removeItem(k);
      else localStorage.setItem(k, String(v));
    } catch (e) {}
  }

  function lsGet(k) {
    try { return localStorage.getItem(k); } catch (e) { return null; }
  }

  // Sync every setting directly into real open-aim storage keys & events
  function syncToOpenAim() {
    var root = document.documentElement;
    root.classList.toggle("oa-no-blur", !!cfg.noBlur);
    root.classList.toggle("oa-crisp-scale", !!cfg.crispUpscale);
    root.setAttribute("data-oa-aspect", cfg.aspect || "native");
    root.dataset.esUi = cfg.uiMode || "performance";

    lsSet("es-ui-mode", cfg.uiMode || "performance");
    lsSet("aim-map-culling-v1", cfg.culling === "off" ? "off" : "on");
    lsSet("aim-map-lamps-v1", cfg.lamps === "all" ? "all" : "few");
    lsSet("aim-map-textures-v1", cfg.mapTextures === "flat" ? "flat" : "normal");
    lsSet("aim-bot-ragdoll-v1", cfg.ragdoll === "on" ? "on" : "off");

    // Native/web anti-aliasing key used by open-aim video-settings.js & anti-aliasing.mjs
    var nv = {};
    try { nv = JSON.parse(lsGet("aim-native-video-v1") || "{}") || {}; } catch (e) {}
    nv.aa = Number.isInteger(cfg.aa) ? cfg.aa : 0;
    lsSet("aim-native-video-v1", JSON.stringify(nv));

    // Frame limit synced with window.__aimVideoSettings if loaded
    var lim = cfg.frameLimit;
    var fpsNum = Number(lim);
    if (fpsNum >= 30 && fpsNum <= 1000) {
      lsSet("aim-frame-custom-fps-v1", String(fpsNum));
    }
    if (window.__aimVideoSettings && typeof window.__aimVideoSettings.patch === "function") {
      try {
        if (lim === "refresh") {
          window.__aimVideoSettings.patch({ frameMode: "refresh", renderEveryNthFrame: 1, maxFps: 0 });
        } else if (lim === "unlimited") {
          window.__aimVideoSettings.patch({ frameMode: "unlimited", renderEveryNthFrame: 1, maxFps: 0 });
        } else if (fpsNum >= 30) {
          window.__aimVideoSettings.patch({ frameMode: "unlimited", renderEveryNthFrame: 1, maxFps: fpsNum });
        }
      } catch (e) {}
    }

    // Dispatch real open-aim change events
    var keys = ["aim-map-lamps-v1", "aim-native-video-v1", "aim-map-textures-v1", "aim-bot-ragdoll-v1"];
    for (var i = 0; i < keys.length; i++) {
      if (window.__aimWorkerStorageEvent) window.__aimWorkerStorageEvent(keys[i]);
    }
    window.dispatchEvent(new Event("aim-map-culling-change"));
    window.dispatchEvent(new Event("aim-potato-change"));
    window.dispatchEvent(new Event("aim-video-settings-change"));

    // Keep open-aim's own UI mode buttons in sync if Settings dialog is open
    var uiBtns = document.querySelectorAll(".es-ui-mode button");
    for (var j = 0; j < uiBtns.length; j++) {
      var on = uiBtns[j].getAttribute("data-mode") === cfg.uiMode;
      uiBtns[j].classList.toggle("is-active", on);
      uiBtns[j].setAttribute("aria-checked", String(on));
    }

    applyAspectToCanvas();
    // Notify WebGL canvas / Three.js renderer to re-read devicePixelRatio & resize
    window.dispatchEvent(new Event("resize"));
    state.saveCfg();
  }

  function applyAspectToCanvas() {
    var canvas = state.activeCanvas || document.querySelector("canvas");
    if (!canvas) return;
    if (cfg.aspect === "native") {
      canvas.style.aspectRatio = "";
      canvas.style.maxWidth = "";
      canvas.style.maxHeight = "";
      canvas.style.margin = "";
      return;
    }
    var ratio = cfg.aspect === "4:3" ? "4 / 3" : cfg.aspect === "16:10" ? "16 / 10" : "16 / 9";
    canvas.style.aspectRatio = ratio;
  }

  function applyPreset(name) {
    if (name === "perf60") {
      var vw = window.innerWidth || 1366;
      cfg.preset = "perf60";
      cfg.lock60 = true;
      cfg.resolution = vw > 1280 ? "1280x720" : "960x540";
      cfg.renderScale = state.gpu.isSoftware ? 65 : 75;
      cfg.adaptive60 = true;
      cfg.crispUpscale = false;
      cfg.aa = 0;
      cfg.lamps = "few";
      cfg.mapTextures = "flat";
      cfg.culling = "on";
      cfg.ragdoll = "off";
      cfg.noBlur = true;
      cfg.uiMode = "performance";
      cfg.frameLimit = "60";
      state.setAdaptiveScale(cfg.renderScale);
    } else if (name === "low") {
      cfg.preset = "low";
      cfg.lock60 = false;
      cfg.resolution = "1280x720";
      cfg.renderScale = 85;
      cfg.adaptive60 = false;
      cfg.aa = 0;
      cfg.lamps = "few";
      cfg.mapTextures = "flat";
      cfg.culling = "on";
      cfg.ragdoll = "off";
      cfg.noBlur = true;
      cfg.uiMode = "performance";
      cfg.frameLimit = "60";
      state.setAdaptiveScale(85);
    } else if (name === "balanced") {
      cfg.preset = "balanced";
      cfg.lock60 = false;
      cfg.resolution = "auto";
      cfg.renderScale = 100;
      cfg.adaptive60 = false;
      cfg.aa = 1;
      cfg.lamps = "few";
      cfg.mapTextures = "normal";
      cfg.culling = "on";
      cfg.ragdoll = "off";
      cfg.noBlur = true;
      cfg.uiMode = "performance";
      cfg.frameLimit = "refresh";
      state.setAdaptiveScale(100);
    } else if (name === "high") {
      cfg.preset = "high";
      cfg.lock60 = false;
      cfg.resolution = "auto";
      cfg.renderScale = 100;
      cfg.adaptive60 = false;
      cfg.aa = 2;
      cfg.lamps = "all";
      cfg.mapTextures = "normal";
      cfg.culling = "off";
      cfg.ragdoll = "on";
      cfg.noBlur = false;
      cfg.uiMode = "enhanced";
      cfg.frameLimit = "unlimited";
      state.setAdaptiveScale(100);
    }
    syncToOpenAim();
    refreshUi();
  }

  // --- Pointer lock awareness so toggle button fades during aim rounds ---
  document.addEventListener("pointerlockchange", function () {
    document.documentElement.classList.toggle("oa-pointer-locked", !!document.pointerLockElement);
  });

  // --- Build DOM UI ---
  var toggleBtn = document.createElement("button");
  toggleBtn.id = "oa-perf-toggle";
  toggleBtn.type = "button";
  toggleBtn.title = "Performance, Resolution & Chrome 109 Settings (F8)";
  toggleBtn.innerHTML = '<span class="oa-dot"></span><span class="oa-btn-txt">60 FPS / GFX</span>';

  var hud = document.createElement("div");
  hud.id = "oa-perf-hud";
  hud.hidden = cfg.hudMode === "off";

  var backdrop = document.createElement("div");
  backdrop.id = "oa-perf-backdrop";
  backdrop.hidden = true;

  var panel = document.createElement("aside");
  panel.id = "oa-perf-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", "Performance and Rendering Settings");

  panel.innerHTML = [
    '<div class="oa-head">',
    '  <div class="oa-title-wrap">',
    '    <h2 class="oa-title">Display &amp; 60 FPS Engine</h2>',
    '    <span class="oa-subtitle">Chrome 109 / Win7 / Intel HD 4400 Tuned</span>',
    '  </div>',
    '  <button type="button" class="oa-close" aria-label="Close settings">&times;</button>',
    '</div>',
    '<div class="oa-body">',
    '  <button type="button" class="oa-lock-btn" id="oa-lock60-btn">',
    '    <span>1-Click Lock 60 FPS Mode</span>',
    '    <span class="oa-lock-tag" id="oa-lock60-tag">OFF</span>',
    '  </button>',
    '  <div class="oa-section">',
    '    <h3 class="oa-section-title">Quality Preset</h3>',
    '    <div class="oa-seg" data-group="preset">',
    '      <button type="button" data-val="perf60">Perf 60</button>',
    '      <button type="button" data-val="low">Low</button>',
    '      <button type="button" data-val="balanced">Balanced</button>',
    '      <button type="button" data-val="high">High</button>',
    '    </div>',
    '  </div>',
    '  <div class="oa-section">',
    '    <h3 class="oa-section-title">Resolution &amp; Scaling</h3>',
    '    <div class="oa-row">',
    '      <label class="oa-label" for="oa-res-select">Internal Resolution</label>',
    '      <select class="oa-select" id="oa-res-select"></select>',
    '    </div>',
    '    <div class="oa-row">',
    '      <div class="oa-row-inline">',
    '        <label class="oa-label" for="oa-scale-range">Render Scale</label>',
    '        <span class="oa-value" id="oa-scale-val">100%</span>',
    '      </div>',
    '      <input class="oa-range" id="oa-scale-range" type="range" min="50" max="125" step="5" value="100" />',
    '    </div>',
    '    <div class="oa-row">',
    '      <span class="oa-label">Aspect Ratio</span>',
    '      <div class="oa-seg" data-group="aspect">',
    '        <button type="button" data-val="native">Native</button>',
    '        <button type="button" data-val="16:9">16:9</button>',
    '        <button type="button" data-val="4:3">4:3 Str</button>',
    '        <button type="button" data-val="16:10">16:10</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Adaptive 60 FPS Scaling</span>',
    '      <div class="oa-seg" data-group="adaptive60" style="flex:0 0 120px">',
    '        <button type="button" data-val="true">On</button>',
    '        <button type="button" data-val="false">Off</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Crisp Upscale (Nearest)</span>',
    '      <div class="oa-seg" data-group="crispUpscale" style="flex:0 0 120px">',
    '        <button type="button" data-val="true">On</button>',
    '        <button type="button" data-val="false">Off</button>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="oa-section">',
    '    <h3 class="oa-section-title">Rendering Quality (openVaim)</h3>',
    '    <div class="oa-row">',
    '      <span class="oa-label">Anti-Aliasing</span>',
    '      <div class="oa-seg" data-group="aa">',
    '        <button type="button" data-val="0">Off</button>',
    '        <button type="button" data-val="1">FXAA</button>',
    '        <button type="button" data-val="2">MSAA 2x</button>',
    '        <button type="button" data-val="3">MSAA 4x</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Map Lamps / Shadows</span>',
    '      <div class="oa-seg" data-group="lamps" style="flex:0 0 150px">',
    '        <button type="button" data-val="few">2 Nearest</button>',
    '        <button type="button" data-val="all">All</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Map Textures</span>',
    '      <div class="oa-seg" data-group="mapTextures" style="flex:0 0 150px">',
    '        <button type="button" data-val="flat">Flat</button>',
    '        <button type="button" data-val="normal">Normal</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Map Culling</span>',
    '      <div class="oa-seg" data-group="culling" style="flex:0 0 120px">',
    '        <button type="button" data-val="on">On</button>',
    '        <button type="button" data-val="off">Off</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Bot Ragdoll</span>',
    '      <div class="oa-seg" data-group="ragdoll" style="flex:0 0 120px">',
    '        <button type="button" data-val="off">Off</button>',
    '        <button type="button" data-val="on">On</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row-inline">',
    '      <span class="oa-label">Disable CSS Blur &amp; Glow</span>',
    '      <div class="oa-seg" data-group="noBlur" style="flex:0 0 120px">',
    '        <button type="button" data-val="true">On</button>',
    '        <button type="button" data-val="false">Off</button>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="oa-section">',
    '    <h3 class="oa-section-title">Frame Rate &amp; Monitor</h3>',
    '    <div class="oa-row">',
    '      <span class="oa-label">Frame Rate Cap</span>',
    '      <div class="oa-seg" data-group="frameLimit">',
    '        <button type="button" data-val="refresh">Display</button>',
    '        <button type="button" data-val="30">30</button>',
    '        <button type="button" data-val="60">60</button>',
    '        <button type="button" data-val="75">75</button>',
    '        <button type="button" data-val="120">120</button>',
    '        <button type="button" data-val="unlimited">Max</button>',
    '      </div>',
    '    </div>',
    '    <div class="oa-row">',
    '      <span class="oa-label">Live Perf Counter</span>',
    '      <div class="oa-seg" data-group="hudMode">',
    '        <button type="button" data-val="off">Off</button>',
    '        <button type="button" data-val="on">Compact</button>',
    '        <button type="button" data-val="details">Detailed</button>',
    '      </div>',
    '    </div>',
    '  </div>',
    '  <div class="oa-section">',
    '    <h3 class="oa-section-title">Hardware Acceleration</h3>',
    '    <div class="oa-gpu-box" id="oa-gpu-box">Detecting WebGL2 renderer...</div>',
    '    <div class="oa-note">Win7 / Chrome 109 tip: enable <b>Use hardware acceleration when available</b> in <b>chrome://settings/system</b> and set ANGLE backend to <b>D3D11</b> in <b>chrome://flags</b> for Intel HD 4400.</div>',
    '  </div>',
    '</div>',
    '<div class="oa-footer">',
    '  <span>Hotkey: <b>F8</b> &middot; Saved locally</span>',
    '  <button type="button" class="oa-reload-btn" id="oa-reload-btn">Reload for Shaders</button>',
    '</div>',
  ].join("\n");

  function mountUi() {
    if (!document.body) return;
    if (!document.getElementById("oa-perf-toggle")) document.body.appendChild(toggleBtn);
    if (!document.getElementById("oa-perf-hud")) document.body.appendChild(hud);
    if (!document.getElementById("oa-perf-backdrop")) document.body.appendChild(backdrop);
    if (!document.getElementById("oa-perf-panel")) document.body.appendChild(panel);
    refreshUi();
  }

  var resSelect = panel.querySelector("#oa-res-select");
  for (var r = 0; r < RESOLUTIONS.length; r++) {
    var opt = document.createElement("option");
    opt.value = RESOLUTIONS[r].id;
    opt.textContent = RESOLUTIONS[r].label;
    resSelect.appendChild(opt);
  }

  function openPanel(open) {
    panel.hidden = !open;
    backdrop.hidden = !open;
    if (open) refreshUi();
  }

  function refreshUi() {
    var lockBtn = panel.querySelector("#oa-lock60-btn");
    var lockTag = panel.querySelector("#oa-lock60-tag");
    lockBtn.classList.toggle("is-active", !!cfg.lock60);
    lockTag.textContent = cfg.lock60 ? "LOCKED" : "OFF";
    toggleBtn.classList.toggle("oa-locked", !!cfg.lock60);
    toggleBtn.querySelector(".oa-btn-txt").textContent = cfg.lock60 ? "60 FPS LOCK ON" : "60 FPS / GFX";

    resSelect.value = cfg.resolution;
    var scaleRange = panel.querySelector("#oa-scale-range");
    scaleRange.value = String(cfg.renderScale);
    var liveScale = cfg.adaptive60 ? Math.round(state.getAdaptiveScale()) : cfg.renderScale;
    panel.querySelector("#oa-scale-val").textContent =
      cfg.adaptive60 && liveScale !== cfg.renderScale
        ? liveScale + "% (cap " + cfg.renderScale + "%)"
        : cfg.renderScale + "%";

    var segs = panel.querySelectorAll(".oa-seg");
    for (var i = 0; i < segs.length; i++) {
      var group = segs[i].getAttribute("data-group");
      var cur = String(cfg[group]);
      var btns = segs[i].querySelectorAll("button");
      for (var j = 0; j < btns.length; j++) {
        btns[j].classList.toggle("is-active", btns[j].getAttribute("data-val") === cur);
      }
    }

    hud.hidden = cfg.hudMode === "off";

    var gpuBox = panel.querySelector("#oa-gpu-box");
    var g = state.gpu;
    var dpr = state.getEffectiveDpr().toFixed(2);
    var canvas = state.activeCanvas || document.querySelector("canvas");
    var buf = canvas ? canvas.width + "x" + canvas.height : "no active 3D canvas";
    var lines = [
      "GPU: " + g.renderer,
      "Context: " + (g.contextType || "pending") + " | Buffer: " + buf + " (DPR " + dpr + ")",
    ];
    if (g.isSoftware) {
      lines.push("WARNING: Software WebGL detected. Enable Hardware Acceleration.");
      gpuBox.classList.add("is-sw");
    } else if (g.isHD4400) {
      lines.push("Intel HD detected — use 1-Click Lock 60 FPS for steady 16.6ms frames.");
      gpuBox.classList.remove("is-sw");
    } else {
      gpuBox.classList.remove("is-sw");
    }
    gpuBox.textContent = lines.join("\n");
  }

  // Event bindings
  toggleBtn.addEventListener("click", function () { openPanel(panel.hidden); });
  backdrop.addEventListener("click", function () { openPanel(false); });
  panel.querySelector(".oa-close").addEventListener("click", function () { openPanel(false); });
  panel.querySelector("#oa-reload-btn").addEventListener("click", function () { location.reload(); });

  panel.querySelector("#oa-lock60-btn").addEventListener("click", function () {
    if (cfg.lock60) {
      applyPreset("balanced");
    } else {
      applyPreset("perf60");
    }
  });

  resSelect.addEventListener("change", function () {
    cfg.resolution = resSelect.value;
    cfg.lock60 = false;
    syncToOpenAim();
    refreshUi();
  });

  var scaleInput = panel.querySelector("#oa-scale-range");
  scaleInput.addEventListener("input", function () {
    cfg.renderScale = Number(scaleInput.value) || 100;
    state.setAdaptiveScale(cfg.renderScale);
    panel.querySelector("#oa-scale-val").textContent = cfg.renderScale + "%";
  });
  scaleInput.addEventListener("change", function () {
    cfg.renderScale = Number(scaleInput.value) || 100;
    state.setAdaptiveScale(cfg.renderScale);
    syncToOpenAim();
    refreshUi();
  });

  panel.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest(".oa-seg button") : null;
    if (!btn) return;
    var seg = btn.parentElement;
    var group = seg.getAttribute("data-group");
    var val = btn.getAttribute("data-val");
    if (group === "preset") {
      applyPreset(val);
      return;
    }
    if (group === "aa") {
      cfg.aa = Number(val);
    } else if (group === "adaptive60" || group === "crispUpscale" || group === "noBlur") {
      cfg[group] = val === "true";
      if (group === "noBlur") cfg.uiMode = cfg.noBlur ? "performance" : "enhanced";
      if (group === "adaptive60" && cfg.adaptive60) state.setAdaptiveScale(cfg.renderScale);
    } else {
      cfg[group] = val;
    }
    if (group !== "hudMode" && group !== "adaptive60") {
      cfg.lock60 = false;
    }
    syncToOpenAim();
    refreshUi();
  });

  // F8 toggles menu
  document.addEventListener("keydown", function (e) {
    if (e.key === "F8" && !e.repeat) {
      e.preventDefault();
      if (document.pointerLockElement && document.exitPointerLock) {
        try { document.exitPointerLock(); } catch (err) {}
      }
      openPanel(panel.hidden);
    } else if (e.key === "Escape" && !panel.hidden) {
      openPanel(false);
    }
  });

  // --- Frame rate monitor + Adaptive 60 FPS Dynamic Resolution Scaler ---
  var lastTime = performance.now();
  var ewmaMs = 16.67;
  var samples = [];
  var lastHudUpdate = 0;
  var slowStreak = 0;
  var fastStreak = 0;

  function tick(now) {
    var dt = now - lastTime;
    lastTime = now;
    if (dt > 0 && dt < 250) {
      ewmaMs = ewmaMs * 0.88 + dt * 0.12;
      samples.push(dt);
      if (samples.length > 120) samples.shift();

      // Adaptive scaling only when enabled and a 3D canvas exists
      if (cfg.adaptive60 && state.activeCanvas && now - lastHudUpdate > 350) {
        if (ewmaMs > 18.0) {
          slowStreak++;
          fastStreak = 0;
          if (slowStreak >= 3) {
            var nextDown = Math.max(50, state.getAdaptiveScale() - 5);
            if (nextDown !== state.getAdaptiveScale()) {
              state.setAdaptiveScale(nextDown);
              window.dispatchEvent(new Event("resize"));
            }
            slowStreak = 0;
          }
        } else if (ewmaMs < 13.0) {
          fastStreak++;
          slowStreak = 0;
          if (fastStreak >= 8) {
            var nextUp = Math.min(cfg.renderScale, state.getAdaptiveScale() + 5);
            if (nextUp !== state.getAdaptiveScale()) {
              state.setAdaptiveScale(nextUp);
              window.dispatchEvent(new Event("resize"));
            }
            fastStreak = 0;
          }
        }
      }
    }

    if (cfg.hudMode !== "off" && now - lastHudUpdate >= 250) {
      lastHudUpdate = now;
      var fps = ewmaMs > 0 ? Math.min(999, Math.round(1000 / ewmaMs)) : 0;
      hud.classList.toggle("oa-warn", fps < 55 && fps >= 35);
      hud.classList.toggle("oa-bad", fps < 35);

      if (cfg.hudMode === "on") {
        var sc = cfg.adaptive60 ? Math.round(state.getAdaptiveScale()) : cfg.renderScale;
        hud.textContent = fps + " FPS  " + ewmaMs.toFixed(1) + "ms" + (cfg.lock60 ? "  [LOCK]" : "") + (sc !== 100 ? "  " + sc + "%" : "");
      } else {
        var sorted = samples.slice().sort(function (a, b) { return b - a; });
        var worst = sorted.length ? sorted[0] : ewmaMs;
        var p99 = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.01))] : ewmaMs;
        var low1 = p99 > 0 ? Math.round(1000 / p99) : 0;
        var c = state.activeCanvas || document.querySelector("canvas");
        var buf = c ? c.width + "x" + c.height : "DOM";
        var sc2 = cfg.adaptive60 ? Math.round(state.getAdaptiveScale()) : cfg.renderScale;
        hud.textContent =
          fps + " FPS (" + ewmaMs.toFixed(1) + " ms) | 1% low " + low1 + " | worst " + worst.toFixed(1) + " ms\n" +
          "Res " + buf + " | Scale " + sc2 + "% | AA " + ["Off", "FXAA", "2x", "4x"][cfg.aa] + (cfg.lock60 ? " | LOCK 60" : "");
      }
      if (!panel.hidden) refreshUi();
    }

    requestAnimationFrame(tick);
  }

  // Expose API globally for debugging/verification
  window.__oaPerf = {
    open: function () { openPanel(true); },
    close: function () { openPanel(false); },
    applyPreset: applyPreset,
    getConfig: function () { return Object.assign({}, cfg); },
    setConfig: function (patch) {
      Object.assign(cfg, patch || {});
      syncToOpenAim();
      refreshUi();
    },
    getGpu: function () { return state.gpu; },
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      mountUi();
      syncToOpenAim();
    });
  } else {
    mountUi();
    syncToOpenAim();
  }
  requestAnimationFrame(tick);
})();
