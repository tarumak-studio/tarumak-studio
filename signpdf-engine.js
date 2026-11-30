/* signpdf-engine.js — Sign PDF (Tarumak Studio)
 *
 * Loaded only on /sign-pdf by INIT['sign-pdf'] in pdf-tools.js, which
 * passes in pdf-lib, PDF.js and the shared helpers. Everything runs in
 * the browser: the PDF and the signatures are never uploaded or stored.
 *
 * Coordinates. Every placed signature is stored in "page points as the
 * reader sees the page" (PDF.js viewport at scale 1, so page /Rotate is
 * already applied, origin top-left, y down): centre x/y, width/height
 * and a clockwise angle. The preview multiplies by the current zoom; the
 * writer converts the centre with PDF.js's own viewport.convertToPdfPoint
 * (which handles /Rotate and MediaBox/CropBox offsets) and turns the
 * angle into pdf-lib's counter-clockwise user-space rotation. The same
 * numbers therefore drive the preview and the file.
 *
 * This puts a picture of a signature on the page. It is not a
 * certificate-based digital signature and the page says so.
 */
(function () {
  'use strict';

  var FONTS = [
    ['Great Vibes', 'Great+Vibes'], ['Dancing Script', 'Dancing+Script:wght@500'],
    ['Allura', 'Allura'], ['Sacramento', 'Sacramento'], ['Caveat', 'Caveat:wght@500'], ['Satisfy', 'Satisfy']
  ];
  var COLORS = [['#111111', 'Black'], ['#1d3fae', 'Blue'], ['#0b2a6b', 'Dark blue'], ['#7a1020', 'Dark red']];
  var MAX_PDF = 150 * 1048576, MAX_IMG = 20 * 1048576;
  var ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function norm(a) { a = a % 360; return a < 0 ? a + 360 : a; }
  function canvasBlob(c) { return new Promise(function (ok, no) { c.toBlob(function (b) { b ? ok(b) : no(new Error('Could not create the image.')); }, 'image/png'); }); }

  /* Smallest box that contains non-transparent pixels (and, if asked,
     pixels that are not near-white). Returns null when empty. */
  function inkBox(ctx, w, h, ignoreWhite) {
    var d = ctx.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4;
      if (d[i + 3] < 12) continue;
      if (ignoreWhite && d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function cropTo(src, box, pad) {
    var x = Math.max(0, box.x - pad), y = Math.max(0, box.y - pad);
    var w = Math.min(src.width - x, box.w + pad * 2), h = Math.min(src.height - y, box.h + pad * 2);
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(src, x, y, w, h, 0, 0, w, h);
    return c;
  }

  window.TarumakSignPdf = function (panel, env) {
    var PDFLib = env.PDFLib, pdfjsLib = env.pdfjsLib;
    var S = {
      file: null, bytes: null, doc: null, pages: 0, info: {}, pw: '', encrypted: false, ownerOnly: false, hasDigSig: false,
      page: 1, zoom: 1, sigs: [], placed: [], sel: null, nextId: 1, clean: false,
      out: null, outDoc: null, viewOut: false, renderTask: null, renderSeq: 0
    };

    panel.innerHTML =
      '<div class="sgp">' +
      '<div class="drop pdf" id="sgpDrop" tabindex="0" role="button" aria-label="Drop a PDF here or click to browse">' +
        '<input type="file" id="sgpFile" accept="application/pdf,.pdf" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop a PDF here or click to browse</h3>' +
        '<p>Then draw, type or upload your signature and place it on the page.</p>' +
        '<p class="d-trust">Runs locally in your browser. Nothing uploads.</p>' +
        '<div class="formats"><span class="chip">PDF</span><span class="chip">Up to 150 MB</span></div></div>' +
      '<form class="sgp-pw" id="sgpPw" hidden><p><b>This PDF is password-protected.</b> Enter its password to open it. It is used only in this page.</p>' +
        '<div class="sgp-row"><input type="password" id="sgpPwIn" autocomplete="current-password" aria-label="PDF password" placeholder="Password">' +
        '<button class="btn btn-primary" type="submit">Open PDF</button><button class="btn btn-ghost" type="button" id="sgpPwCancel">Cancel</button></div></form>' +
      '<div class="sgp-work" id="sgpWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="sgpName"></b><span id="sgpMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="sgpReplace" type="button">Replace PDF</button><button class="btn btn-ghost" id="sgpRemove" type="button">Remove</button></div></div>' +
        '<div class="sgp-warn" id="sgpWarn" hidden></div>' +
        '<div class="sgp-layout">' +
          '<div class="sgp-viewer">' +
            '<div class="sgp-bar" role="toolbar" aria-label="Page and zoom">' +
              '<button class="sgp-ib" id="sgpPrev" type="button" aria-label="Previous page">&#8249;</button>' +
              '<span class="sgp-pg">Page <input id="sgpPage" type="number" min="1" value="1" aria-label="Page number"> of <span id="sgpPages">1</span></span>' +
              '<button class="sgp-ib" id="sgpNext" type="button" aria-label="Next page">&#8250;</button>' +
              '<span class="sgp-sp"></span>' +
              '<button class="sgp-ib" id="sgpZout" type="button" aria-label="Zoom out">&minus;</button>' +
              '<span class="sgp-zv" id="sgpZv">100%</span>' +
              '<button class="sgp-ib" id="sgpZin" type="button" aria-label="Zoom in">+</button>' +
              '<button class="btn btn-ghost sgp-fit" id="sgpFit" type="button">Fit</button>' +
            '</div>' +
            '<div class="sgp-mode" id="sgpMode" hidden><b>Preview of the signed PDF.</b> This is the file you will download. <button class="btn btn-ghost" id="sgpEdit" type="button">Back to editing</button></div>' +
            '<div class="sgp-scroll" id="sgpScroll"><div class="sgp-stage" id="sgpStage"><canvas id="sgpCanvas" aria-label="PDF page"></canvas><div class="sgp-layer" id="sgpLayer"></div></div></div>' +
            '<div class="sgp-sel" id="sgpSel" hidden>' +
              '<span class="sgp-seltitle">Selected signature</span>' +
              '<button class="btn btn-ghost" id="sgpRotL" type="button" aria-label="Rotate 90 degrees left">&#8634; 90&deg;</button>' +
              '<button class="btn btn-ghost" id="sgpRotR" type="button" aria-label="Rotate 90 degrees right">&#8635; 90&deg;</button>' +
              '<span class="sgp-copy"><label for="sgpCopyTo">Copy to pages</label><input id="sgpCopyTo" type="text" placeholder="e.g. all or 2-4, 6" autocomplete="off"><button class="btn btn-ghost" id="sgpCopy" type="button">Copy</button></span>' +
              '<button class="btn btn-ghost sgp-del" id="sgpDel" type="button">Delete</button>' +
            '</div>' +
            '<p class="sgp-hint" id="sgpHint">Create a signature on the right, then drag it onto the page or press Place.</p>' +
          '</div>' +
          '<div class="sgp-side">' +
            '<h3 class="sgp-h">1. Create your signature</h3>' +
            '<div class="seg sgp-tabs" role="tablist" aria-label="Signature method">' +
              '<button role="tab" class="active" aria-selected="true" data-t="draw" type="button">Draw</button>' +
              '<button role="tab" aria-selected="false" data-t="type" type="button">Type</button>' +
              '<button role="tab" aria-selected="false" data-t="upload" type="button">Upload</button></div>' +
            '<div class="sgp-tab" data-p="draw">' +
              '<div class="sgp-pad"><canvas id="sgpDraw" width="1200" height="420" aria-label="Draw your signature here with a mouse, finger or pen"></canvas><span class="sgp-line" aria-hidden="true"></span><span class="sgp-padhint" id="sgpPadHint">Sign here</span></div>' +
              '<div class="sgp-opts"><label>Pen <input type="range" id="sgpPen" min="1" max="8" step="0.5" value="3"></label>' +
                '<span class="sgp-colors" data-for="draw"></span>' +
                '<button class="btn btn-ghost" id="sgpUndo" type="button">Undo</button><button class="btn btn-ghost" id="sgpClear" type="button">Clear</button></div>' +
            '</div>' +
            '<div class="sgp-tab" data-p="type" hidden>' +
              '<input type="text" id="sgpText" maxlength="60" placeholder="Type your name" autocomplete="name" aria-label="Your name">' +
              '<div class="sgp-fonts" id="sgpFonts" role="radiogroup" aria-label="Handwriting style"></div>' +
              '<div class="sgp-opts"><span class="sgp-colors" data-for="type"></span></div>' +
            '</div>' +
            '<div class="sgp-tab" data-p="upload" hidden>' +
              '<div class="sgp-up" id="sgpUpDrop" tabindex="0" role="button" aria-label="Choose a signature image: PNG or JPG"><input type="file" id="sgpUpFile" accept="image/png,image/jpeg,.png,.jpg,.jpeg" hidden aria-hidden="true" tabindex="-1">' +
                '<b>Choose a PNG or JPG</b><span>A photo or scan of your signature. Transparent PNGs keep their transparency.</span></div>' +
              '<div class="sgp-opts"><label class="sgp-chk"><input type="checkbox" id="sgpWhite" checked> Make white background transparent</label>' +
                '<label class="sgp-chk"><input type="checkbox" id="sgpTrim" checked> Trim empty margins</label></div>' +
            '</div>' +
            '<div class="sgp-prev"><span>Preview</span><div class="sgp-prevbox" id="sgpPrevBox"><span class="sgp-empty">Your signature appears here.</span></div></div>' +
            '<label class="sgp-size">Size on the page <input type="range" id="sgpSize" min="20" max="120" value="45" aria-describedby="sgpSizeV"> <span id="sgpSizeV">45 pt high</span></label>' +
            '<button class="btn btn-primary sgp-add" id="sgpAdd" type="button" disabled>Add signature</button>' +
            '<h3 class="sgp-h">2. Place it</h3>' +
            '<div class="sgp-lib" id="sgpLib"><p class="sgp-empty">Signatures you create are listed here for this visit only. Drag one onto the page or press Place.</p></div>' +
            '<h3 class="sgp-h">3. Sign and download</h3>' +
            '<label class="sgp-chk" id="sgpReprotectL" hidden><input type="checkbox" id="sgpReprotect" checked> Protect the signed PDF with the same password</label>' +
            '<button class="btn btn-primary sgp-apply" id="sgpApply" type="button" disabled>Apply signatures</button>' +
            '<button class="btn btn-primary sgp-apply" id="sgpDl" type="button" hidden>Download signed PDF</button>' +
            '<div class="status" id="sgpSt" role="status"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '</div>';

    var root = panel.firstChild;
    var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return [].slice.call(root.querySelectorAll(s)); };
    var stage = $('#sgpStage'), canvas = $('#sgpCanvas'), layer = $('#sgpLayer'), scroller = $('#sgpScroll');
    root.__sgp = S;

    function status(msg, err) { var el = $('#sgpSt'); el.className = 'status show' + (err ? ' err' : ''); el.textContent = msg; }
    function clearStatus() { var el = $('#sgpSt'); el.className = 'status'; el.textContent = ''; }

    /* ── 1. Loading the PDF ─────────────────────────────────────── */
    env.dropzone($('#sgpDrop'), $('#sgpFile'), function (fs) { if (fs && fs[0]) openFile(fs[0]); });
    $('#sgpReplace').onclick = function () { $('#sgpFile').value = ''; $('#sgpFile').click(); };
    $('#sgpFile').addEventListener('change', function () { var f = this.files && this.files[0]; if (f && !$('#sgpWork').hidden) openFile(f); });
    $('#sgpRemove').onclick = function () { reset(); };
    $('#sgpPwCancel').onclick = function () { reset(); };

    function reset() {
      if (S.renderTask) try { S.renderTask.cancel(); } catch (e) {}
      if (S.doc) try { S.doc.destroy(); } catch (e) {}
      if (S.outDoc) try { S.outDoc.destroy(); } catch (e) {}
      S.file = S.bytes = S.doc = S.out = S.outDoc = null; S.info = {}; S.placed = []; S.sel = null; S.pw = ''; S.viewOut = false;
      layer.innerHTML = ''; $('#sgpWork').hidden = true; $('#sgpPw').hidden = true; $('#sgpDrop').hidden = false; $('#sgpFile').value = '';
      $('#sgpWarn').hidden = true; clearStatus();
    }

    async function openFile(f) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { status('“' + f.name + '” is not a PDF. Choose a .pdf file.', 1); return; }
      if (f.size > MAX_PDF) { status('This PDF is ' + env.fmtBytes(f.size) + '. The limit is 150 MB.', 1); return; }
      var bytes = new Uint8Array(await f.arrayBuffer());
      var head = String.fromCharCode.apply(null, bytes.subarray(0, Math.min(1024, bytes.length)));
      if (head.indexOf('%PDF-') < 0) { status('“' + f.name + '” does not contain PDF data. It may be damaged or another type of file.', 1); return; }
      reset();
      S.file = f; S.bytes = bytes;
      var tail = '';
      try { tail = new TextDecoder('latin1').decode(bytes.length > 4e6 ? bytes.subarray(0, 2e6) : bytes) + (bytes.length > 4e6 ? new TextDecoder('latin1').decode(bytes.subarray(bytes.length - 2e6)) : ''); } catch (e) {}
      S.hasDigSig = /\/ByteRange\s*\[/.test(tail) && /\/(Sig|DocTimeStamp)\b/.test(tail);
      await openDoc('');
    }

    async function openDoc(pw) {
      $('#sgpDrop').hidden = true;
      status('Opening the PDF…');
      try {
        env.ensurePdfWorker();
        S.doc = await pdfjsLib.getDocument({ data: S.bytes.slice(0), password: pw || undefined }).promise;
      } catch (e) {
        if (e && e.name === 'PasswordException') {
          $('#sgpPw').hidden = false; clearStatus();
          if (pw) status('That password is not correct. Try again.', 1);
          $('#sgpPwIn').value = ''; $('#sgpPwIn').focus(); return;
        }
        reset(); status('This PDF could not be opened. It may be damaged. (' + ((e && e.message) || e) + ')', 1); return;
      }
      S.pw = pw; $('#sgpPw').hidden = true;
      /* Encrypted? pdf-lib refuses encrypted files; then the fork that can decrypt is used to write. */
      S.encrypted = false; S.ownerOnly = false;
      try { await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false }); }
      catch (e) { if (/encrypt/i.test((e && (e.name + ' ' + e.message)) || '')) { S.encrypted = true; S.ownerOnly = !pw; } }
      S.pages = S.doc.numPages; S.page = 1; S.zoom = 1;
      $('#sgpName').textContent = S.file.name;
      $('#sgpMeta').textContent = env.fmtBytes(S.file.size) + ' · ' + S.pages + (S.pages === 1 ? ' page' : ' pages');
      $('#sgpPages').textContent = S.pages; $('#sgpPage').max = S.pages;
      var w = [];
      if (S.hasDigSig) w.push('This PDF already contains a digital signature. Adding anything to the file invalidates that signature. Ask the sender how they want you to sign.');
      if (S.encrypted && pw) w.push('This PDF is password-protected. The signed copy can be protected with the same password (see step 3).');
      if (S.encrypted && !pw) w.push('This PDF has restrictions on editing or printing. The signed copy will not keep them.');
      $('#sgpWarn').innerHTML = w.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
      $('#sgpWarn').hidden = !w.length;
      $('#sgpReprotectL').hidden = !(S.encrypted && pw);
      $('#sgpWork').hidden = false;
      clearStatus(); invalidate(); await show(1);
    }
    $('#sgpPw').addEventListener('submit', function (ev) { ev.preventDefault(); openDoc($('#sgpPwIn').value); });

    async function pageInfo(n, doc) {
      doc = doc || S.doc;
      var key = (doc === S.doc ? 'a' : 'b') + n;
      if (S.info[key]) return S.info[key];
      var p = await doc.getPage(n), vp = p.getViewport({ scale: 1 });
      return (S.info[key] = { page: p, vp: vp, w: vp.width, h: vp.height, rot: p.rotate });
    }

    /* ── 2. Viewer ──────────────────────────────────────────────── */
    function fitScale(info) {
      var avail = Math.max(240, scroller.clientWidth - 24);
      return Math.min(avail / info.w, 1.6);
    }
    var curScale = 1;
    async function show(n) {
      n = clamp(n | 0, 1, S.pages); S.page = n;
      $('#sgpPage').value = n; $('#sgpPrev').disabled = n <= 1; $('#sgpNext').disabled = n >= S.pages;
      var doc = S.viewOut && S.outDoc ? S.outDoc : S.doc;
      var info = await pageInfo(n, doc);
      if (n !== S.page) return;
      var s = fitScale(info) * S.zoom; curScale = s;
      $('#sgpZv').textContent = Math.round(s * 75) + '%';   /* 100% = actual size (1 pt = 96/72 px) */
      var cw = Math.round(info.w * s), ch = Math.round(info.h * s);
      stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
      var dpr = Math.min(window.devicePixelRatio || 1, 3), px = s * dpr;
      if (cw * ch * dpr * dpr > 16e6) px = Math.sqrt(16e6 / (info.w * info.h));
      var vp = info.page.getViewport({ scale: px });
      var seq = ++S.renderSeq;
      if (S.renderTask) try { S.renderTask.cancel(); } catch (e) {}
      var off = document.createElement('canvas'); off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
      drawLayer();
      try {
        S.renderTask = info.page.render({ canvasContext: off.getContext('2d'), viewport: vp });
        await S.renderTask.promise;
      } catch (e) { if (e && e.name === 'RenderingCancelledException') return; status('Page ' + n + ' could not be displayed: ' + (e.message || e), 1); return; }
      if (seq !== S.renderSeq) return;
      canvas.width = off.width; canvas.height = off.height; canvas.getContext('2d').drawImage(off, 0, 0);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    }
    $('#sgpPrev').onclick = function () { show(S.page - 1); };
    $('#sgpNext').onclick = function () { show(S.page + 1); };
    $('#sgpPage').addEventListener('change', function () { show(+this.value || 1); });
    function zoomTo(z) { S.zoom = z; show(S.page); }
    $('#sgpZin').onclick = function () { var z = ZOOMS.filter(function (x) { return x > S.zoom + 1e-6; })[0]; if (z) zoomTo(z); };
    $('#sgpZout').onclick = function () { var z = ZOOMS.filter(function (x) { return x < S.zoom - 1e-6; }).pop(); if (z) zoomTo(z); };
    $('#sgpFit').onclick = function () { zoomTo(1); };
    var rsT;
    function onResize() {
      if (!root.isConnected) { window.removeEventListener('resize', onResize); return; }
      clearTimeout(rsT); rsT = setTimeout(function () { if (S.doc && !$('#sgpWork').hidden) show(S.page); }, 150);
    }
    window.addEventListener('resize', onResize);

    /* ── 3. Placed signatures ───────────────────────────────────── */
    function drawLayer() {
      layer.innerHTML = '';
      root.classList.toggle('sgp-clean', S.viewOut);
      if (S.viewOut) { updateSelBar(); return; }
      S.placed.filter(function (p) { return p.page === S.page; }).forEach(function (p) {
        var el = document.createElement('div');
        el.className = 'sgp-item' + (p.id === S.sel ? ' sel' : '');
        el.tabIndex = 0; el.setAttribute('role', 'group');
        el.setAttribute('aria-label', 'Signature on page ' + p.page + '. Drag to move, arrow keys to nudge, Delete to remove.');
        el.dataset.id = p.id;
        el.innerHTML = '<img alt="" draggable="false" src="' + p.sig.url + '">' +
          '<button type="button" class="sgp-h-del" aria-label="Delete signature" data-act="del">&times;</button>' +
          '<span class="sgp-h-rot" data-act="rot" title="Rotate" aria-hidden="true"></span>' +
          '<span class="sgp-h-size" data-act="size" title="Resize" aria-hidden="true"></span>';
        position(el, p);
        layer.appendChild(el);
      });
      updateSelBar();
    }
    function position(el, p) {
      var s = curScale;
      el.style.width = p.w * s + 'px'; el.style.height = p.h * s + 'px';
      el.style.left = (p.x - p.w / 2) * s + 'px'; el.style.top = (p.y - p.h / 2) * s + 'px';
      el.style.transform = 'rotate(' + p.rot + 'deg)';
    }
    function byId(id) { return S.placed.filter(function (p) { return p.id === id; })[0]; }
    function select(id) {
      S.sel = id;
      $$('.sgp-item').forEach(function (el) { el.classList.toggle('sel', +el.dataset.id === id); });
      updateSelBar();
    }
    function updateSelBar() {
      var p = byId(S.sel), on = !!p && !S.viewOut && p.page === S.page;
      $('#sgpSel').hidden = !on;
      var n = S.placed.length;
      $('#sgpHint').textContent = S.viewOut ? '' : n ? n + (n === 1 ? ' signature' : ' signatures') + ' placed. Drag to move, use the corner handle to resize and the top handle to rotate.' :
        'Create a signature on the right, then drag it onto the page or press Place.';
      $('#sgpApply').disabled = !n;
    }
    function invalidate() {
      if (S.out || S.viewOut) {
        S.out = null; if (S.outDoc) try { S.outDoc.destroy(); } catch (e) {}
        S.outDoc = null; S.viewOut = false; S.info = Object.keys(S.info).reduce(function (o, k) { if (k[0] === 'a') o[k] = S.info[k]; return o; }, {});
      }
      $('#sgpMode').hidden = true; $('#sgpDl').hidden = true; $('#sgpApply').hidden = false;
      updateSelBar();
    }
    async function place(sig, page, cx, cy) {
      var info = await pageInfo(page);
      var h = sig.hPt, w = h * sig.ratio;
      if (w > info.w * 0.6) { w = info.w * 0.6; h = w / sig.ratio; }
      if (cx == null) { cx = info.w / 2; cy = info.h * 0.72; }
      var p = { id: S.nextId++, sig: sig, page: page, x: clamp(cx, 0, info.w), y: clamp(cy, 0, info.h), w: w, h: h, rot: 0 };
      S.placed.push(p); invalidate(); S.sel = p.id; drawLayer();
      var el = layer.querySelector('[data-id="' + p.id + '"]'); if (el) el.focus({ preventScroll: true });
      return p;
    }

    /* Pointer interaction on placed items: move, resize, rotate. */
    layer.addEventListener('pointerdown', function (ev) {
      var el = ev.target.closest('.sgp-item'); if (!el) return;
      var p = byId(+el.dataset.id); if (!p) return;
      var act = ev.target.dataset.act || 'move';
      if (act === 'del') return;
      ev.preventDefault(); select(p.id); el.focus({ preventScroll: true });
      var r = stage.getBoundingClientRect(), s = curScale;
      var cx = r.left + p.x * s, cy = r.top + p.y * s;
      var st = { x: ev.clientX, y: ev.clientY, px: p.x, py: p.y, w: p.w, h: p.h, rot: p.rot,
        d0: Math.hypot(ev.clientX - cx, ev.clientY - cy) || 1, a0: Math.atan2(ev.clientY - cy, ev.clientX - cx) };
      var info = S.info['a' + p.page];
      try { el.setPointerCapture(ev.pointerId); } catch (er) {}
      function mv(e) {
        if (act === 'move') {
          p.x = clamp(st.px + (e.clientX - st.x) / s, 0, info.w); p.y = clamp(st.py + (e.clientY - st.y) / s, 0, info.h);
        } else if (act === 'size') {
          var f = Math.hypot(e.clientX - cx, e.clientY - cy) / st.d0;
          var w = clamp(st.w * f, 12, Math.max(info.w, info.h) * 1.2); p.w = w; p.h = w * st.h / st.w;
        } else if (act === 'rot') {
          var a = st.rot + (Math.atan2(e.clientY - cy, e.clientX - cx) - st.a0) * 180 / Math.PI;
          a = norm(a); var snap = Math.round(a / 90) * 90; if (Math.abs(a - snap) < 5) a = norm(snap);
          p.rot = Math.round(a * 10) / 10;
        }
        position(el, p);
      }
      function up() { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); invalidate(); }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    layer.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-act="del"]'); if (!b) return;
      remove(+b.closest('.sgp-item').dataset.id);
    });
    layer.addEventListener('keydown', function (ev) {
      var el = ev.target.closest('.sgp-item'); if (!el) return;
      var p = byId(+el.dataset.id), step = ev.shiftKey ? 10 : 1, info = S.info['a' + p.page];
      var k = ev.key;
      if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); remove(p.id); return; }
      if (k === 'ArrowLeft') p.x = clamp(p.x - step, 0, info.w); else if (k === 'ArrowRight') p.x = clamp(p.x + step, 0, info.w);
      else if (k === 'ArrowUp') p.y = clamp(p.y - step, 0, info.h); else if (k === 'ArrowDown') p.y = clamp(p.y + step, 0, info.h);
      else return;
      ev.preventDefault(); position(el, p); invalidate();
    });
    layer.addEventListener('focusin', function (ev) { var el = ev.target.closest('.sgp-item'); if (el) select(+el.dataset.id); });
    stage.addEventListener('pointerdown', function (ev) { if (!ev.target.closest('.sgp-item') && S.sel) select(null); });
    function remove(id) { S.placed = S.placed.filter(function (p) { return p.id !== id; }); if (S.sel === id) S.sel = null; invalidate(); drawLayer(); }
    function rotateSel(d) { var p = byId(S.sel); if (!p) return; p.rot = norm(p.rot + d); invalidate(); drawLayer(); }
    $('#sgpRotL').onclick = function () { rotateSel(-90); };
    $('#sgpRotR').onclick = function () { rotateSel(90); };
    $('#sgpDel').onclick = function () { if (S.sel) remove(S.sel); };

    function parsePages(str) {
      str = String(str || '').trim().toLowerCase();
      if (str === 'all' || str === '*') return Array.from({ length: S.pages }, function (_, i) { return i + 1; });
      var out = {};
      str.split(/[,;\s]+/).forEach(function (t) {
        var m = t.match(/^(\d+)(?:-(\d+))?$/); if (!m) return;
        var a = +m[1], b = m[2] ? +m[2] : a; if (a > b) { var x = a; a = b; b = x; }
        for (var i = a; i <= b; i++) if (i >= 1 && i <= S.pages) out[i] = 1;
      });
      return Object.keys(out).map(Number).sort(function (x, y) { return x - y; });
    }
    $('#sgpCopy').onclick = async function () {
      var p = byId(S.sel); if (!p) return;
      var list = parsePages($('#sgpCopyTo').value).filter(function (n) { return n !== p.page; });
      if (!list.length) { status('Enter the pages to copy to, for example “all” or “2-4, 6”.', 1); return; }
      var src = S.info['a' + p.page], made = 0;
      for (var i = 0; i < list.length; i++) {
        var info = await pageInfo(list[i]);
        var w = p.w, h = p.h; var lim = Math.min(info.w, info.h) * 0.9;
        if (Math.max(w, h) > lim) { var f = lim / Math.max(w, h); w *= f; h *= f; }
        /* Same place relative to the page, so it lands in the same corner on other sizes */
        S.placed.push({ id: S.nextId++, sig: p.sig, page: list[i], x: p.x / src.w * info.w, y: p.y / src.h * info.h, w: w, h: h, rot: p.rot });
        made++;
      }
      invalidate(); drawLayer();
      status('Copied to ' + made + (made === 1 ? ' page' : ' pages') + ': ' + list.join(', ') + '.');
    };

    /* ── 4. Creating signatures ─────────────────────────────────── */
    var tab = 'draw', cur = null;   /* cur = {canvas, ratio} for the preview */
    $$('.sgp-tabs button').forEach(function (b) {
      b.onclick = function () {
        tab = b.dataset.t;
        $$('.sgp-tabs button').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', x === b); });
        $$('.sgp-tab').forEach(function (p) { p.hidden = p.dataset.p !== tab; });
        if (tab === 'type') loadFonts();
        refresh();
      };
    });
    var color = { draw: COLORS[0][0], type: COLORS[0][0] };
    $$('.sgp-colors').forEach(function (box) {
      var k = box.dataset.for;
      box.innerHTML = COLORS.map(function (c, i) { return '<button type="button" class="sgp-sw' + (i ? '' : ' on') + '" style="background:' + c[0] + '" data-c="' + c[0] + '" aria-label="' + c[1] + '" aria-pressed="' + (!i) + '"></button>'; }).join('') +
        '<label class="sgp-sw sgp-swc" title="Other colour"><input type="color" value="#2b2b2b" aria-label="Other colour"></label>';
      box.addEventListener('click', function (e) {
        var b = e.target.closest('button[data-c]'); if (!b) return;
        color[k] = b.dataset.c; box.querySelectorAll('.sgp-sw').forEach(function (x) { x.classList.toggle('on', x === b); if (x.dataset.c) x.setAttribute('aria-pressed', x === b); });
        k === 'draw' ? redraw() : null; refresh();
      });
      box.querySelector('input').addEventListener('input', function () {
        color[k] = this.value; box.querySelectorAll('.sgp-sw').forEach(function (x) { x.classList.toggle('on', x.classList.contains('sgp-swc')); });
        k === 'draw' ? redraw() : null; refresh();
      });
    });
    $('#sgpSize').addEventListener('input', function () { $('#sgpSizeV').textContent = this.value + ' pt high'; });

    /* Draw: strokes are kept as points so colour and pen can change afterwards. */
    var pad = $('#sgpDraw'), pctx = pad.getContext('2d'), strokes = [], drawing = null;
    function padPt(e) { var r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; }
    function strokePath(ctx, pts, k) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * k, pts[0][1] * k);
      if (pts.length < 3) { var q = pts[pts.length - 1]; ctx.lineTo(q[0] * k + 0.01, q[1] * k); }
      else {
        for (var i = 1; i < pts.length - 1; i++) {
          var mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2;
          ctx.quadraticCurveTo(pts[i][0] * k, pts[i][1] * k, mx * k, my * k);
        }
        var l = pts[pts.length - 1]; ctx.lineTo(l[0] * k, l[1] * k);
      }
      ctx.stroke();
    }
    function paintStrokes(ctx, k) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = color.draw;
      ctx.lineWidth = +$('#sgpPen').value * 2.2 * k;
      strokes.forEach(function (s) { strokePath(ctx, s, k); });
    }
    function redraw() { pctx.clearRect(0, 0, pad.width, pad.height); paintStrokes(pctx, 1); $('#sgpPadHint').hidden = strokes.length > 0; }
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); try { pad.setPointerCapture(e.pointerId); } catch (er) {} drawing = [padPt(e)]; strokes.push(drawing); redraw(); });
    pad.addEventListener('pointermove', function (e) {
      if (!drawing) return;
      var evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach(function (x) { var q = padPt(x), l = drawing[drawing.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) > 1.5) drawing.push(q); });
      redraw();
    });
    function endStroke() { if (drawing) { drawing = null; refresh(); } }
    pad.addEventListener('pointerup', endStroke); pad.addEventListener('pointercancel', endStroke);
    $('#sgpPen').addEventListener('input', function () { redraw(); refresh(); });
    $('#sgpUndo').onclick = function () { strokes.pop(); redraw(); refresh(); };
    $('#sgpClear').onclick = function () { strokes = []; redraw(); refresh(); };

    function buildDrawn() {
      if (!strokes.length) return null;
      var k = 1, c = document.createElement('canvas'); c.width = pad.width * k; c.height = pad.height * k;   /* about 500 dpi at a normal signature size */
      var x = c.getContext('2d'); paintStrokes(x, k);
      var b = inkBox(x, c.width, c.height, false); if (!b) return null;
      return cropTo(c, b, 6);
    }

    /* Type */
    var fontIdx = 0, fontsReady = null;
    function loadFonts() {
      if (fontsReady) return fontsReady;
      var href = 'https://fonts.googleapis.com/css2?' + FONTS.map(function (f) { return 'family=' + f[1]; }).join('&') + '&display=swap';
      var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l);
      $('#sgpFonts').innerHTML = FONTS.map(function (f, i) { return '<button type="button" role="radio" aria-checked="' + (i === fontIdx) + '" class="' + (i === fontIdx ? 'on' : '') + '" data-i="' + i + '" style="font-family:\'' + f[0] + '\',cursive">' + esc($('#sgpText').value || 'Your Name') + '</button>'; }).join('');
      fontsReady = new Promise(function (ok) { l.onload = ok; l.onerror = ok; setTimeout(ok, 4000); })
        .then(function () { return Promise.all(FONTS.map(function (f) { return document.fonts.load('64px "' + f[0] + '"').catch(function () {}); })); })
        .then(function () { refresh(); });
      return fontsReady;
    }
    $('#sgpFonts').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-i]'); if (!b) return;
      fontIdx = +b.dataset.i; $$('#sgpFonts button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); refresh();
    });
    $('#sgpText').addEventListener('input', function () { var v = this.value || 'Your Name'; $$('#sgpFonts button').forEach(function (b) { b.textContent = v; }); refresh(); });
    function buildTyped() {
      var t = $('#sgpText').value.trim(); if (!t) return null;
      var f = '"' + FONTS[fontIdx][0] + '", cursive', size = 160;
      var c = document.createElement('canvas'), x = c.getContext('2d'); x.font = size + 'px ' + f;
      var w = Math.ceil(x.measureText(t).width) + size; c.width = Math.min(w, 8000); c.height = Math.ceil(size * 1.9);
      x = c.getContext('2d'); x.font = size + 'px ' + f; x.fillStyle = color.type; x.textBaseline = 'middle';
      x.fillText(t, size / 2, c.height / 2);
      var b = inkBox(x, c.width, c.height, false); return b ? cropTo(c, b, 10) : null;
    }

    /* Upload */
    var upImg = null, upFile = null;
    env.dropzone($('#sgpUpDrop'), $('#sgpUpFile'), async function (fs) {
      var f = fs && fs[0]; if (!f) return;
      if (!/^image\/(png|jpeg)$/.test(f.type) && !/\.(png|jpe?g)$/i.test(f.name)) { status('Choose a PNG or JPG image for the signature.', 1); return; }
      if (f.size > MAX_IMG) { status('That image is larger than 20 MB.', 1); return; }
      try {
        var bmp = await createImageBitmap(f);
        upImg = bmp; upFile = f;
        var png = /png$/i.test(f.type) || /\.png$/i.test(f.name);
        $('#sgpWhite').checked = !png || !hasAlpha(bmp);
        clearStatus(); refresh();
      } catch (e) { upImg = null; status('This image could not be read. Try another PNG or JPG.', 1); }
    });
    function hasAlpha(bmp) {
      var c = document.createElement('canvas'), w = Math.min(bmp.width, 400), h = Math.round(bmp.height * w / bmp.width) || 1;
      c.width = w; c.height = h; var x = c.getContext('2d'); x.drawImage(bmp, 0, 0, w, h);
      var d = x.getImageData(0, 0, w, h).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false;
    }
    $('#sgpWhite').addEventListener('change', refresh); $('#sgpTrim').addEventListener('change', refresh);
    function buildUploaded() {
      if (!upImg) return null;
      var w = upImg.width, h = upImg.height, k = Math.min(1, 2400 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      var x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(upImg, 0, 0, c.width, c.height);
      var white = $('#sgpWhite').checked, trim = $('#sgpTrim').checked;
      if (white) {
        var id = x.getImageData(0, 0, c.width, c.height), d = id.data;
        /* Light paper becomes transparent with a soft edge, so lines keep their anti-aliasing */
        for (var i = 0; i < d.length; i += 4) {
          var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          var a = l >= 225 ? 0 : l <= 150 ? 1 : (225 - l) / 75;
          d[i + 3] = Math.round(d[i + 3] * a);
        }
        x.putImageData(id, 0, 0);
      }
      if (trim) { var b = inkBox(x, c.width, c.height, !white); if (!b) return null; c = cropTo(c, b, 8); }
      /* Nothing changed? Then the original file is embedded as it is. */
      c._orig = (!white && (!trim || (c.width === Math.round(w * k) && c.height === Math.round(h * k))) && k === 1) ? upFile : null;
      return c;
    }

    var refT;
    function refresh() {
      clearTimeout(refT);
      refT = setTimeout(function () {
        var c = tab === 'draw' ? buildDrawn() : tab === 'type' ? buildTyped() : buildUploaded();
        var box = $('#sgpPrevBox');
        cur = c ? { canvas: c, ratio: c.width / c.height, orig: c._orig || null } : null;
        box.innerHTML = '';
        if (!c) { box.innerHTML = '<span class="sgp-empty">Your signature appears here.</span>'; }
        else { c.style.maxWidth = '100%'; c.style.maxHeight = '90px'; c.setAttribute('aria-label', 'Signature preview'); box.appendChild(c); }
        $('#sgpAdd').disabled = !c;
      }, 60);
    }

    $('#sgpAdd').onclick = async function () {
      if (!cur) return;
      var blob, kind = 'png', bytes;
      if (cur.orig && /jpe?g$/i.test(cur.orig.type || cur.orig.name)) { blob = cur.orig; kind = 'jpg'; }
      else if (cur.orig) { blob = cur.orig; }
      else blob = await canvasBlob(cur.canvas);
      bytes = new Uint8Array(await blob.arrayBuffer());
      var sig = { id: S.nextId++, url: URL.createObjectURL(blob), bytes: bytes, kind: kind, ratio: cur.ratio, hPt: +$('#sgpSize').value, src: tab };
      S.sigs.push(sig); renderLib();
      if (S.doc && !S.viewOut) {
        await place(sig, S.page); status('Signature added to page ' + S.page + '. Drag it into position.');
        /* On phones the page is above this panel: bring it back into view */
        if (window.matchMedia('(max-width: 900px)').matches) $('#sgpScroll').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };

    function renderLib() {
      var lib = $('#sgpLib');
      if (!S.sigs.length) return;
      lib.innerHTML = S.sigs.map(function (s) {
        return '<div class="sgp-libi" data-s="' + s.id + '"><img src="' + s.url + '" alt="Saved signature" draggable="false">' +
          '<button class="btn btn-ghost" type="button" data-place="' + s.id + '">Place</button>' +
          '<button class="sgp-x" type="button" data-forget="' + s.id + '" aria-label="Remove this signature from the list">&times;</button></div>';
      }).join('');
    }
    function sigById(id) { return S.sigs.filter(function (s) { return s.id === id; })[0]; }
    $('#sgpLib').addEventListener('click', function (e) {
      var b = e.target.closest('[data-place]');
      if (b) { if (S.viewOut) leaveOut(); place(sigById(+b.dataset.place), S.page); return; }
      var f = e.target.closest('[data-forget]');
      if (f) {
        var id = +f.dataset.forget, used = S.placed.some(function (p) { return p.sig.id === id; });
        if (used) { status('This signature is still placed on the document. Delete it from the pages first.', 1); return; }
        var s = sigById(id); S.sigs = S.sigs.filter(function (x) { return x.id !== id; }); try { URL.revokeObjectURL(s.url); } catch (er) {}
        renderLib(); if (!S.sigs.length) $('#sgpLib').innerHTML = '<p class="sgp-empty">Signatures you create are listed here for this visit only.</p>';
      }
    });
    /* Drag a saved signature onto the page (mouse, pen and touch). */
    $('#sgpLib').addEventListener('pointerdown', function (e) {
      var img = e.target.closest('.sgp-libi img'); if (!img || !S.doc) return;
      e.preventDefault();
      var sig = sigById(+img.parentNode.dataset.s), ghost = null, sx = e.clientX, sy = e.clientY;
      try { img.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) {
        if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        if (!ghost) { ghost = img.cloneNode(); ghost.className = 'sgp-ghost'; document.body.appendChild(ghost); }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      }
      function up(ev) {
        img.removeEventListener('pointermove', mv); img.removeEventListener('pointerup', up); img.removeEventListener('pointercancel', up);
        if (ghost) {
          ghost.remove();
          if (S.viewOut) leaveOut();
          var r = stage.getBoundingClientRect();
          if (ev.type === 'pointerup' && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom)
            place(sig, S.page, (ev.clientX - r.left) / curScale, (ev.clientY - r.top) / curScale);
          else status('Drop the signature on the page, or press Place.');
        } else if (ev.type === 'pointerup') { if (S.viewOut) leaveOut(); place(sig, S.page); }
      }
      img.addEventListener('pointermove', mv); img.addEventListener('pointerup', up); img.addEventListener('pointercancel', up);
    });

    /* ── 5. Writing the signed PDF ──────────────────────────────── */
    async function build() {
      var L = PDFLib, opts = { updateMetadata: false };
      if (S.encrypted) { L = await env.loadPdfCrypto(); opts.password = S.pw || ''; }
      var doc = await L.PDFDocument.load(S.bytes, opts);
      var embedded = {};
      for (var i = 0; i < S.placed.length; i++) {
        var p = S.placed[i];
        if (!embedded[p.sig.id]) embedded[p.sig.id] = p.sig.kind === 'jpg' ? await doc.embedJpg(p.sig.bytes) : await doc.embedPng(p.sig.bytes);
        var info = await pageInfo(p.page);
        var c = info.vp.convertToPdfPoint(p.x, p.y);
        var a = norm(info.rot - p.rot) * Math.PI / 180;   /* visual clockwise -> user-space counter-clockwise */
        var hx = p.w / 2, hy = p.h / 2;
        var x = c[0] - (hx * Math.cos(a) - hy * Math.sin(a)), y = c[1] - (hx * Math.sin(a) + hy * Math.cos(a));
        doc.getPage(p.page - 1).drawImage(embedded[p.sig.id], { x: x, y: y, width: p.w, height: p.h, rotate: L.degrees(a * 180 / Math.PI) });
      }
      var reprotect = S.encrypted && S.pw && $('#sgpReprotect').checked;
      if (reprotect) doc.encrypt({ userPassword: S.pw, ownerPassword: S.pw });
      var out = await doc.save();
      return { bytes: out, pw: reprotect ? S.pw : '' };
    }
    $('#sgpApply').onclick = async function () {
      if (!S.placed.length) return;
      var btn = this; btn.disabled = true; status('Signing…');
      try {
        var r = await build();
        env.ensurePdfWorker();
        var check = await pdfjsLib.getDocument({ data: r.bytes.slice(0), password: r.pw || undefined }).promise;
        if (check.numPages !== S.pages) throw new Error('the page count changed');
        S.out = r; S.outDoc = check; S.viewOut = true;
        $('#sgpMode').hidden = false; $('#sgpApply').hidden = true; $('#sgpDl').hidden = false;
        S.sel = null;
        await show(S.page);
        var pages = {}; S.placed.forEach(function (p) { pages[p.page] = 1; });
        status('Signed: ' + S.placed.length + (S.placed.length === 1 ? ' signature' : ' signatures') + ' on page' + (Object.keys(pages).length === 1 ? ' ' : 's ') +
          Object.keys(pages).join(', ') + '. Size ' + env.fmtBytes(S.file.size) + ' → ' + env.fmtBytes(r.bytes.length) + (r.pw ? '. Protected with the same password.' : '.') + ' Check the preview, then download.');
      } catch (e) {
        status('The signed PDF could not be created: ' + ((e && e.message) || e) + '. Your file was not changed.', 1);
      } finally { btn.disabled = false; }
    };
    $('#sgpDl').onclick = function () {
      if (!S.out) return;
      env.download(new Blob([S.out.bytes], { type: 'application/pdf' }), S.file.name.replace(/\.pdf$/i, '') + '-signed.pdf');
    };
    function leaveOut() { invalidate(); drawLayer(); show(S.page); }
    $('#sgpEdit').onclick = leaveOut;

    /* Test hook for automated checks: same code path as the buttons. */
    root.__sgpApi = { place: function (sigIdx, page, x, y, w, rot) { var sg = S.sigs[sigIdx]; return place(sg, page, x, y).then(function (p) { if (w) { p.h = w / sg.ratio; p.w = w; } if (rot) p.rot = rot; drawLayer(); return p; }); }, build: build, state: S, show: show };
  };
})();
