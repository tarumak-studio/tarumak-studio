/* pdf2word-engine.js — PDF to Word (DOCX) converter, Tarumak Studio
 *
 * Loaded only on /pdf-to-word by INIT['pdf-to-word'] in pdf-tools.js.
 * Everything runs in the browser; the PDF is never uploaded.
 *
 * How it works (no part of this is a picture of the page):
 *  1. PDF.js reads each page: text runs with position, size and font,
 *     drawn lines and rectangles (for table borders) and images, by
 *     walking the page's operator list with its transformation matrix.
 *  2. Layout analysis turns that into blocks: repeated top/bottom lines
 *     become Word headers/footers, two-column pages are detected by the
 *     empty gutter, bordered tables are rebuilt as Word tables from their
 *     ruling lines, and lines are grouped into paragraphs with headings,
 *     alignment, indents, spacing, bold and italic.
 *  3. Scanned pages (no text layer, mostly image) go through Tesseract.js
 *     OCR; its paragraphs become editable Word paragraphs.
 *  4. A real WordprocessingML package (document, styles, headers,
 *     footers, images) is written and zipped here, then read back and
 *     parsed to check it before the download is offered.
 *
 * The output is editable text. Layout is approximated, never exact.
 */
(function () {
  'use strict';

  var MAX_PDF = 200 * 1048576;
  var TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@4.1.2/dist/tesseract.min.js';
  /* OCR languages: add an entry here (Tesseract code + label) to offer more. */
  var OCR_LANGS = [['eng', 'English']];

  /* ── small helpers ─────────────────────────────────────────── */
  function esc(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function html(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function median(a) { if (!a.length) return 0; var b = a.slice().sort(function (x, y) { return x - y; }); return b[b.length >> 1]; }
  function tw(pt) { return Math.round(pt * 20); }               /* points -> twips */
  function emu(pt) { return Math.round(pt * 12700); }           /* points -> EMU */
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  var utf8 = new TextEncoder();
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /* ── ZIP writer (stored or deflate-raw via CompressionStream) ─── */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function deflate(u8) {
    if (typeof CompressionStream === 'undefined') return null;
    try { return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()); }
    catch (e) { return null; }
  }
  async function zip(files) {
    var parts = [], central = [], off = 0;
    for (var i = 0; i < files.length; i++) {
      var f = files[i], data = typeof f.data === 'string' ? utf8.encode(f.data) : f.data, name = utf8.encode(f.name);
      var crc = crc32(data), comp = f.store ? null : await deflate(data), m = comp && comp.length < data.length ? 8 : 0, body = m ? comp : data;
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, m, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x5B21, true); h.setUint32(14, crc, true); h.setUint32(18, body.length, true);
      h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, body);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, m, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x5B21, true); c.setUint32(16, crc, true); c.setUint32(20, body.length, true); c.setUint32(24, data.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + body.length;
    }
    var cdSize = central.reduce(function (s, p) { return s + p.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  /* Read a ZIP back (for checking the result) */
  async function unzip(blob) {
    var b = new Uint8Array(await blob.arrayBuffer()), v = new DataView(b.buffer), out = {};
    var e = b.length - 22; while (e > 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    var n = v.getUint16(e + 10, true), p = v.getUint32(e + 16, true);
    for (var i = 0; i < n; i++) {
      var m = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), lo = v.getUint32(p + 42, true);
      var name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nl));
      var ds = lo + 30 + v.getUint16(lo + 26, true) + v.getUint16(lo + 28, true), raw = b.subarray(ds, ds + cs);
      out[name] = m === 8 ? new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : raw;
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  /* ── fonts ─────────────────────────────────────────────────── */
  function fontInfo(raw) {
    var name = String(raw || '').replace(/^[A-Z]{6}\+/, '');
    var base = name.split(/[-,]/)[0].replace(/(MT|PS|Std|Pro|LT)$/,'');
    var l = name.toLowerCase();
    var fam = /times|tnr|minion|garamond|georgia|serif(?!.*sans)/.test(l) && !/sans/.test(l) ? (/georgia/.test(l) ? 'Georgia' : /garamond/.test(l) ? 'Garamond' : 'Times New Roman')
      : /courier|mono|consol/.test(l) ? (/consol/.test(l) ? 'Consolas' : 'Courier New')
      : /arial|helvetica|nimbussans|liberationsans/.test(l) ? 'Arial'
      : /calibri/.test(l) ? 'Calibri' : /cambria/.test(l) ? 'Cambria' : /verdana/.test(l) ? 'Verdana' : /tahoma/.test(l) ? 'Tahoma'
      : /segoe/.test(l) ? 'Segoe UI' : /roboto/.test(l) ? 'Roboto' : /open ?sans|opensans/.test(l) ? 'Open Sans' : /lato/.test(l) ? 'Lato'
      : /symbol|dingbat|wingding/.test(l) ? 'Symbol' : base && /^[A-Za-z][A-Za-z ]{2,30}$/.test(base) && !/^(f|t|ttf|font|g_d\d)/i.test(base) ? base.replace(/([a-z])([A-Z])/g, '$1 $2') : '';
    return { family: fam, bold: /bold|black|heavy|semibold|demi/.test(l), italic: /italic|oblique|ital\b/.test(l) };
  }

  /* ── 1. Reading one page ───────────────────────────────────── */
  async function readPage(pdfjsLib, pdf, n, opts) {
    var page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 }), W = vp.width, H = vp.height, OPS = pdfjsLib.OPS, U = pdfjsLib.Util;
    var tc = await page.getTextContent();
    var ol = await page.getOperatorList();
    var items = [], rotated = [];
    tc.items.forEach(function (it) {
      if (!it.str || !it.str.length) return;
      var t = U.transform(vp.transform, it.transform), size = Math.hypot(t[2], t[3]);
      if (size < 1) return;
      var fo = null; try { fo = page.commonObjs.has(it.fontName) ? page.commonObjs.get(it.fontName) : null; } catch (e) {}
      var fi = fontInfo((fo && fo.name) || (tc.styles[it.fontName] && tc.styles[it.fontName].fontFamily) || '');
      if (fo) { fi.bold = fi.bold || !!fo.bold || (fo.black === true); fi.italic = fi.italic || !!fo.italic; }
      if (!fi.family && tc.styles[it.fontName]) fi.family = /serif/.test(tc.styles[it.fontName].fontFamily) && !/sans/.test(tc.styles[it.fontName].fontFamily) ? 'Times New Roman' : /mono/.test(tc.styles[it.fontName].fontFamily) ? 'Courier New' : '';
      var w = it.width * Math.hypot(vp.transform[0], vp.transform[1]);
      var rec = { str: it.str, x: t[4], y: t[5], w: w, size: Math.round(size * 2) / 2, fam: fi.family, b: fi.bold, i: fi.italic };
      if (Math.abs(t[1]) > 0.2 * size || t[0] < 0) rotated.push(rec); else items.push(rec);
    });

    /* Walk the operator list for ruling lines and images */
    var segs = [], imgs = [], dots = [], stack = [], ctm = [1, 0, 0, 1, 0, 0], path = [], curved = null;
    function dev(x, y) { var m = U.transform(vp.transform, ctm); return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
    for (var k = 0; k < ol.fnArray.length; k++) {
      var fn = ol.fnArray[k], a = ol.argsArray[k];
      if (fn === OPS.save) stack.push(ctm.slice());
      else if (fn === OPS.restore) { if (stack.length) ctm = stack.pop(); }
      else if (fn === OPS.transform) ctm = U.transform(ctm, a);
      else if (fn === OPS.constructPath) {
        var sub = a[0], co = a[1], ci = 0, cur = null, start = null;
        for (var s = 0; s < sub.length; s++) {
          var o = sub[s];
          if (o === OPS.rectangle) {
            var x = co[ci], y = co[ci + 1], rw = co[ci + 2], rh = co[ci + 3]; ci += 4;
            var p1 = dev(x, y), p2 = dev(x + rw, y + rh);
            path.push({ rect: [Math.min(p1[0], p2[0]), Math.min(p1[1], p2[1]), Math.max(p1[0], p2[0]), Math.max(p1[1], p2[1])] });
          } else if (o === OPS.moveTo) { cur = start = dev(co[ci], co[ci + 1]); ci += 2; }
          else if (o === OPS.lineTo) { var q = dev(co[ci], co[ci + 1]); ci += 2; if (cur) path.push({ seg: [cur[0], cur[1], q[0], q[1]] }); cur = q; }
          else if (o === OPS.curveTo || o === OPS.curveTo2 || o === OPS.curveTo3) {
            /* curves are not table borders, but a small filled round shape may be a list bullet */
            var nc = o === OPS.curveTo ? 6 : 4;
            for (var cc = 0; cc < nc; cc += 2) { var cp = dev(co[ci + cc], co[ci + cc + 1]); curved = curved ? [Math.min(curved[0], cp[0]), Math.min(curved[1], cp[1]), Math.max(curved[2], cp[0]), Math.max(curved[3], cp[1])] : [cp[0], cp[1], cp[0], cp[1]]; }
            if (cur) curved = [Math.min(curved[0], cur[0]), Math.min(curved[1], cur[1]), Math.max(curved[2], cur[0]), Math.max(curved[3], cur[1])];
            ci += nc; cur = null;
          }
          else if (o === OPS.closePath) { if (cur && start) path.push({ seg: [cur[0], cur[1], start[0], start[1]] }); cur = start; }
        }
      } else if (fn === OPS.stroke || fn === OPS.closeStroke || fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke || fn === OPS.eoFillStroke || fn === OPS.closeFillStroke || fn === OPS.closeEOFillStroke) {
        var filled = fn === OPS.fill || fn === OPS.eoFill;
        var isDot = function (b) { var dw = b[2] - b[0], dh = b[3] - b[1]; return dw >= 1.5 && dw <= 8 && dh >= 1.5 && dh <= 8 && Math.abs(dw - dh) < 1.5; };
        if (curved) { if (filled && isDot(curved)) dots.push(curved); path = path.filter(function (p) { return p.rect; }); curved = null; }
        path.forEach(function (p) {
          if (p.seg) segs.push(p.seg);
          else {
            var r = p.rect, rw2 = r[2] - r[0], rh2 = r[3] - r[1];
            if (rw2 * rh2 > W * H * 0.6) return;                         /* page backgrounds are not borders */
            if (rh2 < 2.5) segs.push([r[0], (r[1] + r[3]) / 2, r[2], (r[1] + r[3]) / 2]);
            else if (rw2 < 2.5) segs.push([(r[0] + r[2]) / 2, r[1], (r[0] + r[2]) / 2, r[3]]);
            else if (!filled) { segs.push([r[0], r[1], r[2], r[1]], [r[0], r[3], r[2], r[3]], [r[0], r[1], r[0], r[3]], [r[2], r[1], r[2], r[3]]); }
            else if (filled && isDot(r)) dots.push(r);
            else segs.push({ fillRect: r });
          }
        });
        path = [];
      } else if (fn === OPS.endPath) { path = []; curved = null; }
      else if ((fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject) && opts.images) {
        var c0 = dev(0, 0), c1 = dev(1, 1), c2 = dev(0, 1), c3 = dev(1, 0);
        var xs = [c0[0], c1[0], c2[0], c3[0]], ys = [c0[1], c1[1], c2[1], c3[1]];
        var bx = [Math.min.apply(0, xs), Math.min.apply(0, ys), Math.max.apply(0, xs), Math.max.apply(0, ys)];
        if (bx[2] - bx[0] >= 6 && bx[3] - bx[1] >= 6) imgs.push({ id: fn === OPS.paintImageXObject ? a[0] : null, inline: fn === OPS.paintInlineImageXObject ? a[0] : null, box: bx });
      }
    }
    /* filled thin rectangles became lines above; keep only real line segments */
    var lines = segs.filter(function (s) { return Array.isArray(s); });
    /* Fetch image pixels */
    var images = [];
    for (var j = 0; j < imgs.length && images.length < 60; j++) {
      var im = imgs[j], obj = im.inline;
      if (!obj && im.id) obj = await new Promise(function (res) {
        var done = false, src = /^g_/.test(im.id) ? page.commonObjs : page.objs;
        try { src.get(im.id, function (o) { done = true; res(o); }); } catch (e) { res(null); }
        setTimeout(function () { if (!done) res(null); }, 4000);
      });
      var blob = obj ? await imageBlob(obj) : null;
      if (blob) images.push({ box: im.box, blob: blob.blob, ext: blob.ext, pw: obj.width, ph: obj.height });
    }
    var textChars = items.reduce(function (s, it) { return s + it.str.replace(/\s/g, '').length; }, 0);
    var imgArea = imgs.reduce(function (s, im) { return s + (im.box[2] - im.box[0]) * (im.box[3] - im.box[1]); }, 0);
    page.cleanup();
    /* bullets drawn as shapes become a bullet character at the start of their line */
    dots.forEach(function (d) {
      var cy = (d[1] + d[3]) / 2, next = items.filter(function (it) { return it.x > d[2] && it.x - d[2] < it.size * 2.5 && Math.abs(it.y - it.size * 0.33 - cy) < it.size * 0.45; })[0];
      if (next) items.push({ str: '•', x: d[0], y: next.y, w: d[2] - d[0], size: next.size, fam: next.fam, b: false, i: false, bullet: true });
    });
    return { n: n, page: page, W: W, H: H, items: items, rotated: rotated, lines: lines, images: images,
      scanned: textChars < 25 && (imgArea > W * H * 0.3 || imgs.length > 0 || textChars === 0) };
  }
  /* PDF.js image object -> PNG/JPEG blob */
  async function imageBlob(o) {
    try {
      var w = o.width, h = o.height; if (!w || !h || w * h > 40e6) return null;
      var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'), alpha = false;
      if (o.bitmap) x.drawImage(o.bitmap, 0, 0);
      else if (o.data) {
        var id = x.createImageData(w, h), d = id.data, s = o.data, n = w * h;
        if (o.kind === 3) { d.set(s.subarray ? s.subarray(0, n * 4) : s.slice(0, n * 4)); for (var i = 3; i < n * 4; i += 4) if (d[i] < 255) { alpha = true; break; } }
        else if (o.kind === 2) { for (var p = 0, q = 0; p < n; p++, q += 3) { d[p * 4] = s[q]; d[p * 4 + 1] = s[q + 1]; d[p * 4 + 2] = s[q + 2]; d[p * 4 + 3] = 255; } }
        else if (o.kind === 1) { var rb = (w + 7) >> 3; for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) { var bit = (s[yy * rb + (xx >> 3)] >> (7 - (xx & 7))) & 1, v = bit ? 255 : 0, k = (yy * w + xx) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255; } }
        else return null;
        x.putImageData(id, 0, 0);
      } else return null;
      var png = alpha || w * h < 90000;
      var b = await new Promise(function (r) { c.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.9); });
      return b ? { blob: b, ext: png ? 'png' : 'jpeg' } : null;
    } catch (e) { return null; }
  }

  /* ── 2. Layout analysis ────────────────────────────────────── */
  function makeLines(items) {
    var sorted = items.slice().sort(function (a, b) { return a.y - b.y || a.x - b.x; }), lines = [];
    sorted.forEach(function (it) {
      var L = null;
      for (var i = lines.length - 1; i >= 0 && i >= lines.length - 6; i--) {
        var l = lines[i];
        if (Math.abs(l.y - it.y) <= Math.max(1.5, Math.min(l.size, it.size) * 0.4)) { L = l; break; }
      }
      if (!L) { L = { y: it.y, size: it.size, items: [] }; lines.push(L); }
      L.items.push(it); if (it.size > L.size) L.size = it.size;
    });
    lines.forEach(function (l) {
      l.items.sort(function (a, b) { return a.x - b.x; });
      l.x0 = l.items[0].x; l.x1 = Math.max.apply(0, l.items.map(function (i) { return i.x + i.w; }));
      var sizes = {}; l.items.forEach(function (i) { sizes[i.size] = (sizes[i.size] || 0) + i.str.length; });
      l.size = +Object.keys(sizes).sort(function (a, b) { return sizes[b] - sizes[a]; })[0];
      /* runs, with spaces and tabs where the gaps are */
      var runs = [], prev = null;
      l.items.forEach(function (it) {
        var txt = it.str;
        if (prev) {
          var gap = it.x - (prev.x + prev.w);
          if (gap > it.size * 2.5 && !/\s$/.test(prev.str)) txt = '\t' + txt.replace(/^\s+/, '');
          else if (gap > it.size * 0.15 && !/\s$/.test(prev.str) && !/^\s/.test(txt)) txt = ' ' + txt;
        }
        var r = runs[runs.length - 1];
        if (r && r.fam === it.fam && r.b === it.b && r.i === it.i && Math.abs(r.size - it.size) < 0.6) r.t += txt;
        else runs.push({ t: txt, fam: it.fam, b: it.b, i: it.i, size: it.size });
        prev = it;
      });
      l.runs = runs; l.text = runs.map(function (r) { return r.t; }).join('');
    });
    return lines.filter(function (l) { return l.text.trim(); });
  }
  /* Words close together on one line become one phrase, so a centred title
     that crosses the gap between two columns stays one piece of text. */
  function phrases(items) {
    var out = [];
    makeLines(items).forEach(function (l) {
      var cur = null;
      l.items.forEach(function (it) {
        var gap = cur ? it.x - (cur.x + cur.w) : 0;
        if (cur && gap < Math.min(cur.size, it.size) * 0.9 && Math.abs(cur.size - it.size) < 1 && cur.fam === it.fam && cur.b === it.b && cur.i === it.i) {
          cur.str += (gap > it.size * 0.15 && !/\s$/.test(cur.str) && !/^\s/.test(it.str) ? ' ' : '') + it.str; cur.w = it.x + it.w - cur.x; cur.y = (cur.y + it.y) / 2;
        } else { cur = { str: it.str, x: it.x, y: it.y, w: it.w, size: it.size, fam: it.fam, b: it.b, i: it.i }; out.push(cur); }
      });
    });
    return out;
  }
  /* Two columns: an empty vertical band near the middle with text on both sides */
  function findGutter(items, W) {
    var body = items.filter(function (i) { return i.w < W * 0.55 && i.str.trim(); });
    if (body.length < 20) return null;
    var occ = new Uint16Array(Math.ceil(W) + 1);
    body.forEach(function (i) { for (var x = Math.max(0, Math.floor(i.x)); x < Math.min(occ.length, Math.ceil(i.x + i.w)); x++) occ[x]++; });
    /* a title or a figure caption may cross the gutter: allow a few crossings */
    var rows = {}; body.forEach(function (i) { rows[Math.round(i.y / 3)] = 1; });
    var allow = Math.max(1, Math.floor(Object.keys(rows).length * 0.06)), best = null, run = 0;
    for (var x = Math.floor(W * 0.3); x <= Math.ceil(W * 0.7); x++) {
      if (occ[x] <= allow) { run++; if (!best || run > best.w) best = { x: x - run + 1, w: run }; } else run = 0;
    }
    if (!best || best.w < 8) return null;
    var g = best.x + best.w / 2, L = 0, R = 0;
    body.forEach(function (i) { if (i.x + i.w <= g) L += i.str.length; else if (i.x >= g) R += i.str.length; });
    var tot = L + R;
    return L > tot * 0.25 && R > tot * 0.25 ? { g: g, l: best.x, r: best.x + best.w } : null;
  }
  /* Bordered tables from ruling lines */
  function findTables(segs, items, W, H) {
    var hs = [], vs = [];
    segs.forEach(function (s) {
      var dx = Math.abs(s[2] - s[0]), dy = Math.abs(s[3] - s[1]);
      if (dy < 1.5 && dx > 6) hs.push({ y: (s[1] + s[3]) / 2, x0: Math.min(s[0], s[2]), x1: Math.max(s[0], s[2]) });
      else if (dx < 1.5 && dy > 6) vs.push({ x: (s[0] + s[2]) / 2, y0: Math.min(s[1], s[3]), y1: Math.max(s[1], s[3]) });
    });
    if (hs.length < 2 || vs.length < 2) return [];
    /* group lines that touch into regions */
    var all = hs.map(function (h) { return { t: 'h', b: [h.x0, h.y, h.x1, h.y], o: h }; }).concat(vs.map(function (v) { return { t: 'v', b: [v.x, v.y0, v.x, v.y1], o: v }; }));
    var par = all.map(function (_, i) { return i; });
    function f(i) { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }
    for (var i = 0; i < all.length; i++) for (var j = i + 1; j < all.length; j++) {
      var a = all[i].b, b = all[j].b;
      if (a[0] <= b[2] + 3 && b[0] <= a[2] + 3 && a[1] <= b[3] + 3 && b[1] <= a[3] + 3) par[f(i)] = f(j);
    }
    var groups = {}; all.forEach(function (s, i) { (groups[f(i)] = groups[f(i)] || []).push(s); });
    var tables = [];
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], H2 = g.filter(function (s) { return s.t === 'h'; }).map(function (s) { return s.o; }), V = g.filter(function (s) { return s.t === 'v'; }).map(function (s) { return s.o; });
      if (H2.length < 2 || V.length < 2) return;
      function uniq(a) { a.sort(function (x, y) { return x - y; }); var o = []; a.forEach(function (v) { if (!o.length || v - o[o.length - 1] > 3) o.push(v); }); return o; }
      var ys = uniq(H2.map(function (h) { return h.y; })), xs = uniq(V.map(function (v) { return v.x; }));
      if (ys.length < 2 || xs.length < 2 || (ys.length - 1) * (xs.length - 1) < 2) return;
      var bx = [xs[0], ys[0], xs[xs.length - 1], ys[ys.length - 1]];
      if ((bx[2] - bx[0]) * (bx[3] - bx[1]) > W * H * 0.9) return;
      function hasV(x, ya, yb) { var m = (ya + yb) / 2; return V.some(function (v) { return Math.abs(v.x - x) < 3 && v.y0 <= m + 1 && v.y1 >= m - 1; }); }
      var inside = items.filter(function (it) { var cx = it.x + it.w / 2, cy = it.y - it.size * 0.35; return cx > bx[0] && cx < bx[2] && cy > bx[1] && cy < bx[3]; });
      if (!inside.length) return;
      var rows = [];
      for (var r = 0; r < ys.length - 1; r++) {
        var row = [];
        for (var c = 0; c < xs.length - 1;) {
          var span = 1; while (c + span < xs.length - 1 && !hasV(xs[c + span], ys[r], ys[r + 1])) span++;
          var x0 = xs[c], x1 = xs[c + span], y0 = ys[r], y1 = ys[r + 1];
          row.push({ span: span, x0: x0, x1: x1, items: inside.filter(function (it) { var cx = it.x + it.w / 2, cy = it.y - it.size * 0.35; return cx >= x0 && cx < x1 && cy >= y0 && cy < y1; }) });
          c += span;
        }
        rows.push(row);
      }
      tables.push({ box: bx, xs: xs, rows: rows, items: inside });
    });
    return tables;
  }

  /* Paragraphs from lines of one column */
  function paragraphs(lines, colL, colR, bodySize) {
    var out = [], cur = null, deltas = [];
    for (var i = 1; i < lines.length; i++) { var d = lines[i].y - lines[i - 1].y; if (d > 0 && Math.abs(lines[i].size - lines[i - 1].size) < 1) deltas.push(d / lines[i].size); }
    var lead = clamp(median(deltas) || 1.2, 1, 2.2), width = colR - colL;
    var bullet = /^\s*([•●▪◦‣\-–*]|\(?\d{1,3}[.)]|\(?[a-zA-Z][.)])\s+/;
    lines.forEach(function (l, i) {
      var p = lines[i - 1], start = !cur;
      if (!start) {
        var gap = (l.y - p.y) / Math.max(l.size, p.size);
        if (Math.abs(l.size - p.size) > Math.max(1, p.size * 0.15)) start = true;
        else if (gap > lead * 1.45 || gap < 0.2) start = true;
        else if (bullet.test(l.text)) start = true;
        else if (/[.!?:;]["”)]?\s*$/.test(p.text) && p.x1 < colL + width * 0.78) start = true;
        else if (p.x1 < colL + width * 0.6 && width > l.size * 15) start = true;   /* a short line ends its paragraph */
        else if (Math.abs(l.x0 - cur.lines[cur.lines.length > 1 ? 1 : 0].x0) > l.size * 2.5 && cur.lines.length > 1) start = true;
        else if (cur.lines.length === 1 && l.x0 > p.x0 + l.size * 4) start = true;
      }
      if (start) { cur = { lines: [] }; out.push(cur); }
      cur.lines.push(l);
    });
    return out.map(function (pg, k) {
      var L = pg.lines, size = median(L.map(function (l) { return l.size; })), first = L[0], last = L[L.length - 1];
      var left = Math.min.apply(0, L.map(function (l) { return l.x0; })), right = Math.max.apply(0, L.map(function (l) { return l.x1; }));
      var runs = [];
      L.forEach(function (l, j) {
        l.runs.forEach(function (r, ri) {
          var t = r.t;
          if (j > 0 && ri === 0) {
            var prevRun = runs[runs.length - 1];
            if (prevRun && /[a-z]-$/.test(prevRun.t) && /^[a-z]/.test(t.trim())) prevRun.t = prevRun.t.slice(0, -1);
            else if (prevRun && !/\s$/.test(prevRun.t)) t = ' ' + t.replace(/^\s+/, '');
          }
          var pr = runs[runs.length - 1];
          if (pr && pr.fam === r.fam && pr.b === r.b && pr.i === r.i && Math.abs(pr.size - r.size) < 0.6) pr.t += t; else runs.push({ t: t, fam: r.fam, b: r.b, i: r.i, size: r.size });
        });
      });
      if (runs.length) { runs[0].t = runs[0].t.replace(/^ +/, ''); runs[runs.length - 1].t = runs[runs.length - 1].t.replace(/ +$/, ''); }
      var gl = left - colL, gr = colR - right, align = 'left';
      if (L.length === 1) { if (gl > 12 && gr > 12 && Math.abs(gl - gr) < Math.max(8, width * 0.06)) align = 'center'; else if (gl > width * 0.3 && gr < 8) align = 'right'; }
      else {
        var ends = L.slice(0, -1).map(function (l) { return colR - l.x1; }), starts = L.map(function (l) { return l.x0 - colL; });
        var c = L.map(function (l) { return ((l.x0 - colL) - (colR - l.x1)); });
        if (Math.max.apply(0, c.map(Math.abs)) < 10 && Math.min.apply(0, starts) > 12) align = 'center';
        else if (Math.max.apply(0, ends) < Math.max(1.5, size * 0.2) && L.length > 2) align = 'both';
        else if (Math.max.apply(0, L.map(function (l) { return colR - l.x1; })) < 6 && Math.max.apply(0, starts) - Math.min.apply(0, starts) > size * 2) align = 'right';
      }
      var allBold = runs.every(function (r) { return r.b || !r.t.trim(); });
      var heading = 0, ratio = size / bodySize, txt = runs.map(function (r) { return r.t; }).join('').trim();
      if (txt.length < 200 && L.length <= 3) { if (ratio >= 1.6) heading = 1; else if (ratio >= 1.3) heading = 2; else if (ratio >= 1.12 && allBold) heading = 3; }
      var spacing = L.length > 1 ? clamp((last.y - first.y) / (L.length - 1) / size, 0.9, 3) : lead;
      return { type: 'p', runs: runs, size: size, align: align, heading: heading, left: align === 'left' || align === 'both' ? Math.max(0, left - colL) : 0,
        first: L.length > 1 && align !== 'center' ? first.x0 - left : 0, top: first.y - size, bottom: last.y + size * 0.25, spacing: spacing,
        list: /^\s*[•●▪◦‣]\s/.test(txt), x0: left, x1: right };
    });
  }

  /* ── 3. OCR ────────────────────────────────────────────────── */
  async function ocrPage(env, info, lang, onProgress, state) {
    if (!state.worker) {
      await env.loadScript(TESS, 'Tesseract');
      var T = window.Tesseract;
      state.worker = await T.createWorker({ logger: function (m) { if (state.log) state.log(m); } });
      await state.worker.loadLanguage(lang); await state.worker.initialize(lang);
    }
    state.log = function (m) { if (m.status === 'recognizing text') onProgress(m.progress || 0); };
    var sc = Math.min(2.5, 2400 / Math.max(info.W, info.H)), vp = info.page.getViewport({ scale: sc });
    var c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
    var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    await info.page.render({ canvasContext: ctx, viewport: vp }).promise;
    var r = await state.worker.recognize(c), d = r.data, out = [];
    /* every recognised word becomes a text item like the ones PDF.js gives,
       so the same line, paragraph, heading and column analysis applies */
    (d.lines || []).forEach(function (l) {
      var base = l.baseline ? (l.baseline.y0 + l.baseline.y1) / 2 : l.bbox.y1;
      (l.words || []).forEach(function (w) {
        var t = (w.text || '').trim(); if (!t || (w.confidence || 0) < 20) return;
        var fs = w.font_size || (l.bbox.y1 - l.bbox.y0) * 0.8;
        out.push({ str: t, x: w.bbox.x0 / sc, y: base / sc, w: (w.bbox.x1 - w.bbox.x0) / sc, size: clamp(Math.round(fs / sc * 2) / 2, 5, 72), fam: '', b: false, i: !!w.is_italic && false });
      });
    });
    c.width = c.height = 0;
    return { items: out, conf: d.confidence || 0, words: (d.words || []).length };
  }

  /* ── 4. WordprocessingML ───────────────────────────────────── */
  var NS = 'xmlns:wpc="http://schemas.microsoft.com/office/word/2010/wordprocessingCanvas" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  function runXml(r, opt) {
    var pr = '';
    if (r.fam) pr += '<w:rFonts w:ascii="' + esc(r.fam) + '" w:hAnsi="' + esc(r.fam) + '" w:cs="' + esc(r.fam) + '"/>';
    if (r.b && !opt.noBold) pr += '<w:b/>'; if (r.i) pr += '<w:i/>';
    if (r.size && !opt.noSize) pr += '<w:sz w:val="' + Math.round(r.size * 2) + '"/><w:szCs w:val="' + Math.round(r.size * 2) + '"/>';
    return String(r.t).split('\t').map(function (part, i) {
      return '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + (i ? '<w:tab/>' : '') + (part ? '<w:t xml:space="preserve">' + esc(part) + '</w:t>' : '') + '</w:r>';
    }).join('');
  }
  function paraXml(p, before) {
    var pp = '';
    if (p.heading) pp += '<w:pStyle w:val="Heading' + p.heading + '"/>';
    var after = 0, line = Math.round(240 * clamp(p.spacing / 1.17, 0.85, 3));
    pp += '<w:spacing w:before="' + tw(clamp(before || 0, 0, 72)) + '" w:after="' + after + '" w:line="' + line + '" w:lineRule="auto"/>';
    if (p.left > 2 || p.first) pp += '<w:ind w:left="' + tw(p.left) + '"' + (p.first > 2 ? ' w:firstLine="' + tw(p.first) + '"' : p.first < -2 ? ' w:hanging="' + tw(-p.first) + '"' : '') + '/>';
    if (p.align !== 'left') pp += '<w:jc w:val="' + p.align + '"/>';
    return '<w:p><w:pPr>' + pp + '</w:pPr>' + p.runs.map(function (r) { return runXml(r, { noBold: false }); }).join('') + '</w:p>';
  }
  function tableXml(t, colL, bodySize) {
    var widths = []; for (var i = 0; i < t.xs.length - 1; i++) widths.push(Math.max(tw(t.xs[i + 1] - t.xs[i]), 200));
    var b = '<w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/>';
    var x = '<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="' + widths.reduce(function (s, v) { return s + v; }, 0) + '" w:type="dxa"/><w:tblInd w:w="' + tw(Math.max(0, t.box[0] - colL)) + '" w:type="dxa"/><w:tblBorders>' + b + '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="57" w:type="dxa"/><w:right w:w="57" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>' +
      widths.map(function (w) { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>';
    var ci0 = 0;
    t.rows.forEach(function (row) {
      x += '<w:tr>'; ci0 = 0;
      row.forEach(function (cell) {
        var w = 0; for (var k = 0; k < cell.span; k++) w += widths[ci0 + k]; ci0 += cell.span;
        var ps = cell.items.length ? paragraphs(makeLines(cell.items), cell.x0, cell.x1, bodySize) : [];
        x += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (cell.span > 1 ? '<w:gridSpan w:val="' + cell.span + '"/>' : '') + '</w:tcPr>' +
          (ps.length ? ps.map(function (p) { p.left = 0; p.first = 0; p.heading = 0; if (p.align === 'both') p.align = 'left'; return paraXml(p, 0); }).join('') : '<w:p/>') + '</w:tc>';
      });
      x += '</w:tr>';
    });
    return x + '</w:tbl>';
  }
  function imageXml(rid, idn, wPt, hPt, align, left, before) {
    var cx = emu(wPt), cy = emu(hPt);
    return '<w:p><w:pPr><w:spacing w:before="' + tw(clamp(before || 0, 0, 72)) + '" w:after="0"/>' + (align !== 'left' ? '<w:jc w:val="' + align + '"/>' : left > 2 ? '<w:ind w:left="' + tw(left) + '"/>' : '') + '</w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + cx + '" cy="' + cy + '"/><wp:docPr id="' + idn + '" name="Picture ' + idn + '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="' + idn + '" name="image' + idn + '"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="' + rid + '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + cx + '" cy="' + cy + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }
  function sectXml(pg, opt) {
    var land = pg.W > pg.H;
    return '<w:sectPr>' + (opt.hdr ? '<w:headerReference w:type="default" r:id="rIdH"/>' : '') + (opt.ftr ? '<w:footerReference w:type="default" r:id="rIdF"/>' : '') +
      (opt.type ? '<w:type w:val="' + opt.type + '"/>' : '') +
      '<w:pgSz w:w="' + tw(pg.W) + '" w:h="' + tw(pg.H) + '"' + (land ? ' w:orient="landscape"' : '') + '/>' +
      '<w:pgMar w:top="' + tw(pg.mt) + '" w:right="' + tw(pg.mr) + '" w:bottom="' + tw(pg.mb) + '" w:left="' + tw(pg.ml) + '" w:header="' + tw(Math.max(14, pg.mt * 0.45)) + '" w:footer="' + tw(Math.max(14, pg.mb * 0.45)) + '" w:gutter="0"/>' +
      (opt.cols ? '<w:cols w:num="2" w:space="' + tw(opt.cols) + '"/>' : '<w:cols w:space="720"/>') + '</w:sectPr>';
  }
  function hfXml(tag, text, pageNoIdx) {
    var body = String(text).split('\t').map(function (part, i) {
      var t = i ? '<w:r><w:tab/></w:r>' : '';
      if (pageNoIdx && /\{PAGE\}/.test(part)) {
        part.split('{PAGE}').forEach(function (s, j) {
          if (j) t += '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
          if (s) t += '<w:r><w:t xml:space="preserve">' + esc(s) + '</w:t></w:r>';
        });
      } else if (part) t += '<w:r><w:t xml:space="preserve">' + esc(part) + '</w:t></w:r>';
      return t;
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:' + tag + ' ' + NS + '><w:p><w:pPr><w:pStyle w:val="' + (tag === 'hdr' ? 'Header' : 'Footer') + '"/><w:jc w:val="' + (pageNoIdx === 'c' ? 'center' : pageNoIdx === 'r' ? 'right' : 'left') + '"/></w:pPr>' + body + '</w:p></w:' + tag + '>';
  }
  function stylesXml(bodyFam, bodySize) {
    var f = esc(bodyFam || 'Calibri'), sz = Math.round((bodySize || 11) * 2);
    function h(n, s) { return '<w:style w:type="paragraph" w:styleId="Heading' + n + '"><w:name w:val="heading ' + n + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="0" w:after="0"/><w:outlineLvl w:val="' + (n - 1) + '"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + s + '"/><w:szCs w:val="' + s + '"/></w:rPr></w:style>'; }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="' + f + '" w:hAnsi="' + f + '" w:eastAsia="' + f + '" w:cs="' + f + '"/><w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' + h(1, Math.round(sz * 1.8)) + h(2, Math.round(sz * 1.45)) + h(3, Math.round(sz * 1.2)) +
      '<w:style w:type="paragraph" w:styleId="Header"><w:name w:val="header"/><w:basedOn w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/></w:style>' +
      '<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>' +
      '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr></w:style></w:styles>';
  }

  /* ── 5. The whole conversion ───────────────────────────────── */
  async function convert(env, pdf, opts, progress, isCancelled) {
    var pdfjsLib = env.pdfjsLib, pages = [], ocrState = {}, stats = { pages: 0, paras: 0, headings: 0, tables: 0, images: 0, ocrPages: 0, ocrConf: [], scannedSkipped: 0, columns: 0, chars: 0 };
    /* pass 1: read */
    for (var i = 0; i < opts.pages.length; i++) {
      if (isCancelled()) throw new Error('cancelled');
      progress('Reading page ' + opts.pages[i] + ' (' + (i + 1) + ' of ' + opts.pages.length + ')', i / opts.pages.length * 0.6);
      pages.push(await readPage(pdfjsLib, pdf, opts.pages[i], opts));
      await tick();
    }
    /* body size and font: most used */
    var sizeCount = {}, famCount = {};
    pages.forEach(function (p) { p.items.forEach(function (it) { var n = it.str.length; sizeCount[it.size] = (sizeCount[it.size] || 0) + n; if (it.fam) famCount[it.fam] = (famCount[it.fam] || 0) + n; }); });
    var bodySize = +(Object.keys(sizeCount).sort(function (a, b) { return sizeCount[b] - sizeCount[a]; })[0] || 11);
    var bodyFam = Object.keys(famCount).sort(function (a, b) { return famCount[b] - famCount[a]; })[0] || 'Calibri';

    /* pass 2: headers and footers repeated on most pages */
    var furniture = { hdr: null, ftr: null };
    var textPages = pages.filter(function (p) { return !p.scanned && p.items.length; });
    if (opts.hf && textPages.length >= 2) {
      ['hdr', 'ftr'].forEach(function (kind) {
        var counts = {}, sample = {};
        textPages.forEach(function (p) {
          var ls = makeLines(p.items.filter(function (it) { return kind === 'hdr' ? it.y < p.H * 0.1 : it.y > p.H * 0.9; }));
          var seen = {};
          ls.forEach(function (l) {
            if (l.size > bodySize * 1.15) return;   /* running headers are small; a large repeated line is a heading */
            var key = l.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim(); if (!key || seen[key]) return; seen[key] = 1;
            counts[key] = (counts[key] || 0) + 1; (sample[key] = sample[key] || []).push({ p: p, l: l });
          });
        });
        var need = Math.max(2, Math.ceil(textPages.length * 0.6)), keys = Object.keys(counts).filter(function (k) { return counts[k] >= need; });
        if (!keys.length) return;
        var picks = keys.map(function (k) { return sample[k]; }), first = picks[0][0];
        /* page numbers become a PAGE field when the digits follow the page number */
        var txt = first.l.text, isNum = picks[0].every(function (s) { var m = s.l.text.match(/\d+/g); return m && m.some(function (d) { return +d === s.p.n || +d === s.p.n - opts.pages[0] + 1; }); });
        if (isNum) txt = txt.replace(new RegExp('\\b' + (first.l.text.match(/\d+/g) || []).filter(function (d) { return +d === first.p.n || +d === 1; })[0] + '\\b'), '{PAGE}');
        var cx = (first.l.x0 + first.l.x1) / 2, pos = Math.abs(cx - first.p.W / 2) < first.p.W * 0.1 ? 'c' : cx > first.p.W * 0.6 ? 'r' : 'l';
        furniture[kind] = { text: keys.length > 1 ? picks.map(function (s) { return s[0].l.text; }).join('\t') : txt, pos: pos, field: isNum };
        /* remove those lines from the body */
        picks.forEach(function (list) { list.forEach(function (s) { s.l.items.forEach(function (it) { it.furniture = true; }); }); });
      });
    }

    /* pass 3: blocks per page */
    var body = '', rels = [], media = [], idn = 1, prevBottom = null;
    for (var pi = 0; pi < pages.length; pi++) {
      if (isCancelled()) throw new Error('cancelled');
      var p = pages[pi], blocks = [], isLast = pi === pages.length - 1;
      progress('Analysing page ' + p.n, 0.6 + pi / pages.length * 0.3);
      var items = p.items.filter(function (it) { return !it.furniture; }).concat(p.rotated);
      stats.chars += items.reduce(function (s, it) { return s + it.str.length; }, 0);
      var gutter = null, tables = [];
      if (p.scanned && opts.ocr) {
        progress('Recognising text on page ' + p.n + ' (OCR)', 0.6 + pi / pages.length * 0.3);
        try {
          var o = await ocrPage(env, p, opts.lang, function (f) { progress('Recognising text on page ' + p.n + ' (OCR ' + Math.round(f * 100) + '%)', 0.6 + (pi + f) / pages.length * 0.3); }, ocrState);
          items = o.items; stats.ocrPages++; stats.ocrConf.push(o.conf);
          if (!textPages.length) { var oz = {}; items.forEach(function (it) { oz[it.size] = (oz[it.size] || 0) + it.str.length; }); var top = Object.keys(oz).sort(function (a, b) { return oz[b] - oz[a]; })[0]; if (top) bodySize = +top; }
        } catch (e) { stats.ocrFailed = (stats.ocrFailed || 0) + 1; items = null; blocks = [{ type: 'note', text: 'Page ' + p.n + ': the text could not be recognised (' + ((e && e.message) || e) + ').' }]; }
      }
      if (items) {
        if (opts.tables) tables = findTables(p.lines, items, p.W, p.H);
        var inTable = {}; tables.forEach(function (t) { t.items.forEach(function (it) { it.inTable = true; }); });
        var free = phrases(items.filter(function (it) { return !it.inTable && it.str.trim(); }));
        gutter = findGutter(free, p.W);   /* in both modes: it decides the reading order */
        var cols = [['F', free]];
        if (gutter) {
          var side = function (it) { return it.x < gutter.l && it.x + it.w > gutter.r ? 'F' : it.x + it.w <= gutter.r ? 'L' : 'R'; };
          /* the columns run where both sides have text; lines above or below that are full width */
          var ly = free.filter(function (it) { return side(it) === 'L'; }).map(function (it) { return it.y; }), ry = free.filter(function (it) { return side(it) === 'R'; }).map(function (it) { return it.y; });
          var y0 = Math.max(Math.min.apply(0, ly), Math.min.apply(0, ry)) - bodySize * 0.6, y1 = Math.min(Math.max.apply(0, ly), Math.max.apply(0, ry)) + bodySize * 0.6;
          /* one column may run a few lines longer: follow it while the lines continue without a gap */
          var lim = {};
          [['L', ly], ['R', ry]].forEach(function (e) {
            var ys = e[1].slice().sort(function (a, b) { return a - b; }), end = y1, prev = null;
            ys.forEach(function (y) { if (y <= end) { prev = y; return; } if (prev != null && y - prev <= bodySize * 1.9) { end = y; prev = y; } });
            lim[e[0]] = end;
          });
          var sideOf = function (it) { var sd = side(it); return sd !== 'F' && (it.y < y0 || it.y > lim[sd]) ? 'F' : sd; };
          cols = ['F', 'L', 'R'].map(function (k) { return [k, free.filter(function (it) { return sideOf(it) === k; })]; });
          gutter.y0 = y0; gutter.y1 = y1;
        }
        var colBounds = { F: [Infinity, -Infinity], L: [Infinity, -Infinity], R: [Infinity, -Infinity] };
        free.concat(tables.length ? [] : []).forEach(function (it) { colBounds.F[0] = Math.min(colBounds.F[0], it.x); colBounds.F[1] = Math.max(colBounds.F[1], it.x + it.w); });
        if (!isFinite(colBounds.F[0])) colBounds.F = [p.W * 0.1, p.W * 0.9];
        var colParas = {};
        cols.forEach(function (c) {
          var b = c[0] === 'F' ? colBounds.F : c[1].length ? [Math.min.apply(0, c[1].map(function (i) { return i.x; })), Math.max.apply(0, c[1].map(function (i) { return i.x + i.w; }))] : colBounds.F;
          var ps = paragraphs(makeLines(c[1]), b[0], b[1], bodySize);
          ps.forEach(function (x) { x.col = c[0]; x.colL = b[0]; x.colR = b[1]; });
          colParas[c[0]] = ps;
        });
        /* a paragraph that runs on from the bottom of the left column to the top of the right one is one paragraph */
        var lp = colParas.L, rp = colParas.R;
        if (lp && rp && lp.length && rp.length) {
          var lastL = lp.slice().sort(function (a, b) { return a.top - b.top; }).pop(), firstR = rp.slice().sort(function (a, b) { return a.top - b.top; })[0];
          var lt = lastL.runs.map(function (r) { return r.t; }).join(''), rt = firstR.runs.map(function (r) { return r.t; }).join('');
          if (!lastL.heading && !firstR.heading && !/[.!?:]["”)]?\s*$/.test(lt) && /^\s*[a-z]/.test(rt) && Math.abs(lastL.size - firstR.size) < 1) {
            var tail = lastL.runs[lastL.runs.length - 1];
            if (/[a-z]-$/.test(tail.t)) tail.t = tail.t.slice(0, -1); else if (!/\s$/.test(tail.t)) tail.t += ' ';
            lastL.runs = lastL.runs.concat(firstR.runs); rp.splice(rp.indexOf(firstR), 1);
          }
        }
        cols.forEach(function (c) { blocks = blocks.concat(colParas[c[0]] || []); });
        tables.forEach(function (t) { blocks.push({ type: 'table', t: t, top: t.box[1], col: 'F' }); stats.tables++; });
        if (gutter) stats.columns++;
      }
      if (opts.images && !(p.scanned && opts.ocr)) p.images.forEach(function (im) {
        var w = im.box[2] - im.box[0], h = im.box[3] - im.box[1], cx = (im.box[0] + im.box[2]) / 2;
        blocks.push({ type: 'img', im: im, w: w, h: h, top: im.box[1], col: gutter ? ((im.box[0] < gutter.l && im.box[2] > gutter.r) || im.box[3] < gutter.y0 || im.box[1] > gutter.y1 ? 'F' : cx < gutter.g ? 'L' : 'R') : 'F', cx: cx, x0: im.box[0] });
      });
      if (p.scanned && !opts.ocr) stats.scannedSkipped++;
      /* reading order: full width above the columns, left column, right column, full width below */
      var colTop = gutter ? Math.min.apply(0, blocks.filter(function (b) { return b.col !== 'F'; }).map(function (b) { return b.top; }).concat([Infinity])) : Infinity;
      function rank(b) { return b.col === 'F' ? (b.top < colTop ? 0 : 3) : b.col === 'L' ? 1 : 2; }
      blocks.sort(function (a, b) { return rank(a) - rank(b) || a.top - b.top; });

      /* margins from the content */
      var xs0 = [], xs1 = [], ys0 = [], ys1 = [];
      blocks.forEach(function (b) {
        if (b.type === 'p') { xs0.push(b.x0); xs1.push(b.x1); ys0.push(b.top); ys1.push(b.bottom); }
        else if (b.type === 'table') { xs0.push(b.t.box[0]); xs1.push(b.t.box[2]); ys0.push(b.t.box[1]); ys1.push(b.t.box[3]); }
        else if (b.type === 'img') { xs0.push(b.im.box[0]); xs1.push(b.im.box[2]); ys0.push(b.im.box[1]); ys1.push(b.im.box[3]); }
      });
      var ml = clamp(xs0.length ? Math.min.apply(0, xs0) : 72, 18, 144), mr = clamp(xs1.length ? p.W - Math.max.apply(0, xs1) : 72, 18, 144);
      if (p.W - ml - mr < p.W * 0.4) { ml = mr = 54; }
      p.ml = ml - 2; p.mr = Math.max(14, mr - 6); p.mt = clamp(ys0.length ? Math.min.apply(0, ys0) : 72, 18, 144); p.mb = clamp(ys1.length ? p.H - Math.max.apply(0, ys1) : 72, 18, 144);
      if (furniture.hdr) p.mt = Math.max(p.mt, 36); if (furniture.ftr) p.mb = Math.max(p.mb, 36);

      /* XML for this page */
      /* A section's type says how it starts: the first one on a page starts a new
         page, the others (around a two-column part) continue on the same page. */
      var prevB = null, inCols = false, colBreak = false, xml = '', started = false, gw = gutter ? gutter.r - gutter.l : 0;
      var secType = function () { var t = started ? 'continuous' : pi === 0 ? null : 'nextPage'; started = true; return t; };
      var brk = function (cols) { return '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>' + sectXml(p, { hdr: furniture.hdr, ftr: furniture.ftr, type: secType(), cols: cols }) + '</w:pPr></w:p>'; };
      for (var bi = 0; bi < blocks.length; bi++) {
        var b = blocks[bi];
        if (gutter && opts.layout) {
          if (b.col !== 'F' && !inCols) {   /* end the single-column part, start two columns */
            if (xml) xml += brk(0);
            inCols = true; prevB = null;
          } else if (b.col === 'R' && blocks[bi - 1] && blocks[bi - 1].col === 'L') { colBreak = true; prevB = null; }
          else if (b.col === 'F' && inCols) { xml += brk(gw); inCols = false; prevB = null; }
        }
        var colL = gutter && b.col !== 'F' ? (b.colL || ml) : ml;
        var before = prevB && b.top != null && prevB.bottom != null ? b.top - prevB.bottom : 0;
        if (b.type === 'p') {
          var save = b.left; b.left = Math.max(0, (b.x0 || colL) - colL); if (b.align !== 'left' && b.align !== 'both') b.left = 0;
          var px = paraXml(b, before); if (colBreak) { px = px.replace('</w:pPr>', '</w:pPr><w:r><w:br w:type="column"/></w:r>'); colBreak = false; }
          xml += px; b.left = save; stats.paras++; if (b.heading) stats.headings++;
          prevB = b;
        } else if (colBreak) { xml += '<w:p><w:r><w:br w:type="column"/></w:r></w:p>'; colBreak = false; }
        if (b.type === 'p') { /* written above */ }
        else if (b.type === 'table') {
          if (prevB && prevB.type === 'table') xml += '<w:p/>';
          xml += tableXml(b.t, colL, bodySize); prevB = { bottom: b.t.box[3], type: 'table' };
        } else if (b.type === 'img') {
          var ext = b.im.ext, name = 'image' + idn + '.' + (ext === 'jpeg' ? 'jpeg' : 'png'), rid = 'rIdImg' + idn;
          media.push({ name: 'word/media/' + name, blob: b.im.blob }); rels.push('<Relationship Id="' + rid + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' + name + '"/>');
          var colW = p.W - ml - mr, w = Math.min(b.w, colW), h = b.h * w / b.w;
          var align = Math.abs(b.cx - (ml + (p.W - mr)) / 2) < colW * 0.08 && b.w < colW * 0.9 ? 'center' : 'left';
          xml += imageXml(rid, idn, w, h, align, Math.max(0, b.x0 - colL), before); idn++; stats.images++;
          prevB = { bottom: b.im.box[3], type: 'img' };
        } else if (b.type === 'note') { xml += '<w:p><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">' + esc(b.text) + '</w:t></w:r></w:p>'; }
      }
      if (p.scanned && !opts.ocr && !blocks.length) xml += '<w:p><w:r><w:rPr><w:i/></w:rPr><w:t xml:space="preserve">' + esc('Page ' + p.n + ' is a scanned image without text. Turn on “Recognise text in scanned pages” to convert it.') + '</w:t></w:r></w:p>';
      if (!xml) xml = '<w:p/>';
      if (opts.layout) {
        var sp = sectXml(p, { hdr: furniture.hdr, ftr: furniture.ftr, type: secType(), cols: inCols ? gw : 0 });
        if (isLast) body += xml + '%%LASTSECT%%' + sp; else body += xml + '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/>' + sp + '</w:pPr></w:p>';
      } else {
        /* editable: one flowing document; a new section only where the page size changes */
        var nx = pages[pi + 1];
        var sizeChange = nx && (Math.abs(nx.W - p.W) > 2 || Math.abs(nx.H - p.H) > 2);
        if (isLast) body += xml + '%%LASTSECT%%' + sectXml(p, { hdr: furniture.hdr, ftr: furniture.ftr });
        else if (sizeChange) body += xml + '<w:p><w:pPr>' + sectXml(p, { hdr: furniture.hdr, ftr: furniture.ftr }) + '</w:pPr></w:p>';
        else body += xml;
      }
      stats.pages++;
      await tick();
    }
    if (ocrState.worker) { try { await ocrState.worker.terminate(); } catch (e) {} }
    progress('Building the Word file', 0.92);
    body = body.replace('%%LASTSECT%%', '');
    var doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NS + '><w:body>' + body + '</w:body></w:document>';
    var files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
        (furniture.hdr ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : '') + (furniture.ftr ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : '') +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>' },
      { name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(opts.title || '') + '</dc:title><dcterms:created xsi:type="dcterms:W3CDTF">' + new Date().toISOString().replace(/\.\d+Z$/, 'Z') + '</dcterms:created></cp:coreProperties>' },
      { name: 'docProps/app.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Tarumak Studio PDF to Word</Application></Properties>' },
      { name: 'word/document.xml', data: doc },
      { name: 'word/styles.xml', data: stylesXml(bodyFam, bodySize) },
      { name: 'word/settings.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:defaultTabStop w:val="720"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>' },
      { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
        (furniture.hdr ? '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : '') + (furniture.ftr ? '<Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : '') + rels.join('') + '</Relationships>' }
    ];
    if (furniture.hdr) files.push({ name: 'word/header1.xml', data: hfXml('hdr', furniture.hdr.text, furniture.hdr.field ? furniture.hdr.pos : null) });
    if (furniture.ftr) files.push({ name: 'word/footer1.xml', data: hfXml('ftr', furniture.ftr.text, furniture.ftr.field ? furniture.ftr.pos : null) });
    for (var m = 0; m < media.length; m++) files.push({ name: media[m].name, data: new Uint8Array(await media[m].blob.arrayBuffer()), store: true });
    var blob = await zip(files);
    stats.header = !!furniture.hdr; stats.footer = !!furniture.ftr; stats.bodySize = bodySize; stats.bodyFont = bodyFam;
    return { blob: blob, stats: stats, docXml: doc };
  }
  /* Read the finished file back: every XML part must parse */
  async function check(blob) {
    var parts = await unzip(blob), dp = new DOMParser(), n = 0;
    ['[Content_Types].xml', 'word/document.xml', 'word/styles.xml', 'word/_rels/document.xml.rels', '_rels/.rels'].forEach(function (k) { if (!parts[k]) throw new Error('missing ' + k); });
    Object.keys(parts).forEach(function (k) {
      if (!/\.(xml|rels)$/.test(k)) return;
      var d = dp.parseFromString(new TextDecoder().decode(parts[k]), 'application/xml');
      if (d.getElementsByTagName('parsererror').length) throw new Error('invalid XML in ' + k);
      n++;
    });
    var doc = dp.parseFromString(new TextDecoder().decode(parts['word/document.xml']), 'application/xml');
    var W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    var paras = [].slice.call(doc.getElementsByTagNameNS(W, 'p'));
    return { parts: Object.keys(parts).length, xml: n, paragraphs: paras.length, tables: doc.getElementsByTagNameNS(W, 'tbl').length,
      text: paras.slice(0, 400).map(function (p) { var st = p.getElementsByTagNameNS(W, 'pStyle')[0]; return { h: st ? st.getAttribute('w:val') : '', t: [].map.call(p.getElementsByTagNameNS(W, 't'), function (t) { return t.textContent; }).join('') }; }).filter(function (x) { return x.t.trim(); }) };
  }

  /* ── 6. User interface ─────────────────────────────────────── */
  window.TarumakPdfToWord = function (panel, env) {
    var pdfjsLib = env.pdfjsLib;
    var S = { file: null, bytes: null, pdf: null, pages: 0, page: 1, pw: '', out: null, busy: false, cancel: false, scan: null };
    panel.innerHTML =
      '<div class="p2w">' +
      '<div class="drop pdf" id="p2wDrop" tabindex="0" role="button" aria-label="Drop a PDF here or click to browse">' +
        '<input type="file" id="p2wFile" accept="application/pdf,.pdf" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop a PDF here or click to browse</h3>' +
        '<p>It is converted into an editable Word document (.docx) on your device.</p>' +
        '<p class="d-trust">Runs locally in your browser. Nothing uploads.</p>' +
        '<div class="formats"><span class="chip">PDF</span><span class="chip">→ DOCX</span><span class="chip">Up to 200 MB</span></div></div>' +
      '<form class="sgp-pw" id="p2wPw" hidden><p><b>This PDF is password-protected.</b> Enter its password to open it. It is used only in this page.</p>' +
        '<div class="sgp-row"><input type="password" id="p2wPwIn" autocomplete="current-password" aria-label="PDF password" placeholder="Password">' +
        '<button class="btn btn-primary" type="submit">Open PDF</button><button class="btn btn-ghost" type="button" id="p2wPwCancel">Cancel</button></div></form>' +
      '<div id="p2wWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="p2wName"></b><span id="p2wMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="p2wReplace" type="button">Replace PDF</button><button class="btn btn-ghost" id="p2wRemove" type="button">Remove</button></div></div>' +
        '<div class="p2w-info" id="p2wInfo"></div>' +
        '<div class="sgp-layout">' +
          '<div class="sgp-viewer">' +
            '<div class="sgp-bar" role="toolbar" aria-label="Pages"><button class="sgp-ib" id="p2wPrev" type="button" aria-label="Previous page">&#8249;</button>' +
              '<span class="sgp-pg">Page <input id="p2wPage" type="number" min="1" value="1" aria-label="Page number"> of <span id="p2wPages">1</span></span>' +
              '<button class="sgp-ib" id="p2wNext" type="button" aria-label="Next page">&#8250;</button></div>' +
            '<div class="sgp-scroll"><div class="sgp-stage pnw-stage" id="p2wStage"><canvas id="p2wCanvas" aria-label="Preview of the PDF page"></canvas></div></div>' +
          '</div>' +
          '<div class="sgp-side">' +
            '<h3 class="sgp-h">Conversion settings</h3>' +
            '<div class="pnw-f"><span>Layout</span><div class="seg p2w-mode" role="radiogroup" aria-label="Layout">' +
              '<button type="button" class="active" data-m="layout" role="radio" aria-checked="true">Keep layout</button><button type="button" data-m="flow" role="radio" aria-checked="false">Editable text</button></div>' +
              '<small id="p2wModeNote">Page breaks, page sizes and two-column layouts are kept.</small></div>' +
            '<label class="sgp-chk"><input type="checkbox" id="p2wImg" checked> Include images</label>' +
            '<label class="sgp-chk"><input type="checkbox" id="p2wTbl" checked> Rebuild tables</label>' +
            '<label class="sgp-chk"><input type="checkbox" id="p2wHf" checked> Repeated top and bottom lines become header and footer</label>' +
            '<label class="sgp-chk"><input type="checkbox" id="p2wOcr" checked> Recognise text in scanned pages (OCR)</label>' +
            '<label class="pnw-f" id="p2wLangL"><span>OCR language</span><select id="p2wLang">' + OCR_LANGS.map(function (l) { return '<option value="' + l[0] + '">' + l[1] + '</option>'; }).join('') + '</select></label>' +
            '<div class="pnw-f"><span>Pages</span><div class="pnw-row"><select id="p2wScope"><option value="all">All pages</option><option value="some">Selected pages</option></select><input id="p2wList" type="text" placeholder="e.g. 1-5, 8" hidden aria-label="Pages to convert"></div></div>' +
            '<button class="btn btn-primary sgp-apply" id="p2wGo" type="button">Convert to Word</button>' +
            '<div class="p2w-prog" id="p2wProg" hidden><div class="p2w-bar"><i id="p2wBar"></i></div><p id="p2wStep" role="status"></p><button class="btn btn-ghost" id="p2wCancel" type="button">Cancel</button></div>' +
            '<div class="status" id="p2wSt" role="status"></div>' +
            '<div class="p2w-res" id="p2wRes" hidden></div>' +
          '</div>' +
        '</div>' +
      '</div></div>';
    var root = panel.firstChild, $ = function (s) { return root.querySelector(s); };
    root.__p2w = S;
    function status(m, e) { var el = $('#p2wSt'); el.className = 'status show' + (e ? ' err' : ''); el.textContent = m; }
    function clear() { var el = $('#p2wSt'); el.className = 'status'; el.textContent = ''; }
    var mode = 'layout';
    root.querySelectorAll('.p2w-mode button').forEach(function (b) {
      b.onclick = function () {
        mode = b.dataset.m; root.querySelectorAll('.p2w-mode button').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-checked', x === b); });
        $('#p2wModeNote').textContent = mode === 'layout' ? 'Page breaks, page sizes and two-column layouts are kept.' : 'One flowing document that is easiest to edit: no fixed page breaks, columns read one after the other.';
        invalidate();
      };
    });
    $('#p2wScope').onchange = function () { $('#p2wList').hidden = this.value !== 'some'; invalidate(); };
    $('#p2wOcr').onchange = function () { $('#p2wLangL').hidden = !this.checked; invalidate(); };
    ['#p2wImg', '#p2wTbl', '#p2wHf', '#p2wList', '#p2wLang'].forEach(function (id) { $(id).addEventListener('input', invalidate); $(id).addEventListener('change', invalidate); });
    function invalidate() { if (S.out) { S.out = null; $('#p2wRes').hidden = true; } }

    env.dropzone($('#p2wDrop'), $('#p2wFile'), function (fs) { if (fs && fs[0]) open(fs[0]); });
    $('#p2wReplace').onclick = function () { if (S.busy) return; $('#p2wFile').value = ''; $('#p2wFile').click(); };
    $('#p2wFile').addEventListener('change', function () { var f = this.files && this.files[0]; if (f && !$('#p2wWork').hidden) open(f); });
    $('#p2wRemove').onclick = function () { if (!S.busy) reset(); };
    $('#p2wPwCancel').onclick = reset;
    function reset() {
      if (S.pdf) try { S.pdf.destroy(); } catch (e) {}
      S.file = S.bytes = S.pdf = S.out = null; S.pw = ''; S.scan = null;
      $('#p2wWork').hidden = true; $('#p2wPw').hidden = true; $('#p2wDrop').hidden = false; $('#p2wFile').value = ''; $('#p2wRes').hidden = true; clear();
    }
    async function open(f) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { status('“' + f.name + '” is not a PDF. Choose a .pdf file.', 1); return; }
      if (f.size > MAX_PDF) { status('This PDF is ' + env.fmtBytes(f.size) + '. The limit is 200 MB. Split it with the PDF Splitter first.', 1); return; }
      var bytes = new Uint8Array(await f.arrayBuffer());
      if (String.fromCharCode.apply(null, bytes.subarray(0, Math.min(1024, bytes.length))).indexOf('%PDF-') < 0) { status('“' + f.name + '” does not contain PDF data. It may be damaged or another type of file.', 1); return; }
      reset(); S.file = f; S.bytes = bytes; await load('');
    }
    async function load(pw) {
      $('#p2wDrop').hidden = true; status('Opening the PDF…');
      try { env.ensurePdfWorker(); S.pdf = await pdfjsLib.getDocument({ data: S.bytes.slice(0), password: pw || undefined }).promise; }
      catch (e) {
        if (e && e.name === 'PasswordException') { $('#p2wPw').hidden = false; clear(); if (pw) status('That password is not correct. Try again.', 1); $('#p2wPwIn').value = ''; $('#p2wPwIn').focus(); return; }
        reset(); status('This PDF could not be opened. It may be damaged. Try opening and saving it again in a PDF viewer. (' + ((e && e.message) || e) + ')', 1); return;
      }
      S.pw = pw; $('#p2wPw').hidden = true; S.pages = S.pdf.numPages; S.page = 1;
      $('#p2wName').textContent = S.file.name; $('#p2wMeta').textContent = env.fmtBytes(S.file.size) + ' · ' + S.pages + (S.pages === 1 ? ' page' : ' pages') + (pw ? ' · password-protected' : '');
      $('#p2wPages').textContent = S.pages; $('#p2wPage').max = S.pages;
      $('#p2wWork').hidden = false; clear(); show(1); survey();
    }
    $('#p2wPw').addEventListener('submit', function (e) { e.preventDefault(); load($('#p2wPwIn').value); });
    /* Quick look at up to 20 pages: does the PDF have text, or is it scanned? */
    async function survey() {
      var pdf = S.pdf, n = Math.min(S.pages, 20), text = 0, scan = 0;
      for (var i = 1; i <= n; i++) {
        try { var pg = await pdf.getPage(i), tc = await pg.getTextContent(), c = tc.items.reduce(function (s, it) { return s + (it.str || '').replace(/\s/g, '').length; }, 0); if (c >= 25) text++; else scan++; } catch (e) {}
        if (pdf !== S.pdf) return;
      }
      S.scan = { n: n, text: text, scan: scan };
      $('#p2wInfo').innerHTML = '<p>' + (scan === 0 ? '✓ This PDF contains real text, so it can be converted directly.' : text === 0 ? 'This PDF looks scanned: its pages are images without a text layer. The text will be recognised with OCR, which takes longer and can contain mistakes.' : scan + ' of the first ' + n + ' pages look scanned. Those pages are recognised with OCR.') + '</p>';
    }
    var shown = 0;
    async function show(n) {
      S.page = Math.max(1, Math.min(S.pages, n | 0)); $('#p2wPage').value = S.page; $('#p2wPrev').disabled = S.page <= 1; $('#p2wNext').disabled = S.page >= S.pages;
      var my = ++shown, doc = S.pdf;
      try { await draw(my, doc); } catch (e) { /* the PDF was replaced or removed while its preview was being drawn */ }
    }
    async function draw(my, doc) {
      var pg = await doc.getPage(S.page), v1 = pg.getViewport({ scale: 1 }), avail = Math.max(240, $('.sgp-scroll', root) ? root.querySelector('.sgp-scroll').clientWidth - 24 : 500);
      var s = Math.min(avail / v1.width, 1.4), dpr = Math.min(window.devicePixelRatio || 1, 2), vp = pg.getViewport({ scale: s * dpr });
      var off = document.createElement('canvas'); off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
      await pg.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
      if (my !== shown || doc !== S.pdf) return;
      var cv = $('#p2wCanvas'); cv.width = off.width; cv.height = off.height; cv.getContext('2d').drawImage(off, 0, 0);
      cv.style.width = Math.round(v1.width * s) + 'px'; cv.style.height = Math.round(v1.height * s) + 'px';
      $('#p2wStage').style.width = cv.style.width; $('#p2wStage').style.height = cv.style.height;
    }
    var rz = 0, lastW = 0;
    window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(function () { var w = root.querySelector('.sgp-scroll').clientWidth; if (S.pdf && !$('#p2wWork').hidden && Math.abs(w - lastW) > 30) { lastW = w; show(S.page); } }, 250); });
    $('#p2wPrev').onclick = function () { show(S.page - 1); };
    $('#p2wNext').onclick = function () { show(S.page + 1); };
    $('#p2wPage').onchange = function () { show(+this.value || 1); };

    function pageList() {
      if ($('#p2wScope').value !== 'some') return Array.from({ length: S.pages }, function (_, i) { return i + 1; });
      var out = {}; String($('#p2wList').value).split(/[,;\s]+/).forEach(function (t) { var m = t.match(/^(\d+)(?:-(\d+))?$/); if (!m) return; var a = +m[1], b = m[2] ? +m[2] : a; if (a > b) { var x = a; a = b; b = x; } for (var i = a; i <= b; i++) if (i >= 1 && i <= S.pages) out[i] = 1; });
      return Object.keys(out).map(Number).sort(function (a, b) { return a - b; });
    }
    $('#p2wGo').onclick = async function () {
      if (S.busy || !S.pdf) return;
      var list = pageList(); if (!list.length) { status('Enter the pages to convert, for example “1-5, 8”.', 1); return; }
      S.busy = true; S.cancel = false; S.out = null; clear(); $('#p2wRes').hidden = true; $('#p2wGo').disabled = true; $('#p2wProg').hidden = false;
      var opts = { pages: list, layout: mode === 'layout', images: $('#p2wImg').checked, tables: $('#p2wTbl').checked, hf: $('#p2wHf').checked, ocr: $('#p2wOcr').checked, lang: $('#p2wLang').value, title: S.file.name.replace(/\.pdf$/i, '') };
      var t0 = performance.now();
      function progress(step, f) { $('#p2wStep').textContent = step + '…'; $('#p2wBar').style.width = Math.round(f * 100) + '%'; }
      try {
        var r = await convert(env, S.pdf, opts, progress, function () { return S.cancel; });
        progress('Checking the Word file', 0.97);
        var chk = await check(r.blob);
        if (!chk.text.length && !r.stats.images) throw new Error(r.stats.scannedSkipped ? 'no text was found. The pages are scanned images; turn on OCR to recognise their text.' : 'no text was found in the selected pages.');
        S.out = { blob: r.blob, stats: r.stats, chk: chk, ms: performance.now() - t0, opts: opts };
        result();
      } catch (e) {
        if (e && e.message === 'cancelled') status('Conversion cancelled.');
        else status('The conversion did not finish: ' + ((e && e.message) || e) + ' Try “Editable text”, fewer pages, or turn off OCR.', 1);
      } finally { S.busy = false; $('#p2wGo').disabled = false; $('#p2wProg').hidden = true; }
    };
    $('#p2wCancel').onclick = function () { S.cancel = true; $('#p2wStep').textContent = 'Cancelling…'; };
    function result() {
      var o = S.out, st = o.stats, conf = st.ocrConf.length ? Math.round(st.ocrConf.reduce(function (a, b) { return a + b; }, 0) / st.ocrConf.length) : null;
      var pl = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
      var facts = [pl(st.pages, 'page'), pl(st.paras, 'paragraph'), pl(st.headings, 'heading'), pl(st.tables, 'table'), pl(st.images, 'image')];
      if (st.columns) facts.push(st.columns + ' two-column ' + (st.columns === 1 ? 'page' : 'pages'));
      if (st.header || st.footer) facts.push((st.header && st.footer ? 'header and footer' : st.header ? 'header' : 'footer'));
      var notes = [];
      if (st.ocrPages) notes.push(st.ocrPages + (st.ocrPages === 1 ? ' page was' : ' pages were') + ' read with OCR (average confidence ' + conf + '%). Check names and numbers against the original.');
      if (st.ocrFailed) notes.push(pl(st.ocrFailed, 'page') + ' could not be recognised.');
      if (st.scannedSkipped) notes.push(pl(st.scannedSkipped, 'scanned page') + (st.scannedSkipped === 1 ? ' was' : ' were') + ' not recognised because OCR is turned off' + (o.opts.images ? '; their images are included.' : '.'));
      var preview = o.chk.text.slice(0, 14).map(function (p) { var h = /^Heading(\d)/.exec(p.h); return h ? '<b class="p2w-h' + h[1] + '">' + html(p.t.slice(0, 120)) + '</b>' : '<span>' + html(p.t.slice(0, 160)) + (p.t.length > 160 ? '…' : '') + '</span>'; }).join('');
      var box = $('#p2wRes');
      box.innerHTML = '<h4>Your Word document is ready</h4><p class="p2w-facts">' + facts.join(' · ') + '</p>' +
        '<p class="p2w-size">' + env.fmtBytes(S.file.size) + ' PDF → ' + env.fmtBytes(o.blob.size) + ' DOCX · ' + (o.ms / 1000).toFixed(1) + ' s</p>' +
        (notes.length ? '<div class="sgp-warn">' + notes.map(function (n) { return '<p>' + html(n) + '</p>'; }).join('') + '</div>' : '') +
        '<div class="p2w-peek" aria-label="Start of the converted text">' + preview + '</div>' +
        '<button class="btn btn-primary sgp-apply" id="p2wDl" type="button">Download Word (.docx)</button>';
      box.hidden = false;
      $('#p2wDl').onclick = function () { env.download(o.blob, S.file.name.replace(/\.pdf$/i, '') + '.docx'); };
    }
    root.__p2wApi = { convert: function (opts) { return convert(env, S.pdf, Object.assign({ pages: pageList(), layout: true, images: true, tables: true, hf: true, ocr: true, lang: 'eng' }, opts || {}), function () {}, function () { return false; }); }, check: check, unzip: unzip, state: S };
  };
})();
