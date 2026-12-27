/* Chrome 109 (Windows 7) synchronous polyfills & browser shims for real open-aim.
 * Runs BEFORE any open-aim module or script executes.
 */
(function () {
  "use strict";

  // --- 1. ES2023 / ES2024 polyfills missing in Chrome 109 ---
  function def(obj, prop, fn) {
    if (obj && typeof obj[prop] !== "function") {
      try {
        Object.defineProperty(obj, prop, {
          value: fn,
          writable: true,
          configurable: true,
          enumerable: false,
        });
      } catch (e) {}
    }
  }

  def(Array.prototype, "toSorted", function (compareFn) {
    var copy = Array.prototype.slice.call(this);
    return copy.sort(compareFn);
  });

  def(Array.prototype, "toReversed", function () {
    return Array.prototype.slice.call(this).reverse();
  });

  def(Array.prototype, "toSpliced", function (start, deleteCount) {
    var copy = Array.prototype.slice.call(this);
    var items = Array.prototype.slice.call(arguments, 2);
    if (arguments.length === 0) return copy;
    if (arguments.length === 1) {
      copy.splice(start);
    } else {
      copy.splice.apply(copy, [start, deleteCount].concat(items));
    }
    return copy;
  });

  def(Array.prototype, "with", function (index, value) {
    var copy = Array.prototype.slice.call(this);
    var len = copy.length;
    var i = Number(index);
    if (i !== i) i = 0;
    else i = Math.trunc(i);
    if (i < 0) i = len + i;
    if (i < 0 || i >= len) throw new RangeError("Invalid index : " + index);
    copy[i] = value;
    return copy;
  });

  def(Array.prototype, "findLast", function (predicate, thisArg) {
    for (var i = this.length - 1; i >= 0; i--) {
      var val = this[i];
      if (predicate.call(thisArg, val, i, this)) return val;
    }
    return undefined;
  });

  def(Array.prototype, "findLastIndex", function (predicate, thisArg) {
    for (var i = this.length - 1; i >= 0; i--) {
      if (predicate.call(thisArg, this[i], i, this)) return i;
    }
    return -1;
  });

  // TypedArray polyfills (Chrome 109 lacks toSorted/toReversed/with)
  var TypedArrayProto =
    typeof Uint8Array === "function" ? Object.getPrototypeOf(Uint8Array.prototype) : null;
  if (TypedArrayProto) {
    def(TypedArrayProto, "toSorted", function (compareFn) {
      return new this.constructor(this).sort(compareFn);
    });
    def(TypedArrayProto, "toReversed", function () {
      return new this.constructor(this).reverse();
    });
    def(TypedArrayProto, "with", function (index, value) {
      var copy = new this.constructor(this);
      var len = copy.length;
      var i = Math.trunc(Number(index) || 0);
      if (i < 0) i = len + i;
      if (i < 0 || i >= len) throw new RangeError("Invalid index : " + index);
      copy[i] = value;
      return copy;
    });
    def(TypedArrayProto, "findLast", function (predicate, thisArg) {
      for (var i = this.length - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return this[i];
      }
      return undefined;
    });
    def(TypedArrayProto, "findLastIndex", function (predicate, thisArg) {
      for (var i = this.length - 1; i >= 0; i--) {
        if (predicate.call(thisArg, this[i], i, this)) return i;
      }
      return -1;
    });
  }

  def(Object, "groupBy", function (items, callbackFn) {
    var out = Object.create(null);
    var i = 0;
    for (var val of items) {
      var key = callbackFn(val, i++);
      if (!Object.prototype.hasOwnProperty.call(out, key)) out[key] = [];
      out[key].push(val);
    }
    return out;
  });

  def(Map, "groupBy", function (items, callbackFn) {
    var out = new Map();
    var i = 0;
    for (var val of items) {
      var key = callbackFn(val, i++);
      if (!out.has(key)) out.set(key, []);
      out.get(key).push(val);
    }
    return out;
  });

  def(Promise, "withResolvers", function () {
    var resolve, reject;
    var promise = new Promise(function (res, rej) {
      resolve = res;
      reject = rej;
    });
    return { promise: promise, resolve: resolve, reject: reject };
  });

  def(URL, "canParse", function (url, base) {
    try {
      new URL(url, base);
      return true;
    } catch (e) {
      return false;
    }
  });

  if (typeof AbortSignal === "function" && typeof AbortSignal.timeout !== "function") {
    def(AbortSignal, "timeout", function (ms) {
      var ctrl = new AbortController();
      setTimeout(function () {
        var err = new Error("The operation timed out.");
        err.name = "TimeoutError";
        ctrl.abort(err);
      }, ms);
      return ctrl.signal;
    });
  }

  // --- 2. Load saved Chrome 109 / HD 4400 performance config ---
  var CONFIG_KEY = "oa-perf-config-v1";
  var DEFAULTS = {
    preset: "balanced",
    lock60: false,
    resolution: "auto", // 'auto' or 'WxH'
    renderScale: 100, // 50..125
    aspect: "native", // 'native' | '16:9' | '4:3' | '16:10'
    adaptive60: false,
    crispUpscale: false,
    aa: 0, // 0=Off, 1=FXAA, 2=MSAA2x, 3=MSAA4x
    lamps: "few", // 'few' | 'all'
    mapTextures: "normal", // 'flat' | 'normal'
    culling: "on", // 'on' | 'off'
    ragdoll: "off", // 'off' | 'on'
    noBlur: true,
    uiMode: "performance", // 'performance' | 'enhanced'
    frameLimit: "60", // 'refresh' | '30' | '45' | '60' | '75' | '120' | 'unlimited'
    hudMode: "on", // 'off' | 'on' | 'details'
  };

  function loadCfg() {
    try {
      var raw = JSON.parse(localStorage.getItem(CONFIG_KEY) || "null");
      if (raw && typeof raw === "object") {
        var out = {};
        for (var k in DEFAULTS) {
          out[k] = Object.prototype.hasOwnProperty.call(raw, k) ? raw[k] : DEFAULTS[k];
        }
        return out;
      }
    } catch (e) {}
    return Object.assign({}, DEFAULTS);
  }

  var cfg = loadCfg();
  var adaptiveScale = cfg.renderScale;

  // Compute effective DPR before Three.js / open-aim reads window.devicePixelRatio
  var nativeDpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
  try {
    Object.defineProperty(window, "__oaNativeDpr", { value: nativeDpr, configurable: true });
  } catch (e) {}

  function computeEffectiveDpr() {
    var vw = Math.max(320, window.innerWidth || 1280);
    var vh = Math.max(240, window.innerHeight || 720);
    var resFactor = 1;
    if (cfg.resolution && cfg.resolution !== "auto") {
      var parts = String(cfg.resolution).split("x");
      var tw = Number(parts[0]);
      var th = Number(parts[1]);
      if (tw > 0 && th > 0) {
        // Scale down/up so pixel area matches the requested target resolution
        resFactor = Math.sqrt((tw * th) / (vw * vh));
      }
    }
    var scalePct = cfg.adaptive60 ? adaptiveScale : cfg.renderScale;
    var factor = resFactor * (Math.max(40, Math.min(125, Number(scalePct) || 100)) / 100);
    // For Win7 / HD 4400 stability, avoid runaway HiDPI buffers when not explicitly >100%
    if (cfg.noBlur || cfg.lock60) {
      return Math.max(0.4, Math.min(1.25, factor));
    }
    return Math.max(0.4, Math.min(nativeDpr * 1.25, factor * (cfg.resolution === "auto" ? 1 : 1)));
  }

  window.__oaPerfState = {
    cfg: cfg,
    nativeDpr: nativeDpr,
    getAdaptiveScale: function () { return adaptiveScale; },
    setAdaptiveScale: function (v) { adaptiveScale = v; },
    getEffectiveDpr: computeEffectiveDpr,
    saveCfg: function () {
      try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)); } catch (e) {}
    },
    gpu: { renderer: "Detecting…", vendor: "", isSoftware: false, isHD4400: false, contextType: "" },
    activeCanvas: null,
  };

  try {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      get: function () {
        return computeEffectiveDpr();
      },
    });
  } catch (e) {}

  // Apply early CSS classes before first paint (zero flash)
  var root = document.documentElement;
  if (cfg.noBlur) root.classList.add("oa-no-blur");
  if (cfg.crispUpscale) root.classList.add("oa-crisp-scale");
  root.setAttribute("data-oa-aspect", cfg.aspect || "native");
  root.dataset.esUi = cfg.uiMode || "performance";

  // --- 3. Hardware Acceleration WebGL2 Hook (forces high-performance GPU, kills MSAA in perf mode) ---
  function wrapGetContext(proto) {
    if (!proto || typeof proto.getContext !== "function" || proto.getContext.__oaWrapped) return;
    var origGetContext = proto.getContext;
    var wrapped = function (type, attrs) {
      var t = String(type || "").toLowerCase();
      var isGl = t === "webgl2" || t === "webgl" || t === "experimental-webgl";
      if (isGl) {
        var next = Object.assign({}, attrs || {});
        // Always prefer hardware GPU (critical on Intel i3-4005U / HD 4400 / dual-GPU Win7 laptops)
        next.powerPreference = "high-performance";
        if (cfg.aa === 0 || cfg.lock60 || cfg.preset === "perf60") {
          next.antialias = false;
        }
        // Only disable preserveDrawingBuffer if caller didn't explicitly ask for it
        if (next.preserveDrawingBuffer === undefined) {
          next.preserveDrawingBuffer = false;
        }
        var ctx = origGetContext.call(this, type, next);
        if (ctx && typeof window !== "undefined") {
          if (this instanceof HTMLCanvasElement) {
            window.__oaPerfState.activeCanvas = this;
            this.classList.add("oa-3d-canvas");
          }
          try {
            var dbg = ctx.getExtension("WEBGL_debug_renderer_info");
            var r = dbg ? ctx.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER);
            var v = dbg ? ctx.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : ctx.getParameter(ctx.VENDOR);
            var rs = String(r || "");
            window.__oaPerfState.gpu = {
              renderer: rs || "Unknown WebGL GPU",
              vendor: String(v || ""),
              isSoftware: /swiftshader|llvmpipe|software|basic render|warp|subzero/i.test(rs),
              isHD4400: /hd graphics 4\d\d\d|haswell|intel.*hd/i.test(rs),
              contextType: t,
            };
          } catch (e) {}
        }
        return ctx;
      }
      return origGetContext.apply(this, arguments);
    };
    wrapped.__oaWrapped = true;
    proto.getContext = wrapped;
  }

  if (typeof HTMLCanvasElement === "function") wrapGetContext(HTMLCanvasElement.prototype);
  if (typeof OffscreenCanvas === "function") wrapGetContext(OffscreenCanvas.prototype);

  // --- 4. Minimal safe browser shims for Electron-only globals ---
  if (!window.aimDesktop) {
    window.aimDesktop = {
      version: "1.3.0-web",
      vsync: true,
      vsyncSaved: false,
      installed: false,
      isBrowser: true,
      displays: [{ hz: 60, current: true, primary: true }],
      requestFullscreen: function () {
        if (document.documentElement.requestFullscreen) {
          document.documentElement.requestFullscreen().catch(function () {});
        }
      },
      quit: function () {},
      restart: function () { location.reload(); },
      setDisplayMode: function () {},
    };
  }

  if (!window.__aimDesktop) {
    window.__aimDesktop = {
      isBrowser: true,
      native: {
        state: function () { return Promise.resolve({ available: false, reason: "browser" }); },
      },
      workshop: {
        status: function () { return Promise.resolve({ signedIn: false, offline: true }); },
        signIn: function () { return Promise.resolve({ ok: false, message: "Browser mode" }); },
        signOut: function () { return Promise.resolve({ ok: true }); },
        onAuth: function () { return function () {}; },
      },
      updates: {
        check: function () { return Promise.resolve({ available: false }); },
      },
      skins: {
        list: function () { return Promise.resolve([]); },
        onProgress: function () { return function () {}; },
      },
    };
  }

  if (!window.__aimWorkerStorageEvent) {
    window.__aimWorkerStorageEvent = function (key) {
      try {
        window.dispatchEvent(
          new CustomEvent("aim-worker-storage", { detail: { key: key } })
        );
      } catch (e) {}
    };
  }
})();
