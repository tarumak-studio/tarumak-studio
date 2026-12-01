/* resizer-engine.js — Image Resizer (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['image-resizer'] in image-tools.js.
 * Everything runs in the browser; images are never uploaded.
 *
 * Planning. Every image gets its own plan: output size, the part of the
 * source used and where it lands (fit inside, fill and crop, pad, stretch,
 * or one side with the other in proportion). The list shows each plan
 * before anything is resized, and the preview draws the same plan.
 *
 * Resampling. "Best" uses a Lanczos-3 filter on premultiplied colour (so
 * transparent edges get no dark fringe), run in a Web Worker so the page
 * stays responsive; it is sharper than the browser's own scaling when
 * shrinking a lot. "Fast" uses the browser in halving steps.
 */
(function () {
  'use strict';

  var MAX_FILES = 200, MAX_FILE = 100 * 1048576, MAX_PIXELS = 120e6, MAX_SIDE = 16384;
  var FMT = { jpg: ['image/jpeg', 'JPG', 'jpg'], png: ['image/png', 'PNG', 'png'], webp: ['image/webp', 'WebP', 'webp'] };
  var PRESETS = [
    ['Social media', [['Instagram square', 1080, 1080], ['Instagram portrait', 1080, 1350], ['Story / Reels / TikTok', 1080, 1920], ['YouTube thumbnail', 1280, 720], ['X (Twitter) post', 1600, 900], ['LinkedIn post', 1200, 627], ['Facebook / link preview', 1200, 630], ['Pinterest pin', 1000, 1500]]],
    ['Web and screens', [['Full HD 1920 × 1080', 1920, 1080], ['4K 3840 × 2160', 3840, 2160], ['Website hero 1920 wide', 1920, 0], ['Blog image 1200 wide', 1200, 0], ['E-mail image 600 wide', 600, 0], ['Thumbnail 300 × 300', 300, 300]]],
    ['Print', [['6 × 4 in at 300 DPI', 6, 4, 'in', 300], ['7 × 5 in at 300 DPI', 7, 5, 'in', 300], ['10 × 8 in at 300 DPI', 10, 8, 'in', 300], ['A4 at 300 DPI', 210, 297, 'mm', 300], ['A5 at 300 DPI', 148, 210, 'mm', 300]]]
  ];
  var UNIT = { cm: 2.54, mm: 25.4, in: 1 };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function toBlob(c, type, q) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('The browser could not create this image. Try a smaller size.')); }, type, q); }); }
  function canEncode(type) { try { return canvas(2, 2).toDataURL(type).indexOf('data:' + type) === 0; } catch (e) { return false; } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- CRC32, DPI, ZIP ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u, a, b) { var c = 0xFFFFFFFF; for (var i = a; i < b; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function withDpi(u, type, dpi) {
    dpi = Math.round(dpi);
    if (type === 'image/jpeg' && u[2] === 0xFF && u[3] === 0xE0 && u[6] === 0x4A) { u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; return u; }
    if (type === 'image/png' && u[12] === 0x49 && u[13] === 0x48) {
      var ch = new Uint8Array(21), dv = new DataView(ch.buffer), ppm = Math.round(dpi / 0.0254);
      dv.setUint32(0, 9); ch.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, crc32(ch, 4, 17));
      var o = new Uint8Array(u.length + 21); o.set(u.subarray(0, 33)); o.set(ch, 33); o.set(u.subarray(33), 54); return o;
    }
    return u;
  }
  function zip(files) {
    var parts = [], central = [], off = 0, d = new Date();
    var dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), crc = crc32(f.bytes, 0, f.bytes.length), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, f.bytes.length, true); h.setUint32(22, f.bytes.length, true); h.setUint16(26, name.length, true);
      parts.push(h.buffer, name, f.bytes);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, f.bytes.length, true); c.setUint32(24, f.bytes.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name);
      off += 30 + name.length + f.bytes.length;
    });
    var csize = central.reduce(function (s, p) { return s + (p.byteLength || p.length); }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
  }

  /* ---------- Lanczos-3 resampling (runs in a worker) ---------- */
  function lanczosJob(m) {
    /* m: {buf, w, h, sx, sy, sw, sh, dw, dh} -> Uint8ClampedArray dw*dh*4 */
    var src = new Uint8ClampedArray(m.buf), W = m.w, H = m.h, A = 3;
    function sinc(x) { if (x === 0) return 1; x *= Math.PI; return Math.sin(x) / x; }
    function L(x) { return x <= -A || x >= A ? 0 : sinc(x) * sinc(x / A); }
    function weights(srcStart, srcLen, dstLen, limit) {
      var scale = srcLen / dstLen, sup = Math.max(1, scale), rad = A * sup, starts = new Int32Array(dstLen), counts = new Int32Array(dstLen), all = [];
      for (var i = 0; i < dstLen; i++) {
        var c = srcStart + (i + 0.5) * scale, a = Math.max(0, Math.floor(c - rad)), b = Math.min(limit - 1, Math.ceil(c + rad)), ws = [], sum = 0;
        for (var j = a; j <= b; j++) { var wv = L((j + 0.5 - c) / sup); ws.push(wv); sum += wv; }
        starts[i] = a; counts[i] = ws.length; for (var k = 0; k < ws.length; k++) all.push(sum ? ws[k] / sum : 0);
      }
      var flat = new Float32Array(all), offs = new Int32Array(dstLen), o = 0; for (var q = 0; q < dstLen; q++) { offs[q] = o; o += counts[q]; }
      return { starts: starts, counts: counts, w: flat, offs: offs };
    }
    var wx = weights(m.sx, m.sw, m.dw, W), wy = weights(m.sy, m.sh, m.dh, H);
    var y0 = wy.starts[0], y1 = wy.starts[m.dh - 1] + wy.counts[m.dh - 1], rows = y1 - y0, dw = m.dw;
    var tmp = new Float32Array(dw * rows * 4);
    for (var y = 0; y < rows; y++) {
      var sr = (y0 + y) * W * 4, tr = y * dw * 4;
      for (var x = 0; x < dw; x++) {
        var s = wx.starts[x], n = wx.counts[x], o = wx.offs[x], r = 0, g = 0, b = 0, a = 0;
        for (var k = 0; k < n; k++) { var p = sr + (s + k) * 4, wv = wx.w[o + k], al = src[p + 3] / 255; r += src[p] * al * wv; g += src[p + 1] * al * wv; b += src[p + 2] * al * wv; a += src[p + 3] * wv; }
        var t = tr + x * 4; tmp[t] = r; tmp[t + 1] = g; tmp[t + 2] = b; tmp[t + 3] = a;
      }
    }
    var out = new Uint8ClampedArray(dw * m.dh * 4);
    for (var yy = 0; yy < m.dh; yy++) {
      var s2 = wy.starts[yy] - y0, n2 = wy.counts[yy], o2 = wy.offs[yy];
      for (var xx = 0; xx < dw; xx++) {
        var R = 0, G = 0, B = 0, AA = 0;
        for (var kk = 0; kk < n2; kk++) { var tt = ((s2 + kk) * dw + xx) * 4, wv2 = wy.w[o2 + kk]; R += tmp[tt] * wv2; G += tmp[tt + 1] * wv2; B += tmp[tt + 2] * wv2; AA += tmp[tt + 3] * wv2; }
        var q = (yy * dw + xx) * 4, af = AA / 255;
        if (AA <= 0.5) { out[q] = out[q + 1] = out[q + 2] = out[q + 3] = 0; continue; }
        out[q] = R / af; out[q + 1] = G / af; out[q + 2] = B / af; out[q + 3] = AA;
      }
    }
    return out;
  }
  var worker = null, wseq = 0, wcb = {};
  function getWorker() {
    if (worker !== null) return worker;
    try {
      var code = 'var lanczosJob=' + lanczosJob.toString() + ';onmessage=function(e){try{var o=lanczosJob(e.data);postMessage({id:e.data.id,buf:o.buffer},[o.buffer]);}catch(x){postMessage({id:e.data.id,err:String(x&&x.message||x)});}};';
      var url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      worker = new Worker(url); URL.revokeObjectURL(url);
      worker.onmessage = function (e) { var cb = wcb[e.data.id]; delete wcb[e.data.id]; if (cb) cb(e.data); };
      worker.onerror = function () { Object.keys(wcb).forEach(function (k) { wcb[k]({ err: 'worker' }); }); wcb = {}; worker = false; };
    } catch (e) { worker = false; }
    return worker;
  }
  function lanczos(m) {
    var wk = getWorker();
    if (!wk) return Promise.resolve(lanczosJob(m));
    return new Promise(function (ok, no) {
      var id = ++wseq; m.id = id; wcb[id] = function (r) { if (r.err) { if (r.err === 'worker') { try { ok(lanczosJob(m)); } catch (e) { no(e); } } else no(new Error(r.err)); } else ok(new Uint8ClampedArray(r.buf)); };
      wk.postMessage(m, [m.buf]);
    });
  }

  window.TarumakResizer = function (panel, env) {
    var S = { mode: 'px', w: '', h: '', fit: 'contain', focus: 'center', pct: 50, side: 1920, unit: 'cm', pw: '', ph: '', dpi: 300, noUp: false, orient: true, method: 'best', fmt: 'keep', q: 90, bg: '#ffffff', padClear: false };
    var items = [], sel = null, running = false, cancel = false, uid = 0;
    var canWebp = canEncode('image/webp');
    panel.__irs = { items: items, S: S };

    var presetOpts = '<option value="">Choose a preset…</option>' + PRESETS.map(function (g, gi) { return '<optgroup label="' + esc(g[0]) + '">' + g[1].map(function (p, pi) { return '<option value="' + gi + ':' + pi + '">' + esc(p[0]) + (p[3] ? '' : ' – ' + p[1] + (p[2] ? ' × ' + p[2] : ' px wide')) + '</option>'; }).join('') + '</optgroup>'; }).join('');

    panel.innerHTML =
      '<div class="irs">' +
      '<div class="drop" id="irsDrop" tabindex="0" role="button" aria-label="Drop images here or click to choose them">' +
        '<input type="file" id="irsFile" accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp" multiple hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop images here or click to choose them</h3>' +
        '<p>One image or up to 200 at once. You can also paste an image with Ctrl + V.</p>' +
        '<p class="d-trust">Runs in your browser. Your images are not uploaded.</p>' +
        '<div class="formats"><span class="chip">JPG</span><span class="chip">PNG</span><span class="chip">WebP</span><span class="chip">AVIF</span><span class="chip">GIF</span><span class="chip">BMP</span></div></div>' +
      '<div class="status" id="irsSt" role="status"></div>' +
      '<div class="irs-layout" id="irsWork" hidden>' +
        '<div class="icp-settings irs-settings">' +
          '<label class="pnw-f"><b>Preset</b><select id="irsPreset">' + presetOpts + '</select></label>' +
          '<div class="pnw-f"><b>Resize by</b><div class="seg icp-seg irs-modes" id="irsMode" role="group" aria-label="Resize by">' +
            '<button type="button" data-m="px" class="active" aria-pressed="true">Pixels</button><button type="button" data-m="pct" aria-pressed="false">Percent</button><button type="button" data-m="long" aria-pressed="false">Longest side</button><button type="button" data-m="short" aria-pressed="false">Shortest side</button><button type="button" data-m="print" aria-pressed="false">Print size</button></div></div>' +
          '<div class="irs-pane" data-p="px"><div class="icr-xywh"><label><span>Width (px)</span><input type="number" id="irsW" min="1" max="16384" step="1"></label><label><span>Height (px)</span><input type="number" id="irsH" min="1" max="16384" step="1"></label></div>' +
            '<p class="icp-note">Fill in one side and the other follows the proportions of each image. Fill in both to choose how the image fits.</p></div>' +
          '<div class="irs-pane" data-p="pct" hidden><label class="ppm-sl"><span>Scale <output id="irsPctV">50%</output></span><input type="range" id="irsPctR" min="1" max="400" value="50"></label>' +
            '<div class="irs-chips" id="irsPctChips">' + [25, 33, 50, 75, 150, 200].map(function (p) { return '<button type="button" data-v="' + p + '">' + p + '%</button>'; }).join('') + '</div></div>' +
          '<div class="irs-pane" data-p="long" hidden><label class="pnw-f"><span>Longest side (px)</span><input type="number" id="irsLong" min="1" max="16384" value="1920"></label>' +
            '<div class="irs-chips" data-for="irsLong">' + [3840, 2560, 1920, 1600, 1280, 1080, 800, 640].map(function (p) { return '<button type="button" data-v="' + p + '">' + p + '</button>'; }).join('') + '</div></div>' +
          '<div class="irs-pane" data-p="short" hidden><label class="pnw-f"><span>Shortest side (px)</span><input type="number" id="irsShort" min="1" max="16384" value="1080"></label>' +
            '<div class="irs-chips" data-for="irsShort">' + [2160, 1440, 1080, 720, 480, 360].map(function (p) { return '<button type="button" data-v="' + p + '">' + p + '</button>'; }).join('') + '</div></div>' +
          '<div class="irs-pane" data-p="print" hidden><div class="icr-xywh irs-print">' +
            '<label><span>Width</span><input type="number" id="irsPw" min="0.1" step="any"></label><label><span>Height</span><input type="number" id="irsPh" min="0.1" step="any"></label>' +
            '<label><span>Unit</span><select id="irsUnit"><option value="cm">cm</option><option value="mm">mm</option><option value="in">inches</option></select></label>' +
            '<label><span>Resolution (DPI)</span><select id="irsDpi"><option value="72">72</option><option value="150">150</option><option value="200">200</option><option value="300" selected>300</option><option value="600">600</option></select></label></div>' +
            '<p class="icp-note" id="irsPrintNote">The DPI is written into JPG and PNG files, so printing software uses the right size.</p></div>' +
          '<div class="pnw-f" id="irsFitBox"><b>When width and height are both set</b><select id="irsFit">' +
            '<option value="contain">Fit inside (keep proportions, no cropping)</option><option value="cover">Fill and crop to the exact size</option><option value="pad">Fit and pad to the exact size</option><option value="stretch">Stretch to the exact size (distorts)</option></select>' +
            '<label class="sgp-chk"><input type="checkbox" id="irsOrient" checked> Match each image&#39;s orientation (portrait photos get a portrait size)</label></div>' +
          '<label class="pnw-f" id="irsFocusBox" hidden><span>Keep this part when cropping</span><select id="irsFocus"><option value="center">Centre</option><option value="top">Top</option><option value="bottom">Bottom</option><option value="left">Left</option><option value="right">Right</option></select></label>' +
          '<div class="irs-padrow" id="irsPadBox" hidden><label class="pnw-f"><span>Padding colour</span><input type="color" id="irsPad" value="#ffffff"></label><label class="sgp-chk"><input type="checkbox" id="irsPadClear"> Transparent (PNG / WebP)</label></div>' +
          '<label class="sgp-chk"><input type="checkbox" id="irsNoUp"> Never enlarge smaller images</label>' +
          '<div class="icp-row">' +
            '<label class="pnw-f"><b>Format</b><select id="irsFmt"><option value="keep">Same as original</option><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select></label>' +
            '<label class="pnw-f"><b>Quality</b><select id="irsMethod"><option value="best">Best (Lanczos, sharpest)</option><option value="fast">Fast (browser)</option></select></label></div>' +
          '<label class="ppm-sl" id="irsQBox"><span>JPG / WebP quality <output id="irsQv">90</output></span><input type="range" id="irsQ" min="40" max="100" value="90"></label>' +
          '<div class="icp-actions"><button class="btn btn-primary" type="button" id="irsGo">Resize</button><button class="btn btn-ghost" type="button" id="irsZip" hidden>Download all (ZIP)</button><button class="btn btn-ghost" type="button" id="irsCancel" hidden>Stop</button></div>' +
        '</div>' +
        '<div class="irs-right">' +
          '<div class="irs-prev"><div class="irs-prevbox" id="irsPrevBox"><canvas id="irsPrev" role="img" aria-label="Preview of the resized image"></canvas></div><p class="irs-prevmeta" id="irsPrevMeta"></p></div>' +
          '<div class="icp-actions"><button class="btn btn-ghost" type="button" id="irsAdd">Add images</button><button class="btn btn-ghost" type="button" id="irsClear">Clear all</button></div>' +
          '<ul class="icp-list" id="irsList" aria-label="Images"></ul>' +
        '</div>' +
      '</div>' +
      '</div>';

    var $ = function (s) { return panel.querySelector(s); };
    var st = $('#irsSt'), list = $('#irsList');
    function status(m, err) { if (!m) { st.className = 'status'; st.textContent = ''; return; } st.className = 'status show' + (err ? ' err' : ''); st.textContent = m; }
    if (!canWebp) { var wo = $('#irsFmt option[value=webp]'); wo.disabled = true; wo.textContent = 'WebP (not supported by this browser)'; }

    /* ---------------- Files ---------------- */
    function add(files) {
      var fs = [].slice.call(files || []), skipped = [], jobs = [];
      fs.forEach(function (f) {
        if (items.length + jobs.length >= MAX_FILES) { skipped.push(f.name + ' (limit of 200 images)'); return; }
        if (/heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name)) { skipped.push(f.name + ' (HEIC: convert it with HEIC to JPG first)'); return; }
        if (f.type && !/^image\//.test(f.type)) { skipped.push(f.name + ' (not an image)'); return; }
        if (f.size > MAX_FILE) { skipped.push(f.name + ' (over 100 MB)'); return; }
        jobs.push(f);
      });
      if (!jobs.length) { status(skipped.length ? 'Nothing added: ' + skipped.join('; ') + '.' : 'Choose JPG, PNG, WebP, AVIF, GIF or BMP images.', 1); return; }
      status('Opening ' + jobs.length + (jobs.length === 1 ? ' image…' : ' images…'));
      var p = Promise.resolve();
      jobs.forEach(function (f) {
        p = p.then(function () {
          return decode(f).then(function (b) {
            if (b.width * b.height > MAX_PIXELS) { skipped.push(f.name + ' (over 120 megapixels)'); if (b.close) b.close(); return; }
            var ts = Math.min(1, 96 / Math.max(b.width, b.height)), tc = canvas(b.width * ts, b.height * ts); tc.getContext('2d').drawImage(b, 0, 0, tc.width, tc.height);
            var pv = Math.min(1, 1200 / Math.max(b.width, b.height)), pc = canvas(b.width * pv, b.height * pv), px = pc.getContext('2d'); px.imageSmoothingQuality = 'high'; px.drawImage(b, 0, 0, pc.width, pc.height);
            var kind = srcKind(f);
            items.push({ id: ++uid, file: f, name: f.name, w: b.width, h: b.height, bmp: b, thumb: tc.toDataURL('image/png'), prev: pc, kind: kind, alpha: kind !== 'jpg' && hasAlpha(pc), state: 'ready' });
          }).catch(function () { skipped.push(f.name + ' (could not be opened)'); });
        });
      });
      p.then(function () {
        if (!items.length) { status('These images could not be opened: ' + skipped.join('; ') + '.', 1); return; }
        $('#irsWork').hidden = false; $('#irsDrop').classList.add('icp-drop-small');
        if (!sel) sel = items[0];
        /* one image: start from its own width, so the height shows as it follows */
        if (S.mode === 'px' && !S.w && !S.h && items.length === 1) { S.w = String(sel.w); $('#irsW').value = S.w; }
        status(skipped.length ? 'Skipped: ' + skipped.join('; ') + '.' : '', !!skipped.length);
        refresh();
      });
    }
    function decode(f) { return window.createImageBitmap ? createImageBitmap(f, { imageOrientation: 'from-image' }).catch(function () { return viaImg(f); }) : viaImg(f); }
    function viaImg(f) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); var c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); ok(c); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')); };
        im.src = u;
      });
    }
    function hasAlpha(c) { var d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 255) return true; return false; }
    function srcKind(f) { var t = (f.type || '').toLowerCase(), e = (f.name.split('.').pop() || '').toLowerCase(); if (/jpe?g/.test(t) || /^jpe?g$/.test(e)) return 'jpg'; if (/png/.test(t) || e === 'png') return 'png'; if (/webp/.test(t) || e === 'webp') return 'webp'; return 'other'; }
    env.dropzone($('#irsDrop'), $('#irsFile'), add);
    $('#irsAdd').onclick = function () { $('#irsFile').value = ''; $('#irsFile').click(); };
    $('#irsClear').onclick = function () { cancel = true; items.forEach(function (it) { if (it.bmp && it.bmp.close) it.bmp.close(); }); items.length = 0; sel = null; list.innerHTML = ''; $('#irsWork').hidden = true; $('#irsDrop').classList.remove('icp-drop-small'); $('#irsFile').value = ''; status(''); };
    document.addEventListener('paste', function (e) {
      if (!document.body.contains(panel)) return;
      var fs = [].slice.call((e.clipboardData && e.clipboardData.items) || []).filter(function (i) { return i.kind === 'file' && /^image\//.test(i.type); }).map(function (i) { var f = i.getAsFile(); try { return new File([f], 'pasted-image.' + (f.type.split('/')[1] || 'png'), { type: f.type }); } catch (er) { return f; } });
      if (fs.length) { e.preventDefault(); add(fs); }
    });

    /* ---------------- Planning ---------------- */
    function targetPx() {
      if (S.mode === 'print') {
        var k = S.dpi / UNIT[S.unit], w = parseFloat(S.pw), h = parseFloat(S.ph);
        return [w > 0 ? Math.round(w * k) : 0, h > 0 ? Math.round(h * k) : 0];
      }
      return [parseInt(S.w, 10) || 0, parseInt(S.h, 10) || 0];
    }
    function plan(it) {
      var w = it.w, h = it.h, p = { sx: 0, sy: 0, sw: w, sh: h, ow: w, oh: h, dx: 0, dy: 0, dw: w, dh: h, note: '' }, s;
      function prop(sc) { if (S.noUp && sc > 1) { sc = 1; p.note = 'kept at its size (not enlarged)'; } p.ow = p.dw = Math.max(1, Math.round(w * sc)); p.oh = p.dh = Math.max(1, Math.round(h * sc)); }
      if (S.mode === 'pct') prop(S.pct / 100);
      else if (S.mode === 'long') prop(S.side / Math.max(w, h));
      else if (S.mode === 'short') prop(S.side / Math.min(w, h));
      else {
        var t = targetPx(), W = t[0], H = t[1];
        if (!W && !H) return null;
        /* a portrait photo gets a portrait box (6 × 4 in becomes 4 × 6 in) */
        if (S.orient && W && H && W !== H && S.fit !== 'stretch' && w !== h && (w > h) !== (W > H)) { var sw0 = W; W = H; H = sw0; p.turned = true; }
        if (W && !H) prop(W / w);
        else if (H && !W) prop(H / h);
        else if (S.fit === 'stretch') { p.ow = p.dw = W; p.oh = p.dh = H; }
        else if (S.fit === 'contain') prop(Math.min(W / w, H / h));
        else if (S.fit === 'cover') {
          s = Math.max(W / w, H / h); p.ow = p.dw = W; p.oh = p.dh = H;
          p.sw = W / s; p.sh = H / s;
          var fx = S.focus === 'left' ? 0 : S.focus === 'right' ? 1 : 0.5, fy = S.focus === 'top' ? 0 : S.focus === 'bottom' ? 1 : 0.5;
          p.sx = (w - p.sw) * fx; p.sy = (h - p.sh) * fy;
        } else { /* pad */
          s = Math.min(W / w, H / h); if (S.noUp && s > 1) { s = 1; p.note = 'not enlarged, padded'; }
          p.ow = W; p.oh = H; p.dw = Math.max(1, Math.round(w * s)); p.dh = Math.max(1, Math.round(h * s)); p.dx = Math.round((W - p.dw) / 2); p.dy = Math.round((H - p.dh) / 2);
        }
      }
      if (p.ow > MAX_SIDE || p.oh > MAX_SIDE || p.ow * p.oh > 268e6) p.err = 'Too large: ' + p.ow + ' × ' + p.oh + ' px. The maximum is 16,384 px per side.';
      p.up = p.dw > p.sw * 1.001 || p.dh > p.sh * 1.001;
      return p;
    }
    function outFmt(it) {
      var f = S.fmt;
      if (f === 'keep') f = it.kind === 'jpg' ? 'jpg' : it.kind === 'webp' && canWebp ? 'webp' : it.kind === 'png' ? 'png' : (it.alpha ? 'png' : 'jpg');
      if (f === 'webp' && !canWebp) f = 'png';
      return f;
    }
    function dpiFor() { return S.mode === 'print' ? S.dpi : 0; }

    /* ---------------- UI sync ---------------- */
    function refresh() {
      panel.querySelectorAll('.irs-pane').forEach(function (p) { p.hidden = p.dataset.p !== S.mode; });
      panel.querySelectorAll('#irsMode button').forEach(function (b) { var on = b.dataset.m === S.mode; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      var t = targetPx(), both = (S.mode === 'px' || S.mode === 'print') && t[0] && t[1];
      $('#irsFitBox').hidden = !both; $('#irsFocusBox').hidden = !(both && S.fit === 'cover'); $('#irsPadBox').hidden = !(both && S.fit === 'pad');
      $('#irsQBox').hidden = items.length && items.every(function (it) { return outFmt(it) === 'png'; });
      if (sel && S.mode === 'px') {
        var pl = plan(sel);
        $('#irsW').placeholder = S.h && !S.w && pl ? pl.ow + ' (auto)' : 'Width';
        $('#irsH').placeholder = S.w && !S.h && pl ? pl.oh + ' (auto)' : 'Height';
      }
      if (S.mode === 'print') { $('#irsPrintNote').textContent = (t[0] || t[1] ? 'That is ' + (t[0] ? t[0] + ' px wide' : '') + (t[0] && t[1] ? ' × ' : '') + (t[1] ? t[1] + ' px high' : '') + ' at ' + S.dpi + ' DPI. ' : '') + 'The DPI is written into JPG and PNG files, so printing software uses the right size.'; }
      renderList(); paintPreview();
    }
    function renderList() {
      list.innerHTML = items.map(function (it) {
        var p = plan(it), info;
        if (it.state === 'error') info = '<span class="icp-meta icp-errt">' + esc(it.error) + '</span>';
        else if (!p) info = '<span class="icp-meta">' + it.w + ' × ' + it.h + ' px · enter a size</span>';
        else if (p.err) info = '<span class="icp-meta icp-errt">' + esc(p.err) + '</span>';
        else {
          info = '<span class="icp-meta"><b>' + it.w + ' × ' + it.h + ' → ' + p.ow + ' × ' + p.oh + ' px</b>' + (p.up ? ' <span class="irs-up">enlarged</span>' : '') + '</span>' +
            '<span class="icp-detail">' + FMT[outFmt(it)][1] + ((p.sw < it.w - 0.5 || p.sh < it.h - 0.5) ? ' · cropped to fit' : '') + (p.dx || p.dy ? ' · padded' : '') + (p.turned ? ' · turned to portrait/landscape to match' : '') + (p.note ? ' · ' + esc(p.note) : '') +
            (it.res ? ' · ' + env.fmtBytes(it.file.size) + ' → ' + env.fmtBytes(it.res.blob.size) : '') + '</span>';
        }
        var btns = it.res ? '<button class="btn btn-primary icp-b" type="button" data-a="dl">Download</button>' : '';
        return '<li class="icp-item' + (it === sel ? ' irs-sel' : '') + (it.state === 'work' ? ' icp-work' : '') + '" data-id="' + it.id + '"><img class="icp-thumb" src="' + it.thumb + '" alt="">' +
          '<div class="icp-info"><span class="icp-name" title="' + esc(it.name) + '">' + esc(it.res ? it.res.name : it.name) + '</span>' + info + '</div>' +
          '<div class="icp-btns">' + btns + '<button class="sgp-ib icp-x" type="button" data-a="rm" aria-label="Remove ' + esc(it.name) + '">&times;</button></div></li>';
      }).join('');
      var done = items.filter(function (it) { return it.res; }).length;
      $('#irsZip').hidden = done < 1 || running; $('#irsZip').textContent = done > 1 ? 'Download all (' + done + ', ZIP)' : 'Download';
      $('#irsGo').textContent = running ? 'Resizing…' : items.length > 1 ? 'Resize ' + items.length + ' images' : 'Resize image';
      $('#irsGo').disabled = running; $('#irsCancel').hidden = !running;
    }
    list.addEventListener('click', function (e) {
      var li = e.target.closest('li'); if (!li) return;
      var it = items.filter(function (x) { return x.id === +li.dataset.id; })[0]; if (!it) return;
      var b = e.target.closest('button');
      if (b && b.dataset.a === 'dl') { env.download(it.res.blob, it.res.name); return; }
      if (b && b.dataset.a === 'rm') { if (running) return; items.splice(items.indexOf(it), 1); if (it.bmp && it.bmp.close) it.bmp.close(); if (sel === it) sel = items[0] || null; if (!items.length) { $('#irsClear').click(); return; } refresh(); return; }
      sel = it; renderList(); paintPreview();
    });
    function paintPreview() {
      var cv = $('#irsPrev'), meta = $('#irsPrevMeta');
      if (!sel) return;
      var p = plan(sel); if (!p || p.err) { cv.width = 1; cv.height = 1; meta.textContent = p && p.err ? p.err : 'Enter a size to see the result.'; return; }
      var box = $('#irsPrevBox'), maxW = Math.max(160, box.clientWidth - 24), maxH = 340, k = Math.min(maxW / p.ow, maxH / p.oh, 1), dpr = Math.min(2, window.devicePixelRatio || 1);
      var w = Math.max(1, Math.round(p.ow * k)), h = Math.max(1, Math.round(p.oh * k));
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px';
      var x = cv.getContext('2d'), f = outFmt(sel), sc = cv.width / p.ow, pf = sel.prev.width / sel.w;
      x.clearRect(0, 0, cv.width, cv.height);
      if (f === 'jpg' || (p.dx || p.dy) && !S.padClear) { x.fillStyle = (p.dx || p.dy) ? S.bg : '#ffffff'; x.fillRect(0, 0, cv.width, cv.height); }
      x.imageSmoothingQuality = 'high';
      x.drawImage(sel.prev, p.sx * pf, p.sy * pf, p.sw * pf, p.sh * pf, p.dx * sc, p.dy * sc, p.dw * sc, p.dh * sc);
      meta.textContent = sel.name + ': ' + sel.w + ' × ' + sel.h + ' → ' + p.ow + ' × ' + p.oh + ' px' + (dpiFor() ? ' (' + (p.ow / dpiFor() * UNIT[S.unit]).toFixed(S.unit === 'mm' ? 0 : 1) + ' × ' + (p.oh / dpiFor() * UNIT[S.unit]).toFixed(S.unit === 'mm' ? 0 : 1) + ' ' + S.unit + ' at ' + S.dpi + ' DPI)' : '') + (p.up ? '. Enlarging adds no detail, so it will look softer; for real enlargement use the AI Image Upscaler.' : '.');
    }

    /* ---------------- Controls ---------------- */
    function invalidate() { items.forEach(function (it) { it.res = null; if (it.state !== 'error') it.state = 'ready'; }); refresh(); }
    panel.querySelectorAll('#irsMode button').forEach(function (b) {
      b.onclick = function () {
        S.mode = b.dataset.m; $('#irsPreset').value = '';
        if (S.mode === 'long') S.side = parseInt($('#irsLong').value, 10) || 1920;
        if (S.mode === 'short') S.side = parseInt($('#irsShort').value, 10) || 1080;
        invalidate();
      };
    });
    $('#irsW').addEventListener('input', function () { S.w = this.value; $('#irsPreset').value = ''; invalidate(); });
    $('#irsH').addEventListener('input', function () { S.h = this.value; $('#irsPreset').value = ''; invalidate(); });
    $('#irsPctR').oninput = function () { S.pct = +this.value; $('#irsPctV').textContent = this.value + '%'; invalidate(); };
    $('#irsPctChips').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; S.pct = +b.dataset.v; $('#irsPctR').value = S.pct; $('#irsPctV').textContent = S.pct + '%'; invalidate(); });
    $('#irsLong').addEventListener('input', function () { if (S.mode === 'long') { S.side = parseInt(this.value, 10) || 0; invalidate(); } });
    $('#irsShort').addEventListener('input', function () { if (S.mode === 'short') { S.side = parseInt(this.value, 10) || 0; invalidate(); } });
    panel.querySelectorAll('.irs-chips[data-for]').forEach(function (c) { c.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; var inp = $('#' + c.dataset.for); inp.value = b.dataset.v; S.side = +b.dataset.v; invalidate(); }); });
    ['#irsPw', '#irsPh'].forEach(function (id) { $(id).addEventListener('input', function () { S.pw = $('#irsPw').value; S.ph = $('#irsPh').value; $('#irsPreset').value = ''; invalidate(); }); });
    $('#irsUnit').onchange = function () {
      /* keep the physical size when switching units */
      var k = UNIT[this.value] / UNIT[S.unit], r = function (v) { return v ? String(Math.round(parseFloat(v) * k * 1000) / 1000) : ''; };
      S.pw = r(S.pw); S.ph = r(S.ph); $('#irsPw').value = S.pw; $('#irsPh').value = S.ph; S.unit = this.value; invalidate();
    };
    $('#irsDpi').onchange = function () { S.dpi = +this.value; invalidate(); };
    $('#irsFit').onchange = function () { S.fit = this.value; invalidate(); };
    $('#irsFocus').onchange = function () { S.focus = this.value; invalidate(); };
    $('#irsPad').oninput = function () { S.bg = this.value; paintPreview(); }; $('#irsPad').onchange = invalidate;
    $('#irsPadClear').onchange = function () { S.padClear = this.checked; invalidate(); };
    $('#irsNoUp').onchange = function () { S.noUp = this.checked; invalidate(); };
    $('#irsOrient').onchange = function () { S.orient = this.checked; invalidate(); };
    $('#irsFmt').onchange = function () { S.fmt = this.value; invalidate(); };
    $('#irsMethod').onchange = function () { S.method = this.value; invalidate(); };
    $('#irsQ').oninput = function () { $('#irsQv').textContent = this.value; }; $('#irsQ').onchange = function () { S.q = +this.value; invalidate(); };
    $('#irsPreset').onchange = function () {
      if (!this.value) return;
      var ix = this.value.split(':'), p = PRESETS[+ix[0]][1][+ix[1]], keep = this.value;
      if (p[3]) { S.mode = 'print'; S.unit = p[3]; S.dpi = p[4]; S.pw = String(p[1]); S.ph = String(p[2]); $('#irsUnit').value = S.unit; $('#irsDpi').value = S.dpi; $('#irsPw').value = S.pw; $('#irsPh').value = S.ph; S.fit = 'cover'; }
      else { S.mode = 'px'; S.w = String(p[1]); S.h = p[2] ? String(p[2]) : ''; $('#irsW').value = S.w; $('#irsH').value = S.h; S.fit = 'cover'; }
      $('#irsFit').value = S.fit; invalidate(); this.value = keep;
    };
    window.addEventListener('resize', function () { if (sel) paintPreview(); });

    /* ---------------- Resize ---------------- */
    function render(it, p) {
      var f = outFmt(it), out = canvas(p.ow, p.oh), x = out.getContext('2d');
      var pad = p.dx || p.dy || p.dw !== p.ow || p.dh !== p.oh;
      if (f === 'jpg') { x.fillStyle = pad ? S.bg : '#ffffff'; x.fillRect(0, 0, p.ow, p.oh); }
      else if (pad && !S.padClear) { x.fillStyle = S.bg; x.fillRect(0, 0, p.ow, p.oh); }
      var exact = p.sx === 0 && p.sy === 0 && p.sw === it.w && p.sh === it.h && p.dw === it.w && p.dh === it.h;
      if (exact) { x.drawImage(it.bmp, p.dx, p.dy); return Promise.resolve(out); }
      if (S.method === 'best' && it.w * it.h <= 60e6) {
        /* source pixels, then Lanczos in the worker */
        var sc = canvas(it.w, it.h), sx = sc.getContext('2d'); sx.drawImage(it.bmp, 0, 0);
        var buf = sx.getImageData(0, 0, it.w, it.h).data.buffer;
        return lanczos({ buf: buf, w: it.w, h: it.h, sx: p.sx, sy: p.sy, sw: p.sw, sh: p.sh, dw: p.dw, dh: p.dh }).then(function (px) {
          var t = canvas(p.dw, p.dh); t.getContext('2d').putImageData(new ImageData(px, p.dw, p.dh), 0, 0);
          x.drawImage(t, p.dx, p.dy); return out;
        });
      }
      /* fast: browser scaling, halving first when shrinking a lot */
      var cur = it.bmp, cx = p.sx, cy = p.sy, cw = p.sw, ch = p.sh;
      while (cw / 2 >= p.dw && ch / 2 >= p.dh) {
        var n = canvas(cw / 2, ch / 2), nx = n.getContext('2d'); nx.imageSmoothingQuality = 'high'; nx.drawImage(cur, cx, cy, cw, ch, 0, 0, n.width, n.height);
        cur = n; cx = 0; cy = 0; cw = n.width; ch = n.height;
      }
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur, cx, cy, cw, ch, p.dx, p.dy, p.dw, p.dh);
      return Promise.resolve(out);
    }
    function outName(it, p, f) { return it.name.replace(/\.[^.]+$/, '') + '-' + p.ow + 'x' + p.oh + '.' + FMT[f][2]; }
    $('#irsGo').onclick = function () {
      if (running || !items.length) return;
      var bad = items.map(plan).filter(function (p) { return !p || p.err; });
      if (bad.length) { status(bad[0] ? bad[0].err : 'Enter a width, a height or another size first.', 1); return; }
      running = true; cancel = false; var t0 = Date.now(), n = 0; renderList();
      var queue = items.slice();
      (function next() {
        var it = queue.shift();
        if (!it || cancel) {
          running = false; renderList();
          var done = items.filter(function (x) { return x.res; });
          if (cancel) status('Stopped after ' + done.length + ' of ' + items.length + ' images.');
          else {
            var a = 0, b = 0; done.forEach(function (x) { a += x.file.size; b += x.res.blob.size; });
            status('Done: ' + done.length + (done.length === 1 ? ' image' : ' images') + ' resized in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s. ' + env.fmtBytes(a) + ' → ' + env.fmtBytes(b) + '.' + (done.length === 1 ? '' : ' Download them one by one or all as a ZIP.'));
            if (done.length === 1) env.download(done[0].res.blob, done[0].res.name);
            if (window._ga) window._ga('image_resize_done', { count: done.length, mode: S.mode, fit: S.fit, method: S.method });
          }
          return;
        }
        var p = plan(it), f = outFmt(it); n++;
        it.state = 'work'; renderList();
        status('Resizing ' + n + ' of ' + items.length + ': ' + it.name + '…');
        render(it, p).then(function (c) {
          return toBlob(c, FMT[f][0], f === 'png' ? undefined : S.q / 100).then(function (b) {
            var dpi = dpiFor();
            if (!dpi || f === 'webp') return b;
            return b.arrayBuffer().then(function (ab) { return new Blob([withDpi(new Uint8Array(ab), FMT[f][0], dpi)], { type: FMT[f][0] }); });
          });
        }).then(function (b) { it.res = { blob: b, name: outName(it, p, f) }; it.state = 'done'; })
          .catch(function (e) { it.state = 'error'; it.error = (e && e.message) || 'Could not resize this image.'; })
          .then(function () { renderList(); setTimeout(next, 0); });
      })();
    };
    $('#irsCancel').onclick = function () { cancel = true; };
    $('#irsZip').onclick = function () {
      var done = items.filter(function (it) { return it.res; }); if (!done.length) return;
      if (done.length === 1) { env.download(done[0].res.blob, done[0].res.name); return; }
      var used = {};
      Promise.all(done.map(function (it) { return it.res.blob.arrayBuffer().then(function (b) {
        var nm = it.res.name, base = nm.replace(/(\.[^.]+)$/, ''), ext = (nm.match(/\.[^.]+$/) || [''])[0], k = 2;
        while (used[nm.toLowerCase()]) nm = base + '-' + (k++) + ext; used[nm.toLowerCase()] = 1;
        return { name: nm, bytes: new Uint8Array(b) }; }); }))
        .then(function (fs) { env.download(zip(fs), 'resized-images.zip'); })
        .catch(function () { status('The ZIP file could not be made. Download the images one by one.', 1); });
    };

    /* test hooks */
    panel.__irsApi = { items: items, S: S, add: add, plan: plan, render: render, refresh: refresh, lanczosJob: lanczosJob, presets: PRESETS, outFmt: outFmt };
  };
})();
