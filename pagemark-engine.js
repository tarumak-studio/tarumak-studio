/* pagemark-engine.js — Add Page Numbers & Watermark to PDF (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['add-page-numbers-watermark-pdf'] in
 * pdf-tools.js. Everything runs in the browser.
 *
 * Preview = output. The live preview is not a drawing on top of the page:
 * for every change, the current page is copied into a one-page PDF, the
 * SAME stamp() function that writes the download draws on it, and PDF.js
 * renders that file. Apply runs stamp() over the whole document.
 *
 * Coordinates. Settings are expressed for the page as the reader sees it
 * (page /Rotate applied, origin top-left, points). toUser() maps that to
 * PDF user space through the CropBox and rotation, and a visual clockwise
 * angle becomes pdf-lib's counter-clockwise rotation (rot - angle).
 */
(function () {
  'use strict';

  var MAX_PDF = 150 * 1048576, MAX_IMG = 20 * 1048576, ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
  var FAMILIES = {
    helv: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique', 0.72],
    times: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic', 0.66],
    cour: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique', 0.6]
  };
  var POS = [['tl', 'Top left'], ['tc', 'Top centre'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['bc', 'Bottom centre'], ['br', 'Bottom right']];

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hex(c) { var n = parseInt(String(c).slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }

  /* Pages "2-4, 7" -> [2,3,4,7] (1-based, within 1..max). "" -> null */
  function parsePages(str, max) {
    str = String(str || '').trim(); if (!str) return null;
    var out = {}, ok = false;
    str.split(/[,;\s]+/).forEach(function (t) {
      var m = t.match(/^(\d+)(?:-(\d+))?$/); if (!m) return;
      var a = +m[1], b = m[2] ? +m[2] : a; if (a > b) { var x = a; a = b; b = x; }
      for (var i = a; i <= b; i++) if (i >= 1 && i <= max) { out[i] = 1; ok = true; }
    });
    return ok ? Object.keys(out).map(Number) : [];
  }

  /* Page geometry as the reader sees it */
  function geom(page) {
    var b = page.getCropBox(), r = ((page.getRotation().angle % 360) + 360) % 360;
    var side = r === 90 || r === 270;
    return { x0: b.x, y0: b.y, W: b.width, H: b.height, rot: r, w: side ? b.height : b.width, h: side ? b.width : b.height };
  }
  function toUser(g, vx, vy) {
    switch (g.rot) {
      case 90: return [g.x0 + vy, g.y0 + vx];
      case 180: return [g.x0 + g.W - vx, g.y0 + vy];
      case 270: return [g.x0 + g.W - vy, g.y0 + g.H - vx];
      default: return [g.x0 + vx, g.y0 + g.H - vy];
    }
  }
  /* Lower-left corner in user space for a box of w x h whose visual centre is
     (cx,cy) and which is turned th degrees clockwise on screen. */
  function anchor(g, cx, cy, w, h, th) {
    var c = toUser(g, cx, cy), a = (g.rot - th) * Math.PI / 180;
    return { x: c[0] - (w / 2 * Math.cos(a) - h / 2 * Math.sin(a)), y: c[1] - (w / 2 * Math.sin(a) + h / 2 * Math.cos(a)), deg: g.rot - th };
  }

  /* Draw everything for one page. ctx holds the fonts and image of this document. */
  function stamp(L, page, ctx, cfg, pageNo, total) {
    var g = geom(page), wm = cfg.wm, pn = cfg.pn;
    if (wm.on && ctx.wmPages(pageNo) && (wm.kind === 'text' ? wm.text.trim() : ctx.img)) {
      var w, h, cap, font, text;
      if (wm.kind === 'text') {
        font = ctx.wmFont; text = wm.text.trim();
        w = font.widthOfTextAtSize(text, wm.size); cap = wm.size * FAMILIES[wm.family][4]; h = cap;
      } else { w = g.w * wm.width / 100; h = w * ctx.img.height / ctx.img.width; }
      var th = wm.layout === 'diagonal' ? -Math.atan2(g.h, g.w) * 180 / Math.PI : wm.rot;
      var spots = [];
      if (wm.layout === 'tile') {
        var r = th * Math.PI / 180, bw = Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r)), bh = Math.abs(w * Math.sin(r)) + Math.abs(h * Math.cos(r));
        var sx = bw + wm.gap, sy = bh + wm.gap, row = 0;
        for (var y = -sy / 2; y < g.h + sy; y += sy, row++)
          for (var x = (row % 2 ? sx / 2 : 0) - sx / 2; x < g.w + sx; x += sx) spots.push([x, y]);
      } else if (wm.layout === 'custom') spots.push([g.w * wm.x / 100, g.h * wm.y / 100]);
      else spots.push([g.w / 2, g.h / 2]);
      var color = hex(wm.color);
      spots.forEach(function (s) {
        var o = anchor(g, s[0], s[1], w, h, th);
        if (wm.kind === 'text') page.drawText(text, { x: o.x, y: o.y, size: wm.size, font: font, color: L.rgb(color[0], color[1], color[2]), opacity: wm.opacity / 100, rotate: L.degrees(o.deg) });
        else page.drawImage(ctx.img, { x: o.x, y: o.y, width: w, height: h, opacity: wm.opacity / 100, rotate: L.degrees(o.deg) });
      });
      if (wm.behind) sendBack(page);
    }
    if (pn.on && ctx.pnIndex(pageNo) >= 0) {
      var n = pn.start + ctx.pnIndex(pageNo), last = pn.start + ctx.pnCount - 1, s = String(n), t;
      if (pn.format === 'pad') s = s.padStart(Math.max(2, String(last).length), '0');
      t = pn.format === 'page' ? 'Page ' + s : pn.format === 'pageof' ? 'Page ' + s + ' of ' + last : s;
      t = pn.prefix + t + pn.suffix;
      var f = ctx.pnFont, fw = f.widthOfTextAtSize(t, pn.size), capH = pn.size * FAMILIES[pn.family][4];
      var top = pn.pos[0] === 't', al = pn.pos[1];
      var left = al === 'l' ? pn.margin : al === 'r' ? g.w - pn.margin - fw : (g.w - fw) / 2;
      var base = top ? pn.margin + capH : g.h - pn.margin;
      left += pn.dx; base += pn.dy;
      var o2 = anchor(g, left + fw / 2, base - capH / 2, fw, capH, 0);
      var pc = hex(pn.color);
      page.drawText(t, { x: o2.x, y: o2.y, size: pn.size, font: f, color: L.rgb(pc[0], pc[1], pc[2]), rotate: L.degrees(o2.deg) });
    }
  }
  /* Move this tool's drawing in front of the page's own content stream list, so
     it is painted first and the existing content covers it. A fresh stream is
     used for anything drawn afterwards. */
  function sendBack(page) {
    var c = page.node.Contents(), ref = page.contentStreamRef;
    if (!c || !c.asArray || !ref) return;
    var i = c.asArray().indexOf(ref); if (i < 0) return;
    c.remove(i); c.insert(0, ref);
    page.contentStream = undefined; page.contentStreamRef = undefined;
  }

  window.TarumakPageMark = function (panel, env) {
    var PDFLib = env.PDFLib, pdfjsLib = env.pdfjsLib;
    var S = { file: null, bytes: null, doc: null, lib: null, L: null, pages: 0, page: 1, zoom: 1, pw: '', encrypted: false,
      img: null, out: null, seq: 0, thumbsFor: null };

    var fontOpts = '<option value="helv">Helvetica</option><option value="times">Times</option><option value="cour">Courier</option>';
    panel.innerHTML =
      '<div class="pnw">' +
      '<div class="drop pdf" id="pnwDrop" tabindex="0" role="button" aria-label="Drop a PDF here or click to browse">' +
        '<input type="file" id="pnwFile" accept="application/pdf,.pdf" hidden aria-hidden="true" tabindex="-1">' +
        '<div class="di">' + env.UP + '</div><h3>Drop a PDF here or click to browse</h3>' +
        '<p>Then add page numbers, a watermark or both, and see the result before you download.</p>' +
        '<p class="d-trust">Runs locally in your browser. Nothing uploads.</p>' +
        '<div class="formats"><span class="chip">PDF</span><span class="chip">Up to 150 MB</span></div></div>' +
      '<form class="sgp-pw" id="pnwPw" hidden><p><b>This PDF is password-protected.</b> Enter its password to open it. It is used only in this page.</p>' +
        '<div class="sgp-row"><input type="password" id="pnwPwIn" autocomplete="current-password" aria-label="PDF password" placeholder="Password">' +
        '<button class="btn btn-primary" type="submit">Open PDF</button><button class="btn btn-ghost" type="button" id="pnwPwCancel">Cancel</button></div></form>' +
      '<div id="pnwWork" hidden>' +
        '<div class="sgp-file"><div class="sgp-fname"><b id="pnwName"></b><span id="pnwMeta"></span></div>' +
          '<div class="sgp-row"><button class="btn btn-ghost" id="pnwReplace" type="button">Replace PDF</button><button class="btn btn-ghost" id="pnwRemove" type="button">Remove</button></div></div>' +
        '<div class="sgp-warn" id="pnwWarn" hidden></div>' +
        '<div class="sgp-layout">' +
          '<div class="sgp-viewer">' +
            '<div class="sgp-bar" role="toolbar" aria-label="Page and zoom">' +
              '<button class="sgp-ib" id="pnwPrev" type="button" aria-label="Previous page">&#8249;</button>' +
              '<span class="sgp-pg">Page <input id="pnwPage" type="number" min="1" value="1" aria-label="Page number"> of <span id="pnwPages">1</span></span>' +
              '<button class="sgp-ib" id="pnwNext" type="button" aria-label="Next page">&#8250;</button>' +
              '<span class="sgp-sp"></span>' +
              '<button class="sgp-ib" id="pnwZout" type="button" aria-label="Zoom out">&minus;</button>' +
              '<span class="sgp-zv" id="pnwZv">100%</span>' +
              '<button class="sgp-ib" id="pnwZin" type="button" aria-label="Zoom in">+</button>' +
              '<button class="btn btn-ghost sgp-fit" id="pnwFit" type="button">Fit</button>' +
            '</div>' +
            '<p class="pnw-live"><span class="pnw-dot" aria-hidden="true"></span> Live preview of the finished page, made with the same code as the download.</p>' +
            '<div class="sgp-scroll" id="pnwScroll"><div class="sgp-stage pnw-stage" id="pnwStage"><canvas id="pnwCanvas" aria-label="Preview of the current page"></canvas></div></div>' +
            '<div class="pnw-thumbs" id="pnwThumbs" aria-label="Pages"></div>' +
          '</div>' +
          '<div class="sgp-side">' +
            '<div class="seg sgp-tabs" role="tablist" aria-label="Settings">' +
              '<button role="tab" class="active" aria-selected="true" data-t="pn" type="button">Page numbers</button>' +
              '<button role="tab" aria-selected="false" data-t="wm" type="button">Watermark</button></div>' +

            '<div class="pnw-tab" data-p="pn">' +
              '<label class="sgp-chk pnw-on"><input type="checkbox" id="pnOn" checked> Add page numbers</label>' +
              '<div class="pnw-f"><span>Pages</span><div class="pnw-row"><select id="pnScope" aria-label="Pages to number"><option value="all">All pages</option><option value="some">Selected pages</option></select><input id="pnList" type="text" placeholder="e.g. 2-10, 12" hidden aria-label="Pages to number"></div></div>' +
              '<label class="sgp-chk"><input type="checkbox" id="pnSkip"> Skip the first page (cover)</label>' +
              '<div class="pnw-2"><label class="pnw-f"><span>Start at</span><input id="pnStart" type="number" min="0" max="99999" value="1"></label>' +
                '<label class="pnw-f"><span>Format</span><select id="pnFormat"><option value="num">1, 2, 3</option><option value="page">Page 1</option><option value="pageof">Page 1 of 10</option><option value="pad">01, 02, 03</option></select></label></div>' +
              '<div class="pnw-2"><label class="pnw-f"><span>Text before</span><input id="pnPrefix" type="text" maxlength="40" placeholder="e.g. Report – "></label>' +
                '<label class="pnw-f"><span>Text after</span><input id="pnSuffix" type="text" maxlength="40" placeholder="e.g.  · Confidential"></label></div>' +
              '<div class="pnw-f"><span>Position</span><div class="pnw-pos" id="pnPos" role="radiogroup" aria-label="Position">' +
                POS.map(function (p, i) { return '<button type="button" role="radio" data-p="' + p[0] + '" aria-checked="' + (p[0] === 'bc') + '" class="' + (p[0] === 'bc' ? 'on' : '') + '" title="' + p[1] + '"><span>' + p[1] + '</span></button>'; }).join('') + '</div></div>' +
              '<div class="pnw-2"><label class="pnw-f"><span>Font</span><select id="pnFamily">' + fontOpts + '</select></label>' +
                '<label class="pnw-f"><span>Colour</span><input id="pnColor" type="color" value="#333333"></label></div>' +
              '<label class="sgp-chk"><input type="checkbox" id="pnBold"> Bold</label>' +
              '<label class="pnw-f"><span>Size <b id="pnSizeV">11 pt</b></span><input id="pnSize" type="range" min="6" max="36" value="11"></label>' +
              '<label class="pnw-f"><span>Distance from the edge <b id="pnMarginV">28 pt</b></span><input id="pnMargin" type="range" min="6" max="100" value="28"></label>' +
              '<div class="pnw-2"><label class="pnw-f"><span>Move right (pt)</span><input id="pnDx" type="number" value="0" min="-500" max="500"></label>' +
                '<label class="pnw-f"><span>Move down (pt)</span><input id="pnDy" type="number" value="0" min="-500" max="500"></label></div>' +
            '</div>' +

            '<div class="pnw-tab" data-p="wm" hidden>' +
              '<label class="sgp-chk pnw-on"><input type="checkbox" id="wmOn"> Add a watermark</label>' +
              '<div class="seg pnw-kind" role="radiogroup" aria-label="Watermark type"><button type="button" class="active" data-k="text" aria-checked="true" role="radio">Text</button><button type="button" data-k="image" aria-checked="false" role="radio">Image</button></div>' +
              '<div data-k="text">' +
                '<label class="pnw-f"><span>Text</span><input id="wmText" type="text" maxlength="80" value="CONFIDENTIAL"></label>' +
                '<div class="pnw-2"><label class="pnw-f"><span>Font</span><select id="wmFamily">' + fontOpts + '</select></label>' +
                  '<label class="pnw-f"><span>Colour</span><input id="wmColor" type="color" value="#c8102e"></label></div>' +
                '<div class="pnw-row"><label class="sgp-chk"><input type="checkbox" id="wmBold" checked> Bold</label><label class="sgp-chk"><input type="checkbox" id="wmItalic"> Italic</label></div>' +
                '<label class="pnw-f"><span>Size <b id="wmSizeV">60 pt</b></span><input id="wmSize" type="range" min="8" max="200" value="60"></label>' +
              '</div>' +
              '<div data-k="image" hidden>' +
                '<div class="sgp-up" id="wmUp" tabindex="0" role="button" aria-label="Choose a watermark image: PNG or JPG"><input type="file" id="wmFile" accept="image/png,image/jpeg,.png,.jpg,.jpeg" hidden aria-hidden="true" tabindex="-1"><b id="wmUpT">Choose a PNG or JPG</b><span>A logo or stamp. Transparent PNGs stay transparent.</span></div>' +
                '<label class="pnw-f"><span>Width <b id="wmWidthV">40% of the page</b></span><input id="wmWidth" type="range" min="5" max="100" value="40"></label>' +
              '</div>' +
              '<label class="pnw-f"><span>Opacity <b id="wmOpV">25%</b></span><input id="wmOp" type="range" min="5" max="100" value="25"></label>' +
              '<label class="pnw-f"><span>Placement</span><select id="wmLayout"><option value="diagonal">Diagonal, corner to corner</option><option value="center">Centre</option><option value="custom">Custom position</option><option value="tile">Repeated (tiled)</option></select></label>' +
              '<label class="pnw-f" id="wmRotL"><span>Rotation <b id="wmRotV">0°</b></span><input id="wmRot" type="range" min="-180" max="180" value="0"></label>' +
              '<div class="pnw-2" id="wmXY" hidden><label class="pnw-f"><span>Across <b id="wmXV">50%</b></span><input id="wmX" type="range" min="0" max="100" value="50"></label>' +
                '<label class="pnw-f"><span>Down <b id="wmYV">50%</b></span><input id="wmY" type="range" min="0" max="100" value="50"></label></div>' +
              '<label class="pnw-f" id="wmGapL" hidden><span>Space between copies <b id="wmGapV">60 pt</b></span><input id="wmGap" type="range" min="0" max="300" value="60"></label>' +
              '<div class="pnw-f"><span>Layer</span><select id="wmLayer"><option value="front">In front of the page content</option><option value="behind">Behind the page content</option></select></div>' +
              '<p class="pnw-note" id="wmLayerNote" hidden>Behind works for text and drawings. On scanned pages the scan itself covers the watermark.</p>' +
              '<div class="pnw-f"><span>Pages</span><div class="pnw-row"><select id="wmScope" aria-label="Pages to watermark"><option value="all">All pages</option><option value="some">Selected pages</option></select><input id="wmList" type="text" placeholder="e.g. 1, 3-5" hidden aria-label="Pages to watermark"></div></div>' +
            '</div>' +
            '<label class="sgp-chk" id="pnwReprotectL" hidden><input type="checkbox" id="pnwReprotect" checked> Protect the new PDF with the same password</label>' +
            '<button class="btn btn-primary sgp-apply" id="pnwApply" type="button">Apply changes</button>' +
            '<button class="btn btn-primary sgp-apply" id="pnwDl" type="button" hidden>Download PDF</button>' +
            '<div class="status" id="pnwSt" role="status"></div>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '</div>';

    var root = panel.firstChild;
    var $ = function (s) { return root.querySelector(s); }, $$ = function (s) { return [].slice.call(root.querySelectorAll(s)); };
    root.__pnw = S;
    function status(msg, err) { var el = $('#pnwSt'); el.className = 'status show' + (err ? ' err' : ''); el.textContent = msg; }
    function clearStatus() { var el = $('#pnwSt'); el.className = 'status'; el.textContent = ''; }

    /* ── Settings ─────────────────────────────────────────── */
    var pnPos = 'bc', wmKind = 'text';
    function cfg() {
      var n = function (id) { var v = parseFloat($(id).value); return isFinite(v) ? v : 0; };
      return {
        pn: { on: $('#pnOn').checked, scope: $('#pnScope').value, list: $('#pnList').value, skip: $('#pnSkip').checked, start: Math.round(clamp(n('#pnStart'), 0, 99999)),
          format: $('#pnFormat').value, prefix: $('#pnPrefix').value, suffix: $('#pnSuffix').value, pos: pnPos, family: $('#pnFamily').value, bold: $('#pnBold').checked,
          color: $('#pnColor').value, size: n('#pnSize'), margin: n('#pnMargin'), dx: clamp(n('#pnDx'), -500, 500), dy: clamp(n('#pnDy'), -500, 500) },
        wm: { on: $('#wmOn').checked, kind: wmKind, text: $('#wmText').value, family: $('#wmFamily').value, bold: $('#wmBold').checked, italic: $('#wmItalic').checked,
          color: $('#wmColor').value, size: n('#wmSize'), width: n('#wmWidth'), opacity: n('#wmOp'), layout: $('#wmLayout').value, rot: n('#wmRot'),
          x: n('#wmX'), y: n('#wmY'), gap: n('#wmGap'), behind: $('#wmLayer').value === 'behind', scope: $('#wmScope').value, list: $('#wmList').value }
      };
    }
    function labels() {
      $('#pnSizeV').textContent = $('#pnSize').value + ' pt'; $('#pnMarginV').textContent = $('#pnMargin').value + ' pt';
      $('#wmSizeV').textContent = $('#wmSize').value + ' pt'; $('#wmWidthV').textContent = $('#wmWidth').value + '% of the page';
      $('#wmOpV').textContent = $('#wmOp').value + '%'; $('#wmRotV').textContent = $('#wmRot').value + '°';
      $('#wmXV').textContent = $('#wmX').value + '%'; $('#wmYV').textContent = $('#wmY').value + '%'; $('#wmGapV').textContent = $('#wmGap').value + ' pt';
      var lay = $('#wmLayout').value;
      $('#wmRotL').hidden = lay === 'diagonal'; $('#wmXY').hidden = lay !== 'custom'; $('#wmGapL').hidden = lay !== 'tile';
      $('#pnList').hidden = $('#pnScope').value !== 'some'; $('#wmList').hidden = $('#wmScope').value !== 'some';
      $('#wmLayerNote').hidden = $('#wmLayer').value !== 'behind';
    }
    $$('.sgp-tabs button').forEach(function (b) {
      b.onclick = function () {
        $$('.sgp-tabs button').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-selected', x === b); });
        $$('.pnw-tab').forEach(function (p) { p.hidden = p.dataset.p !== b.dataset.t; });
        if (b.dataset.t === 'wm' && !$('#wmOn').checked && !$('#wmOn').dataset.touched) { $('#wmOn').checked = true; changed(); }
      };
    });
    $('#wmOn').addEventListener('change', function () { this.dataset.touched = 1; });
    $('#pnPos').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-p]'); if (!b) return; pnPos = b.dataset.p;
      $$('#pnPos button').forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', x === b); }); changed();
    });
    $$('.pnw-kind button').forEach(function (b) {
      b.onclick = function () {
        wmKind = b.dataset.k;
        $$('.pnw-kind button').forEach(function (x) { x.classList.toggle('active', x === b); x.setAttribute('aria-checked', x === b); });
        $$('.pnw-tab [data-k]').forEach(function (d) { if (d.tagName === 'DIV') d.hidden = d.dataset.k !== wmKind; });
        changed();
      };
    });
    root.addEventListener('input', function (e) { if (e.target.closest('.sgp-side') && e.target.type !== 'file' && e.target.id !== 'pnwPwIn') changed(); });
    root.addEventListener('change', function (e) { if (e.target.closest('.sgp-side') && e.target.type !== 'file') changed(); });

    /* Watermark image */
    env.dropzone($('#wmUp'), $('#wmFile'), async function (fs) {
      var f = fs && fs[0]; if (!f) return;
      if (!/^image\/(png|jpeg)$/.test(f.type) && !/\.(png|jpe?g)$/i.test(f.name)) { status('Choose a PNG or JPG image for the watermark.', 1); return; }
      if (f.size > MAX_IMG) { status('That image is larger than 20 MB.', 1); return; }
      var bytes = new Uint8Array(await f.arrayBuffer()), png = bytes[0] === 0x89 && bytes[1] === 0x50, jpg = bytes[0] === 0xff && bytes[1] === 0xd8;
      if (!png && !jpg) { status('This file is not a valid PNG or JPG image.', 1); return; }
      try { var bmp = await createImageBitmap(new Blob([bytes])); S.img = { bytes: bytes, png: png, width: bmp.width, height: bmp.height }; bmp.close && bmp.close(); }
      catch (e) { status('This image could not be read. Try another PNG or JPG.', 1); return; }
      $('#wmUpT').textContent = f.name + ' · ' + S.img.width + ' × ' + S.img.height + ' px'; clearStatus(); changed();
    });

    /* ── Loading ─────────────────────────────────────────── */
    env.dropzone($('#pnwDrop'), $('#pnwFile'), function (fs) { if (fs && fs[0]) openFile(fs[0]); });
    $('#pnwReplace').onclick = function () { $('#pnwFile').value = ''; $('#pnwFile').click(); };
    $('#pnwFile').addEventListener('change', function () { var f = this.files && this.files[0]; if (f && !$('#pnwWork').hidden) openFile(f); });
    $('#pnwRemove').onclick = reset; $('#pnwPwCancel').onclick = reset;
    function reset() {
      if (S.doc) try { S.doc.destroy(); } catch (e) {}
      S.file = S.bytes = S.doc = S.lib = S.out = null; S.pw = ''; S.thumbsFor = null; S.seq++;
      $('#pnwWork').hidden = true; $('#pnwPw').hidden = true; $('#pnwDrop').hidden = false; $('#pnwFile').value = ''; $('#pnwThumbs').innerHTML = '';
      $('#pnwWarn').hidden = true; clearStatus();
    }
    async function openFile(f) {
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { status('“' + f.name + '” is not a PDF. Choose a .pdf file.', 1); return; }
      if (f.size > MAX_PDF) { status('This PDF is ' + env.fmtBytes(f.size) + '. The limit is 150 MB.', 1); return; }
      var bytes = new Uint8Array(await f.arrayBuffer());
      if (String.fromCharCode.apply(null, bytes.subarray(0, Math.min(1024, bytes.length))).indexOf('%PDF-') < 0) { status('“' + f.name + '” does not contain PDF data. It may be damaged or another type of file.', 1); return; }
      reset(); S.file = f; S.bytes = bytes; await openDoc('');
    }
    async function openDoc(pw) {
      $('#pnwDrop').hidden = true; status('Opening the PDF…');
      try { env.ensurePdfWorker(); S.doc = await pdfjsLib.getDocument({ data: S.bytes.slice(0), password: pw || undefined }).promise; }
      catch (e) {
        if (e && e.name === 'PasswordException') { $('#pnwPw').hidden = false; clearStatus(); if (pw) status('That password is not correct. Try again.', 1); $('#pnwPwIn').value = ''; $('#pnwPwIn').focus(); return; }
        reset(); status('This PDF could not be opened. It may be damaged. (' + ((e && e.message) || e) + ')', 1); return;
      }
      S.pw = pw; $('#pnwPw').hidden = true; S.encrypted = false;
      try { S.lib = await PDFLib.PDFDocument.load(S.bytes, { updateMetadata: false }); S.L = PDFLib; }
      catch (e) {
        if (!/encrypt/i.test((e && (e.name + ' ' + e.message)) || '')) { reset(); status('This PDF could not be read for editing: ' + ((e && e.message) || e), 1); return; }
        S.encrypted = true;
        try { S.L = await env.loadPdfCrypto(); S.lib = await S.L.PDFDocument.load(S.bytes, { password: pw || '', updateMetadata: false }); }
        catch (e2) { reset(); status('This protected PDF could not be prepared for editing: ' + ((e2 && e2.message) || e2), 1); return; }
      }
      S.pages = S.doc.numPages; S.page = 1; S.zoom = 1;
      $('#pnwName').textContent = S.file.name; $('#pnwMeta').textContent = env.fmtBytes(S.file.size) + ' · ' + S.pages + (S.pages === 1 ? ' page' : ' pages');
      $('#pnwPages').textContent = S.pages; $('#pnwPage').max = S.pages;
      var w = [];
      if (S.encrypted && pw) w.push('This PDF is password-protected. The new copy can be protected with the same password (see below).');
      if (S.encrypted && !pw) w.push('This PDF has restrictions on editing or printing. The new copy will not keep them.');
      $('#pnwWarn').innerHTML = w.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join(''); $('#pnwWarn').hidden = !w.length;
      $('#pnwReprotectL').hidden = !(S.encrypted && pw);
      $('#pnwWork').hidden = false; clearStatus(); thumbs(); changed(true);
    }
    $('#pnwPw').addEventListener('submit', function (ev) { ev.preventDefault(); openDoc($('#pnwPwIn').value); });

    /* ── Stamping (shared by preview and download) ───────── */
    async function context(doc, L, c, total) {
      var ctx = { pnCount: 0 };
      var f = function (fam, b, i) { return L.StandardFonts[FAMILIES[fam][b && i ? 3 : b ? 1 : i ? 2 : 0]]; };
      if (c.pn.on) {
        ctx.pnFont = await doc.embedFont(f(c.pn.family, c.pn.bold, false));
        var sel = c.pn.scope === 'some' ? parsePages(c.pn.list, total) : null;
        if (sel === null) { sel = []; for (var i = 1; i <= total; i++) sel.push(i); }
        sel = sel.filter(function (p) { return !(c.pn.skip && p === 1); }).sort(function (a, b) { return a - b; });
        var idx = {}; sel.forEach(function (p, k) { idx[p] = k; }); ctx.pnCount = sel.length;
        ctx.pnIndex = function (p) { return p in idx ? idx[p] : -1; };
      } else ctx.pnIndex = function () { return -1; };
      if (c.wm.on) {
        if (c.wm.kind === 'text' && c.wm.text.trim()) ctx.wmFont = await doc.embedFont(f(c.wm.family, c.wm.bold, c.wm.italic));
        if (c.wm.kind === 'image' && S.img) ctx.img = S.img.png ? await doc.embedPng(S.img.bytes) : await doc.embedJpg(S.img.bytes);
        var ws = c.wm.scope === 'some' ? parsePages(c.wm.list, total) : null, wset = {};
        if (ws) ws.forEach(function (p) { wset[p] = 1; });
        ctx.wmPages = function (p) { return !ws || !!wset[p]; };
      } else ctx.wmPages = function () { return false; };
      return ctx;
    }
    function checkText(c) {
      /* The built-in PDF fonts cover Western European letters only */
      var t = (c.pn.on ? c.pn.prefix + c.pn.suffix : '') + (c.wm.on && c.wm.kind === 'text' ? c.wm.text : '');
      var bad = t.match(/[^\x20-\x7e\xa0-\xff€‘’“”•–—…™ŒœŠšŸŽž]/u);
      return bad ? 'The PDF fonts cannot show “' + bad[0] + '”. Use Western European letters, without emoji.' : '';
    }
    function problems(c) {
      if (c.pn.on && c.pn.scope === 'some' && !(parsePages(c.pn.list, S.pages) || []).length) return 'Enter the pages to number, for example “2-10”.';
      if (c.wm.on && c.wm.scope === 'some' && !(parsePages(c.wm.list, S.pages) || []).length) return 'Enter the pages for the watermark, for example “1, 3-5”.';
      if (c.wm.on && c.wm.kind === 'image' && !S.img) return 'Choose a watermark image, or switch to a text watermark.';
      return checkText(c);
    }

    /* Live preview: a real one-page PDF of the current page */
    var pvT, curScale = 1;
    function changed(now) {
      labels();
      if (S.out) { S.out = null; $('#pnwDl').hidden = true; $('#pnwApply').hidden = false; }
      clearTimeout(pvT); pvT = setTimeout(preview, now === true ? 0 : 150);
    }
    async function preview() {
      if (!S.lib) return;
      var seq = ++S.seq, c = cfg(), err = problems(c);
      if (err) status(err, 1); else if ($('#pnwSt').classList.contains('err')) clearStatus();
      try {
        var L = S.L, one = await L.PDFDocument.create();
        var cp = await one.copyPages(S.lib, [S.page - 1]); one.addPage(cp[0]);
        if (!err) { var ctx = await context(one, L, c, S.pages); stamp(L, one.getPage(0), ctx, c, S.page, S.pages); }
        var bytes = await one.save({ addDefaultPage: false });
        if (seq !== S.seq) return;
        root.__pnwPreviewBytes = bytes.slice(0);   /* kept for checks: PDF.js takes over the original buffer */
        var pdf = await pdfjsLib.getDocument({ data: bytes }).promise, pg = await pdf.getPage(1);
        var v1 = pg.getViewport({ scale: 1 }), avail = Math.max(240, $('#pnwScroll').clientWidth - 24);
        var s = Math.min(avail / v1.width, 1.6) * S.zoom; curScale = s;
        $('#pnwZv').textContent = Math.round(s * 75) + '%';
        var dpr = Math.min(window.devicePixelRatio || 1, 3), px = s * dpr;
        if (v1.width * v1.height * px * px > 16e6) px = Math.sqrt(16e6 / (v1.width * v1.height));
        var vp = pg.getViewport({ scale: px }), off = document.createElement('canvas');
        off.width = Math.floor(vp.width); off.height = Math.floor(vp.height);
        await pg.render({ canvasContext: off.getContext('2d'), viewport: vp }).promise;
        pdf.destroy();
        if (seq !== S.seq) return;
        var cv = $('#pnwCanvas'), cw = Math.round(v1.width * s), ch = Math.round(v1.height * s);
        cv.width = off.width; cv.height = off.height; cv.getContext('2d').drawImage(off, 0, 0);
        cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
        $('#pnwStage').style.width = cw + 'px'; $('#pnwStage').style.height = ch + 'px';
      } catch (e) { if (seq === S.seq) status('The preview could not be made: ' + ((e && e.message) || e), 1); }
      nav();
    }
    function nav() {
      $('#pnwPage').value = S.page; $('#pnwPrev').disabled = S.page <= 1; $('#pnwNext').disabled = S.page >= S.pages;
      $$('.pnw-th').forEach(function (t) { t.classList.toggle('on', +t.dataset.n === S.page); t.setAttribute('aria-current', +t.dataset.n === S.page ? 'page' : 'false'); });
    }
    function go(n) { S.page = clamp(n | 0, 1, S.pages); nav(); changed(true); var t = $('.pnw-th[data-n="' + S.page + '"]'); if (t) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
    $('#pnwPrev').onclick = function () { go(S.page - 1); };
    $('#pnwNext').onclick = function () { go(S.page + 1); };
    $('#pnwPage').addEventListener('change', function (e) { e.stopPropagation(); go(+this.value || 1); });
    $('#pnwZin').onclick = function () { var z = ZOOMS.filter(function (x) { return x > S.zoom + 1e-6; })[0]; if (z) { S.zoom = z; changed(true); } };
    $('#pnwZout').onclick = function () { var z = ZOOMS.filter(function (x) { return x < S.zoom - 1e-6; }).pop(); if (z) { S.zoom = z; changed(true); } };
    $('#pnwFit').onclick = function () { S.zoom = 1; changed(true); };
    var rsT;
    function onResize() { if (!root.isConnected) { window.removeEventListener('resize', onResize); return; } clearTimeout(rsT); rsT = setTimeout(function () { if (S.lib) changed(true); }, 200); }
    window.addEventListener('resize', onResize);

    /* Thumbnails of the original pages, drawn when they scroll into view */
    function thumbs() {
      var box = $('#pnwThumbs'), doc = S.doc; S.thumbsFor = doc;
      box.innerHTML = Array.from({ length: S.pages }, function (_, i) { return '<button type="button" class="pnw-th" data-n="' + (i + 1) + '" aria-label="Page ' + (i + 1) + '"><canvas></canvas><span>' + (i + 1) + '</span></button>'; }).join('');
      var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); draw(e.target); } });
      }, { root: box, rootMargin: '200px' }) : null;
      $$('.pnw-th').forEach(function (b) { if (io) io.observe(b); else if (+b.dataset.n <= 30) draw(b); });
      async function draw(b) {
        try {
          var pg = await doc.getPage(+b.dataset.n); if (S.thumbsFor !== doc) return;
          var v = pg.getViewport({ scale: 1 }), k = 96 / Math.max(v.width, v.height), vp = pg.getViewport({ scale: k * Math.min(window.devicePixelRatio || 1, 2) });
          var cv = b.querySelector('canvas'); cv.width = vp.width; cv.height = vp.height; cv.style.width = v.width * k + 'px'; cv.style.height = v.height * k + 'px';
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        } catch (e) {}
      }
      nav();
    }
    $('#pnwThumbs').addEventListener('click', function (e) { var b = e.target.closest('.pnw-th'); if (b) go(+b.dataset.n); });

    /* ── Apply and download ───────────────────────────────── */
    async function build() {
      var c = cfg(), err = problems(c); if (err) throw new Error(err);
      if (!c.pn.on && !c.wm.on) throw new Error('Turn on page numbers or a watermark first.');
      var L = S.L, opts = { updateMetadata: false }; if (S.encrypted) opts.password = S.pw || '';
      var doc = await L.PDFDocument.load(S.bytes, opts), ctx = await context(doc, L, c, S.pages);
      doc.getPages().forEach(function (p, i) { stamp(L, p, ctx, c, i + 1, S.pages); });
      var re = S.encrypted && S.pw && $('#pnwReprotect').checked;
      if (re) doc.encrypt({ userPassword: S.pw, ownerPassword: S.pw });
      return { bytes: await doc.save(), pw: re ? S.pw : '', tag: c.pn.on && c.wm.on ? '-numbered-watermarked' : c.pn.on ? '-numbered' : '-watermarked' };
    }
    $('#pnwApply').onclick = async function () {
      var btn = this; btn.disabled = true; status('Applying to ' + S.pages + (S.pages === 1 ? ' page…' : ' pages…'));
      try {
        var r = await build();
        var chk = await pdfjsLib.getDocument({ data: r.bytes.slice(0), password: r.pw || undefined }).promise;
        if (chk.numPages !== S.pages) throw new Error('the page count changed');
        chk.destroy(); S.out = r;
        $('#pnwApply').hidden = true; $('#pnwDl').hidden = false;
        status('Done. Size ' + env.fmtBytes(S.file.size) + ' → ' + env.fmtBytes(r.bytes.length) + (r.pw ? '. Protected with the same password.' : '.') + ' The preview shows the result.');
      } catch (e) { status('The PDF could not be created: ' + ((e && e.message) || e), 1); }
      finally { btn.disabled = false; }
    };
    $('#pnwDl').onclick = function () { if (S.out) env.download(new Blob([S.out.bytes], { type: 'application/pdf' }), S.file.name.replace(/\.pdf$/i, '') + (S.out.tag || '-edited') + '.pdf'); };

    labels();
    root.__pnwApi = { build: build, cfg: cfg, state: S, go: go, geom: geom, toUser: toUser };
  };
})();
