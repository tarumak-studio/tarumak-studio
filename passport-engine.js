/* passport-engine.js — Passport / ID Photo Maker (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['passport-photo-maker'] in
 * image-tools.js. Everything runs in the browser; the photo is never sent
 * anywhere.
 *
 *  - Face: MediaPipe Face Landmarker (WASM from jsDelivr, model served by
 *    this site from /models). Used only to SUGGEST size and position; the
 *    photo is only ever scaled uniformly, moved and rotated.
 *  - Background: the same in-browser ISNet model as the Background Remover
 *    (@imgly/background-removal), so the ~90 MB model is cached once for
 *    both tools. Soft alpha is kept (no hard threshold) and edge colours are
 *    pulled toward the nearby subject colour, so hair keeps its soft edge
 *    without a halo.
 *  - Geometry. The photo frame is measured in millimetres. A source pixel p
 *    maps to frame mm as  f = R(rot) * (p - c) * s + (W/2, H/2),  where s is
 *    mm per source pixel. Every output (editor, preview, JPG, PNG, sheet,
 *    PDF) is drawn from this one transform, so preview = output.
 *  - Files: JPG carries the DPI in its JFIF header and PNG in a pHYs chunk,
 *    so print software sees the real size. The PDF sheet places the photo
 *    at exact millimetre positions (vector placement, no resampling).
 */
(function () {
  'use strict';

  var MAX_FILE = 25 * 1048576, MIN_SIDE = 300, LOW_SIDE = 600, WORK_MAX = 4000, MAX_PIXELS = 100e6;
  var IMGLY = 'https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm';
  var MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21';
  var FACE_MODEL = '/models/face_landmarker.task';
  var PDFLIB = { src: 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js', sri: 'sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI' };
  /* Chin -> top of skull, as a multiple of chin -> landmark 10 (upper
     forehead). Calibrated on test portraits; refined by the segmentation
     mask (top of hair) when the background has been removed. */
  var CROWN_K = 1.28, HAIRLINE_K = 1.04;

  /* ---- Presets. Size = official photo dimensions. head = chin-to-crown
     range in mm (ref 'hairline' = chin to hairline). eye = eye height as %
     of photo height from the bottom. Sources were checked in November 2026;
     'note' says where a figure is not stated officially. ---- */
  var PRESETS = [
    { id: 'india-passport', group: 'India', name: 'India passport (Passport Seva, 35 × 45 mm)', w: 35, h: 45, head: [32, 36], crownAt: 6, bg: 'white',
      bgText: 'Plain white', digital: { w: 630, h: 810, kb: 250 }, chk: 'December 2026',
      src: ['Indian missions – ICAO photo guidelines for passport applications (PDF)', 'https://www.eoibogota.gov.in/content/Guidelines-for-uploading-of-ICAO-photograph-signature-and-Documents-which-are-mandatory-at-applicants-level_1.pdf'],
      note: 'The guidelines ask for 630 × 810 px in colour on white, with the face taking up 80–85% of the photo and all of the hair visible. Hair usually adds 2–4 mm above the crown, so the guide uses 32–36 mm from the chin to the crown. They give no KB limit; the upload file is kept under 250 KB, the limit most guides report.' },
    { id: 'india-oci', group: 'India', name: 'OCI card (online upload)', w: 50.8, h: 50.8, head: [35, 40], crownAt: 6.8, bg: 'lightblue', notWhite: true,
      bgText: 'Plain and light, but not white', digital: { w: 600, h: 600, kb: 200 }, chk: 'December 2026',
      src: ['Online OCI Services – FAQ, photo specifications', 'https://ociservices.gov.in/onlineOCI/faq'],
      note: 'The portal asks for a square JPG from 200 to 900 px, up to 200 KB, with about 80% face coverage and a light background that is not white. The 35–40 mm head range comes from the photo sheet of the Consulate General of India, Vancouver.' },
    { id: 'india-visa', group: 'India', name: 'India visa or mission print (2 × 2 in)', w: 50.8, h: 50.8, head: [35, 40], crownAt: 6.8, bg: 'white',
      bgText: 'Plain white or off-white', chk: 'December 2026',
      src: ['Consulate General of India, Vancouver – photo guidelines (PDF)', 'https://www.cgivancouver.gov.in/public_files/assets/pdf/OCI-Photo-Specification.pdf'],
      note: 'This sheet asks for 2 × 2 in (51 × 51 mm) with the head 35–40 mm high. Missions differ, so check the page of the mission you apply to.' },
    { id: 'us-passport', group: 'United States', name: 'US passport (2 × 2 in)', w: 50.8, h: 50.8, head: [25.4, 34.9], bg: 'white',
      bgText: 'Plain white or off-white', digital: { w: 600, h: 600 },
      src: ['U.S. Department of State – passport photos', 'https://travel.state.gov/content/travel/en/passports/how-apply/photos.html'],
      note: 'Head 1 to 1⅜ in (25–35 mm) from the bottom of the chin to the top of the head. No glasses.' },
    { id: 'us-visa', group: 'United States', name: 'US visa (2 × 2 in)', w: 50.8, h: 50.8, head: [25.4, 35.1], eye: [56, 69], bg: 'white',
      bgText: 'Plain white or off-white', digital: { w: 600, h: 600, kb: 240 },
      src: ['U.S. Department of State – visa photo requirements', 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html'],
      note: 'Head 50–69% of the photo height; eyes 56–69% of the height from the bottom. Digital: square, 600 × 600 px or more, up to 240 KB.' },
    { id: 'uk-passport', group: 'United Kingdom', name: 'UK passport (printed)', w: 35, h: 45, head: [29, 34], bg: 'lightgrey',
      bgText: 'Plain cream or plain light grey',
      src: ['GOV.UK – photo requirements', 'https://www.gov.uk/photos-for-passports/photo-requirements'],
      note: 'Head 29–34 mm from the chin to the crown (the top of the head, not the top of the hair). Printed photos must not be cut from a larger picture, so print them at this size.' },
    { id: 'canada-passport', group: 'Canada', name: 'Canada passport', w: 50, h: 70, head: [31, 36], bg: 'white',
      bgText: 'Plain white or light-coloured',
      src: ['Government of Canada – passport photo requirements', 'https://www.canada.ca/en/immigration-refugees-citizenship/services/canadian-passports/photos.html'],
      note: 'Face 31–36 mm from the chin to the crown. The photographer’s name and the date go on the back of one photo.' },
    { id: 'australia-passport', group: 'Australia', name: 'Australia passport', w: 35, h: 45, head: [32, 36], bg: 'white',
      bgText: 'Plain white or light grey',
      src: ['Australian Passport Office – passport photos', 'https://www.passports.gov.au/passport-photos'],
      note: 'Photo 35–40 mm wide and 45–50 mm high; the 35 × 45 mm minimum is used here. Face 32–36 mm from the chin to the crown.' },
    { id: 'schengen-visa', group: 'Europe', name: 'Schengen visa (35 × 45 mm)', w: 35, h: 45, head: [32, 36], bg: 'lightgrey',
      bgText: 'Light and plain (white, light grey or light blue)',
      src: ['ICAO Doc 9303 photo guidelines, used by Schengen consulates (e.g. Czech MFA)', 'https://mzv.gov.cz/jnp/en/information_for_aliens/supporting_documents_overview/photo.html'],
      note: 'Consulates use the ICAO standard: 35 × 45 mm with the head filling 70–80% of the height (about 32–36 mm). Some consulates add their own rules.' },
    { id: 'germany-passport', group: 'Europe', name: 'Germany passport / ID (biometric)', w: 35, h: 45, head: [32, 36], ref: 'hairline', bg: 'lightgrey',
      bgText: 'Plain, light grey is best',
      src: ['German Foreign Office – biometric photo requirements', 'https://hongkong.diplo.de/resource/blob/2572988/11fbf86d05a1668f0488a650e7d50aa6/biometric-passport-photos-d-e-data.pdf'],
      note: 'Face 32–36 mm from the chin to the hairline. Since May 2025, offices in Germany take or receive passport and ID photos digitally; check whether a printed photo is still accepted for your application.' },
    { id: 'china-visa', group: 'Asia', name: 'China visa', w: 33, h: 48, head: [28, 33], width: [15, 22], bg: 'white',
      bgText: 'White or off-white',
      src: ['Chinese Consulate General in Los Angeles – visa photo', 'https://losangeles.china-consulate.gov.cn/eng/visa/chinavisa/201611/t20161122_5421687.htm'],
      note: 'Head 28–33 mm high and 15–22 mm wide.' },
    { id: 'japan-passport', group: 'Asia', name: 'Japan passport', w: 35, h: 45, head: [32, 36], bg: 'white',
      bgText: 'Plain, light-coloured',
      src: ['Embassy of Japan – passport photo standard (MOFA)', 'https://www.ng.emb-japan.go.jp/files/100315650.pdf'],
      note: 'Face about 34 mm (±2 mm) from the chin to the top of the head.' },
    { id: 'custom', group: 'Other', name: 'Custom size', w: 35, h: 45, head: null, bg: 'white', bgText: 'As required', custom: true,
      note: 'Enter the width and height your authority asks for. Add the head height range if it is given.' }
  ];
  var BGS = { original: null, white: '#ffffff', lightblue: '#d6e6f5', lightgrey: '#e3e4e6' };
  var BG_NAMES = { original: 'Original', white: 'White', lightblue: 'Light blue', lightgrey: 'Light grey', custom: 'Custom' };
  var PAPERS = [
    { id: 'a4', name: 'A4 (210 × 297 mm)', w: 210, h: 297, m: 6, g: 2 },
    { id: '4x6', name: '4 × 6 in photo (102 × 152 mm)', w: 101.6, h: 152.4, m: 0, g: 0 },
    { id: 'letter', name: 'US Letter (8.5 × 11 in)', w: 215.9, h: 279.4, m: 6, g: 2 },
    { id: '5x7', name: '5 × 7 in photo (127 × 178 mm)', w: 127, h: 177.8, m: 0, g: 0 },
    { id: 'custom', name: 'Custom paper size', w: 150, h: 100, m: 3, g: 2 }
  ];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function mmStr(v) { return (Math.round(v * 10) / 10).toString(); }
  function px(mm, dpi) { return Math.round(mm / 25.4 * dpi); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  function pl(n, a, b) { return n + ' ' + (n === 1 ? a : (b || a + 's')); }
  function toBlob(c, type, q) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('The browser could not create the image. Try a lower DPI.')); }, type, q); }); }
  function isIOS() { return /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1); }
  var CANVAS_LIMIT = isIOS() ? 16.7e6 : 120e6;

  /* ---------- CRC32 + DPI metadata ---------- */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8, a, b) { var c = 0xFFFFFFFF; for (var i = a; i < b; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function jpegDpi(buf, dpi) {
    var u = new Uint8Array(buf); dpi = Math.round(dpi);
    if (u[0] !== 0xFF || u[1] !== 0xD8) return u;
    if (u[2] === 0xFF && u[3] === 0xE0 && String.fromCharCode(u[6], u[7], u[8], u[9]) === 'JFIF') {
      u[13] = 1; u[14] = dpi >> 8; u[15] = dpi & 255; u[16] = dpi >> 8; u[17] = dpi & 255; return u;
    }
    var app0 = [0xFF, 0xE0, 0, 16, 0x4A, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0];
    var out = new Uint8Array(u.length + app0.length); out.set(u.subarray(0, 2), 0); out.set(app0, 2); out.set(u.subarray(2), 2 + app0.length); return out;
  }
  function pngDpi(buf, dpi) {
    var u = new Uint8Array(buf), ppm = Math.round(dpi / 0.0254);
    if (u[12] !== 0x49 || u[13] !== 0x48) return u; /* IHDR must be first */
    var ch = new Uint8Array(21), dv = new DataView(ch.buffer);
    dv.setUint32(0, 9); ch.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1;
    dv.setUint32(17, crc32(ch, 4, 17));
    var out = new Uint8Array(u.length + 21); out.set(u.subarray(0, 33), 0); out.set(ch, 33); out.set(u.subarray(33), 54); return out;
  }
  /* Read back the density (used by the self-check and the tests) */
  function readDpi(u) {
    if (u[0] === 0xFF && u[1] === 0xD8) { if (u[3] === 0xE0 && u[13] === 1) return (u[14] << 8) | u[15]; return 0; }
    for (var i = 8; i < u.length - 12;) {
      var len = (u[i] << 24 | u[i + 1] << 16 | u[i + 2] << 8 | u[i + 3]) >>> 0, t = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
      if (t === 'pHYs') { var p = (u[i + 8] << 24 | u[i + 9] << 16 | u[i + 10] << 8 | u[i + 11]) >>> 0; return Math.round(p * 0.0254); }
      if (t === 'IDAT') break; i += 12 + len;
    }
    return 0;
  }

  /* Script loader with Subresource Integrity (pdf-lib) */
  var sriCache = {};
  function loadSri(src, sri, glob) {
    if (window[glob]) return Promise.resolve(window[glob]);
    if (sriCache[src]) return sriCache[src];
    sriCache[src] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.integrity = sri; s.crossOrigin = 'anonymous';
      s.onload = function () { window[glob] ? ok(window[glob]) : no(new Error('missing ' + glob)); };
      s.onerror = function () { delete sriCache[src]; no(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
    return sriCache[src];
  }

  /* ---------- Face landmarks (MediaPipe) ---------- */
  var faceP = null;
  function faceModel() {
    if (!faceP) {
      faceP = import(MP + '/vision_bundle.mjs').then(function (v) {
        return v.FilesetResolver.forVisionTasks(MP + '/wasm').then(function (fs) {
          return v.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'CPU' }, runningMode: 'IMAGE', numFaces: 4 });
        });
      });
      faceP.catch(function () { faceP = null; });
    }
    return faceP;
  }
  /* Returns faces in work-canvas pixel coordinates, largest first */
  function detectFaces(work) {
    var sc = Math.min(1, 1280 / Math.max(work.width, work.height)), c = canvas(work.width * sc, work.height * sc);
    c.getContext('2d').drawImage(work, 0, 0, c.width, c.height);
    return faceModel().then(function (lm) {
      var r = lm.detect(c), W = work.width, H = work.height;
      var faces = (r.faceLandmarks || []).map(function (pts) {
        var P = function (i) { return { x: pts[i].x * W, y: pts[i].y * H }; };
        var le = pts.length > 473 ? P(468) : mid(P(33), P(133)), re = pts.length > 473 ? P(473) : mid(P(362), P(263));
        if (le.x > re.x) { var t = le; le = re; re = t; }
        var f = { chin: P(152), top: P(10), le: le, re: re, nose: P(1), l: P(234), r: P(454), pts: pts };
        f.size = dist(f.chin, f.top);
        return f;
      }).sort(function (a, b) { return b.size - a.size; });
      return faces;
    });
  }
  function mid(a, b) { return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; }
  function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

  /* ---------- Background segmentation (ISNet via @imgly) ---------- */
  var segP = null;
  function segModule() {
    if (!segP) { segP = import(IMGLY).then(function (m) { var f = m.default || m.removeBackground; if (typeof f !== 'function') throw new Error('missing'); return f; }); segP.catch(function () { segP = null; }); }
    return segP;
  }

  window.TarumakPassportPhoto = function (panel, env) {
    var root = panel;
    /* a page for one document opens the tool on that document */
    var startAt = Math.max(0, PRESETS.findIndex(function (p) { return p.id === env.preset; }));
    var S = {
      work: null, name: '', fileSize: 0, ow: 0, oh: 0, face: null, faces: 0, faceErr: '',
      preset: PRESETS[startAt], custom: { w: 35, h: 45, hmin: '', hmax: '' }, dpi: 300,
      cx: 0, cy: 0, s: 1, rot: 0, guides: true, autoMsg: '',
      bg: 'original', color: '#ffffff', edge: 0, alpha: null, cut: null, cutKey: '', hist: [], segBusy: false, segNote: '', maskWarn: '',
      adj: { b: 0, c: 0, e: 0, sat: 0, sh: 0 },
      paper: PAPERS[0], cpaper: { w: 150, h: 100 }, orient: 'auto', margin: 6, gap: 2, copies: '', marks: true, lines: false, scale: true
    };
    root.__ppm = S;
    var runId = 0, segRun = 0;

    var presetOpts = '', lastG = '';
    PRESETS.forEach(function (p, i) {
      if (p.group !== lastG) { presetOpts += (lastG ? '</optgroup>' : '') + '<optgroup label="' + esc(p.group) + '">'; lastG = p.group; }
      presetOpts += '<option value="' + i + '"' + (i === startAt ? ' selected' : '') + '>' + esc(p.name) + '</option>';
    });
    presetOpts += '</optgroup>';
    var slider = function (id, label, min, max, step) {
      return '<label class="ppm-sl"><span>' + label + ' <output id="' + id + 'V">0</output></span><input type="range" id="' + id + '" min="' + min + '" max="' + max + '" step="' + step + '" value="0"></label>';
    };

    panel.innerHTML =
      '<div class="ppm">' +
      '<div id="ppmStart">' +
        '<div class="drop" id="ppmDrop" tabindex="0" role="button" aria-label="Drop a photo here or click to choose one">' +
          '<input type="file" id="ppmFile" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" hidden aria-hidden="true" tabindex="-1">' +
          '<div class="di">' + env.UP + '</div><h3>Drop a photo here or click to choose one</h3>' +
          '<p>A clear, front-facing photo with even light. On a phone you can take one or pick it from your gallery.</p>' +
          '<p class="d-trust">Runs in your browser. Your photo is not uploaded.</p>' +
          '<div class="formats"><span class="chip">JPG</span><span class="chip">PNG</span><span class="chip">WebP</span><span class="chip">Up to 25 MB</span></div></div>' +
        '<div class="ppm-cam"><input type="file" id="ppmCamIn" accept="image/*" capture="user" hidden aria-hidden="true" tabindex="-1">' +
          '<button class="btn btn-ghost" type="button" id="ppmCam">Take a photo with the camera</button></div>' +
      '</div>' +
      '<div class="status" id="ppmSt" role="status"></div>' +
      '<div id="ppmWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="ppmName"></b><span id="ppmMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="ppmReplace" type="button">Replace photo</button><button class="btn btn-ghost" id="ppmRemove" type="button">Remove</button></div></div>' +
        '<div class="sgp-warn" id="ppmWarn" hidden></div>' +
        '<div class="ppm-grid">' +

        '<section class="ppm-card ppm-a-edit" aria-labelledby="ppmH2"><h3 id="ppmH2"><span>2</span> Crop and position</h3>' +
          '<div class="ppm-tools" role="toolbar" aria-label="Crop tools">' +
            '<button class="btn btn-primary" type="button" id="ppmAuto">Auto-position</button>' +
            '<button class="sgp-ib" type="button" id="ppmZo" aria-label="Zoom out">&minus;</button>' +
            '<input type="range" id="ppmZoom" min="0" max="1000" value="500" aria-label="Zoom" class="ppm-zoom">' +
            '<button class="sgp-ib" type="button" id="ppmZi" aria-label="Zoom in">+</button>' +
            '<button class="sgp-ib" type="button" id="ppmRl" aria-label="Rotate 90 degrees left">&#8634;</button>' +
            '<button class="sgp-ib" type="button" id="ppmRr" aria-label="Rotate 90 degrees right">&#8635;</button>' +
            '<button class="btn btn-ghost" type="button" id="ppmReset">Reset</button>' +
          '</div>' +
          '<div class="ppm-stagebox" id="ppmBox"><canvas id="ppmStage" tabindex="0" role="img" aria-label="Crop editor. Drag to move the photo, pinch or Ctrl plus scroll to zoom. Arrow keys move, plus and minus zoom."></canvas></div>' +
          '<label class="ppm-sl"><span>Straighten <output id="ppmRotV">0°</output></span><input type="range" id="ppmRot" min="-15" max="15" step="0.1" value="0"></label>' +
          '<div class="ppm-row2"><label class="sgp-chk"><input type="checkbox" id="ppmGuides" checked> Show guides</label><span class="ppm-hint">Drag to move · pinch or Ctrl + scroll to zoom</span></div>' +
          '<ul class="ppm-checks" id="ppmChecks" aria-live="polite"></ul>' +
        '</section>' +

        '<div class="ppm-col">' +
        '<section class="ppm-card ppm-a-size" aria-labelledby="ppmH1"><h3 id="ppmH1"><span>1</span> Country and document</h3>' +
          '<label class="pnw-f"><b>Photo size</b><select id="ppmPreset">' + presetOpts + '</select></label>' +
          '<div class="ppm-custom" id="ppmCustom" hidden>' +
            '<label class="pnw-f"><span>Width (mm)</span><input type="number" id="ppmCw" min="10" max="200" step="0.1" value="35"></label>' +
            '<label class="pnw-f"><span>Height (mm)</span><input type="number" id="ppmCh" min="10" max="200" step="0.1" value="45"></label>' +
            '<label class="pnw-f"><span>Head min (mm)</span><input type="number" id="ppmChmin" min="0" max="200" step="0.5" placeholder="optional"></label>' +
            '<label class="pnw-f"><span>Head max (mm)</span><input type="number" id="ppmChmax" min="0" max="200" step="0.5" placeholder="optional"></label>' +
          '</div>' +
          '<div class="pnw-f"><b>Resolution</b><div class="seg ppm-seg" id="ppmDpi" role="group" aria-label="Resolution">' +
            '<button type="button" data-d="300" class="active" aria-pressed="true">300 DPI</button><button type="button" data-d="600" aria-pressed="false">600 DPI</button><button type="button" data-d="c" aria-pressed="false">Custom</button></div>' +
            '<input type="number" id="ppmDpiC" min="150" max="1200" step="1" value="400" hidden aria-label="Custom DPI"></div>' +
          '<div class="ppm-info" id="ppmInfo"></div>' +
        '</section>' +

        '<section class="ppm-card ppm-a-bg" aria-labelledby="ppmH3"><h3 id="ppmH3"><span>3</span> Background</h3>' +
          '<div class="ppm-bgs" id="ppmBgs" role="group" aria-label="Background">' +
            '<button type="button" data-b="original" class="on" aria-pressed="true"><i class="ppm-orig"></i>Original</button>' +
            '<button type="button" data-b="white" aria-pressed="false"><i style="background:#fff"></i>White</button>' +
            '<button type="button" data-b="lightblue" aria-pressed="false"><i style="background:' + BGS.lightblue + '"></i>Light blue</button>' +
            '<button type="button" data-b="lightgrey" aria-pressed="false"><i style="background:' + BGS.lightgrey + '"></i>Light grey</button>' +
            '<label class="ppm-cus" data-b="custom"><i class="sgp-swc"><input type="color" id="ppmColor" value="#f2efe6" aria-label="Custom background colour"></i>Custom</label>' +
          '</div>' +
          '<div class="ppm-prog" id="ppmSegProg" hidden><div class="ppm-bar"><i id="ppmSegBar"></i></div><span id="ppmSegTxt"></span></div>' +
          '<div id="ppmEdgeBox" hidden>' +
            '<label class="ppm-sl"><span>Hair edge <output id="ppmEdgeV">Normal</output></span><input type="range" id="ppmEdge" min="-2" max="2" step="1" value="0" aria-label="Hair edge: softer to tighter"></label>' +
            '<div class="ppm-ba"><figure><canvas id="ppmBefore"></canvas><figcaption>Before</figcaption></figure><figure><canvas id="ppmAfter"></canvas><figcaption>After</figcaption></figure></div>' +
          '</div>' +
          '<p class="ppm-note" id="ppmBgNote">Background removal runs on your device. The first time, it downloads an AI model of about 90 MB (cached by your browser). Your photo is not uploaded.</p>' +
          '<button class="btn btn-ghost" type="button" id="ppmUndo" disabled>Undo background change</button>' +
        '</section>' +

        '<section class="ppm-card ppm-a-adj" aria-labelledby="ppmH4"><h3 id="ppmH4"><span>4</span> Adjust</h3>' +
          slider('ppmB', 'Brightness', -40, 40, 1) + slider('ppmC', 'Contrast', -40, 40, 1) + slider('ppmE', 'Exposure', -100, 100, 1) +
          slider('ppmSat', 'Saturation', -50, 50, 1) + slider('ppmSh', 'Sharpness', 0, 100, 1) +
          '<button class="btn btn-ghost" type="button" id="ppmAdjReset">Reset adjustments</button>' +
          '<p class="ppm-note">Small changes only: most authorities reject retouched photos. No filter changes your face.</p>' +
        '</section>' +

        '<section class="ppm-card ppm-a-out" aria-labelledby="ppmH5"><h3 id="ppmH5"><span>5</span> Preview</h3>' +
          '<div class="ppm-outbox"><canvas id="ppmOut" role="img" aria-label="Finished photo preview"></canvas></div>' +
          '<p class="ppm-outmeta" id="ppmOutMeta"></p>' +
        '</section>' +

        '</div></div>' +
        '<div class="ppm-bottom">' +
        '<section class="ppm-card ppm-a-sheet" aria-labelledby="ppmH6"><h3 id="ppmH6"><span>6</span> Print sheet</h3>' +
          '<div class="ppm-sheetgrid"><div class="ppm-sheetopts">' +
            '<label class="pnw-f"><b>Paper</b><select id="ppmPaper">' + PAPERS.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + '</option>'; }).join('') + '</select></label>' +
            '<div class="ppm-custom" id="ppmPCustom" hidden><label class="pnw-f"><span>Width (mm)</span><input type="number" id="ppmPw" min="30" max="1000" step="0.1" value="150"></label>' +
              '<label class="pnw-f"><span>Height (mm)</span><input type="number" id="ppmPh" min="30" max="1000" step="0.1" value="100"></label></div>' +
            '<label class="pnw-f"><span>Orientation</span><select id="ppmOrient"><option value="auto">Best fit</option><option value="p">Portrait</option><option value="l">Landscape</option></select></label>' +
            '<div class="ppm-custom"><label class="pnw-f"><span>Margin (mm)</span><input type="number" id="ppmMargin" min="0" max="50" step="0.5" value="6"></label>' +
              '<label class="pnw-f"><span>Spacing (mm)</span><input type="number" id="ppmGap" min="0" max="30" step="0.5" value="2"></label></div>' +
            '<label class="pnw-f"><span>Number of photos</span><input type="number" id="ppmCopies" min="1" max="200" step="1" placeholder="Fill the page"></label>' +
            '<label class="sgp-chk"><input type="checkbox" id="ppmMarks" checked> Crop marks</label>' +
            '<label class="sgp-chk"><input type="checkbox" id="ppmLines"> Thin cutting lines</label>' +
            '<label class="sgp-chk"><input type="checkbox" id="ppmScale" checked> 50 mm check line (to verify print size)</label>' +
          '</div><div class="ppm-sheetprev"><canvas id="ppmSheet" role="img" aria-label="Print sheet preview"></canvas><p id="ppmSheetMeta" class="ppm-outmeta"></p></div></div>' +
          '<p class="ppm-note">Print at 100% or “Actual size”, not “Fit to page”, then measure the 50 mm line with a ruler.</p>' +
        '</section>' +

        '<section class="ppm-card ppm-a-dl" aria-labelledby="ppmH7"><h3 id="ppmH7"><span>7</span> Download</h3>' +
          '<div class="ppm-dl" id="ppmDl">' +
            '<div><b>Single photo</b><button class="btn btn-primary" type="button" data-x="jpg">Photo JPG</button><button class="btn btn-ghost" type="button" data-x="png">Photo PNG</button>' +
              '<button class="btn btn-ghost" type="button" data-x="digital" id="ppmDigital" hidden></button></div>' +
            '<div><b>Print sheet</b><button class="btn btn-primary" type="button" data-x="pdf">Sheet PDF</button><button class="btn btn-ghost" type="button" data-x="sjpg">Sheet JPG</button><button class="btn btn-ghost" type="button" data-x="spng">Sheet PNG</button></div>' +
          '</div>' +
          '<div class="status" id="ppmDlSt" role="status"></div>' +
          '<p class="ppm-note">Requirements differ by document, country and office, and they change. This tool helps you meet the published size rules but cannot guarantee that an authority will accept the photo. Check the current rules before you print.</p>' +
        '</section>' +

        '</div>' +
      '</div>' +
      '</div>';

    var $ = function (s) { return root.querySelector(s); };
    var st = $('#ppmSt'), stage = $('#ppmStage'), box = $('#ppmBox');
    var setStatus = function (el, m, err) { if (!m) { el.className = 'status'; el.textContent = ''; return; } el.className = 'status show' + (err ? ' err' : ''); el.textContent = m; };

    /* ---------------- Size helpers ---------------- */
    function P() {
      var p = S.preset;
      if (!p.custom) return p;
      var hmin = parseFloat(S.custom.hmin), hmax = parseFloat(S.custom.hmax);
      return { id: 'custom', name: 'Custom', custom: true, w: S.custom.w, h: S.custom.h, head: hmin > 0 && hmax >= hmin ? [hmin, hmax] : null, bg: 'white', bgText: p.bgText, note: p.note };
    }
    function headTarget(p) { return p.head ? (p.head[0] + p.head[1]) / 2 : p.h * 0.72; }

    /* ---------------- Upload ---------------- */
    function pick(files) {
      var f = files && files[0]; if (!f) return;
      var ext = (f.name.split('.').pop() || '').toLowerCase();
      var okType = /^image\/(jpeg|png|webp)$/.test(f.type) || (!f.type && /^(jpe?g|png|webp)$/.test(ext));
      if (/heic|heif/.test(f.type) || /^(heic|heif)$/.test(ext)) { setStatus(st, 'HEIC photos are not supported here. Convert it with the HEIC to JPG tool first, or choose “Most compatible” in your iPhone camera settings.', 1); return; }
      if (!okType) { setStatus(st, 'Choose a JPG, PNG or WebP photo.', 1); return; }
      if (f.size > MAX_FILE) { setStatus(st, 'This photo is ' + env.fmtBytes(f.size) + '. The limit is 25 MB.', 1); return; }
      if (!f.size) { setStatus(st, 'This file is empty.', 1); return; }
      var id = ++runId;
      setStatus(st, 'Opening the photo…');
      decode(f).then(function (bmp) {
        if (id !== runId) return;
        var w = bmp.width, h = bmp.height;
        if (w * h > MAX_PIXELS) throw new Error('This photo has too many pixels (' + Math.round(w * h / 1e6) + ' MP). Use one under 100 MP.');
        if (Math.min(w, h) < MIN_SIDE) throw new Error('This photo is only ' + w + ' × ' + h + ' px. Use one at least ' + MIN_SIDE + ' px on the short side, ideally 1000 px or more.');
        var sc = Math.min(1, WORK_MAX / Math.max(w, h)), c = canvas(w * sc, h * sc), x = c.getContext('2d');
        x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); /* transparent PNG -> white */
        x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height);
        if (bmp.close) bmp.close();
        resetPhotoState();
        S.work = c; S.name = f.name; S.fileSize = f.size; S.ow = w; S.oh = h;
        $('#ppmStart').hidden = true; $('#ppmWork').hidden = false;
        $('#ppmName').textContent = f.name;
        $('#ppmMeta').textContent = w + ' × ' + h + ' px · ' + env.fmtBytes(f.size);
        var warn = [];
        if (Math.min(w, h) < LOW_SIDE) warn.push('This photo is small (' + w + ' × ' + h + ' px). It may look soft when printed; use a larger original if you have one.');
        showWarn(warn);
        setStatus(st, '');
        sizeStage(); basicFit(); paintAll();
        setStatus(st, 'Finding the face…');
        return detectFaces(c).then(function (faces) {
          if (id !== runId) return;
          S.faces = faces.length;
          var big = faces.filter(function (q) { return q.size > faces[0].size * 0.35; }).length;
          if (!faces.length) { S.face = null; S.faceErr = 'No face was found. Position the photo with the guides, or use a clearer, front-facing photo.'; setStatus(st, S.faceErr, 1); paintAll(); return; }
          S.face = faces[0]; S.faceErr = big > 1 ? 'More than one face was found. A passport photo must show only you; the largest face is used.' : '';
          autoFit(); setStatus(st, S.faceErr || S.autoMsg, !!S.faceErr);
          if (window._ga) window._ga('passport_photo_face', { found: faces.length });
        }).catch(function (e) {
          if (id !== runId) return;
          console.warn('[passport] face detection unavailable', e);
          S.faceErr = 'Face detection could not load (offline or blocked). Position the photo yourself with the guides.';
          setStatus(st, S.faceErr, 1); paintAll();
        });
      }).catch(function (e) { if (id !== runId) return; setStatus(st, e && e.message && !/decode|source/i.test(e.message) ? e.message : 'This photo could not be opened. It may be damaged or in an unsupported format.', 1); });
    }
    function decode(f) {
      if (window.createImageBitmap) return createImageBitmap(f, { imageOrientation: 'from-image' }).catch(function () { return viaImg(f); });
      return viaImg(f);
    }
    function viaImg(f) {
      return new Promise(function (ok, no) {
        var u = URL.createObjectURL(f), im = new Image();
        im.onload = function () { URL.revokeObjectURL(u); ok({ width: im.naturalWidth, height: im.naturalHeight, img: im, close: null, _i: im }); };
        im.onerror = function () { URL.revokeObjectURL(u); no(new Error('decode')); };
        im.src = u;
      }).then(function (o) { var c = canvas(o.width, o.height); c.getContext('2d').drawImage(o._i, 0, 0); return c; });
    }
    function showWarn(list) { var w = $('#ppmWarn'); w.innerHTML = list.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join(''); w.hidden = !list.length; }
    function resetPhotoState() {
      segRun++;
      S.face = null; S.faces = 0; S.faceErr = ''; S.autoMsg = ''; S.alpha = null; S.cut = null; S.cutKey = ''; S.hist = []; S.segNote = ''; S.maskWarn = '';
      S.bg = 'original'; S.rot = 0; S.layerCache = null; S.stageLayer = null; S.segBusy = false;
      $('#ppmSegProg').hidden = true; $('#ppmEdgeBox').hidden = true;
    }
    function removePhoto() {
      runId++; resetPhotoState(); S.work = null;
      $('#ppmWork').hidden = true; $('#ppmStart').hidden = false; $('#ppmFile').value = ''; $('#ppmCamIn').value = '';
      setStatus(st, ''); setStatus($('#ppmDlSt'), ''); paintBgButtons();
    }
    env.dropzone($('#ppmDrop'), $('#ppmFile'), pick);
    $('#ppmCam').onclick = function () { $('#ppmCamIn').click(); };
    $('#ppmCamIn').onchange = function () { pick(this.files); };
    $('#ppmReplace').onclick = function () { $('#ppmFile').value = ''; $('#ppmFile').click(); };
    $('#ppmRemove').onclick = removePhoto;
    ['dragover', 'drop'].forEach(function (ev) { $('#ppmWork').addEventListener(ev, function (e) { e.preventDefault(); if (ev === 'drop' && e.dataTransfer.files.length) pick(e.dataTransfer.files); }); });

    /* ---------------- Geometry ---------------- */
    function R(v, deg) { var a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return { x: v.x * c - v.y * s, y: v.x * s + v.y * c }; }
    function toFrame(p) { var p0 = P(), v = R({ x: p.x - S.cx, y: p.y - S.cy }, S.rot); return { x: v.x * S.s + p0.w / 2, y: v.y * S.s + p0.h / 2 }; }
    function fromFrame(m) { var p0 = P(), v = R({ x: (m.x - p0.w / 2) / S.s, y: (m.y - p0.h / 2) / S.s }, -S.rot); return { x: v.x + S.cx, y: v.y + S.cy }; }
    function sRange() { var p0 = P(), m = Math.max(S.work.width, S.work.height); return [p0.h / (m * 1.6), p0.h / 60]; }
    function setS(v) { var r = sRange(); S.s = clamp(v, r[0], r[1]); }
    /* Facial geometry (source px). crown = estimated top of the head */
    function faceGeo() {
      var f = S.face; if (!f) return null;
      var d = dist(f.chin, f.top), u = { x: (f.top.x - f.chin.x) / d, y: (f.top.y - f.chin.y) / d };
      var crownD = d * CROWN_K;
      var hd = S.alpha ? hairTop(f, u, d) : 0;
      if (hd && hd < crownD) crownD = hd;
      var at = function (t) { return { x: f.chin.x + u.x * t, y: f.chin.y + u.y * t }; };
      return { u: u, d: d, chin: f.chin, crown: at(crownD), hair: at(d * HAIRLINE_K), hairTop: hd ? at(hd) : null, eye: mid(f.le, f.re), angle: Math.atan2(f.re.y - f.le.y, f.re.x - f.le.x) * 180 / Math.PI, faceW: dist(f.l, f.r) };
    }
    /* Highest foreground point above the forehead along the face axis */
    function hairTop(f, u, d) {
      var a = S.alpha, W = S.work.width, H = S.work.height, best = 0, nx = -u.y, ny = u.x, fw = dist(f.l, f.r);
      [-0.15, 0, 0.15].forEach(function (o) {
        var last = 0, miss = 0;
        for (var t = d; t < d * 1.8; t += 1) {
          var x = Math.round(f.chin.x + u.x * t + nx * o * fw), y = Math.round(f.chin.y + u.y * t + ny * o * fw);
          if (x < 0 || y < 0 || x >= W || y >= H) break;
          if (a[y * W + x] > 127) { last = t; miss = 0; } else if (++miss > 6) break;
        }
        if (last > best) best = last;
      });
      return best > d ? best : 0;
    }
    function basicFit() {
      var p0 = P(), w = S.work.width, h = S.work.height;
      S.rot = 0; S.cx = w / 2; S.cy = h / 2;
      setS(Math.max(p0.w / w, p0.h / h)); /* cover the frame */
      syncControls();
    }
    function autoFit() {
      var g = faceGeo(); if (!g) { basicFit(); paintAll(); return; }
      var p0 = P(), msg = [], t0 = headTarget(p0);
      S.rot = Math.abs(g.angle) <= 15 ? -g.angle : 0;
      if (Math.abs(S.rot) >= 0.5) msg.push('straightened by ' + Math.abs(S.rot).toFixed(1) + '°');
      var m0 = place(g, p0, t0);
      /* If the frame runs past the photo's edge, a larger head (still inside
         the allowed range) needs less of the photo; try that first. */
      if (coverage() < 0.999 && p0.head) {
        var ok = false;
        for (var t = t0 + 0.5; t <= p0.head[1] - 0.3 + 1e-6; t += 0.5) { var m1 = place(g, p0, t); if (coverage() >= 0.999) { ok = true; m0 = m1; msg.push('enlarged to fill the frame'); break; } }
        if (!ok) m0 = place(g, p0, t0);
      }
      msg = msg.concat(m0);
      S.manual = false;
      S.autoMsg = 'Face found. Sized and centred' + (msg.length ? ', ' + msg.join(', ') : '') + '. Check the guides and adjust if needed.';
      syncControls(); paintAll();
    }
    function place(g, p0, tgt) {
      var msg = [], measured = p0.ref === 'hairline' ? dist(g.chin, g.hair) : dist(g.chin, g.crown);
      setS(tgt / measured);
      /* place: crown->top gap, or eye height when the preset sets one */
      var headMm = dist(g.chin, g.crown) * S.s, yCrown;
      if (p0.eye) {
        var eyeY = p0.h * (1 - (p0.eye[0] + p0.eye[1]) / 200), eyeToCrown = dist(g.eye, g.crown) * S.s;
        yCrown = Math.max(1.5, eyeY - eyeToCrown);
      } else yCrown = p0.crownAt || Math.max(1.5, (p0.h - headMm) * 0.42); /* crownAt: room for the hair where the head is large */
      /* when the top of the hair is known (background removed), keep it in
         the frame: shift down while the chin keeps 3 mm below it, then use
         the smaller end of the allowed head range */
      if (g.hairTop && p0.head) {
        var hairUp = dist(g.crown, g.hairTop) * S.s;
        if (yCrown - hairUp < 1) {
          var room = p0.h - 3 - (yCrown + headMm);
          var shift = Math.min(1 - (yCrown - hairUp), Math.max(0, room));
          yCrown += shift;
          if (yCrown - hairUp < 1) {
            var need = 1 - (yCrown - hairUp), lo = p0.ref === 'hairline' ? p0.head[0] + 0.3 : p0.head[0] + 0.3;
            var newMeasured = Math.max(lo, tgt - need * 1.6), f2 = newMeasured / tgt;
            if (f2 < 1) { setS(S.s * f2); headMm *= f2; hairUp *= f2; yCrown = Math.max(1, 1 + hairUp); if (yCrown + headMm > p0.h - 2) yCrown = p0.h - 2 - headMm; msg.push('sized to fit your hair'); }
          }
        }
      }
      /* crown at yCrown, eyes' midpoint on the vertical centre line */
      S.cx = g.crown.x; S.cy = g.crown.y;
      var fe = toFrame(g.eye), fc = toFrame(g.crown);
      var dv = R({ x: (p0.w / 2 - fe.x) / S.s, y: (yCrown - fc.y) / S.s }, -S.rot);
      S.cx -= dv.x; S.cy -= dv.y;
      return msg;
    }

    /* ---------------- Checks ---------------- */
    function checks() {
      var out = [], p0 = P(), g = faceGeo(), dpi = S.dpi;
      if (!S.work) return out;
      if (g) {
        var chin = toFrame(g.chin), crown = toFrame(g.crown), hair = toFrame(g.hair), eye = toFrame(g.eye);
        var headMm = dist(chin, crown), measure = p0.ref === 'hairline' ? dist(chin, hair) : headMm;
        var lbl = p0.ref === 'hairline' ? 'Face (chin to hairline)' : 'Head (chin to crown)';
        if (p0.head) {
          var ok = measure >= p0.head[0] - 0.05 && measure <= p0.head[1] + 0.05;
          out.push([ok ? 'ok' : 'bad', lbl + ': ' + mmStr(measure) + ' mm, needs ' + mmStr(p0.head[0]) + '–' + mmStr(p0.head[1]) + ' mm' + (ok ? '' : measure < p0.head[0] ? '. Zoom in.' : '. Zoom out.')]);
        } else out.push(['info', lbl + ': ' + mmStr(measure) + ' mm (' + Math.round(measure / p0.h * 100) + '% of the height)']);
        if (p0.width) {
          var fw = g.faceW * S.s, okw = fw >= p0.width[0] && fw <= p0.width[1];
          out.push([okw ? 'ok' : 'warn', 'Face width: about ' + mmStr(fw) + ' mm, needs ' + p0.width[0] + '–' + p0.width[1] + ' mm']);
        }
        if (p0.eye) {
          var ep = (p0.h - eye.y) / p0.h * 100, oke = ep >= p0.eye[0] && ep <= p0.eye[1];
          out.push([oke ? 'ok' : 'bad', 'Eye height: ' + Math.round(ep) + '% from the bottom, needs ' + p0.eye[0] + '–' + p0.eye[1] + '%' + (oke ? '' : ep < p0.eye[0] ? '. Move the photo up.' : '. Move the photo down.')]);
        }
        var off = (eye.x + chin.x) / 2 - p0.w / 2;
        out.push([Math.abs(off) <= p0.w * 0.04 ? 'ok' : 'warn', Math.abs(off) <= p0.w * 0.04 ? 'Face is centred' : 'Face is ' + mmStr(Math.abs(off)) + ' mm ' + (off > 0 ? 'right' : 'left') + ' of centre']);
        var tilt = g.angle + S.rot;
        out.push([Math.abs(tilt) <= 2 ? 'ok' : 'warn', Math.abs(tilt) <= 2 ? 'Head is level' : 'Head is tilted by ' + Math.abs(tilt).toFixed(1) + '°. Use Straighten.']);
        out.push([crown.y >= 1 ? 'ok' : 'bad', crown.y >= 1 ? 'Space above the head: ' + mmStr(crown.y) + ' mm' : 'The top of the head is cut off. Zoom out or move the photo down.']);
        if (g.hairTop) { var ht = toFrame(g.hairTop); if (ht.y < 0.3) out.push(['warn', 'Your hair touches or crosses the top edge. Many authorities want the whole head with the hair visible; zoom out a little if yours do.']); }
        if (S.faceErr) out.push(['warn', S.faceErr]);
      } else out.push(['warn', S.faceErr || 'Looking for the face…']);
      if (p0.notWhite && looksWhite()) out.push(['bad', 'The background looks white. This application asks for a light colour that is not white: choose Light blue or Light grey in step 3, or retake the photo against a light coloured wall.']);
      /* empty corners */
      var cov = coverage();
      if (cov < 0.999) out.push([S.bg === 'original' ? 'bad' : 'warn', 'Part of the frame is outside your photo (it will be ' + (S.bg === 'original' ? 'white' : 'filled with the background colour') + '). Zoom in or move the photo.']);
      var srcPerOut = 1 / (S.s * dpi / 25.4) * (S.ow / S.work.width);
      if (srcPerOut < 0.6) out.push(['warn', 'Your photo has less detail than ' + dpi + ' DPI needs, so the print will look soft. A larger original or 300 DPI helps.']);
      if (S.maskWarn) out.push(['warn', S.maskWarn]);
      return out;
    }
    /* Is the background white? Six points beside the head, so that a mark on
       the wall does not decide it. */
    function looksWhite() {
      if (bgColor()) return S.bg === 'white' || (S.bg === 'custom' && /^#f[a-f0-9]f[a-f0-9]f[a-f0-9]$/i.test(S.color));
      if (S.smallOf !== S.work) {
        var k = 160 / Math.max(S.work.width, S.work.height), c = canvas(Math.max(1, Math.round(S.work.width * k)), Math.max(1, Math.round(S.work.height * k)));
        c.getContext('2d').drawImage(S.work, 0, 0, c.width, c.height);
        S.small = c.getContext('2d').getImageData(0, 0, c.width, c.height); S.smallOf = S.work;
      }
      var p0 = P(), im = S.small, kx = im.width / S.work.width, ky = im.height / S.work.height;
      return [[0.05, 0.05], [0.95, 0.05], [0.05, 0.2], [0.95, 0.2], [0.05, 0.35], [0.95, 0.35]].filter(function (f) {
        var q = fromFrame({ x: p0.w * f[0], y: p0.h * f[1] }), x = Math.floor(q.x * kx), y = Math.floor(q.y * ky);
        if (x < 0 || y < 0 || x >= im.width || y >= im.height) return true; /* outside the photo is filled white */
        var i = (y * im.width + x) * 4; return Math.min(im.data[i], im.data[i + 1], im.data[i + 2]) >= 240;
      }).length >= 4;
    }
    function coverage() {
      var p0 = P(), W = S.work.width, H = S.work.height, n = 0, inside = 0;
      for (var i = 0; i <= 10; i++) for (var j = 0; j <= 10; j++) {
        var q = fromFrame({ x: p0.w * i / 10, y: p0.h * j / 10 }); n++;
        if (q.x >= -0.5 && q.y >= -0.5 && q.x <= W + 0.5 && q.y <= H + 0.5) inside++;
      }
      return inside / n;
    }

    /* ---------------- Layers ---------------- */
    function edgeAlpha(a) { if (!S.edge) return a; var g = Math.pow(2, S.edge * 0.5); return 255 * Math.pow(a / 255, g); }
    /* Subject cut-out: RGBA with cleaned edge colours. Soft edge pixels
       still hold some of the old background. Their colour is pulled toward
       the subject colour nearby (a local average of fully opaque pixels),
       more strongly the more transparent the pixel is. Unlike subtracting an
       estimate of the old background, this cannot invent a colour (a red
       flag behind dark hair used to leave a green fringe). */
    function cutLayer() {
      var key = S.edge + '';
      if (S.cut && S.cutKey === key) return S.cut;
      var W = S.work.width, H = S.work.height, src = S.work.getContext('2d').getImageData(0, 0, W, H), d = src.data, a = S.alpha;
      var q = 4, gw = Math.ceil(W / q), gh = Math.ceil(H / q), acc = new Float32Array(gw * gh * 4), x, y, i;
      for (y = 0; y < H; y += 2) for (x = 0; x < W; x += 2) {
        i = y * W + x; if (a[i] < 235) continue;
        var gi = ((y / q | 0) * gw + (x / q | 0)) * 4; acc[gi] += d[i * 4]; acc[gi + 1] += d[i * 4 + 1]; acc[gi + 2] += d[i * 4 + 2]; acc[gi + 3]++;
      }
      var fgc = blurGrid(acc, gw, gh, 3);
      var out = new ImageData(W, H), o = out.data;
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        i = y * W + x; var al = edgeAlpha(a[i]), k = i * 4;
        if (al < 4) { o[k + 3] = 0; continue; }
        var r = d[k], g = d[k + 1], b = d[k + 2];
        if (al < 245) {
          var gj = ((y / q | 0) * gw + (x / q | 0)) * 4, wsum = fgc[gj + 3];
          if (wsum > 0) {
            var t = Math.pow(al / 255, 0.7), u = 1 - t;
            r = r * t + fgc[gj] / wsum * u; g = g * t + fgc[gj + 1] / wsum * u; b = b * t + fgc[gj + 2] / wsum * u;
          }
        }
        o[k] = r; o[k + 1] = g; o[k + 2] = b; o[k + 3] = al;
      }
      var c = canvas(W, H); c.getContext('2d').putImageData(out, 0, 0);
      S.cut = c; S.cutKey = key; S.layerCache = null; return c;
    }
    function blurGrid(acc, gw, gh, r) {
      var tmp = new Float32Array(acc.length), out = new Float32Array(acc.length), x, y, c, k;
      for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) for (c = 0; c < 4; c++) { var s = 0; for (k = -r; k <= r; k++) { var xx = x + k; if (xx >= 0 && xx < gw) s += acc[(y * gw + xx) * 4 + c]; } tmp[(y * gw + x) * 4 + c] = s; }
      for (y = 0; y < gh; y++) for (x = 0; x < gw; x++) for (c = 0; c < 4; c++) { var s2 = 0; for (k = -r; k <= r; k++) { var yy = y + k; if (yy >= 0 && yy < gh) s2 += tmp[(yy * gw + x) * 4 + c]; } out[(y * gw + x) * 4 + c] = s2; }
      return out;
    }
    function baseLayer() { return S.bg === 'original' || !S.alpha ? S.work : cutLayer(); }
    function bgColor() { return S.bg === 'original' || !S.alpha ? null : S.bg === 'custom' ? S.color : BGS[S.bg]; }
    /* Mip pyramid so strong downscaling stays sharp and alias-free */
    function pyramid(layer) {
      if (S.layerCache && S.layerCache.src === layer) return S.layerCache.levels;
      var lv = [{ c: layer, f: 1 }], cur = layer, f = 1;
      while (Math.max(cur.width, cur.height) > 600) {
        var n = canvas(cur.width / 2, cur.height / 2), x = n.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, n.width, n.height);
        f *= n.width / cur.width; lv.push({ c: n, f: f }); cur = n;
      }
      S.layerCache = { src: layer, levels: lv }; return lv;
    }
    function drawLayer(ctx, layer, ox, oy, pxPerMm) {
      var scale = S.s * pxPerMm, lv = pyramid(layer), L = lv[0];
      for (var i = 1; i < lv.length; i++) if (lv[i].f >= scale) L = lv[i];
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.translate(ox, oy); ctx.scale(pxPerMm, pxPerMm); ctx.rotate(S.rot * Math.PI / 180); ctx.scale(S.s, S.s); ctx.translate(-S.cx, -S.cy);
      ctx.scale(1 / L.f, 1 / L.f); ctx.drawImage(L.c, 0, 0); ctx.restore();
    }

    /* ---------------- Adjustments ---------------- */
    function adjActive() { var a = S.adj; return a.b || a.c || a.e || a.sat || a.sh; }
    function lut() {
      var a = S.adj, L = new Uint8ClampedArray(256), ev = Math.pow(2, a.e / 100);
      for (var v = 0; v < 256; v++) {
        var x = v / 255, lin = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
        lin *= ev; x = lin <= 0.0031308 ? lin * 12.92 : 1.055 * Math.pow(lin, 1 / 2.4) - 0.055;
        x += a.b / 100 * 0.5; x = (x - 0.5) * (1 + a.c / 100) + 0.5;
        L[v] = Math.round(clamp(x, 0, 1) * 255);
      }
      return L;
    }
    function adjust(ctx, w, h, sharpen) {
      if (!adjActive()) return;
      var im = ctx.getImageData(0, 0, w, h), d = im.data, L = lut(), sat = 1 + S.adj.sat / 100, n = d.length, i;
      for (i = 0; i < n; i += 4) {
        if (!d[i + 3]) continue;
        var r = L[d[i]], g = L[d[i + 1]], b = L[d[i + 2]];
        if (sat !== 1) { var l = 0.299 * r + 0.587 * g + 0.114 * b; r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat; }
        d[i] = r; d[i + 1] = g; d[i + 2] = b;
      }
      if (sharpen && S.adj.sh) unsharp(d, w, h, S.adj.sh / 100 * 1.2);
      ctx.putImageData(im, 0, 0);
    }
    function unsharp(d, w, h, amt) {
      var src = new Uint8ClampedArray(d), x, y, c;
      for (y = 1; y < h - 1; y++) for (x = 1; x < w - 1; x++) {
        var i = (y * w + x) * 4; if (!src[i + 3]) continue;
        for (c = 0; c < 3; c++) {
          var k = i + c, row = w * 4;
          var bl = (src[k - row - 4] + 2 * src[k - row] + src[k - row + 4] + 2 * src[k - 4] + 4 * src[k] + 2 * src[k + 4] + src[k + row - 4] + 2 * src[k + row] + src[k + row + 4]) / 16;
          d[k] = src[k] + amt * (src[k] - bl);
        }
      }
    }

    /* ---------------- Render the photo (the single source of output) ---------------- */
    function renderPhoto(Wpx, Hpx, opt) {
      opt = opt || {};
      var p0 = P(), c = canvas(Wpx, Hpx), x = c.getContext('2d'), k = Wpx / p0.w;
      var col = opt.original ? null : bgColor();
      if (col) {
        var t = canvas(Wpx, Hpx), tx = t.getContext('2d');
        drawLayer(tx, cutLayer(), Wpx / 2, Hpx / 2, k);
        adjust(tx, Wpx, Hpx, !opt.fast);
        x.fillStyle = col; x.fillRect(0, 0, Wpx, Hpx); x.drawImage(t, 0, 0);
      } else {
        x.fillStyle = '#fff'; x.fillRect(0, 0, Wpx, Hpx);
        drawLayer(x, S.work, Wpx / 2, Hpx / 2, k);
        adjust(x, Wpx, Hpx, !opt.fast);
      }
      return c;
    }
    function outPx(dpi) { var p0 = P(); return [px(p0.w, dpi), px(p0.h, dpi)]; }

    /* ---------------- Editor stage ---------------- */
    var view = { w: 0, h: 0, k: 1, dpr: 1 };
    function sizeStage() {
      var p0 = P(), bw = box.clientWidth || 320, dpr = Math.min(2, window.devicePixelRatio || 1);
      var bh = Math.round(clamp(bw * 1.05, 260, Math.min(560, (window.innerHeight || 800) * (window.innerWidth > 900 ? 0.52 : 0.62))));
      view.w = bw; view.h = bh; view.dpr = dpr;
      view.k = Math.min(bh * 0.74 / p0.h, bw * 0.74 / p0.w);
      stage.width = Math.round(bw * dpr); stage.height = Math.round(bh * dpr); stage.style.height = bh + 'px';
    }
    function stageLayer() {
      /* Display copy (<=1600 px) with background + colour adjustments */
      var key = [S.bg, S.color, S.edge, S.adj.b, S.adj.c, S.adj.e, S.adj.sat, !!S.alpha].join('|');
      if (S.stageLayer && S.stageLayer.key === key && S.stageLayer.work === S.work) return S.stageLayer;
      var W = S.work.width, H = S.work.height, f = Math.min(1, 1600 / Math.max(W, H)), c = canvas(W * f, H * f), x = c.getContext('2d');
      var col = bgColor();
      if (col) { var t = canvas(c.width, c.height), tx = t.getContext('2d'); tx.drawImage(cutLayer(), 0, 0, c.width, c.height); adjust(tx, c.width, c.height, false); x.fillStyle = col; x.fillRect(0, 0, c.width, c.height); x.drawImage(t, 0, 0); }
      else { x.drawImage(S.work, 0, 0, c.width, c.height); adjust(x, c.width, c.height, false); }
      S.stageLayer = { key: key, work: S.work, c: c, f: c.width / W };
      return S.stageLayer;
    }
    function paintStage() {
      if (!S.work) return;
      var p0 = P(), x = stage.getContext('2d'), dpr = view.dpr, k = view.k, cx = view.w / 2, cy = view.h / 2;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.fillStyle = getComputedStyle(stage).getPropertyValue('--ppm-stage') || '#2a2f3a'; x.fillRect(0, 0, view.w, view.h);
      var L = stageLayer();
      x.save(); x.imageSmoothingQuality = 'high';
      x.translate(cx, cy); x.scale(k, k); x.rotate(S.rot * Math.PI / 180); x.scale(S.s, S.s); x.translate(-S.cx, -S.cy); x.scale(1 / L.f, 1 / L.f);
      x.drawImage(L.c, 0, 0); x.restore();
      var fx = cx - p0.w * k / 2, fy = cy - p0.h * k / 2, fw = p0.w * k, fh = p0.h * k;
      /* dim outside the frame */
      x.fillStyle = 'rgba(10,12,18,.62)'; x.beginPath(); x.rect(0, 0, view.w, view.h); x.rect(fx, fy, fw, fh); x.fill('evenodd');
      x.strokeStyle = '#fff'; x.lineWidth = 1.5; x.strokeRect(fx, fy, fw, fh);
      if (S.guides) {
        var g = faceGeo(), cl = checks(), headOk = cl.length && cl[0][0] === 'ok';
        x.save(); x.translate(fx, fy); x.scale(k, k);
        var lw = 1 / k;
        x.setLineDash([4 / k, 3 / k]); x.lineWidth = lw; x.strokeStyle = 'rgba(255,255,255,.55)';
        x.beginPath(); x.moveTo(p0.w / 2, 0); x.lineTo(p0.w / 2, p0.h); x.stroke();
        if (p0.head && g) {
          /* target band for the crown, given where the chin is now */
          var chin = toFrame(g.chin), hair = toFrame(g.hair), crown = toFrame(g.crown);
          var refTop = p0.ref === 'hairline' ? hair : crown;
          x.setLineDash([]); x.strokeStyle = headOk ? 'rgba(74,222,128,.95)' : 'rgba(251,191,36,.95)'; x.lineWidth = 1.6 / k;
          var bandTop = chin.y - p0.head[1], bandBot = chin.y - p0.head[0];
          x.fillStyle = headOk ? 'rgba(74,222,128,.16)' : 'rgba(251,191,36,.16)';
          x.fillRect(0, bandTop, p0.w, bandBot - bandTop);
          line(x, 0, bandTop, p0.w, bandTop); line(x, 0, bandBot, p0.w, bandBot);
          x.strokeStyle = 'rgba(56,189,248,.95)'; line(x, p0.w * 0.25, chin.y, p0.w * 0.75, chin.y);
          x.fillStyle = 'rgba(56,189,248,.95)'; dot(x, refTop.x, refTop.y, 2.2 / k); dot(x, chin.x, chin.y, 2.2 / k);
          label(x, p0.ref === 'hairline' ? 'hairline' : 'crown', 1 / k, bandTop - 2 / k, k);
          label(x, 'chin', 1 / k, chin.y - 2 / k, k);
        } else if (!g) {
          /* no face: generic oval at the target size */
          var th = headTarget(p0), top = Math.max(1.5, (p0.h - th) * 0.42);
          x.setLineDash([]); x.strokeStyle = 'rgba(255,255,255,.8)'; x.lineWidth = 1.4 / k;
          x.beginPath(); x.ellipse(p0.w / 2, top + th / 2, th * 0.37, th / 2, 0, 0, Math.PI * 2); x.stroke();
        }
        if (p0.eye) {
          var e1 = p0.h * (1 - p0.eye[1] / 100), e2 = p0.h * (1 - p0.eye[0] / 100);
          x.setLineDash([2 / k, 2 / k]); x.strokeStyle = 'rgba(196,181,253,.95)'; x.lineWidth = 1.2 / k;
          line(x, 0, e1, p0.w, e1); line(x, 0, e2, p0.w, e2); label(x, 'eyes', p0.w - 9 / k, e1 - 2 / k, k);
        }
        x.restore();
      }
    }
    function line(x, a, b, c, d) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); }
    function dot(x, a, b, r) { x.beginPath(); x.arc(a, b, r, 0, Math.PI * 2); x.fill(); }
    function label(x, t, a, b, k) { x.save(); x.setLineDash([]); x.font = (11 / k) + 'px system-ui,sans-serif'; x.fillStyle = 'rgba(255,255,255,.95)'; x.shadowColor = 'rgba(0,0,0,.8)'; x.shadowBlur = 3; x.fillText(t, a, b); x.restore(); }

    /* pointer: drag = move, two fingers = pinch zoom, wheel = zoom */
    var ptrs = {}, pinch = null;
    function screenToSrc(sx, sy) { return fromFrame({ x: (sx - view.w / 2) / view.k + P().w / 2, y: (sy - view.h / 2) / view.k + P().h / 2 }); }
    function zoomAt(f, sx, sy) {
      S.manual = true; var before = screenToSrc(sx, sy); setS(S.s * f);
      var after = screenToSrc(sx, sy); S.cx += before.x - after.x; S.cy += before.y - after.y; syncControls(); paintAll(true);
    }
    function local(e) { var r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
    stage.addEventListener('pointerdown', function (e) { if (!S.work) return; stage.setPointerCapture(e.pointerId); ptrs[e.pointerId] = local(e); pinch = null; });
    stage.addEventListener('pointermove', function (e) {
      if (!ptrs[e.pointerId]) return;
      var p = local(e), ids = Object.keys(ptrs);
      if (ids.length === 1) {
        var a = screenToSrc(ptrs[e.pointerId].x, ptrs[e.pointerId].y), b = screenToSrc(p.x, p.y);
        S.manual = true; S.cx -= b.x - a.x; S.cy -= b.y - a.y; ptrs[e.pointerId] = p; paintAll(true);
      } else if (ids.length >= 2) {
        ptrs[e.pointerId] = p;
        var A = ptrs[ids[0]], B = ptrs[ids[1]], d = Math.hypot(A.x - B.x, A.y - B.y), m = mid(A, B);
        if (pinch) {
          var src = screenToSrc(pinch.m.x, pinch.m.y); setS(S.s * d / pinch.d);
          var now = screenToSrc(m.x, m.y); S.cx += src.x - now.x; S.cy += src.y - now.y; syncControls(); paintAll(true);
        }
        pinch = { d: d, m: m };
      }
    });
    var up = function (e) { delete ptrs[e.pointerId]; pinch = null; paintAll(); };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    /* wheel zooms only with Ctrl (trackpad pinch also sends ctrlKey), so scrolling the page over the editor keeps scrolling */
    stage.addEventListener('wheel', function (e) { if (!S.work || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); var p = local(e); zoomAt(Math.exp(-e.deltaY * 0.0015), p.x, p.y); }, { passive: false });
    stage.addEventListener('keydown', function (e) {
      if (!S.work) return;
      var step = (e.shiftKey ? 2 : 0.5) / S.s, used = true, v = null;
      if (e.key === 'ArrowLeft') v = { x: step, y: 0 }; else if (e.key === 'ArrowRight') v = { x: -step, y: 0 };
      else if (e.key === 'ArrowUp') v = { x: 0, y: step }; else if (e.key === 'ArrowDown') v = { x: 0, y: -step };
      else if (e.key === '+' || e.key === '=') zoomAt(1.05, view.w / 2, view.h / 2);
      else if (e.key === '-' || e.key === '_') zoomAt(1 / 1.05, view.w / 2, view.h / 2);
      else used = false;
      S.manual = true; if (v) { var r = R(v, -S.rot); S.cx += r.x; S.cy += r.y; paintAll(); }
      if (used) e.preventDefault();
    });

    /* zoom slider maps log(s) over its range */
    function syncControls() {
      if (!S.work) return;
      var r = sRange(), t = (Math.log(S.s) - Math.log(r[0])) / (Math.log(r[1]) - Math.log(r[0]));
      $('#ppmZoom').value = Math.round(t * 1000);
      var rr = ((S.rot + 180) % 360 + 360) % 360 - 180, q = Math.round(rr / 90) * 90, fine = rr - q;
      $('#ppmRot').value = fine.toFixed(1); $('#ppmRotV').textContent = (Math.round(fine * 10) / 10) + '°';
    }
    $('#ppmZoom').oninput = function () {
      var r = sRange(), t = this.value / 1000; var f = Math.exp(Math.log(r[0]) + t * (Math.log(r[1]) - Math.log(r[0]))) / S.s;
      zoomAt(f, view.w / 2, view.h / 2);
    };
    $('#ppmZi').onclick = function () { zoomAt(1.06, view.w / 2, view.h / 2); };
    $('#ppmZo').onclick = function () { zoomAt(1 / 1.06, view.w / 2, view.h / 2); };
    function rotateBy(d) { S.manual = true; var c0 = fromFrame({ x: P().w / 2, y: P().h / 2 }); S.rot += d; S.cx = c0.x; S.cy = c0.y; syncControls(); paintAll(); }
    $('#ppmRl').onclick = function () { rotateBy(-90); };
    $('#ppmRr').onclick = function () { rotateBy(90); };
    $('#ppmRot').oninput = function () {
      var rr = ((S.rot + 180) % 360 + 360) % 360 - 180, q = Math.round(rr / 90) * 90;
      S.manual = true; var c0 = fromFrame({ x: P().w / 2, y: P().h / 2 }); S.rot = q + parseFloat(this.value); S.cx = c0.x; S.cy = c0.y;
      $('#ppmRotV').textContent = (Math.round(parseFloat(this.value) * 10) / 10) + '°'; paintAll(true);
    };
    $('#ppmRot').onchange = function () { paintAll(); };
    $('#ppmReset').onclick = function () { basicFit(); S.autoMsg = ''; paintAll(); setStatus(st, ''); };
    $('#ppmAuto').onclick = function () { if (!S.face) { setStatus(st, S.faceErr || 'No face was found, so the photo cannot be positioned automatically.', 1); return; } autoFit(); setStatus(st, S.autoMsg); };
    $('#ppmGuides').onchange = function () { S.guides = this.checked; paintStage(); };

    /* ---------------- Size controls ---------------- */
    function paintInfo() {
      var p0 = P(), w = outPx(S.dpi), h = '';
      h += '<p class="ppm-dim"><b>' + mmStr(p0.w) + ' × ' + mmStr(p0.h) + ' mm</b> (' + (p0.w / 25.4).toFixed(2) + ' × ' + (p0.h / 25.4).toFixed(2) + ' in) · <b>' + w[0] + ' × ' + w[1] + ' px</b> at ' + S.dpi + ' DPI</p>';
      h += '<dl class="ppm-req">';
      if (p0.head) h += '<dt>' + (p0.ref === 'hairline' ? 'Face (chin to hairline)' : 'Head (chin to crown)') + '</dt><dd>' + mmStr(p0.head[0]) + '–' + mmStr(p0.head[1]) + ' mm</dd>';
      if (p0.eye) h += '<dt>Eye height</dt><dd>' + p0.eye[0] + '–' + p0.eye[1] + '% from the bottom</dd>';
      if (p0.width) h += '<dt>Face width</dt><dd>' + p0.width[0] + '–' + p0.width[1] + ' mm</dd>';
      h += '<dt>Background</dt><dd>' + esc(p0.bgText) + '</dd>';
      if (p0.digital) h += '<dt>Online upload</dt><dd>' + p0.digital.w + ' × ' + p0.digital.h + ' px JPEG' + (p0.digital.kb ? ', up to ' + p0.digital.kb + ' KB' : '') + '</dd>';
      h += '</dl>';
      if (p0.note) h += '<p class="ppm-note">' + esc(p0.note) + '</p>';
      if (p0.src) h += '<p class="ppm-src">Source: <a href="' + esc(p0.src[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(p0.src[0]) + '</a>. Checked ' + (p0.chk || 'November 2026') + '.</p>';
      h += '<details class="ppm-comp"><summary>Composition rules (most countries)</summary><ul>' +
        '<li>Face the camera, neutral expression, mouth closed, eyes open and visible.</li><li>Even light, no shadows on the face or background, no red eye.</li>' +
        '<li>No hats or head coverings unless for religious or medical reasons.</li><li>Glasses: not allowed for US passports and discouraged in many countries; remove them if you can.</li>' +
        '<li>Recent photo (usually within the last 6 months), not edited to change your appearance.</li></ul></details>';
      $('#ppmInfo').innerHTML = h;
      var dg = $('#ppmDigital');
      if (p0.digital) { dg.hidden = false; dg.textContent = 'Online upload JPG (' + p0.digital.w + ' × ' + p0.digital.h + ' px' + (p0.digital.kb ? ', ≤ ' + p0.digital.kb + ' KB' : '') + ')'; } else dg.hidden = true;
    }
    $('#ppmPreset').onchange = function () {
      var old = P(), keepRel = S.work && !S.face;
      S.preset = PRESETS[+this.value];
      $('#ppmCustom').hidden = !S.preset.custom;
      presetChanged(old, keepRel);
    };
    function presetChanged(old, keepRel) {
      paintInfo(); sizeStage();
      if (S.work) {
        if (S.face) autoFit(); else { setS(S.s * P().h / old.h); }
        if (S.bg !== 'original' && S.alpha) {} /* keep the user's background */
      }
      paintAll();
    }
    ['#ppmCw', '#ppmCh', '#ppmChmin', '#ppmChmax'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        var old = P();
        var w = parseFloat($('#ppmCw').value), h = parseFloat($('#ppmCh').value);
        if (!(w >= 10 && w <= 200) || !(h >= 10 && h <= 200)) { setStatus(st, 'Width and height must be between 10 and 200 mm.', 1); return; }
        S.custom = { w: w, h: h, hmin: $('#ppmChmin').value, hmax: $('#ppmChmax').value };
        var hm = parseFloat(S.custom.hmin), hx = parseFloat(S.custom.hmax);
        if ((hm || hx) && !(hm > 0 && hx >= hm && hx <= h)) setStatus(st, 'The head range needs a minimum and a maximum, and the maximum cannot be more than the photo height.', 1); else setStatus(st, '');
        presetChanged(old);
      });
    });
    root.querySelectorAll('#ppmDpi button').forEach(function (b) {
      b.onclick = function () {
        root.querySelectorAll('#ppmDpi button').forEach(function (o) { o.classList.toggle('active', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
        var c = $('#ppmDpiC'); c.hidden = b.dataset.d !== 'c';
        S.dpi = b.dataset.d === 'c' ? clamp(parseInt(c.value, 10) || 400, 150, 1200) : +b.dataset.d;
        paintInfo(); paintAll();
      };
    });
    $('#ppmDpiC').onchange = function () {
      var v = parseInt(this.value, 10);
      if (!(v >= 150 && v <= 1200)) { setStatus(st, 'Choose a DPI between 150 and 1200.', 1); v = clamp(v || 300, 150, 1200); this.value = v; }
      S.dpi = v; paintInfo(); paintAll();
    };

    /* ---------------- Background ---------------- */
    function paintBgButtons() {
      root.querySelectorAll('#ppmBgs [data-b]').forEach(function (b) { var on = b.dataset.b === S.bg; b.classList.toggle('on', on); if (b.tagName === 'BUTTON') b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      $('#ppmUndo').disabled = !S.hist.length;
      $('#ppmEdgeBox').hidden = !(S.alpha && S.bg !== 'original');
    }
    function pushHist() { S.hist.push({ bg: S.bg, color: S.color, edge: S.edge }); if (S.hist.length > 30) S.hist.shift(); }
    function setBg(b, color) {
      if (!S.work) return;
      if (b === S.bg && (b !== 'custom' || color === S.color)) return;
      if (b === 'original') { pushHist(); S.bg = 'original'; afterBg(); return; }
      var go = function () { pushHist(); S.bg = b; if (color) S.color = color; afterBg(); };
      if (S.alpha) { go(); return; }
      runSeg().then(function (ok) { if (ok) go(); });
    }
    function afterBg() { S.stageLayer = null; paintBgButtons(); paintAll(); if (S.face) paintAll(); }
    root.querySelectorAll('#ppmBgs button').forEach(function (b) { b.onclick = function () { setBg(b.dataset.b); }; });
    $('#ppmColor').addEventListener('input', function () { if (S.bg === 'custom' && S.alpha) { S.color = this.value; S.stageLayer = null; paintAll(true); } });
    $('#ppmColor').addEventListener('change', function () { var v = this.value; if (S.bg === 'custom' && S.alpha) { S.color = v; paintAll(); } else setBg('custom', v); });
    $('#ppmUndo').onclick = function () {
      var h = S.hist.pop(); if (!h) return;
      S.bg = h.bg; S.color = h.color; S.edge = h.edge; S.cut = null; $('#ppmEdge').value = S.edge; edgeLabel(); afterBg();
    };
    function edgeLabel() { $('#ppmEdgeV').textContent = ['Softest', 'Softer', 'Normal', 'Tighter', 'Tightest'][S.edge + 2]; }
    $('#ppmEdge').oninput = function () { edgeLabel(); };
    $('#ppmEdge').onchange = function () { pushHist(); S.edge = +this.value; S.cut = null; S.stageLayer = null; edgeLabel(); paintBgButtons(); paintAll(); };

    function runSeg() {
      if (S.segBusy) return Promise.resolve(false);
      var id = ++segRun, prog = $('#ppmSegProg'), bar = $('#ppmSegBar'), txt = $('#ppmSegTxt');
      S.segBusy = true; prog.hidden = false; bar.style.width = '3%'; txt.textContent = 'Loading the background remover…';
      root.querySelectorAll('#ppmBgs button, #ppmColor').forEach(function (b) { b.disabled = true; });
      var W = S.work.width, H = S.work.height, f = Math.min(1, 2048 / Math.max(W, H)), small = canvas(W * f, H * f);
      small.getContext('2d').drawImage(S.work, 0, 0, small.width, small.height);
      var t0 = Date.now();
      return Promise.all([segModule(), toBlob(small, 'image/png')]).then(function (r) {
        txt.textContent = 'Removing the background on your device…';
        return r[0](r[1], {
          model: 'isnet_fp16',
          progress: function (key, cur, tot) {
            if (id !== segRun) return;
            if (key && String(key).indexOf('fetch') === 0 && tot) { var pct = Math.round(cur / tot * 100); bar.style.width = Math.max(3, pct * 0.85) + '%'; txt.textContent = 'Downloading the AI model (one time, about 90 MB)… ' + pct + '%'; }
            else { bar.style.width = '90%'; txt.textContent = 'Removing the background on your device…'; }
          },
          output: { format: 'image/png', quality: 1 }
        });
      }).then(function (blob) { return createImageBitmap(blob); }).then(function (bmp) {
        if (id !== segRun) return false;
        /* alpha at work resolution (smooth upscale) */
        var c = canvas(W, H), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, W, H); if (bmp.close) bmp.close();
        var d = x.getImageData(0, 0, W, H).data, a = new Uint8ClampedArray(W * H);
        for (var i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
        S.alpha = a; S.cut = null; S.layerCache = null;
        S.maskWarn = maskCheck();
        bar.style.width = '100%'; txt.textContent = 'Background removed in ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s. Check the edges around the hair before you download.';
        if (S.face && !S.manual) { autoFit(); setStatus(st, S.autoMsg); } /* the top of the hair is now known */
        if (window._ga) window._ga('passport_photo_bg', { ok: 1 });
        return true;
      }).catch(function (e) {
        console.warn('[passport] background removal failed', e);
        if (id === segRun) { txt.textContent = 'Background removal could not run here (offline, blocked or out of memory). Your original background is kept.'; bar.style.width = '0'; }
        return false;
      }).then(function (ok) {
        S.segBusy = false; root.querySelectorAll('#ppmBgs button, #ppmColor').forEach(function (b) { b.disabled = false; });
        return ok;
      });
    }
    /* Honest quality check: the face itself must be fully kept */
    function maskCheck() {
      if (!S.face || !S.alpha) return '';
      var W = S.work.width, H = S.work.height, f = S.face, idx = [1, 168, 6, 4, 50, 280, 200, 9], low = 0;
      idx.forEach(function (i) { var p = f.pts[i]; if (!p) return; var x = Math.round(p.x * W), y = Math.round(p.y * H); if (x >= 0 && y >= 0 && x < W && y < H && S.alpha[y * W + x] < 200) low++; });
      var top = S.alpha.subarray(0, W), edgeFg = 0; for (var i = 0; i < W; i += 4) if (top[i] > 128) edgeFg++;
      if (low) return 'Background removal also removed part of the face. Use the original background or a photo with a plainer background.';
      return '';
    }

    /* ---------------- Adjustments ---------------- */
    [['ppmB', 'b'], ['ppmC', 'c'], ['ppmE', 'e'], ['ppmSat', 'sat'], ['ppmSh', 'sh']].forEach(function (p) {
      var el = $('#' + p[0]), out = $('#' + p[0] + 'V');
      var show = function () { var v = +el.value; out.textContent = p[1] === 'e' ? (v > 0 ? '+' : '') + (v / 100).toFixed(2) + ' EV' : (v > 0 && p[1] !== 'sh' ? '+' : '') + v; };
      el.oninput = function () { S.adj[p[1]] = +el.value; show(); S.stageLayer = null; paintAll(true); };
      el.onchange = function () { paintAll(); };
      show();
    });
    $('#ppmAdjReset').onclick = function () {
      S.adj = { b: 0, c: 0, e: 0, sat: 0, sh: 0 };
      ['ppmB', 'ppmC', 'ppmE', 'ppmSat', 'ppmSh'].forEach(function (id) { $('#' + id).value = 0; $('#' + id).oninput(); });
      paintAll();
    };

    /* ---------------- Preview + checks ---------------- */
    var raf = 0, fastPending = false;
    function paintAll(fast) {
      if (!S.work) return;
      fastPending = fastPending || !!fast;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0; var f = fastPending; fastPending = false;
        paintStage(); paintChecks(); paintOut(f); paintSheet(); paintBa();
      });
    }
    function paintChecks() {
      var ul = $('#ppmChecks'), cl = checks();
      ul.innerHTML = cl.map(function (c) { return '<li class="ppm-' + c[0] + '">' + esc(c[1]) + '</li>'; }).join('');
    }
    var outCanvas = $('#ppmOut');
    function paintOut(fast) {
      var p0 = P(), box2 = outCanvas.parentNode, maxW = Math.min(260, (box2.clientWidth || 260) - 8), dpr = Math.min(2, window.devicePixelRatio || 1);
      var cssW = Math.min(maxW, 220 * p0.w / Math.max(p0.w, p0.h) * 1.2), cssH = cssW * p0.h / p0.w;
      var c = renderPhoto(Math.round(cssW * dpr), Math.round(cssH * dpr), { fast: fast });
      outCanvas.width = c.width; outCanvas.height = c.height; outCanvas.style.width = cssW + 'px'; outCanvas.style.height = cssH + 'px';
      outCanvas.getContext('2d').drawImage(c, 0, 0);
      var o = outPx(S.dpi);
      $('#ppmOutMeta').textContent = mmStr(p0.w) + ' × ' + mmStr(p0.h) + ' mm · ' + o[0] + ' × ' + o[1] + ' px at ' + S.dpi + ' DPI · ' + (bgColor() ? BG_NAMES[S.bg] + ' background' : 'Original background');
    }
    function paintBa() {
      if ($('#ppmEdgeBox').hidden) return;
      var p0 = P(), w = 120, h = Math.round(w * p0.h / p0.w), dpr = Math.min(2, window.devicePixelRatio || 1);
      [['#ppmBefore', true], ['#ppmAfter', false]].forEach(function (q) {
        var el = $(q[0]), c = renderPhoto(w * dpr, h * dpr, { original: q[1], fast: true });
        el.width = c.width; el.height = c.height; el.style.width = w + 'px'; el.style.height = h + 'px'; el.getContext('2d').drawImage(c, 0, 0);
      });
    }

    /* ---------------- Sheet ---------------- */
    function paperSize() { return S.paper.id === 'custom' ? { w: S.cpaper.w, h: S.cpaper.h } : { w: S.paper.w, h: S.paper.h }; }
    function fit(pw, ph, w, h, m, g) {
      var cols = Math.floor((pw - 2 * m + g + 1e-6) / (w + g)), rows = Math.floor((ph - 2 * m + g + 1e-6) / (h + g));
      return { cols: Math.max(0, cols), rows: Math.max(0, rows), n: Math.max(0, cols) * Math.max(0, rows), pw: pw, ph: ph };
    }
    function layout() {
      var p0 = P(), ps = paperSize(), m = S.margin, g = S.gap;
      var por = fit(Math.min(ps.w, ps.h), Math.max(ps.w, ps.h), p0.w, p0.h, m, g), lan = fit(Math.max(ps.w, ps.h), Math.min(ps.w, ps.h), p0.w, p0.h, m, g);
      var asGiven = ps.w <= ps.h ? por : lan;
      var L = S.orient === 'p' ? por : S.orient === 'l' ? lan : (lan.n > por.n ? lan : (por.n > lan.n ? por : asGiven));
      var want = parseInt(S.copies, 10), n = L.n;
      if (want > 0) n = Math.min(n, want);
      var rows = L.cols ? Math.ceil(n / L.cols) : 0, cols = Math.min(L.cols, n);
      var gw = cols * p0.w + Math.max(0, cols - 1) * g, gh = rows * p0.h + Math.max(0, rows - 1) * g;
      var x0 = (L.pw - gw) / 2, y0 = want > 0 && n < L.n ? m : (L.ph - gh) / 2;
      if (want > 0 && n < L.n) y0 = Math.max(m, Math.min((L.ph - gh) / 2, m)); /* partial sheets start at the top so the rest of the paper can be reused */
      var pos = [];
      for (var i = 0; i < n; i++) pos.push([x0 + (i % L.cols) * (p0.w + g), y0 + Math.floor(i / L.cols) * (p0.h + g)]);
      var marks = [], ml = Math.min(3, m - 1);
      if (S.marks && ml >= 1 && n) {
        var xs = {}, ys = {};
        pos.forEach(function (q) { xs[q[0].toFixed(3)] = 1; xs[(q[0] + p0.w).toFixed(3)] = 1; ys[q[1].toFixed(3)] = 1; ys[(q[1] + p0.h).toFixed(3)] = 1; });
        var gx0 = x0, gx1 = x0 + gw, gy0 = y0, gy1 = y0 + gh;
        Object.keys(xs).forEach(function (k) { var x = +k; marks.push([x, gy0 - 1 - ml, x, gy0 - 1]); marks.push([x, gy1 + 1, x, gy1 + 1 + ml]); });
        Object.keys(ys).forEach(function (k) { var y = +k; marks.push([gx0 - 1 - ml, y, gx0 - 1, y]); marks.push([gx1 + 1, y, gx1 + 1 + ml, y]); });
        if (g >= 3) pos.forEach(function (q) { /* corner ticks inside wide gaps */
          var t = Math.min(1.5, g / 2 - 0.5), a = q[0], b = q[1], c2 = q[0] + p0.w, d = q[1] + p0.h;
          [[a, b, -1, -1], [c2, b, 1, -1], [a, d, -1, 1], [c2, d, 1, 1]].forEach(function (k) { marks.push([k[0] + k[2] * 0.5, k[1], k[0] + k[2] * (0.5 + t), k[1]]); marks.push([k[0], k[1] + k[3] * 0.5, k[0], k[1] + k[3] * (0.5 + t)]); });
        });
      }
      var scale = null;
      /* 50 mm check line under the grid, clear of the crop marks */
      if (S.scale && n) { var below = L.ph - (y0 + gh), off = marks.length ? ml + 3 : 3; if (below >= off + 2 && x0 + 50 <= L.pw - 2) scale = { x: Math.max(x0, 3), y: y0 + gh + off }; }
      return { noMarks: S.marks && ml < 1, pw: L.pw, ph: L.ph, cols: cols, rows: rows, n: n, max: L.n, pos: pos, marks: marks, scale: scale, w: p0.w, h: p0.h };
    }
    function drawSheet(x, Lt, k, photo) {
      x.fillStyle = '#fff'; x.fillRect(0, 0, Lt.pw * k, Lt.ph * k);
      x.imageSmoothingQuality = 'high';
      Lt.pos.forEach(function (q) {
        var X = Math.round(q[0] * k), Y = Math.round(q[1] * k);
        x.drawImage(photo, X, Y, photo.width, photo.height);
      });
      x.strokeStyle = '#000'; x.lineWidth = Math.max(1, 0.15 * k); x.lineCap = 'butt';
      Lt.marks.forEach(function (m) { line(x, m[0] * k, m[1] * k, m[2] * k, m[3] * k); });
      if (S.lines) { x.strokeStyle = '#b8b8b8'; x.lineWidth = Math.max(1, 0.1 * k); Lt.pos.forEach(function (q) { x.strokeRect(q[0] * k, q[1] * k, Lt.w * k, Lt.h * k); }); }
      if (Lt.scale) {
        var s = Lt.scale; x.strokeStyle = '#000'; x.lineWidth = Math.max(1, 0.25 * k);
        line(x, s.x * k, s.y * k, (s.x + 50) * k, s.y * k); line(x, s.x * k, (s.y - 1.5) * k, s.x * k, (s.y + 1.5) * k); line(x, (s.x + 50) * k, (s.y - 1.5) * k, (s.x + 50) * k, (s.y + 1.5) * k);
        x.fillStyle = '#000'; x.font = (2.6 * k) + 'px Arial,sans-serif'; x.fillText('50 mm – measure to check the print size', (s.x + 52) * k, (s.y + 0.9) * k);
      }
    }
    function paintSheet() {
      var Lt = layout(), cv = $('#ppmSheet'), wrap = cv.parentNode, dpr = Math.min(2, window.devicePixelRatio || 1);
      var cssW = Math.min(wrap.clientWidth || 300, 420), k = cssW / Lt.pw, cssH = Lt.ph * k;
      if (cssH > 520) { k = 520 / Lt.ph; cssH = 520; cssW = Lt.pw * k; }
      cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
      var x = cv.getContext('2d'), kk = k * dpr, photo = renderPhoto(Math.max(1, Math.round(Lt.w * kk)), Math.max(1, Math.round(Lt.h * kk)), { fast: true });
      drawSheet(x, Lt, kk, photo);
      var ps = paperSize();
      $('#ppmSheetMeta').textContent = Lt.n ? (S.paper.id === 'custom' ? 'Custom ' + mmStr(ps.w) + ' × ' + mmStr(ps.h) + ' mm' : S.paper.name) + ' · ' + (Lt.pw > Lt.ph ? 'landscape' : 'portrait') + ' · ' + pl(Lt.n, 'photo') + ' (' + Lt.cols + ' × ' + Lt.rows + ')' + (Lt.n < Lt.max ? ' of ' + Lt.max + ' that fit' : '') + ' at ' + mmStr(Lt.w) + ' × ' + mmStr(Lt.h) + ' mm'
        : 'No photo fits on this paper with these margins. Use a larger paper or smaller margins.';
      if (Lt.n && Lt.noMarks) $('#ppmSheetMeta').textContent += '. Crop marks need a margin of at least 2 mm; with no margin, cut along the photo edges or turn on cutting lines.';
    }
    $('#ppmPaper').onchange = function () { S.paper = PAPERS[+this.value]; $('#ppmPCustom').hidden = S.paper.id !== 'custom'; S.margin = S.paper.m; S.gap = S.paper.g; $('#ppmMargin').value = S.margin; $('#ppmGap').value = S.gap; paintAll(); };
    function num(id, lo, hi, def) { var v = parseFloat($(id).value); if (!(v >= lo && v <= hi)) { v = def; $(id).value = def; } return v; }
    $('#ppmPw').onchange = $('#ppmPh').onchange = function () { S.cpaper = { w: num('#ppmPw', 30, 1000, 150), h: num('#ppmPh', 30, 1000, 100) }; paintAll(); };
    $('#ppmOrient').onchange = function () { S.orient = this.value; paintAll(); };
    $('#ppmMargin').onchange = function () { S.margin = num('#ppmMargin', 0, 50, 6); paintAll(); };
    $('#ppmGap').onchange = function () { S.gap = num('#ppmGap', 0, 30, 2); paintAll(); };
    $('#ppmCopies').onchange = function () { var v = parseInt(this.value, 10); S.copies = v > 0 ? String(Math.min(200, v)) : ''; this.value = S.copies; paintAll(); };
    $('#ppmMarks').onchange = function () { S.marks = this.checked; paintAll(); };
    $('#ppmLines').onchange = function () { S.lines = this.checked; paintAll(); };
    $('#ppmScale').onchange = function () { S.scale = this.checked; paintAll(); };

    /* ---------------- Export ---------------- */
    function fileBase() { var p0 = P(); return 'passport-photo-' + p0.id + '-' + mmStr(p0.w).replace('.', '_') + 'x' + mmStr(p0.h).replace('.', '_') + 'mm'; }
    function photoFile(type, dpi) {
      var o = outPx(dpi);
      if (o[0] * o[1] > CANVAS_LIMIT) return Promise.reject(new Error('That resolution is too large for this device. Choose a lower DPI.'));
      var c = renderPhoto(o[0], o[1]);
      return toBlob(c, type, 0.95).then(function (b) { return b.arrayBuffer(); }).then(function (buf) {
        var u = type === 'image/png' ? pngDpi(buf, dpi) : jpegDpi(buf, dpi);
        return { blob: new Blob([u], { type: type }), bytes: u, w: o[0], h: o[1], dpi: dpi };
      });
    }
    function digitalFile() {
      var p0 = P(), dg = p0.digital, c = renderPhoto(dg.w, dg.h), dpi = Math.round(dg.w / (p0.w / 25.4));
      var tryQ = function (q) { return toBlob(c, 'image/jpeg', q).then(function (b) { return (!dg.kb || b.size <= dg.kb * 1024 || q <= 0.5) ? { b: b, q: q } : tryQ(Math.round((q - 0.05) * 100) / 100); }); };
      return tryQ(0.95).then(function (r) { return r.b.arrayBuffer().then(function (buf) { var u = jpegDpi(buf, dpi); return { blob: new Blob([u], { type: 'image/jpeg' }), bytes: u, w: dg.w, h: dg.h, dpi: dpi, q: r.q, over: dg.kb && u.length > dg.kb * 1024 }; }); });
    }
    function sheetRaster(type) {
      var Lt = layout(); if (!Lt.n) return Promise.reject(new Error('No photo fits on this paper. Change the paper size or margins.'));
      var dpi = S.dpi, note = '';
      while (px(Lt.pw, dpi) * px(Lt.ph, dpi) > CANVAS_LIMIT && dpi > 150) { dpi = Math.max(150, Math.floor(dpi * 0.8)); note = 'This device cannot make an image that large at ' + S.dpi + ' DPI, so the sheet image is ' + dpi + ' DPI. The PDF sheet keeps the full resolution.'; }
      var k = dpi / 25.4, c = canvas(px(Lt.pw, dpi), px(Lt.ph, dpi)), photo = renderPhoto(px(Lt.w, dpi), px(Lt.h, dpi));
      drawSheet(c.getContext('2d'), Lt, k, photo);
      return toBlob(c, type, 0.95).then(function (b) { return b.arrayBuffer(); }).then(function (buf) {
        var u = type === 'image/png' ? pngDpi(buf, dpi) : jpegDpi(buf, dpi);
        return { blob: new Blob([u], { type: type }), bytes: u, w: c.width, h: c.height, dpi: dpi, n: Lt.n, note: note, layout: Lt };
      });
    }
    function sheetPdf() {
      var Lt = layout(); if (!Lt.n) return Promise.reject(new Error('No photo fits on this paper. Change the paper size or margins.'));
      return Promise.all([loadSri(PDFLIB.src, PDFLIB.sri, 'PDFLib'), photoFile('image/jpeg', S.dpi)]).then(function (r) {
        var L = r[0], ph = r[1], pt = 72 / 25.4;
        return L.PDFDocument.create().then(function (doc) {
          doc.setTitle('Passport photos – ' + P().name); doc.setCreator('Tarumak Studio Passport Photo Maker'); doc.setProducer('Tarumak Studio');
          var page = doc.addPage([Lt.pw * pt, Lt.ph * pt]);
          return Promise.all([doc.embedJpg(ph.bytes), doc.embedFont(L.StandardFonts.Helvetica)]).then(function (e) {
            var img = e[0], font = e[1], H = Lt.ph * pt, black = L.rgb(0, 0, 0);
            Lt.pos.forEach(function (q) { page.drawImage(img, { x: q[0] * pt, y: H - (q[1] + Lt.h) * pt, width: Lt.w * pt, height: Lt.h * pt }); });
            if (S.lines) Lt.pos.forEach(function (q) { page.drawRectangle({ x: q[0] * pt, y: H - (q[1] + Lt.h) * pt, width: Lt.w * pt, height: Lt.h * pt, borderColor: L.rgb(0.72, 0.72, 0.72), borderWidth: 0.25 }); });
            Lt.marks.forEach(function (m) { page.drawLine({ start: { x: m[0] * pt, y: H - m[1] * pt }, end: { x: m[2] * pt, y: H - m[3] * pt }, thickness: 0.4, color: black }); });
            if (Lt.scale) {
              var s = Lt.scale, y = H - s.y * pt;
              page.drawLine({ start: { x: s.x * pt, y: y }, end: { x: (s.x + 50) * pt, y: y }, thickness: 0.7, color: black });
              [s.x, s.x + 50].forEach(function (xx) { page.drawLine({ start: { x: xx * pt, y: y - 1.5 * pt }, end: { x: xx * pt, y: y + 1.5 * pt }, thickness: 0.7, color: black }); });
              page.drawText('50 mm - measure to check the print size', { x: (s.x + 52) * pt, y: y - 0.9 * pt, size: 7.4, font: font, color: black });
            }
            return doc.save();
          });
        }).then(function (bytes) { return { blob: new Blob([bytes], { type: 'application/pdf' }), bytes: bytes, n: Lt.n, layout: Lt, photo: ph }; });
      });
    }
    var busy = false;
    root.querySelectorAll('#ppmDl button').forEach(function (b) {
      b.onclick = function () {
        if (!S.work || busy) return;
        var t = b.dataset.x, dl = $('#ppmDlSt'), p0 = P(), Lt = layout(), paperId = S.paper.id, job;
        busy = true; setStatus(dl, 'Preparing the file…');
        if (t === 'jpg' || t === 'png') job = photoFile(t === 'png' ? 'image/png' : 'image/jpeg', S.dpi).then(function (r) { return [r, fileBase() + '-' + S.dpi + 'dpi.' + t, r.w + ' × ' + r.h + ' px, ' + S.dpi + ' DPI (' + mmStr(p0.w) + ' × ' + mmStr(p0.h) + ' mm when printed)']; });
        else if (t === 'digital') job = digitalFile().then(function (r) { return [r, 'passport-photo-' + p0.id + '-' + r.w + 'x' + r.h + 'px.jpg', r.w + ' × ' + r.h + ' px, ' + env.fmtBytes(r.blob.size) + (r.over ? '. It is still over ' + p0.digital.kb + ' KB; use the Compress Image to Exact KB tool' : '')]; });
        else if (t === 'pdf') job = sheetPdf().then(function (r) { return [r, 'passport-photos-' + p0.id + '-' + paperId + '-' + r.n + '-photos.pdf', pl(r.n, 'photo') + ' on ' + mmStr(Lt.pw) + ' × ' + mmStr(Lt.ph) + ' mm, photos at ' + S.dpi + ' DPI. Print at 100% (Actual size).']; });
        else job = sheetRaster(t === 'spng' ? 'image/png' : 'image/jpeg').then(function (r) { return [r, 'passport-photos-' + p0.id + '-' + paperId + '-' + r.n + '-photos-' + r.dpi + 'dpi.' + (t === 'spng' ? 'png' : 'jpg'), r.w + ' × ' + r.h + ' px at ' + r.dpi + ' DPI. ' + (r.note || 'Print at 100% (Actual size).')]; });
        job.then(function (r) {
          env.download(r[0].blob, r[1]); setStatus(dl, 'Downloaded ' + r[1] + ': ' + r[2] + '.');
          if (window._ga) window._ga('passport_photo_download', { type: t, preset: p0.id, dpi: S.dpi });
        }).catch(function (e) { setStatus(dl, (e && e.message) || 'The file could not be created.', 1); })
          .then(function () { busy = false; });
      };
    });

    /* ---------------- Resize ---------------- */
    var rt = 0;
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (S.work) { sizeStage(); paintAll(); } }, 120); });

    paintInfo();
    /* test hooks */
    root.__ppmApi = { state: S, presets: PRESETS, papers: PAPERS, layout: layout, photoFile: photoFile, digitalFile: digitalFile, sheetRaster: sheetRaster, sheetPdf: sheetPdf, readDpi: readDpi, faceGeo: faceGeo, toFrame: toFrame, checks: checks, autoFit: autoFit, pick: pick, renderPhoto: renderPhoto, setBg: setBg, coverage: coverage };
  };
})();
