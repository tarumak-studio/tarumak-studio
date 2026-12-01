/* compressor-engine.js — Image Compressor (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['image-compressor'] in image-tools.js.
 * Everything runs in the browser; images are never uploaded.
 *
 * Smart mode. For JPG and WebP the tool searches for the LOWEST quality whose
 * result still looks like the original: each candidate is decoded again and
 * compared with the original using SSIM (structural similarity) on a
 * screen-sized copy, and the search stops at the chosen similarity level.
 * So a simple picture gets a low quality and a detailed one a higher one,
 * instead of one fixed number for every file.
 *
 * PNG. Re-saving a PNG with the browser rarely makes it smaller. Like
 * TinyPNG, the tool reduces the image to a palette of at most 256 colours
 * (median cut + k-means refinement, gentle dithering) and writes an indexed
 * PNG itself (deflate via CompressionStream). Images with 256 colours or
 * fewer are converted losslessly. Smart mode picks the fewest colours that
 * pass the same similarity check.
 *
 * A result is never larger than the original: if nothing helps, the
 * original file is kept and marked "already optimised".
 */
(function () {
  'use strict';

  var MAX_FILES = 200, MAX_FILE = 100 * 1048576, MAX_PIXELS = 120e6, CMP_SIDE = 1000;
  /* [similarity target, lowest JPG/WebP quality allowed]. The quality floor
     protects fine texture (skin, hair, foliage), which a similarity score on
     a screen-sized copy cannot see; the score raises the quality for images
     where artefacts show (text, graphics, smooth gradients). */
  var LEVELS = { best: [0.993, 0.85, 'Best quality'], balanced: [0.985, 0.72, 'Balanced'], small: [0.972, 0.55, 'Smallest file'] };
  var FMT = { jpg: ['image/jpeg', 'JPG', 'jpg'], webp: ['image/webp', 'WebP', 'webp'], png: ['image/png', 'PNG', 'png'], avif: ['image/avif', 'AVIF', 'avif'] };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function toBlob(c, type, q) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('The browser could not encode this image.')); }, type, q); }); }
  function canEncode(type) { try { return canvas(2, 2).toDataURL(type).indexOf('data:' + type) === 0; } catch (e) { return false; } }
  /* yield to the page between steps; a MessageChannel is not slowed down
     like setTimeout when the tab is in the background */
  var tickQ = [], tickCh = typeof MessageChannel !== 'undefined' ? new MessageChannel() : null;
  if (tickCh) tickCh.port1.onmessage = function () { var f = tickQ.shift(); if (f) f(); };
  function tick() { return new Promise(function (r) { if (tickCh) { tickQ.push(r); tickCh.port2.postMessage(0); } else setTimeout(r, 0); }); }
  function pct(a, b) { return Math.round((1 - b / a) * 100); }

  /* ---------- CRC32, ZIP (stored), PNG writer ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u, a, b, init) { var c = init === undefined ? 0xFFFFFFFF : init; for (var i = a; i < b; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return c; }
  function crcDone(c) { return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) { /* files: [{name, bytes:Uint8Array}] -> Blob */
    var parts = [], central = [], off = 0, d = new Date();
    var dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    files.forEach(function (f) {
      var name = new TextEncoder().encode(f.name), crc = crcDone(crc32(f.bytes, 0, f.bytes.length)), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, f.bytes.length, true); h.setUint32(22, f.bytes.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, f.bytes);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, f.bytes.length, true); c.setUint32(24, f.bytes.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(c.buffer, name);
      off += 30 + name.length + f.bytes.length;
    });
    var csize = central.reduce(function (s, p) { return s + (p.byteLength || p.length); }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
  }
  function deflate(u8) {
    var cs = new CompressionStream('deflate'), w = cs.writable.getWriter(); w.write(u8); w.close();
    return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function chunk(type, data) {
    var out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
    dv.setUint32(0, data.length); for (var i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i); out.set(data, 8);
    dv.setUint32(8 + data.length, crcDone(crc32(out, 4, 8 + data.length))); return out;
  }
  /* indexed PNG: idx Uint8Array (w*h), pal [[r,g,b,a]...] */
  function writePng(w, h, idx, pal) {
    var n = pal.length, bits = n <= 2 ? 1 : n <= 4 ? 2 : n <= 16 ? 4 : 8, per = 8 / bits, rowLen = Math.ceil(w / per);
    var raw = new Uint8Array((rowLen + 1) * h);
    for (var y = 0; y < h; y++) {
      var o = y * (rowLen + 1); raw[o] = 0;
      if (bits === 8) raw.set(idx.subarray(y * w, y * w + w), o + 1);
      else for (var x = 0; x < w; x++) { var v = idx[y * w + x], p = o + 1 + ((x / per) | 0), sh = 8 - bits * (x % per + 1); raw[p] |= v << sh; }
    }
    return deflate(raw).then(function (z) {
      var ihdr = new Uint8Array(13), dv = new DataView(ihdr.buffer); dv.setUint32(0, w); dv.setUint32(4, h); ihdr[8] = bits; ihdr[9] = 3;
      var plte = new Uint8Array(n * 3), trns = [], lastA = -1;
      pal.forEach(function (c, i) { plte[i * 3] = c[0]; plte[i * 3 + 1] = c[1]; plte[i * 3 + 2] = c[2]; if (c[3] < 255) lastA = i; });
      for (var i = 0; i <= lastA; i++) trns.push(pal[i][3]);
      var parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte)];
      if (trns.length) parts.push(chunk('tRNS', new Uint8Array(trns)));
      parts.push(chunk('IDAT', z), chunk('IEND', new Uint8Array(0)));
      return new Blob(parts, { type: 'image/png' });
    });
  }

  /* ---------- Colour quantisation ---------- */
  function uniqueColors(d, limit) {
    var map = new Map(), list = [];
    for (var i = 0; i < d.length; i += 4) {
      var key = (d[i + 3] === 0 ? 0 : ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0);
      if (!map.has(key)) { if (list.length >= limit) return null; map.set(key, list.length); list.push(d[i + 3] === 0 ? [0, 0, 0, 0] : [d[i], d[i + 1], d[i + 2], d[i + 3]]); }
    }
    return { map: map, list: list };
  }
  function samplePixels(d, max) {
    var n = d.length / 4, step = Math.max(1, Math.floor(n / max)), out = [];
    for (var i = 0; i < n; i += step) { var k = i * 4; out.push([d[k], d[k + 1], d[k + 2], d[k + 3]]); }
    return out;
  }
  function medianCut(px, n) {
    var boxes = [px];
    while (boxes.length < n) {
      var bi = -1, best = -1, ch = 0;
      boxes.forEach(function (b, i) {
        if (b.length < 2) return;
        var mn = [255, 255, 255, 255], mx = [0, 0, 0, 0];
        b.forEach(function (p) { for (var c = 0; c < 4; c++) { if (p[c] < mn[c]) mn[c] = p[c]; if (p[c] > mx[c]) mx[c] = p[c]; } });
        var wts = [1, 1.2, 0.8, 1.5];
        for (var c = 0; c < 4; c++) { var r = (mx[c] - mn[c]) * wts[c] * Math.sqrt(b.length); if (r > best) { best = r; bi = i; ch = c; } }
      });
      if (bi < 0 || best <= 0) break;
      var box = boxes[bi]; box.sort(function (a, b) { return a[ch] - b[ch]; });
      var m = box.length >> 1; boxes.splice(bi, 1, box.slice(0, m), box.slice(m));
    }
    return boxes.map(function (b) { var s = [0, 0, 0, 0]; b.forEach(function (p) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3] += p[3]; }); return s.map(function (v) { return Math.round(v / b.length); }); });
  }
  function nearest(pal, r, g, b, a) {
    var bi = 0, bd = 1e12;
    for (var i = 0; i < pal.length; i++) { var p = pal[i], dr = p[0] - r, dg = p[1] - g, db = p[2] - b, da = p[3] - a, dd = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11 + da * da; if (dd < bd) { bd = dd; bi = i; } }
    return bi;
  }
  function kmeans(px, pal, iters) {
    for (var it = 0; it < iters; it++) {
      var acc = pal.map(function () { return [0, 0, 0, 0, 0]; });
      for (var i = 0; i < px.length; i++) { var p = px[i], k = nearest(pal, p[0], p[1], p[2], p[3]), a = acc[k]; a[0] += p[0]; a[1] += p[1]; a[2] += p[2]; a[3] += p[3]; a[4]++; }
      pal = pal.map(function (c, i) { var a = acc[i]; return a[4] ? [Math.round(a[0] / a[4]), Math.round(a[1] / a[4]), Math.round(a[2] / a[4]), Math.round(a[3] / a[4])] : c; });
    }
    return pal;
  }
  /* map with Floyd–Steinberg dithering (strength 0.75) and a lookup cache */
  function remap(d, w, h, pal, dither) {
    var idx = new Uint8Array(w * h), cache = new Int16Array(1 << 20).fill(-1), err = dither ? new Float32Array((w + 2) * 2 * 4) : null, S = 0.75;
    for (var y = 0; y < h; y++) {
      var cur = (y & 1) * (w + 2) * 4, nxt = ((y + 1) & 1) * (w + 2) * 4;
      if (dither) for (var z = 0; z < (w + 2) * 4; z++) err[nxt + z] = 0;
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3];
        if (dither && a > 0) { var e = cur + (x + 1) * 4; r = Math.max(0, Math.min(255, r + err[e])); g = Math.max(0, Math.min(255, g + err[e + 1])); b = Math.max(0, Math.min(255, b + err[e + 2])); }
        var key = ((r >> 3) << 15) | ((g >> 3) << 10) | ((b >> 3) << 5) | (a >> 3);
        var k = cache[key]; if (k < 0) { k = nearest(pal, r, g, b, a); cache[key] = k; }
        idx[y * w + x] = k;
        if (dither && a > 0) {
          var p = pal[k], er = (r - p[0]) * S, eg = (g - p[1]) * S, eb = (b - p[2]) * S, q;
          q = cur + (x + 2) * 4; err[q] += er * 7 / 16; err[q + 1] += eg * 7 / 16; err[q + 2] += eb * 7 / 16;
          q = nxt + x * 4; err[q] += er * 3 / 16; err[q + 1] += eg * 3 / 16; err[q + 2] += eb * 3 / 16;
          q = nxt + (x + 1) * 4; err[q] += er * 5 / 16; err[q + 1] += eg * 5 / 16; err[q + 2] += eb * 5 / 16;
          q = nxt + (x + 2) * 4; err[q] += er / 16; err[q + 1] += eg / 16; err[q + 2] += eb / 16;
        }
      }
    }
    return idx;
  }
  function paletteImage(w, h, idx, pal) {
    var im = new ImageData(w, h), o = im.data;
    for (var i = 0; i < idx.length; i++) { var p = pal[idx[i]]; o[i * 4] = p[0]; o[i * 4 + 1] = p[1]; o[i * 4 + 2] = p[2]; o[i * 4 + 3] = p[3]; }
    return im;
  }

  /* ---------- Similarity (SSIM on luma, screen-sized copy) ---------- */
  function lumaOver(d, bg) {
    var n = d.length / 4, L = new Float32Array(n);
    for (var i = 0; i < n; i++) { var a = d[i * 4 + 3] / 255, r = d[i * 4] * a + bg * (1 - a), g = d[i * 4 + 1] * a + bg * (1 - a), b = d[i * 4 + 2] * a + bg * (1 - a); L[i] = 0.299 * r + 0.587 * g + 0.114 * b; }
    return L;
  }
  function ssim(A, B, w, h) {
    var C1 = 6.5025, C2 = 58.5225, win = 8, step = 4, sum = 0, cnt = 0;
    for (var y = 0; y + win <= h; y += step) for (var x = 0; x + win <= w; x += step) {
      var ma = 0, mb = 0, va = 0, vb = 0, cv = 0, n = win * win, i, j, k;
      for (j = 0; j < win; j++) for (i = 0; i < win; i++) { k = (y + j) * w + x + i; ma += A[k]; mb += B[k]; }
      ma /= n; mb /= n;
      for (j = 0; j < win; j++) for (i = 0; i < win; i++) { k = (y + j) * w + x + i; var da = A[k] - ma, db = B[k] - mb; va += da * da; vb += db * db; cv += da * db; }
      va /= n - 1; vb /= n - 1; cv /= n - 1;
      sum += ((2 * ma * mb + C1) * (2 * cv + C2)) / ((ma * ma + mb * mb + C1) * (va + vb + C2)); cnt++;
    }
    return cnt ? sum / cnt : 1;
  }
  function small(src, w, h) { /* screen-sized RGBA copy */
    var s = Math.min(1, CMP_SIDE / Math.max(w, h)), c = canvas(w * s, h * s), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    return { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
  }
  function simPair(A, B, w, h, alpha) {
    var s1 = ssim(lumaOver(A, 255), lumaOver(B, 255), w, h);
    return alpha ? Math.min(s1, ssim(lumaOver(A, 0), lumaOver(B, 0), w, h)) : s1;
  }
  /* Reference = a screen-sized copy (overall look) plus full-resolution
     tiles from the centre and the two most detailed areas (fine texture,
     which a downscaled copy hides). The score is the worst of them. */
  function makeRef(c, w, h, alpha) {
    var sm = small(c, w, h), T = Math.min(384, w, h), tiles = [], cand = [];
    if (w > sm.w || h > sm.h) {
      var L = lumaOver(sm.d, 255), f = sm.w / w;
      for (var gy = 0; gy < 4; gy++) for (var gx = 0; gx < 4; gx++) {
        var tx = Math.round((w - T) * gx / 3), ty = Math.round((h - T) * gy / 3), x0 = Math.floor(tx * f), y0 = Math.floor(ty * f), x1 = Math.min(sm.w, Math.ceil((tx + T) * f)), y1 = Math.min(sm.h, Math.ceil((ty + T) * f));
        var m = 0, v = 0, n = 0, x, y; for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) { m += L[y * sm.w + x]; n++; } m /= n || 1;
        for (y = y0; y < y1; y++) for (x = x0; x < x1; x++) { var d = L[y * sm.w + x] - m; v += d * d; }
        cand.push({ x: tx, y: ty, v: v / (n || 1) });
      }
      cand.sort(function (a, b) { return b.v - a.v; });
      var pick = [{ x: Math.round((w - T) / 2), y: Math.round((h - T) / 2) }, cand[0], cand[1]];
      var cx = c.getContext('2d');
      pick.forEach(function (p) { tiles.push({ x: p.x, y: p.y, d: cx.getImageData(p.x, p.y, T, T).data }); });
    }
    return { sm: sm, T: T, tiles: tiles, alpha: alpha };
  }
  function measure(ref, img) {
    var c = canvas(ref.sm.w, ref.sm.h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, ref.sm.w, ref.sm.h);
    var s = simPair(ref.sm.d, x.getImageData(0, 0, ref.sm.w, ref.sm.h).data, ref.sm.w, ref.sm.h, ref.alpha);
    if (ref.tiles.length) {
      var t = canvas(ref.T, ref.T), tx = t.getContext('2d');
      ref.tiles.forEach(function (p) { tx.clearRect(0, 0, ref.T, ref.T); tx.drawImage(img, p.x, p.y, ref.T, ref.T, 0, 0, ref.T, ref.T); s = Math.min(s, simPair(p.d, tx.getImageData(0, 0, ref.T, ref.T).data, ref.T, ref.T, ref.alpha)); });
    }
    return s;
  }
  function measureBlob(ref, blob) { return createImageBitmap(blob).then(function (b) { var s = measure(ref, b); if (b.close) b.close(); return s; }); }

  window.TarumakCompressor = function (panel, env) {
    var S = { mode: 'smart', level: 'balanced', q: 75, colors: 'auto', fmt: 'keep', resize: 0, bg: '#ffffff' };
    var items = [], running = false, cancel = false, dirty = false, cmpItem = null, uid = 0;
    var canWebp = canEncode('image/webp'), canAvif = canEncode('image/avif'), canDeflate = typeof CompressionStream !== 'undefined';
    panel.__icp = { items: items, S: S };

    panel.innerHTML =
      '<div class="icp">' +
      '<div class="drop" id="icpDrop" tabindex="0" role="button" aria-label="Drop images here or click to choose them">' +
        '<input type="file" id="icpFile" accept="image/jpeg,image/png,image/webp,image/avif,image/bmp" multiple hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop images here or click to choose them</h3>' +
        '<p>Up to 200 images at once. Compression starts right away and you can change the settings afterwards.</p>' +
        '<p class="d-trust">Runs in your browser. Your images are not uploaded.</p>' +
        '<div class="formats"><span class="chip">JPG</span><span class="chip">PNG</span><span class="chip">WebP</span><span class="chip">AVIF</span><span class="chip">BMP</span></div></div>' +
      '<div class="icp-settings">' +
        '<div class="pnw-f"><b>Compression</b><div class="seg icp-seg" id="icpMode" role="group" aria-label="Compression mode"><button type="button" data-m="smart" class="active" aria-pressed="true">Smart (recommended)</button><button type="button" data-m="manual" aria-pressed="false">Manual quality</button></div></div>' +
        '<div class="pnw-f" id="icpSmart"><b>Goal</b><div class="seg icp-seg" id="icpLevel" role="group" aria-label="Smart compression goal">' +
          '<button type="button" data-l="best" aria-pressed="false">Best quality</button><button type="button" data-l="balanced" class="active" aria-pressed="true">Balanced</button><button type="button" data-l="small" aria-pressed="false">Smallest file</button></div>' +
          '<p class="icp-note" id="icpLevelNote"></p></div>' +
        '<div class="icp-manual" id="icpManual" hidden>' +
          '<label class="ppm-sl"><span>JPG / WebP quality <output id="icpQv">75</output></span><input type="range" id="icpQ" min="10" max="100" value="75"></label>' +
          '<label class="pnw-f"><span>PNG colours</span><select id="icpColors"><option value="auto">Automatic</option><option value="256">256</option><option value="128">128</option><option value="64">64</option><option value="32">32</option><option value="16">16</option><option value="lossless">Lossless only</option></select></label></div>' +
        '<div class="icp-row">' +
          '<label class="pnw-f"><b>Output format</b><select id="icpFmt"><option value="keep">Same as original</option><option value="jpg">JPG</option><option value="webp">WebP</option><option value="png">PNG</option><option value="avif">AVIF</option></select></label>' +
          '<label class="pnw-f"><b>Resize</b><select id="icpResize"><option value="0">Keep dimensions</option><option value="3840">Longest side 3840 px (4K)</option><option value="2560">Longest side 2560 px</option><option value="1920">Longest side 1920 px (Full HD)</option><option value="1280">Longest side 1280 px</option><option value="1080">Longest side 1080 px</option><option value="800">Longest side 800 px</option><option value="c">Custom…</option></select></label>' +
          '<label class="pnw-f" id="icpResizeCBox" hidden><span>Longest side (px)</span><input type="number" id="icpResizeC" min="16" max="16384" value="1600"></label>' +
          '<label class="pnw-f" id="icpBgBox" hidden><span>Fill for transparency (JPG)</span><input type="color" id="icpBg" value="#ffffff"></label>' +
        '</div>' +
        '<p class="icp-note">Need a file under an exact size, such as 50 KB? Use <a href="/compress-image-to-exact-kb">Compress Image to Exact KB</a>.</p>' +
      '</div>' +
      '<div class="status" id="icpSt" role="status"></div>' +
      '<div class="icp-actions" id="icpActions" hidden>' +
        '<button class="btn btn-primary" type="button" id="icpZip">Download all (ZIP)</button>' +
        '<button class="btn btn-ghost" type="button" id="icpRerun" hidden>Compress again with new settings</button>' +
        '<button class="btn btn-ghost" type="button" id="icpCancel" hidden>Stop</button>' +
        '<button class="btn btn-ghost" type="button" id="icpAdd">Add images</button>' +
        '<button class="btn btn-ghost" type="button" id="icpClear">Clear all</button>' +
      '</div>' +
      '<ul class="icp-list" id="icpList" aria-label="Images"></ul>' +
      '<section class="icp-cmp" id="icpCmp" hidden aria-label="Before and after comparison">' +
        '<div class="icp-cmphead"><b id="icpCmpName"></b><span class="icp-sp"></span>' +
          '<div class="seg icp-seg" id="icpZoom" role="group" aria-label="Zoom"><button type="button" data-z="fit" class="active" aria-pressed="true">Fit</button><button type="button" data-z="1" aria-pressed="false">100%</button><button type="button" data-z="2" aria-pressed="false">200%</button></div>' +
          '<button class="sgp-ib" type="button" id="icpCmpClose" aria-label="Close comparison">&times;</button></div>' +
        '<div class="icp-cmpview" id="icpView"><div class="icp-cmpinner" id="icpInner"><img id="icpBefore" alt="Original"><img id="icpAfter" alt="Compressed"><div class="icp-divider" id="icpDiv"></div>' +
          '<span class="icp-lab icp-lab-l">Original</span><span class="icp-lab icp-lab-r">Compressed</span></div></div>' +
        '<label class="ppm-sl"><span>Drag to compare <output id="icpCmpMeta"></output></span><input type="range" id="icpSplit" min="0" max="100" value="50" aria-label="Comparison divider position"></label>' +
      '</section>' +
      '</div>';

    var $ = function (s) { return panel.querySelector(s); };
    var st = $('#icpSt'), list = $('#icpList');
    function status(m, err) { if (!m) { st.className = 'status'; st.textContent = ''; return; } st.className = 'status show' + (err ? ' err' : ''); st.textContent = m; }
    if (!canWebp) { var o1 = $('#icpFmt option[value=webp]'); o1.disabled = true; o1.textContent = 'WebP (not supported by this browser)'; }
    if (!canAvif) { var o2 = $('#icpFmt option[value=avif]'); o2.disabled = true; o2.textContent = 'AVIF (this browser cannot create it)'; }
    function levelNote() { $('#icpLevelNote').textContent = { best: 'Keeps at least 99.3% similarity. Larger files, differences practically invisible.', balanced: 'Keeps at least 98.5% similarity. Usually invisible at normal viewing size, much smaller files.', small: 'Keeps at least 97.2% similarity. Smallest files; fine detail may soften when zoomed in.' }[S.level]; }
    levelNote();

    /* ---------------- Settings ---------------- */
    function changed() { if (items.some(function (it) { return it.state === 'done' || it.state === 'kept'; })) { dirty = true; $('#icpRerun').hidden = running; } syncUi(); }
    function seg(id, attr, key) {
      panel.querySelectorAll(id + ' button').forEach(function (b) {
        b.onclick = function () {
          S[key] = b.dataset[attr];
          panel.querySelectorAll(id + ' button').forEach(function (o) { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
          if (key === 'level') levelNote();
          changed();
        };
      });
    }
    seg('#icpMode', 'm', 'mode'); seg('#icpLevel', 'l', 'level');
    function syncUi() {
      $('#icpSmart').hidden = S.mode !== 'smart'; $('#icpManual').hidden = S.mode !== 'manual';
      $('#icpResizeCBox').hidden = $('#icpResize').value !== 'c';
      $('#icpBgBox').hidden = S.fmt !== 'jpg';
    }
    $('#icpQ').oninput = function () { $('#icpQv').textContent = this.value; };
    $('#icpQ').onchange = function () { S.q = +this.value; changed(); };
    $('#icpColors').onchange = function () { S.colors = this.value; changed(); };
    $('#icpFmt').onchange = function () { S.fmt = this.value; changed(); };
    $('#icpResize').onchange = function () { S.resize = this.value === 'c' ? (parseInt($('#icpResizeC').value, 10) || 1600) : +this.value; changed(); };
    $('#icpResizeC').onchange = function () { var v = parseInt(this.value, 10); if (!(v >= 16 && v <= 16384)) { v = 1600; this.value = v; } S.resize = v; changed(); };
    $('#icpBg').oninput = function () { S.bg = this.value; }; $('#icpBg').onchange = function () { changed(); };
    syncUi();

    /* ---------------- Files ---------------- */
    function add(files) {
      var fs = [].slice.call(files || []), skipped = [];
      fs.forEach(function (f) {
        if (items.length >= MAX_FILES) { skipped.push(f.name + ' (limit of 200 images)'); return; }
        if (/heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name)) { skipped.push(f.name + ' (HEIC: convert it with HEIC to JPG first)'); return; }
        if (/gif/i.test(f.type)) { skipped.push(f.name + ' (GIF: use the GIF Compressor)'); return; }
        if (f.type && !/^image\//.test(f.type)) { skipped.push(f.name + ' (not an image)'); return; }
        if (f.size > MAX_FILE) { skipped.push(f.name + ' (over 100 MB)'); return; }
        items.push({ id: ++uid, file: f, name: f.name, state: 'queued' });
      });
      if (!items.length) { status(skipped.length ? 'Nothing to compress: ' + skipped.join('; ') + '.' : 'Choose JPG, PNG, WebP, AVIF or BMP images.', 1); return; }
      $('#icpActions').hidden = false; $('#icpDrop').classList.add('icp-drop-small');
      if (skipped.length) status('Skipped: ' + skipped.join('; ') + '.', 1);
      renderList(); run(false);
    }
    env.dropzone($('#icpDrop'), $('#icpFile'), add);
    $('#icpAdd').onclick = function () { $('#icpFile').value = ''; $('#icpFile').click(); };
    $('#icpClear').onclick = function () {
      cancel = true; items.forEach(release); items.length = 0; renderList(); closeCmp();
      $('#icpActions').hidden = true; $('#icpDrop').classList.remove('icp-drop-small'); $('#icpFile').value = ''; status('');
    };
    document.addEventListener('paste', function (e) {
      if (!document.body.contains(panel)) return;
      var fs = [].slice.call((e.clipboardData && e.clipboardData.items) || []).filter(function (i) { return i.kind === 'file' && /^image\//.test(i.type); }).map(function (i) { var f = i.getAsFile(); try { return new File([f], 'pasted-image.' + (f.type.split('/')[1] || 'png'), { type: f.type }); } catch (er) { return f; } });
      if (fs.length) { e.preventDefault(); add(fs); }
    });
    function release(it) { if (it.url) URL.revokeObjectURL(it.url); if (it.ourl) URL.revokeObjectURL(it.ourl); it.url = it.ourl = null; }

    /* ---------------- List ---------------- */
    function renderList() {
      list.innerHTML = items.map(function (it) { return '<li class="icp-item icp-' + it.state + '" data-id="' + it.id + '">' + rowHtml(it) + '</li>'; }).join('');
      summary();
    }
    function paintRow(it) { var li = list.querySelector('[data-id="' + it.id + '"]'); if (li) { li.className = 'icp-item icp-' + it.state; li.innerHTML = rowHtml(it); } summary(); }
    function rowHtml(it) {
      var thumb = it.thumb ? '<img class="icp-thumb" src="' + it.thumb + '" alt="">' : '<span class="icp-thumb icp-ph"></span>';
      var info = '';
      if (it.state === 'queued') info = '<span class="icp-meta">' + env.fmtBytes(it.file.size) + ' · waiting</span>';
      else if (it.state === 'work') info = '<span class="icp-meta">' + env.fmtBytes(it.file.size) + ' · ' + esc(it.step || 'compressing…') + '</span>';
      else if (it.state === 'error') info = '<span class="icp-meta icp-errt">' + esc(it.error) + '</span>';
      else {
        var r = it.res, saved = it.file.size - r.blob.size;
        info = '<span class="icp-meta"><b>' + env.fmtBytes(it.file.size) + ' → ' + env.fmtBytes(r.blob.size) + '</b>' + (it.state === 'kept' ? ' · already optimised, original kept' : ' <span class="icp-save">' + (saved >= 0 ? '−' + pct(it.file.size, r.blob.size) + '%' : '+' + (-pct(it.file.size, r.blob.size)) + '%') + '</span>') + '</span>' +
          '<span class="icp-detail">' + esc(r.detail) + '</span>' +
          '<span class="icp-bar"><i style="width:' + Math.max(2, Math.min(100, Math.round(r.blob.size / it.file.size * 100))) + '%"></i></span>';
      }
      var btns = (it.state === 'done' || it.state === 'kept') ? (it.state === 'done' ? '<button class="btn btn-ghost icp-b" type="button" data-a="cmp">Compare</button>' : '') + '<button class="btn btn-primary icp-b" type="button" data-a="dl">Download</button>' : '';
      return thumb + '<div class="icp-info"><span class="icp-name" title="' + esc(it.name) + '">' + esc(it.res ? it.res.name : it.name) + '</span>' + info + '</div><div class="icp-btns">' + btns + '<button class="sgp-ib icp-x" type="button" data-a="rm" aria-label="Remove ' + esc(it.name) + '">&times;</button></div>';
    }
    list.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var id = +b.closest('li').dataset.id, it = items.filter(function (x) { return x.id === id; })[0]; if (!it) return;
      if (b.dataset.a === 'dl') { env.download(it.res.blob, it.res.name); }
      else if (b.dataset.a === 'cmp') openCmp(it);
      else if (b.dataset.a === 'rm') { if (it.state === 'work') { status('Wait for this image to finish, or press Stop.', 1); return; } release(it); items.splice(items.indexOf(it), 1); if (cmpItem === it) closeCmp(); renderList(); if (!items.length) $('#icpClear').click(); }
    });
    function summary() {
      var done = items.filter(function (it) { return it.state === 'done' || it.state === 'kept'; });
      $('#icpZip').disabled = !done.length || running;
      $('#icpZip').textContent = done.length > 1 ? 'Download all (' + done.length + ', ZIP)' : 'Download all (ZIP)';
      $('#icpCancel').hidden = !running;
      if (running) return;
      if (!done.length) return;
      var a = 0, b = 0; done.forEach(function (it) { a += it.file.size; b += it.res.blob.size; });
      var errs = items.filter(function (it) { return it.state === 'error'; }).length, kept = items.filter(function (it) { return it.state === 'kept'; }).length;
      status('Done: ' + done.length + ' ' + (done.length === 1 ? 'image' : 'images') + ', ' + env.fmtBytes(a) + ' → ' + env.fmtBytes(b) + (a > b ? ' (' + pct(a, b) + '% smaller, ' + env.fmtBytes(a - b) + ' saved)' : '') + '.' + (kept ? ' ' + kept + ' already optimised.' : '') + (errs ? ' ' + errs + ' could not be compressed.' : ''), false);
    }

    /* ---------------- Processing ---------------- */
    function run(all) {
      if (running) { if (all) { cancel = true; pendingAll = true; } return; }
      if (all) items.forEach(function (it) { it.state = 'queued'; it.res = null; it.error = null; });
      dirty = false; $('#icpRerun').hidden = true;
      var queue = items.filter(function (it) { return it.state === 'queued'; });
      if (!queue.length) { summary(); return; }
      running = true; cancel = false; renderList();
      var n = 0, t0 = Date.now();
      (function next() {
        var it = items.filter(function (x) { return x.state === 'queued'; })[0];
        if (!it || cancel) {
          running = false;
          items.forEach(function (x) { if (x.state === 'work') x.state = 'queued'; });
          renderList();
          if (cancel && !pendingAll) status('Stopped. ' + items.filter(function (x) { return x.state === 'queued'; }).length + ' images not compressed; press Compress again to continue.');
          if (pendingAll) { pendingAll = false; run(true); }
          else if (window._ga && n) window._ga('image_compress_done', { count: n, mode: S.mode, level: S.level, fmt: S.fmt, resize: S.resize ? 1 : 0, secs: Math.round((Date.now() - t0) / 1000) });
          if (cancel) { $('#icpRerun').hidden = false; $('#icpRerun').textContent = 'Compress again'; }
          return;
        }
        it.state = 'work'; it.step = 'opening…'; paintRow(it); n++;
        status('Compressing ' + (items.indexOf(it) + 1) + ' of ' + items.length + ': ' + it.name + '…');
        compress(it).then(function (res) {
          release(it); it.res = res; it.state = res.kept ? 'kept' : 'done';
        }).catch(function (e) { it.state = 'error'; it.error = (e && e.message) || 'Could not compress this image.'; })
          .then(function () { paintRow(it); return tick(); }).then(next);
      })();
    }
    var pendingAll = false;
    $('#icpRerun').onclick = function () { $('#icpRerun').textContent = 'Compress again with new settings'; run(true); };
    $('#icpCancel').onclick = function () { cancel = true; status('Stopping after the current image…'); };

    function decode(f) {
      var p = window.createImageBitmap ? createImageBitmap(f, { imageOrientation: 'from-image' }).catch(function () { return viaImg(f); }) : viaImg(f);
      return p;
    }
    function viaImg(f) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); var c = canvas(im.naturalWidth, im.naturalHeight); c.getContext('2d').drawImage(im, 0, 0); ok(c); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('This file could not be opened. It may be damaged or in a format this browser cannot read.')); };
        im.src = u;
      });
    }
    function srcKind(f) { var t = (f.type || '').toLowerCase(), e = (f.name.split('.').pop() || '').toLowerCase(); if (/jpe?g/.test(t) || /^jpe?g$/.test(e)) return 'jpg'; if (/png/.test(t) || e === 'png') return 'png'; if (/webp/.test(t) || e === 'webp') return 'webp'; if (/avif/.test(t) || e === 'avif') return 'avif'; return 'other'; }
    function outName(it, ext) { return it.name.replace(/\.[^.]+$/, '') + '-min.' + ext; }

    function compress(it) {
      var f = it.file, kind = srcKind(f), set = JSON.parse(JSON.stringify(S));
      return decode(f).then(function (bmp) {
        var w0 = bmp.width, h0 = bmp.height;
        if (w0 * h0 > MAX_PIXELS) throw new Error('Too large: ' + Math.round(w0 * h0 / 1e6) + ' megapixels (limit 120).');
        var prob = env.imgSizeProblem ? env.imgSizeProblem(w0, h0) : ''; if (prob) throw new Error(prob);
        /* resize (down only), in halving steps for a sharp result */
        var w = w0, h = h0, src = bmp;
        if (set.resize && Math.max(w0, h0) > set.resize) {
          var s = set.resize / Math.max(w0, h0); w = Math.max(1, Math.round(w0 * s)); h = Math.max(1, Math.round(h0 * s));
          var cur = bmp, cw = w0, ch = h0;
          while (cw / 2 >= w && ch / 2 >= h) { var t = canvas(cw / 2, ch / 2), tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(cur, 0, 0, t.width, t.height); cur = t; cw = t.width; ch = t.height; }
          var fin = canvas(w, h), fx = fin.getContext('2d'); fx.imageSmoothingQuality = 'high'; fx.drawImage(cur, 0, 0, w, h); src = fin;
        }
        var c = canvas(w, h), x = c.getContext('2d'); x.drawImage(src, 0, 0);
        if (bmp.close) bmp.close();
        var data = x.getImageData(0, 0, w, h).data, alpha = false;
        for (var i = 3; i < data.length; i += 4) if (data[i] < 255) { alpha = true; break; }
        /* thumbnail */
        var ts = Math.min(1, 96 / Math.max(w, h)), tc = canvas(w * ts, h * ts); tc.getContext('2d').drawImage(c, 0, 0, tc.width, tc.height); it.thumb = tc.toDataURL('image/png');
        var fmt = set.fmt === 'keep' ? (kind === 'jpg' ? 'jpg' : kind === 'webp' && canWebp ? 'webp' : kind === 'avif' && canAvif ? 'avif' : kind === 'png' ? 'png' : (alpha ? 'png' : 'jpg')) : set.fmt;
        if ((fmt === 'webp' && !canWebp) || (fmt === 'avif' && !canAvif)) fmt = alpha ? 'png' : 'jpg';
        if (fmt === 'jpg' && alpha) { var fl = canvas(w, h), flx = fl.getContext('2d'); flx.fillStyle = set.bg; flx.fillRect(0, 0, w, h); flx.drawImage(c, 0, 0); c = fl; }
        var ref = makeRef(c, w, h, alpha && fmt !== 'jpg');
        /* JPG output from a transparent image is compared with the filled image */
        it.step = 'finding the best quality…'; paintRow(it);
        var job = fmt === 'png' ? pngJob(c, w, h, ref, set, it) : lossyJob(c, fmt, ref, set, it);
        return job.then(function (r) {
          var sameFormat = set.fmt === 'keep' || set.fmt === kind, resized = w !== w0 || h !== h0;
          var res = { blob: r.blob, name: outName(it, FMT[fmt][2]), detail: '', w: w, h: h, fmt: fmt };
          var dims = resized ? w0 + ' × ' + h0 + ' → ' + w + ' × ' + h + ' px' : w + ' × ' + h + ' px';
          if (r.blob.size >= f.size && sameFormat && !resized) {
            res.blob = f; res.name = it.name; res.kept = true; res.fmt = kind;
            res.detail = dims + ' · compressing made it ' + env.fmtBytes(r.blob.size) + ', so the original is kept' + (r.photo ? '. This PNG is a photo: choose WebP or JPG as the output format to make it much smaller' : '');
          } else {
            res.detail = dims + ' · ' + FMT[fmt][1] + ' · ' + r.how + (r.sim ? ' · ' + (r.sim * 100).toFixed(1) + '% similar' : '') + (fmt === 'jpg' && alpha ? ' · transparency filled' : '') + (r.blob.size >= f.size ? ' · larger than the original in this format' : '');
          }
          return res;
        });
      });
    }
    function lossyJob(c, fmt, ref, set, it) {
      var type = FMT[fmt][0];
      if (set.mode === 'manual') {
        var q = set.q / 100;
        return toBlob(c, type, q).then(function (b) { return measureBlob(ref, b).then(function (sim) { return { blob: b, how: 'quality ' + set.q, sim: sim }; }); });
      }
      var target = LEVELS[set.level][0], floor = LEVELS[set.level][1], lo = floor, hi = 0.96, best = null, tries = 0, triedFloor = false;
      ref = { sm: ref.sm, T: ref.T, tiles: [], alpha: ref.alpha };
      function test(q) {
        return toBlob(c, type, q).then(function (b) { return measureBlob(ref, b).then(function (sim) { tries++; return { blob: b, q: q, sim: sim }; }); });
      }
      /* binary search on quality: lowest q that reaches the target */
      return test(hi).then(function (top) {
        best = top;
        if (top.sim < target) return top; /* even high quality cannot reach it (e.g. tiny image): keep the high one */
        var step = function () {
          if (!triedFloor) { /* try the floor first: most photos end there */
            triedFloor = true;
            return test(floor).then(function (r) { if (r.sim >= target) { best = r; return best; } lo = floor; return tick().then(step); });
          }
          if (hi - lo < 0.03 || tries >= 8) return best;
          var m = Math.round((lo + hi) / 2 * 100) / 100;
          it.step = 'testing quality ' + Math.round(m * 100) + '…'; paintRow(it);
          return test(m).then(function (r) { if (r.sim >= target) { hi = m; if (r.blob.size <= best.blob.size) best = r; } else lo = m; return tick().then(step); });
        };
        return step();
      }).then(function (r) { return { blob: r.blob, how: 'quality ' + Math.round(r.q * 100), sim: r.sim }; });
    }
    function pngJob(c, w, h, ref, set, it) {
      var x = c.getContext('2d'), d = x.getImageData(0, 0, w, h).data, target = LEVELS[set.level][0] - 0.004;
      var lossless = function () { return toBlob(c, 'image/png').then(function (b) { return { blob: b, how: 'lossless', sim: 1 }; }); };
      if (!canDeflate) return lossless();
      it.step = 'counting colours…'; paintRow(it);
      var u = uniqueColors(d, 256);
      if (u) { /* 256 colours or fewer: exact palette, no quality loss */
        var idx = new Uint8Array(w * h);
        for (var i = 0, p = 0; i < d.length; i += 4, p++) { var key = (d[i + 3] === 0 ? 0 : ((d[i] << 24) | (d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) >>> 0); idx[p] = u.map.get(key); }
        var pal = u.list.slice(), order = pal.map(function (_, i) { return i; }).sort(function (a, b) { return (pal[a][3] === 255) - (pal[b][3] === 255); }), inv = []; order.forEach(function (o, n) { inv[o] = n; });
        var pal2 = order.map(function (o) { return pal[o]; }); for (var j = 0; j < idx.length; j++) idx[j] = inv[idx[j]];
        return writePng(w, h, idx, pal2).then(function (b) { return lossless().then(function (l) { return l.blob.size < b.size ? l : { blob: b, how: u.list.length + ' colours, lossless', sim: 1 }; }); });
      }
      if (set.mode === 'manual' && set.colors === 'lossless') return lossless();
      var counts = set.mode === 'manual' && set.colors !== 'auto' ? [+set.colors] : [32, 64, 128, 256];
      it.step = 'building the colour palette…'; paintRow(it);
      var sample = samplePixels(d, 60000), base = kmeans(sample, medianCut(sample.slice(), 256), 2), found = null;
      function attempt(i) {
        if (i >= counts.length) return Promise.resolve(found);
        var n = counts[i];
        it.step = 'trying ' + n + ' colours…'; paintRow(it);
        return tick().then(function () {
          var pal = n === 256 ? base : kmeans(sample, medianCut(sample.slice(), n), 2);
          pal = pal.slice().sort(function (a, b) { return (a[3] === 255) - (b[3] === 255); });
          var idx = remap(d, w, h, pal, true), im = paletteImage(w, h, idx, pal), t = canvas(w, h); t.getContext('2d').putImageData(im, 0, 0);
          var sim = measure(ref, t);
          var ok = set.mode === 'manual' && set.colors !== 'auto' ? true : sim >= target;
          if (!ok) return attempt(i + 1);
          return writePng(w, h, idx, pal).then(function (b) { found = { blob: b, how: n + ' colours', sim: sim }; return found; });
        });
      }
      return attempt(0).then(function (r) {
        if (r) return r;
        /* no palette looks close enough (a photo): lossless, or suggest another format */
        return lossless().then(function (l) { l.how = 'lossless'; l.photo = true; return l; });
      });
    }

    /* ---------------- ZIP ---------------- */
    $('#icpZip').onclick = function () {
      var done = items.filter(function (it) { return it.state === 'done' || it.state === 'kept'; }); if (!done.length) return;
      if (done.length === 1) { env.download(done[0].res.blob, done[0].res.name); return; }
      status('Making the ZIP file…');
      var used = {};
      Promise.all(done.map(function (it) { return it.res.blob.arrayBuffer().then(function (b) {
        var n = it.res.name, base = n.replace(/(\.[^.]+)$/, ''), ext = (n.match(/\.[^.]+$/) || [''])[0], k = 2;
        while (used[n.toLowerCase()]) n = base + '-' + (k++) + ext; used[n.toLowerCase()] = 1;
        return { name: n, bytes: new Uint8Array(b) }; }); }))
        .then(function (fs) { env.download(zip(fs), 'compressed-images.zip'); summary(); })
        .catch(function () { status('The ZIP file could not be made. Download the images one by one.', 1); });
    };

    /* ---------------- Compare ---------------- */
    var zoom = 'fit';
    function openCmp(it) {
      cmpItem = it; release(it);
      it.ourl = URL.createObjectURL(it.file); it.url = URL.createObjectURL(it.res.blob);
      $('#icpBefore').src = it.ourl; $('#icpAfter').src = it.url;
      $('#icpCmpName').textContent = it.res.name;
      $('#icpCmpMeta').textContent = env.fmtBytes(it.file.size) + ' → ' + env.fmtBytes(it.res.blob.size);
      $('#icpCmp').hidden = false; setZoom(zoom); split();
      $('#icpCmp').scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function closeCmp() { if (cmpItem) release(cmpItem); cmpItem = null; $('#icpCmp').hidden = true; $('#icpBefore').removeAttribute('src'); $('#icpAfter').removeAttribute('src'); }
    $('#icpCmpClose').onclick = closeCmp;
    function split() { var v = +$('#icpSplit').value; $('#icpAfter').style.clipPath = 'inset(0 0 0 ' + v + '%)'; $('#icpDiv').style.left = v + '%'; }
    $('#icpSplit').oninput = split;
    function setZoom(z) {
      zoom = z; var inner = $('#icpInner'), r = cmpItem && cmpItem.res;
      panel.querySelectorAll('#icpZoom button').forEach(function (b) { var on = b.dataset.z === z; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (!r) return;
      if (z === 'fit') { inner.style.width = 'min(100%, calc(70vh * ' + (r.w / r.h).toFixed(4) + '))'; inner.style.height = ''; inner.style.aspectRatio = r.w + ' / ' + r.h; }
      else { inner.style.width = (r.w * +z / (window.devicePixelRatio || 1)) + 'px'; inner.style.aspectRatio = r.w + ' / ' + r.h; }
    }
    panel.querySelectorAll('#icpZoom button').forEach(function (b) { b.onclick = function () { setZoom(b.dataset.z); }; });
    /* drag the image itself to move the divider */
    var view = $('#icpView'), dragging = false;
    view.addEventListener('pointerdown', function (e) { if (zoom !== 'fit') return; dragging = true; moveSplit(e); });
    view.addEventListener('pointermove', function (e) { if (dragging) moveSplit(e); });
    window.addEventListener('pointerup', function () { dragging = false; });
    function moveSplit(e) { var r = $('#icpInner').getBoundingClientRect(); $('#icpSplit').value = Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)); split(); }

    /* test hooks */
    panel.__icpApi = { items: items, S: S, add: add, run: run, zip: zip, writePng: writePng, ssim: ssim, measure: measure, makeRef: makeRef, small: small, compress: compress };
  };
})();
