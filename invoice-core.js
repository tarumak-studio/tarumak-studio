/* invoice-core.js \u2014 Tarumak Studio Invoice Generator: data, maths, layout, PDF.
 *
 * No DOM here, so the same code runs in the browser and in Node tests.
 *  - Money is exact: amounts are BigInt minor units (paise, cents), inputs are
 *    parsed as decimal strings, and every rounding step is half-up to the
 *    currency's minor unit. No floating point touches a total.
 *  - layout() turns an invoice into pages of drawing operations in PDF points
 *    (A4, top-down y). The browser preview (SVG) and the PDF are both drawn
 *    from those same operations with the same font measurements, so the
 *    preview and the download match.
 *  - writePdf() draws the operations with pdf-lib: real text with embedded,
 *    subsetted fonts, vector lines and boxes, and the images as uploaded.
 */
(function (root) {
  'use strict';

  /* ---------------------------------------------------------------- data */
  var CURRENCIES = {
    INR: { code: 'INR', symbol: '\u20b9', name: 'Indian rupee', d: 2, major: ['Rupee', 'Rupees'], minor: ['Paisa', 'Paise'], indian: true },
    USD: { code: 'USD', symbol: '$', name: 'US dollar', d: 2, major: ['US Dollar', 'US Dollars'], minor: ['Cent', 'Cents'] },
    EUR: { code: 'EUR', symbol: '\u20ac', name: 'Euro', d: 2, major: ['Euro', 'Euros'], minor: ['Cent', 'Cents'] },
    GBP: { code: 'GBP', symbol: '\u00a3', name: 'Pound sterling', d: 2, major: ['Pound', 'Pounds'], minor: ['Penny', 'Pence'] },
    CAD: { code: 'CAD', symbol: 'C$', name: 'Canadian dollar', d: 2, major: ['Canadian Dollar', 'Canadian Dollars'], minor: ['Cent', 'Cents'] },
    AUD: { code: 'AUD', symbol: 'A$', name: 'Australian dollar', d: 2, major: ['Australian Dollar', 'Australian Dollars'], minor: ['Cent', 'Cents'] },
    AED: { code: 'AED', symbol: '\u062f.\u0625', name: 'UAE dirham', d: 2, major: ['UAE Dirham', 'UAE Dirhams'], minor: ['Fils', 'Fils'] },
    SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore dollar', d: 2, major: ['Singapore Dollar', 'Singapore Dollars'], minor: ['Cent', 'Cents'] },
    JPY: { code: 'JPY', symbol: '\u00a5', name: 'Japanese yen', d: 0, major: ['Yen', 'Yen'], minor: null }
  };
  var GST_RATES = ['0', '0.25', '3', '5', '12', '18', '28', '40'];
  var STATES = [
    ['01', 'Jammu and Kashmir'], ['02', 'Himachal Pradesh'], ['03', 'Punjab'], ['04', 'Chandigarh'], ['05', 'Uttarakhand'],
    ['06', 'Haryana'], ['07', 'Delhi'], ['08', 'Rajasthan'], ['09', 'Uttar Pradesh'], ['10', 'Bihar'], ['11', 'Sikkim'],
    ['12', 'Arunachal Pradesh'], ['13', 'Nagaland'], ['14', 'Manipur'], ['15', 'Mizoram'], ['16', 'Tripura'], ['17', 'Meghalaya'],
    ['18', 'Assam'], ['19', 'West Bengal'], ['20', 'Jharkhand'], ['21', 'Odisha'], ['22', 'Chhattisgarh'], ['23', 'Madhya Pradesh'],
    ['24', 'Gujarat'], ['26', 'Dadra and Nagar Haveli and Daman and Diu'], ['27', 'Maharashtra'], ['29', 'Karnataka'], ['30', 'Goa'],
    ['31', 'Lakshadweep'], ['32', 'Kerala'], ['33', 'Tamil Nadu'], ['34', 'Puducherry'], ['35', 'Andaman and Nicobar Islands'],
    ['36', 'Telangana'], ['37', 'Andhra Pradesh'], ['38', 'Ladakh'], ['97', 'Other Territory'], ['96', 'Other Country']
  ];
  function stateName(code) { for (var i = 0; i < STATES.length; i++) if (STATES[i][0] === code) return STATES[i][1]; return ''; }
  var TERMS = [['receipt', 'Due on receipt', 0], ['net7', 'Net 7', 7], ['net15', 'Net 15', 15], ['net30', 'Net 30', 30],
    ['net45', 'Net 45', 45], ['net60', 'Net 60', 60], ['net90', 'Net 90', 90], ['custom', 'Custom', null]];
  var TEMPLATES = {
    minimal: { name: 'Minimal', primary: '#111827', accent: '#4f46e5' },
    corporate: { name: 'Corporate', primary: '#1e3a8a', accent: '#0ea5e9' },
    creative: { name: 'Creative', primary: '#6d28d9', accent: '#db2777' },
    gst: { name: 'Indian GST Invoice', primary: '#0f172a', accent: '#0369a1' }
  };

  var _uid = 0;
  function uid() { _uid++; return Date.now().toString(36) + Math.random().toString(36).slice(2, 8) + _uid.toString(36); }
  function newItem() { return { id: uid(), name: '', desc: '', hsn: '', qty: '1', unit: '', rate: '', discType: '%', disc: '', tax: '' }; }
  function blank(today) {
    return {
      v: 1, id: uid(), created: 0, updated: 0,
      seller: { name: '', address: '', email: '', phone: '', website: '', gstin: '', taxId: '', taxIdLabel: 'Tax reg. no.', state: '' },
      client: { name: '', company: '', address: '', email: '', phone: '', gstin: '', state: '' },
      meta: { title: '', number: '', issueDate: today || '', dueDate: '', terms: 'net15', po: '', currency: 'INR', curDisplay: 'symbol',
        custom: { code: '', symbol: '', d: '2', major: '', minor: '' }, status: 'auto' },
      items: [newItem()],
      tax: { mode: 'none', label: 'Tax', gst: { supply: 'intra', pos: '', rc: false, stLabel: 'SGST' } },
      discount: { type: '%', value: '' },
      shipping: { amount: '', tax: '0' },
      charges: [],
      roundOff: false,
      paid: '',
      payment: { method: '', bank: '', holder: '', account: '', ifsc: '', swift: '', upi: '', link: '', instructions: '' },
      notes: '', terms: '', footer: '', signLabel: 'Authorised signatory',
      images: { logo: null, signature: null, stamp: null },
      design: { template: 'minimal', primary: TEMPLATES.minimal.primary, accent: TEMPLATES.minimal.accent, font: 'sans', custom: false },
      show: { logo: true, hsn: true, unit: true, disc: true, words: true, payment: true, signature: true, stamp: true,
        notes: true, terms: true, footer: true, pageNumbers: true, status: true, po: true, due: true, taxSummary: true }
    };
  }

  /* ------------------------------------------------------------- decimals */
  var S6 = 1000000n;
  /* Parse a user number ("1,234.5", " 12 ") into BigInt micro-units (x 10^6).
     Returns null for empty, NaN for invalid. Commas are thousands separators. */
  function dec(str, maxDp) {
    if (str == null) return null;
    var s = String(str).replace(/[\s,_]/g, '');
    if (s === '') return null;
    var m = /^(\d*)(?:\.(\d*))?$/.exec(s);
    if (!m || (m[1] === '' && (m[2] === undefined || m[2] === ''))) return NaN;
    var fr = m[2] || '';
    if (fr.length > (maxDp == null ? 6 : maxDp)) return NaN;
    if ((m[1] || '').replace(/^0+/, '').length > 15) return NaN;
    return BigInt(m[1] || '0') * S6 + BigInt((fr + '000000').slice(0, 6));
  }
  function pow10(n) { var r = 1n; for (var i = 0; i < n; i++) r *= 10n; return r; }
  /* round(a/b) half-up, a >= 0, b > 0 */
  function rdiv(a, b) { var neg = a < 0n; if (neg) a = -a; var q = (a * 2n + b) / (2n * b); return neg ? -q : q; }

  function currencyOf(meta) {
    if (meta.currency === 'CUSTOM') {
      var c = meta.custom || {}, d = parseInt(c.d, 10);
      if (!(d >= 0 && d <= 3)) d = 2;
      var code = String(c.code || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3);
      var maj = String(c.major || '').trim(), mnr = String(c.minor || '').trim();
      return { code: code || 'XXX', symbol: String(c.symbol || '').trim() || code || '\u00a4', name: 'Custom', d: d,
        major: maj ? [maj, maj] : null, minor: mnr && d > 0 ? [mnr, mnr] : null, custom: true };
    }
    return CURRENCIES[meta.currency] || CURRENCIES.INR;
  }

  function groupDigits(s, indian) {
    if (!indian || s.length <= 3) return s.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var last = s.slice(-3), rest = s.slice(0, -3);
    return rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + last;
  }
  function fmtNum(minor, d, indian) {
    var neg = minor < 0n; if (neg) minor = -minor;
    var p = pow10(d), ip = (minor / p).toString(), fp = d ? (minor % p).toString().padStart(d, '0') : '';
    return (neg ? '-' : '') + groupDigits(ip, indian) + (d ? '.' + fp : '');
  }
  /* "\u20b91,23,456.00", "C$1,234.00", "AED 1,234.00", "\u062f.\u0625 1,234.00" */
  function money(minor, cur, display) {
    var n = fmtNum(minor < 0n ? -minor : minor, cur.d, cur.indian), sym;
    if (display === 'code' || !cur.symbol) sym = cur.code + ' ';
    else sym = cur.symbol + (/^[A-Za-z.]{2,}$/.test(cur.symbol) || /[\u0600-\u06ff]/.test(cur.symbol) ? ' ' : '');
    return (minor < 0n ? '-' : '') + sym + n;
  }
  /* quantity / rate / percent strings for display, from micro-units */
  function fmtDec(u, maxDp, minDp) {
    if (u == null || u !== u) return '';
    var neg = u < 0n; if (neg) u = -u;
    var ip = (u / S6).toString(), fp = (u % S6).toString().padStart(6, '0').slice(0, maxDp == null ? 6 : maxDp).replace(/0+$/, '');
    while (fp.length < (minDp || 0)) fp += '0';
    return (neg ? '-' : '') + groupDigits(ip, false) + (fp ? '.' + fp : '');
  }

  /* -------------------------------------------------------- calculations */
  /* Returns every figure the invoice shows, or the input errors. */
  function calc(inv) {
    var cur = currencyOf(inv.meta), D = pow10(cur.d), errs = [], warns = [];
    var mode = inv.tax.mode, gst = mode === 'gst', intra = gst && inv.tax.gst.supply === 'intra';
    function money6(u) { return rdiv(u * D, S6); } /* micro-units of currency -> minor units */
    function field(path, str, dp, what) {
      var v = dec(str, dp);
      if (v !== v) { errs.push({ path: path, msg: what + ': enter a number' + (dp != null ? ' with at most ' + dp + ' decimal places' : '') }); return null; }
      return v;
    }
    var lines = [], gross = 0n, idisc = 0n, net = 0n;
    inv.items.forEach(function (it, i) {
      var p = 'items.' + i + '.';
      var q = field(p + 'qty', it.qty, 4, 'Quantity'), r = field(p + 'rate', it.rate, Math.max(cur.d, 4), 'Rate');
      var dv = field(p + 'disc', it.disc, it.discType === '%' ? 4 : cur.d, 'Discount');
      var tv = mode === 'none' ? 0n : field(p + 'tax', it.tax, 4, 'Tax rate');
      if (q == null) q = 0n;
      if (r == null) r = 0n;
      var g = rdiv(q * r * D, S6 * S6), dsc = 0n;
      if (dv != null && dv > 0n) {
        if (it.discType === '%') { if (dv > 100n * S6) { errs.push({ path: p + 'disc', msg: 'Discount cannot be more than 100%' }); dv = 100n * S6; } dsc = rdiv(g * dv, 100n * S6); }
        else { dsc = money6(dv); if (dsc > g) { errs.push({ path: p + 'disc', msg: 'Discount is larger than the line amount' }); dsc = g; } }
      }
      if (tv == null) tv = 0n;
      if (tv > 100n * S6) { errs.push({ path: p + 'tax', msg: 'Tax rate cannot be more than 100%' }); tv = 0n; }
      var empty = !String(it.name || '').trim() && !String(it.desc || '').trim() && !String(it.rate || '').trim();
      if (gst && !empty && GST_RATES.indexOf(fmtDec(tv)) < 0) errs.push({ path: p + 'tax', msg: 'Choose a GST rate' });
      var L = { i: i, item: it, qty: q, rate: r, gross: g, disc: dsc, net: g - dsc, taxRate: tv, discU: dv, inv: 0n };
      lines.push(L); gross += g; idisc += dsc; net += g - dsc;
    });
    /* invoice-level discount, before tax, shared across items in proportion to their amounts */
    var invDisc = 0n, dval = field('discount.value', inv.discount.value, inv.discount.type === '%' ? 4 : cur.d, 'Invoice discount');
    if (dval != null && dval > 0n) {
      if (inv.discount.type === '%') { if (dval > 100n * S6) { errs.push({ path: 'discount.value', msg: 'Discount cannot be more than 100%' }); dval = 100n * S6; } invDisc = rdiv(net * dval, 100n * S6); }
      else { invDisc = money6(dval); if (invDisc > net) { errs.push({ path: 'discount.value', msg: 'Discount is larger than the items total' }); invDisc = net; } }
    }
    if (invDisc > 0n && net > 0n) {
      var given = 0n, rem = [];
      lines.forEach(function (L) { var num = invDisc * L.net; L.inv = num / net; given += L.inv; rem.push([num % net, L]); });
      rem.sort(function (a, b) { return a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : a[1].i - b[1].i; });
      for (var k = 0; given < invDisc; k++) { rem[k % rem.length][1].inv += 1n; given += 1n; }
    }
    /* charges: shipping + additional, each with its own tax rate */
    var charges = [];
    function charge(path, label, amt, tax) {
      var a = field(path + 'amount', amt, cur.d, label || 'Charge');
      var t = mode === 'none' ? 0n : field(path + 'tax', tax, 4, 'Tax rate');
      if (a == null || a === 0n) return;
      if (t == null) t = 0n;
      if (gst && GST_RATES.indexOf(fmtDec(t)) < 0) errs.push({ path: path + 'tax', msg: 'Choose a GST rate' });
      charges.push({ label: label, amount: money6(a), taxRate: t });
    }
    charge('shipping.', 'Shipping', inv.shipping.amount, inv.shipping.tax);
    inv.charges.forEach(function (c, i) { charge('charges.' + i + '.', String(c.label || '').trim() || 'Additional charge', c.amount, c.tax); });
    var chargesTotal = charges.reduce(function (s, c) { return s + c.amount; }, 0n);

    /* tax: computed per line on its taxable value, rounded per line, so every table adds up */
    function taxOf(base, rate) {
      if (mode === 'none' || rate === 0n || base === 0n) return { c: 0n, s: 0n, i: 0n, t: 0n };
      if (intra) { var h = rdiv(base * rate, 200n * S6); return { c: h, s: h, i: 0n, t: h * 2n }; }
      var t = rdiv(base * rate, 100n * S6); return gst ? { c: 0n, s: 0n, i: t, t: t } : { c: 0n, s: 0n, i: 0n, t: t };
    }
    var taxable = 0n, tax = { c: 0n, s: 0n, i: 0n, t: 0n }, byRate = {}, byHsn = {};
    function add(rows, key, rate, base, tx, hsn) {
      var r = rows[key] || (rows[key] = { rate: rate, hsn: hsn, taxable: 0n, c: 0n, s: 0n, i: 0n, t: 0n });
      r.taxable += base; r.c += tx.c; r.s += tx.s; r.i += tx.i; r.t += tx.t;
    }
    lines.forEach(function (L) {
      L.taxable = L.net - L.inv; L.tx = taxOf(L.taxable, L.taxRate); L.total = L.taxable + L.tx.t;
      taxable += L.taxable; ['c', 's', 'i', 't'].forEach(function (k) { tax[k] += L.tx[k]; });
      var rk = fmtDec(L.taxRate); add(byRate, rk, L.taxRate, L.taxable, L.tx);
      var h = String(L.item.hsn || '').trim(); add(byHsn, h + '|' + rk, L.taxRate, L.taxable, L.tx, h);
    });
    charges.forEach(function (c) {
      c.tx = taxOf(c.amount, c.taxRate); taxable += c.amount; ['c', 's', 'i', 't'].forEach(function (k) { tax[k] += c.tx[k]; });
      var rk = fmtDec(c.taxRate); add(byRate, rk, c.taxRate, c.amount, c.tx); add(byHsn, '|' + rk, c.taxRate, c.amount, c.tx, '');
    });
    var rc = gst && !!inv.tax.gst.rc;
    var before = taxable + (rc ? 0n : tax.t), round = 0n;
    if (inv.roundOff && cur.d > 0) round = rdiv(before, D) * D - before;
    var grand = before + round;
    var paidU = field('paid', inv.paid, cur.d, 'Amount paid'), paid = paidU == null ? 0n : money6(paidU);
    if (paid > grand && grand >= 0n) warns.push({ path: 'paid', msg: 'Amount paid is more than the invoice total' });
    var balance = grand - paid;
    var autoStatus = grand > 0n && balance <= 0n ? 'paid' : paid > 0n ? 'partial' : 'unpaid';
    var status = inv.meta.status && inv.meta.status !== 'auto' ? inv.meta.status : autoStatus;
    if (inv.meta.status && inv.meta.status !== 'auto' && inv.meta.status !== autoStatus)
      warns.push({ path: 'meta.status', msg: 'The status you chose does not match the amount paid (' + ({ paid: 'Paid', partial: 'Partially paid', unpaid: 'Unpaid' })[autoStatus] + ').' });
    function sortRows(o) { return Object.keys(o).map(function (k) { return o[k]; }).filter(function (r) { return r.taxable !== 0n || r.t !== 0n; }).sort(function (a, b) { return a.hsn !== b.hsn ? (a.hsn < b.hsn ? -1 : 1) : (a.rate < b.rate ? -1 : a.rate > b.rate ? 1 : 0); }); }
    return {
      cur: cur, D: D, lines: lines, charges: charges, gross: gross, itemDisc: idisc, itemsNet: net, invDisc: invDisc,
      invDiscU: dval, chargesTotal: chargesTotal, taxable: taxable, tax: tax, byRate: sortRows(byRate), byHsn: sortRows(byHsn),
      rc: rc, totalWithTax: taxable + tax.t, before: before, round: round, grand: grand, paid: paid, balance: balance,
      status: status, autoStatus: autoStatus, errors: errs, warnings: warns, mode: mode, gst: gst, intra: intra
    };
  }

  /* Rows of the totals breakdown: [label, amount (BigInt, negative = deducted), kind, showPlus] */
  function summaryRows(inv, c) {
    var R = [], g = c.gst, stl = inv.tax.gst.stLabel === 'UTGST' ? 'UTGST' : 'SGST';
    R.push(['Subtotal', c.gross]);
    if (c.itemDisc) R.push(['Item discounts', -c.itemDisc]);
    if (c.invDisc) R.push(['Discount' + (inv.discount.type === '%' ? ' (' + fmtDec(c.invDiscU, 4) + '%)' : ''), -c.invDisc]);
    c.charges.forEach(function (x) { R.push([x.label, x.amount]); });
    if (c.mode !== 'none') {
      var tl = String(inv.tax.label || 'Tax');
      R.push([g ? 'Taxable value' : 'Total before ' + (tl === 'Tax' ? 'tax' : tl), c.taxable, 'sub']);
      c.byRate.forEach(function (r) {
        if (r.rate === 0n && c.byRate.length > 1) return;
        var rt = fmtDec(r.rate, 4), half = fmtDec(r.rate / 2n, 4);
        if (g && c.intra) { R.push(['CGST @ ' + half + '%', r.c]); R.push([stl + ' @ ' + half + '%', r.s]); }
        else if (g) R.push(['IGST @ ' + rt + '%', r.i]);
        else R.push([tl + ' @ ' + rt + '%', r.t]);
      });
      if (c.rc) R.push(['GST payable by recipient (reverse charge)', c.tax.t, 'note']);
    }
    if (c.round) R.push(['Round off', c.round, '', true]);
    return R;
  }

  /* ------------------------------------------------------- amount in words */
  var ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen',
    'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  var TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  function below1000(n) {
    var h = Math.floor(n / 100), r = n % 100, out = [];
    if (h) out.push(ONES[h] + ' Hundred');
    if (r) out.push(r < 20 ? ONES[r] : TENS[Math.floor(r / 10)] + (r % 10 ? '-' + ONES[r % 10] : ''));
    return out.join(' ');
  }
  function words(n, indian) { /* n: BigInt >= 0 */
    if (n === 0n) return 'Zero';
    var parts = [], groups;
    if (indian) {
      var crore = n / 10000000n, rest = n % 10000000n;
      if (crore > 0n) parts.push(words(crore, true) + ' Crore');
      var lakh = Number(rest / 100000n), th = Number((rest % 100000n) / 1000n), h = Number(rest % 1000n);
      if (lakh) parts.push(below1000(lakh) + ' Lakh');
      if (th) parts.push(below1000(th) + ' Thousand');
      if (h) parts.push(below1000(h));
      return parts.join(' ');
    }
    groups = ['', ' Thousand', ' Million', ' Billion', ' Trillion', ' Quadrillion'];
    var i = 0;
    while (n > 0n) { var g = Number(n % 1000n); if (g) parts.unshift(below1000(g) + groups[i]); n /= 1000n; i++; }
    return parts.join(' ');
  }
  function amountInWords(minor, cur) {
    if (minor < 0n) minor = -minor;
    var D = pow10(cur.d), maj = minor / D, mnr = minor % D, out;
    if (cur.code === 'INR') {
      out = 'Rupees ' + words(maj, true) + (mnr ? ' and ' + words(mnr, true) + ' Paise' : '') + ' Only';
      return out;
    }
    var mj = cur.major ? cur.major[maj === 1n ? 0 : 1] : cur.code;
    out = words(maj, false) + ' ' + mj;
    if (mnr) out += ' and ' + (cur.minor ? words(mnr, false) + ' ' + cur.minor[mnr === 1n ? 0 : 1] : mnr.toString().padStart(cur.d, '0') + '/' + D.toString());
    return out + ' Only';
  }

  /* ----------------------------------------------------------- validation */
  var GST_CH = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function gstinCheck(g) {
    g = String(g || '').toUpperCase().replace(/\s/g, '');
    if (!/^[0-9]{2}[A-Z0-9]{13}$/.test(g)) return { ok: false, msg: 'A GSTIN has 15 characters: a 2-digit state code, the 10-character PAN and 3 more characters.' };
    var sum = 0;
    for (var i = 0; i < 14; i++) { var v = GST_CH.indexOf(g[i]) * (i % 2 ? 2 : 1); sum += Math.floor(v / 36) + v % 36; }
    var chk = GST_CH[(36 - sum % 36) % 36];
    if (chk !== g[14]) return { ok: false, msg: 'This GSTIN fails its check digit. Please check it for typing mistakes.' };
    if (!stateName(g.slice(0, 2))) return { ok: false, msg: 'The first two digits are not a valid GST state code.' };
    return { ok: true, state: g.slice(0, 2) };
  }
  var RX = {
    email: /^[^\s@<>()]+@[^\s@<>()]+\.[A-Za-z]{2,}$/,
    ifsc: /^[A-Z]{4}0[A-Z0-9]{6}$/,
    swift: /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/,
    upi: /^[A-Za-z0-9._-]{2,256}@[A-Za-z][A-Za-z0-9.]{1,64}$/,
    url: /^(https?:\/\/)?([A-Za-z0-9-]+\.)+[A-Za-z]{2,}(\/[^\s]*)?$/,
    hsn: /^[0-9]{4,8}$/,
    phone: /^[+()0-9\s.-]{5,25}$/
  };
  /* Warnings only: nothing here blocks the invoice. Legal tax treatment is the user's call. */
  function check(inv, c) {
    var w = [];
    function f(path, val, rx, msg) { val = String(val || '').trim(); if (val && !rx.test(rx === RX.ifsc || rx === RX.swift ? val.toUpperCase() : val)) w.push({ path: path, msg: msg }); }
    f('seller.email', inv.seller.email, RX.email, 'This email address does not look complete.');
    f('client.email', inv.client.email, RX.email, 'This email address does not look complete.');
    f('seller.phone', inv.seller.phone, RX.phone, 'Use digits, spaces, +, - and brackets only.');
    f('client.phone', inv.client.phone, RX.phone, 'Use digits, spaces, +, - and brackets only.');
    f('seller.website', inv.seller.website, RX.url, 'This does not look like a web address.');
    f('payment.link', inv.payment.link, RX.url, 'This does not look like a web address.');
    f('payment.ifsc', inv.payment.ifsc, RX.ifsc, 'An IFSC has 11 characters: 4 letters, a zero, then 6 letters or digits.');
    f('payment.swift', inv.payment.swift, RX.swift, 'A SWIFT/BIC code has 8 or 11 letters and digits.');
    f('payment.upi', inv.payment.upi, RX.upi, 'A UPI ID looks like name@bank.');
    ['seller', 'client'].forEach(function (who) {
      var g = String(inv[who].gstin || '').trim(); if (!g) return;
      var r = gstinCheck(g); if (!r.ok) { w.push({ path: who + '.gstin', msg: r.msg }); return; }
      if (inv[who].state && inv[who].state !== r.state && c.gst) w.push({ path: who + '.state', msg: 'The GSTIN starts with ' + r.state + ' (' + stateName(r.state) + '), but the state selected is ' + stateName(inv[who].state) + '.' });
    });
    if (c.gst) {
      var g = inv.tax.gst, ss = inv.seller.state || (gstinCheck(inv.seller.gstin).ok ? inv.seller.gstin.slice(0, 2) : '');
      if (!String(inv.seller.gstin || '').trim()) w.push({ path: 'seller.gstin', msg: 'A GST tax invoice must show your GSTIN.' });
      if (!g.pos) w.push({ path: 'tax.gst.pos', msg: 'Choose the place of supply. It decides whether CGST + SGST or IGST applies.' });
      else if (ss) {
        if (g.supply === 'intra' && ss !== g.pos) w.push({ path: 'tax.gst.supply', msg: 'You chose intra-state (CGST + SGST), but your state (' + stateName(ss) + ') differs from the place of supply (' + stateName(g.pos) + '). Check which applies.' });
        if (g.supply === 'inter' && ss === g.pos) w.push({ path: 'tax.gst.supply', msg: 'You chose inter-state (IGST), but your state and the place of supply are both ' + stateName(ss) + '. Check which applies.' });
      }
      if (g.supply === 'intra' && g.pos === '96') w.push({ path: 'tax.gst.supply', msg: 'Supplies to another country are not intra-state. Check the supply type.' });
      if (c.cur.code !== 'INR') w.push({ path: 'meta.currency', msg: 'GST amounts are normally stated in rupees. If you invoice in another currency, check how GST must be shown.' });
      inv.items.forEach(function (it, i) { var h = String(it.hsn || '').trim(); if (h && !RX.hsn.test(h)) w.push({ path: 'items.' + i + '.hsn', msg: 'HSN and SAC codes are 4 to 8 digits.' }); });
    }
    if (inv.meta.dueDate && inv.meta.issueDate && inv.meta.dueDate < inv.meta.issueDate) w.push({ path: 'meta.dueDate', msg: 'The due date is before the issue date.' });
    if (!String(inv.meta.number || '').trim()) w.push({ path: 'meta.number', msg: 'Give the invoice a number.' });
    return w;
  }
  /* Clean a text value: drop control characters, normalise line breaks, cap the length. */
  function clean(s, multi, max) {
    s = String(s == null ? '' : s).replace(/\r\n?/g, '\n');
    s = s.replace(multi ? /[\u0000-\u0009\u000B-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g : /[\u0000-\u001F\u007F\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');
    return s.slice(0, max || (multi ? 2000 : 200));
  }
  function addDays(iso, n) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + n));
    return d.toISOString().slice(0, 10);
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? (+m[3]) + ' ' + MON[+m[2] - 1] + ' ' + m[1] : ''; }

  /* ---------------------------------------------------------------- fonts */
  /* fonts: { R, B, AR } fontkit fonts (regular, bold, Arabic). The same
     features are used to measure and to embed, so widths match the PDF. */
  var FEATURES = { liga: false, clig: false, calt: false, kern: false };
  var AR_FEATURES = { ccmp: false, liga: false, calt: false, kern: false };
  function Measurer(fonts) {
    var cache = {};
    function has(f, cp) { return f && f.hasGlyphForCodePoint(cp); }
    /* Split into runs: main font, or Arabic for Arabic letters; characters no font has become '?' */
    function runs(str, key) {
      var out = [], cur = null, main = fonts[key];
      for (var ch of String(str)) {
        var cp = ch.codePointAt(0), f;
        if (cp === 0x20 || has(main, cp)) f = key;
        else if (has(fonts.AR, cp) && ((cp >= 0x600 && cp <= 0x6FF) || cp === 0x2E)) f = 'AR';
        else { f = key; ch = '?'; }
        if (cur && cur.f === f) cur.s += ch; else out.push(cur = { s: ch, f: f });
      }
      return out;
    }
    function width1(s, f, size) {
      var k = f + '\u0000' + s, w = cache[k];
      if (w == null) {
        var font = fonts[f], r = font.layout(s, f === 'AR' ? AR_FEATURES : FEATURES), u = 0;
        for (var i = 0; i < r.glyphs.length; i++) u += r.glyphs[i].advanceWidth;
        w = cache[k] = u / font.unitsPerEm;
      }
      return w * size;
    }
    function width(str, key, size) { return runs(str, key).reduce(function (a, r) { return a + width1(r.s, r.f, size); }, 0); }
    function missing(str) {
      var bad = {};
      for (var ch of String(str)) { var cp = ch.codePointAt(0); if (cp > 0x20 && cp !== 0x0A && !has(fonts.R, cp) && !(has(fonts.AR, cp) && cp >= 0x600 && cp <= 0x6FF)) bad[ch] = 1; }
      return Object.keys(bad);
    }
    return { runs: runs, width: width, width1: width1, missing: missing, fonts: fonts };
  }

  /* --------------------------------------------------------------- colour */
  function hexRgb(h) { h = String(h || '#000').replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); var n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function rgbHex(c) { return '#' + c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join(''); }
  function mix(a, b, t) { var x = hexRgb(a), y = hexRgb(b); return rgbHex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function lum(h) { var c = hexRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function onColor(h) { return lum(h) > 0.45 ? '#111827' : '#ffffff'; }
  function validHex(h) { return /^#[0-9a-fA-F]{6}$/.test(h || ''); }

  /* --------------------------------------------------------------- layout */
  var PW = 595.28, PH = 841.89;
  function layout(inv, c, M, opts) {
    opts = opts || {};
    var T = inv.design.template in TEMPLATES ? inv.design.template : 'minimal';
    var P = validHex(inv.design.primary) ? inv.design.primary : TEMPLATES[T].primary;
    var A = validHex(inv.design.accent) ? inv.design.accent : TEMPLATES[T].accent;
    var SH = inv.show, cur = c.cur, disp = inv.meta.curDisplay;
    var INK = '#111827', MUTED = '#4b5563', FAINT = '#6b7280', RULE = '#d1d5db', LIGHT = '#f3f4f6';
    var gstT = T === 'gst';
    var ML = gstT ? 28 : (T === 'creative' ? 46 : 40), MR = gstT ? 28 : 40, CW = PW - ML - MR;
    var TOP = gstT ? 28 : 40, BOTTOM = PH - (gstT ? 46 : 52);
    var pages = [], pg, y;
    function mny(v) { return money(v, cur, disp); }
    var imgs = inv.images || {};

    /* --- primitive ops (top-down coordinates) */
    function text(str, x, yb, size, key, color, align, maxW) {
      str = String(str); if (!str) return 0;
      var w = M.width(str, key, size);
      if (maxW && w > maxW) { /* shrink to fit a fixed cell (numbers) */
        var s2 = Math.max(5.5, size * maxW / w); if (M.width(str, key, s2) <= maxW + 0.01) { size = s2; w = M.width(str, key, size); }
      }
      var x0 = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
      var xx = x0;
      M.runs(str, key).forEach(function (r) {
        var rw = M.width1(r.s, r.f, size);
        pg.ops.push({ t: 'text', s: r.s, x: xx, y: yb, size: size, f: r.f, c: color || INK, w: rw });
        xx += rw;
      });
      return w;
    }
    function rect(x, yy, w, h, fill, stroke, lw, r) { pg.ops.push({ t: 'rect', x: x, y: yy, w: w, h: h, fill: fill || null, stroke: stroke || null, lw: lw || 0, r: r || 0 }); }
    function line(x1, y1, x2, y2, color, lw) { pg.ops.push({ t: 'line', x1: x1, y1: y1, x2: x2, y2: y2, c: color || RULE, lw: lw || 0.6 }); }
    function circle(cx, cy, r, fill) { pg.ops.push({ t: 'circle', cx: cx, cy: cy, r: r, fill: fill }); }
    function image(key, x, yy, w, h) { pg.ops.push({ t: 'img', k: key, x: x, y: yy, w: w, h: h }); }
    function fitImg(im, maxW, maxH) { var s = Math.min(maxW / im.w, maxH / im.h); return { w: im.w * s, h: im.h * s }; }

    /* --- text wrapping */
    function wrap(str, key, size, maxW) {
      var out = [];
      String(str || '').split('\n').forEach(function (para) {
        var words = para.split(/ +/), lineS = '';
        if (!para.trim()) { out.push(''); return; }
        words.forEach(function (wd) {
          if (!wd) return;
          var t = lineS ? lineS + ' ' + wd : wd;
          if (M.width(t, key, size) <= maxW) { lineS = t; return; }
          if (lineS) out.push(lineS);
          while (M.width(wd, key, size) > maxW && wd.length > 1) { /* break a very long word */
            var n = wd.length; while (n > 1 && M.width(wd.slice(0, n), key, size) > maxW) n--;
            out.push(wd.slice(0, n)); wd = wd.slice(n);
          }
          lineS = wd;
        });
        out.push(lineS);
      });
      while (out.length && out[out.length - 1] === '') out.pop();
      return out;
    }
    function para(lines, x, yTop, size, key, color, lh, align) {
      lh = lh || size * 1.38;
      lines.forEach(function (l, i) { text(l, x, yTop + size * 0.95 + i * lh, size, key, color, align); });
      return lines.length * lh;
    }

    /* --- pages */
    function newPage() {
      pg = { ops: [], n: pages.length + 1 }; pages.push(pg); y = TOP;
      if (T === 'creative') { rect(0, 0, 14, PH, A); circle(PW + 10, -20, 120, mix(A, '#ffffff', 0.9)); }
      if (T === 'corporate' && pages.length > 1) rect(0, 0, PW, 6, P);
      if (pages.length > 1) contHeader();
    }
    function contHeader() {
      var label = (docTitle() + ' ' + (inv.meta.number || '')).trim();
      text(inv.seller.name || '', ML, y + 9, 9, 'B', INK);
      text(label + ' (continued)', ML + CW, y + 9, 8.5, 'R', MUTED, 'right');
      y += 16; line(ML, y, ML + CW, y, RULE, 0.6); y += 12;
    }
    function room(h) { return y + h <= BOTTOM; }
    function ensure(h) { if (!room(h)) newPage(); }

    function docTitle() {
      var t = String(inv.meta.title || '').trim();
      if (t) return t;
      return c.gst ? 'Tax Invoice' : 'Invoice';
    }
    var statusTxt = { paid: 'PAID', partial: 'PARTIALLY PAID', unpaid: 'UNPAID', overdue: 'OVERDUE', draft: 'DRAFT' }[c.status] || '';
    var statusCol = { paid: '#15803d', partial: '#b45309', unpaid: '#b91c1c', overdue: '#b91c1c', draft: '#4b5563' }[c.status] || MUTED;
    function badge(xr, yTop) { /* right-aligned status pill */
      if (!SH.status || !statusTxt) return 0;
      var w = M.width(statusTxt, 'B', 7.5) + 14;
      rect(xr - w, yTop, w, 15, mix(statusCol, '#ffffff', 0.88), statusCol, 0.8, 7.5);
      text(statusTxt, xr - w / 2, yTop + 10.4, 7.5, 'B', statusCol, 'center');
      return 15;
    }

    /* --- party blocks */
    function sellerLines() {
      var s = inv.seller, l = [];
      if (s.address) String(s.address).split('\n').forEach(function (x) { if (x.trim()) l.push(x.trim()); });
      var cl = [s.phone, s.email].filter(Boolean).join('  \u00b7  '); if (cl) l.push(cl);
      if (s.website) l.push(s.website);
      if (s.gstin) l.push('GSTIN: ' + String(s.gstin).toUpperCase());
      if (c.gst && s.state) l.push('State: ' + stateName(s.state) + ' (' + s.state + ')');
      if (s.taxId) l.push((s.taxIdLabel || 'Tax reg. no.') + ': ' + s.taxId);
      return l;
    }
    function clientLines(gstState) {
      var s = inv.client, l = [];
      if (s.company && s.name) l.push(s.company);
      if (s.address) String(s.address).split('\n').forEach(function (x) { if (x.trim()) l.push(x.trim()); });
      if (s.phone) l.push(s.phone); if (s.email) l.push(s.email);
      if (s.gstin) l.push('GSTIN: ' + String(s.gstin).toUpperCase());
      if (gstState && s.state) l.push('State: ' + stateName(s.state) + ' (' + s.state + ')');
      return l;
    }
    function clientName() { return inv.client.name || inv.client.company || ''; }
    function wrapAll(lines, key, size, w) { var o = []; lines.forEach(function (l) { o = o.concat(wrap(l, key, size, w)); }); return o; }
    function metaRows() {
      var m = inv.meta, r = [['Invoice no.', m.number || '\u2014'], ['Issue date', fmtDate(m.issueDate) || '\u2014']];
      if (SH.due && m.dueDate) r.push(['Due date', fmtDate(m.dueDate)]);
      var tl = (TERMS.filter(function (t) { return t[0] === m.terms; })[0] || [])[1];
      if (tl && m.terms !== 'custom') r.push(['Terms', tl]);
      if (SH.po && m.po) r.push(['PO number', m.po]);
      if (c.gst && inv.tax.gst.pos) r.push(['Place of supply', stateName(inv.tax.gst.pos) + ' (' + inv.tax.gst.pos + ')']);
      if (c.gst) r.push(['Reverse charge', c.rc ? 'Yes' : 'No']);
      return r;
    }
    function kv(rows, xr, yTop, labW, size, colL, colV) { /* right-aligned label: value table */
      var lh = size * 1.55, maxV = 0;
      rows.forEach(function (r) { maxV = Math.max(maxV, M.width(r[1], 'R', size)); });
      rows.forEach(function (r, i) {
        var yb = yTop + size + i * lh;
        text(r[1], xr, yb, size, 'B', colV || INK, 'right');
        text(r[0], xr - Math.max(maxV, 60) - 12, yb, size, 'R', colL || FAINT, 'right');
      });
      return rows.length * lh;
    }

    /* ============ headers per template ============ */
    function headerMinimal() {
      var leftW = CW * 0.56, yl = y, yr = y;
      if (SH.logo && imgs.logo) { var d = fitImg(imgs.logo, 170, 58); image('logo', ML, yl, d.w, d.h); yl += d.h + 10; }
      if (inv.seller.name) { var nl = wrap(inv.seller.name, 'B', 13, leftW); yl += para(nl, ML, yl, 13, 'B', P, 16); yl += 3; }
      yl += para(wrapAll(sellerLines(), 'R', 8.5, leftW), ML, yl, 8.5, 'R', MUTED, 12);
      var title = docTitle().toUpperCase();
      text(title, ML + CW, yr + 24, 24, 'B', P, 'right'); yr += 34;
      yr += kv(metaRows(), ML + CW, yr, 0, 8.5) + 4;
      yr += badge(ML + CW, yr);
      y = Math.max(yl, yr) + 18;
      line(ML, y, ML + CW, y, P, 1.2); y += 14;
      billTo(ML, CW * 0.55, 'BILL TO', A);
    }
    function billTo(x, w, label, col) {
      var y0 = y;
      text(label, x, y + 7, 7.5, 'B', col); y += 12;
      if (clientName()) y += para(wrap(clientName(), 'B', 11, w), x, y, 11, 'B', INK, 14) + 2;
      y += para(wrapAll(clientLines(c.gst), 'R', 8.5, w), x, y, 8.5, 'R', MUTED, 12);
      /* balance box on the right */
      var bx = ML + CW - 170, by = y0;
      text('BALANCE DUE', ML + CW, by + 7, 7.5, 'B', col, 'right');
      text(mny(c.balance), ML + CW, by + 30, 18, 'B', INK, 'right', 200);
      if (SH.due && inv.meta.dueDate) text('Due ' + fmtDate(inv.meta.dueDate), ML + CW, by + 44, 8.5, 'R', MUTED, 'right');
      y = Math.max(y, by + 48) + 16;
    }
    function headerCorporate() {
      var bandH, yl = 30, leftW = CW * 0.58, tc = onColor(P), tc2 = tc === '#ffffff' ? mix(P, '#ffffff', 0.78) : '#374151';
      var lines = wrapAll(sellerLines(), 'R', 8.5, leftW - (SH.logo && imgs.logo ? 0 : 0));
      var logoD = SH.logo && imgs.logo ? fitImg(imgs.logo, 120, 44) : null;
      var nameL = inv.seller.name ? wrap(inv.seller.name, 'B', 15, leftW) : [];
      bandH = Math.max(118, 30 + (logoD ? logoD.h + 16 : 0) + nameL.length * 18 + lines.length * 12 + 22);
      rect(0, 0, PW, bandH, P);
      rect(0, bandH, PW, 4, A);
      if (logoD) { rect(ML - 6, yl - 6, logoD.w + 12, logoD.h + 12, '#ffffff', null, 0, 6); image('logo', ML, yl, logoD.w, logoD.h); yl += logoD.h + 16; }
      if (nameL.length) { yl += para(nameL, ML, yl, 15, 'B', tc, 18) + 2; }
      para(lines, ML, yl, 8.5, 'R', tc2, 12);
      text(docTitle().toUpperCase(), ML + CW, 58, 24, 'B', tc, 'right');
      text(inv.meta.number ? '# ' + inv.meta.number : '', ML + CW, 76, 10, 'R', tc2, 'right');
      y = bandH + 26;
      /* three columns: bill to | details | amount due */
      var c1 = ML, w1 = CW * 0.38, c2 = ML + CW * 0.42, w2 = CW * 0.3, y0 = y;
      text('BILL TO', c1, y + 7, 7.5, 'B', A); var yb = y + 12;
      if (clientName()) yb += para(wrap(clientName(), 'B', 11, w1), c1, yb, 11, 'B', INK, 14) + 2;
      yb += para(wrapAll(clientLines(c.gst), 'R', 8.5, w1), c1, yb, 8.5, 'R', MUTED, 12);
      text('DETAILS', c2, y + 7, 7.5, 'B', A); var ym = y + 12;
      metaRows().forEach(function (r) { text(r[0], c2, ym + 8.5, 8, 'R', FAINT); text(r[1], c2 + w2, ym + 8.5, 8, 'B', INK, 'right', w2 - 62); ym += 12.5; });
      var bx = ML + CW - 140, bw = 140;
      rect(bx, y0, bw, 66, mix(A, '#ffffff', 0.9), null, 0, 4);
      rect(bx, y0, 3, 66, A);
      text('Balance due', bx + 12, y0 + 16, 8, 'R', MUTED);
      text(mny(c.balance), bx + bw - 10, y0 + 38, 15, 'B', INK, 'right', bw - 22);
      if (SH.status && statusTxt) text(statusTxt, bx + bw - 10, y0 + 56, 7.5, 'B', statusCol, 'right');
      y = Math.max(yb, ym, y0 + 66) + 20;
    }
    function headerCreative() {
      var leftW = CW * 0.6, y0 = y;
      text(docTitle(), ML, y + 34, 36, 'B', P); y += 44;
      if (inv.meta.number) { text('No. ' + inv.meta.number, ML, y + 12, 11, 'B', A); y += 18; }
      var mr = metaRows().filter(function (r) { return r[0] !== 'Invoice no.'; });
      var xx = ML; mr.forEach(function (r) { var w = Math.max(M.width(r[0], 'R', 7.5), M.width(r[1], 'B', 8.5)) + 18; if (xx + w > ML + CW) { xx = ML; y += 26; } text(r[0].toUpperCase(), xx, y + 16, 7, 'B', FAINT); text(r[1], xx, y + 28, 8.5, 'B', INK); xx += w; });
      y += 36;
      var yr = y0;
      if (SH.logo && imgs.logo) { var d = fitImg(imgs.logo, 140, 64); image('logo', ML + CW - d.w, yr + 4, d.w, d.h); yr += d.h + 12; }
      yr += badge(ML + CW, yr + 2) + 6;
      y = Math.max(y, yr) + 6;
      /* from / to cards */
      var gap = 14, w = (CW - gap) / 2, pad = 12;
      var fromL = [], toL = [];
      if (inv.seller.name) fromL = wrap(inv.seller.name, 'B', 11, w - 2 * pad);
      var fromD = wrapAll(sellerLines(), 'R', 8.5, w - 2 * pad);
      if (clientName()) toL = wrap(clientName(), 'B', 11, w - 2 * pad);
      var toD = wrapAll(clientLines(c.gst), 'R', 8.5, w - 2 * pad);
      var h = 24 + Math.max(fromL.length * 14 + fromD.length * 12, toL.length * 14 + toD.length * 12) + pad;
      [[ML, 'FROM', fromL, fromD, mix(P, '#ffffff', 0.93)], [ML + w + gap, 'BILL TO', toL, toD, mix(A, '#ffffff', 0.92)]].forEach(function (b) {
        rect(b[0], y, w, h, b[4], null, 0, 10);
        text(b[1], b[0] + pad, y + 17, 7.5, 'B', b[1] === 'FROM' ? P : A);
        var yy = y + 24; yy += para(b[2], b[0] + pad, yy, 11, 'B', INK, 14); para(b[3], b[0] + pad, yy, 8.5, 'R', MUTED, 12);
      });
      y += h + 20;
    }
    function headerGst() {
      var x0 = ML, w = CW, b = '#9ca3af';
      text(docTitle().toUpperCase(), ML + CW / 2, y + 14, 14, 'B', P, 'center');
      if (SH.status && statusTxt) text(statusTxt, ML + CW, y + 13, 8, 'B', statusCol, 'right');
      text('Original for recipient', ML, y + 13, 7.5, 'R', FAINT);
      y += 22;
      var lw = w * 0.56, rw = w - lw, pad = 8, top = y;
      /* seller box */
      var yl = top + pad, logoD = SH.logo && imgs.logo ? fitImg(imgs.logo, 90, 44) : null, tx = x0 + pad, tw = lw - 2 * pad;
      if (logoD) { image('logo', x0 + pad, yl, logoD.w, logoD.h); tx = x0 + pad + logoD.w + 10; tw = lw - (tx - x0) - pad; }
      var yt = yl;
      if (inv.seller.name) yt += para(wrap(inv.seller.name, 'B', 11, tw), tx, yt, 11, 'B', INK, 13.5) + 1;
      yt += para(wrapAll(sellerLines(), 'R', 8, tw), tx, yt, 8, 'R', MUTED, 11);
      var hs = Math.max(yt, logoD ? yl + logoD.h : 0) + pad - top;
      /* details box */
      var rows = metaRows(), ry = top + pad;
      rows.forEach(function (r) { text(r[0], x0 + lw + pad, ry + 8, 8, 'R', FAINT); text(r[1], x0 + w - pad, ry + 8, 8, 'B', INK, 'right', rw - 2 * pad - 70); ry += 12; });
      var hd = ry + pad - 4 - top, h1 = Math.max(hs, hd);
      rect(x0, top, lw, h1, null, b, 0.7); rect(x0 + lw, top, rw, h1, null, b, 0.7);
      y = top + h1;
      /* buyer box */
      var by = y + pad, bh;
      text('Bill to (recipient)', x0 + pad, by + 7, 7.5, 'B', A); by += 12;
      if (clientName()) by += para(wrap(clientName(), 'B', 10, lw - 2 * pad), x0 + pad, by, 10, 'B', INK, 12.5) + 1;
      by += para(wrapAll(clientLines(true), 'R', 8, lw - 2 * pad), x0 + pad, by, 8, 'R', MUTED, 11);
      var ry2 = y + pad;
      text('Amount payable', x0 + lw + pad, ry2 + 7, 7.5, 'B', A);
      text(mny(c.balance), x0 + w - pad, ry2 + 28, 15, 'B', INK, 'right', rw - 2 * pad);
      if (SH.due && inv.meta.dueDate) text('Due by ' + fmtDate(inv.meta.dueDate), x0 + w - pad, ry2 + 42, 8, 'R', MUTED, 'right');
      bh = Math.max(by + pad - 4 - y, 52);
      rect(x0, y, lw, bh, null, b, 0.7); rect(x0 + lw, y, rw, bh, null, b, 0.7);
      y += bh + 12;
    }

    /* ============ items table ============ */
    var anyHsn = SH.hsn && inv.items.some(function (it) { return String(it.hsn || '').trim(); });
    if (c.gst && SH.hsn) anyHsn = true;
    var anyDisc = SH.disc && (c.lines.some(function (L) { return L.disc > 0n; }) || (gstT && c.invDisc > 0n));
    var taxCol = c.mode !== 'none';
    function cols() {
      var C = [];
      C.push({ k: 'n', l: '#', w: 18, a: 'left' });
      C.push({ k: 'item', l: gstT ? 'Description of goods / services' : 'Item', w: 0, a: 'left' });
      if (anyHsn) C.push({ k: 'hsn', l: 'HSN/SAC', w: 46, a: 'left' });
      C.push({ k: 'qty', l: 'Qty', w: 46, a: 'right' });
      C.push({ k: 'rate', l: 'Rate', w: gstT ? 56 : 66, a: 'right' });
      if (anyDisc) C.push({ k: 'disc', l: 'Discount', w: gstT ? 50 : 54, a: 'right' });
      if (gstT && taxCol) {
        C.push({ k: 'taxable', l: 'Taxable value', w: 62, a: 'right' });
        C.push({ k: 'trate', l: c.gst ? 'GST %' : 'Tax %', w: 32, a: 'right' });
        C.push({ k: 'tamt', l: c.gst ? 'GST' : 'Tax', w: 52, a: 'right' });
        C.push({ k: 'total', l: 'Total', w: 66, a: 'right' });
      } else {
        if (taxCol) C.push({ k: 'trate', l: c.gst ? 'GST' : (inv.tax.label || 'Tax'), w: 38, a: 'right' });
        C.push({ k: 'amt', l: 'Amount', w: 76, a: 'right' });
      }
      var fixed = C.reduce(function (s, x) { return s + x.w; }, 0); C[1].w = CW - fixed;
      if (C[1].w < 110) { /* narrow the numeric columns proportionally */
        var need = 110 - C[1].w, nums = C.filter(function (x, i) { return i > 1; }), tot = nums.reduce(function (s, x) { return s + x.w; }, 0);
        nums.forEach(function (x) { x.w -= need * x.w / tot; }); C[1].w = 110;
      }
      var xx = ML; C.forEach(function (x) { x.x = xx; xx += x.w; });
      return C;
    }
    var C = cols(), PAD = gstT ? 4 : 6;
    var hdrFill = T === 'corporate' ? P : T === 'creative' ? mix(A, '#ffffff', 0.88) : gstT ? mix(P, '#ffffff', 0.9) : null;
    var hdrInk = T === 'corporate' ? onColor(P) : T === 'creative' ? mix(A, '#000000', 0.25) : P;
    function tableHeader(cols, size) {
      var h = gstT ? 26 : 22;
      if (hdrFill) rect(ML, y, CW, h, hdrFill, null, 0, T === 'creative' ? 6 : 0);
      cols.forEach(function (x) {
        var mw = x.w - 2 * PAD, lines = [], cur = '';
        x.l.split(' ').forEach(function (wd) { var t = cur ? cur + ' ' + wd : wd; if (!cur || M.width(t, 'B', size) <= mw) cur = t; else { lines.push(cur); cur = wd; } });
        lines.push(cur); lines = lines.slice(0, 2);
        var lh = size * 1.2, yb = y + h / 2 - (lines.length * lh) / 2 + size * 0.85;
        lines.forEach(function (l, i) { text(l, x.a === 'right' ? x.x + x.w - PAD : x.x + PAD, yb + i * lh, size, 'B', hdrInk, x.a, mw); });
      });
      if (gstT) { rect(ML, y, CW, h, null, '#9ca3af', 0.7); cols.forEach(function (x, i) { if (i) line(x.x, y, x.x, y + h, '#9ca3af', 0.7); }); }
      else if (T === 'minimal') line(ML, y + h, ML + CW, y + h, P, 1);
      y += h;
    }
    function cellText(L, k) {
      var it = L.item;
      switch (k) {
        case 'n': return String(L.i + 1);
        case 'hsn': return String(it.hsn || '').trim();
        case 'qty': return fmtDec(L.qty, 4) + (SH.unit && String(it.unit || '').trim() ? ' ' + String(it.unit).trim() : '');
        case 'rate': return fmtNum(rdiv(L.rate * pow10(Math.max(cur.d, rateDp(L.rate, cur.d))), S6), Math.max(cur.d, rateDp(L.rate, cur.d)), cur.indian);
        case 'disc': var dd = gstT ? L.disc + L.inv : L.disc; if (!dd) return ''; return !gstT && it.discType === '%' ? fmtDec(L.discU, 4) + '%' : fmtNum(dd, cur.d, cur.indian);
        case 'taxable': return fmtNum(L.taxable, cur.d, cur.indian);
        case 'trate': return fmtDec(L.taxRate, 4) + '%';
        case 'tamt': return fmtNum(L.tx.t, cur.d, cur.indian);
        case 'total': return fmtNum(L.total, cur.d, cur.indian);
        case 'amt': return fmtNum(L.net, cur.d, cur.indian);
      }
      return '';
    }
    function rateDp(r, d) { var s = (r % S6).toString().padStart(6, '0').replace(/0+$/, ''); return Math.min(4, Math.max(d, s.length)); }
    var BS = gstT ? 8 : 8.5;
    function rowLines(L) {
      var w = C[1].w - 2 * PAD, it = L.item, nm = String(it.name || '').trim(), ds = String(it.desc || '').trim(), out = [];
      if (nm) wrap(nm, 'B', BS, w).forEach(function (s) { out.push([s, 'B', BS, INK]); });
      if (ds) wrap(ds, 'R', BS - 0.8, w).forEach(function (s) { out.push([s, 'R', BS - 0.8, MUTED]); });
      if (!out.length) out.push(['', 'R', BS, INK]);
      return out;
    }
    function drawRow(L, part, lines, zebra, first, last) {
      var lh = BS * 1.4, h = lines.length * lh + 2 * (gstT ? 5 : 7);
      if (zebra) rect(ML, y, CW, h, T === 'corporate' ? mix(P, '#ffffff', 0.95) : T === 'creative' ? mix(A, '#ffffff', 0.96) : LIGHT, null, 0, T === 'creative' ? 5 : 0);
      var yt = y + (gstT ? 5 : 7);
      lines.forEach(function (l, i) { text(l[0], C[1].x + PAD, yt + BS * 0.95 + i * lh, l[2], l[1], l[3]); });
      if (first) C.forEach(function (x) {
        if (x.k === 'item') return;
        var s = cellText(L, x.k), key = x.k === 'amt' || x.k === 'total' ? 'B' : 'R';
        text(s, x.a === 'right' ? x.x + x.w - PAD : x.x + PAD, yt + BS * 0.95, BS, key, x.k === 'n' ? FAINT : INK, x.a, x.w - 2 * PAD);
      });
      if (gstT) { line(ML, y, ML, y + h, '#9ca3af', 0.7); C.forEach(function (x) { line(x.x + x.w, y, x.x + x.w, y + h, '#9ca3af', 0.7); }); if (last) line(ML, y + h, ML + CW, y + h, '#9ca3af', 0.7); }
      else if (T === 'minimal' && last) line(ML, y + h, ML + CW, y + h, RULE, 0.6);
      y += h;
    }
    function itemsTable() {
      var hs = gstT ? 7.5 : 8;
      if (!room(22 + 30)) newPage();
      tableHeader(C, hs);
      var lines = c.lines.filter(function (L) { return String(L.item.name || '').trim() || String(L.item.desc || '').trim() || L.gross; });
      if (!lines.length) { text('No items yet', ML + CW / 2, y + 20, 9, 'R', FAINT, 'center'); y += 32; if (gstT) rect(ML, y - 32, CW, 32, null, '#9ca3af', 0.7); return; }
      lines.forEach(function (L, idx) {
        var rl = rowLines(L), lh = BS * 1.4, pad = 2 * (gstT ? 5 : 7), h = rl.length * lh + pad;
        var zebra = (T === 'corporate' || T === 'creative') && idx % 2 === 1;
        if (room(h)) { drawRow(L, 0, rl, zebra, true, true); return; }
        var maxLines = Math.floor((BOTTOM - TOP - 60 - pad) / lh);
        if (rl.length <= maxLines) { /* never split a normal row: move it */
          if (gstT) line(ML, y, ML + CW, y, '#9ca3af', 0.7);
          newPage(); tableHeader(C, hs); drawRow(L, 0, rl, zebra, true, true); return;
        }
        /* a single row taller than a page: split its description lines */
        var first = true;
        while (rl.length) {
          var fit = Math.floor((BOTTOM - y - pad) / lh);
          if (fit < 3) { newPage(); tableHeader(C, hs); continue; }
          var part = rl.splice(0, fit); drawRow(L, 0, part, zebra, first, !rl.length); first = false;
          if (rl.length) { newPage(); tableHeader(C, hs); }
        }
      });
    }

    /* ============ totals ============ */
    function totalRows() {
      return summaryRows(inv, c).map(function (r) {
        var v = r[1] < 0n ? '-' + mny(-r[1]) : (r[3] ? '+' : '') + mny(r[1]);
        return [r[0], v, r[2]];
      });
    }
    function totalsBlock(x, w, dry) {
      var R = totalRows(), size = 8.8, lh = 15, yy = y, h = 0;
      var labW = w - 100;
      R.forEach(function (r) {
        var ll = wrap(r[0], 'R', size, labW), hh = Math.max(lh, ll.length * 11 + 4);
        if (!dry) {
          if (r[2] === 'sub') line(x, yy + 1, x + w, yy + 1, RULE, 0.5);
          ll.forEach(function (l, i) { text(l, x, yy + 11 + i * 11, size, 'R', r[2] === 'note' ? FAINT : MUTED); });
          text(r[1], x + w, yy + 11, size, r[2] === 'sub' ? 'B' : 'R', r[2] === 'note' ? FAINT : INK, 'right', 96);
        }
        yy += hh; h += hh;
      });
      /* grand total bar */
      var gh = 30;
      if (!dry) {
        var fill = T === 'minimal' ? null : T === 'gst' ? mix(P, '#ffffff', 0.9) : P, tc = fill && T !== 'gst' ? onColor(P) : P;
        if (fill) rect(x - 8, yy + 4, w + 16, gh - 4, fill, null, 0, T === 'creative' ? 8 : 0); else line(x, yy + 3, x + w, yy + 3, P, 1.2);
        text(c.rc ? 'Total (excl. GST)' : 'Total', x, yy + 21, 10.5, 'B', tc);
        text(mny(c.grand), x + w, yy + 21, 11.5, 'B', tc, 'right', w - 70);
      }
      yy += gh + 4; h += gh + 4;
      if (c.paid || c.status === 'partial' || c.status === 'paid') {
        if (!dry) { text('Amount paid', x, yy + 11, size, 'R', MUTED); text('-' + mny(c.paid), x + w, yy + 11, size, 'R', INK, 'right', 96); }
        yy += lh; h += lh;
        if (!dry) { text('Balance due', x, yy + 13, 10, 'B', INK); text(mny(c.balance), x + w, yy + 13, 10.5, 'B', INK, 'right', w - 70); }
        yy += lh + 6; h += lh + 6;
      }
      return h;
    }
    function wordsBlock(x, w, dry) {
      if (!SH.words) return 0;
      var s = amountInWords(c.grand, cur), lines = wrap(s, 'B', 8.5, w), h = 12 + lines.length * 11.5 + 6;
      if (!dry) { text('Amount in words', x, y + 8, 7.5, 'B', A); para(lines, x, y + 12, 8.5, 'B', INK, 11.5); }
      return h;
    }
    function payLines() {
      var p = inv.payment, L = [];
      [['Method', p.method], ['Bank', p.bank], ['Account holder', p.holder], ['Account no.', p.account],
        ['IFSC', p.ifsc ? String(p.ifsc).toUpperCase() : ''], ['SWIFT / BIC', p.swift ? String(p.swift).toUpperCase() : ''],
        ['UPI ID', p.upi], ['Pay online', p.link]].forEach(function (r) { if (String(r[1] || '').trim()) L.push(r); });
      return L;
    }
    function payBlock(x, w, dry) {
      if (!SH.payment) return 0;
      var L = payLines(), ins = String(inv.payment.instructions || '').trim();
      if (!L.length && !ins) return 0;
      var h = 14, labW = 72, yy = y + 14;
      L.forEach(function (r) {
        var vl = wrap(String(r[1]), 'R', 8.3, w - labW);
        if (!dry) { text(r[0], x, yy + 8.5, 8.3, 'R', FAINT); para(vl, x + labW, yy, 8.3, r[0] === 'Account no.' || r[0] === 'UPI ID' ? 'B' : 'R', INK, 11); }
        yy += vl.length * 11 + 1; h += vl.length * 11 + 1;
      });
      if (ins) { var il = wrap(ins, 'R', 8.3, w); if (!dry) para(il, x, yy + 3, 8.3, 'R', MUTED, 11); h += il.length * 11 + 5; }
      if (!dry) text('Payment details', x, y + 8, 7.5, 'B', A);
      return h + 6;
    }
    function summary() {
      /* left column: amount in words + payment details; right: totals. Kept together. */
      var tw = gstT ? 230 : 220, gap = 26, lw = CW - tw - gap, xr = ML + CW - tw, xl = ML;
      var hR = totalsBlock(xr, tw, true), y0;
      var hW = wordsBlock(xl, lw, true), hP = payBlock(xl, lw, true);
      var hL = hW + (hW && hP ? 10 : 0) + hP, h = Math.max(hR, hL) + 8;
      if (h > BOTTOM - TOP - 40) { ensure(hR + 8); y0 = y; totalsBlock(xr, tw); y = y0 + hR + 8; ensure(hW); y0 = y; wordsBlock(xl, CW); y += hW + 6; ensure(hP); y0 = y; payBlock(xl, CW); y = y0 + hP; return; }
      ensure(h + 14);
      y += 14; y0 = y;
      totalsBlock(xr, tw);
      if (hW) { wordsBlock(xl, lw); y += hW + (hP ? 10 : 0); }
      if (hP) payBlock(xl, lw);
      y = y0 + h;
    }
    /* GST: HSN/SAC-wise tax summary (or a rate-wise summary for other tax modes) */
    function taxSummary() {
      if (!SH.taxSummary || c.mode === 'none' || !c.taxable) return;
      if (!c.gst && c.byRate.length < 2 && !gstT) return;
      var rows = c.gst ? c.byHsn : c.byRate, stl = inv.tax.gst.stLabel === 'UTGST' ? 'UTGST' : 'SGST';
      var TC = [];
      if (c.gst) TC.push({ k: 'hsn', l: 'HSN/SAC', w: 70, a: 'left' });
      TC.push({ k: 'taxable', l: c.gst ? 'Taxable value' : 'Amount', w: 0, a: 'right' });
      if (c.gst && c.intra) { TC.push({ k: 'cr', l: 'CGST %', w: 44, a: 'right' }, { k: 'ca', l: 'CGST', w: 66, a: 'right' }, { k: 'sr', l: stl + ' %', w: 44, a: 'right' }, { k: 'sa', l: stl, w: 66, a: 'right' }); }
      else if (c.gst) { TC.push({ k: 'ir', l: 'IGST %', w: 50, a: 'right' }, { k: 'ia', l: 'IGST', w: 80, a: 'right' }); }
      else { TC.push({ k: 'tr', l: (inv.tax.label || 'Tax') + ' %', w: 60, a: 'right' }, { k: 'ta', l: inv.tax.label || 'Tax', w: 80, a: 'right' }); }
      TC.push({ k: 'tt', l: 'Total tax', w: 76, a: 'right' });
      var fx = TC.reduce(function (s, x) { return s + x.w; }, 0), fl = TC.filter(function (x) { return !x.w; })[0]; fl.w = CW - fx;
      var xx = ML; TC.forEach(function (x) { x.x = xx; xx += x.w; });
      function val(r, k) {
        var half = fmtDec(r.rate / 2n, 4) + '%';
        return { hsn: r.hsn || '\u2014', taxable: fmtNum(r.taxable, cur.d, cur.indian), cr: half, ca: fmtNum(r.c, cur.d, cur.indian), sr: half, sa: fmtNum(r.s, cur.d, cur.indian),
          ir: fmtDec(r.rate, 4) + '%', ia: fmtNum(r.i, cur.d, cur.indian), tr: fmtDec(r.rate, 4) + '%', ta: fmtNum(r.t, cur.d, cur.indian), tt: fmtNum(r.t, cur.d, cur.indian) }[k];
      }
      var rh = 16, size = 7.8, title = c.gst ? 'Tax summary (HSN/SAC-wise)' : 'Tax summary';
      if (!room(18 + 20 + rh * Math.min(rows.length + 1, 4))) newPage();
      y += 4; text(title, ML, y + 8, 7.5, 'B', A); y += 14;
      var grid = '#9ca3af';
      function hdr() {
        rect(ML, y, CW, 18, mix(P, '#ffffff', 0.92), grid, 0.6);
        TC.forEach(function (x) { text(x.l, x.a === 'right' ? x.x + x.w - 5 : x.x + 5, y + 12, 7.3, 'B', P, x.a); });
        y += 18;
      }
      hdr();
      var all = rows.concat([{ total: true }]);
      all.forEach(function (r) {
        if (!room(rh)) { newPage(); hdr(); }
        var tot = r.total, key = tot ? 'B' : 'R';
        if (tot) rect(ML, y, CW, rh, LIGHT);
        TC.forEach(function (x) {
          var s;
          if (tot) s = { hsn: 'Total', taxable: fmtNum(c.taxable, cur.d, cur.indian), ca: fmtNum(c.tax.c, cur.d, cur.indian), sa: fmtNum(c.tax.s, cur.d, cur.indian), ia: fmtNum(c.tax.i, cur.d, cur.indian), ta: fmtNum(c.tax.t, cur.d, cur.indian), tt: fmtNum(c.tax.t, cur.d, cur.indian) }[x.k] || '';
          else s = val(r, x.k);
          text(s, x.a === 'right' ? x.x + x.w - 5 : x.x + 5, y + 11, size, key, INK, x.a, x.w - 10);
        });
        line(ML, y + rh, ML + CW, y + rh, grid, 0.5); line(ML, y, ML, y + rh, grid, 0.5); line(ML + CW, y, ML + CW, y + rh, grid, 0.5);
        y += rh;
      });
      y += 8;
    }
    function textBlock(title, body, w) {
      body = String(body || '').trim(); if (!body) return;
      w = w || CW;
      var lines = wrap(body, 'R', 8.3, w), lh = 11.2;
      if (!room(14 + Math.min(lines.length, 3) * lh)) newPage();
      text(title, ML, y + 8, 7.5, 'B', A); y += 13;
      lines.forEach(function (l) { if (!room(lh)) newPage(); text(l, ML, y + 8.3, 8.3, 'R', MUTED); y += lh; });
      y += 10;
    }
    function textBlockH(body, w) { body = String(body || '').trim(); return body ? 13 + wrap(body, 'R', 8.3, w).length * 11.2 + 10 : 0; }
    var SIGN_W = 190, SIGN_H = 92;
    function hasSign() { return (SH.signature && imgs.signature) || (SH.stamp && imgs.stamp) || (gstT && inv.seller.name); }
    function signAt(yTop) {
      var sig = SH.signature && imgs.signature, st = SH.stamp && imgs.stamp;
      var label = String(inv.signLabel || '').trim(), w = SIGN_W, x = ML + CW - w, yy = yTop + 6;
      if (inv.seller.name) text('For ' + inv.seller.name, x + w, yy + 9, 8.5, 'B', INK, 'right', w);
      if (st) { var sd = fitImg(imgs.stamp, 76, 64); image('stamp', x - sd.w + 30, yy + 14, sd.w, sd.h); }
      if (sig) { var dd = fitImg(imgs.signature, 150, 48); image('signature', x + w - dd.w, yy + 16 + (48 - dd.h), dd.w, dd.h); }
      line(x + 30, yy + 70, x + w, yy + 70, '#9ca3af', 0.6);
      text(label || 'Authorised signatory', x + w, yy + 81, 8, 'R', MUTED, 'right');
    }
    /* Notes and terms on the left with the signature on the right; if that does not fit, one after another */
    function closing() {
      var blocks = [];
      if (c.rc) blocks.push(['Reverse charge', 'Tax on this supply is payable by the recipient on a reverse charge basis.']);
      if (SH.notes && String(inv.notes || '').trim()) blocks.push(['Notes', inv.notes]);
      if (SH.terms && String(inv.terms || '').trim()) blocks.push(['Terms & conditions', inv.terms]);
      var sign = hasSign(), lw = sign ? CW - SIGN_W - 50 : CW;
      var hl = blocks.reduce(function (a, b) { return a + textBlockH(b[1], lw); }, 0), h = Math.max(hl, sign ? SIGN_H + 6 : 0);
      if (sign && h <= BOTTOM - TOP - 60) {
        if (!room(h)) newPage();
        var y0 = y; signAt(y0);
        blocks.forEach(function (b) { textBlock(b[0], b[1], lw); });
        y = y0 + h; return;
      }
      blocks.forEach(function (b) { textBlock(b[0], b[1], CW); });
      if (sign) { if (!room(SIGN_H + 6)) newPage(); signAt(y); y += SIGN_H + 6; }
    }

    /* ============ build ============ */
    newPage();
    ({ minimal: headerMinimal, corporate: headerCorporate, creative: headerCreative, gst: headerGst })[T]();
    itemsTable();
    summary();
    taxSummary();
    closing();

    /* footers */
    var foot = SH.footer ? String(inv.footer || '').trim() : '';
    pages.forEach(function (p) {
      pg = p;
      var fy = PH - (gstT ? 30 : 34);
      if (foot || (SH.pageNumbers && pages.length > 1)) line(ML, fy - 10, ML + CW, fy - 10, RULE, 0.5);
      if (foot) { var fl = wrap(foot, 'R', 7.5, CW - 90).slice(0, 2); fl.forEach(function (l, i) { text(l, ML, fy + i * 9.5, 7.5, 'R', FAINT); }); }
      if (SH.pageNumbers && pages.length > 1) text('Page ' + p.n + ' of ' + pages.length, ML + CW, fy, 7.5, 'R', FAINT, 'right');
      if (T === 'gst' && pages.length > 0) {}
    });
    return { pages: pages, W: PW, H: PH, template: T, primary: P, accent: A };
  }

  /* ------------------------------------------------------------------ PDF */
  /* L: pdf-lib, fk: fontkit, fontBytes: { R, B, AR? } ArrayBuffers,
     images: { logo|signature|stamp: { bytes: Uint8Array, mime } } */
  async function writePdf(L, fk, out, fontBytes, images, meta) {
    var doc = await L.PDFDocument.create();
    doc.registerFontkit(fk);
    var used = {}, embedded = {}, imgCache = {};
    out.pages.forEach(function (p) { p.ops.forEach(function (o) { if (o.t === 'text') used[o.f] = 1; if (o.t === 'img') used['img:' + o.k] = 1; }); });
    for (var k in used) {
      if (k.indexOf('img:') === 0) {
        var key = k.slice(4), im = images[key]; if (!im) continue;
        imgCache[key] = im.mime === 'image/jpeg' ? await doc.embedJpg(im.bytes) : await doc.embedPng(im.bytes);
      } else embedded[k] = await doc.embedFont(fontBytes[k], { subset: true, features: k === 'AR' ? AR_FEATURES : FEATURES });
    }
    function col(h) { var c = hexRgb(h); return L.rgb(c[0] / 255, c[1] / 255, c[2] / 255); }
    function rr(o) { /* rounded rectangle path in top-down coordinates */
      var x = o.x, y = o.y, w = o.w, h = o.h, r = Math.min(o.r, w / 2, h / 2), k = 0.5523 * r;
      return 'M' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'C' + (x + w - r + k) + ' ' + y + ' ' + (x + w) + ' ' + (y + r - k) + ' ' + (x + w) + ' ' + (y + r) +
        'V' + (y + h - r) + 'C' + (x + w) + ' ' + (y + h - r + k) + ' ' + (x + w - r + k) + ' ' + (y + h) + ' ' + (x + w - r) + ' ' + (y + h) +
        'H' + (x + r) + 'C' + (x + r - k) + ' ' + (y + h) + ' ' + x + ' ' + (y + h - r + k) + ' ' + x + ' ' + (y + h - r) +
        'V' + (y + r) + 'C' + x + ' ' + (y + r - k) + ' ' + (x + r - k) + ' ' + y + ' ' + (x + r) + ' ' + y + 'Z';
    }
    out.pages.forEach(function (p) {
      var page = doc.addPage([out.W, out.H]), H = out.H;
      p.ops.forEach(function (o) {
        if (o.t === 'rect') {
          if (o.r > 0) {
            var opt = { x: 0, y: H };
            if (o.fill) opt.color = col(o.fill);
            if (o.stroke) { opt.borderColor = col(o.stroke); opt.borderWidth = o.lw; }
            page.drawSvgPath(rr(o), opt);
          } else {
            var ro = { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h };
            if (o.fill) ro.color = col(o.fill); else ro.opacity = 0;
            if (o.stroke) { ro.borderColor = col(o.stroke); ro.borderWidth = o.lw; ro.borderOpacity = 1; }
            page.drawRectangle(ro);
          }
        } else if (o.t === 'line') {
          page.drawLine({ start: { x: o.x1, y: H - o.y1 }, end: { x: o.x2, y: H - o.y2 }, thickness: o.lw, color: col(o.c) });
        } else if (o.t === 'circle') {
          page.drawEllipse({ x: o.cx, y: H - o.cy, xScale: o.r, yScale: o.r, color: col(o.fill) });
        } else if (o.t === 'img') {
          if (imgCache[o.k]) page.drawImage(imgCache[o.k], { x: o.x, y: H - o.y - o.h, width: o.w, height: o.h });
        } else if (o.t === 'text') {
          page.drawText(o.s, { x: o.x, y: H - o.y, size: o.size, font: embedded[o.f], color: col(o.c) });
        }
      });
    });
    meta = meta || {};
    doc.setTitle(meta.title || 'Invoice', { showInWindowTitleBar: true });
    if (meta.author) doc.setAuthor(meta.author);
    doc.setSubject(meta.subject || 'Invoice');
    doc.setCreator('Tarumak Studio Invoice Generator');
    doc.setProducer('Tarumak Studio (pdf-lib)');
    doc.setCreationDate(new Date()); doc.setModificationDate(new Date());
    return doc.save();
  }

  var api = {
    CURRENCIES: CURRENCIES, GST_RATES: GST_RATES, STATES: STATES, TERMS: TERMS, TEMPLATES: TEMPLATES,
    stateName: stateName, newItem: newItem, blank: blank, uid: uid, dec: dec, fmtDec: fmtDec, fmtNum: fmtNum, money: money,
    currencyOf: currencyOf, calc: calc, summaryRows: summaryRows, amountInWords: amountInWords, words: words, gstinCheck: gstinCheck, check: check,
    clean: clean, addDays: addDays, fmtDate: fmtDate, Measurer: Measurer, layout: layout, writePdf: writePdf,
    FEATURES: FEATURES, AR_FEATURES: AR_FEATURES, mix: mix, onColor: onColor, validHex: validHex, PW: PW, PH: PH, RX: RX
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TarumakInvoiceCore = api;
})(typeof window !== 'undefined' ? window : this);
