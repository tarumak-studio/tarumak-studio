/* pdfeditor-engine.js — PDF Editor (Tarumak Studio)
 *
 * Loaded only on /edit-pdf by INIT['edit-pdf'] in pdf-tools.js, together
 * with pdfeditor-core.js (the content-stream text engine). Everything runs
 * in the browser: the PDF, its text and the images are never uploaded.
 *
 * Coordinates. Added elements are stored in "page points as the reader
 * sees the page" (PDF.js viewport at scale 1: /Rotate applied, origin top
 * left, y down): x, y, w, h of the unrotated box and a clockwise angle
 * around its centre. The preview multiplies by the zoom; the writer
 * converts points with PDF.js's own viewport.convertToPdfPoint and turns
 * the angle into pdf-lib's counter-clockwise rotation — the same method
 * Sign PDF uses. Text boxes are laid out (line breaks and line widths)
 * with pdf-lib's own font metrics, and the preview draws each line at the
 * same baseline with SVG, so the download matches what is on screen.
 *
 * Existing text is edited by pdfeditor-core.js: the original drawing
 * instructions are removed from the page and the new text is written in
 * their place. Pages with edits are previewed by building that page with
 * the real edit code and rendering it with PDF.js.
 */
(function () {
  'use strict';

  var MAX_PDF = 150 * 1048576, MAX_IMG = 25 * 1048576, HIST = 100;
  var ZP = [25, 33, 50, 67, 75, 90, 100, 125, 150, 175, 200, 250, 300, 400];
  var FONTKIT_URL = 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js';
  var FONTKIT_SRI = 'sha384-2p6U+1mmqF10USehFeRiyG2ESG9FwIqN+jxULn5w9jjQIihSn9Pt13dVCn/Hawjn';
  var FAMS = {
    helvetica: { label: 'Sans (Helvetica)', css: "Arial, Helvetica, 'Liberation Sans', sans-serif", std: ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'], m: [0.718, 0.207] },
    times: { label: 'Serif (Times)', css: "'Times New Roman', Times, 'Liberation Serif', serif", std: ['Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic'], m: [0.683, 0.217] },
    courier: { label: 'Mono (Courier)', css: "'Courier New', Courier, 'Liberation Mono', monospace", std: ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'], m: [0.629, 0.157] },
    noto: { label: 'Noto Sans (Unicode)', css: "'TmkNotoSans', sans-serif", files: ['Regular', 'Bold', 'Italic', 'BoldItalic'], m: [1.069, 0.293] }
  };
  var COLORS = ['#111111', '#ffffff', '#1d3fae', '#c81e1e', '#0a7d3c', '#7c3aed', '#f59e0b'];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function norm(a) { a = a % 360; return a < 0 ? a + 360 : a; }
  function r1(v) { return Math.round(v * 10) / 10; }
  function hex2rgb(h) { var v = parseInt(String(h).replace('#', ''), 16) || 0; return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; }
  function rgb2hex(c) { return '#' + c.map(function (x) { var s = Math.round(clamp(x, 0, 1) * 255).toString(16); return s.length < 2 ? '0' + s : s; }).join(''); }
  function variant(b, i) { return b && i ? 3 : b ? 1 : i ? 2 : 0; }

  var fontkitP = null;
  function loadFontkit() {
    if (window.fontkit) return Promise.resolve(window.fontkit);
    if (fontkitP) return fontkitP;
    fontkitP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = FONTKIT_URL; s.integrity = FONTKIT_SRI; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer';
      s.onload = function () { window.fontkit ? ok(window.fontkit) : (fontkitP = null, no(new Error('font library missing'))); };
      s.onerror = function () { fontkitP = null; no(new Error('Could not load the Unicode font library. Check your connection.')); };
      document.head.appendChild(s);
    });
    return fontkitP;
  }
  var notoBytes = {}, notoP = {};
  function loadNoto(v) {
    var name = FAMS.noto.files[v];
    if (notoBytes[name]) return Promise.resolve(notoBytes[name]);
    if (notoP[name]) return notoP[name];
    notoP[name] = fetch('/fonts/NotoSans-' + name + '.ttf').then(function (r) { if (!r.ok) throw new Error('font ' + r.status); return r.arrayBuffer(); })
      .then(function (buf) {
        notoBytes[name] = new Uint8Array(buf);
        try { var ff = new FontFace('TmkNotoSans', buf.slice(0), { weight: v & 1 ? '700' : '400', style: v & 2 ? 'italic' : 'normal' }); document.fonts.add(ff); return ff.load().then(function () { return notoBytes[name]; }); }
        catch (e) { return notoBytes[name]; }
      }).catch(function (e) { notoP[name] = null; throw new Error('Could not load the Unicode font. Check your connection and try again.'); });
    return notoP[name];
  }

  window.TarumakPdfEditor = function (panel, env) {
    var PDFLib = env.PDFLib, pdfjsLib = env.pdfjsLib, CoreLib = env.core;
    var S = {
      file: null, bytes: null, doc: null, src: null, L: null, core: null, pages: 0, pw: '', encrypted: false, hasDigSig: false,
      info: {}, A: {}, bg: {}, page: 1, zmode: 'width', zpct: 100, scale: 1, tool: 'select',
      els: [], edits: {}, imgs: {}, nextId: 1, sel: null, hist: [], fut: [], snap: '', renderSeq: 0, renderTask: null, meas: null, mf: {}, dirty: false
    };

    panel.innerHTML =
      '<div class="pde">' +
      '<div class="drop pdf" id="pdeDrop" tabindex="0" role="button" aria-label="Drop a PDF here or click to browse">' +
        '<input type="file" id="pdeFile" accept="application/pdf,.pdf" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop a PDF here or click to browse</h3>' +
        '<p>Edit existing text, add new text and images, then download the edited PDF.</p>' +
        '<p class="d-trust">Runs locally in your browser. Nothing uploads.</p>' +
        '<div class="formats"><span class="chip">PDF</span><span class="chip">Up to 150 MB</span></div></div>' +
      '<form class="sgp-pw" id="pdePw" hidden><p><b>This PDF is password-protected.</b> Enter its password to open it. It is used only in this page.</p>' +
        '<div class="sgp-row"><input type="password" id="pdePwIn" autocomplete="current-password" aria-label="PDF password" placeholder="Password">' +
        '<button class="btn btn-primary" type="submit">Open PDF</button><button class="btn btn-ghost" type="button" id="pdePwCancel">Cancel</button></div></form>' +
      '<div class="status" id="pdeStatus" role="status" aria-live="polite"></div>' +
      '<div class="pde-work" id="pdeWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="pdeName"></b><span id="pdeMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="pdeReplace" type="button">Open another PDF</button><button class="btn btn-ghost" id="pdeRemove" type="button">Close</button></div></div>' +
        '<div class="sgp-warn" id="pdeWarn" hidden></div>' +
        '<div class="pde-bar" role="toolbar" aria-label="Editing tools">' +
          '<div class="pde-grp" role="group" aria-label="Tools">' +
            tb('select', '↖', 'Select', 'Select and move') + tb('edit', 'T̲', 'Edit text', 'Edit existing text') + tb('text', 'T+', 'Add text', 'Add a text box') +
            tb('image', '▣', 'Image', 'Add an image') + tb('pan', '✋', 'Move', 'Move around the page') + tb('delete', '✕', 'Delete', 'Click an item to delete it') +
          '</div>' +
          '<div class="pde-grp" role="group" aria-label="History"><button type="button" class="pde-b" id="pdeUndo" title="Undo (Ctrl+Z)" aria-label="Undo" disabled>↶</button><button type="button" class="pde-b" id="pdeRedo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" disabled>↷</button></div>' +
          '<div class="pde-grp" role="group" aria-label="Zoom"><button type="button" class="pde-b" id="pdeZout" aria-label="Zoom out" title="Zoom out">−</button><span class="pde-zv" id="pdeZv">100%</span><button type="button" class="pde-b" id="pdeZin" aria-label="Zoom in" title="Zoom in">+</button>' +
            '<button type="button" class="pde-b pde-wide" id="pdeFitW" title="Fit width">Fit width</button><button type="button" class="pde-b pde-wide" id="pdeFitP" title="Fit page">Fit page</button></div>' +
          '<div class="pde-grp" role="group" aria-label="Pages"><button type="button" class="pde-b" id="pdePrev" aria-label="Previous page">‹</button>' +
            '<span class="pde-pg"><input type="number" id="pdePage" min="1" value="1" aria-label="Page number"> / <span id="pdePages">1</span></span><button type="button" class="pde-b" id="pdeNext" aria-label="Next page">›</button></div>' +
          '<div class="pde-grp"><button type="button" class="pde-b pde-wide" id="pdeResetPg" title="Remove every change on this page">Reset page</button></div>' +
          '<span class="pde-sp"></span>' +
          '<button type="button" class="btn btn-primary" id="pdeSave" title="Download edited PDF (Ctrl+S)">Download edited PDF</button>' +
        '</div>' +
        '<div class="pde-note" id="pdeNote" hidden></div>' +
        '<div class="pde-layout">' +
          '<nav class="pde-thumbs" id="pdeThumbs" aria-label="Pages"></nav>' +
          '<div class="pde-viewer"><div class="pde-scroll" id="pdeScroll"><div class="pde-stage" id="pdeStage"><canvas id="pdeCanvas" aria-label="PDF page"></canvas><div class="pde-layer" id="pdeLayer"></div></div></div>' +
            '<p class="sgp-hint" id="pdeHint"></p></div>' +
          '<aside class="pde-side" aria-label="Properties and layers">' +
            '<section class="pde-props" id="pdeProps"></section>' +
            '<section><h4 class="pde-h">Layers on this page</h4><div class="pde-layers" id="pdeLayers"></div></section>' +
            '<section><h4 class="pde-h">Your images</h4><div class="pde-tray" id="pdeTray"></div><button type="button" class="btn btn-ghost pde-full" id="pdeAddImg">Upload image (JPG, PNG, WebP)</button>' +
              '<input type="file" id="pdeImgFile" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple hidden aria-hidden="true" tabindex="-1"></section>' +
            '<label class="sgp-opts" id="pdeReprotectL" hidden><input type="checkbox" id="pdeReprotect" checked> Protect the edited PDF with the same password</label>' +
          '</aside>' +
        '</div>' +
      '</div></div>';

    function tb(t, ic, label, title) { return '<button type="button" class="pde-tool" data-tool="' + t + '" title="' + title + '" aria-pressed="false"><span aria-hidden="true">' + ic + '</span><em>' + label + '</em></button>'; }

    var root = panel.querySelector('.pde');
    function $(s) { return root.querySelector(s); }
    var scroller = $('#pdeScroll'), stage = $('#pdeStage'), canvas = $('#pdeCanvas'), layer = $('#pdeLayer');
    function status(m, err) { var s = $('#pdeStatus'); s.textContent = m || ''; s.className = 'status' + (m ? ' show' : '') + (err ? ' err' : ''); }
    function toast(m, t) { if (env.toast) env.toast(m, t); else status(m, t === 'error'); }

    /* ── 1. Opening ─────────────────────────────────────────────── */
    env.dropzone($('#pdeDrop'), $('#pdeFile'), function (fs) { var f = fs && fs[0]; if (f) openFile(f); });
    $('#pdeReplace').onclick = function () { if (S.dirty && !confirm('Close this PDF? Changes you have not downloaded will be lost.')) return; $('#pdeFile').click(); };
    $('#pdeFile').addEventListener('change', function () { var f = this.files && this.files[0]; if (f && !$('#pdeWork').hidden) openFile(f); });
    $('#pdeRemove').onclick = function () { if (S.dirty && !confirm('Close this PDF? Changes you have not downloaded will be lost.')) return; reset(); };
    $('#pdePwCancel').onclick = function () { reset(); };
    function onBeforeUnload(e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } }
    window.addEventListener('beforeunload', onBeforeUnload);

    function destroyBg() { Object.keys(S.bg).forEach(function (k) { try { S.bg[k].doc.destroy(); } catch (e) {} }); S.bg = {}; }
    function reset() {
      if (S.renderTask) try { S.renderTask.cancel(); } catch (e) {}
      if (S.doc) try { S.doc.destroy(); } catch (e) {}
      destroyBg();
      Object.keys(S.imgs).forEach(function (k) { try { URL.revokeObjectURL(S.imgs[k].url); } catch (e) {} });
      if (thumbObs) thumbObs.disconnect();
      S.file = S.bytes = S.doc = S.src = S.core = null; S.info = {}; S.A = {}; S.els = []; S.edits = {}; S.imgs = {}; S.sel = null;
      S.hist = []; S.fut = []; S.snap = ''; S.pw = ''; S.dirty = false;
      layer.innerHTML = ''; $('#pdeThumbs').innerHTML = ''; $('#pdeTray').innerHTML = '';
      $('#pdeWork').hidden = true; $('#pdePw').hidden = true; $('#pdeDrop').hidden = false; $('#pdeFile').value = '';
      $('#pdeWarn').hidden = true; status('');
    }

    async function openFile(f) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { status('“' + f.name + '” is not a PDF. Choose a .pdf file.', 1); return; }
      if (f.size > MAX_PDF) { status('This PDF is ' + env.fmtBytes(f.size) + '. The limit is 150 MB.', 1); return; }
      if (!f.size) { status('This file is empty.', 1); return; }
      var bytes = new Uint8Array(await f.arrayBuffer());
      var head = String.fromCharCode.apply(null, bytes.subarray(0, Math.min(1024, bytes.length)));
      if (head.indexOf('%PDF-') < 0) { status('“' + f.name + '” does not contain PDF data. It may be damaged or another type of file.', 1); return; }
      reset();
      S.file = f; S.bytes = bytes;
      var tail = '';
      try { var td = new TextDecoder('latin1'); tail = td.decode(bytes.length > 4e6 ? bytes.subarray(0, 2e6) : bytes) + (bytes.length > 4e6 ? td.decode(bytes.subarray(bytes.length - 2e6)) : ''); } catch (e) {}
      S.hasDigSig = /\/ByteRange\s*\[/.test(tail) && /\/(Sig|DocTimeStamp)\b/.test(tail);
      await openDoc('');
    }

    async function openDoc(pw) {
      $('#pdeDrop').hidden = true;
      status('Opening the PDF…');
      try {
        env.ensurePdfWorker();
        S.doc = await pdfjsLib.getDocument({ data: S.bytes.slice(0), password: pw || undefined }).promise;
      } catch (e) {
        if (e && e.name === 'PasswordException') {
          $('#pdePw').hidden = false; status(pw ? 'That password is not correct. Try again.' : '', !!pw);
          $('#pdePwIn').value = ''; $('#pdePwIn').focus(); return;
        }
        reset(); status('This PDF could not be opened. It may be damaged. (' + ((e && e.message) || e) + ')', 1); return;
      }
      S.pw = pw; $('#pdePw').hidden = true;
      S.encrypted = false; S.L = PDFLib;
      try { S.src = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false }); }
      catch (e) {
        if (/encrypt/i.test((e && (e.name + ' ' + e.message)) || '')) {
          S.encrypted = true;
          try { S.L = await env.loadPdfCrypto(); S.src = await S.L.PDFDocument.load(S.bytes, { password: pw || '', updateMetadata: false }); }
          catch (e2) { reset(); status('This protected PDF could not be prepared for editing: ' + ((e2 && e2.message) || e2), 1); return; }
        } else { reset(); status('This PDF is damaged and cannot be edited: ' + ((e && e.message) || e), 1); return; }
      }
      try { S.core = CoreLib.Core(S.L); await S.core.prepareStd(); S.meas = await PDFLib.PDFDocument.create(); await prepMeasure(); }
      catch (e) { reset(); status('The editor could not start: ' + ((e && e.message) || e), 1); return; }
      S.pages = S.doc.numPages; S.page = 1; S.zmode = 'width';
      $('#pdeName').textContent = S.file.name;
      $('#pdeMeta').textContent = env.fmtBytes(S.file.size) + ' · ' + S.pages + (S.pages === 1 ? ' page' : ' pages');
      $('#pdePages').textContent = S.pages; $('#pdePage').max = S.pages;
      var w = [];
      if (S.hasDigSig) w.push('This PDF contains a digital signature. Any edit invalidates that signature.');
      if (S.encrypted && pw) w.push('This PDF is password-protected. The edited copy can keep the same password (option at the bottom of the side panel).');
      if (S.encrypted && !pw) w.push('This PDF has restrictions on editing or printing. The edited copy will not keep them.');
      $('#pdeWarn').innerHTML = w.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
      $('#pdeWarn').hidden = !w.length;
      $('#pdeReprotectL').hidden = !(S.encrypted && pw);
      $('#pdeWork').hidden = false;
      status('');
      S.snap = snapshot(); setTool('select');
      buildThumbs(); renderTray();
      await show(1);
      try { var top = $('.pde-bar').getBoundingClientRect().top; if (top < 70 || top > window.innerHeight * 0.6) window.scrollBy({ top: top - 84, behavior: 'smooth' }); } catch (e) {}
    }
    $('#pdePw').addEventListener('submit', function (ev) { ev.preventDefault(); openDoc($('#pdePwIn').value); });

    async function prepMeasure() {
      var all = [].concat(FAMS.helvetica.std, FAMS.times.std, FAMS.courier.std);
      for (var i = 0; i < all.length; i++) S.mf[all[i]] = await S.meas.embedFont(all[i]);
    }
    /* Measuring font for a text element (sync). null while Noto loads. */
    function mfont(el) {
      var v = variant(el.bold, el.italic);
      if (el.fam !== 'noto') return S.mf[FAMS[el.fam].std[v]];
      var key = 'noto' + v;
      if (S.mf[key]) return S.mf[key];
      ensureNoto(v); return null;
    }
    var notoWait = {};
    function ensureNoto(v) {
      if (notoWait[v]) return notoWait[v];
      notoWait[v] = Promise.all([loadFontkit(), loadNoto(v)]).then(async function (r) {
        S.meas.registerFontkit(r[0]);
        S.mf['noto' + v] = await S.meas.embedFont(r[1]);
        drawLayer(); renderProps();
      }).catch(function (e) { notoWait[v] = null; status(e.message, 1); });
      return notoWait[v];
    }

    async function pageInfo(n) {
      if (S.info[n]) return S.info[n];
      var p = await S.doc.getPage(n), vp = p.getViewport({ scale: 1 });
      return (S.info[n] = { page: p, vp: vp, w: vp.width, h: vp.height, rot: p.rotate });
    }
    async function analysis(n) {
      if (S.A[n]) return S.A[n];
      var A;
      try { A = S.core.analyze(S.src, n - 1); }
      catch (e) { A = { units: [], flags: { images: 0, xobjText: 0, invisible: 0, total: 0 }, error: (e && e.message) || String(e) }; }
      var tc = 0;
      try { var info = await pageInfo(n); tc = (await info.page.getTextContent()).items.filter(function (it) { return it.str && it.str.trim(); }).length; } catch (e) {}
      A.textItems = tc;
      var ok = A.units.filter(function (u) { return u.ok; }).length, inv = A.units.filter(function (u) { return u.invisible; }).length;
      A.kind = A.error ? 'error' : !A.units.length ? (A.flags.images && !tc ? 'scan' : (A.flags.xobjText || tc) ? 'xobj' : 'empty') :
        inv === A.units.length && A.flags.images ? 'ocr' : 'text';
      A.okCount = ok;
      return (S.A[n] = A);
    }

    /* ── 2. History ─────────────────────────────────────────────── */
    function snapshot() { return JSON.stringify({ els: S.els, edits: S.edits }); }
    function commit() {
      var s = snapshot(); if (s === S.snap) return;
      S.hist.push(S.snap); if (S.hist.length > HIST) S.hist.shift(); S.fut = []; S.snap = s; S.dirty = true; updUndo(); updThumbBadges();
    }
    function restore(s) {
      var o = JSON.parse(s); S.els = o.els; S.edits = o.edits; S.snap = s;
      if (S.sel && !selected()) S.sel = null;
      S.dirty = true; updUndo(); updThumbBadges(); show(S.page);
    }
    function undo() { if (!S.hist.length) return; S.fut.push(S.snap); restore(S.hist.pop()); status('Undone.'); }
    function redo() { if (!S.fut.length) return; S.hist.push(S.snap); restore(S.fut.pop()); status('Redone.'); }
    function updUndo() { $('#pdeUndo').disabled = !S.hist.length; $('#pdeRedo').disabled = !S.fut.length; }
    $('#pdeUndo').onclick = undo; $('#pdeRedo').onclick = redo;

    /* ── 3. Viewer ──────────────────────────────────────────────── */
    function editsOn(n) { return Object.keys(S.edits).map(function (k) { return S.edits[k]; }).filter(function (e) { return e.page === n; }).sort(function (a, b) { return a.uid - b.uid; }); }
    function elsOn(n) { return S.els.filter(function (e) { return e.page === n; }); }

    function computeScale(info) {
      var aw = Math.max(200, scroller.clientWidth - 28), ah = Math.max(200, scroller.clientHeight - 28);
      if (S.zmode === 'width') return aw / info.w;
      if (S.zmode === 'page') return Math.min(aw / info.w, ah / info.h);
      return S.zpct / 75;
    }
    async function show(n) {
      if (!S.doc) return;
      n = clamp(n | 0, 1, S.pages); S.page = n;
      $('#pdePage').value = n; $('#pdePrev').disabled = n <= 1; $('#pdeNext').disabled = n >= S.pages;
      [].forEach.call(root.querySelectorAll('.pde-th'), function (t) { var on = +t.dataset.p === n; t.classList.toggle('on', on); if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current'); });
      var info = await pageInfo(n);
      if (n !== S.page) return;
      var s = computeScale(info); S.scale = s;
      $('#pdeZv').textContent = Math.round(s * 75) + '%';
      var cw = Math.round(info.w * s), ch = Math.round(info.h * s);
      stage.style.width = cw + 'px'; stage.style.height = ch + 'px';
      await analysis(n);
      if (n !== S.page) return;
      drawLayer(); renderProps(); renderLayers(); pageNote();
      var seq = ++S.renderSeq, pg = info.page, eds = editsOn(n);
      if (eds.length) {
        try { pg = await editedPage(n, eds); }
        catch (e) { status('The edited text on page ' + n + ' could not be previewed: ' + ((e && e.message) || e), 1); }
        if (seq !== S.renderSeq) return;
      }
      var dpr = Math.min(window.devicePixelRatio || 1, 3), px = s * dpr;
      if (cw * ch * dpr * dpr > 16e6) px = Math.sqrt(16e6 / (info.w * info.h));
      var vp = pg.getViewport({ scale: px });
      if (S.renderTask) try { S.renderTask.cancel(); } catch (e) {}
      var off = document.createElement('canvas'); off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
      try { S.renderTask = pg.render({ canvasContext: off.getContext('2d'), viewport: vp }); await S.renderTask.promise; }
      catch (e) { if (e && e.name === 'RenderingCancelledException') return; status('Page ' + n + ' could not be displayed: ' + ((e && e.message) || e), 1); return; }
      if (seq !== S.renderSeq) return;
      canvas.width = off.width; canvas.height = off.height; canvas.getContext('2d').drawImage(off, 0, 0);
      canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    }

    /* Font getter for a pdf-lib document (cached per document). */
    function fontGetter(doc) {
      var cache = {};
      return async function (P) {
        var key = P.mode === 'unicode' ? 'noto' + variant(P.bold, P.italic) : P.std;
        if (cache[key]) return cache[key];
        if (P.mode === 'unicode') {
          var v = variant(P.bold, P.italic), r = await Promise.all([loadFontkit(), loadNoto(v)]);
          doc.registerFontkit(r[0]);
          cache[key] = await doc.embedFont(r[1], { subset: true });
        } else cache[key] = await doc.embedFont(P.std);
        return cache[key];
      };
    }

    /* Page with text edits applied, rendered from a one-page copy built
       with the same code as the download. */
    async function editedPage(n, eds) {
      var key = JSON.stringify(eds), c = S.bg[n];
      if (c && c.key === key) return c.page;
      var L = S.L, mini = await L.PDFDocument.create();
      var cp = await mini.copyPages(S.src, [n - 1]); mini.addPage(cp[0]);
      var draws = await S.core.applyEdits(mini, cp[0], S.A[n], eds, fontGetter(mini));
      var bytes = await mini.save();
      var d = await pdfjsLib.getDocument({ data: bytes }).promise, p = await d.getPage(1);
      if (S.bg[n]) try { S.bg[n].doc.destroy(); } catch (e) {}
      S.bg[n] = { key: key, doc: d, page: p, draws: draws };
      return p;
    }

    function pageNote() {
      var A = S.A[S.page], note = $('#pdeNote'), m = '';
      if (!A) { note.hidden = true; return; }
      var bad = A.units.length - A.okCount;
      if (A.kind === 'scan') m = '<b>This page is a scanned image.</b> Its text is part of the picture, so it needs OCR (optical character recognition) before it can be edited. You can still add text and images, or use <i>Cover &amp; replace</i> (an overlay).';
      else if (A.kind === 'ocr') m = '<b>This page is a scan with an invisible OCR text layer.</b> The words you see are part of the picture and cannot be edited directly. Use <i>Cover &amp; replace</i> (an overlay) for changes.';
      else if (A.kind === 'xobj') m = 'Text on this page is inside embedded graphics and cannot be edited directly. You can add text and images, or use <i>Cover &amp; replace</i>.';
      else if (A.kind === 'error') m = 'The text on this page could not be read (' + esc(A.error) + '). You can still add text and images.';
      else if (A.kind === 'empty') m = S.tool === 'edit' ? 'There is no text on this page to edit.' : '';
      else if (S.tool === 'edit') m = A.okCount + (A.okCount === 1 ? ' line of text' : ' lines of text') + ' can be edited on this page' + (bad ? '; ' + bad + ' cannot (shown with a grey outline — click one to see why).' : '.') + (A.flags.xobjText ? ' Some text is inside embedded graphics and cannot be edited.' : '');
      note.innerHTML = m; note.hidden = !m;
    }

    /* ── 4. Text layout (same numbers for preview and download) ─── */
    function measure(f, t, size) { try { return f.widthOfTextAtSize(t, size); } catch (e) { return t.length * size * 0.55; } }
    function layout(el) {
      var f = mfont(el), size = el.size, maxW = Math.max(4, el.w), lines = [];
      if (!f) { return { lines: [{ t: el.text, x: 0, w: maxW }], h: size * el.lh, pending: true }; }
      String(el.text).replace(/\r/g, '').replace(/\t/g, '    ').split('\n').forEach(function (par) {
        var toks = par.match(/\S+|\s+/g) || [''], line = '';
        function push(l) { lines.push(l); }
        function breakWord(w) {
          var chunk = '';
          Array.from(w).forEach(function (ch) { if (chunk && measure(f, chunk + ch, size) > maxW) { push(chunk); chunk = ch; } else chunk += ch; });
          return chunk;
        }
        toks.forEach(function (tok) {
          var cand = line + tok;
          if (measure(f, cand.replace(/\s+$/, ''), size) <= maxW + 0.01) { line = cand; return; }
          if (/^\s+$/.test(tok)) { push(line); line = ''; return; }
          if (line.trim()) { push(line); line = ''; }
          line = measure(f, tok, size) > maxW ? breakWord(tok) : tok;
        });
        push(line);
      });
      var out = lines.map(function (l) {
        var t = l.replace(/\s+$/, ''), w = measure(f, t, size);
        return { t: t, w: w, x: el.align === 'center' ? (maxW - w) / 2 : el.align === 'right' ? maxW - w : 0 };
      });
      return { lines: out, h: Math.max(1, out.length) * size * el.lh };
    }
    function baseline(el, i) {
      var m = FAMS[el.fam].m, L = el.size * el.lh;
      return i * L + (L - el.size * (m[0] + m[1])) / 2 + el.size * m[0];
    }
    function needsUnicode(el) {
      if (el.fam === 'noto') return false;
      var f = S.mf[FAMS[el.fam].std[0]];
      try { f.encodeText(String(el.text).replace(/[\r\n\t]/g, ' ')); return false; } catch (e) { return true; }
    }

    /* ── 5. Overlay layer ───────────────────────────────────────── */
    function elById(id) { for (var i = 0; i < S.els.length; i++) if (S.els[i].id === id) return S.els[i]; return null; }
    function selected() {
      if (!S.sel) return null;
      if (S.sel.t === 'el') return elById(S.sel.id);
      var A = S.A[S.sel.page]; return A && A.units[S.sel.uid] ? A.units[S.sel.uid] : null;
    }
    function unitBox(u, info) {
      var c = S.core.unitCorners(u).map(function (p) { return info.vp.convertToViewportPoint(p[0], p[1]); });
      var ed = S.edits[S.page + ':' + u.id], bg = S.bg[S.page];
      if (ed && bg && bg.draws) {
        var d = bg.draws.filter(function (x) { return x.uid === u.id; })[0];
        if (d && d.width != null) {
          var sx = Math.hypot(u.M[0], u.M[1]), a0 = Math.min(0, d.dx) / sx, a1 = Math.max(u.adv, (d.dx + d.width) / sx);
          var F = u.F, y0 = u.Ts + F.desc * u.Tfs * (d.plan.k || 1), y1 = u.Ts + F.asc * u.Tfs * (d.plan.k || 1);
          c = [[a0, y0], [a1, y0], [a1, y1], [a0, y1]].map(function (p) { var q = CoreLib.apply(u.M, p[0], p[1]); return info.vp.convertToViewportPoint(q[0], q[1]); });
        }
      }
      var w = Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), h = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1]);
      var cx = (c[0][0] + c[2][0]) / 2, cy = (c[0][1] + c[2][1]) / 2, rot = Math.atan2(c[1][1] - c[0][1], c[1][0] - c[0][0]) * 180 / Math.PI;
      return { x: cx - w / 2, y: cy - h / 2, w: w, h: h, rot: rot };
    }
    function drawLayer() {
      var info = S.info[S.page], s = S.scale; if (!info) return;
      layer.className = 'pde-layer tool-' + S.tool;
      var html = '';
      var A = S.A[S.page];
      if (A && (S.tool === 'edit' || S.tool === 'delete' || (S.sel && S.sel.t === 'unit'))) {
        A.units.forEach(function (u) {
          var b = unitBox(u, info), key = S.page + ':' + u.id, ed = S.edits[key];
          var sel = S.sel && S.sel.t === 'unit' && S.sel.uid === u.id && S.sel.page === S.page;
          var pad = 2;
          html += '<div class="pde-u' + (u.ok ? '' : ' no') + (ed ? ' ed' : '') + (sel ? ' sel' : '') + '" data-u="' + u.id + '" tabindex="0" role="button" aria-label="' +
            esc((u.ok ? 'Edit text: ' : 'Not editable: ') + (ed ? ed.text : u.text)) + '" title="' + esc(u.ok ? (ed ? 'Edited — click to change' : 'Click to edit') : 'Cannot be edited directly: ' + u.why) + '" style="left:' +
            ((b.x - pad) * s) + 'px;top:' + ((b.y - pad) * s) + 'px;width:' + ((b.w + 2 * pad) * s) + 'px;height:' + ((b.h + 2 * pad) * s) + 'px;transform:rotate(' + b.rot + 'deg)"></div>';
        });
      }
      elsOn(S.page).forEach(function (el) {
        var isSel = S.sel && S.sel.t === 'el' && S.sel.id === el.id, inner = '', h = el.h;
        if (el.type === 'text') {
          inner = textSvg(el); h = el.h;
        } else if (el.type === 'image') {
          var im = S.imgs[el.img]; inner = im ? '<img src="' + im.url + '" alt="" draggable="false">' : '';
        } else if (el.type === 'rect') {
          inner = '<div class="pde-rectfill" style="background:' + el.color + '"></div>';
        }
        html += '<div class="pde-el pde-' + el.type + (isSel ? ' sel' : '') + '" data-id="' + el.id + '" tabindex="0" role="button" aria-label="' + esc(elLabel(el)) + '" style="left:' + (el.x * s) + 'px;top:' + (el.y * s) + 'px;width:' + (el.w * s) + 'px;height:' + (h * s) +
          'px;transform:rotate(' + el.rot + 'deg);opacity:' + el.op + '">' + inner +
          '<button type="button" class="pde-h-del" aria-label="Delete" tabindex="-1">×</button><span class="pde-h-rot" aria-hidden="true"></span><span class="pde-h-size" aria-hidden="true"></span></div>';
      });
      layer.innerHTML = html;
      $('#pdeHint').textContent = {
        select: 'Click an item to select it. Drag to move, use the corner handle to resize and the round handle to rotate. Arrow keys nudge the selection.',
        edit: 'Click a line of text to edit it. Blue outlines can be edited; grey outlines cannot (click one to see why).',
        text: 'Click anywhere on the page to add a text box.',
        image: 'Click on the page to place an image there, or drag an image from “Your images” onto the page.',
        pan: 'Drag to move around the page.',
        'delete': 'Click an added item or a line of text to delete it. Undo brings it back.'
      }[S.tool];
    }
    /* SVG for a text box; also sets el.h from the layout. */
    function textSvg(el) {
      var s = S.scale, lay = layout(el), h = el.h = lay.h, fam = FAMS[el.fam], txt = '';
      lay.lines.forEach(function (ln, i) {
        if (!ln.t) return;
        var y = baseline(el, i);
        txt += '<text x="' + ln.x + '" y="' + y + '"' + (ln.t.length > 1 && !lay.pending ? ' textLength="' + ln.w + '" lengthAdjust="spacing"' : '') + '>' + esc(ln.t) + '</text>';
        if (el.underline) txt += '<line x1="' + ln.x + '" x2="' + (ln.x + ln.w) + '" y1="' + (y + el.size * 0.1) + '" y2="' + (y + el.size * 0.1) + '" stroke="' + el.color + '" stroke-width="' + Math.max(0.5, el.size * 0.06) + '"/>';
      });
      return '<svg class="pde-svg" width="' + (el.w * s) + '" height="' + (h * s) + '" viewBox="0 0 ' + el.w + ' ' + h + '" aria-hidden="true"><g fill="' + el.color + '" font-family="' + esc(fam.css) + '" font-size="' + el.size + '" font-weight="' + (el.bold ? 700 : 400) + '" font-style="' + (el.italic ? 'italic' : 'normal') + '">' + txt + '</g></svg>';
    }
    function elLabel(el) {
      if (el.type === 'text') return 'Text: ' + (String(el.text).split('\n')[0].slice(0, 40) || '(empty)');
      if (el.type === 'image') return 'Image' + (S.imgs[el.img] ? ': ' + S.imgs[el.img].name : '');
      return 'Cover box (overlay)';
    }

    /* ── 6. Tools and pointer interaction ───────────────────────── */
    function setTool(t) {
      S.tool = t;
      [].forEach.call(root.querySelectorAll('.pde-tool'), function (b) { var on = b.dataset.tool === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); });
      if (t !== 'edit' && t !== 'delete' && S.sel && S.sel.t === 'unit') S.sel = null;
      drawLayer(); renderProps(); pageNote();
    }
    root.querySelector('.pde-grp').addEventListener('click', function (e) { var b = e.target.closest('.pde-tool'); if (!b) return; if (b.dataset.tool === 'image' && !Object.keys(S.imgs).length) { setTool('image'); $('#pdeImgFile').click(); return; } setTool(b.dataset.tool); });

    function pagePt(ev) { var r = stage.getBoundingClientRect(); return [(ev.clientX - r.left) / S.scale, (ev.clientY - r.top) / S.scale]; }
    function select(sel) { S.sel = sel; drawLayer(); renderProps(); renderLayers(); }

    var placeAt = null;
    layer.addEventListener('pointerdown', function (ev) {
      if (ev.button > 0 || !S.doc) return;
      var info = S.info[S.page];
      var elNode = ev.target.closest('.pde-el'), uNode = ev.target.closest('.pde-u');
      if (S.tool === 'pan') { startPan(ev); return; }
      if (elNode) {
        var el = elById(+elNode.dataset.id); if (!el) return;
        if (ev.target.closest('.pde-h-del') || S.tool === 'delete') { ev.preventDefault(); removeEl(el.id); return; }
        ev.preventDefault();
        if (!(S.sel && S.sel.t === 'el' && S.sel.id === el.id)) select({ t: 'el', id: el.id });
        if (ev.target.closest('.pde-h-rot')) return startRotate(ev, el);
        if (ev.target.closest('.pde-h-size')) return startResize(ev, el);
        return startDrag(ev, el);
      }
      if (uNode) {
        ev.preventDefault();
        var uid = +uNode.dataset.u, A = S.A[S.page], u = A.units[uid];
        if (S.tool === 'delete') { if (u.ok) { setEdit(u, { text: '' }); commit(); status('Text deleted from the page. Undo brings it back.'); } else select({ t: 'unit', page: S.page, uid: uid }); return; }
        select({ t: 'unit', page: S.page, uid: uid });
        var inp = $('#pdeUText'); if (inp && window.innerWidth > 960) { inp.focus({ preventScroll: true }); inp.select(); }
        return;
      }
      /* empty page area */
      var p = pagePt(ev);
      if (S.tool === 'text') { ev.preventDefault(); addText(p[0], p[1]); return; }
      if (S.tool === 'image') {
        ev.preventDefault(); placeAt = p;
        var ids = Object.keys(S.imgs);
        if (S.lastImg && S.imgs[S.lastImg]) placeImage(S.lastImg, p[0], p[1]); else if (ids.length) placeImage(ids[ids.length - 1], p[0], p[1]); else $('#pdeImgFile').click();
        return;
      }
      if (S.sel) select(null);
    });

    function startPan(ev) {
      var sx = ev.clientX, sy = ev.clientY, l = scroller.scrollLeft, t = scroller.scrollTop;
      layer.setPointerCapture(ev.pointerId);
      function mv(e) { scroller.scrollLeft = l - (e.clientX - sx); scroller.scrollTop = t - (e.clientY - sy); }
      function up() { layer.removeEventListener('pointermove', mv); layer.removeEventListener('pointerup', up); layer.removeEventListener('pointercancel', up); }
      layer.addEventListener('pointermove', mv); layer.addEventListener('pointerup', up); layer.addEventListener('pointercancel', up);
    }
    function track(ev, onMove, onEnd) {
      var tgt = ev.target; try { tgt.setPointerCapture(ev.pointerId); } catch (e) {}
      var moved = false;
      function mv(e) { moved = true; onMove(e); }
      function up(e) { tgt.removeEventListener('pointermove', mv); tgt.removeEventListener('pointerup', up); tgt.removeEventListener('pointercancel', up); if (onEnd) onEnd(moved, e); }
      tgt.addEventListener('pointermove', mv); tgt.addEventListener('pointerup', up); tgt.addEventListener('pointercancel', up);
    }
    function nodeFor(el) { return layer.querySelector('.pde-el[data-id="' + el.id + '"]'); }
    function place(el) { var n = nodeFor(el), s = S.scale; if (!n) return; n.style.left = el.x * s + 'px'; n.style.top = el.y * s + 'px'; n.style.width = el.w * s + 'px'; n.style.height = el.h * s + 'px'; n.style.transform = 'rotate(' + el.rot + 'deg)'; }
    function startDrag(ev, el) {
      var p0 = pagePt(ev), x0 = el.x, y0 = el.y, info = S.info[S.page];
      track(ev, function (e) {
        var p = pagePt(e);
        el.x = clamp(x0 + p[0] - p0[0], -el.w / 2, info.w - el.w / 2); el.y = clamp(y0 + p[1] - p0[1], -el.h / 2, info.h - el.h / 2);
        place(el);
      }, function (moved) { if (moved) { commit(); renderProps(); } });
    }
    function startRotate(ev, el) {
      track(ev, function (e) {
        var p = pagePt(e), cx = el.x + el.w / 2, cy = el.y + el.h / 2;
        var a = Math.atan2(p[1] - cy, p[0] - cx) * 180 / Math.PI + 90;
        if (e.shiftKey) a = Math.round(a / 15) * 15; else { var q = Math.round(a / 90) * 90; if (Math.abs(a - q) < 4) a = q; }
        a = norm(a); if (a > 180) a -= 360; el.rot = Math.round(a * 10) / 10; place(el);
      }, function (moved) { if (moved) { commit(); renderProps(); } });
    }
    function startResize(ev, el) {
      var r = el.rot * Math.PI / 180, cos = Math.cos(r), sin = Math.sin(r);
      var cx = el.x + el.w / 2, cy = el.y + el.h / 2;
      var ax = cx + (-el.w / 2) * cos - (-el.h / 2) * sin, ay = cy + (-el.w / 2) * sin + (-el.h / 2) * cos;   /* fixed top-left corner */
      var ratio = el.w / el.h;
      track(ev, function (e) {
        var p = pagePt(e), dx = p[0] - ax, dy = p[1] - ay;
        var lx = dx * cos + dy * sin, ly = -dx * sin + dy * cos;
        var nw = Math.max(12, lx), nh = el.h;
        if (el.type === 'image') { if (el.lock !== false) { nw = Math.max(8, lx); nh = nw / ratio; } else nh = Math.max(8, ly); }
        else if (el.type === 'rect') nh = Math.max(4, ly);
        el.w = nw;
        if (el.type === 'text') { nh = layout(el).h; }
        el.h = nh;
        var ncx = ax + (nw / 2) * cos - (nh / 2) * sin, ncy = ay + (nw / 2) * sin + (nh / 2) * cos;
        el.x = ncx - nw / 2; el.y = ncy - nh / 2;
        if (el.type === 'text') { var n = nodeFor(el), sv = n && n.querySelector('.pde-svg'); if (sv) sv.outerHTML = textSvg(el); }
        place(el);
      }, function (moved) { if (moved) { commit(); drawLayer(); renderProps(); } });
    }

    /* keyboard selection of elements and units */
    layer.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var n = ev.target.closest('.pde-el'), u = ev.target.closest('.pde-u');
      if (n) { ev.preventDefault(); select({ t: 'el', id: +n.dataset.id }); }
      else if (u) { ev.preventDefault(); select({ t: 'unit', page: S.page, uid: +u.dataset.u }); var inp = $('#pdeUText'); if (inp) inp.focus({ preventScroll: true }); }
    });

    /* ── 7. Elements ────────────────────────────────────────────── */
    var lastText = { fam: 'helvetica', size: 16, color: '#111111', bold: false, italic: false, underline: false, align: 'left', lh: 1.2, op: 1 };
    function addText(x, y) {
      var info = S.info[S.page];
      var el = { id: S.nextId++, type: 'text', page: S.page, text: 'New text', x: 0, y: 0, w: 220, h: 20, rot: 0,
        fam: lastText.fam, size: lastText.size, color: lastText.color, bold: lastText.bold, italic: lastText.italic, underline: lastText.underline, align: lastText.align, lh: lastText.lh, op: lastText.op };
      el.w = Math.min(220, Math.max(60, info.w - x - 8));
      el.h = layout(el).h;
      el.x = clamp(x, 0, Math.max(0, info.w - el.w)); el.y = clamp(y - el.h / 2, 0, Math.max(0, info.h - el.h));
      S.els.push(el); commit();
      setTool('select'); select({ t: 'el', id: el.id });
      var ta = $('#pdeTxt'); if (ta && window.innerWidth > 960) { ta.focus({ preventScroll: true }); ta.select(); }
      status(window.innerWidth > 960 ? 'Text box added. Type your text in the panel.' : 'Text box added. Type your text in the panel below the page.');
    }
    function placeImage(imgId, x, y) {
      var im = S.imgs[imgId], info = S.info[S.page]; if (!im) return;
      S.lastImg = imgId;
      var maxW = info.w * 0.4, maxH = info.h * 0.4;
      var w = Math.min(im.w * 0.75, maxW), h = w * im.h / im.w;   /* natural size at 96 px per inch, capped */
      if (h > maxH) { h = maxH; w = h * im.w / im.h; }
      if (x == null) { x = info.w / 2; y = info.h / 2; }
      var el = { id: S.nextId++, type: 'image', page: S.page, img: imgId, x: clamp(x - w / 2, 0, info.w - w), y: clamp(y - h / 2, 0, info.h - h), w: w, h: h, rot: 0, op: 1, lock: true };
      S.els.push(el); commit(); setTool('select'); select({ t: 'el', id: el.id });
      status('Image placed on page ' + S.page + '. Drag to move, use the corner handle to resize.');
    }
    function removeEl(id) {
      var i = S.els.findIndex(function (e) { return e.id === id; }); if (i < 0) return;
      S.els.splice(i, 1); if (S.sel && S.sel.t === 'el' && S.sel.id === id) S.sel = null;
      commit(); drawLayer(); renderProps(); renderLayers(); status('Deleted. Undo brings it back.');
    }
    function duplicate(el) {
      var c = JSON.parse(JSON.stringify(el)); c.id = S.nextId++; c.x += 12; c.y += 12;
      S.els.splice(S.els.indexOf(el) + 1, 0, c); commit(); select({ t: 'el', id: c.id }); status('Duplicated.');
    }
    function reorder(el, dir) {
      var list = elsOn(el.page), idx = list.indexOf(el), other = list[idx + dir]; if (!other) return;
      var a = S.els.indexOf(el), b = S.els.indexOf(other); S.els[a] = other; S.els[b] = el;
      commit(); drawLayer(); renderLayers(); renderProps();
    }

    /* Existing-text edits */
    function setEdit(u, patch) {
      var key = S.page + ':' + u.id, ed = S.edits[key] || { page: S.page, uid: u.id, text: u.text, size: null, color: null, align: 'left', font: 'auto' };
      for (var k in patch) ed[k] = patch[k];
      if (ed.text === u.text && !ed.size && !ed.color && ed.font === 'auto') delete S.edits[key]; else S.edits[key] = ed;
      rerenderSoon();
    }
    var rrT;
    function rerenderSoon() { clearTimeout(rrT); rrT = setTimeout(function () { show(S.page); }, 250); }

    function coverAndReplace(u) {
      var info = S.info[S.page], b = unitBox(u, info), pad = Math.max(1, u.size * 0.08);
      var bgc = sampleBg(b);
      var rect = { id: S.nextId++, type: 'rect', page: S.page, x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad, rot: Math.round(b.rot * 10) / 10, op: 1, color: bgc };
      var F = u.F || {}, readable = u.text && u.text.indexOf('�') < 0;
      var el = { id: S.nextId++, type: 'text', page: S.page, text: readable ? u.text : 'Replacement text', x: b.x, y: b.y, w: Math.max(b.w + 4, 40), h: b.h, rot: rect.rot,
        fam: F.mono ? 'courier' : F.serif ? 'times' : 'helvetica', size: Math.max(4, r1(u.size)), color: rgb2hex(u.rgb || [0, 0, 0]), bold: !!F.bold, italic: !!F.italic, underline: false, align: 'left', lh: 1.15, op: 1 };
      if (needsUnicode(el)) el.fam = 'noto';
      el.h = layout(el).h; el.y = b.y + b.h / 2 - el.h / 2;
      S.els.push(rect, el); commit(); setTool('select'); select({ t: 'el', id: el.id });
      status('Overlay added: a cover box hides the original visually and a new text box sits on top. The original text is still in the file underneath.');
    }
    function sampleBg(b) {
      try {
        var k = canvas.width / (S.info[S.page].w), ctx = canvas.getContext('2d'), pts = [[b.x - 3, b.y - 3], [b.x + b.w + 3, b.y - 3], [b.x - 3, b.y + b.h + 3], [b.x + b.w + 3, b.y + b.h + 3], [b.x + b.w / 2, b.y - 3], [b.x + b.w / 2, b.y + b.h + 3]];
        var acc = [0, 0, 0], n = 0;
        pts.forEach(function (p) { var x = Math.round(p[0] * k), y = Math.round(p[1] * k); if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return; var d = ctx.getImageData(x, y, 1, 1).data; acc[0] += d[0]; acc[1] += d[1]; acc[2] += d[2]; n++; });
        if (!n) return '#ffffff';
        return rgb2hex(acc.map(function (v) { return v / n / 255; }));
      } catch (e) { return '#ffffff'; }
    }

    /* ── 8. Images ──────────────────────────────────────────────── */
    $('#pdeAddImg').onclick = function () { placeAt = null; $('#pdeImgFile').click(); };
    $('#pdeImgFile').addEventListener('change', function () { var fs = [].slice.call(this.files || []); this.value = ''; addImageFiles(fs, placeAt); placeAt = null; });
    function sniff(b) {
      if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'png';
      if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
      if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'webp';
      return null;
    }
    function exifOrientation(b) {
      var i = 2;
      while (i + 4 < b.length) {
        if (b[i] !== 0xFF) return 1;
        var m = b[i + 1], len = (b[i + 2] << 8) | b[i + 3];
        if (m === 0xE1 && b[i + 4] === 0x45 && b[i + 5] === 0x78 && b[i + 6] === 0x69 && b[i + 7] === 0x66) {
          var t = i + 10, le = b[t] === 0x49, r16 = function (o) { return le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]; }, r32 = function (o) { return le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0 : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0; };
          var ifd = t + r32(t + 4), n = r16(ifd);
          for (var k = 0; k < n; k++) { var e = ifd + 2 + k * 12; if (e + 10 > b.length) break; if (r16(e) === 0x0112) return r16(e + 8) || 1; }
          return 1;
        }
        if (m === 0xDA) return 1;
        i += 2 + len;
      }
      return 1;
    }
    function toBytes(canvasEl, type, q) { return new Promise(function (ok, no) { canvasEl.toBlob(function (bl) { if (!bl) return no(new Error('Could not convert the image.')); bl.arrayBuffer().then(function (ab) { ok(new Uint8Array(ab)); }, no); }, type, q); }); }
    async function addImageFiles(files, at) {
      if (!files.length || !S.doc) return;
      var lastId = null;
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        if (f.size > MAX_IMG) { status('“' + f.name + '” is ' + env.fmtBytes(f.size) + '. Images can be up to 25 MB.', 1); continue; }
        var b = new Uint8Array(await f.arrayBuffer()), kind = sniff(b), note = '';
        if (!kind) { status('“' + f.name + '” is not a JPG, PNG or WebP image.', 1); continue; }
        try {
          var bmp = await createImageBitmap(new Blob([b]));
          var w = bmp.width, h = bmp.height;
          if (kind === 'webp' || (kind === 'jpg' && exifOrientation(b) > 1)) {
            var c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(bmp, 0, 0);
            if (kind === 'webp') { b = await toBytes(c, 'image/png'); kind = 'png'; note = 'WebP converted to PNG (lossless).'; }
            else { b = await toBytes(c, 'image/jpeg', 0.95); note = 'Photo turned upright using its camera orientation.'; }
          }
          if (bmp.close) bmp.close();
          var id = 'i' + (S.nextId++);
          S.imgs[id] = { id: id, name: f.name, kind: kind, bytes: b, w: w, h: h, url: URL.createObjectURL(new Blob([b], { type: kind === 'png' ? 'image/png' : 'image/jpeg' })) };
          lastId = id;
          if (note) toast(note, 'info');
        } catch (e) { status('“' + f.name + '” could not be read as an image. It may be damaged.', 1); }
      }
      renderTray();
      if (lastId) placeImage(lastId, at ? at[0] : null, at ? at[1] : null);
    }
    function renderTray() {
      var ids = Object.keys(S.imgs);
      $('#pdeTray').innerHTML = ids.length ? ids.map(function (id) { var im = S.imgs[id]; return '<button type="button" class="pde-ti" data-img="' + id + '" title="Place on the page (or drag onto it)"><img src="' + im.url + '" alt="' + esc(im.name) + '" draggable="false"></button>'; }).join('')
        : '<p class="sgp-hint">No images yet.</p>';
    }
    $('#pdeTray').addEventListener('pointerdown', function (e) {
      var btn = e.target.closest('.pde-ti'); if (!btn || !S.doc) return;
      e.preventDefault();
      var id = btn.dataset.img, ghost = null, sx = e.clientX, sy = e.clientY;
      try { btn.setPointerCapture(e.pointerId); } catch (er) {}
      function mv(ev) {
        if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
        if (!ghost) { ghost = btn.querySelector('img').cloneNode(); ghost.className = 'sgp-ghost'; document.body.appendChild(ghost); }
        ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px';
      }
      function up(ev) {
        btn.removeEventListener('pointermove', mv); btn.removeEventListener('pointerup', up); btn.removeEventListener('pointercancel', up);
        if (ghost) {
          ghost.remove();
          var r = stage.getBoundingClientRect();
          if (ev.type === 'pointerup' && ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) { var p = pagePt(ev); placeImage(id, p[0], p[1]); }
        } else if (ev.type === 'pointerup') placeImage(id);
      }
      btn.addEventListener('pointermove', mv); btn.addEventListener('pointerup', up); btn.addEventListener('pointercancel', up);
    });
    stage.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') > -1) { e.preventDefault(); stage.classList.add('drag'); } });
    stage.addEventListener('dragleave', function () { stage.classList.remove('drag'); });
    stage.addEventListener('drop', function (e) {
      stage.classList.remove('drag');
      var fs = [].slice.call((e.dataTransfer && e.dataTransfer.files) || []); if (!fs.length) return;
      e.preventDefault();
      var imgs = fs.filter(function (f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name); });
      if (!imgs.length) { status('Drop JPG, PNG or WebP images onto the page. To open a different PDF use “Open another PDF”.', 1); return; }
      addImageFiles(imgs, pagePt(e));
    });

    /* ── 9. Side panel ──────────────────────────────────────────── */
    function seg(id, opts, val) { return '<div class="seg pde-seg" id="' + id + '">' + opts.map(function (o) { return '<button type="button" data-v="' + o[0] + '" class="' + (o[0] === val ? 'active' : '') + '" aria-pressed="' + (o[0] === val) + '">' + o[1] + '</button>'; }).join('') + '</div>'; }
    function colorRow(id, val) {
      return '<div class="sgp-colors">' + COLORS.map(function (c) { return '<button type="button" class="sgp-sw' + (c === val ? ' on' : '') + '" data-c="' + c + '" style="background:' + c + '" aria-label="Colour ' + c + '"></button>'; }).join('') +
        '<label class="pde-cpick" title="Custom colour"><input type="color" id="' + id + '" value="' + val + '" aria-label="Custom colour"></label></div>';
    }
    function elButtons() {
      return '<div class="sgp-row pde-acts"><button type="button" class="btn btn-ghost" data-a="fwd" title="Bring forward">Bring forward</button><button type="button" class="btn btn-ghost" data-a="back" title="Send backward">Send backward</button>' +
        '<button type="button" class="btn btn-ghost" data-a="dup">Duplicate</button><button type="button" class="btn btn-ghost sgp-del" data-a="del">Delete</button></div>';
    }
    function renderProps() {
      var P = $('#pdeProps'), x = selected();
      if (!S.doc) { P.innerHTML = ''; return; }
      if (!x) {
        P.innerHTML = '<h4 class="pde-h">Nothing selected</h4><p class="sgp-hint">Pick a tool above: <b>Edit text</b> to change text already in the PDF, <b>Add text</b> or <b>Image</b> to add new content. Select an item to change its settings here.</p>';
        return;
      }
      if (S.sel.t === 'unit') return unitPanel(P, x);
      var el = x;
      if (el.type === 'text') {
        P.innerHTML = '<h4 class="pde-h">Text box</h4>' +
          '<label class="pde-f"><span>Text</span><textarea id="pdeTxt" rows="3" spellcheck="true">' + esc(el.text) + '</textarea></label>' +
          '<div class="pde-2"><label class="pde-f"><span>Font</span><select id="pdeFam">' + Object.keys(FAMS).map(function (k) { return '<option value="' + k + '"' + (k === el.fam ? ' selected' : '') + '>' + FAMS[k].label + '</option>'; }).join('') + '</select></label>' +
          '<label class="pde-f"><span>Size (pt)</span><input type="number" id="pdeSize" min="4" max="400" step="0.5" value="' + el.size + '"></label></div>' +
          '<div class="sgp-row"><div class="seg pde-seg" id="pdeStyle"><button type="button" data-v="bold" class="' + (el.bold ? 'active' : '') + '" aria-pressed="' + el.bold + '" title="Bold"><b>B</b></button><button type="button" data-v="italic" class="' + (el.italic ? 'active' : '') + '" aria-pressed="' + el.italic + '" title="Italic"><i>I</i></button><button type="button" data-v="underline" class="' + (el.underline ? 'active' : '') + '" aria-pressed="' + el.underline + '" title="Underline"><u>U</u></button></div>' +
          seg('pdeAlign', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], el.align) + '</div>' +
          '<div class="pde-f"><span>Colour</span>' + colorRow('pdeColor', el.color) + '</div>' +
          '<div class="pde-2"><label class="pde-f"><span>Line spacing</span><select id="pdeLh">' + [1, 1.15, 1.2, 1.5, 2].map(function (v) { return '<option' + (v === el.lh ? ' selected' : '') + '>' + v + '</option>'; }).join('') + '</select></label>' +
          '<label class="pde-f"><span>Rotation (°)</span><input type="number" id="pdeRot" min="-180" max="180" step="1" value="' + r1(el.rot) + '"></label></div>' +
          '<label class="pde-f"><span>Opacity <b id="pdeOpV">' + Math.round(el.op * 100) + '%</b></span><input type="range" id="pdeOp" min="5" max="100" value="' + Math.round(el.op * 100) + '"></label>' +
          (el.fam === 'noto' ? '<p class="sgp-hint">Noto Sans covers Latin, Greek and Cyrillic. It is embedded (only the characters used) in the downloaded PDF.</p>' : '') +
          elButtons();
        var ta = $('#pdeTxt');
        ta.addEventListener('input', function () {
          el.text = ta.value;
          if (needsUnicode(el)) { el.fam = 'noto'; $('#pdeFam').value = 'noto'; toast('Switched to Noto Sans so these characters can be written in the PDF.', 'info'); }
          var n = nodeFor(el), sv = n && n.querySelector('.pde-svg');
          if (sv) { sv.outerHTML = textSvg(el); place(el); } else drawLayer();
          renderLayers();
        });
        ta.addEventListener('change', commit);
        $('#pdeFam').onchange = function () { el.fam = this.value; if (needsUnicode(el)) { el.fam = 'noto'; this.value = 'noto'; toast('This font cannot write some of your characters, so Noto Sans is used.', 'info'); } lastText.fam = el.fam; commit(); drawLayer(); renderProps(); };
        num('#pdeSize', function (v) { el.size = clamp(v, 4, 400); lastText.size = el.size; });
        $('#pdeStyle').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; var k = b.dataset.v; el[k] = !el[k]; lastText[k] = el[k]; commit(); drawLayer(); renderProps(); };
        $('#pdeAlign').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; el.align = b.dataset.v; lastText.align = el.align; commit(); drawLayer(); renderProps(); };
        $('#pdeLh').onchange = function () { el.lh = +this.value; lastText.lh = el.lh; commit(); drawLayer(); };
        colors(el, function (c) { lastText.color = c; });
      } else if (el.type === 'image') {
        var im = S.imgs[el.img] || {};
        P.innerHTML = '<h4 class="pde-h">Image</h4><p class="sgp-hint">' + esc(im.name || '') + ' · ' + (im.w || 0) + '×' + (im.h || 0) + ' px · ' + (im.kind === 'png' ? 'PNG (transparency kept)' : 'JPG') + ' · embedded at full quality</p>' +
          '<div class="pde-2"><label class="pde-f"><span>Width (pt)</span><input type="number" id="pdeW" min="4" step="1" value="' + Math.round(el.w) + '"></label><label class="pde-f"><span>Height (pt)</span><input type="number" id="pdeHh" min="4" step="1" value="' + Math.round(el.h) + '"></label></div>' +
          '<label class="sgp-opts"><input type="checkbox" id="pdeLock"' + (el.lock !== false ? ' checked' : '') + '> Keep aspect ratio</label>' +
          '<div class="pde-2"><label class="pde-f"><span>Rotation (°)</span><input type="number" id="pdeRot" min="-180" max="180" step="1" value="' + r1(el.rot) + '"></label></div>' +
          '<label class="pde-f"><span>Opacity <b id="pdeOpV">' + Math.round(el.op * 100) + '%</b></span><input type="range" id="pdeOp" min="5" max="100" value="' + Math.round(el.op * 100) + '"></label>' + elButtons();
        $('#pdeLock').onchange = function () { el.lock = this.checked; if (el.lock && im.w) { el.h = el.w * im.h / im.w; } commit(); drawLayer(); renderProps(); };
        num('#pdeW', function (v) { var cx = el.x + el.w / 2, cy = el.y + el.h / 2; el.w = Math.max(4, v); if (el.lock !== false && im.w) el.h = el.w * im.h / im.w; el.x = cx - el.w / 2; el.y = cy - el.h / 2; });
        num('#pdeHh', function (v) { var cx = el.x + el.w / 2, cy = el.y + el.h / 2; el.h = Math.max(4, v); if (el.lock !== false && im.h) el.w = el.h * im.w / im.h; el.x = cx - el.w / 2; el.y = cy - el.h / 2; });
      } else {
        P.innerHTML = '<h4 class="pde-h">Cover box (overlay)</h4><p class="pde-warnbox"><b>Overlay only.</b> This box hides what is under it visually. The original content stays in the file and can still be selected, copied or found by search.</p>' +
          '<div class="pde-f"><span>Fill colour</span>' + colorRow('pdeColor', el.color) + '</div>' +
          '<div class="pde-2"><label class="pde-f"><span>Rotation (°)</span><input type="number" id="pdeRot" min="-180" max="180" step="1" value="' + r1(el.rot) + '"></label></div>' +
          '<label class="pde-f"><span>Opacity <b id="pdeOpV">' + Math.round(el.op * 100) + '%</b></span><input type="range" id="pdeOp" min="5" max="100" value="' + Math.round(el.op * 100) + '"></label>' + elButtons();
        colors(el);
      }
      num('#pdeRot', function (v) { el.rot = clamp(v, -180, 180); });
      var op = $('#pdeOp');
      op.addEventListener('input', function () { el.op = +op.value / 100; $('#pdeOpV').textContent = op.value + '%'; if (el.type === 'text') lastText.op = el.op; var n = nodeFor(el); if (n) n.style.opacity = el.op; });
      op.addEventListener('change', commit);
      P.querySelector('.pde-acts').onclick = function (e) {
        var b = e.target.closest('button'); if (!b) return;
        var a = b.dataset.a;
        if (a === 'del') removeEl(el.id); else if (a === 'dup') duplicate(el); else if (a === 'fwd') reorder(el, 1); else if (a === 'back') reorder(el, -1);
      };
      function num(sel, set) {
        var n = $(sel); if (!n) return;
        n.addEventListener('input', function () { var v = parseFloat(n.value); if (!isFinite(v)) return; set(v); drawLayer(); });
        n.addEventListener('change', function () { commit(); renderProps(); });
      }
    }
    function colors(el, after) {
      var P = $('#pdeProps');
      P.querySelector('.sgp-colors').onclick = function (e) { var b = e.target.closest('.sgp-sw'); if (!b) return; el.color = b.dataset.c; if (after) after(el.color); commit(); drawLayer(); renderProps(); };
      var c = $('#pdeColor');
      c.addEventListener('input', function () { el.color = c.value; if (after) after(el.color); drawLayer(); });
      c.addEventListener('change', function () { commit(); renderProps(); });
    }

    function unitPanel(P, u) {
      var key = S.sel.page + ':' + u.id, ed = S.edits[key];
      if (!u.ok) {
        P.innerHTML = '<h4 class="pde-h">This text can’t be edited directly</h4><p class="sgp-hint">“' + esc(u.text.slice(0, 120)) + '” cannot be changed in the file because ' + esc(u.why) + '.</p>' +
          '<button type="button" class="btn btn-ghost pde-full" id="pdeCover">Cover &amp; replace (overlay)</button>' +
          '<p class="pde-warnbox"><b>What the overlay does:</b> it puts a box in the background colour over the text and a new text box on top. It looks replaced, but the original text stays in the file underneath and can still be selected, copied or found by search.</p>';
        $('#pdeCover').onclick = function () { coverAndReplace(u); };
        return;
      }
      var cur = ed || { text: u.text, size: null, color: null, align: 'left', font: 'auto' };
      var plan = S.core.plan(u, { text: cur.text || ' ', size: cur.size, font: cur.font });
      var planMsg = !cur.text.trim() ? 'The original text is removed from the page.' :
        plan.mode === 'original' ? 'Written with the original font (' + esc(plan.label) + ').' :
        'Written with <b>' + esc(plan.label) + '</b> because ' + esc(plan.why) + '. Its letter shapes may differ slightly from the original.';
      P.innerHTML = '<h4 class="pde-h">Edit existing text</h4>' +
        '<p class="sgp-hint">Original: “' + esc(u.text.slice(0, 200)) + '” · ' + esc((u.F && u.F.clean) || '') + ' · ' + r1(u.size) + ' pt</p>' +
        '<label class="pde-f"><span>Text</span><input type="text" id="pdeUText" value="' + esc(cur.text) + '" spellcheck="true"></label>' +
        '<div class="pde-2"><label class="pde-f"><span>Size (pt)</span><input type="number" id="pdeUSize" min="2" max="400" step="0.5" value="' + r1(cur.size || u.size) + '"></label>' +
        '<label class="pde-f"><span>Font</span><select id="pdeUFont"><option value="auto"' + (cur.font !== 'standard' ? ' selected' : '') + '>Original where possible</option><option value="standard"' + (cur.font === 'standard' ? ' selected' : '') + '>Standard font</option></select></label></div>' +
        '<div class="pde-f"><span>Colour</span>' + colorRow('pdeUColor', cur.color || rgb2hex(u.rgb)) + '</div>' +
        '<div class="pde-f"><span>Keep this edge in place</span>' + seg('pdeUAlign', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right']], cur.align || 'left') + '</div>' +
        '<p class="pde-plan" id="pdeUPlan">' + planMsg + '</p>' +
        '<div class="sgp-row"><button type="button" class="btn btn-ghost" id="pdeURestore"' + (ed ? '' : ' disabled') + '>Restore original</button><button type="button" class="btn btn-ghost sgp-del" id="pdeUDel">Delete this text</button></div>';
      var inp = $('#pdeUText');
      inp.addEventListener('input', function () { setEdit(u, { text: inp.value }); updPlan(); });
      inp.addEventListener('change', commit);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); inp.blur(); } });
      var sz = $('#pdeUSize');
      sz.addEventListener('input', function () { var v = parseFloat(sz.value); if (!isFinite(v) || v < 2) return; setEdit(u, { size: Math.abs(v - u.size) < 0.05 ? null : v }); });
      sz.addEventListener('change', commit);
      $('#pdeUFont').onchange = function () { setEdit(u, { font: this.value }); commit(); renderProps(); };
      P.querySelector('.sgp-colors').onclick = function (e) { var b = e.target.closest('.sgp-sw'); if (!b) return; setEdit(u, { color: b.dataset.c }); commit(); renderProps(); };
      var cc = $('#pdeUColor'); cc.addEventListener('input', function () { setEdit(u, { color: cc.value }); }); cc.addEventListener('change', commit);
      $('#pdeUAlign').onclick = function (e) { var b = e.target.closest('button'); if (!b) return; setEdit(u, { align: b.dataset.v }); commit(); renderProps(); };
      $('#pdeURestore').onclick = function () { delete S.edits[key]; commit(); rerenderSoon(); renderProps(); status('Original text restored.'); };
      $('#pdeUDel').onclick = function () { setEdit(u, { text: '' }); commit(); renderProps(); status('Text deleted from the page. Undo brings it back.'); };
      function updPlan() {
        var e2 = S.edits[key] || cur, p2 = S.core.plan(u, { text: e2.text || ' ', size: e2.size, font: e2.font });
        $('#pdeUPlan').innerHTML = !e2.text.trim() ? 'The original text is removed from the page.' : p2.mode === 'original' ? 'Written with the original font (' + esc(p2.label) + ').' :
          'Written with <b>' + esc(p2.label) + '</b> because ' + esc(p2.why) + '. Its letter shapes may differ slightly from the original.';
        $('#pdeURestore').disabled = !S.edits[key];
      }
    }

    function renderLayers() {
      var list = elsOn(S.page).slice().reverse(), eds = editsOn(S.page), A = S.A[S.page], html = '';
      if (!list.length && !eds.length) html = '<p class="sgp-hint">No changes on this page yet.</p>';
      list.forEach(function (el, i) {
        var on = S.sel && S.sel.t === 'el' && S.sel.id === el.id;
        html += '<div class="pde-li' + (on ? ' on' : '') + '"><button type="button" class="pde-lsel" data-id="' + el.id + '"><span class="pde-lt">' + (el.type === 'text' ? 'T' : el.type === 'image' ? '▣' : '■') + '</span>' + esc(elLabel(el)) + '</button>' +
          '<button type="button" class="pde-lb" data-up="' + el.id + '" aria-label="Bring forward"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" class="pde-lb" data-dn="' + el.id + '" aria-label="Send backward"' + (i === list.length - 1 ? ' disabled' : '') + '>↓</button></div>';
      });
      if (eds.length) {
        html += '<p class="pde-lh">Edited text (part of the page)</p>';
        eds.forEach(function (ed) {
          var u = A && A.units[ed.uid];
          html += '<div class="pde-li"><button type="button" class="pde-lsel" data-u="' + ed.uid + '"><span class="pde-lt">✎</span>' + esc(ed.text ? ed.text.slice(0, 40) : '(deleted: ' + (u ? u.text.slice(0, 30) : '') + ')') + '</button>' +
            '<button type="button" class="pde-lb" data-restore="' + ed.uid + '" title="Restore original" aria-label="Restore original text">↺</button></div>';
        });
      }
      $('#pdeLayers').innerHTML = html;
    }
    $('#pdeLayers').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.id) select({ t: 'el', id: +b.dataset.id });
      else if (b.dataset.u) { if (S.tool !== 'edit') setTool('edit'); select({ t: 'unit', page: S.page, uid: +b.dataset.u }); }
      else if (b.dataset.up) reorder(elById(+b.dataset.up), 1);
      else if (b.dataset.dn) reorder(elById(+b.dataset.dn), -1);
      else if (b.dataset.restore) { delete S.edits[S.page + ':' + b.dataset.restore]; commit(); show(S.page); status('Original text restored.'); }
    });

    /* ── 10. Thumbnails ─────────────────────────────────────────── */
    var thumbObs = null;
    function buildThumbs() {
      var T = $('#pdeThumbs'), html = '';
      for (var i = 1; i <= S.pages; i++) html += '<button type="button" class="pde-th" data-p="' + i + '" aria-label="Page ' + i + '"><canvas></canvas><span class="pde-thn">' + i + '</span><span class="pde-thb" hidden></span></button>';
      T.innerHTML = html;
      if (thumbObs) thumbObs.disconnect();
      thumbObs = 'IntersectionObserver' in window ? new IntersectionObserver(function (ents) { ents.forEach(function (en) { if (en.isIntersecting) { thumbObs.unobserve(en.target); drawThumb(en.target); } }); }, { root: T, rootMargin: '200px' }) : null;
      [].forEach.call(T.querySelectorAll('.pde-th'), function (b) { if (thumbObs) thumbObs.observe(b); else drawThumb(b); });
    }
    async function drawThumb(b) {
      try {
        var info = await pageInfo(+b.dataset.p), k = 110 / Math.max(info.w, info.h), dpr = Math.min(window.devicePixelRatio || 1, 2);
        var vp = info.page.getViewport({ scale: k * dpr }), c = b.querySelector('canvas');
        c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.style.width = Math.round(info.w * k) + 'px'; c.style.height = Math.round(info.h * k) + 'px';
        await info.page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      } catch (e) {}
    }
    function updThumbBadges() {
      [].forEach.call(root.querySelectorAll('.pde-th'), function (b) {
        var n = +b.dataset.p, c = elsOn(n).length + editsOn(n).length, bd = b.querySelector('.pde-thb');
        bd.hidden = !c; bd.textContent = c; b.setAttribute('aria-label', 'Page ' + n + (c ? ', ' + c + (c === 1 ? ' change' : ' changes') : ''));
      });
    }
    $('#pdeThumbs').addEventListener('click', function (e) { var b = e.target.closest('.pde-th'); if (b) { S.sel = null; show(+b.dataset.p); } });

    /* ── 11. Navigation, zoom, reset ────────────────────────────── */
    $('#pdePrev').onclick = function () { S.sel = null; show(S.page - 1); };
    $('#pdeNext').onclick = function () { S.sel = null; show(S.page + 1); };
    $('#pdePage').addEventListener('change', function () { S.sel = null; show(+this.value || 1); });
    function zoomStep(dir) {
      var cur = Math.round(S.scale * 75), z = dir > 0 ? ZP.filter(function (x) { return x > cur + 0.5; })[0] : ZP.filter(function (x) { return x < cur - 0.5; }).pop();
      if (!z) return; S.zmode = 'custom'; S.zpct = z; show(S.page);
    }
    $('#pdeZin').onclick = function () { zoomStep(1); };
    $('#pdeZout').onclick = function () { zoomStep(-1); };
    $('#pdeFitW').onclick = function () { S.zmode = 'width'; show(S.page); };
    $('#pdeFitP').onclick = function () { S.zmode = 'page'; show(S.page); };
    $('#pdeResetPg').onclick = function () {
      var n = S.page, had = elsOn(n).length + editsOn(n).length;
      if (!had) { status('There are no changes on this page.'); return; }
      S.els = S.els.filter(function (e) { return e.page !== n; });
      Object.keys(S.edits).forEach(function (k) { if (S.edits[k].page === n) delete S.edits[k]; });
      S.sel = null; commit(); show(n); status('Page ' + n + ' reset (' + had + (had === 1 ? ' change' : ' changes') + ' removed). Undo brings them back.');
    };
    var rsT;
    function onResize() {
      if (!root.isConnected) { window.removeEventListener('resize', onResize); return; }
      clearTimeout(rsT); rsT = setTimeout(function () { if (S.doc && S.zmode !== 'custom') show(S.page); }, 150);
    }
    window.addEventListener('resize', onResize);

    /* ── 12. Keyboard shortcuts ─────────────────────────────────── */
    function onKey(e) {
      if (!root.isConnected) { document.removeEventListener('keydown', onKey); window.removeEventListener('beforeunload', onBeforeUnload); return; }
      if (!S.doc || $('#pdeWork').hidden) return;
      var t = e.target, typing = t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      var mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      if (mod && k === 's') { e.preventDefault(); exportPdf(); return; }
      if (typing) return;
      if (t && t.closest && !t.closest('.pde') && t !== document.body) return;
      if (mod && k === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && k === 'y') { e.preventDefault(); redo(); return; }
      if (mod && k === 'd') { var s0 = selected(); if (s0 && S.sel.t === 'el') { e.preventDefault(); duplicate(s0); } return; }
      if (mod) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        var s = selected(); if (!s) return; e.preventDefault();
        if (S.sel.t === 'el') removeEl(s.id); else if (s.ok) { setEdit(s, { text: '' }); commit(); renderProps(); status('Text deleted from the page. Undo brings it back.'); }
        return;
      }
      if (e.key === 'Escape') { if (S.sel) select(null); return; }
      if (/^Arrow/.test(e.key)) {
        var el = selected(); if (!el || S.sel.t !== 'el') return; e.preventDefault();
        var d = e.shiftKey ? 10 : 1;
        if (e.key === 'ArrowLeft') el.x -= d; if (e.key === 'ArrowRight') el.x += d; if (e.key === 'ArrowUp') el.y -= d; if (e.key === 'ArrowDown') el.y += d;
        place(el); clearTimeout(onKey.t); onKey.t = setTimeout(commit, 400); return;
      }
    }
    document.addEventListener('keydown', onKey);

    /* ── 13. Export ─────────────────────────────────────────────── */
    async function build() {
      var L = S.L, opts = { updateMetadata: false };
      if (S.encrypted) opts.password = S.pw || '';
      var doc = await L.PDFDocument.load(S.bytes, opts), fonts = fontGetter(doc), embedded = {};
      var pages = {}; S.els.forEach(function (e) { pages[e.page] = 1; }); Object.keys(S.edits).forEach(function (k) { pages[S.edits[k].page] = 1; });
      var list = Object.keys(pages).map(Number).sort(function (a, b) { return a - b; });
      for (var pi = 0; pi < list.length; pi++) {
        var n = list[pi], pg = doc.getPage(n - 1), info = await pageInfo(n), eds = editsOn(n);
        if (eds.length) await S.core.applyEdits(doc, pg, await analysis(n), eds, fonts);
        var els = elsOn(n);
        for (var j = 0; j < els.length; j++) {
          var el = els[j], a = norm(info.rot - el.rot), ar = a * Math.PI / 180;
          var cxv = el.x + el.w / 2, cyv = el.y + el.h / 2, rr = el.rot * Math.PI / 180, cos = Math.cos(rr), sin = Math.sin(rr);
          if (el.type === 'text') {
            if (el.fam === 'noto') await ensureNoto(variant(el.bold, el.italic));
            var lay = layout(el), v = variant(el.bold, el.italic);
            var font = await fonts(el.fam === 'noto' ? { mode: 'unicode', bold: el.bold, italic: el.italic } : { mode: 'standard', std: FAMS[el.fam].std[v] });
            var col = hex2rgb(el.color), color = L.rgb(col[0], col[1], col[2]);
            cyv = el.y + lay.h / 2;
            lay.lines.forEach(function (ln, i) {
              if (!ln.t) return;
              var by = baseline(el, i), lx = -el.w / 2 + ln.x, ly = -lay.h / 2 + by;
              var P = info.vp.convertToPdfPoint(cxv + lx * cos - ly * sin, cyv + lx * sin + ly * cos);
              pg.drawText(ln.t, { x: P[0], y: P[1], size: el.size, font: font, color: color, opacity: el.op, rotate: L.degrees(a) });
              if (el.underline) {
                var uy = ly + el.size * 0.1, q0 = info.vp.convertToPdfPoint(cxv + lx * cos - uy * sin, cyv + lx * sin + uy * cos), lx2 = lx + ln.w;
                var q1 = info.vp.convertToPdfPoint(cxv + lx2 * cos - uy * sin, cyv + lx2 * sin + uy * cos);
                pg.drawLine({ start: { x: q0[0], y: q0[1] }, end: { x: q1[0], y: q1[1] }, thickness: Math.max(0.5, el.size * 0.06), color: color, opacity: el.op });
              }
            });
          } else {
            var c = info.vp.convertToPdfPoint(cxv, cyv), hx = el.w / 2, hy = el.h / 2;
            var x = c[0] - (hx * Math.cos(ar) - hy * Math.sin(ar)), y = c[1] - (hx * Math.sin(ar) + hy * Math.cos(ar));
            if (el.type === 'image') {
              var im = S.imgs[el.img]; if (!im) continue;
              if (!embedded[el.img]) embedded[el.img] = im.kind === 'png' ? await doc.embedPng(im.bytes) : await doc.embedJpg(im.bytes);
              pg.drawImage(embedded[el.img], { x: x, y: y, width: el.w, height: el.h, opacity: el.op, rotate: L.degrees(a) });
            } else {
              var rc = hex2rgb(el.color);
              pg.drawRectangle({ x: x, y: y, width: el.w, height: el.h, color: L.rgb(rc[0], rc[1], rc[2]), opacity: el.op, borderWidth: 0, rotate: L.degrees(a) });
            }
          }
        }
      }
      var reprotect = S.encrypted && S.pw && $('#pdeReprotect').checked;
      if (reprotect) doc.encrypt({ userPassword: S.pw, ownerPassword: S.pw });
      return { bytes: await doc.save(), pw: reprotect ? S.pw : '', pages: list };
    }
    var busy = false;
    async function exportPdf() {
      if (busy || !S.doc) return;
      var n = S.els.length + Object.keys(S.edits).length;
      if (!n) { status('Make a change first: edit text, add a text box or add an image.', 1); return; }
      busy = true; var btn = $('#pdeSave'); btn.disabled = true; status('Creating the edited PDF…');
      try {
        var r = await build();
        env.ensurePdfWorker();
        var check = await pdfjsLib.getDocument({ data: r.bytes.slice(0), password: r.pw || undefined }).promise;
        var ok = check.numPages === S.pages; try { check.destroy(); } catch (e) {}
        if (!ok) throw new Error('the page count changed');
        env.download(new Blob([r.bytes], { type: 'application/pdf' }), S.file.name.replace(/\.pdf$/i, '') + '-edited.pdf');
        S.dirty = false;
        status('Downloaded: ' + n + (n === 1 ? ' change' : ' changes') + ' on page' + (r.pages.length === 1 ? ' ' : 's ') + r.pages.join(', ') + '. ' +
          env.fmtBytes(S.file.size) + ' → ' + env.fmtBytes(r.bytes.length) + (r.pw ? '. Protected with the same password.' : '.'));
      } catch (e) {
        status('The edited PDF could not be created: ' + ((e && e.message) || e) + '. Your file was not changed.', 1);
      } finally { busy = false; btn.disabled = false; }
    }
    $('#pdeSave').onclick = exportPdf;

    /* Test hook for automated checks: same code paths as the UI. */
    root.__pdeApi = { state: S, build: build, show: show, layout: layout, addText: addText, placeImage: placeImage, addImageFiles: addImageFiles, setEdit: function (page, uid, patch) { var A = S.A[page]; S.page = page; setEdit(A.units[uid], patch); commit(); }, commit: commit, select: select, setTool: setTool, undo: undo, redo: redo, analysis: analysis, coverAndReplace: coverAndReplace };
  };
})();
