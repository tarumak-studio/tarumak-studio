/* pdfeditor-core.js — PDF Editor text engine (Tarumak Studio)
 *
 * Loaded by pdfeditor-engine.js (only on /edit-pdf). No DOM use, so the
 * same code runs in Node for the automated tests.
 *
 * What it does
 * 1. Reads a page's content stream (the drawing instructions) into a
 *    list of operators, keeping each operator's byte range.
 * 2. Replays the text instructions with the PDF text state (CTM, Tm,
 *    Tf, Tc, Tw, Tz, Ts, Tr, colour) and the font's real widths, so
 *    every text-showing operator gets an exact position and advance.
 * 3. Joins operators that sit on one baseline in one font into "lines"
 *    the user can edit, and decodes them to Unicode (ToUnicode CMap or
 *    the font's encoding). Anything it cannot read reliably is marked
 *    not editable, with the reason.
 * 4. Applies edits by REMOVING the original text-showing operators from
 *    the stream (each is swapped for an empty TJ with the same advance,
 *    so the rest of the line does not move) and drawing the new text at
 *    the same baseline: in the original embedded font when it has every
 *    character needed, otherwise in the closest standard font. All other
 *    bytes of the stream are kept exactly as they were.
 */
(function (root) {
  'use strict';

  /* ── Tokenizer ─────────────────────────────────────────────────── */
  function isWS(c) { return c === 0 || c === 9 || c === 10 || c === 12 || c === 13 || c === 32; }
  function isDelim(c) { return c === 40 || c === 41 || c === 60 || c === 62 || c === 91 || c === 93 || c === 123 || c === 125 || c === 47 || c === 37; }
  function latin1(b) { var s = ''; for (var i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, Math.min(b.length, i + 8192))); return s; }

  function Lexer(b) { this.b = b; this.p = 0; }
  Lexer.prototype.skip = function () {
    var b = this.b, n = b.length;
    while (this.p < n) {
      var c = b[this.p];
      if (isWS(c)) this.p++;
      else if (c === 37) { while (this.p < n && b[this.p] !== 10 && b[this.p] !== 13) this.p++; }
      else break;
    }
  };
  Lexer.prototype.next = function () {
    this.skip();
    var b = this.b, n = b.length;
    if (this.p >= n) return null;
    var c = b[this.p], s = this.p;
    if (c === 47) {
      this.p++; var nm = '';
      while (this.p < n) {
        c = b[this.p]; if (isWS(c) || isDelim(c)) break;
        if (c === 35 && this.p + 2 < n) { var hx = parseInt(String.fromCharCode(b[this.p + 1], b[this.p + 2]), 16); if (!isNaN(hx)) { nm += String.fromCharCode(hx); this.p += 3; continue; } }
        nm += String.fromCharCode(c); this.p++;
      }
      return { k: 'N', v: nm, s: s };
    }
    if (c === 40) {
      this.p++; var depth = 1, arr = [];
      while (this.p < n) {
        c = b[this.p++];
        if (c === 92) {
          var d = b[this.p++];
          if (d === 110) arr.push(10); else if (d === 114) arr.push(13); else if (d === 116) arr.push(9);
          else if (d === 98) arr.push(8); else if (d === 102) arr.push(12);
          else if (d === 13) { if (b[this.p] === 10) this.p++; }
          else if (d === 10) { /* line continuation */ }
          else if (d >= 48 && d <= 55) { var o = d - 48; for (var k = 0; k < 2 && b[this.p] >= 48 && b[this.p] <= 55; k++) o = o * 8 + b[this.p++] - 48; arr.push(o & 255); }
          else if (d !== undefined) arr.push(d);
          continue;
        }
        if (c === 40) depth++;
        else if (c === 41) { if (!--depth) break; }
        arr.push(c);
      }
      return { k: 's', v: new Uint8Array(arr), s: s };
    }
    if (c === 60) {
      if (b[this.p + 1] === 60) { this.p += 2; return { k: '<<', s: s }; }
      this.p++; var hex = [];
      while (this.p < n && b[this.p] !== 62) { var h = b[this.p++]; if (!isWS(h)) hex.push(h); }
      this.p++;
      if (hex.length % 2) hex.push(48);
      var u = new Uint8Array(hex.length / 2);
      for (var i = 0; i < u.length; i++) u[i] = parseInt(String.fromCharCode(hex[2 * i], hex[2 * i + 1]), 16) || 0;
      return { k: 's', v: u, hex: true, s: s };
    }
    if (c === 62 && b[this.p + 1] === 62) { this.p += 2; return { k: '>>', s: s }; }
    if (c === 91 || c === 93 || c === 123 || c === 125) { this.p++; return { k: String.fromCharCode(c), s: s }; }
    var t = '';
    while (this.p < n) { c = b[this.p]; if (isWS(c) || isDelim(c)) break; t += String.fromCharCode(c); this.p++; }
    if (!t) { this.p++; return { k: '?', s: s }; }
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return { k: 'n', v: parseFloat(t), s: s };
    if (/^[+-]*[\d.]+$/.test(t)) { var m = /^([+-]*)(.*)$/.exec(t), neg = (m[1].match(/-/g) || []).length % 2; return { k: 'n', v: (neg ? -1 : 1) * (parseFloat(m[2]) || 0), s: s }; }
    if (t === 'true' || t === 'false' || t === 'null') return { k: 'b', v: t === 'true' ? true : t === 'false' ? false : null, s: s };
    return { k: 'o', v: t, s: s };
  };

  /* Content stream -> [{op, args, s, e}] with byte ranges. */
  function parseOps(bytes) {
    var lx = new Lexer(bytes), ops = [], stack = [], start = -1, tok;
    function val(t) {
      if (t.k === '[') { var a = []; for (;;) { var x = lx.next(); if (!x || x.k === ']') break; a.push(val(x)); } return a; }
      if (t.k === '<<') { var d = {}; for (;;) { var kx = lx.next(); if (!kx || kx.k === '>>') break; var vx = lx.next(); if (!vx) break; if (kx.k === 'N') d[kx.v] = val(vx); } return d; }
      if (t.k === 'N') return { name: t.v };
      return t.v;
    }
    while ((tok = lx.next())) {
      if (!stack.length) start = tok.s;
      if (tok.k === 'o') {
        var op = { op: tok.v, args: stack, s: start, e: lx.p };
        if (tok.v === 'BI') {
          for (;;) { var kx = lx.next(); if (!kx) break; if (kx.k === 'o' && kx.v === 'ID') break; var vx = lx.next(); if (!vx) break; val(vx); }
          var b = bytes, n = b.length, q = lx.p + 1, found = -1;
          for (; q < n - 1; q++) if (b[q] === 69 && b[q + 1] === 73 && isWS(b[q - 1]) && (q + 2 >= n || isWS(b[q + 2]) || isDelim(b[q + 2]))) { found = q; break; }
          lx.p = found < 0 ? n : found + 2; op.e = lx.p;
        }
        ops.push(op); stack = []; continue;
      }
      if (tok.k === ']' || tok.k === '>>' || tok.k === '?' || tok.k === '}' ) continue;
      if (tok.k === '{') continue;
      stack.push(val(tok));
    }
    return ops;
  }

  /* ── Matrices: PDF [a b c d e f], row vector convention ───────── */
  function mul(m, n) {
    return [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
      m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
  }
  function apply(m, x, y) { return [x * m[0] + y * m[2] + m[4], x * m[1] + y * m[3] + m[5]]; }
  function inv(m) {
    var det = m[0] * m[3] - m[1] * m[2]; if (!det) return null;
    return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det, (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
  }

  /* ── Encodings ─────────────────────────────────────────────────── */
  var WIN_HI = { 128: 0x20AC, 130: 0x201A, 131: 0x0192, 132: 0x201E, 133: 0x2026, 134: 0x2020, 135: 0x2021, 136: 0x02C6, 137: 0x2030, 138: 0x0160, 139: 0x2039, 140: 0x0152, 142: 0x017D,
    145: 0x2018, 146: 0x2019, 147: 0x201C, 148: 0x201D, 149: 0x2022, 150: 0x2013, 151: 0x2014, 152: 0x02DC, 153: 0x2122, 154: 0x0161, 155: 0x203A, 156: 0x0153, 158: 0x017E, 159: 0x0178 };
  function winAnsi(code) {
    if (code >= 32 && code < 127) return code;
    if (code >= 160 && code <= 255) return code;
    return WIN_HI[code] || 0;
  }
  var WIN_UNI = {}; (function () { for (var c = 32; c < 256; c++) { var u = winAnsi(c); if (u) WIN_UNI[u] = c; } })();
  var GNAMES = ('space exclam quotedbl numbersign dollar percent ampersand quotesingle parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at ' +
    'A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore grave a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde').split(' ');
  var GN_HI = ('Euro - quotesinglbase florin quotedblbase ellipsis dagger daggerdbl circumflex perthousand Scaron guilsinglleft OE - Zcaron - - quoteleft quoteright quotedblleft quotedblright bullet endash emdash tilde trademark scaron guilsinglright oe - zcaron Ydieresis ' +
    'nbspace exclamdown cent sterling currency yen brokenbar section dieresis copyright ordfeminine guillemotleft logicalnot sfthyphen registered macron degree plusminus twosuperior threesuperior acute mu paragraph periodcentered cedilla onesuperior ordmasculine guillemotright onequarter onehalf threequarters questiondown ' +
    'Agrave Aacute Acircumflex Atilde Adieresis Aring AE Ccedilla Egrave Eacute Ecircumflex Edieresis Igrave Iacute Icircumflex Idieresis Eth Ntilde Ograve Oacute Ocircumflex Otilde Odieresis multiply Oslash Ugrave Uacute Ucircumflex Udieresis Yacute Thorn germandbls ' +
    'agrave aacute acircumflex atilde adieresis aring ae ccedilla egrave eacute ecircumflex edieresis igrave iacute icircumflex idieresis eth ntilde ograve oacute ocircumflex otilde odieresis divide oslash ugrave uacute ucircumflex udieresis yacute thorn ydieresis').split(' ');
  var GLYPH = { fi: 0xFB01, fl: 0xFB02, ff: 0xFB00, ffi: 0xFB03, ffl: 0xFB04, minus: 0x2212, dotlessi: 0x131, Lslash: 0x141, lslash: 0x142, hyphen: 45, space: 32, nbspace: 160, sfthyphen: 173, middot: 183, quotesingle: 39 };
  (function () {
    GNAMES.forEach(function (n, i) { if (!(n in GLYPH)) GLYPH[n] = 32 + i; });
    GN_HI.forEach(function (n, i) { if (n !== '-' && !(n in GLYPH)) GLYPH[n] = winAnsi(128 + i); });
  })();
  function glyphUni(n) {
    if (GLYPH[n]) return String.fromCharCode(GLYPH[n]);
    var m = /^uni([0-9A-Fa-f]{4})/.exec(n) || /^u([0-9A-Fa-f]{4,6})$/.exec(n);
    if (m) return String.fromCodePoint(parseInt(m[1], 16));
    var base = n.split('.')[0]; if (base !== n && GLYPH[base]) return String.fromCharCode(GLYPH[base]);
    return null;
  }
  function baseEncoding(name, code) {
    if (code < 32) return null;
    if (name === 'WinAnsiEncoding') { var u = winAnsi(code); return u ? String.fromCharCode(u) : null; }
    if (code < 127) {
      if (name === 'StandardEncoding') { if (code === 39) return '’'; if (code === 96) return '‘'; }
      return String.fromCharCode(code);
    }
    return null;   /* upper half of Standard/MacRoman: not decoded */
  }

  function utf16(hex) {
    if (hex.length <= 2) return String.fromCharCode(parseInt(hex || '0', 16));
    var u = []; for (var i = 0; i + 3 < hex.length; i += 4) u.push(parseInt(hex.substr(i, 4), 16));
    return String.fromCharCode.apply(null, u);
  }
  function parseToUnicode(bytes) {
    var s = latin1(bytes), map = {}, m, x;
    var reC = /beginbfchar([\s\S]*?)endbfchar/g, reR = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((m = reC.exec(s))) { var r1 = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]*)>/g; while ((x = r1.exec(m[1]))) map[parseInt(x[1], 16)] = utf16(x[2]); }
    while ((m = reR.exec(s))) {
      var r2 = /<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(<[0-9a-fA-F]*>|\[[^\]]*\])/g;
      while ((x = r2.exec(m[1]))) {
        var lo = parseInt(x[1], 16), hi = parseInt(x[2], 16);
        if (hi < lo || hi - lo > 65535) continue;
        if (x[3][0] === '[') {
          var items = x[3].match(/<([0-9a-fA-F]*)>/g) || [];
          for (var i = 0; i < items.length && lo + i <= hi; i++) map[lo + i] = utf16(items[i].slice(1, -1));
        } else {
          var h = x[3].slice(1, -1), first = utf16(h);
          var pre = first.slice(0, -1), last = first.charCodeAt(first.length - 1);
          for (var c = lo; c <= hi; c++) map[c] = pre + String.fromCharCode(last + c - lo);
        }
      }
    }
    return map;
  }

  /* ── Standard 14 font names (for fonts without /Widths) ───────── */
  function std14(base) {
    var b = base.replace(/^[A-Z]{6}\+/, '').replace(/[\s_]/g, '');
    var bold = /bold|black|heavy/i.test(b), ital = /italic|oblique/i.test(b);
    var fam = /^(Helvetica|Arial)/i.test(b) ? 'Helvetica' : /^Times|^TimesNewRoman/i.test(b) ? 'Times' : /^Courier/i.test(b) ? 'Courier' :
      /^Symbol$/i.test(b) ? 'Symbol' : /^ZapfDingbats$/i.test(b) ? 'ZapfDingbats' : null;
    if (!fam) return null;
    if (fam === 'Symbol' || fam === 'ZapfDingbats') return fam;
    if (fam === 'Times') return 'Times-' + (bold && ital ? 'BoldItalic' : bold ? 'Bold' : ital ? 'Italic' : 'Roman');
    return fam + (bold && ital ? '-BoldOblique' : bold ? '-Bold' : ital ? '-Oblique' : '');
  }

  /* ════════════════════════════════════════════════════════════════
     Core bound to one pdf-lib namespace (plain pdf-lib or the cantoo
     fork, whichever opened the document).
     ════════════════════════════════════════════════════════════════ */
  function Core(L) {
    var PN = function (k) { return L.PDFName.of(k); };
    function look(ctx, o) { return o instanceof L.PDFRef ? ctx.lookup(o) : o; }
    function dget(ctx, d, k) { if (!d || !(d instanceof L.PDFDict)) return undefined; return look(ctx, d.get(PN(k))); }
    function nm(o) { if (!(o instanceof L.PDFName)) return null; return o.decodeText ? o.decodeText() : o.asString().slice(1); }
    function num(o, def) { return o instanceof L.PDFNumber ? o.asNumber() : def; }
    function arr(ctx, o) { o = look(ctx, o); if (!(o instanceof L.PDFArray)) return null; var a = []; for (var i = 0; i < o.size(); i++) a.push(look(ctx, o.get(i))); return a; }
    function streamBytes(s) {
      if (!s) return null;
      if (s instanceof L.PDFRawStream) return L.decodePDFRawStream(s).decode();
      if (s.getUnencodedContents) return s.getUnencodedContents();
      if (s.getContents) return s.getContents();
      return null;
    }

    var stdCache = {};
    /* Metrics doc for standard fonts with no /Widths. */
    async function prepareStd() {
      if (prepareStd.done) return;
      var d = await L.PDFDocument.create();
      var names = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique', 'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic', 'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'];
      for (var i = 0; i < names.length; i++) stdCache[names[i]] = await d.embedFont(names[i]);
      prepareStd.done = true;
    }

    /* Font dictionary -> description used for decoding, widths and edits. */
    function readFont(ctx, dict, resName) {
      var F = { res: resName, ok: true, why: '', twoByte: false, widths: {}, dw: 0, toUni: null, fromUni: null, asc: 0.8, desc: -0.2,
        base: '', clean: '', subset: false, embedded: false, flags: 0, bold: false, italic: false, serif: false, mono: false, wOK: true, type3: false, fm: 0.001 };
      if (!(dict instanceof L.PDFDict)) { F.ok = false; F.why = 'its font is missing'; F.wOK = false; return F; }
      var sub = nm(dget(ctx, dict, 'Subtype')) || '';
      F.base = nm(dget(ctx, dict, 'BaseFont')) || '';
      F.clean = F.base.replace(/^[A-Z]{6}\+/, '');
      F.subset = /^[A-Z]{6}\+/.test(F.base);
      var fd, encName = null, diffs = null;
      if (sub === 'Type0') {
        F.twoByte = true;
        var enc = dget(ctx, dict, 'Encoding'); encName = nm(enc);
        if (encName !== 'Identity-H') { F.ok = false; F.why = encName === 'Identity-V' ? 'it is vertical text' : 'its font uses a character encoding this editor cannot read'; }
        var dfs = arr(ctx, dict.get(PN('DescendantFonts'))), cid = dfs && dfs[0];
        fd = dget(ctx, cid, 'FontDescriptor');
        F.dw = num(dget(ctx, cid, 'DW'), 1000) / 1000;
        var W = arr(ctx, cid && cid.get(PN('W')));
        if (W) for (var i = 0; i < W.length;) {
          var first = num(W[i], 0), nx = W[i + 1];
          if (nx instanceof L.PDFArray) { for (var j = 0; j < nx.size(); j++) F.widths[first + j] = num(look(ctx, nx.get(j)), 0) / 1000; i += 2; }
          else { var last = num(nx, first), w = num(W[i + 2], 0) / 1000; if (last - first < 70000) for (var c = first; c <= last; c++) F.widths[c] = w; i += 3; }
        }
      } else {
        if (sub === 'Type3') {
          F.type3 = true; F.ok = false; F.why = 'its font is drawn as shapes (Type 3)';
          var fmA = arr(ctx, dict.get(PN('FontMatrix'))); F.fm = fmA ? num(fmA[0], 0.001) : 0.001;
        }
        fd = dget(ctx, dict, 'FontDescriptor');
        var fc = num(dget(ctx, dict, 'FirstChar'), 0), ws = arr(ctx, dict.get(PN('Widths')));
        var miss = num(dget(ctx, fd, 'MissingWidth'), 0) / 1000;
        F.dw = miss;
        if (ws) { for (var k = 0; k < ws.length; k++) F.widths[fc + k] = num(ws[k], 0) * (F.type3 ? F.fm : 0.001); }
        var en = dget(ctx, dict, 'Encoding');
        if (en instanceof L.PDFName) encName = nm(en);
        else if (en instanceof L.PDFDict) {
          encName = nm(dget(ctx, en, 'BaseEncoding'));
          var da = arr(ctx, en.get(PN('Differences')));
          if (da) { diffs = {}; var code = 0; da.forEach(function (x) { if (x instanceof L.PDFNumber) code = x.asNumber(); else if (x instanceof L.PDFName) diffs[code++] = nm(x); }); }
        }
        if (!ws) {
          var sn = std14(F.base);
          if (sn && stdCache[sn]) {
            var sf = stdCache[sn];
            for (var cc = 32; cc < 256; cc++) {
              var uu = encName === 'WinAnsiEncoding' || !encName ? winAnsi(cc) : (baseEncoding(encName, cc) || '').charCodeAt(0);
              if (!encName && cc === 39) uu = 0x2019; if (!encName && cc === 96) uu = 0x2018;
              if (uu) { try { F.widths[cc] = sf.widthOfTextAtSize(String.fromCharCode(uu), 1000) / 1000; } catch (e) {} }
            }
            if (!encName) encName = 'StandardEncoding';
          } else if (!F.type3) { F.wOK = false; F.ok = false; F.why = 'its character widths are not in the file'; }
        }
      }
      if (fd instanceof L.PDFDict) {
        F.flags = num(dget(ctx, fd, 'Flags'), 0);
        var a = num(dget(ctx, fd, 'Ascent'), 0) / 1000, d = num(dget(ctx, fd, 'Descent'), 0) / 1000;
        if (a > 0.3 && a < 1.5) F.asc = a; if (d < 0 && d > -0.6) F.desc = d;
        F.embedded = !!(dget(ctx, fd, 'FontFile') || dget(ctx, fd, 'FontFile2') || dget(ctx, fd, 'FontFile3'));
        var fw = num(dget(ctx, fd, 'FontWeight'), 0), ia = num(dget(ctx, fd, 'ItalicAngle'), 0);
        if (fw >= 600) F.bold = true; if (ia) F.italic = true;
      }
      var ln = F.clean.toLowerCase();
      if (/bold|black|heavy|semibold|demi/.test(ln) || (F.flags & 262144)) F.bold = true;
      if (/italic|oblique/.test(ln) || (F.flags & 64)) F.italic = true;
      F.mono = /courier|mono|consol|menlo|typewriter/.test(ln) || !!(F.flags & 1);
      F.serif = !F.mono && !/sans|arial|helvet|verdana|tahoma|calibri|segoe|roboto|open|lato|noto ?sans/.test(ln) &&
        (/times|serif|georgia|garamond|cambria|roman|minion|palatino|book|baskerville/.test(ln) || !!(F.flags & 2));
      /* Unicode mapping */
      var tu = dget(ctx, dict, 'ToUnicode');
      if (tu && !(tu instanceof L.PDFName)) { try { F.toUni = parseToUnicode(streamBytes(tu)); } catch (e) { F.toUni = null; } }
      if (!F.twoByte && !F.type3) {
        var symbolic = (F.flags & 4) && !(F.flags & 32);
        var map = {};
        for (var q = 0; q < 256; q++) {
          var g = diffs && diffs[q] ? glyphUni(diffs[q]) : null;
          if (!g && !(diffs && diffs[q])) g = baseEncoding(encName || (symbolic ? '' : 'StandardEncoding'), q);
          if (g) map[q] = g;
        }
        if (F.toUni) { for (var key in F.toUni) map[key] = F.toUni[key]; }
        else if (symbolic && !encName && !diffs) { F.ok = false; F.why = 'it uses a symbol font'; }
        F.toUni = map;
        if (/^(Symbol|ZapfDingbats)$/.test(F.clean)) { F.ok = false; F.why = 'it uses a symbol font'; }
      }
      if (F.twoByte && !F.toUni && F.ok) { F.ok = false; F.why = 'its font has no character map, so the text cannot be read'; }
      /* reverse map: character -> code, for writing with the original font */
      if (F.toUni) {
        F.fromUni = {};
        Object.keys(F.toUni).map(Number).sort(function (x, y) { return x - y; }).forEach(function (code) {
          var ch = F.toUni[code]; if (ch && Array.from(ch).length === 1 && !(ch in F.fromUni)) F.fromUni[ch] = code;
        });
      }
      return F;
    }
    function fontW(F, code) { var w = F.widths[code]; return w === undefined ? F.dw : w; }

    function pageContent(doc, page) {
      var ctx = doc.context, c = page.node.get(PN('Contents'));
      c = look(ctx, c);
      var parts = [];
      if (c instanceof L.PDFArray) { for (var i = 0; i < c.size(); i++) { var s = look(ctx, c.get(i)); var b = streamBytes(s); if (b) parts.push(b); } }
      else if (c) { var bb = streamBytes(c); if (bb) parts.push(bb); }
      var len = parts.reduce(function (a, p) { return a + p.length + 1; }, 0), out = new Uint8Array(len), o = 0;
      parts.forEach(function (p) { out.set(p, o); o += p.length; out[o++] = 10; });
      return out;
    }

    /* ── Page analysis ───────────────────────────────────────────── */
    function analyze(doc, pageIndex) {
      var ctx = doc.context, page = doc.getPage(pageIndex);
      var content = pageContent(doc, page);
      var res = page.node.Resources ? page.node.Resources() : look(ctx, page.node.get(PN('Resources')));
      var fontDict = dget(ctx, res, 'Font'), xoDict = dget(ctx, res, 'XObject'), csDict = dget(ctx, res, 'ColorSpace');
      var fonts = {}, flags = { xobjText: 0, images: 0, invisible: 0, total: 0 };
      function getFont(name) {
        if (name in fonts) return fonts[name];
        var ref = fontDict && fontDict.get(PN(name));
        return (fonts[name] = readFont(ctx, look(ctx, ref), name));
      }
      function csKind(name) {
        if (name === 'DeviceGray' || name === 'G') return 1; if (name === 'DeviceRGB' || name === 'RGB') return 3; if (name === 'DeviceCMYK' || name === 'CMYK') return 4;
        var cs = dget(ctx, csDict, name);
        if (cs instanceof L.PDFArray) { var t = nm(look(ctx, cs.get(0))); if (t === 'ICCBased') { var st = look(ctx, cs.get(1)); var n = st && st.dict ? num(look(ctx, st.dict.get(PN('N'))), 0) : 0; return n === 1 || n === 3 || n === 4 ? n : 0; }
          if (t === 'CalRGB') return 3; if (t === 'CalGray') return 1; }
        if (cs instanceof L.PDFName) return csKind(nm(cs));
        return 0;
      }
      function xobj(name) {
        var x = dget(ctx, xoDict, name); if (!x || !x.dict) return;
        var st = nm(look(ctx, x.dict.get(PN('Subtype'))));
        if (st === 'Image') flags.images++;
        else if (st === 'Form') { try { var b = streamBytes(x); if (b && /\bBT\b/.test(latin1(b))) flags.xobjText++; } catch (e) {} }
      }
      var ops = parseOps(content);
      var runs = interpret(ops, content, getFont, csKind, xobj, flags);
      var units = group(runs);
      return { content: content, ops: ops, runs: runs, units: units, flags: flags };
    }

    function src(content, op) { return latin1(content.subarray(op.s, op.e)); }

    function cmyk(c, m, y, k) { return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)]; }
    function interpret(ops, content, getFont, csKind, xobj, flags) {
      var gs = { ctm: [1, 0, 0, 1, 0, 0], font: null, fname: '', size: 0, Tc: 0, Tw: 0, Th: 1, TL: 0, Ts: 0, Tr: 0,
        fill: '', rgb: [0, 0, 0], csn: 1, csSrc: '', stroke: '', scsSrc: '', lw: '', gsn: '' };
      var stack = [], Tm = null, Tlm = null, lost = false, runs = [], bt = 0;
      function clone(g) { var o = {}; for (var k in g) o[k] = g[k]; return o; }
      function nums(a) { return a.map(function (x) { return typeof x === 'number' ? x : 0; }); }
      function setFillComps(a) {
        var v = nums(a.filter(function (x) { return typeof x === 'number'; }));
        if (gs.csn === 1 && v.length >= 1) gs.rgb = [v[0], v[0], v[0]];
        else if (gs.csn === 3 && v.length >= 3) gs.rgb = v.slice(0, 3);
        else if (gs.csn === 4 && v.length >= 4) gs.rgb = cmyk(v[0], v[1], v[2], v[3]);
        else gs.rgb = [0, 0, 0];
      }
      for (var i = 0; i < ops.length; i++) {
        var o = ops[i], a = o.args, n;
        switch (o.op) {
          case 'q': stack.push(clone(gs)); break;
          case 'Q': if (stack.length) gs = stack.pop(); break;
          case 'cm': if (a.length >= 6) gs.ctm = mul(nums(a.slice(-6)), gs.ctm); break;
          case 'BT': Tm = [1, 0, 0, 1, 0, 0]; Tlm = Tm.slice(); lost = false; bt++; break;
          case 'ET': Tm = Tlm = null; break;
          case 'Tf': if (a.length >= 2) { gs.fname = a[0] && a[0].name; gs.size = +a[1] || 0; gs.font = gs.fname ? getFont(gs.fname) : null; } break;
          case 'Tc': gs.Tc = +a[0] || 0; break;
          case 'Tw': gs.Tw = +a[0] || 0; break;
          case 'Tz': gs.Th = (+a[0] || 0) / 100; break;
          case 'TL': gs.TL = +a[0] || 0; break;
          case 'Ts': gs.Ts = +a[0] || 0; break;
          case 'Tr': gs.Tr = +a[0] || 0; break;
          case 'Td': case 'TD':
            if (!Tlm) { Tlm = [1, 0, 0, 1, 0, 0]; }
            if (o.op === 'TD') gs.TL = -(+a[1] || 0);
            Tlm = mul([1, 0, 0, 1, +a[0] || 0, +a[1] || 0], Tlm); Tm = Tlm.slice(); lost = false; break;
          case 'Tm': if (a.length >= 6) { Tlm = nums(a.slice(-6)); Tm = Tlm.slice(); lost = false; } break;
          case 'T*': Tlm = mul([1, 0, 0, 1, 0, -gs.TL], Tlm || [1, 0, 0, 1, 0, 0]); Tm = Tlm.slice(); lost = false; break;
          case 'g': gs.csn = 1; gs.fill = src(content, o); gs.csSrc = ''; setFillComps(a); break;
          case 'rg': gs.csn = 3; gs.fill = src(content, o); gs.csSrc = ''; setFillComps(a); break;
          case 'k': gs.csn = 4; gs.fill = src(content, o); gs.csSrc = ''; setFillComps(a); break;
          case 'cs': gs.csSrc = src(content, o); gs.fill = gs.csSrc; gs.csn = a[0] && a[0].name ? csKind(a[0].name) : 0; gs.rgb = gs.csn === 4 ? [0, 0, 0] : [0, 0, 0]; break;
          case 'sc': case 'scn': gs.fill = (gs.csSrc ? gs.csSrc + ' ' : '') + src(content, o); setFillComps(a); break;
          case 'G': case 'RG': case 'K': gs.stroke = src(content, o); gs.scsSrc = ''; break;
          case 'CS': gs.scsSrc = src(content, o); gs.stroke = gs.scsSrc; break;
          case 'SC': case 'SCN': gs.stroke = (gs.scsSrc ? gs.scsSrc + ' ' : '') + src(content, o); break;
          case 'w': gs.lw = src(content, o); break;
          case 'gs': gs.gsn = src(content, o); break;
          case 'Do': if (a[0] && a[0].name) xobj(a[0].name); break;
          case 'BI': flags.images++; break;
          case "'": case '"': case 'Tj': case 'TJ':
            if (!Tm) { Tm = [1, 0, 0, 1, 0, 0]; Tlm = Tm.slice(); }
            if (o.op === '"') { gs.Tw = +a[0] || 0; gs.Tc = +a[1] || 0; }
            if (o.op === "'" || o.op === '"') { Tlm = mul([1, 0, 0, 1, 0, -gs.TL], Tlm); Tm = Tlm.slice(); lost = false; }
            var F = gs.font, items = o.op === 'TJ' ? (Array.isArray(a[a.length - 1]) ? a[a.length - 1] : []) : [a[a.length - 1]];
            var Tfs = gs.size, Th = gs.Th, x = 0, text = '', unknown = 0, gaps = [];
            var Tm0 = Tm.slice();
            for (var t = 0; t < items.length; t++) {
              var it = items[t];
              if (typeof it === 'number') { var dx = -it / 1000 * Tfs * Th; if (dx > 0.2 * Tfs && text && !/\s$/.test(text)) { text += ' '; } x += dx; continue; }
              if (!(it instanceof Uint8Array) || !F) continue;
              var step = F.twoByte ? 2 : 1;
              for (var p = 0; p + step - 1 < it.length; p += step) {
                var code = step === 2 ? (it[p] << 8) | it[p + 1] : it[p];
                var w = fontW(F, code), ch = F.toUni ? F.toUni[code] : null;
                if (ch == null) { unknown++; ch = '�'; }
                text += ch;
                x += (w * Tfs + gs.Tc + (step === 1 && code === 32 ? gs.Tw : 0)) * Th;
              }
            }
            flags.total++;
            if (gs.Tr === 3 || gs.Tr === 7) flags.invisible++;
            runs.push({ i: i, s: o.s, e: o.e, op: o.op, args: a, F: F, fname: gs.fname, Tfs: Tfs, Tc: gs.Tc, Tw: gs.Tw, Th: Th, Ts: gs.Ts, Tr: gs.Tr,
              Tm0: Tm0, ctm: gs.ctm.slice(), adv: x, text: text, unknown: unknown, fill: gs.fill, rgb: gs.rgb.slice(), stroke: gs.stroke, lw: gs.lw, gsn: gs.gsn,
              lost: lost || !F || !F.wOK, bt: bt });
            if (!F || !F.wOK) lost = true;
            Tm = mul([1, 0, 0, 1, x, 0], Tm);
            break;
        }
      }
      return runs;
    }

    /* ── Lines (editable units) ─────────────────────────────────── */
    function similar(M) {
      var sx = Math.hypot(M[0], M[1]), sy = Math.hypot(M[2], M[3]);
      if (!sx || !sy) return false;
      var det = M[0] * M[3] - M[1] * M[2];
      if (det <= 0) return false;
      return Math.abs(M[0] / sx - M[3] / sy) < 0.02 && Math.abs(M[1] / sx + M[2] / sy) < 0.02;
    }
    function group(runs) {
      var units = [], cur = null;
      runs.forEach(function (r) {
        var M = mul(r.Tm0, r.ctm);
        if (cur) {
          var last = cur.runs[cur.runs.length - 1];
          var same = last.F === r.F && Math.abs(last.Tfs - r.Tfs) < 1e-6 && last.fill === r.fill && last.Tr === r.Tr && last.Th === r.Th && last.Tc === r.Tc && last.Tw === r.Tw && last.Ts === r.Ts && !r.lost;
          if (same) {
            var Mi = inv(cur.M), M0 = cur.M;
            if (Mi && Math.abs(M[0] - M0[0]) + Math.abs(M[1] - M0[1]) + Math.abs(M[2] - M0[2]) + Math.abs(M[3] - M0[3]) < 1e-3 * (Math.abs(M0[0]) + Math.abs(M0[3]) + 1e-9)) {
              var pt = apply(Mi, M[4], M[5]);       /* new run origin, in the unit's text space */
              var gap = pt[0] - cur.adv;
              if (Math.abs(pt[1]) < 0.02 * Math.max(1, r.Tfs) && gap > -0.3 * r.Tfs && gap < 1.2 * r.Tfs) {
                if (gap > 0.2 * r.Tfs && !/\s$/.test(cur.text) && !/^\s/.test(r.text)) cur.text += ' ';
                cur.text += r.text; cur.adv = pt[0] + r.adv; cur.runs.push(r); cur.unknown += r.unknown;
                return;
              }
            }
          }
        }
        cur = { runs: [r], M: M, text: r.text, adv: r.adv, unknown: r.unknown, F: r.F };
        units.push(cur);
      });
      var out = [];
      units.forEach(function (u) {
        if (!u.text.replace(/\s/g, '')) return;
        var r = u.runs[0], F = u.F;
        u.id = out.length;
        u.Tfs = r.Tfs; u.Ts = r.Ts; u.Tr = r.Tr; u.Th = r.Th; u.rgb = r.rgb;
        u.size = r.Tfs * Math.hypot(u.M[2], u.M[3]);
        u.text = u.text.replace(/\s+$/, '').replace(/^\s+/, function (m) { return ''; });
        u.ok = true; u.why = '';
        if (!F) { u.ok = false; u.why = 'its font could not be found'; }
        else if (!F.ok) { u.ok = false; u.why = F.why; }
        else if (u.runs.some(function (x) { return x.lost; })) { u.ok = false; u.why = 'its position could not be worked out exactly'; }
        else if (u.unknown) { u.ok = false; u.why = 'some of its characters cannot be read'; }
        else if (r.Tr === 3 || r.Tr === 7) { u.ok = false; u.why = 'it is invisible text (for example an OCR layer over a scan)'; u.invisible = true; }
        else if (r.Tr > 3) { u.ok = false; u.why = 'it is used as a clipping shape'; }
        else if (!similar(u.M)) { u.ok = false; u.why = 'it is stretched, skewed or mirrored'; }
        else if (!(r.Tfs > 0)) { u.ok = false; u.why = 'it has no font size'; }
        out.push(u);
      });
      return out;
    }

    /* Box of a unit in PDF user space: 4 corners (bl, br, tr, tl). */
    function unitCorners(u) {
      var F = u.F || { asc: 0.8, desc: -0.2 }, y0 = u.Ts + F.desc * u.Tfs, y1 = u.Ts + F.asc * u.Tfs;
      return [apply(u.M, 0, y0), apply(u.M, u.adv, y0), apply(u.M, u.adv, y1), apply(u.M, 0, y1)];
    }

    /* ── Writing edits ───────────────────────────────────────────── */
    function fmt(v) { var s = (Math.round(v * 10000) / 10000).toString(); return s === '-0' ? '0' : s; }
    function pdfName(n) { return '/' + n.replace(/[^!-~]|[#()<>\[\]{}\/%]/g, function (c) { var h = c.charCodeAt(0).toString(16).toUpperCase(); return '#' + (h.length < 2 ? '0' + h : h); }); }
    function spacer(r) {
      var k = r.Tfs * r.Th;
      var tj = '[' + fmt(k ? -r.adv * 1000 / k : 0) + '] TJ';
      if (r.op === "'") return 'T* ' + tj;
      if (r.op === '"') return fmt(+r.args[0] || 0) + ' Tw ' + fmt(+r.args[1] || 0) + ' Tc T* ' + tj;
      return tj;
    }
    /* Can the original font write `text`? Returns codes or null. */
    function encodeOriginal(F, text) {
      if (!F || !F.ok || !F.fromUni || F.type3) return null;
      var codes = [], chars = Array.from(text);
      for (var i = 0; i < chars.length; i++) {
        var c = F.fromUni[chars[i]];
        if (c === undefined && chars[i] === ' ') return null;
        if (c === undefined) return null;
        if (F.widths[c] === undefined && !F.twoByte) return null;
        if (F.twoByte && F.widths[c] === undefined && chars[i] !== ' ') return null;
        codes.push(c);
      }
      return codes;
    }
    function codesAdvance(F, codes, Tfs, Tc, Tw, Th) {
      var x = 0; codes.forEach(function (c) { x += (fontW(F, c) * Tfs + Tc + (!F.twoByte && c === 32 ? Tw : 0)) * Th; }); return x;
    }
    function hexCodes(F, codes) {
      return '<' + codes.map(function (c) { var h = c.toString(16).toUpperCase(); var len = F.twoByte ? 4 : 2; while (h.length < len) h = '0' + h; return h; }).join('') + '>';
    }
    function hexRgb(h) { var m = /^#?([0-9a-f]{6})$/i.exec(h || ''); if (!m) return null; var v = parseInt(m[1], 16); return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; }

    /* Standard font that best matches the original. */
    function stdFor(F, bold, italic) {
      var fam = F && F.mono ? 'Courier' : F && F.serif ? 'Times' : 'Helvetica';
      if (fam === 'Times') return 'Times-' + (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : 'Roman');
      return fam + (bold && italic ? '-BoldOblique' : bold ? '-Bold' : italic ? '-Oblique' : '');
    }
    function winAnsiOK(text) { for (var i = 0; i < text.length; i++) { var c = text.charCodeAt(i); if (!WIN_UNI[c] && c !== 32) return false; } return true; }

    /* Decide how an edit will be written (no side effects).
       ed = {text, size?, color?, align:'left'|'center'|'right', font:'auto'|'standard', bold?, italic?} */
    function plan(u, ed) {
      var F = u.F, text = ed.text, k = ed.size ? ed.size / u.size : 1;
      var bold = ed.bold != null ? ed.bold : F.bold, italic = ed.italic != null ? ed.italic : F.italic;
      var styleChanged = (ed.bold != null && ed.bold !== F.bold) || (ed.italic != null && ed.italic !== F.italic);
      var codes = ed.font === 'standard' || styleChanged ? null : encodeOriginal(F, text);
      if (codes) return { mode: 'original', codes: codes, k: k, label: F.clean || 'original font' };
      var why = ed.font === 'standard' ? 'you chose a standard font' : styleChanged ? 'bold/italic changed' :
        !F.embedded && !F.fromUni ? 'the original font cannot be reused' : 'the embedded font does not contain every character you typed';
      if (winAnsiOK(text)) { var sn = stdFor(F, bold, italic); return { mode: 'standard', std: sn, k: k, label: sn.replace('-Roman', '').replace('-', ' '), why: why }; }
      return { mode: 'unicode', k: k, bold: bold, italic: italic, label: 'Noto Sans' + (bold ? ' Bold' : '') + (italic ? ' Italic' : ''), why: why + ' (Unicode text)' };
    }

    /* Build the replacement content for one page.
       edits: [{uid, text, size, color, align, font, bold, italic}]
       Returns {bytes, draws:[{text, x, y, size, rotate, rgb, plan}]} — draws
       are fallback-font texts for the caller to draw with pdf-lib. */
    function buildContent(A, edits) {
      var reps = [], tail = '', draws = [];
      edits.forEach(function (ed) {
        var u = A.units[ed.uid]; if (!u || !u.ok) return;
        u.runs.forEach(function (r) { reps.push({ s: r.s, e: r.e, str: spacer(r) }); });
        var text = ed.text.replace(/[\r\n\t]+/g, ' ');
        if (!text.trim()) return;
        var P = plan(u, ed), r0 = u.runs[0], sx = Math.hypot(u.M[0], u.M[1]);
        var rgb = ed.color ? hexRgb(ed.color) : null;
        if (P.mode === 'original') {
          var Tfs = u.Tfs * P.k;
          var newAdv = codesAdvance(u.F, P.codes, Tfs, r0.Tc, r0.Tw, r0.Th);
          var dx = ed.align === 'right' ? u.adv - newAdv : ed.align === 'center' ? (u.adv - newAdv) / 2 : 0;
          var M = mul([1, 0, 0, 1, dx, 0], u.M);
          tail += 'q ' + (r0.gsn ? r0.gsn + ' ' : '') + 'BT ' + (rgb ? fmt(rgb[0]) + ' ' + fmt(rgb[1]) + ' ' + fmt(rgb[2]) + ' rg ' : (r0.fill ? r0.fill + ' ' : '')) +
            (r0.Tr === 1 || r0.Tr === 2 ? (r0.stroke ? r0.stroke + ' ' : '') + (r0.lw ? r0.lw + ' ' : '') : '') +
            fmt(r0.Tr) + ' Tr ' + pdfName(u.F.res) + ' ' + fmt(Tfs) + ' Tf ' + fmt(r0.Tc) + ' Tc ' + fmt(r0.Tw) + ' Tw ' + fmt(r0.Th * 100) + ' Tz ' + fmt(r0.Ts) + ' Ts ' +
            M.map(fmt).join(' ') + ' Tm ' + hexCodes(u.F, P.codes) + ' Tj ET Q\n';
          draws.push({ plan: P, uid: ed.uid, width: newAdv * sx, dx: dx * sx });
        } else {
          var size = u.size * P.k;
          var dir = [u.M[0] / sx, u.M[1] / sx];
          var o = apply(u.M, 0, u.Ts);
          draws.push({ plan: P, uid: ed.uid, text: text, size: size, origin: o, dir: dir, oldW: u.adv * sx, align: ed.align || 'left',
            rotate: Math.atan2(u.M[1], u.M[0]) * 180 / Math.PI, rgb: rgb || u.rgb, F: u.F });
        }
      });
      reps.sort(function (a, b) { return a.s - b.s; });
      var c = A.content, parts = [], pos = 0, enc = function (s) { var u8 = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u8[i] = s.charCodeAt(i) & 255; return u8; };
      parts.push(enc('q\n'));
      reps.forEach(function (r) { if (r.s < pos) return; parts.push(c.subarray(pos, r.s)); parts.push(enc(r.str)); pos = r.e; });
      parts.push(c.subarray(pos));
      parts.push(enc('\nQ\n' + tail));
      var len = parts.reduce(function (a, p) { return a + p.length; }, 0), out = new Uint8Array(len), o2 = 0;
      parts.forEach(function (p) { out.set(p, o2); o2 += p.length; });
      return { bytes: out, draws: draws };
    }

    /* Apply edits to a pdf-lib page. fonts(planOrStd) -> Promise<PDFFont>. */
    async function applyEdits(doc, page, A, edits, getFont) {
      if (!edits.length) return [];
      var B = buildContent(A, edits);
      var stream = doc.context.flateStream(B.bytes);
      page.node.set(PN('Contents'), doc.context.register(stream));
      for (var i = 0; i < B.draws.length; i++) {
        var d = B.draws[i]; if (d.plan.mode === 'original') continue;
        var font = await getFont(d.plan);
        var w = font.widthOfTextAtSize(d.text, d.size);
        var dx = d.align === 'right' ? d.oldW - w : d.align === 'center' ? (d.oldW - w) / 2 : 0;
        d.width = w; d.dx = dx;
        page.drawText(d.text, { x: d.origin[0] + d.dir[0] * dx, y: d.origin[1] + d.dir[1] * dx, size: d.size, font: font,
          color: L.rgb(d.rgb[0], d.rgb[1], d.rgb[2]), rotate: L.degrees(d.rotate) });
      }
      return B.draws;
    }

    return { prepareStd: prepareStd, analyze: analyze, unitCorners: unitCorners, plan: plan, buildContent: buildContent, applyEdits: applyEdits,
      pageContent: pageContent, readFont: readFont, winAnsiOK: winAnsiOK, std14: std14 };
  }

  var api = { Core: Core, parseOps: parseOps, parseToUnicode: parseToUnicode, mul: mul, apply: apply, inv: inv, winAnsi: winAnsi, glyphUni: glyphUni };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TarumakPdfCore = api;
})(typeof window !== 'undefined' ? window : this);
