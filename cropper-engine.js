/* cropper-engine.js — Image Cropper (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['image-cropper'] in image-tools.js.
 * Everything runs in the browser; the image is never uploaded.
 *
 * Model. The source is turned 90° steps and flipped into a "work" canvas
 * (exact pixel moves, no resampling). Straightening by a small angle t is
 * applied when drawing: the work image is rotated by t about its centre,
 * inside a frame of the same size. The crop rectangle lives in that frame,
 * in work pixels, and must lie inside both the frame and the rotated image,
 * so a straightened crop never has empty corners.
 *
 * Output = the preview. One render() draws the crop at any size; the live
 * preview, the size estimate, the download and the clipboard copy all use it.
 * With no straightening and no resizing, the crop is an exact pixel copy.
 */
(function () {
  'use strict';

  var MAX_FILE = 100 * 1048576, MAX_PIXELS = 120e6;
  var RATIOS = [['free', 'Free', 0], ['orig', 'Original', -1], ['1:1', '1:1', 1], ['4:5', '4:5', 4 / 5], ['3:4', '3:4', 3 / 4], ['2:3', '2:3', 2 / 3], ['9:16', '9:16', 9 / 16],
    ['16:9', '16:9', 16 / 9], ['4:3', '4:3', 4 / 3], ['3:2', '3:2', 3 / 2], ['21:9', '21:9', 21 / 9], ['custom', 'Custom', -2]];
  var PRESETS = [
    ['Social media', [
      ['ig-square', 'Instagram post, square', 1080, 1080], ['ig-portrait', 'Instagram post, portrait', 1080, 1350], ['story', 'Story / Reels / TikTok', 1080, 1920],
      ['yt-thumb', 'YouTube thumbnail', 1280, 720], ['yt-banner', 'YouTube channel banner', 2560, 1440], ['x-header', 'X (Twitter) header', 1500, 500],
      ['li-banner', 'LinkedIn background', 1584, 396], ['og', 'Link preview (Open Graph)', 1200, 630], ['pin', 'Pinterest pin', 1000, 1500],
      ['avatar', 'Profile picture (round)', 400, 400, 'circle']]],
    ['Print at 300 DPI', [
      ['p-4x6', '6 × 4 in photo', 1800, 1200, null, 300], ['p-5x7', '5 × 7 in photo', 1500, 2100, null, 300], ['p-8x10', '8 × 10 in photo', 2400, 3000, null, 300],
      ['p-a4', 'A4 page', 2480, 3508, null, 300]]],
    ['Screens', [['hd', 'Full HD wallpaper', 1920, 1080], ['4k', '4K wallpaper', 3840, 2160], ['phone', 'Phone wallpaper', 1170, 2532]]]
  ];
  var FMT = { jpg: ['image/jpeg', 'JPG'], png: ['image/png', 'PNG'], webp: ['image/webp', 'WebP'] };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function toBlob(c, type, q) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('The browser could not create the image. Try a smaller output size.')); }, type, q); }); }
  function webpOk() { try { return canvas(2, 2).toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; } }
  /* DPI metadata for print presets */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u, a, b) { var c = 0xFFFFFFFF; for (var i = a; i < b; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function withDpi(buf, type, dpi) {
    var u = new Uint8Array(buf);
    if (type === 'image/jpeg' && u[2] === 0xFF && u[3] === 0xE0 && u[6] === 0x4A) { u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; return u; }
    if (type === 'image/png' && u[12] === 0x49 && u[13] === 0x48) {
      var ch = new Uint8Array(21), dv = new DataView(ch.buffer), ppm = Math.round(dpi / 0.0254);
      dv.setUint32(0, 9); ch.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, crc32(ch, 4, 17));
      var o = new Uint8Array(u.length + 21); o.set(u.subarray(0, 33)); o.set(ch, 33); o.set(u.subarray(33), 54); return o;
    }
    return u;
  }
  function ratioText(r) {
    for (var i = 2; i < RATIOS.length - 1; i++) if (Math.abs(RATIOS[i][2] - r) < 1e-3) return RATIOS[i][1];
    return r >= 1 ? (Math.round(r * 100) / 100) + ':1' : '1:' + (Math.round(100 / r) / 100);
  }

  window.TarumakCropper = function (panel, env) {
    var S = {
      src: null, work: null, name: 'image', type: 'image/png', size: 0, alpha: false, gif: false,
      q90: 0, fh: false, fv: false, t: 0, rect: null,
      ratioKey: 'free', ratio: 0, shape: 'rect', preset: '', dpi: 0,
      outMode: 'crop', outW: 0, outH: 0, fmt: 'auto', q: 0.92, bg: '#ffffff', grid: true
    };
    var hist = [], fut = [], est = { key: '', blob: null }, estTimer = 0, k = 1, dpr = 1;
    var webp = webpOk();
    panel.__icr = S;

    var ratioBtns = RATIOS.map(function (r) { return '<button type="button" data-r="' + r[0] + '" aria-pressed="false">' + r[1] + '</button>'; }).join('');
    var presetOpts = '<option value="">None (choose a size below)</option>' + PRESETS.map(function (g) {
      return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (p) { return '<option value="' + p[0] + '">' + esc(p[1]) + ' – ' + p[2] + ' × ' + p[3] + '</option>'; }).join('') + '</optgroup>';
    }).join('');

    panel.innerHTML =
      '<div class="icr">' +
      '<div class="drop" id="icrDrop" tabindex="0" role="button" aria-label="Drop an image here or click to choose one">' +
        '<input type="file" id="icrFile" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop an image here or click to choose one</h3>' +
        '<p>You can also paste an image with Ctrl + V. Then drag the box, pick a ratio or type exact pixels.</p>' +
        '<p class="d-trust">Runs in your browser. Your image is not uploaded.</p>' +
        '<div class="formats"><span class="chip">JPG</span><span class="chip">PNG</span><span class="chip">WebP</span><span class="chip">AVIF</span><span class="chip">GIF</span><span class="chip">BMP</span></div></div>' +
      '<div class="status" id="icrSt" role="status"></div>' +
      '<div id="icrWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="icrName"></b><span id="icrMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="icrReplace" type="button">Replace image</button><button class="btn btn-ghost" id="icrRemove" type="button">Remove</button></div></div>' +
        '<div class="sgp-warn" id="icrWarn" hidden></div>' +
        '<div class="icr-layout">' +
          '<div class="icr-viewer">' +
            '<div class="icr-bar" role="toolbar" aria-label="Image tools">' +
              '<button class="sgp-ib" type="button" id="icrUndo" aria-label="Undo" title="Undo (Ctrl+Z)" disabled>&#8630;</button>' +
              '<button class="sgp-ib" type="button" id="icrRedo" aria-label="Redo" title="Redo (Ctrl+Y)" disabled>&#8631;</button>' +
              '<span class="icr-sep"></span>' +
              '<button class="sgp-ib" type="button" id="icrRl" aria-label="Rotate 90 degrees left" title="Rotate left">&#10226;</button>' +
              '<button class="sgp-ib" type="button" id="icrRr" aria-label="Rotate 90 degrees right" title="Rotate right">&#10227;</button>' +
              '<button class="sgp-ib" type="button" id="icrFh" aria-label="Flip horizontally" title="Flip horizontally">&#8646;</button>' +
              '<button class="sgp-ib" type="button" id="icrFv" aria-label="Flip vertically" title="Flip vertically">&#8645;</button>' +
              '<span class="icr-sp"></span>' +
              '<label class="sgp-chk"><input type="checkbox" id="icrGrid" checked> Grid</label>' +
              '<button class="btn btn-ghost" type="button" id="icrReset">Reset</button>' +
            '</div>' +
            '<div class="icr-stagewrap" id="icrWrap"><div class="icr-stage" id="icrStage">' +
              '<canvas id="icrCanvas" aria-hidden="true"></canvas>' +
              '<div class="icr-box" id="icrBox" tabindex="0" role="group" aria-label="Crop area. Drag to move, drag the handles to resize. Arrow keys move it; Shift + arrow keys move it 10 pixels; Alt + arrow keys resize it.">' +
                '<i class="icr-g icr-g1"></i><i class="icr-g icr-g2"></i><i class="icr-g icr-g3"></i><i class="icr-g icr-g4"></i>' +
                ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(function (h) { return '<span class="icr-h icr-' + h + '" data-h="' + h + '"></span>'; }).join('') +
                '<span class="icr-tag" id="icrTag"></span>' +
              '</div>' +
            '</div></div>' +
            '<label class="ppm-sl icr-straight"><span>Straighten <output id="icrTv">0°</output></span><input type="range" id="icrT" min="-45" max="45" step="0.1" value="0" aria-label="Straighten angle in degrees"></label>' +
            '<p class="icr-hint">Drag inside the box to move it, drag a handle to resize, or drag on the image to draw a new box.</p>' +
          '</div>' +
          '<div class="sgp-side icr-side">' +
            '<div class="pnw-f"><b>Shape</b><div class="seg icr-seg" id="icrShape" role="group" aria-label="Shape"><button type="button" data-s="rect" class="active" aria-pressed="true">Rectangle</button><button type="button" data-s="circle" aria-pressed="false">Circle</button></div></div>' +
            '<div class="pnw-f"><b>Aspect ratio</b><div class="icr-ratios" id="icrRatios" role="group" aria-label="Aspect ratio">' + ratioBtns + '</div>' +
              '<div class="icr-custom" id="icrCustomR" hidden><input type="number" id="icrRw" min="0.01" step="any" value="5" aria-label="Ratio width"><span>:</span><input type="number" id="icrRh" min="0.01" step="any" value="4" aria-label="Ratio height"></div>' +
              '<button class="btn btn-ghost icr-swap" type="button" id="icrSwap">&#8644; Swap portrait / landscape</button></div>' +
            '<label class="pnw-f"><b>Size preset</b><select id="icrPreset">' + presetOpts + '</select></label>' +
            '<div class="pnw-f"><b>Crop area (pixels)</b><div class="icr-xywh">' +
              '<label><span>X</span><input type="number" id="icrX" min="0" step="1"></label><label><span>Y</span><input type="number" id="icrY" min="0" step="1"></label>' +
              '<label><span>Width</span><input type="number" id="icrW" min="1" step="1"></label><label><span>Height</span><input type="number" id="icrH" min="1" step="1"></label></div></div>' +
            '<div class="pnw-f"><b>Output size</b><select id="icrOut"><option value="crop">Same as the crop (no resizing)</option><option value="custom">Resize to a set size</option></select>' +
              '<div class="icr-xywh" id="icrOutBox" hidden><label><span>Width</span><input type="number" id="icrOw" min="1" max="16384" step="1"></label><label><span>Height</span><input type="number" id="icrOh" min="1" max="16384" step="1"></label></div>' +
              '<p class="icr-note" id="icrOutNote"></p></div>' +
            '<div class="pnw-f"><b>Format</b><select id="icrFmt"><option value="auto">Same as original</option><option value="jpg">JPG</option><option value="png">PNG (lossless)</option><option value="webp">WebP</option></select></div>' +
            '<label class="ppm-sl" id="icrQBox"><span>Quality <output id="icrQv">92</output></span><input type="range" id="icrQ" min="40" max="100" step="1" value="92"></label>' +
            '<label class="pnw-f" id="icrBgBox" hidden><span>Background for transparent areas</span><input type="color" id="icrBg" value="#ffffff"></label>' +
            '<div class="icr-prev"><canvas id="icrPrev" aria-label="Preview of the cropped image" role="img"></canvas><p id="icrPrevMeta"></p></div>' +
            '<div class="icr-actions"><button class="btn btn-primary" type="button" id="icrDl">Download</button><button class="btn btn-ghost" type="button" id="icrCopy">Copy</button></div>' +
            '<div class="status" id="icrDlSt" role="status"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '</div>';

    var $ = function (s) { return panel.querySelector(s); };
    var st = $('#icrSt'), stage = $('#icrStage'), cv = $('#icrCanvas'), box = $('#icrBox'), wrap = $('#icrWrap');
    function status(el, m, err) { if (!m) { el.className = 'status'; el.textContent = ''; return; } el.className = 'status show' + (err ? ' err' : ''); el.textContent = m; }
    if (!webp) { var wo = $('#icrFmt option[value=webp]'); wo.disabled = true; wo.textContent = 'WebP (not supported by this browser)'; }

    /* ---------------- Loading ---------------- */
    function pick(files) {
      var f = files && files[0]; if (!f) return;
      if (/heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name)) { status(st, 'HEIC photos cannot be opened here. Convert them with the HEIC to JPG tool first.', 1); return; }
      if (f.type && !/^image\//.test(f.type)) { status(st, 'Choose an image: JPG, PNG, WebP, AVIF, GIF or BMP.', 1); return; }
      if (f.size > MAX_FILE) { status(st, 'This file is ' + env.fmtBytes(f.size) + '. The limit is 100 MB.', 1); return; }
      status(st, 'Opening the image…');
      var p = window.createImageBitmap ? createImageBitmap(f, { imageOrientation: 'from-image' }).catch(function () { return viaImg(f); }) : viaImg(f);
      p.then(function (b) {
        var w = b.width, h = b.height;
        if (w * h > MAX_PIXELS) throw new Error('This image has ' + Math.round(w * h / 1e6) + ' megapixels; the limit is 120.');
        var prob = env.imgSizeProblem ? env.imgSizeProblem(w, h) : ''; if (prob) throw new Error(prob);
        var c = canvas(w, h), x = c.getContext('2d'); x.drawImage(b, 0, 0); if (b.close) b.close();
        S.src = c; S.name = (f.name || 'image').replace(/\.[^.]+$/, '') || 'image'; S.type = f.type || 'image/png'; S.size = f.size; S.gif = /gif/.test(S.type);
        S.alpha = /png|webp|gif|avif/.test(S.type) && hasAlpha(c);
        S.q90 = 0; S.fh = false; S.fv = false; S.t = 0; hist = []; fut = [];
        buildWork(); S.rect = full(); applyRatio(S.ratioKey, true);
        $('#icrDrop').hidden = true; $('#icrWork').hidden = false;
        $('#icrName').textContent = f.name || 'Pasted image';
        $('#icrMeta').textContent = w + ' × ' + h + ' px · ' + env.fmtBytes(f.size) + (S.alpha ? ' · has transparency' : '');
        var warn = [];
        if (S.gif) warn.push('Only the first frame of a GIF is cropped; the result is a still image.');
        $('#icrWarn').innerHTML = warn.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join(''); $('#icrWarn').hidden = !warn.length;
        status(st, ''); $('#icrT').value = 0; syncFmt(); layout(); paint(); snapshot();
        if (window.trackEvent) window.trackEvent('tool_upload', { file_type: (f.name.split('.').pop() || '').toLowerCase(), file_count: 1 });
      }).catch(function (e) { status(st, e && e.message && !/decode|source|state/i.test(e.message) ? e.message : 'This image could not be opened. It may be damaged or in a format this browser cannot read.', 1); });
    }
    function viaImg(f) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); var c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); ok(c); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')); };
        im.src = u;
      });
    }
    function hasAlpha(c) {
      var s = Math.min(1, 400 / Math.max(c.width, c.height)), t = canvas(c.width * s, c.height * s), x = t.getContext('2d');
      x.drawImage(c, 0, 0, t.width, t.height); var d = x.getImageData(0, 0, t.width, t.height).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false;
    }
    env.dropzone($('#icrDrop'), $('#icrFile'), pick);
    $('#icrReplace').onclick = function () { $('#icrFile').value = ''; $('#icrFile').click(); };
    $('#icrRemove').onclick = function () { S.src = S.work = null; S.rect = null; hist = []; fut = []; est = { key: '', blob: null }; $('#icrWork').hidden = true; $('#icrDrop').hidden = false; $('#icrFile').value = ''; status(st, ''); status($('#icrDlSt'), ''); };
    document.addEventListener('paste', function (e) {
      if (!document.body.contains(panel)) return;
      var it = [].slice.call((e.clipboardData && e.clipboardData.items) || []).find(function (i) { return i.kind === 'file' && /^image\//.test(i.type); });
      if (!it) return; var f = it.getAsFile(); if (!f) return; e.preventDefault();
      try { f = new File([f], 'pasted-image.' + (f.type.split('/')[1] || 'png'), { type: f.type }); } catch (er) {}
      pick([f]);
    });
    ['dragover', 'drop'].forEach(function (ev) { $('#icrWork').addEventListener(ev, function (e) { e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files.length) pick(e.dataTransfer.files); }); });

    /* ---------------- Work image and geometry ---------------- */
    function buildWork() {
      var s = S.src, odd = S.q90 % 2 === 1, c = canvas(odd ? s.height : s.width, odd ? s.width : s.height), x = c.getContext('2d');
      x.translate(c.width / 2, c.height / 2); x.rotate(S.q90 * Math.PI / 2); x.scale(S.fh ? -1 : 1, S.fv ? -1 : 1); x.drawImage(s, -s.width / 2, -s.height / 2);
      S.work = c; est.key = '';
    }
    function W() { return S.work.width; } function H() { return S.work.height; }
    function full() { return { x: 0, y: 0, w: W(), h: H() }; }
    function minSide() { return Math.max(1, Math.min(8, W(), H())); }
    function inside(px, py) {
      if (px < -1e-6 || py < -1e-6 || px > W() + 1e-6 || py > H() + 1e-6) return false;
      if (!S.t) return true;
      var a = -S.t * Math.PI / 180, cx = W() / 2, cy = H() / 2, dx = px - cx, dy = py - cy;
      var rx = dx * Math.cos(a) - dy * Math.sin(a) + cx, ry = dx * Math.sin(a) + dy * Math.cos(a) + cy;
      return rx >= -0.01 && ry >= -0.01 && rx <= W() + 0.01 && ry <= H() + 0.01;
    }
    function valid(r) { return r.w >= minSide() - 1e-6 && r.h >= minSide() - 1e-6 && inside(r.x, r.y) && inside(r.x + r.w, r.y) && inside(r.x, r.y + r.h) && inside(r.x + r.w, r.y + r.h); }
    function lerp(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t }; }
    /* largest step from a valid rect toward the wanted one */
    function toward(a, b) {
      if (valid(b)) return b;
      var lo = 0, hi = 1; for (var i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (valid(lerp(a, b, m))) lo = m; else hi = m; }
      return lerp(a, b, lo);
    }
    function norm(r) {
      if (S.t) return r;
      /* integer pixels when not straightened, so the crop is an exact copy */
      var x = Math.round(r.x), y = Math.round(r.y), w = Math.round(r.w), h = Math.round(r.h);
      if (S.ratio) { var hh = Math.round(w / S.ratio); if (Math.abs(hh - h) <= 1) h = hh; }
      w = clamp(w, 1, W()); h = clamp(h, 1, H()); x = clamp(x, 0, W() - w); y = clamp(y, 0, H() - h);
      return { x: x, y: y, w: w, h: h };
    }
    /* biggest rect of ratio r centred on (cx,cy) that is valid */
    function fitCentered(r, cx, cy) {
      var big = r ? (W() / H() > r ? { w: H() * r, h: H() } : { w: W(), h: W() / r }) : { w: W(), h: H() };
      var lo = 0, hi = 1;
      for (var i = 0; i < 30; i++) { var m = (lo + hi) / 2, w = big.w * m, h = big.h * m; if (valid({ x: cx - w / 2, y: cy - h / 2, w: w, h: h })) lo = m; else hi = m; }
      var ww = big.w * lo, hh2 = big.h * lo; return { x: cx - ww / 2, y: cy - hh2 / 2, w: ww, h: hh2 };
    }
    function currentRatio() { return S.ratio || 0; }
    function setRect(r) { S.rect = norm(r); est.key = ''; }

    /* ---------------- Ratio / shape / presets ---------------- */
    function applyRatio(key, keepPreset) {
      S.ratioKey = key;
      var def = RATIOS.filter(function (r) { return r[0] === key; })[0];
      if (key === 'free') S.ratio = 0;
      else if (key === 'orig') S.ratio = W() / H();
      else if (key === 'custom') { var a = parseFloat($('#icrRw').value), b = parseFloat($('#icrRh').value); S.ratio = a > 0 && b > 0 ? a / b : 1; }
      else if (key === 'preset') { /* S.ratio set by preset */ }
      else S.ratio = def[2];
      if (S.shape === 'circle') S.ratio = 1;
      if (!keepPreset) { S.preset = ''; S.dpi = 0; $('#icrPreset').value = ''; }
      if (S.work && S.ratio) {
        /* the largest box of this ratio, centred on the image (as in most editors) */
        var r = fitCentered(S.ratio, W() / 2, H() / 2);
        setRect(r);
      }
      paintRatios();
    }
    function paintRatios() {
      panel.querySelectorAll('#icrRatios button').forEach(function (b) { var on = b.dataset.r === S.ratioKey; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.disabled = S.shape === 'circle' && b.dataset.r !== '1:1'; });
      $('#icrCustomR').hidden = S.ratioKey !== 'custom';
      $('#icrSwap').disabled = !S.ratio || Math.abs(S.ratio - 1) < 1e-3;
    }
    $('#icrRatios').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled || !S.work) return;
      applyRatio(b.dataset.r); if (S.outMode === 'custom' && S.ratio) syncOutFromRatio(); paint(); snapshot();
    });
    ['#icrRw', '#icrRh'].forEach(function (id) { $(id).addEventListener('change', function () { if (S.ratioKey === 'custom' && S.work) { applyRatio('custom'); paint(); snapshot(); } }); });
    $('#icrSwap').onclick = function () {
      if (!S.ratio || !S.work) return;
      if (S.ratioKey === 'custom') { var a = $('#icrRw').value; $('#icrRw').value = $('#icrRh').value; $('#icrRh').value = a; applyRatio('custom'); }
      else {
        var target = 1 / S.ratio, hit = RATIOS.filter(function (r) { return r[2] > 0 && Math.abs(r[2] - target) < 1e-3; })[0];
        if (hit) applyRatio(hit[0], true);
        else { S.ratio = target; S.ratioKey = S.ratioKey === 'preset' ? 'preset' : 'custom'; if (S.ratioKey === 'custom') { $('#icrRw').value = Math.round(target * 1000) / 1000; $('#icrRh').value = 1; } applyRatio(S.ratioKey, true); }
      }
      if (S.outMode === 'custom') { var t = S.outW; S.outW = S.outH; S.outH = t; }
      paint(); snapshot();
    };
    panel.querySelectorAll('#icrShape button').forEach(function (b) {
      b.onclick = function () {
        if (!S.work) return;
        S.shape = b.dataset.s;
        panel.querySelectorAll('#icrShape button').forEach(function (o) { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        if (S.shape === 'circle') applyRatio('1:1', true); else paintRatios();
        if (S.outMode === 'custom') syncOutFromRatio();
        syncFmt(); paint(); snapshot();
      };
    });
    function presetById(id) { var hit = null; PRESETS.forEach(function (g) { g[1].forEach(function (p) { if (p[0] === id) hit = p; }); }); return hit; }
    $('#icrPreset').onchange = function () {
      if (!S.work) return;
      var p = presetById(this.value);
      if (!p) { S.preset = ''; S.dpi = 0; paint(); return; }
      S.preset = p[0]; S.dpi = p[5] || 0;
      if (p[4] === 'circle') { S.shape = 'circle'; panel.querySelectorAll('#icrShape button').forEach(function (o) { var on = o.dataset.s === 'circle'; o.classList.toggle('active', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
      else if (S.shape === 'circle') { S.shape = 'rect'; panel.querySelectorAll('#icrShape button').forEach(function (o) { var on = o.dataset.s === 'rect'; o.classList.toggle('active', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); }); }
      var r = p[2] / p[3], hit = RATIOS.filter(function (x) { return x[2] > 0 && Math.abs(x[2] - r) < 1e-3; })[0];
      if (hit) applyRatio(hit[0], true); else { S.ratio = r; applyRatio('preset', true); }
      S.outMode = 'custom'; S.outW = p[2]; S.outH = p[3]; $('#icrOut').value = 'custom';
      syncFmt(); paint(); snapshot();
    };

    /* ---------------- Crop inputs ---------------- */
    function syncInputs() {
      var r = S.rect; if (!r) return;
      var f = function (v) { return S.t ? Math.round(v * 10) / 10 : Math.round(v); };
      $('#icrX').value = f(r.x); $('#icrY').value = f(r.y); $('#icrW').value = f(r.w); $('#icrH').value = f(r.h);
      $('#icrX').max = W(); $('#icrY').max = H(); $('#icrW').max = W(); $('#icrH').max = H();
    }
    ['#icrX', '#icrY', '#icrW', '#icrH'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (!S.work) return;
        var r = { x: +$('#icrX').value || 0, y: +$('#icrY').value || 0, w: +$('#icrW').value || 1, h: +$('#icrH').value || 1 };
        if (S.ratio) { if (id === '#icrH') r.w = r.h * S.ratio; else r.h = r.w / S.ratio; }
        if (r.w > W() || r.h > H()) {
          var s = Math.min(W() / r.w, H() / r.h); r.w *= s; r.h *= s;
        }
        if (!valid(r)) {
          var moved = { x: clamp(r.x, 0, W() - r.w), y: clamp(r.y, 0, H() - r.h), w: r.w, h: r.h };
          r = valid(moved) ? moved : toward(S.rect, r);
          status($('#icrDlSt'), 'That area went past the edge of the image, so it was moved or made smaller to fit.');
        } else status($('#icrDlSt'), '');
        setRect(r); paint(); snapshot();
      });
    });

    /* ---------------- Output and format ---------------- */
    function outSize() {
      var r = S.rect; if (!r) return [0, 0];
      if (S.outMode === 'custom' && S.outW > 0 && S.outH > 0) return [Math.round(S.outW), Math.round(S.outH)];
      return [Math.max(1, Math.round(r.w)), Math.max(1, Math.round(r.h))];
    }
    function syncOutFromRatio() {
      if (!S.ratio) return;
      if (!S.outW) S.outW = Math.round(S.rect.w);
      S.outH = Math.max(1, Math.round(S.outW / S.ratio));
    }
    $('#icrOut').onchange = function () {
      if (!S.work) return;
      S.outMode = this.value;
      if (S.outMode === 'custom') { S.outW = Math.round(S.rect.w); S.outH = Math.round(S.rect.h); if (!S.ratio) { S.ratio = S.rect.w / S.rect.h; S.ratioKey = 'custom'; $('#icrRw').value = Math.round(S.rect.w); $('#icrRh').value = Math.round(S.rect.h); paintRatios(); } }
      S.preset = ''; S.dpi = 0; $('#icrPreset').value = '';
      paint(); snapshot();
    };
    function onOutInput(which) {
      var w = parseInt($('#icrOw').value, 10), h = parseInt($('#icrOh').value, 10);
      if (which === 'w') { if (!(w >= 1 && w <= 16384)) { status($('#icrDlSt'), 'Width must be 1 to 16,384 px.', 1); return; } S.outW = w; if (S.ratio) S.outH = Math.max(1, Math.round(w / S.ratio)); else S.outH = h; }
      else { if (!(h >= 1 && h <= 16384)) { status($('#icrDlSt'), 'Height must be 1 to 16,384 px.', 1); return; } S.outH = h; if (S.ratio) S.outW = Math.max(1, Math.round(h * S.ratio)); else S.outW = w; }
      status($('#icrDlSt'), '');
      S.preset = ''; S.dpi = 0; $('#icrPreset').value = '';
      paint(); snapshot();
    }
    $('#icrOw').addEventListener('change', function () { onOutInput('w'); });
    $('#icrOh').addEventListener('change', function () { onOutInput('h'); });
    function outFmt() {
      var f = S.fmt;
      if (f === 'auto') f = /jpe?g/.test(S.type) ? 'jpg' : /webp/.test(S.type) && webp ? 'webp' : 'png';
      if (f === 'webp' && !webp) f = 'png';
      if (f === 'jpg' && S.fmt === 'auto' && S.shape === 'circle') f = 'png'; /* a round crop needs transparency */
      return f;
    }
    function needsBg() { return outFmt() === 'jpg' && (S.shape === 'circle' || S.alpha || S.t !== 0); }
    function syncFmt() {
      var f = outFmt();
      $('#icrQBox').hidden = f === 'png';
      $('#icrBgBox').hidden = !needsBg();
    }
    $('#icrFmt').onchange = function () { S.fmt = this.value; syncFmt(); paint(); };
    $('#icrQ').oninput = function () { S.q = this.value / 100; $('#icrQv').textContent = this.value; };
    $('#icrQ').onchange = function () { paint(); };
    $('#icrBg').oninput = function () { S.bg = this.value; paint(); };

    /* ---------------- Render (single source of output) ---------------- */
    function render(ow, oh, fast) {
      var r = S.rect, out = canvas(ow, oh), x = out.getContext('2d'), f = outFmt(), sx = ow / r.w, sy = oh / r.h;
      if (f === 'jpg') { x.fillStyle = S.bg; x.fillRect(0, 0, ow, oh); }
      var exact = !S.t && sx === 1 && sy === 1;
      if (exact) x.drawImage(S.work, r.x, r.y, r.w, r.h, 0, 0, ow, oh);
      else {
        /* draw at crop size first when shrinking a lot, then halve: sharper than one big step */
        var big = !fast && sx < 0.5 && r.w * r.h <= 64e6, tw = big ? Math.round(r.w) : ow, th = big ? Math.round(r.h) : oh;
        var t = big ? canvas(tw, th) : out, tx = t.getContext('2d');
        tx.save(); tx.imageSmoothingEnabled = true; tx.imageSmoothingQuality = 'high';
        if (big && f === 'jpg') { tx.fillStyle = S.bg; tx.fillRect(0, 0, tw, th); }
        tx.scale(tw / r.w, th / r.h); tx.translate(-r.x, -r.y);
        if (S.t) { tx.translate(W() / 2, H() / 2); tx.rotate(S.t * Math.PI / 180); tx.translate(-W() / 2, -H() / 2); }
        tx.drawImage(S.work, 0, 0); tx.restore();
        if (big) {
          var cur = t;
          while (cur.width / 2 >= ow && cur.height / 2 >= oh) { var n = canvas(Math.round(cur.width / 2), Math.round(cur.height / 2)), nx = n.getContext('2d'); nx.imageSmoothingQuality = 'high'; nx.drawImage(cur, 0, 0, n.width, n.height); cur = n; }
          x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, ow, oh);
        }
      }
      if (S.shape === 'circle') {
        if (f === 'jpg') {
          var m = canvas(ow, oh), mx = m.getContext('2d'); mx.fillStyle = S.bg; mx.fillRect(0, 0, ow, oh);
          mx.save(); mx.beginPath(); mx.ellipse(ow / 2, oh / 2, ow / 2, oh / 2, 0, 0, Math.PI * 2); mx.clip(); mx.drawImage(out, 0, 0); mx.restore(); return m;
        }
        x.globalCompositeOperation = 'destination-in'; x.beginPath(); x.ellipse(ow / 2, oh / 2, ow / 2, oh / 2, 0, 0, Math.PI * 2); x.fill(); x.globalCompositeOperation = 'source-over';
      }
      return out;
    }
    function stateKey() { var r = S.rect, o = outSize(); return [S.q90, S.fh, S.fv, S.t, r.x, r.y, r.w, r.h, o[0], o[1], S.shape, outFmt(), S.q, S.bg, S.dpi].join('|'); }
    function encode() {
      var key = stateKey();
      if (est.key === key && est.blob) return Promise.resolve(est.blob);
      var o = outSize(), f = outFmt();
      if (o[0] * o[1] > (env.IMG_MAX_AREA || 268e6) || o[0] > 16384 || o[1] > 16384) return Promise.reject(new Error('That output size is too large for the browser. Use a smaller size.'));
      var c = render(o[0], o[1]);
      return toBlob(c, FMT[f][0], f === 'png' ? undefined : S.q).then(function (b) {
        if (!S.dpi || f === 'webp') return b;
        return b.arrayBuffer().then(function (buf) { return new Blob([withDpi(buf, FMT[f][0], S.dpi)], { type: FMT[f][0] }); });
      }).then(function (b) { est = { key: key, blob: b }; return b; });
    }
    function fileName() { var o = outSize(), f = outFmt(); return S.name + '-cropped-' + o[0] + 'x' + o[1] + (S.shape === 'circle' ? '-circle' : '') + '.' + f; }

    /* ---------------- Display ---------------- */
    function layout() {
      if (!S.work) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      var aw = Math.max(200, wrap.clientWidth - 2), ah = Math.max(240, Math.min(680, (window.innerHeight || 800) * 0.66));
      k = Math.min(aw / W(), ah / H(), 4);
      var cw = W() * k, ch = H() * k;
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr); cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
      drawCanvas();
    }
    var checker = null;
    function drawCanvas() {
      var x = cv.getContext('2d'), cw = cv.width, ch = cv.height, s = k * dpr;
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, cw, ch);
      x.fillStyle = '#1a1e28'; x.fillRect(0, 0, cw, ch);
      x.save(); x.scale(s, s);
      if (S.t) { x.translate(W() / 2, H() / 2); x.rotate(S.t * Math.PI / 180); x.translate(-W() / 2, -H() / 2); }
      if (S.alpha) {
        if (!checker) { var p = canvas(16, 16), px = p.getContext('2d'); px.fillStyle = '#cfd3da'; px.fillRect(0, 0, 16, 16); px.fillStyle = '#9aa1ad'; px.fillRect(0, 0, 8, 8); px.fillRect(8, 8, 8, 8); checker = x.createPattern(p, 'repeat'); }
        x.save(); x.scale(1 / s, 1 / s); x.fillStyle = checker; x.fillRect(0, 0, W() * s, H() * s); x.restore();
      }
      x.imageSmoothingQuality = 'high'; x.drawImage(S.work, 0, 0); x.restore();
    }
    var raf = 0;
    function paint() {
      if (!S.work || !S.rect) return;
      var r = S.rect;
      box.style.left = r.x * k + 'px'; box.style.top = r.y * k + 'px'; box.style.width = r.w * k + 'px'; box.style.height = r.h * k + 'px';
      box.classList.toggle('icr-round', S.shape === 'circle'); box.classList.toggle('icr-nogrid', !S.grid);
      $('#icrTag').textContent = Math.round(r.w) + ' × ' + Math.round(r.h);
      syncInputs();
      var o = outSize();
      $('#icrOutBox').hidden = S.outMode !== 'custom'; $('#icrOw').value = o[0]; $('#icrOh').value = o[1];
      var up = S.outMode === 'custom' && (o[0] > r.w * 1.01 || o[1] > r.h * 1.01);
      $('#icrOutNote').textContent = S.outMode === 'custom' ? (up ? 'The crop is ' + Math.round(r.w) + ' × ' + Math.round(r.h) + ' px, so it will be enlarged to ' + o[0] + ' × ' + o[1] + ' and look softer. Select a larger area if you can.' : 'Crop ' + Math.round(r.w) + ' × ' + Math.round(r.h) + ' px → ' + o[0] + ' × ' + o[1] + ' px' + (S.dpi ? ' (' + (o[0] / S.dpi).toFixed(1) + ' × ' + (o[1] / S.dpi).toFixed(1) + ' in at ' + S.dpi + ' DPI)' : '') + '.') : 'The crop is saved at its own pixel size' + (S.t ? '.' : ', an exact copy of those pixels.');
      $('#icrOutNote').classList.toggle('icr-warn', !!up);
      $('#icrUndo').disabled = hist.length < 2; $('#icrRedo').disabled = !fut.length;
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; paintPreview(); });
      clearTimeout(estTimer); estTimer = setTimeout(estimate, 450);
    }
    function paintPreview() {
      if (!S.rect) return;
      var o = outSize(), pc = $('#icrPrev'), d = Math.min(2, window.devicePixelRatio || 1), max = 240, sc = Math.min(max / o[0], 180 / o[1], 1);
      var w = Math.max(1, Math.round(o[0] * sc)), h = Math.max(1, Math.round(o[1] * sc));
      var c = render(Math.round(w * d), Math.round(h * d), true);
      pc.width = c.width; pc.height = c.height; pc.style.width = w + 'px'; pc.style.height = h + 'px';
      var x = pc.getContext('2d'); x.clearRect(0, 0, c.width, c.height); x.drawImage(c, 0, 0);
      $('#icrPrevMeta').textContent = o[0] + ' × ' + o[1] + ' px · ' + FMT[outFmt()][1] + (est.blob && est.key === stateKey() ? ' · ' + env.fmtBytes(est.blob.size) : '');
    }
    function estimate() {
      if (!S.rect) return;
      var o = outSize(); if (o[0] * o[1] > 24e6) { $('#icrPrevMeta').textContent = o[0] + ' × ' + o[1] + ' px · ' + FMT[outFmt()][1]; return; }
      encode().then(function () { paintPreview(); }).catch(function () {});
    }

    /* ---------------- Pointer interaction ---------------- */
    var drag = null;
    function pt(e) { var b = stage.getBoundingClientRect(); return { x: (e.clientX - b.left) / k, y: (e.clientY - b.top) / k }; }
    stage.addEventListener('pointerdown', function (e) {
      if (!S.work || e.button > 0) return;
      var p = pt(e), h = e.target.closest('.icr-h');
      e.preventDefault(); try { stage.setPointerCapture(e.pointerId); } catch (er) {}
      if (h) drag = { mode: h.dataset.h, p0: p, r0: Object.assign({}, S.rect) };
      else if (e.target.closest('#icrBox')) drag = { mode: 'move', p0: p, r0: Object.assign({}, S.rect) };
      else if (inside(p.x, p.y)) drag = { mode: 'new', p0: p, r0: Object.assign({}, S.rect), started: false };
      else return;
      box.classList.add('icr-drag'); box.focus({ preventScroll: true });
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var p = pt(e), dx = p.x - drag.p0.x, dy = p.y - drag.p0.y, r0 = drag.r0, next;
      if (drag.mode === 'move') {
        next = { x: r0.x + dx, y: r0.y + dy, w: r0.w, h: r0.h };
        if (!valid(next)) {
          if (!S.t) next = { x: clamp(next.x, 0, W() - r0.w), y: clamp(next.y, 0, H() - r0.h), w: r0.w, h: r0.h };
          else { var a = toward(S.rect, { x: next.x, y: S.rect.y, w: r0.w, h: r0.h }); next = toward(a, { x: a.x, y: next.y, w: r0.w, h: r0.h }); }
        }
        setRect(next);
      } else if (drag.mode === 'new') {
        if (!drag.started && Math.hypot(dx, dy) * k < 4) return;
        drag.started = true;
        var ax = drag.p0.x, ay = drag.p0.y, w = Math.abs(dx), h = Math.abs(dy);
        if (S.ratio) { if (w / S.ratio > h) h = w / S.ratio; else w = h * S.ratio; }
        w = Math.max(w, minSide()); h = Math.max(h, S.ratio ? w / S.ratio : minSide());
        var want = { x: dx < 0 ? ax - w : ax, y: dy < 0 ? ay - h : ay, w: w, h: h };
        var seed = { x: dx < 0 ? ax - minSide() : ax, y: dy < 0 ? ay - (S.ratio ? minSide() / S.ratio : minSide()) : ay, w: minSide(), h: S.ratio ? minSide() / S.ratio : minSide() };
        if (!valid(seed)) return;
        setRect(toward(seed, want));
      } else setRect(resize(drag.mode, r0, dx, dy));
      paint();
    });
    function endDrag() { if (!drag) return; var changed = drag.mode !== 'new' || drag.started; drag = null; box.classList.remove('icr-drag'); if (changed) snapshot(); }
    stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
    function resize(hd, r0, dx, dy) {
      var L = r0.x, T = r0.y, R = r0.x + r0.w, B = r0.y + r0.h, m = minSide(), ra = S.ratio;
      var hasW = /w/.test(hd), hasE = /e/.test(hd), hasN = /n/.test(hd), hasS = /s/.test(hd);
      if (hasW) L = Math.min(L + dx, R - m); if (hasE) R = Math.max(R + dx, L + m);
      if (hasN) T = Math.min(T + dy, B - m); if (hasS) B = Math.max(B + dy, T + m);
      var w = R - L, h = B - T, cand;
      if (!ra) cand = { x: L, y: T, w: w, h: h };
      else if ((hasW || hasE) && (hasN || hasS)) {
        if (w / ra >= h) h = w / ra; else w = h * ra;
        cand = { x: hasW ? r0.x + r0.w - w : r0.x, y: hasN ? r0.y + r0.h - h : r0.y, w: w, h: h };
      } else if (hasW || hasE) { h = w / ra; cand = { x: L, y: r0.y + r0.h / 2 - h / 2, w: w, h: h }; }
      else { w = h * ra; cand = { x: r0.x + r0.w / 2 - w / 2, y: T, w: w, h: h }; }
      return toward(r0, cand);
    }
    box.addEventListener('keydown', function (e) {
      if (!S.work) return;
      var step = e.shiftKey ? 10 : 1, r = S.rect, n = null, map = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, d = map[e.key];
      if (!d) return;
      e.preventDefault();
      if (e.altKey) n = resize(d[0] ? 'e' : 's', r, d[0] * step, d[1] * step);
      else { n = { x: r.x + d[0] * step, y: r.y + d[1] * step, w: r.w, h: r.h }; if (!valid(n)) n = toward(r, n); }
      setRect(n); paint(); snapshotSoon();
    });

    /* ---------------- Transforms ---------------- */
    function rot90(dir) {
      var r = S.rect, w0 = W(), h0 = H(), nr;
      if (dir > 0) { S.q90 = (S.q90 + 1) % 4; nr = { x: h0 - (r.y + r.h), y: r.x, w: r.h, h: r.w }; }
      else { S.q90 = (S.q90 + 3) % 4; nr = { x: r.y, y: w0 - (r.x + r.w), w: r.h, h: r.w }; }
      buildWork();
      if (S.ratio && Math.abs(S.ratio - 1) > 1e-3) {
        var target = 1 / S.ratio, hit = RATIOS.filter(function (x) { return x[2] > 0 && Math.abs(x[2] - target) < 1e-3; })[0];
        if (hit) S.ratioKey = hit[0]; else if (S.ratioKey === 'custom') { var a = $('#icrRw').value; $('#icrRw').value = $('#icrRh').value; $('#icrRh').value = a; }
        S.ratio = target;
        if (S.outMode === 'custom') { var t = S.outW; S.outW = S.outH; S.outH = t; }
      } else if (S.ratioKey === 'orig') S.ratio = W() / H();
      S.rect = nr; if (!valid(S.rect)) S.rect = fitCentered(S.ratio, W() / 2, H() / 2); setRect(S.rect);
      paintRatios(); layout(); paint(); snapshot();
    }
    function flip(horizontal) {
      var r = S.rect, odd = S.q90 % 2 === 1;
      if (horizontal) { if (odd) S.fv = !S.fv; else S.fh = !S.fh; S.rect = { x: W() - (r.x + r.w), y: r.y, w: r.w, h: r.h }; }
      else { if (odd) S.fh = !S.fh; else S.fv = !S.fv; S.rect = { x: r.x, y: H() - (r.y + r.h), w: r.w, h: r.h }; }
      if (S.t) { S.t = -S.t; $('#icrT').value = S.t; $('#icrTv').textContent = S.t.toFixed(1) + '°'; }
      buildWork(); setRect(S.rect); drawCanvas(); paint(); snapshot();
    }
    $('#icrRl').onclick = function () { if (S.work) rot90(-1); };
    $('#icrRr').onclick = function () { if (S.work) rot90(1); };
    $('#icrFh').onclick = function () { if (S.work) flip(true); };
    $('#icrFv').onclick = function () { if (S.work) flip(false); };
    function setAngle(t) {
      var wasFull = S.rect && S.rect.w * S.rect.h >= W() * H() * 0.97 || (S.rect && S.t && Math.abs(S.rect.w - fitCentered(S.ratio || 0, W() / 2, H() / 2).w) < 2);
      S.t = t; $('#icrTv').textContent = (Math.round(t * 10) / 10) + '°';
      var r = S.rect, c = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
      if (wasFull || !inside(c.x, c.y)) S.rect = fitCentered(S.ratio || (S.rect.w / S.rect.h), W() / 2, H() / 2);
      else if (!valid(r)) {
        var lo = 0, hi = 1; for (var i = 0; i < 26; i++) { var m = (lo + hi) / 2; if (valid({ x: c.x - r.w * m / 2, y: c.y - r.h * m / 2, w: r.w * m, h: r.h * m })) lo = m; else hi = m; }
        S.rect = { x: c.x - r.w * lo / 2, y: c.y - r.h * lo / 2, w: r.w * lo, h: r.h * lo };
      }
      setRect(S.rect); syncFmt(); drawCanvas(); paint();
    }
    $('#icrT').oninput = function () { if (S.work) setAngle(parseFloat(this.value)); };
    $('#icrT').onchange = function () { if (S.work) snapshot(); };
    $('#icrTv').addEventListener('dblclick', function () { if (S.work) { $('#icrT').value = 0; setAngle(0); snapshot(); } });
    $('#icrGrid').onchange = function () { S.grid = this.checked; paint(); };
    $('#icrReset').onclick = function () {
      if (!S.work) return;
      S.q90 = 0; S.fh = S.fv = false; S.t = 0; $('#icrT').value = 0; $('#icrTv').textContent = '0°'; buildWork();
      S.shape = 'rect'; panel.querySelectorAll('#icrShape button').forEach(function (o) { var on = o.dataset.s === 'rect'; o.classList.toggle('active', on); o.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      S.outMode = 'crop'; $('#icrOut').value = 'crop'; S.preset = ''; S.dpi = 0; $('#icrPreset').value = '';
      S.rect = full(); applyRatio('free'); setRect(full()); syncFmt(); layout(); paint(); snapshot();
    };

    /* ---------------- History ---------------- */
    function snap() { return JSON.stringify({ q90: S.q90, fh: S.fh, fv: S.fv, t: S.t, rect: S.rect, ratioKey: S.ratioKey, ratio: S.ratio, shape: S.shape, outMode: S.outMode, outW: S.outW, outH: S.outH, preset: S.preset, dpi: S.dpi }); }
    function snapshot() { var s = snap(); if (hist[hist.length - 1] !== s) { hist.push(s); if (hist.length > 60) hist.shift(); fut = []; } $('#icrUndo').disabled = hist.length < 2; $('#icrRedo').disabled = true; }
    var snapT = 0; function snapshotSoon() { clearTimeout(snapT); snapT = setTimeout(snapshot, 400); }
    function restore(s) {
      var o = JSON.parse(s), rebuild = o.q90 !== S.q90 || o.fh !== S.fh || o.fv !== S.fv;
      Object.keys(o).forEach(function (key) { S[key] = o[key]; });
      if (rebuild) buildWork();
      $('#icrT').value = S.t; $('#icrTv').textContent = (Math.round(S.t * 10) / 10) + '°'; $('#icrOut').value = S.outMode; $('#icrPreset').value = S.preset || '';
      panel.querySelectorAll('#icrShape button').forEach(function (b) { var on = b.dataset.s === S.shape; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      est.key = ''; paintRatios(); syncFmt(); layout(); paint();
    }
    function undo() { if (hist.length < 2) return; fut.push(hist.pop()); restore(hist[hist.length - 1]); $('#icrRedo').disabled = false; $('#icrUndo').disabled = hist.length < 2; }
    function redo() { if (!fut.length) return; var s = fut.pop(); hist.push(s); restore(s); $('#icrRedo').disabled = !fut.length; $('#icrUndo').disabled = hist.length < 2; }
    $('#icrUndo').onclick = undo; $('#icrRedo').onclick = redo;
    document.addEventListener('keydown', function (e) {
      if (!S.work || !document.body.contains(panel) || $('#icrWork').hidden) return;
      if (/input|select|textarea/i.test((e.target && e.target.tagName) || '')) return;
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        var key = e.key.toLowerCase();
        if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
        else if (key === 'y' || (key === 'z' && e.shiftKey)) { e.preventDefault(); redo(); }
      }
    });

    /* ---------------- Download / copy ---------------- */
    var busy = false;
    $('#icrDl').onclick = function () {
      if (!S.work || busy) return; busy = true; var dl = $('#icrDlSt'); status(dl, 'Preparing…');
      encode().then(function (b) {
        var name = fileName(), o = outSize();
        env.download(b, name);
        status(dl, 'Downloaded ' + name + ' (' + o[0] + ' × ' + o[1] + ' px, ' + env.fmtBytes(b.size) + ').');
        if (window._ga) window._ga('image_crop_done', { format: outFmt(), shape: S.shape, preset: S.preset || 'none', resized: S.outMode === 'custom' ? 1 : 0 });
      }).catch(function (e) { status(dl, (e && e.message) || 'The image could not be created.', 1); }).then(function () { busy = false; });
    };
    $('#icrCopy').onclick = function () {
      var dl = $('#icrDlSt');
      if (!S.work) return;
      if (!navigator.clipboard || !window.ClipboardItem) { status(dl, 'This browser cannot copy images. Use Download instead.', 1); return; }
      var o = outSize();
      if (o[0] * o[1] > 40e6) { status(dl, 'That image is too large to copy. Use Download instead.', 1); return; }
      /* the clipboard takes PNG in every browser */
      var item = new ClipboardItem({ 'image/png': toBlob(render(o[0], o[1]), 'image/png') });
      navigator.clipboard.write([item]).then(function () { status(dl, 'Copied ' + o[0] + ' × ' + o[1] + ' px as PNG. Paste it into a document or chat.'); })
        .catch(function () { status(dl, 'The browser did not allow copying. Use Download instead.', 1); });
    };

    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (S.work) { layout(); paint(); } }, 120); });
    paintRatios();

    /* test hooks */
    panel.__icrApi = { state: S, pick: pick, render: render, encode: encode, outSize: outSize, valid: valid, setAngle: setAngle, rot90: rot90, flip: flip, applyRatio: applyRatio, fileName: fileName, undo: undo, redo: redo, presets: PRESETS };
  };
})();
