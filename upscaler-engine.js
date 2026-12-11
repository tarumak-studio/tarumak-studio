/* upscaler-engine.js — Tarumak Studio AI Image Upscaler engine
 *
 * Loaded LAZILY by INIT['ai-image-upscaler'] on first use — this file is
 * never part of any other page's payload (code-splitting contract).
 *
 * PROVIDER ABSTRACTION
 * ────────────────────
 *   UpscaleEngine.run({canvas, scale, onProgress, signal}) -> Promise<{canvas, engine}>
 *
 *   Providers (tried in order of `PROVIDER_ORDER`, first available wins):
 *     browser-neural    ESRGAN via UpscalerJS + TF.js, loaded from CDN on
 *                       demand. Best quality. May be unavailable (CDN
 *                       blocked, WebGL missing, old browser) — that is a
 *                       normal, handled state, not an error.
 *     browser-classical Progressive 2-step Lanczos-style canvas resize +
 *                       gated unsharp mask. Always available, zero
 *                       downloads, transparency-safe. Guaranteed baseline.
 *     cloudflare-ai     Server-side stub — OFF until an endpoint is
 *                       configured (see REMOTE below). Never fakes output.
 *     replicate         Same contract, OFF by default.
 *     fal               Same contract, OFF by default.
 *
 *   Remote providers are wired but disabled: they require a proxy endpoint
 *   (never an API key in client JS — same rule as worker.js for AI search).
 *   To enable one later: set REMOTE.endpoint to your Worker URL and flip
 *   REMOTE.provider. No UI changes needed.
 */
(function () {
  'use strict';

  /* ── Remote provider config (single switch point) ─────────────── */
  var REMOTE = {
    provider: null,          /* 'cloudflare-ai' | 'replicate' | 'fal' | null */
    endpoint: null           /* your proxy Worker URL; keys live server-side */
  };

  /* Verified against the official UpscalerJS docs (script-tag usage):
     TF.js loads FIRST, then the model UMD (exposes a global like
     ESRGANMedium2x), then the upscaler UMD (exposes global Upscaler).
     esrgan-medium = the quality/speed balance tier; native 4x model
     exists, so 4x is ONE real model pass, not two stacked 2x passes. */
  var NEURAL_CDN = {
    tf:      'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js',
    model2x: 'https://cdn.jsdelivr.net/npm/@upscalerjs/esrgan-medium@1.0.0-beta.11/dist/umd/2x.min.js',
    model4x: 'https://cdn.jsdelivr.net/npm/@upscalerjs/esrgan-medium@1.0.0-beta.11/dist/umd/4x.min.js',
    lib:     'https://cdn.jsdelivr.net/npm/upscaler@1.0.0/dist/browser/umd/upscaler.min.js'
  };
  /* Neural input cap: patch-based inference cost grows with input area.
     Above ~4MP the wait becomes minutes — fall through to classical with
     an honest message instead of freezing someone's phone. */
  var NEURAL_MAX_INPUT_PX = 4000000;

  function loadScriptOnce(src, globName) {
    return new Promise(function (res, rej) {
      if (globName && window[globName]) { res(); return; }
      if (document.querySelector('script[src="' + src + '"]')) {
        var n = 0, iv = setInterval(function () {
          if (!globName || window[globName]) { clearInterval(iv); res(); }
          else if (++n > 200) { clearInterval(iv); rej(new Error('timeout ' + src)); }
        }, 150);
        return;
      }
      var s = document.createElement('script');
      s.src = src;
      s.onload = function () { res(); };
      s.onerror = function () { rej(new Error('failed ' + src)); };
      document.head.appendChild(s);
    });
  }

  var neuralInstances = {};   /* one Upscaler per scale, cached */

  /* ── Provider: browser-neural ──────────────────────────────────── */
  var BrowserNeural = {
    id: 'browser-neural',
    label: 'AI super-resolution (ESRGAN, in your browser)',
    available: function () {
      try {
        var c = document.createElement('canvas');
        return !!(window.WebAssembly && (c.getContext('webgl2') || c.getContext('webgl')));
      } catch (e) { return false; }
    },
    load: function (factor) {
      var key = factor >= 4 ? '4' : '2';
      if (neuralInstances[key]) return Promise.resolve(neuralInstances[key]);
      var modelSrc  = key === '4' ? NEURAL_CDN.model4x : NEURAL_CDN.model2x;
      var modelGlob = key === '4' ? 'ESRGANMedium4x'   : 'ESRGANMedium2x';
      /* Order matters and is sequential by design: tf → model → lib */
      return loadScriptOnce(NEURAL_CDN.tf, 'tf')
        .then(function () { return loadScriptOnce(modelSrc, modelGlob); })
        .then(function () { return loadScriptOnce(NEURAL_CDN.lib, 'Upscaler'); })
        .then(function () {
          /* Tolerate both UMD global shapes the model packages have used:
             a direct global (ESRGANMedium2x) or a namespace object
             (ESRGANMedium['2x'] / .x2). */
          var model = window[modelGlob]
            || (window.ESRGANMedium && (window.ESRGANMedium[key + 'x'] || window.ESRGANMedium['x' + key]));
          if (typeof window.Upscaler !== 'function') throw new Error('Upscaler library global missing after load');
          if (!model) throw new Error('model global missing after load (' + modelGlob + ')');
          neuralInstances[key] = new window.Upscaler({ model: model });
          return neuralInstances[key];
        });
    },
    run: function (opts) {
      var factor = opts.scale, canvas = opts.canvas;
      var targetW = canvas.width * factor, targetH = canvas.height * factor;
      var neuralInput = canvas, needsFinalMatch = false;
      if (canvas.width * canvas.height > NEURAL_MAX_INPUT_PX) {
        /* Large photos: run the model on a copy reduced to the inference
           budget, then resize once to the exact requested output size. */
        var s = Math.sqrt(NEURAL_MAX_INPUT_PX / (canvas.width * canvas.height));
        var dw = Math.max(1, Math.round(canvas.width * s)), dh = Math.max(1, Math.round(canvas.height * s));
        var proxy = document.createElement('canvas');
        proxy.width = dw; proxy.height = dh;
        var px = proxy.getContext('2d');
        px.imageSmoothingEnabled = true; px.imageSmoothingQuality = 'high';
        px.drawImage(canvas, 0, 0, dw, dh);
        neuralInput = proxy; needsFinalMatch = true;
      }
      /* The model only sees RGB. Transparent pixels are flattened onto
         the image's own average colour (not black, which would leave dark
         halos), and the original alpha is put back after upscaling. */
      var prep = flattenAlpha(neuralInput);
      if (opts.onProgress) opts.onProgress(0.02, needsFinalMatch ? 'Preparing large image for AI processing…' : 'Loading AI model (one-time, cached)…');
      var span = needsFinalMatch ? 0.75 : 0.88;
      var report = progressReporter(opts, span);
      return runInWorker(prep.canvas, factor, opts, report).catch(function (e) {
        if (e && e.message === 'cancelled') throw e;
        /* Worker unavailable (old browser, no OffscreenCanvas WebGL, CDN
           blocked inside workers): same model on the main thread. */
        window.UpscaleEngine.lastErrors['browser-neural-worker'] = (e && e.message) || String(e);
        try { console.warn('[upscaler] worker path unavailable, using main thread:', e); } catch (_) {}
        return runOnMainThread(prep.canvas, factor, opts, report);
      }).then(function (c) {
        if (opts.signal && opts.signal.cancelled) throw new Error('cancelled');
        if (needsFinalMatch && (c.width !== targetW || c.height !== targetH)) {
          if (opts.onProgress) opts.onProgress(0.92, 'Matching final resolution…');
          var final = document.createElement('canvas');
          final.width = targetW; final.height = targetH;
          var fx = final.getContext('2d');
          fx.imageSmoothingEnabled = true; fx.imageSmoothingQuality = 'high';
          fx.drawImage(c, 0, 0, targetW, targetH);
          c = final;
        }
        if (prep.hasAlpha) {
          if (opts.onProgress) opts.onProgress(0.96, 'Restoring transparency…');
          restoreAlpha(c, canvas);
        }
        return { canvas: c, engine: BrowserNeural.label };
      });
    }
  };

  /* Progress for the model pass, with a time-left estimate measured from
     the real rate so far (shown once there is enough to go on). */
  function progressReporter(opts, span) {
    var t0 = 0;
    return function (p) {
      if (opts.signal && opts.signal.cancelled) return;
      if (!t0) t0 = performance.now();
      var msg = 'AI reconstructing detail — ' + Math.round(p * 100) + '%';
      var el = (performance.now() - t0) / 1000;
      if (p >= 0.08 && p < 1 && el > 2) {
        var left = Math.max(1, Math.round(el / p * (1 - p)));
        msg += left < 60 ? ' · about ' + left + ' s left' : ' · about ' + Math.round(left / 60) + ' min left';
      }
      if (opts.onProgress) opts.onProgress(0.05 + p * span, msg);
    };
  }

  /* One reusable worker: the model stays loaded between runs. Cancel
     terminates it (a fresh one is made next time). */
  var UPW_V='11e9b63b24';
  var aiWorker = null, workerBroken = false;
  function killWorker() { if (aiWorker) { try { aiWorker.terminate(); } catch (e) {} aiWorker = null; } }
  function runInWorker(c, factor, opts, report) {
    return new Promise(function (resolve, reject) {
      if (workerBroken || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined') {
        reject(new Error('worker path not supported here')); return;
      }
      var id;
      try { id = c.getContext('2d').getImageData(0, 0, c.width, c.height); }
      catch (e) { reject(e); return; }
      if (!aiWorker) {
        try { aiWorker = new Worker('/upscaler-ai-worker.js?v='+UPW_V); }
        catch (e) { workerBroken = true; reject(e); return; }
      }
      var w = aiWorker, done = false;
      var poll = setInterval(function () {
        if (opts.signal && opts.signal.cancelled) { finish(); killWorker(); reject(new Error('cancelled')); }
      }, 200);
      function finish() { done = true; clearInterval(poll); w.onmessage = null; w.onerror = null; }
      w.onmessage = function (e) {
        var m = e.data;
        if (done) return;
        if (m.ready) { if (opts.onProgress) opts.onProgress(0.05, 'AI reconstructing detail…'); return; }
        if (m.p != null) { report(m.p); return; }
        finish();
        if (m.error) {
          killWorker();
          if (/backend is/.test(m.error)) workerBroken = true;
          reject(new Error(m.error)); return;
        }
        var out = document.createElement('canvas');
        out.width = m.w; out.height = m.h;
        out.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.buf), m.w, m.h), 0, 0);
        resolve(out);
      };
      w.onerror = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        finish(); killWorker(); workerBroken = true;
        reject(new Error('worker error: ' + ((ev && ev.message) || 'failed to start')));
      };
      w.postMessage({ scale: factor, w: id.width, h: id.height, buf: id.data.buffer, patchSize: 64, padding: 2 }, [id.data.buffer]);
    });
  }

  /* Fallback: same model on the main thread (the page is busy while it runs). */
  function runOnMainThread(c, factor, opts, report) {
    return BrowserNeural.load(factor).then(function (upscaler) {
      if (opts.signal && opts.signal.cancelled) throw new Error('cancelled');
      if (opts.onProgress) opts.onProgress(0.05, 'AI reconstructing detail…');
      var call = upscaler.execute || upscaler.upscale;
      if (typeof call !== 'function') throw new Error('Upscaler instance has neither execute() nor upscale()');
      return call.call(upscaler, c, { output: 'base64', patchSize: 64, padding: 2, progress: report });
    }).then(function (b64) {
      if (opts.signal && opts.signal.cancelled) throw new Error('cancelled');
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () {
          var o = document.createElement('canvas');
          o.width = img.naturalWidth; o.height = img.naturalHeight;
          o.getContext('2d').drawImage(img, 0, 0);
          res(o);
        };
        img.onerror = function () { rej(new Error('neural output decode failed')); };
        img.src = b64;
      });
    });
  }

  /* Returns {canvas, hasAlpha}. Opaque images are passed through as is. */
  function flattenAlpha(c) {
    var ctx = c.getContext('2d', { willReadFrequently: true }), id;
    try { id = ctx.getImageData(0, 0, c.width, c.height); } catch (e) { return { canvas: c, hasAlpha: false }; }
    var d = id.data, n = d.length, i, has = false, sr = 0, sg = 0, sb = 0, cnt = 0;
    for (i = 3; i < n; i += 4) { if (d[i] < 255) { has = true; break; } }
    if (!has) return { canvas: c, hasAlpha: false };
    for (i = 0; i < n; i += 4) { if (d[i + 3] > 200) { sr += d[i]; sg += d[i + 1]; sb += d[i + 2]; cnt++; } }
    var mr = cnt ? sr / cnt : 128, mg = cnt ? sg / cnt : 128, mb = cnt ? sb / cnt : 128;
    for (i = 0; i < n; i += 4) {
      var a = d[i + 3] / 255;
      if (a < 1) {
        d[i] = d[i] * a + mr * (1 - a); d[i + 1] = d[i + 1] * a + mg * (1 - a); d[i + 2] = d[i + 2] * a + mb * (1 - a);
        d[i + 3] = 255;
      }
    }
    var out = document.createElement('canvas');
    out.width = c.width; out.height = c.height;
    out.getContext('2d').putImageData(id, 0, 0);
    return { canvas: out, hasAlpha: true };
  }

  /* Put the source's alpha (resized smoothly to the output size) back. */
  function restoreAlpha(out, src) {
    var m = document.createElement('canvas');
    m.width = out.width; m.height = out.height;
    var mx = m.getContext('2d', { willReadFrequently: true });
    mx.imageSmoothingEnabled = true; mx.imageSmoothingQuality = 'high';
    mx.drawImage(src, 0, 0, out.width, out.height);
    var ox = out.getContext('2d', { willReadFrequently: true });
    var od, md;
    try { od = ox.getImageData(0, 0, out.width, out.height); md = mx.getImageData(0, 0, out.width, out.height).data; }
    catch (e) { return; }
    var d = od.data;
    for (var i = 3; i < d.length; i += 4) d[i] = md[i];
    ox.putImageData(od, 0, 0);
  }

  /* Gated median denoise — cleans JPEG artifacts/noise BEFORE the resize
     amplifies them, rather than after. Ported from enhancer-engine.js's
     proven, unit-tested implementation (same contract: canvas in,
     mutates in place). Gated by EDGE so real detail is never touched \u2014
     only pixels close to their local median (speckle noise) are pulled
     toward it. */
  /* Shared numeric sort comparator — defined once, not re-created as a
     closure on every pixel (Array.prototype.sort's default comparator
     does STRING comparison, which is wrong for multi-digit pixel
     values, so a real comparator is required; it just doesn't need to
     be a fresh function literal every call). */
  function sortNum(a, b) { return a - b; }

  function denoiseAsync(canvas, strength, onP, signal) {
    return new Promise(function (res, rej) {
      if (!strength) { res(); return; }
      var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
      var id, d, src;
      try { id = ctx.getImageData(0, 0, w, h); d = id.data; src = d.slice(0); }
      catch (e) { res(); return; }
      var mix = Math.min(1, strength / 100), EDGE = 40;
      var BAND = Math.max(12, Math.round(250000 / w)), y = 1;
      var win = new Array(9);
      function tick() {
        if (signal && signal.cancelled) { rej(new Error('cancelled')); return; }
        var end = Math.min(h - 1, y + BAND);
        for (var yy = y; yy < end; yy++) {
          for (var x = 1; x < w - 1; x++) {
            var i = (yy * w + x) * 4;
            for (var c = 0; c < 3; c++) {
              var k = 0, mn = 255, mx = 0;
              for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
                var v = src[((yy + dy) * w + (x + dx)) * 4 + c];
                win[k++] = v;
                if (v < mn) mn = v; if (v > mx) mx = v;
              }
              /* Cheap pre-check, no allocation: if this 3x3 neighbourhood
                 is already near-uniform, there is nothing to denoise here
                 — skip the sort entirely. This is the common case across
                 most of any real photo (flat sky, skin, walls, blur), and
                 it's what actually made this pass slow: a full sort was
                 running on EVERY pixel-channel regardless of whether the
                 neighbourhood had any noise at all. Sorting win IN PLACE
                 (no .slice() clone) below only runs for the genuinely
                 speckled minority. */
              if (mx - mn < 6) continue;
              win.sort(sortNum);
              var m = win[4];
              if (Math.abs(src[i + c] - m) < EDGE) d[i + c] = src[i + c] + (m - src[i + c]) * mix;
            }
          }
        }
        y = end;
        if (onP) onP(y / (h - 1));
        if (y >= h - 1) { ctx.putImageData(id, 0, 0); res(); return; }
        setTimeout(tick, 0);
      }
      tick();
    });
  }

  /* Large-radius local contrast ("clarity") — the SAME downscale/upscale-
     back technique proven in enhancer-engine.js's clarityPass. This is
     what gives the result a sense of recovered punch/depth beyond plain
     edge sharpening \u2014 sharpening alone only touches high-frequency
     edges; clarity affects the mid-frequency structure that reads as
     "detail" to a viewer at a glance. */
  function clarityAsync(canvas, amount, onP, signal) {
    return new Promise(function (res, rej) {
      if (!amount) { res(); return; }
      var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
      var small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(w / 8)); small.height = Math.max(1, Math.round(h / 8));
      small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
      var blurCv = document.createElement('canvas'); blurCv.width = w; blurCv.height = h;
      var bx = blurCv.getContext('2d', { willReadFrequently: true });
      bx.imageSmoothingEnabled = true; bx.imageSmoothingQuality = 'high';
      bx.drawImage(small, 0, 0, w, h);
      var id, d, bd;
      try { id = ctx.getImageData(0, 0, w, h); d = id.data; bd = bx.getImageData(0, 0, w, h).data; }
      catch (e) { res(); return; }
      var amt = amount / 100 * 0.7;
      var BAND = Math.max(64, Math.round(2000000 / w)), y = 0;
      function tick() {
        if (signal && signal.cancelled) { rej(new Error('cancelled')); return; }
        var end = Math.min(h, y + BAND);
        for (var i = y * w * 4, stop = end * w * 4; i < stop; i += 4) {
          var lSharp = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          var lBlur = 0.299 * bd[i] + 0.587 * bd[i + 1] + 0.114 * bd[i + 2];
          var diff = (lSharp - lBlur) * amt;
          d[i] = clamp255(d[i] + diff); d[i + 1] = clamp255(d[i + 1] + diff); d[i + 2] = clamp255(d[i + 2] + diff);
        }
        y = end;
        if (onP) onP(y / h);
        if (y >= h) { ctx.putImageData(id, 0, 0); res(); return; }
        setTimeout(tick, 0);
      }
      tick();
    });
  }
  function clamp255(v) { return v < 0 ? 0 : v > 255 ? 255 : v; }

  /* ── Provider: browser-classical (guaranteed baseline) ─────────── */
  var BrowserClassical = {
    id: 'browser-classical',
    /* Honest naming: this path is real multi-technique reconstruction
       (denoise \u2192 progressive resize \u2192 local-contrast clarity \u2192 gated
       sharpen) \u2014 genuinely more than a resize, which is why it no longer
       says "resampling". It does NOT say "AI" or "Neural" anywhere,
       because this specific path isn't \u2014 that language is reserved for
       BrowserNeural, which actually is. */
    label: 'Detail Reconstruction Engine',
    available: function () { return true; },
    run: function (opts) {
      return new Promise(function (resolve, reject) {
        try {
          var src = opts.canvas, factor = opts.scale, signal = opts.signal;
          /* Denoise runs on the ORIGINAL resolution, before any resize \u2014
             cleaning JPEG artifacts/sensor noise here means the resize
             steps enlarge clean detail instead of amplifying noise. */
          var denoiseWork = document.createElement('canvas');
          denoiseWork.width = src.width; denoiseWork.height = src.height;
          denoiseWork.getContext('2d').drawImage(src, 0, 0);
          function afterDenoise() {
            var steps = factor >= 4 ? 2 : 1, cur = denoiseWork, done = 0;
            function step() {
              if (signal && signal.cancelled) { reject(new Error('cancelled')); return; }
              var c = document.createElement('canvas');
              c.width = Math.round(cur.width * 2); c.height = Math.round(cur.height * 2);
              var x = c.getContext('2d');
              x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
              x.drawImage(cur, 0, 0, c.width, c.height);
              cur = c; done++;
              if (opts.onProgress) opts.onProgress(0.15 + (done / (steps + 1)) * 0.35, 'Reconstructing at ' + done + '/' + steps + ' resolution steps');
              if (done < steps) { setTimeout(step, 0); } else { setTimeout(runClarity, 0); }
            }
            function runClarity() {
              if (signal && signal.cancelled) { reject(new Error('cancelled')); return; }
              var px = cur.width * cur.height;
              if (px > 24000000) { runSharpen(); return; } /* very large: skip the extra pass honestly, same threshold as before */
              clarityAsync(cur, 22, function (p) {
                if (opts.onProgress) opts.onProgress(0.5 + p * 0.18, 'Recovering local detail');
              }, signal).then(runSharpen).catch(function (e) {
                if (e && e.message === 'cancelled') { reject(e); return; }
                runSharpen();
              });
            }
            function runSharpen() {
              if (signal && signal.cancelled) { reject(new Error('cancelled')); return; }
              var px = cur.width * cur.height;
              if (px > 24000000) {
                if (opts.onProgress) opts.onProgress(1, 'Done (final sharpen skipped on very large image)');
                resolve({ canvas: cur, engine: BrowserClassical.label });
                return;
              }
              unsharpAsync(cur, 0.6, 2, function (p, label) {
                if (opts.onProgress) opts.onProgress(0.68 + p * 0.32, label);
              }, signal).then(function () {
                if (opts.onProgress) opts.onProgress(1, 'Finishing');
                resolve({ canvas: cur, engine: BrowserClassical.label });
              }).catch(function (e) {
                if (e && e.message === 'cancelled') { reject(e); return; }
                resolve({ canvas: cur, engine: BrowserClassical.label }); /* sharpen optional, never fail the job over it */
              });
            }
            step();
          }
          var noisePx = denoiseWork.width * denoiseWork.height;
          if (noisePx > 3000000) {
            /* Lowered from 12MP after a real, confirmed failure: an 11MP
               image triggered Chrome's "Page Unresponsive" dialog with
               this pass enabled — actual evidence, not a guess, that
               12MP was never a safe ceiling for this cost in practice.
               3MP is deliberately conservative with real margin below
               the smallest size that's actually failed, not just below
               the one confirmed failure. Skipping means this specific
               image relies on resize + clarity + sharpen only — still a
               real improvement over the original baseline, just without
               the pre-resize noise cleanup on anything but genuinely
               small images. */
            if (opts.onProgress) opts.onProgress(0.15, 'Reconstructing detail');
            afterDenoise();
          } else {
            if (opts.onProgress) opts.onProgress(0.02, 'Cleaning noise & artifacts');
            denoiseAsync(denoiseWork, 24, function (p) {
              if (opts.onProgress) opts.onProgress(p * 0.13, 'Cleaning noise & artifacts');
            }, signal).then(afterDenoise).catch(function (e) {
              if (e && e.message === 'cancelled') { reject(e); return; }
              afterDenoise(); /* denoise optional, never fail the job over it */
            });
          }
        } catch (e) { reject(e); }
      });
    }
  };

  /* Gated unsharp mask — ASYNC, processed in row bands so the main thread
     yields between bands (UI stays responsive, Cancel works, progress is
     real). Sharpen RGB only (alpha untouched → transparency preserved);
     skip pixels whose local contrast is below `threshold` (suppresses
     halo/ringing on smooth gradients). */
  function unsharpAsync(canvas, amount, threshold, onP, signal) {
    return new Promise(function (res, rej) {
      var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true });
      var id, d, blur;
      try {
        id = ctx.getImageData(0, 0, w, h); d = id.data;
        blur = new Uint8ClampedArray(d.length);
      } catch (e) { res(); return; }              /* readback blocked/OOM: skip */
      var BAND = Math.max(64, Math.round(2000000 / w));  /* ~2M px per slice */
      var phase = 0, y = 0;                        /* 0 = blur, 1 = apply */
      function blurBand(y0, y1) {
        for (var yy = y0; yy < y1; yy++) for (var x = 0; x < w; x++) {
          var i = (yy * w + x) * 4, r = 0, g = 0, b = 0, n = 0;
          for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
            var nx = x + dx, ny = yy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            var j = (ny * w + nx) * 4;
            r += d[j]; g += d[j + 1]; b += d[j + 2]; n++;
          }
          blur[i] = r / n; blur[i + 1] = g / n; blur[i + 2] = b / n; blur[i + 3] = d[i + 3];
        }
      }
      function applyBand(y0, y1) {
        for (var i = y0 * w * 4, end = y1 * w * 4; i < end; i += 4) {
          for (var k = 0; k < 3; k++) {
            var diff = d[i + k] - blur[i + k];
            if (diff > threshold || diff < -threshold) {
              var v = d[i + k] + diff * amount;
              d[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
            }
          }
          /* d[i+3] (alpha) intentionally untouched */
        }
      }
      function tick() {
        if (signal && signal.cancelled) { rej(new Error('cancelled')); return; }
        var end = Math.min(h, y + BAND);
        if (phase === 0) blurBand(y, end); else applyBand(y, end);
        y = end;
        var frac = phase === 0 ? (y / h) * 0.6 : 0.6 + (y / h) * 0.4;
        if (onP) onP(frac, 'Sharpening ' + Math.round(frac * 100) + '%');
        if (y >= h) {
          if (phase === 0) { phase = 1; y = 0; }
          else { ctx.putImageData(id, 0, 0); res(); return; }
        }
        setTimeout(tick, 0);                       /* yield to the UI thread */
      }
      tick();
    });
  }

  /* ── Remote provider template (cloudflare-ai / replicate / fal) ── */
  function remoteProvider(id, label) {
    return {
      id: id, label: label,
      available: function () { return REMOTE.provider === id && !!REMOTE.endpoint; },
      run: function (opts) {
        return new Promise(function (resolve, reject) {
          opts.canvas.toBlob(function (blob) {
            if (!blob) { reject(new Error('encode failed')); return; }
            var fd = new FormData();
            fd.append('image', blob, 'input.png');
            fd.append('scale', String(opts.scale));
            fd.append('face', '1');   /* GFPGAN face enhancement on the server */
            fetch(REMOTE.endpoint, { method: 'POST', body: fd })
              .then(function (r) { if (!r.ok) throw new Error('server ' + r.status); return r.blob(); })
              .then(function (out) {
                var img = new Image();
                img.onload = function () {
                  var c = document.createElement('canvas');
                  c.width = img.naturalWidth; c.height = img.naturalHeight;
                  c.getContext('2d').drawImage(img, 0, 0);
                  URL.revokeObjectURL(img.src);
                  resolve({ canvas: c, engine: label });
                };
                img.onerror = function () { reject(new Error('remote output decode failed')); };
                img.src = URL.createObjectURL(out);
              }).catch(reject);
          }, 'image/png');
        });
      }
    };
  }

  var PROVIDERS = {
    'browser-neural':    BrowserNeural,
    'browser-classical': BrowserClassical,
    'cloudflare-ai':     remoteProvider('cloudflare-ai', 'Cloudflare AI'),
    'replicate':         remoteProvider('replicate', 'Replicate'),
    'fal':               remoteProvider('fal', 'Fal.ai')
  };
  /* Remote first IF configured, then browser AI, then guaranteed baseline */
  var PROVIDER_ORDER = ['cloudflare-ai', 'replicate', 'fal', 'browser-neural', 'browser-classical'];

  window.UpscaleEngine = {
    version: '4.3',
    providers: PROVIDERS,
    remoteConfig: REMOTE,
    lastErrors: {},            /* provider id -> why it fell through (diagnostics) */
    run: function (opts) {
      var self = window.UpscaleEngine;
      self.lastErrors = {};
      var chain = PROVIDER_ORDER.filter(function (id) { return PROVIDERS[id].available(); });
      function attempt(idx) {
        if (idx >= chain.length) return Promise.reject(new Error('no provider available'));
        var prov = PROVIDERS[chain[idx]];
        if (opts.onEngine) opts.onEngine(prov.label);
        return prov.run(opts).catch(function (e) {
          if (e && e.message === 'cancelled') throw e;      /* user cancel: stop */
          /* NEVER swallow the reason: record it and say it out loud. This is
             what makes "why didn't the AI run?" answerable from DevTools. */
          self.lastErrors[prov.id] = (e && e.message) || String(e);
          try { console.warn('[upscaler] ' + prov.id + ' unavailable \u2192 falling back:', e); } catch (_) {}
          if (idx + 1 >= chain.length) throw e;
          if (opts.onProgress) opts.onProgress(0, prov.id === 'browser-neural'
            ? 'AI engine unavailable on this device \u2014 using high-quality resampling instead'
            : 'Switching engine\u2026');
          return attempt(idx + 1);                           /* graceful fallback */
        });
      }
      return attempt(0);
    }
  };
  try { console.log('[upscaler] engine v4.3 loaded — CDN URLs verified against upscalerjs.com docs'); } catch (e) {}
})();
