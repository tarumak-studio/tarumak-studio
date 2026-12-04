/* invoice-engine.js \u2014 Tarumak Studio Invoice Generator (editor, preview, drafts, print, PDF).
 * Loaded on /invoice-generator only. Maths, layout and PDF writing live in
 * invoice-core.js; this file is the user interface around them.
 * Everything stays in the browser: invoices are never uploaded, drafts are
 * kept in this browser's IndexedDB, and the only network requests are for
 * fonts and the font library.
 */
(function () {
  'use strict';
  var FONTKIT_URL = 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js';
  var FONTKIT_SRI = 'sha384-2p6U+1mmqF10USehFeRiyG2ESG9FwIqN+jxULn5w9jjQIihSn9Pt13dVCn/Hawjn';
  var FONT_FILES = {
    sans: { R: '/fonts/NotoSans-Regular.ttf', B: '/fonts/NotoSans-Bold.ttf' },
    serif: { R: '/fonts/NotoSerif-Regular.ttf', B: '/fonts/NotoSerif-Bold.ttf' },
    AR: '/fonts/NotoSansArabic-Regular.ttf'
  };
  var MAX_IMG = 5 * 1024 * 1024;
  var PREF_KEY = 'tarumak-invoice-prefs';

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function getP(o, p) { return p.split('.').reduce(function (a, k) { return a == null ? a : a[k]; }, o); }
  function setP(o, p, v) { var k = p.split('.'), last = k.pop(); var t = k.reduce(function (a, x) { return a[x]; }, o); if (t) t[last] = v; }
  function b64ToBytes(b) { var s = atob(b), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function bytesToB64(u) { var s = '', CH = 0x8000; for (var i = 0; i < u.length; i += CH) s += String.fromCharCode.apply(null, u.subarray(i, i + CH)); return btoa(s); }

  var fontkitP = null;
  function loadFontkit() {
    if (window.fontkit) return Promise.resolve(window.fontkit);
    if (fontkitP) return fontkitP;
    fontkitP = new Promise(function (ok, no) {
      var s = document.createElement('script');
      s.src = FONTKIT_URL; s.integrity = FONTKIT_SRI; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer'; s.async = true;
      s.onload = function () { window.fontkit ? ok(window.fontkit) : no(new Error('fontkit')); };
      s.onerror = function () { fontkitP = null; no(new Error('fontkit')); };
      document.head.appendChild(s);
    });
    return fontkitP;
  }

  /* ---------------------------------------------------------- IndexedDB */
  var DB = (function () {
    var dbp = null;
    function open() {
      if (dbp) return dbp;
      dbp = new Promise(function (ok, no) {
        if (!window.indexedDB) return no(new Error('no idb'));
        var r = indexedDB.open('tarumak-invoices', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('invoices', { keyPath: 'id' }); };
        r.onsuccess = function () { ok(r.result); };
        r.onerror = function () { no(r.error); };
      });
      dbp.catch(function () { dbp = null; });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(function (db) {
        return new Promise(function (ok, no) {
          var t = db.transaction('invoices', mode), st = t.objectStore('invoices'), res;
          var r = fn(st); if (r) r.onsuccess = function () { res = r.result; };
          t.oncomplete = function () { ok(res); }; t.onerror = function () { no(t.error); }; t.onabort = function () { no(t.error); };
        });
      });
    }
    return {
      all: function () { return tx('readonly', function (s) { return s.getAll(); }); },
      put: function (rec) { return tx('readwrite', function (s) { return s.put(rec); }); },
      del: function (id) { return tx('readwrite', function (s) { return s.delete(id); }); }
    };
  })();

  window.TarumakInvoice = function (panel, env) {
    var K = env.core, PDFLib = env.PDFLib, toast = env.toast || function () {};
    var root, inv, calcR, saved = [], dirty = false, fk = null, fontsReady = false;
    var ffonts = { sans: null, serif: null }, fbytes = { sans: null, serif: null, AR: null }, arFont = null, arLoading = null;
    var measurers = {}, imgURLs = {}, lastOut = null, raf = 0;
    var prefs = loadPrefs();

    function loadPrefs() {
      var d = { prefix: 'INV-', pad: 4, next: 1, keepPay: true };
      try { var p = JSON.parse(localStorage.getItem(PREF_KEY) || '{}'); if (p && typeof p === 'object') { if (typeof p.prefix === 'string') d.prefix = K.clean(p.prefix, false, 20); if (p.pad >= 1 && p.pad <= 8) d.pad = p.pad | 0; if (p.next >= 1 && p.next < 1e9) d.next = p.next | 0; if (typeof p.keepPay === 'boolean') d.keepPay = p.keepPay; } } catch (e) {}
      return d;
    }
    function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch (e) {} }
    function seqOf(num) {
      num = String(num || ''); if (num.indexOf(prefs.prefix) !== 0) return 0;
      var rest = num.slice(prefs.prefix.length); return /^\d{1,9}$/.test(rest) ? parseInt(rest, 10) : 0;
    }
    /* The next number after every saved invoice (and, unless told otherwise, after the open one) */
    function nextNumber(skipOpen) {
      var n = prefs.next;
      saved.forEach(function (s) { if (!skipOpen || s.id !== inv.id) n = Math.max(n, seqOf(s.meta.number) + 1); });
      if (inv && !skipOpen) n = Math.max(n, seqOf(inv.meta.number) + 1);
      return prefs.prefix + String(n).padStart(prefs.pad, '0');
    }

    /* ------------------------------------------------------------ markup */
    function F(label, p, o) {
      o = o || {};
      var id = 'inv-' + p.replace(/\./g, '-'), ml = o.max || (o.type === 'textarea' ? 2000 : 200), ctl;
      var common = ' id="' + id + '" data-p="' + p + '"' + (o.ph ? ' placeholder="' + esc(o.ph) + '"' : '') + (o.ac ? ' autocomplete="' + o.ac + '"' : ' autocomplete="off"');
      if (o.type === 'textarea') ctl = '<textarea' + common + ' rows="' + (o.rows || 3) + '" maxlength="' + ml + '"></textarea>';
      else if (o.type === 'select') ctl = '<select' + common + '>' + o.options.map(function (x) { return '<option value="' + esc(x[0]) + '">' + esc(x[1]) + '</option>'; }).join('') + '</select>';
      else ctl = '<input' + common + ' type="' + (o.type || 'text') + '"' + (o.im ? ' inputmode="' + o.im + '"' : '') + ' maxlength="' + ml + '">';
      return '<div class="inv-f' + (o.cls ? ' ' + o.cls : '') + '" data-wrap="' + p + '"><label for="' + id + '">' + label + (o.opt ? ' <i>optional</i>' : '') + '</label>' + ctl + '<small class="inv-msg"></small></div>';
    }
    function CK(label, p, cls) { return '<label class="inv-ck' + (cls ? ' ' + cls : '') + '"><input type="checkbox" data-p="' + p + '"> <span>' + label + '</span></label>'; }
    function sec(id, n, title, body, open) { return '<details class="inv-sec" id="inv-sec-' + id + '"' + (open ? ' open' : '') + '><summary><span class="inv-n">' + n + '</span>' + title + '<span class="inv-sum" data-sum="' + id + '"></span></summary><div class="inv-body">' + body + '</div></details>'; }
    function imgCtl(key, label, note) {
      return '<div class="inv-img" data-img="' + key + '"><div class="inv-img-th" aria-hidden="true"></div><div class="inv-img-b"><b>' + label + '</b><span class="inv-img-s">' + (note || 'PNG, JPG or WebP, up to 5 MB') + '</span>' +
        '<div class="inv-img-a"><label class="btn btn-ghost inv-sm">Upload<input type="file" accept="image/png,image/jpeg,image/webp" data-up="' + key + '" hidden></label><button type="button" class="btn btn-ghost inv-sm" data-rm="' + key + '">Remove</button></div>' +
        (key !== 'logo' ? '<label class="inv-ck inv-mini"><input type="checkbox" data-wb="' + key + '" checked> <span>Make a white background transparent</span></label>' : '') + '</div></div>';
    }
    var stateOpts = [['', 'Select state']].concat(K.STATES.map(function (s) { return [s[0], s[0] + ' \u2013 ' + s[1]]; }));
    var curOpts = Object.keys(K.CURRENCIES).map(function (k) { var c = K.CURRENCIES[k]; return [k, k + ' (' + c.symbol + ') \u2013 ' + c.name]; }).concat([['CUSTOM', 'Other currency\u2026']]);

    function skeleton() {
      var biz = '<div class="inv-g2">' + F('Business name', 'seller.name', { ac: 'organization', ph: 'Your company or trading name' }) + F('Email', 'seller.email', { type: 'email', ac: 'email', ph: 'billing@yourcompany.com' }) + '</div>' +
        F('Address', 'seller.address', { type: 'textarea', rows: 3, max: 400, ph: 'Street, city, postcode, country' }) +
        '<div class="inv-g2">' + F('Phone', 'seller.phone', { type: 'tel', ac: 'tel', im: 'tel' }) + F('Website', 'seller.website', { ph: 'www.example.com' }) + '</div>' +
        '<div class="inv-g2">' + F('GSTIN', 'seller.gstin', { opt: 1, ph: '15 characters', max: 15 }) + F('State', 'seller.state', { type: 'select', options: stateOpts, cls: 'inv-gst-only' }) + '</div>' +
        '<div class="inv-g2">' + F('Tax registration label', 'seller.taxIdLabel', { opt: 1, ph: 'VAT no., ABN, EIN\u2026', max: 40 }) + F('Tax registration number', 'seller.taxId', { opt: 1, max: 60 }) + '</div>' +
        imgCtl('logo', 'Business logo', 'PNG, JPG or WebP, up to 5 MB. Transparent PNGs work best.');
      var client = '<div class="inv-g2">' + F('Customer name', 'client.name', { ph: 'Person to bill' }) + F('Company name', 'client.company', { opt: 1 }) + '</div>' +
        F('Billing address', 'client.address', { type: 'textarea', rows: 3, max: 400 }) +
        '<div class="inv-g2">' + F('Email', 'client.email', { type: 'email', opt: 1 }) + F('Phone', 'client.phone', { type: 'tel', opt: 1, im: 'tel' }) + '</div>' +
        '<div class="inv-g2">' + F('GSTIN', 'client.gstin', { opt: 1, max: 15 }) + F('State', 'client.state', { type: 'select', options: stateOpts, cls: 'inv-gst-only' }) + '</div>';
      var det = '<div class="inv-g2">' + F('Invoice number', 'meta.number', { max: 40 }) + '<div class="inv-f inv-numset"><label>Numbering</label><div class="inv-row">' +
        '<input type="text" id="inv-prefix" maxlength="20" aria-label="Number prefix" title="Prefix"><input type="number" id="inv-pad" min="1" max="8" aria-label="Digits" title="Digits"><button type="button" class="btn btn-ghost inv-sm" data-act="nextnum">Use next</button></div><small class="inv-msg inv-numhint"></small></div></div>' +
        '<div class="inv-g3">' + F('Issue date', 'meta.issueDate', { type: 'date' }) + F('Payment terms', 'meta.terms', { type: 'select', options: K.TERMS.map(function (t) { return [t[0], t[1]]; }) }) + F('Due date', 'meta.dueDate', { type: 'date' }) + '</div>' +
        '<div class="inv-g3">' + F('PO number', 'meta.po', { opt: 1, max: 60 }) + F('Currency', 'meta.currency', { type: 'select', options: curOpts }) + F('Show amounts as', 'meta.curDisplay', { type: 'select', options: [['symbol', 'Symbol (\u20b9, $, \u20ac)'], ['code', 'Code (INR, USD)']] }) + '</div>' +
        '<div class="inv-g4 inv-custom-cur">' + F('Code', 'meta.custom.code', { max: 3, ph: 'CHF' }) + F('Symbol', 'meta.custom.symbol', { max: 6, ph: 'Fr.' }) + F('Decimals', 'meta.custom.d', { type: 'select', options: [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']] }) + F('Unit name', 'meta.custom.major', { max: 30, ph: 'Swiss Francs' }) + '</div>' +
        '<div class="inv-g2">' + F('Document title', 'meta.title', { opt: 1, max: 40, ph: 'Invoice / Tax Invoice' }) + F('Status', 'meta.status', { type: 'select', options: [['auto', 'Automatic (from amount paid)'], ['unpaid', 'Unpaid'], ['partial', 'Partially paid'], ['paid', 'Paid'], ['overdue', 'Overdue'], ['draft', 'Draft']] }) + '</div>';
      var items = '<div class="inv-items"></div><div class="inv-row"><button type="button" class="btn btn-ghost inv-add" data-act="additem">+ Add item</button></div>';
      var taxdisc = F('Tax', 'tax.mode', { type: 'select', options: [['none', 'No tax'], ['simple', 'Sales tax / VAT (rate per item)'], ['gst', 'Indian GST (CGST + SGST or IGST)']] }) +
        '<div class="inv-simple-only">' + F('Tax name', 'tax.label', { max: 20, ph: 'VAT, Sales tax, GST\u2026' }) + '</div>' +
        '<div class="inv-gstbox inv-gst-only"><div class="inv-f" data-wrap="tax.gst.supply"><label>Supply type</label><div class="seg inv-seg" role="radiogroup">' +
        '<button type="button" data-supply="intra" role="radio">Intra-state: CGST + SGST</button><button type="button" data-supply="inter" role="radio">Inter-state: IGST</button></div><small class="inv-msg"></small></div>' +
        '<div class="inv-g2">' + F('Place of supply', 'tax.gst.pos', { type: 'select', options: stateOpts }) + F('State tax label', 'tax.gst.stLabel', { type: 'select', options: [['SGST', 'SGST'], ['UTGST', 'UTGST (Union Territory)']] }) + '</div>' +
        CK('Tax is payable on reverse charge', 'tax.gst.rc') +
        '<p class="inv-note">You choose the supply type, place of supply and rates; the generator does not decide which tax treatment applies. Check the GST rules and invoice requirements for your supply, or ask your tax adviser.</p></div>' +
        '<div class="inv-g2"><div class="inv-f" data-wrap="discount.value"><label for="inv-discount-value">Invoice discount <i>before tax</i></label><div class="inv-row"><input id="inv-discount-value" type="text" inputmode="decimal" data-p="discount.value" maxlength="20" placeholder="0"><select data-p="discount.type" aria-label="Discount type"><option value="%">%</option><option value="fixed">Amount</option></select></div><small class="inv-msg"></small></div>' +
        '<div class="inv-f" data-wrap="shipping.amount"><label for="inv-shipping-amount">Shipping</label><div class="inv-row"><input id="inv-shipping-amount" type="text" inputmode="decimal" data-p="shipping.amount" maxlength="20" placeholder="0"><span class="inv-taxsel" data-taxfor="shipping"></span></div><small class="inv-msg"></small></div></div>' +
        '<div class="inv-charges"></div><button type="button" class="btn btn-ghost inv-sm" data-act="addcharge">+ Additional charge</button>' +
        CK('Round the total to the nearest whole unit', 'roundOff') +
        '<div class="inv-break" aria-live="polite"></div>';
      var pay = '<div class="inv-g2">' + F('Amount paid', 'paid', { im: 'decimal', max: 20, ph: '0' }) + F('Payment method', 'payment.method', { opt: 1, ph: 'Bank transfer, UPI, card\u2026', max: 60 }) + '</div>' +
        '<div class="inv-g2">' + F('Bank name', 'payment.bank', { opt: 1, max: 80 }) + F('Account holder', 'payment.holder', { opt: 1, max: 80 }) + '</div>' +
        '<div class="inv-g2">' + F('Account number / IBAN', 'payment.account', { opt: 1, max: 40 }) + F('IFSC', 'payment.ifsc', { opt: 1, max: 11 }) + '</div>' +
        '<div class="inv-g2">' + F('SWIFT / BIC', 'payment.swift', { opt: 1, max: 11 }) + F('UPI ID', 'payment.upi', { opt: 1, max: 80, ph: 'name@bank' }) + '</div>' +
        F('Payment link', 'payment.link', { opt: 1, max: 300, ph: 'https://\u2026' }) +
        F('Payment instructions', 'payment.instructions', { type: 'textarea', rows: 2, max: 500, opt: 1 }) +
        CK('Show payment details on the invoice', 'show.payment') +
        '<label class="inv-ck"><input type="checkbox" id="inv-keeppay"> <span>Keep payment details in saved drafts on this device</span></label>' +
        '<p class="inv-note">Payment details appear only on the invoice preview, the printout and the PDF. They are never sent anywhere.</p>';
      var notes = F('Notes', 'notes', { type: 'textarea', rows: 2, opt: 1, ph: 'Thank you for your business!' }) +
        F('Terms & conditions', 'terms', { type: 'textarea', rows: 3, opt: 1 }) +
        F('Footer', 'footer', { opt: 1, max: 200, ph: 'Company registration, address or a short message' }) +
        F('Signature caption', 'signLabel', { max: 60 }) +
        '<div class="inv-g2">' + imgCtl('signature', 'Signature') + imgCtl('stamp', 'Company stamp') + '</div>';
      var tplCards = Object.keys(K.TEMPLATES).map(function (k) { return '<button type="button" class="inv-tpl" data-tpl="' + k + '" aria-pressed="false"><span class="inv-tpl-i inv-tpl-' + k + '"><i></i><i></i><i></i></span>' + esc(K.TEMPLATES[k].name) + '</button>'; }).join('');
      var design = '<div class="inv-tpls">' + tplCards + '</div>' +
        '<div class="inv-g3"><div class="inv-f"><label for="inv-c1">Primary colour</label><div class="color-field"><input type="color" id="inv-c1" data-p="design.primary"><span data-hex="primary"></span></div></div>' +
        '<div class="inv-f"><label for="inv-c2">Accent colour</label><div class="color-field"><input type="color" id="inv-c2" data-p="design.accent"><span data-hex="accent"></span></div></div>' +
        F('Typeface', 'design.font', { type: 'select', options: [['sans', 'Noto Sans'], ['serif', 'Noto Serif']] }) + '</div>' +
        '<button type="button" class="btn btn-ghost inv-sm" data-act="resetcol">Use template colours</button>' +
        '<fieldset class="inv-shows"><legend>Show on the invoice</legend>' +
        [['logo', 'Logo'], ['po', 'PO number'], ['due', 'Due date'], ['status', 'Status'], ['hsn', 'HSN/SAC column'], ['unit', 'Units'], ['disc', 'Discount column'], ['taxSummary', 'Tax summary'],
          ['words', 'Amount in words'], ['notes', 'Notes'], ['terms', 'Terms'], ['signature', 'Signature'], ['stamp', 'Stamp'], ['footer', 'Footer'], ['pageNumbers', 'Page numbers']]
          .map(function (x) { return CK(x[1], 'show.' + x[0]); }).join('') + '</fieldset>';
      var drafts = '<div class="inv-drafts"></div><div class="inv-row inv-wrap"><button type="button" class="btn btn-ghost inv-sm" data-act="export">Export backup</button><label class="btn btn-ghost inv-sm">Import backup<input type="file" accept="application/json,.json" id="inv-import" hidden></label></div>' +
        '<p class="inv-note">Drafts are saved in this browser on this device only (IndexedDB). They are not uploaded. Clearing your browsing data, private browsing, or another browser or device will not have them, so download the PDF or export a backup of anything you need to keep.</p>';

      root.innerHTML =
        '<div class="inv-docbar"><div class="inv-doc"><b class="inv-docname"></b><span class="inv-dirty" aria-live="polite"></span></div>' +
        '<div class="inv-row inv-wrap"><button type="button" class="btn btn-ghost inv-sm" data-act="new">New invoice</button><button type="button" class="btn btn-ghost inv-sm" data-act="dup">Duplicate</button><button type="button" class="btn btn-ghost inv-sm" data-act="clear">Clear form</button></div></div>' +
        '<div class="inv-layout"><div class="inv-editor">' +
        sec('seller', 1, 'Your business', biz, true) + sec('client', 2, 'Bill to', client, true) + sec('meta', 3, 'Invoice details', det, true) +
        sec('items', 4, 'Line items', items, true) + sec('tax', 5, 'Tax, discounts & charges', taxdisc, true) + sec('pay', 6, 'Payment', pay, false) +
        sec('notes', 7, 'Notes, terms & signature', notes, false) + sec('design', 8, 'Template & design', design, true) + sec('drafts', 9, 'Saved invoices', drafts, false) +
        '</div><div class="inv-view" aria-label="Invoice preview"><div class="inv-vbar"><button type="button" class="btn btn-ghost inv-sm inv-close" data-act="closepv">\u2190 Edit</button>' +
        '<select class="inv-tplsel" aria-label="Template">' + Object.keys(K.TEMPLATES).map(function (k) { return '<option value="' + k + '">' + esc(K.TEMPLATES[k].name) + '</option>'; }).join('') + '</select>' +
        '<span class="inv-sp"></span><button type="button" class="btn btn-ghost inv-sm" data-act="save">Save draft</button><button type="button" class="btn btn-ghost inv-sm" data-act="print">Print</button><button type="button" class="btn btn-primary inv-sm" data-act="pdf">Download PDF</button></div>' +
        '<div class="inv-alert" hidden></div><div class="inv-pages"><div class="status show">Loading fonts for the preview\u2026</div></div><div class="inv-pinfo"></div></div></div>' +
        '<div class="inv-mbar"><button type="button" class="btn btn-ghost" data-act="openpv">Preview</button><button type="button" class="btn btn-ghost" data-act="save">Save</button><button type="button" class="btn btn-primary" data-act="pdf">Download PDF</button></div>' +
        '<div class="inv-confirm" hidden role="dialog" aria-modal="false"></div>';
    }

    /* ------------------------------------------------------------ fill */
    function fill(scope) {
      (scope || root).querySelectorAll('[data-p]').forEach(function (el) {
        var v = getP(inv, el.dataset.p);
        if (el.type === 'checkbox') el.checked = !!v;
        else if (el.type === 'color') el.value = K.validHex(v) ? v : '#000000';
        else if (document.activeElement !== el || el.value !== String(v == null ? '' : v)) el.value = v == null ? '' : v;
      });
      q('#inv-prefix').value = prefs.prefix; q('#inv-pad').value = prefs.pad; q('#inv-keeppay').checked = prefs.keepPay;
      syncControls();
    }
    function q(s) { return root.querySelector(s); }
    function qa(s) { return root.querySelectorAll(s); }

    function taxControl(p, val) {
      if (inv.tax.mode === 'gst') return '<select data-p="' + p + '" aria-label="GST rate"><option value="">GST %</option>' + K.GST_RATES.map(function (r) { return '<option value="' + r + '"' + (r === String(val) ? ' selected' : '') + '>' + r + '%</option>'; }).join('') + '</select>';
      if (inv.tax.mode === 'simple') return '<input type="text" inputmode="decimal" data-p="' + p + '" maxlength="8" placeholder="Tax %" aria-label="Tax rate in percent">';
      return '';
    }
    function renderItems() {
      var cur = K.currencyOf(inv.meta), h = '';
      inv.items.forEach(function (it, i) {
        var p = 'items.' + i + '.', n = inv.items.length;
        h += '<div class="inv-item" data-i="' + i + '"><div class="inv-item-h"><b>Item ' + (i + 1) + '</b><span class="inv-lt" data-lt="' + i + '"></span>' +
          '<span class="inv-item-a"><button type="button" data-act="up" data-i="' + i + '"' + (i ? '' : ' disabled') + ' aria-label="Move item ' + (i + 1) + ' up" title="Move up">\u2191</button>' +
          '<button type="button" data-act="down" data-i="' + i + '"' + (i < n - 1 ? '' : ' disabled') + ' aria-label="Move item ' + (i + 1) + ' down" title="Move down">\u2193</button>' +
          '<button type="button" data-act="dupitem" data-i="' + i + '" aria-label="Duplicate item ' + (i + 1) + '" title="Duplicate">\u29c9</button>' +
          '<button type="button" data-act="delitem" data-i="' + i + '" aria-label="Delete item ' + (i + 1) + '" title="Delete">\u2715</button></span></div>' +
          '<div class="inv-g-item">' + F('Product or service', p + 'name', { cls: 'inv-span2', max: 120 }) + F('HSN/SAC', p + 'hsn', { max: 8, im: 'numeric', opt: inv.tax.mode !== 'gst' }) + '</div>' +
          F('Description', p + 'desc', { type: 'textarea', rows: 2, max: 600, opt: 1 }) +
          '<div class="inv-g-num">' + F('Quantity', p + 'qty', { im: 'decimal', max: 16 }) + F('Unit', p + 'unit', { max: 12, ph: 'hrs, pcs' }) + F('Rate (' + esc(cur.symbol || cur.code) + ')', p + 'rate', { im: 'decimal', max: 20 }) + '</div>' +
          '<div class="inv-g-num"><div class="inv-f inv-disc" data-wrap="' + p + 'disc"><label>Discount</label><div class="inv-row"><input type="text" inputmode="decimal" data-p="' + p + 'disc" maxlength="20" placeholder="0" aria-label="Discount for item ' + (i + 1) + '"><select data-p="' + p + 'discType" aria-label="Discount type"><option value="%">%</option><option value="fixed">' + esc(cur.symbol || cur.code) + '</option></select></div><small class="inv-msg"></small></div>' +
          (inv.tax.mode !== 'none' ? '<div class="inv-f" data-wrap="' + p + 'tax"><label>' + (inv.tax.mode === 'gst' ? 'GST rate' : 'Tax rate %') + '</label>' + taxControl(p + 'tax', it.tax) + '<small class="inv-msg"></small></div>' : '') + '</div></div>';
      });
      q('.inv-items').innerHTML = h;
      fill(q('.inv-items'));
    }
    function renderCharges() {
      var h = '';
      inv.charges.forEach(function (c, i) {
        var p = 'charges.' + i + '.';
        h += '<div class="inv-charge"><div class="inv-f" data-wrap="' + p + 'label"><label>Charge</label><input type="text" data-p="' + p + 'label" maxlength="60" placeholder="e.g. Packaging"><small class="inv-msg"></small></div>' +
          '<div class="inv-f" data-wrap="' + p + 'amount"><label>Amount</label><input type="text" inputmode="decimal" data-p="' + p + 'amount" maxlength="20" placeholder="0"><small class="inv-msg"></small></div>' +
          (inv.tax.mode !== 'none' ? '<div class="inv-f" data-wrap="' + p + 'tax"><label>Tax</label>' + taxControl(p + 'tax', c.tax) + '<small class="inv-msg"></small></div>' : '') +
          '<button type="button" class="inv-x" data-act="delcharge" data-i="' + i + '" aria-label="Remove charge">\u2715</button></div>';
      });
      q('.inv-charges').innerHTML = h;
      var sp = q('[data-taxfor="shipping"]'); sp.innerHTML = taxControl('shipping.tax', inv.shipping.tax);
      fill(q('.inv-charges')); fill(sp.parentNode);
    }
    function syncControls() {
      var gst = inv.tax.mode === 'gst';
      root.classList.toggle('inv-gst', gst); root.classList.toggle('inv-taxsimple', inv.tax.mode === 'simple');
      root.classList.toggle('inv-custom', inv.meta.currency === 'CUSTOM');
      qa('[data-supply]').forEach(function (b) { var on = b.dataset.supply === inv.tax.gst.supply; b.classList.toggle('active', on); b.setAttribute('aria-checked', on); });
      qa('.inv-tpl').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.tpl === inv.design.template); });
      q('.inv-tplsel').value = inv.design.template;
      q('[data-hex="primary"]').textContent = inv.design.primary; q('[data-hex="accent"]').textContent = inv.design.accent;
      ['logo', 'signature', 'stamp'].forEach(function (k) {
        var im = inv.images[k], box = q('[data-img="' + k + '"]'), th = box.querySelector('.inv-img-th');
        th.style.backgroundImage = im ? 'url("' + imgURL(k) + '")' : '';
        th.classList.toggle('on', !!im); box.querySelector('[data-rm]').disabled = !im;
        box.querySelector('.inv-img-s').textContent = im ? im.w + ' \u00d7 ' + im.h + ' px, ' + (im.mime === 'image/png' ? 'PNG' : 'JPG') : (k === 'logo' ? 'PNG, JPG or WebP, up to 5 MB. Transparent PNGs work best.' : 'PNG, JPG or WebP, up to 5 MB');
      });
    }
    function imgURL(k) {
      var im = inv.images[k]; if (!im) return '';
      var sig = im.b64.length + ':' + im.b64.slice(0, 64) + im.b64.slice(-64);
      if (imgURLs[k] && imgURLs[k].sig === sig) return imgURLs[k].url;
      if (imgURLs[k]) URL.revokeObjectURL(imgURLs[k].url);
      var url = URL.createObjectURL(new Blob([b64ToBytes(im.b64)], { type: im.mime }));
      imgURLs[k] = { sig: sig, url: url }; return url;
    }

    /* ---------------------------------------------------------- update */
    function schedule() { if (raf) return; raf = requestAnimationFrame(function () { raf = 0; update(); }); }
    function measurer() {
      var fam = inv.design.font === 'serif' && ffonts.serif ? 'serif' : 'sans';
      if (!measurers[fam]) measurers[fam] = K.Measurer({ R: ffonts[fam].R, B: ffonts[fam].B, get AR() { return arFont; } });
      return { M: measurers[fam], fam: fam };
    }
    function allText() {
      var s = [inv.seller.name, inv.seller.address, inv.client.name, inv.client.company, inv.client.address, inv.notes, inv.terms, inv.footer, inv.meta.title, inv.meta.custom.symbol];
      inv.items.forEach(function (it) { s.push(it.name, it.desc, it.unit); });
      Object.keys(inv.payment).forEach(function (k) { s.push(inv.payment[k]); });
      return s.join('\n');
    }
    function needAR() { var c = K.currencyOf(inv.meta); return (c.code === 'AED' && inv.meta.curDisplay !== 'code') || /[\u0600-\u06ff]/.test(allText()); }
    function ensureAR() {
      if (arFont || arLoading) return;
      arLoading = fetch(FONT_FILES.AR).then(function (r) { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }).then(function (buf) {
        fbytes.AR = buf; arFont = fk.create(new Uint8Array(buf));
        var ff = new FontFace('TSInv-AR', buf); document.fonts.add(ff); return ff.load();
      }).then(function () { measurers = {}; schedule(); }).catch(function () { arLoading = null; toast('The Arabic font could not be loaded, so the dirham sign shows as ?. Choose "Code" to show AED.', 'err'); });
    }
    function ensureSerif() {
      if (ffonts.serif || ensureSerif.p) return ensureSerif.p;
      ensureSerif.p = loadFamily('serif').then(function () { measurers = {}; schedule(); }).catch(function () { ensureSerif.p = null; toast('The serif font could not be loaded. Using Noto Sans.', 'err'); });
      return ensureSerif.p;
    }
    function loadFamily(fam) {
      var files = FONT_FILES[fam];
      return Promise.all([files.R, files.B].map(function (u) { return fetch(u).then(function (r) { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); }); })).then(function (bufs) {
        fbytes[fam] = { R: bufs[0], B: bufs[1] };
        ffonts[fam] = { R: fk.create(new Uint8Array(bufs[0])), B: fk.create(new Uint8Array(bufs[1])) };
        var a = new FontFace('TSInv-' + fam + '-R', bufs[0]), b = new FontFace('TSInv-' + fam + '-B', bufs[1]);
        document.fonts.add(a); document.fonts.add(b);
        return Promise.all([a.load(), b.load()]);
      });
    }

    function update() {
      if (!fontsReady) return;
      if (inv.design.font === 'serif' && !ffonts.serif) ensureSerif();
      if (needAR()) ensureAR();
      calcR = K.calc(inv);
      var warns = K.check(inv, calcR).concat(calcR.warnings);
      var mm = measurer();
      lastOut = K.layout(inv, calcR, mm.M);
      drawPreview(lastOut, mm.fam);
      showMessages(calcR.errors, warns);
      lineTotals(); breakdown(); summaries();
      var miss = mm.M.missing(allText());
      var al = q('.inv-alert'), msgs = [];
      if (calcR.errors.length) msgs.push('<b>' + calcR.errors.length + (calcR.errors.length === 1 ? ' field needs' : ' fields need') + ' fixing</b> before you print or download (marked in red).');
      if (miss.length) msgs.push('These characters are not in the invoice font and will print as \u201c?\u201d: ' + esc(miss.slice(0, 12).join(' ')) + '. The font covers Latin, Greek and Cyrillic letters.');
      al.hidden = !msgs.length; al.innerHTML = msgs.join('<br>');
      q('.inv-pinfo').textContent = lastOut.pages.length + (lastOut.pages.length === 1 ? ' page' : ' pages') + ' \u00b7 A4 \u00b7 ' + K.TEMPLATES[lastOut.template].name;
      q('.inv-docname').textContent = (inv.meta.number || 'Untitled invoice') + (inv.client.name || inv.client.company ? ' \u00b7 ' + (inv.client.company || inv.client.name) : '');
    }
    function setDirty(v) { dirty = v; q('.inv-dirty').textContent = v ? 'Unsaved changes' : (inv.created ? 'Saved on this device' : ''); q('.inv-dirty').classList.toggle('on', v); }

    function drawPreview(out, fam) {
      var h = '';
      out.pages.forEach(function (p, pi) {
        var s = '<svg class="inv-page" viewBox="0 0 ' + out.W + ' ' + out.H + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Invoice page ' + (pi + 1) + ' of ' + out.pages.length + '"><rect width="100%" height="100%" fill="#fff"/>';
        p.ops.forEach(function (o) {
          if (o.t === 'text') {
            var ff = o.f === 'AR' ? 'TSInv-AR' : 'TSInv-' + fam + '-' + o.f;
            s += '<text x="' + o.x.toFixed(2) + '" y="' + o.y.toFixed(2) + '" font-size="' + o.size.toFixed(2) + '" font-family="' + ff + '" fill="' + o.c + '"' + (o.w > 0.5 ? ' textLength="' + o.w.toFixed(2) + '" lengthAdjust="spacingAndGlyphs"' : '') + '>' + esc(o.s) + '</text>';
          } else if (o.t === 'rect') {
            s += '<rect x="' + o.x.toFixed(2) + '" y="' + o.y.toFixed(2) + '" width="' + o.w.toFixed(2) + '" height="' + o.h.toFixed(2) + '"' + (o.r ? ' rx="' + o.r + '"' : '') + ' fill="' + (o.fill || 'none') + '"' + (o.stroke ? ' stroke="' + o.stroke + '" stroke-width="' + o.lw + '"' : '') + '/>';
          } else if (o.t === 'line') {
            s += '<line x1="' + o.x1.toFixed(2) + '" y1="' + o.y1.toFixed(2) + '" x2="' + o.x2.toFixed(2) + '" y2="' + o.y2.toFixed(2) + '" stroke="' + o.c + '" stroke-width="' + o.lw + '"/>';
          } else if (o.t === 'circle') {
            s += '<circle cx="' + o.cx + '" cy="' + o.cy + '" r="' + o.r + '" fill="' + o.fill + '"/>';
          } else if (o.t === 'img') {
            var u = imgURL(o.k); if (u) s += '<image href="' + u + '" x="' + o.x.toFixed(2) + '" y="' + o.y.toFixed(2) + '" width="' + o.w.toFixed(2) + '" height="' + o.h.toFixed(2) + '" preserveAspectRatio="none"/>';
          }
        });
        h += s + '</svg>';
      });
      q('.inv-pages').innerHTML = h;
    }
    function showMessages(errs, warns) {
      qa('[data-wrap]').forEach(function (w) { w.classList.remove('inv-bad', 'inv-warn'); var m = w.querySelector('.inv-msg'); if (m) m.textContent = ''; });
      function put(list, cls) {
        list.forEach(function (e) {
          var w = root.querySelector('[data-wrap="' + e.path + '"]'); if (!w) return;
          if (cls === 'inv-warn' && w.classList.contains('inv-bad')) return;
          w.classList.add(cls); var m = w.querySelector('.inv-msg'); if (m && !m.textContent) m.textContent = e.msg;
        });
      }
      put(errs, 'inv-bad'); put(warns, 'inv-warn');
      var used = saved.filter(function (s) { return s.id !== inv.id && s.meta.number && s.meta.number === inv.meta.number; })[0];
      var nw = root.querySelector('[data-wrap="meta.number"]');
      if (used) { nw.classList.add('inv-warn'); nw.querySelector('.inv-msg').textContent = 'Already used by a saved invoice' + (used.client.name || used.client.company ? ' for ' + (used.client.company || used.client.name) : '') + '.'; }
      q('.inv-numhint').textContent = 'Next free number: ' + nextNumber(true);
    }
    function mny(v) { return K.money(v, calcR.cur, inv.meta.curDisplay); }
    function lineTotals() {
      calcR.lines.forEach(function (L) {
        var el = root.querySelector('[data-lt="' + L.i + '"]'); if (!el) return;
        el.textContent = mny(L.net) + (L.tx && L.tx.t ? ' + ' + mny(L.tx.t) + ' tax' : '');
      });
    }
    function breakdown() {
      var rows = K.summaryRows(inv, calcR).map(function (r) {
        var v = r[1] < 0n ? '\u2212' + mny(-r[1]) : (r[3] ? '+' : '') + mny(r[1]);
        return '<div class="inv-br' + (r[2] ? ' inv-br-' + r[2] : '') + '"><span>' + esc(r[0]) + '</span><span>' + esc(v) + '</span></div>';
      });
      rows.push('<div class="inv-br inv-br-total"><span>' + (calcR.rc ? 'Total (excl. GST)' : 'Total') + '</span><span>' + esc(mny(calcR.grand)) + '</span></div>');
      if (calcR.paid) rows.push('<div class="inv-br"><span>Amount paid</span><span>\u2212' + esc(mny(calcR.paid)) + '</span></div>');
      rows.push('<div class="inv-br inv-br-due"><span>Balance due</span><span>' + esc(mny(calcR.balance)) + '</span></div>');
      if (inv.show.words) rows.push('<p class="inv-words">' + esc(K.amountInWords(calcR.grand, calcR.cur)) + '</p>');
      q('.inv-break').innerHTML = '<h4>Calculation</h4>' + rows.join('') +
        '<p class="inv-note">Order: quantity \u00d7 rate, item discounts, then the invoice discount (shared across items in proportion to their amounts), then charges, then tax on each line, rounded per line to the currency\u2019s smallest unit.</p>';
    }
    function summaries() {
      var s = {
        seller: inv.seller.name, client: inv.client.company || inv.client.name, meta: inv.meta.number,
        items: inv.items.length + (inv.items.length === 1 ? ' item' : ' items'), tax: calcR ? mny(calcR.grand) : '',
        pay: calcR ? ({ paid: 'Paid', partial: 'Partially paid', unpaid: 'Unpaid', overdue: 'Overdue', draft: 'Draft' })[calcR.status] : '',
        design: K.TEMPLATES[inv.design.template].name, drafts: saved.length ? saved.length + ' saved' : ''
      };
      qa('[data-sum]').forEach(function (el) { el.textContent = s[el.dataset.sum] || ''; });
    }

    /* ----------------------------------------------------------- events */
    function onInput(e) {
      var t = e.target;
      if (t.id === 'inv-prefix' || t.id === 'inv-pad') {
        prefs.prefix = K.clean(q('#inv-prefix').value, false, 20); prefs.pad = Math.max(1, Math.min(8, parseInt(q('#inv-pad').value, 10) || 4)); savePrefs(); schedule(); return;
      }
      if (t.id === 'inv-keeppay') { prefs.keepPay = t.checked; savePrefs(); return; }
      var p = t.dataset.p; if (!p) return;
      var v;
      if (t.type === 'checkbox') v = t.checked;
      else if (t.type === 'color') v = K.validHex(t.value) ? t.value : '#000000';
      else { v = K.clean(t.value, t.tagName === 'TEXTAREA', parseInt(t.getAttribute('maxlength'), 10) || 200); if (v !== t.value && e.type === 'change') t.value = v; }
      setP(inv, p, v);
      hooks(p, e.type);
      setDirty(true); schedule();
    }
    function hooks(p, type) {
      var m = inv.meta;
      if (p === 'meta.terms' || p === 'meta.issueDate') {
        var t = K.TERMS.filter(function (x) { return x[0] === m.terms; })[0];
        if (t && t[2] != null && m.issueDate) { m.dueDate = K.addDays(m.issueDate, t[2]); q('#inv-meta-dueDate').value = m.dueDate; }
      }
      if (p === 'meta.dueDate') {
        var match = K.TERMS.filter(function (x) { return x[2] != null && K.addDays(m.issueDate, x[2]) === m.dueDate; })[0];
        m.terms = match ? match[0] : 'custom'; q('#inv-meta-terms').value = m.terms;
      }
      if (p === 'meta.currency' || p === 'tax.mode' || (p === 'meta.custom.symbol' && type === 'change')) {
        if (p === 'tax.mode' && inv.tax.mode === 'gst') {
          inv.items.forEach(function (it) { if (K.GST_RATES.indexOf(String(it.tax)) < 0) it.tax = ''; });
          if (K.GST_RATES.indexOf(String(inv.shipping.tax)) < 0) inv.shipping.tax = '0';
          inv.charges.forEach(function (c) { if (K.GST_RATES.indexOf(String(c.tax)) < 0) c.tax = '0'; });
        }
        renderItems(); renderCharges(); syncControls();
      }
      if (p === 'design.primary' || p === 'design.accent') { inv.design.custom = true; syncControls(); }
      if (p === 'design.font' && inv.design.font === 'serif') ensureSerif();
      if ((p === 'seller.gstin' || p === 'client.gstin') && type === 'change') {
        var who = p.split('.')[0], g = K.gstinCheck(inv[who].gstin);
        if (g.ok && !inv[who].state) { inv[who].state = g.state; q('#inv-' + who + '-state').value = g.state; }
      }
      if (p.indexOf('show.') === 0 || p === 'meta.status') syncControls();
    }
    function setTemplate(t) {
      if (!K.TEMPLATES[t]) return;
      inv.design.template = t;
      if (!inv.design.custom) { inv.design.primary = K.TEMPLATES[t].primary; inv.design.accent = K.TEMPLATES[t].accent; q('#inv-c1').value = inv.design.primary; q('#inv-c2').value = inv.design.accent; }
      syncControls(); setDirty(true); schedule();
    }
    function onClick(e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b.dataset.tpl) return setTemplate(b.dataset.tpl);
      if (b.dataset.supply) { inv.tax.gst.supply = b.dataset.supply; syncControls(); setDirty(true); schedule(); return; }
      if (b.dataset.rm) { inv.images[b.dataset.rm] = null; syncControls(); setDirty(true); schedule(); return; }
      var a = b.dataset.act, i = parseInt(b.dataset.i, 10); if (!a) return;
      var items = inv.items;
      switch (a) {
        case 'additem': items.push(K.newItem()); if (inv.tax.mode === 'gst' && items.length > 1) items[items.length - 1].tax = items[items.length - 2].tax; renderItems(); focusItem(items.length - 1); break;
        case 'delitem': if (items.length === 1) { items[0] = K.newItem(); } else items.splice(i, 1); renderItems(); break;
        case 'dupitem': var cp = clone(items[i]); cp.id = K.uid(); items.splice(i + 1, 0, cp); renderItems(); focusItem(i + 1); break;
        case 'up': if (i > 0) { items.splice(i - 1, 0, items.splice(i, 1)[0]); renderItems(); focusAct('up', i - 1); } break;
        case 'down': if (i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); renderItems(); focusAct('down', i + 1); } break;
        case 'addcharge': inv.charges.push({ id: K.uid(), label: '', amount: '', tax: inv.tax.mode === 'gst' ? '0' : '' }); renderCharges(); var ins = qa('.inv-charge input'); if (ins.length) ins[ins.length - 2].focus(); break;
        case 'delcharge': inv.charges.splice(i, 1); renderCharges(); break;
        case 'resetcol': inv.design.custom = false; setTemplate(inv.design.template); return;
        case 'nextnum': inv.meta.number = nextNumber(true); q('#inv-meta-number').value = inv.meta.number; break;
        case 'new': return guard(function () { startNew(inv); renderSaved(); toast('New invoice ' + inv.meta.number + ' started with your business details', 'ok'); });
        case 'dup': return duplicate();
        case 'clear': return ask('Clear every field of this invoice? Saved drafts are not affected.', [['Clear form', function () { startNew(null); setDirty(false); renderSaved(); }], ['Cancel']]);
        case 'save': return saveDraft();
        case 'print': return doPrint();
        case 'pdf': return doPdf(b);
        case 'openpv': root.classList.add('inv-pv'); document.body.classList.add('inv-noscroll'); q('.inv-close').focus(); return;
        case 'closepv': root.classList.remove('inv-pv'); document.body.classList.remove('inv-noscroll'); return;
        case 'export': return exportAll();
        case 'open': return guard(function () { openSaved(b.dataset.id); });
        case 'copy': return guard(function () { var s = saved.filter(function (x) { return x.id === b.dataset.id; })[0]; if (s) { load(clone(s)); duplicate(); } });
        case 'delsaved': return delSaved(b.dataset.id);
        default: return;
      }
      setDirty(true); schedule();
    }
    function focusItem(i) { var el = root.querySelector('[data-p="items.' + i + '.name"]'); if (el) el.focus({ preventScroll: window.innerWidth <= 960 }); }
    function focusAct(a, i) { var el = root.querySelector('[data-act="' + a + '"][data-i="' + i + '"]'); if (el && !el.disabled) el.focus(); else focusItem(i); }

    /* inline confirm bar (no blocking dialogs) */
    function ask(msg, btns) {
      var box = q('.inv-confirm');
      box.innerHTML = '<p>' + esc(msg) + '</p><div class="inv-row inv-wrap">' + btns.map(function (b, i) { return '<button type="button" class="btn inv-sm' + (i === 0 ? ' btn-primary' : ' btn-ghost') + '" data-ci="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div>';
      box.hidden = false;
      box.querySelectorAll('[data-ci]').forEach(function (el) { el.onclick = function () { box.hidden = true; var f = btns[+el.dataset.ci][1]; if (f) f(); }; });
      box.querySelector('[data-ci]').focus();
    }
    function guard(fn) { if (!dirty) return fn(); ask('This invoice has unsaved changes.', [['Save and continue', function () { saveDraft().then(function (ok) { if (ok) fn(); }); }], ['Discard changes', fn], ['Cancel']]); }

    /* ---------------------------------------------------------- invoices */
    function load(v) {
      inv = normalise(v);
      renderItems(); renderCharges(); fill(); setDirty(false); schedule();
    }
    function normalise(v) {
      var b = K.blank(today());
      function merge(dst, src) {
        Object.keys(dst).forEach(function (k) {
          if (!src || !(k in src)) return;
          var d = dst[k], s = src[k];
          if (d && typeof d === 'object' && !Array.isArray(d)) { if (s && typeof s === 'object' && !Array.isArray(s)) merge(d, s); }
          else if (typeof d === 'boolean') dst[k] = !!s;
          else if (typeof d === 'number') dst[k] = typeof s === 'number' && isFinite(s) ? s : d;
          else if (typeof d === 'string') dst[k] = K.clean(s, /address|notes|terms|desc|instructions/.test(k), k === 'b64' ? 1e8 : 2000);
          else if (d === null && k !== 'logo' && k !== 'signature' && k !== 'stamp') dst[k] = s;
        });
      }
      var imgs = v && v.images; merge(b, v || {});
      b.id = v && typeof v.id === 'string' ? v.id.slice(0, 64) : b.id;
      b.items = (Array.isArray(v && v.items) && v.items.length ? v.items : [K.newItem()]).slice(0, 500).map(function (it) { var n = K.newItem(); merge(n, it); return n; });
      b.charges = (Array.isArray(v && v.charges) ? v.charges : []).slice(0, 20).map(function (c) { return { id: K.uid(), label: K.clean(c.label, false, 60), amount: K.clean(c.amount, false, 20), tax: K.clean(c.tax, false, 8) }; });
      ['logo', 'signature', 'stamp'].forEach(function (k) {
        var im = imgs && imgs[k];
        b.images[k] = im && (im.mime === 'image/png' || im.mime === 'image/jpeg') && typeof im.b64 === 'string' && /^[A-Za-z0-9+/=]+$/.test(im.b64) && im.w > 0 && im.h > 0 ? { mime: im.mime, b64: im.b64, w: +im.w, h: +im.h } : null;
      });
      if (!K.TEMPLATES[b.design.template]) b.design.template = 'minimal';
      if (['none', 'simple', 'gst'].indexOf(b.tax.mode) < 0) b.tax.mode = 'none';
      if (!K.CURRENCIES[b.meta.currency] && b.meta.currency !== 'CUSTOM') b.meta.currency = 'INR';
      return b;
    }
    /* A new invoice; with a source, it keeps that invoice's business, payment and design details */
    function startNew(src) {
      var v = K.blank(today());
      if (src) {
        v.seller = clone(src.seller); v.images = clone(src.images); v.payment = clone(src.payment); v.design = clone(src.design); v.show = clone(src.show);
        v.terms = src.terms; v.footer = src.footer; v.signLabel = src.signLabel;
        ['currency', 'curDisplay', 'custom', 'terms'].forEach(function (k) { v.meta[k] = clone(src.meta[k]); });
        v.tax = clone(src.tax); v.tax.gst.pos = ''; v.tax.gst.rc = false;
      }
      inv = v; v.meta.number = nextNumber();
      var t = K.TERMS.filter(function (x) { return x[0] === v.meta.terms; })[0]; if (t && t[2] != null) v.meta.dueDate = K.addDays(v.meta.issueDate, t[2]);
      load(v);
    }
    function duplicate() {
      var v = clone(inv), num = nextNumber(); /* after the source's own number */
      v.id = K.uid(); v.created = 0; v.updated = 0; v.meta.number = num;
      v.meta.issueDate = today(); v.meta.status = 'auto'; v.paid = '';
      var t = K.TERMS.filter(function (x) { return x[0] === v.meta.terms; })[0]; if (t && t[2] != null) v.meta.dueDate = K.addDays(v.meta.issueDate, t[2]);
      load(v); setDirty(true); renderSaved();
      toast('Copied as ' + num + '. It is not saved yet.', 'ok');
    }
    function refreshSaved() {
      return DB.all().then(function (list) {
        saved = (list || []).map(normalise).sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); });
        renderSaved();
      }).catch(function () { saved = []; renderSaved(true); });
    }
    function renderSaved(failed) {
      var box = q('.inv-drafts');
      if (failed) { box.innerHTML = '<p class="inv-note">This browser is not letting the page store drafts (private browsing can do this). Download the PDF or export a backup to keep your work.</p>'; return; }
      if (!saved.length) { box.innerHTML = '<p class="inv-empty">No saved invoices yet. Use Save draft to keep this invoice on this device.</p>'; summaries(); return; }
      box.innerHTML = saved.map(function (s) {
        var c = K.calc(s), st = ({ paid: 'Paid', partial: 'Partially paid', unpaid: 'Unpaid', overdue: 'Overdue', draft: 'Draft' })[c.status];
        return '<div class="inv-saved' + (s.id === inv.id ? ' on' : '') + '"><div><b>' + esc(s.meta.number || 'Untitled') + '</b> <span>' + esc(s.client.company || s.client.name || 'No client') + '</span><small>' + esc(K.money(c.grand, c.cur, s.meta.curDisplay)) + ' \u00b7 ' + st + ' \u00b7 saved ' + esc(new Date(s.updated).toLocaleString()) + '</small></div>' +
          '<div class="inv-row"><button type="button" class="btn btn-ghost inv-sm" data-act="open" data-id="' + esc(s.id) + '">Open</button><button type="button" class="btn btn-ghost inv-sm" data-act="copy" data-id="' + esc(s.id) + '">Duplicate</button><button type="button" class="btn btn-ghost inv-sm" data-act="delsaved" data-id="' + esc(s.id) + '" aria-label="Delete ' + esc(s.meta.number) + '">Delete</button></div></div>';
      }).join('');
      summaries();
    }
    function record() {
      var r = clone(inv); r.updated = Date.now(); r.created = inv.created || r.updated;
      if (!prefs.keepPay) r.payment = K.blank().payment;
      return r;
    }
    function saveDraft(force) {
      var num = String(inv.meta.number || '').trim();
      var clash = saved.filter(function (s) { return s.id !== inv.id && s.meta.number === num && num; })[0];
      if (clash && !force) {
        return new Promise(function (res) {
          var nn = nextNumber();
          ask(num + ' is already the number of a saved invoice' + (clash.client.name || clash.client.company ? ' for ' + (clash.client.company || clash.client.name) : '') + '. Two invoices should not share a number.',
            [['Use ' + nn + ' and save', function () { inv.meta.number = nn; q('#inv-meta-number').value = nn; saveDraft(true).then(res); }], ['Save with the same number', function () { saveDraft(true).then(res); }], ['Cancel', function () { res(false); }]]);
        });
      }
      var r = record();
      return DB.put(r).then(function () {
        inv.created = r.created; inv.updated = r.updated;
        var s = seqOf(num); if (s >= prefs.next) { prefs.next = s + 1; savePrefs(); }
        setDirty(false); toast('Saved ' + (num || 'invoice') + ' on this device', 'ok');
        return refreshSaved().then(function () { schedule(); return true; });
      }).catch(function (e) {
        toast(e && e.name === 'QuotaExceededError' ? 'This browser has no more room for drafts. Delete old drafts or use smaller images.' : 'The draft could not be saved in this browser. Download the PDF to keep a copy.', 'err');
        return false;
      });
    }
    function openSaved(id) { var s = saved.filter(function (x) { return x.id === id; })[0]; if (s) { load(clone(s)); toast('Opened ' + (s.meta.number || 'invoice'), 'ok'); renderSaved(); } }
    function delSaved(id) {
      var s = saved.filter(function (x) { return x.id === id; })[0]; if (!s) return;
      ask('Delete ' + (s.meta.number || 'this invoice') + ' from this device? This cannot be undone.', [['Delete', function () {
        DB.del(id).then(function () { if (inv.id === id) { inv.created = 0; setDirty(true); } return refreshSaved(); }).then(function () { toast('Deleted', 'ok'); });
      }], ['Cancel']]);
    }
    function exportAll() {
      var list = saved.map(function (s) { var r = clone(s); if (!prefs.keepPay) r.payment = K.blank().payment; return r; });
      if (dirty || !saved.some(function (s) { return s.id === inv.id; })) list.unshift(record());
      var blob = new Blob([JSON.stringify({ app: 'tarumak-invoice-generator', v: 1, exported: new Date().toISOString(), invoices: list })], { type: 'application/json' });
      env.download(blob, 'invoices-backup-' + today() + '.json');
    }
    function importFile(file) {
      if (!file) return;
      if (file.size > 60 * 1024 * 1024) { toast('That backup file is too large.', 'err'); return; }
      file.text().then(function (t) {
        var d = JSON.parse(t); if (!d || d.app !== 'tarumak-invoice-generator' || !Array.isArray(d.invoices)) throw new Error('format');
        var list = d.invoices.slice(0, 1000).map(normalise).map(function (r, i) { var src = d.invoices[i]; r.created = +src.created || Date.now(); r.updated = +src.updated || Date.now(); return r; });
        return Promise.all(list.map(function (r) { return DB.put(r); })).then(function () { toast('Imported ' + list.length + (list.length === 1 ? ' invoice' : ' invoices'), 'ok'); return refreshSaved(); });
      }).catch(function () { toast('This is not an invoice backup from this tool.', 'err'); });
    }

    /* ------------------------------------------------------------ images */
    function sniff(u) {
      if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4E && u[3] === 0x47) return 'image/png';
      if (u[0] === 0xFF && u[1] === 0xD8 && u[2] === 0xFF) return 'image/jpeg';
      if (u[0] === 0x52 && u[1] === 0x49 && u[2] === 0x46 && u[3] === 0x46 && u[8] === 0x57 && u[9] === 0x45 && u[10] === 0x42 && u[11] === 0x50) return 'image/webp';
      return '';
    }
    function jpegOrientation(u) {
      var i = 2;
      while (i + 4 < u.length) {
        if (u[i] !== 0xFF) return 1;
        var m = u[i + 1], len = (u[i + 2] << 8) | u[i + 3];
        if (m === 0xE1 && u[i + 4] === 0x45 && u[i + 5] === 0x78 && u[i + 6] === 0x69 && u[i + 7] === 0x66) {
          var t = i + 10, le = u[t] === 0x49, r16 = function (o) { return le ? u[t + o] | (u[t + o + 1] << 8) : (u[t + o] << 8) | u[t + o + 1]; };
          var r32 = function (o) { return le ? (u[t + o] | (u[t + o + 1] << 8) | (u[t + o + 2] << 16) | (u[t + o + 3] << 24)) >>> 0 : ((u[t + o] << 24) | (u[t + o + 1] << 16) | (u[t + o + 2] << 8) | u[t + o + 3]) >>> 0; };
          var ifd = r32(4), n = r16(ifd);
          for (var k = 0; k < n; k++) { var e = ifd + 2 + k * 12; if (r16(e) === 0x0112) return r16(e + 8) || 1; }
          return 1;
        }
        if (m === 0xDA) return 1;
        i += 2 + len;
      }
      return 1;
    }
    function decodeTo(blob, maxSide) {
      return createImageBitmap(blob, { imageOrientation: 'from-image' }).then(function (bm) {
        var s = Math.min(1, maxSide / Math.max(bm.width, bm.height)), w = Math.max(1, Math.round(bm.width * s)), h = Math.max(1, Math.round(bm.height * s));
        var cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(bm, 0, 0, w, h); bm.close && bm.close();
        return cv;
      });
    }
    function canvasBytes(cv, mime) { return new Promise(function (ok, no) { cv.toBlob(function (b) { b ? b.arrayBuffer().then(function (a) { ok(new Uint8Array(a)); }) : no(new Error('encode')); }, mime, 0.92); }); }
    function whiteToAlpha(cv) {
      var ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height), p = d.data;
      for (var i = 0; i < p.length; i += 4) { var m = Math.min(p[i], p[i + 1], p[i + 2]); if (m > 235) p[i + 3] = 0; else if (m > 200) p[i + 3] = Math.round(p[i + 3] * (235 - m) / 35); }
      ctx.putImageData(d, 0, 0); return cv;
    }
    function addImage(key, file) {
      if (!file) return;
      if (file.size > MAX_IMG) { toast('That image is larger than 5 MB. Please choose a smaller file.', 'err'); return; }
      file.arrayBuffer().then(function (buf) {
        var u = new Uint8Array(buf), mime = sniff(u);
        if (!mime) throw new Error('type');
        var wb = key !== 'logo' && q('[data-wb="' + key + '"]').checked, blob = new Blob([u], { type: mime });
        /* JPEGs without rotation are embedded byte for byte; everything else is redrawn once, without loss for PNG */
        var asIs = !wb && mime === 'image/jpeg' && jpegOrientation(u) === 1;
        return createImageBitmap(blob).then(function (bm) {
          var w = bm.width, h = bm.height; if (bm.close) bm.close();
          if (asIs && w <= 4000 && h <= 4000) return { mime: mime, bytes: u, w: w, h: h };
          return decodeTo(blob, Math.max(w, h) > 4000 ? 2400 : 4000).then(function (cv) {
            var om = mime === 'image/jpeg' && !wb ? 'image/jpeg' : 'image/png';
            if (wb) whiteToAlpha(cv);
            return canvasBytes(cv, om).then(function (bb) { return { mime: om, bytes: bb, w: cv.width, h: cv.height }; });
          });
        });
      }).then(function (r) {
        inv.images[key] = { mime: r.mime, b64: bytesToB64(r.bytes), w: r.w, h: r.h };
        if (key === 'logo') inv.show.logo = true; if (key === 'signature') inv.show.signature = true; if (key === 'stamp') inv.show.stamp = true;
        fill(); setDirty(true); schedule();
      }).catch(function () { toast('Please choose a PNG, JPG or WebP image.', 'err'); });
    }

    /* ----------------------------------------------------- print and PDF */
    function blocked() {
      if (!lastOut) { toast('The preview is still loading.', 'err'); return true; }
      if (calcR.errors.length) {
        toast('Please fix the highlighted fields first.', 'err');
        var w = root.querySelector('.inv-bad'); if (w) { var d = w.closest('details'); if (d) d.open = true; root.classList.remove('inv-pv'); document.body.classList.remove('inv-noscroll'); var f = w.querySelector('input,select,textarea'); if (f) f.focus(); }
        return true;
      }
      return false;
    }
    function doPrint() {
      update();
      if (blocked()) return;
      var box = document.createElement('div'); box.className = 'inv-print'; box.innerHTML = q('.inv-pages').innerHTML;
      /* A4 with no margins, only while this invoice prints */
      var st = document.createElement('style'); st.textContent = '@page{size:A4;margin:0}';
      var waits = [].map.call(box.querySelectorAll('image'), function (im) { return new Promise(function (r) { im.addEventListener('load', r); im.addEventListener('error', r); setTimeout(r, 2500); }); });
      document.head.appendChild(st); document.body.appendChild(box); document.documentElement.classList.add('inv-printing');
      var done = false;
      function clean() { if (done) return; done = true; document.documentElement.classList.remove('inv-printing'); box.remove(); st.remove(); window.removeEventListener('afterprint', clean); }
      window.addEventListener('afterprint', clean);
      Promise.all([document.fonts.ready].concat(waits)).then(function () { setTimeout(function () { window.print(); setTimeout(clean, 1000); }, 50); });
    }
    function fileName() {
      var part = function (s) { return String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40); };
      var n = part(inv.meta.number), c = part(inv.client.company || inv.client.name);
      return ['Invoice', n, c].filter(Boolean).join('_') + '.pdf';
    }
    function doPdf(btn) {
      update();
      if (blocked()) return;
      var fam = measurer().fam, out = lastOut, used = {};
      out.pages.forEach(function (p) { p.ops.forEach(function (o) { if (o.t === 'text') used[o.f] = 1; }); });
      var fb = { R: fbytes[fam].R, B: fbytes[fam].B }; if (used.AR) fb.AR = fbytes.AR;
      if (used.AR && !fbytes.AR) { toast('The Arabic font is still loading. Try again in a moment.', 'err'); return; }
      var images = {};
      ['logo', 'signature', 'stamp'].forEach(function (k) { var im = inv.images[k]; if (im) images[k] = { mime: im.mime, bytes: b64ToBytes(im.b64) }; });
      btn.disabled = true; var lbl = btn.textContent; btn.textContent = 'Creating PDF\u2026';
      var meta = { title: ((inv.meta.title || (calcR.gst ? 'Tax Invoice' : 'Invoice')) + ' ' + (inv.meta.number || '')).trim(), author: inv.seller.name, subject: 'Invoice' + (inv.client.company || inv.client.name ? ' for ' + (inv.client.company || inv.client.name) : '') };
      K.writePdf(PDFLib, fk, out, fb, images, meta).then(function (bytes) {
        return PDFLib.PDFDocument.load(bytes).then(function (chk) {
          if (chk.getPageCount() !== out.pages.length) throw new Error('verify');
          env.download(new Blob([bytes], { type: 'application/pdf' }), fileName());
        });
      }).catch(function () { toast('The PDF could not be created. Please try again.', 'err'); })
        .then(function () { btn.disabled = false; btn.textContent = lbl; });
    }

    /* ------------------------------------------------------------- init */
    root = document.createElement('div'); root.className = 'inv';
    panel.innerHTML = ''; panel.appendChild(root);
    inv = K.blank(today());
    skeleton();
    root.addEventListener('input', onInput);
    root.addEventListener('change', function (e) {
      if (e.target.dataset.up) { addImage(e.target.dataset.up, e.target.files[0]); e.target.value = ''; return; }
      if (e.target.id === 'inv-import') { importFile(e.target.files[0]); e.target.value = ''; return; }
      if (e.target.classList.contains('inv-tplsel')) { setTemplate(e.target.value); return; }
      onInput(e);
    });
    root.addEventListener('click', onClick);
    document.addEventListener('keydown', function (e) {
      if (!document.body.contains(root)) return;
      var k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 's') { e.preventDefault(); saveDraft(); }
      else if ((e.ctrlKey || e.metaKey) && !e.altKey && k === 'p') { e.preventDefault(); doPrint(); }
      else if (k === 'escape') { if (!q('.inv-confirm').hidden) q('.inv-confirm').hidden = true; else if (root.classList.contains('inv-pv')) { root.classList.remove('inv-pv'); document.body.classList.remove('inv-noscroll'); } }
    });
    window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

    loadFontkit().then(function (f) { fk = f; return loadFamily('sans'); }).then(function () {
      fontsReady = true;
      return refreshSaved();
    }).then(function () {
      startNew(saved[0] || null);
      if (saved.length) toast('Your business details were filled in from your last saved invoice.', 'ok');
    }).catch(function () {
      q('.inv-pages').innerHTML = '<div class="status show err">The fonts for the invoice could not be loaded. Check your connection and reload the page.</div>';
    });
    root.__invApi = { get inv() { return inv; }, get calc() { return calcR; }, get out() { return lastOut; }, update: update, save: saveDraft, refresh: refreshSaved, load: load };
  };
})();
