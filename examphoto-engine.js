/* examphoto-engine.js — Exam Photo and Signature Resizer (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['exam-photo-signature-resizer'] in
 * image-tools.js. Everything runs in the browser; no image is uploaded.
 *
 * EXAMS is the single source of the sizes: the tool uses it, and
 * build-tool-pages.js prints the same data as the table on the page.
 * RULE: only figures read in the examining body's own document go in here,
 * with that document named in `src`. If a body gives no pixel size, `px` is
 * left out and w/h are our own sensible choice, labelled as such.
 */
(function (root) {
  'use strict';

  /* item: [kind, label, w, h, min KB, max KB, { px: official pixel text, dpi, note }] */
  var EXAMS = {
    ibps: {
      name: 'IBPS (PO, SO, RRB)', short: 'ibps',
      src: 'IBPS detailed notifications CRP PO/MT-XV, CRP SPL-XVI and CRP RRBs-XV',
      items: [
        ['photo', 'Photo', 200, 230, 20, 50, { px: '200 × 230 px (preferred)' }],
        ['signature', 'Signature', 140, 60, 10, 20, { px: '140 × 60 px (preferred)', note: 'Black ink on white paper, not in capital letters.' }],
        ['thumb', 'Left thumb impression', 240, 240, 20, 50, { px: '240 × 240 px at 200 DPI', dpi: 200, note: 'Black or blue ink on white paper.' }],
        ['declaration', 'Handwritten declaration', 800, 400, 50, 100, { px: '800 × 400 px at 200 DPI', dpi: 200, note: 'In your own handwriting, in English, black ink, not in capital letters.' }]
      ]
    },
    ssc: {
      name: 'SSC CGL', short: 'ssc',
      src: 'SSC CGL 2026 notice of 21 May 2026, paragraphs 9.4 to 9.6',
      note: 'SSC takes your photo live in the application, so there is no photo file to prepare. The notice says 6.0 × 2.0 cm for the signature in the main text and 4.0 × 2.0 cm in one annexure; this tool uses 6.0 × 2.0 cm.',
      items: [['signature', 'Signature', 472, 157, 10, 20, { px: 'about 6.0 × 2.0 cm', dpi: 200, note: '6.0 × 2.0 cm at 200 DPI. SSC gives no pixel size.' }]]
    },
    upsc: {
      name: 'UPSC', short: '',
      src: 'UPSC “Instructions for uploading the photo & signature” and the online application FAQ',
      note: 'UPSC also takes a live photo and compares it with the one you upload.',
      items: [
        ['photo', 'Photo', 700, 900, 20, 200, { px: '550 to 1,000 px wide and high (FAQ)', note: 'Plain white background. Your face must fill at least 75% of the photo.' }],
        ['signature', 'Triple signature', 500, 500, 20, 100, { px: '350 to 500 px', note: 'Sign three times, one below the other, in black ink on plain white paper.' }]
      ]
    },
    neet: {
      name: 'NEET UG', short: 'neet',
      src: 'NTA NEET (UG) 2026 information bulletin, pages 21 and 22',
      note: 'The bulletin gives two size limits for finger and thumb impressions, 10–200 KB and 50–300 KB. This tool aims for 50–200 KB, which meets both.',
      items: [
        ['photo', 'Photo', 413, 531, 10, 200, { note: 'White background, face about 80% of the photo, ears visible, no mask.' }],
        ['signature', 'Signature', 560, 240, 10, 100, {}],
        ['thumb', 'Finger and thumb impressions', 900, 600, 50, 200, { kb: '10–200 KB and 50–300 KB (the bulletin gives both)', note: 'Left and right hand fingers and thumbs, clearly legible.' }]
      ]
    },
    jee: {
      name: 'JEE Main', short: 'jee-main',
      src: 'NTA JEE (Main) 2026 information bulletin, page 10',
      items: [
        ['photo', 'Photo', 413, 531, 10, 200, { note: 'Colour photo, white background, face about 80% of the photo, ears visible.' }],
        ['signature', 'Signature', 560, 240, 10, 100, {}]
      ]
    },
    cuet: {
      name: 'CUET UG', short: 'cuet',
      src: 'NTA CUET (UG) 2026 information bulletin, page 10',
      items: [
        ['photo', 'Photo', 413, 531, 10, 200, { note: 'Colour photo, white background, face about 80% of the photo, ears visible.' }],
        ['signature', 'Signature', 560, 240, 10, 50, {}]
      ]
    },
    ugcnet: {
      name: 'UGC-NET', short: 'ugc-net',
      src: 'NTA UGC-NET December 2026 information bulletin, page 32',
      note: 'The application also takes a live photo.',
      items: [
        ['photo', 'Photo', 413, 531, 10, 200, { note: 'White background, face about 80% of the photo, ears visible, no mask.' }],
        ['signature', 'Signature', 560, 240, 10, 50, {}]
      ]
    },
    custom: {
      name: 'Other form (enter the size)', short: 'form', src: '',
      items: [['photo', 'Photo', 413, 531, 20, 50, {}], ['signature', 'Signature', 280, 120, 10, 20, {}]]
    }
  };
  if (typeof module !== 'undefined' && module.exports) { module.exports = { EXAMS: EXAMS }; return; }

  var MAX_FILE = 60 * 1048576, MAX_SIDE = 2400;
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  /* Not toBlob: it waits for an idle moment, which can take many seconds.
     The pause lets the page breathe between tries on large sizes. */
  function toJpeg(c, q) {
    return new Promise(function (ok, no) {
      setTimeout(function () {
        try {
          var t = atob(c.toDataURL('image/jpeg', q).split(',')[1]), u = new Uint8Array(t.length);
          for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i);
          ok(new Blob([u], { type: 'image/jpeg' }));
        } catch (e) { no(new Error('The browser could not create the image. Try a smaller size.')); }
      }, 0);
    });
  }

  /* ── Paper cleaning: divide by the paper's own brightness, so shadows and
     yellow light go away, then stretch the contrast. Also finds the ink. ── */
  function cleanPaper(src) {
    var w = src.width, h = src.height, out = canvas(w, h), x = out.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0);
    var im = x.getImageData(0, 0, w, h), d = im.data;
    var bs = Math.max(12, Math.round(Math.min(w, h) / 20)), gw = Math.ceil(w / bs), gh = Math.ceil(h / bs), bg = new Float32Array(gw * gh * 3);
    var gx, gy, px, py, c, i;
    for (gy = 0; gy < gh; gy++) for (gx = 0; gx < gw; gx++) {
      var x1 = Math.min(w, (gx + 1) * bs), y1 = Math.min(h, (gy + 1) * bs), hist = new Uint32Array(256), n = 0, lum;
      for (py = gy * bs; py < y1; py += 2) for (px = gx * bs; px < x1; px += 2) { i = (py * w + px) * 4; hist[(d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8]++; n++; }
      var need = n * 0.3, t = 255, acc = 0; while (t > 0 && (acc += hist[t]) < need) t--;
      var s = [0, 0, 0], m = 0;
      for (py = gy * bs; py < y1; py += 2) for (px = gx * bs; px < x1; px += 2) { i = (py * w + px) * 4; lum = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; if (lum >= t) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; m++; } }
      for (c = 0; c < 3; c++) bg[(gy * gw + gx) * 3 + c] = m ? s[c] / m : 255;
    }
    /* A cell full of ink reads too dark: take the brighter neighbours, then smooth */
    function pass(fn) {
      var o = new Float32Array(bg.length);
      for (gy = 0; gy < gh; gy++) for (gx = 0; gx < gw; gx++) for (c = 0; c < 3; c++) {
        var v = [];
        for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var yy = clamp(gy + a, 0, gh - 1), xx = clamp(gx + b, 0, gw - 1); v.push(bg[(yy * gw + xx) * 3 + c]); }
        o[(gy * gw + gx) * 3 + c] = fn(v);
      }
      bg = o;
    }
    pass(function (v) { v.sort(function (p, q) { return p - q; }); return v[6]; });
    pass(function (v) { return v.reduce(function (p, q) { return p + q; }, 0) / 9; });
    var ink = new Uint8Array(w * h);
    for (py = 0; py < h; py++) {
      var fy = clamp((py + 0.5) / bs - 0.5, 0, gh - 1), y0 = fy | 0, y2 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
      for (px = 0; px < w; px++) {
        var fx = clamp((px + 0.5) / bs - 0.5, 0, gw - 1), x0 = fx | 0, x2 = Math.min(gw - 1, x0 + 1), tx = fx - x0, lo = 9, rr = [0, 0, 0];
        i = (py * w + px) * 4;
        for (c = 0; c < 3; c++) {
          var g = (bg[(y0 * gw + x0) * 3 + c] * (1 - tx) + bg[(y0 * gw + x2) * 3 + c] * tx) * (1 - ty) + (bg[(y2 * gw + x0) * 3 + c] * (1 - tx) + bg[(y2 * gw + x2) * 3 + c] * tx) * ty;
          var r = d[i + c] / Math.max(24, g); if (r < lo) lo = r;
          rr[c] = r;
        }
        /* Stretch the brightness and keep the hue, so blue ink stays blue */
        var rl = Math.max(0.02, rr[0] * 0.3 + rr[1] * 0.59 + rr[2] * 0.11), t2 = clamp((rl - 0.14) / 0.72, 0, 1), k2 = t2 >= 1 ? 9 : t2 / rl;
        for (c = 0; c < 3; c++) d[i + c] = clamp(rr[c] * k2, 0, 1) * 255;
        if (lo < 0.66) ink[py * w + px] = 1;
      }
    }
    var found = inkBox(ink, w, h);
    /* The table around the paper is not part of the writing: paint it white */
    if (found && found.drop.length) for (py = 0; py < h; py++) for (px = 0; px < w; px++) if (found.mask[(py / found.cs | 0) * found.gw + (px / found.cs | 0)]) { i = (py * w + px) * 4; d[i] = d[i + 1] = d[i + 2] = 255; }
    x.putImageData(im, 0, 0);
    return { canvas: out, box: found };
  }
  /* Bounding box of the writing. Small specks and marks that touch the edge
     of the picture (table, paper edge) are ignored when there is more ink. */
  function inkBox(ink, w, h) {
    var cs = Math.max(4, Math.round(Math.max(w, h) / 110)), gw = Math.ceil(w / cs), gh = Math.ceil(h / cs), g = new Uint32Array(gw * gh), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (ink[y * w + x]) g[(y / cs | 0) * gw + (x / cs | 0)]++;
    var seen = new Uint8Array(gw * gh), parts = [];
    for (var k = 0; k < g.length; k++) {
      if (seen[k] || g[k] < 2) continue;
      var st = [k], p = { n: 0, cells: [], x0: gw, y0: gh, x1: 0, y1: 0 }; seen[k] = 1;
      while (st.length) {
        var q = st.pop(), qx = q % gw, qy = q / gw | 0;
        p.n += g[q]; p.cells.push(q); p.x0 = Math.min(p.x0, qx); p.x1 = Math.max(p.x1, qx); p.y0 = Math.min(p.y0, qy); p.y1 = Math.max(p.y1, qy);
        for (var a = -2; a <= 2; a++) for (var b = -2; b <= 2; b++) { var nx = qx + b, ny = qy + a, j = ny * gw + nx; if (nx >= 0 && ny >= 0 && nx < gw && ny < gh && !seen[j] && g[j] >= 2) { seen[j] = 1; st.push(j); } }
      }
      p.edge = p.x0 === 0 || p.y0 === 0 || p.x1 === gw - 1 || p.y1 === gh - 1;
      parts.push(p);
    }
    /* Dropped: solid areas at the edge, or edge marks smaller than the writing */
    var most = 0, drop = [], mask = new Uint8Array(gw * gh);
    parts.forEach(function (p) { if (!p.edge) most = Math.max(most, p.n); });
    if (most >= 40) drop = parts.filter(function (p) { return p.edge && (p.n / (p.cells.length * cs * cs) > 0.5 || p.n < most); });
    var use = parts.filter(function (p) { return drop.indexOf(p) < 0; });
    if (!use.length) return null;
    drop.forEach(function (p) { p.cells.forEach(function (q) { for (var a = -1; a <= 1; a++) for (var b = -1; b <= 1; b++) { var xx = q % gw + b, yy = (q / gw | 0) + a; if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) mask[yy * gw + xx] = 1; } }); });
    var top = Math.max.apply(null, use.map(function (p) { return p.n; }));
    if (top < 40) return null;
    use = use.filter(function (p) { return p.n > top * 0.03; });
    var bx = { x0: gw, y0: gh, x1: 0, y1: 0 };
    use.forEach(function (p) { bx.x0 = Math.min(bx.x0, p.x0); bx.y0 = Math.min(bx.y0, p.y0); bx.x1 = Math.max(bx.x1, p.x1); bx.y1 = Math.max(bx.y1, p.y1); });
    return { drop: drop, mask: mask, cs: cs, gw: gw, x: bx.x0 * cs, y: bx.y0 * cs, w: Math.min(w, (bx.x1 + 1) * cs) - bx.x0 * cs, h: Math.min(h, (bx.y1 + 1) * cs) - bx.y0 * cs };
  }

  /* ── JPG in a size range. The picture's pixel size never changes. Limits
     hold whether the form counts 1,000 or 1,024 bytes to a KB. ── */
  async function encode(c, minKb, maxKb, dpi) {
    var min = minKb * 1024, max = maxKb * 1000, lo = 5, hi = 96, best = null;
    if (min > max) { min = minKb * 1000; max = maxKb * 1024; }
    while (lo <= hi) {
      var q = (lo + hi) >> 1, b = await toJpeg(c, q / 100);
      if (b.size <= max) { best = { blob: b, q: q }; lo = q + 1; } else hi = q - 1;
    }
    if (!best) { b = await toJpeg(c, 0.05); return { size: b.size, fail: true }; }
    var u = new Uint8Array(await best.blob.arrayBuffer()), pad = 0;
    if (u[2] === 0xFF && u[3] === 0xE0 && u[6] === 0x4A) { u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; }
    var parts = [u];
    if (u.length < min) {
      /* Too small for the form: add JPG comment blocks, which viewers ignore */
      var gap = Math.min(max, min + 64) - u.length, at = u[3] === 0xE0 ? 4 + (u[4] << 8 | u[5]) : 2, segs = [];
      pad = gap;
      while (gap > 0) { var n = Math.min(gap, 65537); if (gap - n > 0 && gap - n < 4) n -= 4; n = Math.max(4, n); var s = new Uint8Array(n); s.fill(32); s[0] = 0xFF; s[1] = 0xFE; s[2] = (n - 2) >> 8; s[3] = (n - 2) & 255; segs.push(s); gap -= n; }
      parts = [u.subarray(0, at)].concat(segs, [u.subarray(at)]);
    }
    var blob = new Blob(parts, { type: 'image/jpeg' });
    return { blob: blob, size: blob.size, q: best.q, pad: pad };
  }

  root.TarumakExamPhoto = function (panel, env) {
    var S = { exam: 'ibps', item: 0, files: {}, run: 0 }, timer = 0, url = '', pts = {}, pinch = null;
    panel.__exr = S;
    var opts = Object.keys(EXAMS).map(function (k) { return '<option value="' + k + '">' + esc(EXAMS[k].name) + '</option>'; }).join('');
    panel.innerHTML =
      '<div class="exr">' +
      '<div class="exr-top"><label class="pnw-f" for="exrExam"><b>1. Choose your exam</b><select id="exrExam">' + opts + '</select></label>' +
        '<div class="pnw-f"><b id="exrItemL">2. Choose what to prepare</b><div class="seg exr-items" id="exrItems" role="group" aria-labelledby="exrItemL"></div></div></div>' +
      '<div class="exr-custom" id="exrCustom" hidden>' +
        [['W', 'Width (px)', 10, 4000], ['H', 'Height (px)', 10, 4000], ['Min', 'Smallest size (KB)', 0, 5000], ['Max', 'Largest size (KB)', 2, 5000]].map(function (f) {
          return '<label><span>' + f[1] + '</span><input type="number" inputmode="numeric" id="exr' + f[0] + '" min="' + f[2] + '" max="' + f[3] + '" step="1"></label>'; }).join('') + '</div>' +
      '<div class="exr-spec" id="exrSpec"></div>' +
      '<div class="drop" id="exrDrop" tabindex="0" role="button"><input type="file" id="exrFile" accept="image/*" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3 id="exrDropT"></h3><p id="exrDropP"></p><p class="d-trust">Runs in your browser. Your image is not uploaded.</p></div>' +
      '<div class="status" id="exrSt" role="status"></div>' +
      '<div class="exr-work" id="exrWork" hidden>' +
        '<div class="exr-edit">' +
          '<div class="exr-stage" id="exrStage" tabindex="0" role="group" aria-label="Crop. Drag to move the image, pinch or scroll to zoom. Arrow keys move it, plus and minus zoom."><canvas id="exrCv" aria-hidden="true"></canvas><i class="exr-face" id="exrFace"></i></div>' +
          '<p class="exr-hint">Drag to move. Pinch, scroll or use the slider to zoom.</p>' +
          '<label class="ppm-sl"><span>Zoom</span><input type="range" id="exrZ" min="0" max="1000" step="1"></label>' +
          '<label class="ppm-sl"><span>Straighten <output id="exrAv">0°</output></span><input type="range" id="exrA" min="-15" max="15" step="0.5" value="0"></label>' +
          '<div class="exr-btns"><button class="btn btn-ghost" type="button" id="exrRl">&#8630; Rotate left</button><button class="btn btn-ghost" type="button" id="exrRr">Rotate right &#8631;</button><button class="btn btn-ghost" type="button" id="exrFit">Reset crop</button></div>' +
          '<label class="sgp-chk" id="exrCleanL"><input type="checkbox" id="exrClean"> Clean the paper: white background, darker ink</label>' +
        '</div>' +
        '<div class="exr-out"><b class="exr-h">Your file</b><div class="exr-prev"><img id="exrImg" alt="Preview of the finished file"></div><ul class="exr-checks" id="exrChecks" aria-live="polite"></ul>' +
          '<button class="btn btn-primary" type="button" id="exrDl" disabled>Download JPG</button><button class="btn btn-ghost" type="button" id="exrNew">Use another image</button><p class="exr-hint" id="exrNote"></p></div>' +
      '</div></div>';
    var $ = function (id) { return panel.querySelector('#exr' + id); };
    var cv = $('Cv'), stage = $('Stage'), st = $('St');
    function say(m, err) { st.className = 'status' + (m ? ' show' : '') + (err ? ' err' : ''); st.textContent = m || ''; }
    function spec() { var a = EXAMS[S.exam].items[S.item]; return { kind: a[0], label: a[1], w: a[2], h: a[3], min: a[4], max: a[5], o: a[6] }; }
    function cur() { return S.files[spec().kind]; }

    /* ── Choosing ── */
    function paintItems() {
      $('Items').innerHTML = EXAMS[S.exam].items.map(function (a, i) { return '<button type="button" data-i="' + i + '" class="' + (i === S.item ? 'active' : '') + '" aria-pressed="' + (i === S.item) + '">' + esc(a[1]) + '</button>'; }).join('');
    }
    function paintSpec() {
      var e = EXAMS[S.exam], s = spec(), h;
      $('Custom').hidden = S.exam !== 'custom';
      if (S.exam === 'custom') { $('W').value = s.w; $('H').value = s.h; $('Min').value = s.min; $('Max').value = s.max; h = '<p>Copy the numbers from the instructions of your form. Leave the smallest size at 0 if the form gives none.</p>'; }
      else {
        h = '<dl><div><dt>File</dt><dd>JPG, ' + (s.o.kb || s.min + '–' + s.max + ' KB') + '</dd></div><div><dt>Official size</dt><dd>' + esc(s.o.px || 'No pixel size given') + '</dd></div><div><dt>This tool makes</dt><dd>' + s.w + ' × ' + s.h + ' px</dd></div></dl>' +
          (s.o.note ? '<p>' + esc(s.o.note) + '</p>' : '') + (e.note ? '<p>' + esc(e.note) + '</p>' : '') + '<p class="exr-src">Source: ' + esc(e.src) + '. Rules can change, so check the notice for your own exam.</p>';
      }
      $('Spec').innerHTML = h;
      var what = s.label.toLowerCase();
      $('DropT').textContent = 'Add your ' + what;
      $('DropP').textContent = s.kind === 'photo' ? 'Drop a photo here, or tap to choose one or take a picture.' : 'Drop a scan or photo of it here, or tap to choose one or take a picture.';
      $('Drop').setAttribute('aria-label', 'Add your ' + what + '. Drop an image here or press Enter to choose one.');
    }
    function show() {
      S.run++; clearTimeout(timer); say('');
      paintItems(); paintSpec();
      var f = cur(), s = spec();
      $('Drop').style.display = f ? 'none' : ''; $('Work').hidden = !f;
      if (!f) return;
      $('CleanL').hidden = s.kind === 'photo'; $('Clean').checked = f.clean; $('Face').hidden = s.kind !== 'photo';
      f.view = null; place(f, s); draw();
    }

    /* ── Image and view. View: s = output px per source px, x/y = offset of
       the image centre from the output centre, r = quarter turns, a = angle ── */
    function active(f) { return f.clean ? f.cleaned.canvas : f.src; }
    function rotv(x, y, deg) { var t = deg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); return [x * c - y * s, x * s + y * c]; }
    function size(f) { var a = active(f), odd = (f.r || 0) % 2; return odd ? [a.height, a.width] : [a.width, a.height]; }
    function limits(f, s) { var z = size(f), fit = Math.min(s.w / z[0], s.h / z[1]), cover = Math.max(s.w / z[0], s.h / z[1]); return [fit * 0.6, Math.max(cover * 8, fit * 12)]; }
    function place(f, s) {
      var a = active(f), z = size(f), b = f.clean && f.cleaned.box, v = { s: 0, x: 0, y: 0, a: 0 };
      if (b) {
        var odd = (f.r || 0) % 2, bw = odd ? b.h : b.w, bh = odd ? b.w : b.h;
        v.s = Math.min(s.w * 0.92 / bw, s.h * 0.88 / bh);
        var p = rotv((a.width / 2 - (b.x + b.w / 2)) * v.s, (a.height / 2 - (b.y + b.h / 2)) * v.s, (f.r || 0) * 90); v.x = p[0]; v.y = p[1];
      } else v.s = s.kind === 'photo' ? Math.max(s.w / z[0], s.h / z[1]) : Math.min(s.w / z[0], s.h / z[1]);
      var l = limits(f, s); v.s = clamp(v.s, l[0], l[1]); f.view = v;
    }
    function render(x, k, f) {
      var s = spec(), v = f.view, a = active(f), src = a, sc = v.s * k, lv = f.mips || (f.mips = {}), key = f.clean ? 'c' : 'o', n = 1;
      /* Shrink in halves first: one big jump looks jagged */
      while (sc * 2 * n <= 1 && Math.min(a.width, a.height) / (n * 2) > 8) {
        n *= 2; var id = key + n;
        if (!lv[id]) { var m = canvas(src.width / 2, src.height / 2), mx = m.getContext('2d'); mx.imageSmoothingQuality = 'high'; mx.drawImage(src, 0, 0, m.width, m.height); lv[id] = m; }
        src = lv[id];
      }
      x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
      x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.translate(x.canvas.width / 2 + v.x * k, x.canvas.height / 2 + v.y * k); x.rotate(((f.r || 0) * 90 + v.a) * Math.PI / 180);
      var dw = a.width * sc, dh = a.height * sc; x.drawImage(src, -dw / 2, -dh / 2, dw, dh);
      x.setTransform(1, 0, 0, 1, 0, 0);
      return s;
    }
    function draw() {
      var f = cur(); if (!f) return;
      var s = spec(), box = stage.parentNode.clientWidth || 320, w = Math.min(box, 560, 400 * s.w / s.h), dpr = Math.min(2, window.devicePixelRatio || 1);
      stage.style.width = w + 'px'; stage.style.height = w * s.h / s.w + 'px';
      cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr * s.h / s.w);
      render(cv.getContext('2d'), cv.width / s.w, f);
      var l = limits(f, s); $('Z').value = Math.round(1000 * Math.log(f.view.s / l[0]) / Math.log(l[1] / l[0]));
      $('A').value = f.view.a; $('Av').textContent = f.view.a + '°';
      f.out = null; $('Dl').disabled = true; $('Img').style.opacity = 0.25; $('Checks').innerHTML = '<li>Updating…</li>'; clearTimeout(timer); timer = setTimeout(make, 220);
    }
    function zoomTo(ns, cx, cy) {
      var f = cur(), l = limits(f, spec()), v = f.view; ns = clamp(ns, l[0], l[1]); var k = ns / v.s;
      cx = cx || 0; cy = cy || 0; v.x = cx + (v.x - cx) * k; v.y = cy + (v.y - cy) * k; v.s = ns; keep(f); draw();
    }
    function keep(f) { var s = spec(), z = size(f), v = f.view; v.x = clamp(v.x, -(s.w + z[0] * v.s) / 2 * 0.9, (s.w + z[0] * v.s) / 2 * 0.9); v.y = clamp(v.y, -(s.h + z[1] * v.s) / 2 * 0.9, (s.h + z[1] * v.s) / 2 * 0.9); }

    /* ── The finished file ── */
    function make() {
      var f = cur(), s = spec(), id = ++S.run; if (!f) return;
      if (!(s.w >= 10 && s.h >= 10 && s.w <= 4000 && s.h <= 4000 && s.max >= 2 && s.min >= 0 && s.min < s.max)) { say('Check the numbers: the width and height must be 10 to 4,000 px, and the largest KB must be above the smallest.', 1); $('Checks').innerHTML = ''; return; }
      say('');
      var c = canvas(s.w, s.h); render(c.getContext('2d'), 1, f);
      encode(c, s.min, s.max, s.o.dpi || 300).then(function (r) {
        if (id !== S.run) return;
        var row = function (ok, t) { return '<li class="' + (ok ? 'ok' : 'no') + '"><span aria-hidden="true">' + (ok ? '✓' : '!') + '</span>' + t + '</li>'; };
        if (r.fail) { f.out = null; $('Img').removeAttribute('src'); $('Checks').innerHTML = row(false, s.w + ' × ' + s.h + ' px cannot fit in ' + s.max + ' KB. The smallest possible is about ' + Math.ceil(r.size / 1000) + ' KB.'); return; }
        f.out = r;
        if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(r.blob);
        var im = $('Img'); im.src = url; im.style.opacity = 1; im.width = s.w; im.height = s.h;
        var h = row(true, 'JPG file') + row(true, s.w + ' × ' + s.h + ' px') + row(true, (r.size / 1024).toFixed(1) + ' KB (allowed: ' + s.min + '–' + s.max + ' KB)');
        if (f.view.s > 1.4) h += row(false, 'Your image is small and had to be enlarged, so it may look soft. Use a larger one if you can.');
        if (f.clean && !f.cleaned.box) h += row(false, 'No writing was found in this picture. Check that it shows your ' + esc(s.label.toLowerCase()) + '.');
        $('Checks').innerHTML = h; $('Dl').disabled = false;
        $('Note').textContent = (r.pad ? 'The picture itself is smaller than ' + s.min + ' KB, so harmless filler data was added to reach the minimum. ' : '') + (s.kind === 'photo' ? 'The background is not changed.' : '');
        if (s.kind === 'photo') $('Note').insertAdjacentHTML('beforeend', ' Need it plain white? Use the <a href="/passport-photo-maker">Passport Photo Maker</a> first.');
      }).catch(function (e) { if (id === S.run) say(e.message, 1); });
    }

    /* ── Loading ── */
    function open(list) {
      var file = list && list[0], s = spec(), kind = s.kind; $('File').value = ''; if (!file) return;
      if (!file.size) { say('This file is empty.', 1); return; }
      if (file.size > MAX_FILE) { say('This file is larger than 60 MB. Choose a smaller one.', 1); return; }
      say('Opening the image…');
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var k = Math.min(1, MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight)), c = canvas(im.naturalWidth * k, im.naturalHeight * k), x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
        var f = { src: c, r: 0, clean: false };
        if (kind !== 'photo') { f.cleaned = cleanPaper(c); f.clean = kind !== 'thumb'; }
        S.files[kind] = f;
        if (window._ga) window._ga('exam_photo_open', { exam: S.exam, item: kind });
        if (spec().kind === kind) show();
      };
      im.onerror = function () { URL.revokeObjectURL(u); say(/\.hei[cf]$/i.test(file.name) ? 'This browser cannot open HEIC photos. Convert it with our HEIC to JPG tool first.' : 'This image could not be opened. Use a JPG, PNG or WebP image.', 1); };
      im.src = u;
    }
    env.dropzone($('Drop'), $('File'), open);
    ['dragover', 'drop'].forEach(function (ev) { $('Work').addEventListener(ev, function (e) { e.preventDefault(); if (ev === 'drop') open(e.dataTransfer.files); }); });

    /* ── Controls ── */
    $('Exam').onchange = function () {
      var kind = spec().kind; S.exam = this.value; var it = EXAMS[S.exam].items; S.item = 0;
      it.forEach(function (a, i) { if (a[0] === kind) S.item = i; }); show();
    };
    $('Items').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; S.item = +b.dataset.i; show(); var n = $('Items').children[S.item]; n && n.focus(); };
    [['W', 2], ['H', 3], ['Min', 4], ['Max', 5]].forEach(function (p) {
      $(p[0]).addEventListener('change', function () { EXAMS.custom.items[S.item][p[1]] = Math.round(+this.value || 0); var f = cur(), s = spec(); if (f && s.w >= 10 && s.h >= 10 && s.w <= 4000 && s.h <= 4000) { if (p[1] < 4) place(f, s); draw(); } else if (f) make(); });
    });
    $('Z').oninput = function () { var l = limits(cur(), spec()); zoomTo(l[0] * Math.pow(l[1] / l[0], this.value / 1000)); };
    $('A').oninput = function () { cur().view.a = +this.value; draw(); };
    function turn(n) { var f = cur(); f.r = ((f.r || 0) + n + 4) % 4; place(f, spec()); draw(); }
    $('Rl').onclick = function () { turn(-1); }; $('Rr').onclick = function () { turn(1); };
    $('Fit').onclick = function () { place(cur(), spec()); draw(); };
    $('Clean').onchange = function () { cur().clean = this.checked; draw(); };
    $('New').onclick = function () { delete S.files[spec().kind]; show(); $('Drop').focus(); };
    $('Dl').onclick = function () {
      var f = cur(), s = spec(); if (!f || !f.out) return;
      env.download(f.out.blob, (EXAMS[S.exam].short ? EXAMS[S.exam].short + '-' : '') + s.kind + '.jpg');
      if (window._ga) window._ga('exam_photo_done', { exam: S.exam, item: s.kind });
    };
    function pos(e) { var r = stage.getBoundingClientRect(), s = spec(), k = s.w / r.width; return [(e.clientX - r.left - r.width / 2) * k, (e.clientY - r.top - r.height / 2) * k]; }
    stage.addEventListener('pointerdown', function (e) { if (e.button) return; stage.setPointerCapture(e.pointerId); pts[e.pointerId] = pos(e); pinch = null; });
    stage.addEventListener('pointermove', function (e) {
      if (!pts[e.pointerId]) return; var f = cur(), p = pos(e), old = pts[e.pointerId], ids = Object.keys(pts); pts[e.pointerId] = p;
      if (ids.length === 1) { f.view.x += p[0] - old[0]; f.view.y += p[1] - old[1]; keep(f); draw(); return; }
      var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      if (pinch) { f.view.x += mx - pinch[1]; f.view.y += my - pinch[2]; zoomTo(f.view.s * d / Math.max(1, pinch[0]), mx, my); }
      pinch = [d, mx, my];
    });
    ['pointerup', 'pointercancel'].forEach(function (ev) { stage.addEventListener(ev, function (e) { delete pts[e.pointerId]; pinch = null; }); });
    stage.addEventListener('wheel', function (e) { e.preventDefault(); var p = pos(e); zoomTo(cur().view.s * Math.exp(-e.deltaY * 0.0015), p[0], p[1]); }, { passive: false });
    stage.addEventListener('keydown', function (e) {
      var s = spec(), f = cur(), d = s.w * (e.shiftKey ? 0.05 : 0.01), m = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
      if (m) { e.preventDefault(); f.view.x += m[0]; f.view.y += m[1]; keep(f); draw(); }
      else if (e.key === '+' || e.key === '=') zoomTo(f.view.s * 1.06); else if (e.key === '-') zoomTo(f.view.s / 1.06);
    });
    var rz = 0; window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(draw, 150); });
    show();
  };
})(typeof window !== 'undefined' ? window : globalThis);
