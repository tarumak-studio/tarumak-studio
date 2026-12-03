/* ================================================================
   TARUMAK STUDIO — contrast-engine.js
   Colour Contrast Checker (WCAG 2.x). Loaded on demand by the stub in
   developer-tools.js. Exposes window.TarumakContrast(panel, env) and,
   under Node, the pure colour maths for tests (module.exports).

   The contrast maths follows WCAG 2.x exactly:
     - each sRGB channel is divided by 255 and linearised
       (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ^ 2.4);
       WCAG's text gives 0.03928, the sRGB standard 0.04045 — no 8-bit
       value lies between them, so both give identical results here,
     - L = 0.2126 R + 0.7152 G + 0.0722 B,
     - ratio = (L1 + 0.05) / (L2 + 0.05), L1 the lighter colour.
   Pass/fail compares the unrounded ratio with the threshold: WCAG does
   not round, so 4.499:1 fails 4.5:1. The ratio shown is truncated to two
   decimals for the same reason (it never displays 4.50 for a failing pair).
   ================================================================ */
(function (root) {
  'use strict';

  /* ---------- colour maths ---------- */
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lin(c8) { var c = c8 / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function luminance(c) { return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b); }
  function contrast(a, b) {
    var l1 = luminance(a), l2 = luminance(b);
    if (l1 < l2) { var t = l1; l1 = l2; l2 = t; }
    return (l1 + 0.05) / (l2 + 0.05);
  }
  function fmtRatio(r) { return (Math.floor(r * 100 + 1e-9) / 100).toFixed(2); }

  /* Composite a translucent foreground over an opaque background in sRGB,
     the way browsers paint it, rounded to the 8-bit result on screen. */
  function blend(fg, bg) {
    var a = fg.a === undefined ? 1 : fg.a;
    if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
    return { r: Math.round(fg.r * a + bg.r * (1 - a)), g: Math.round(fg.g * a + bg.g * (1 - a)), b: Math.round(fg.b * a + bg.b * (1 - a)), a: 1 };
  }

  function hex2(n) { return n.toString(16).padStart(2, '0'); }
  function toHex(c) { return ('#' + hex2(c.r) + hex2(c.g) + hex2(c.b)).toUpperCase(); }
  function toHex8(c) { return toHex(c) + (c.a !== undefined && c.a < 1 ? hex2(Math.round(c.a * 255)).toUpperCase() : ''); }

  function rgbToHsl(c) {
    var r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b), h = 0, s = 0, l = (max + min) / 2, d = max - min;
    if (d) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }
  function hslToRgb(h, s, l) {
    h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return { r: Math.round(f(0) * 255), g: Math.round(f(8) * 255), b: Math.round(f(4) * 255), a: 1 };
  }
  function round1(v) { return Math.round(v * 10) / 10; }
  function hslParts(c) { var x = rgbToHsl(c); return { h: round1(x.h) % 360, s: round1(x.s), l: round1(x.l) }; }
  function fmtRgb(c) { return c.a !== undefined && c.a < 1 ? 'rgba(' + c.r + ', ' + c.g + ', ' + c.b + ', ' + c.a + ')' : 'rgb(' + c.r + ', ' + c.g + ', ' + c.b + ')'; }
  function fmtHsl(c) { var x = hslParts(c); return c.a !== undefined && c.a < 1 ? 'hsla(' + x.h + ', ' + x.s + '%, ' + x.l + '%, ' + c.a + ')' : 'hsl(' + x.h + ', ' + x.s + '%, ' + x.l + '%)'; }

  /* ---------- parsing ----------
     Accepts #RGB, #RGBA, #RRGGBB, #RRGGBBAA (with or without #), rgb()/rgba()
     with commas or spaces and an optional "/ alpha", hsl()/hsla() with deg,
     rad, grad or turn hues, a bare "r, g, b" triple, and CSS colour names
     (in the browser). Returns {r,g,b,a} or {error: message}. */
  var NUM = '[+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:e[+-]?\\d+)?';
  function alphaOf(s) {
    if (s === undefined || s === '') return 1;
    var m = String(s).trim().match(new RegExp('^(' + NUM + ')(%)?$', 'i'));
    if (!m) return NaN;
    var v = parseFloat(m[1]) / (m[2] ? 100 : 1);
    return v < 0 || v > 1 ? NaN : Math.round(v * 1000) / 1000;
  }
  function splitArgs(body) {
    var main = body, alpha;
    var slash = body.split('/');
    if (slash.length > 2) return null;
    if (slash.length === 2) { main = slash[0]; alpha = slash[1].trim(); }
    var parts = main.trim().split(/\s*,\s*|\s+/).filter(Boolean);
    if (slash.length === 1 && parts.length === 4) alpha = parts.pop();
    return { parts: parts, alpha: alpha };
  }
  function parseColor(input) {
    var str = String(input === undefined || input === null ? '' : input).trim();
    if (!str) return { error: 'Enter a colour, for example #1F2937, rgb(31, 41, 55) or hsl(215, 28%, 17%).' };
    var s = str.toLowerCase().replace(/;$/, '');
    var m = s.match(/^#?([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/);
    if (m) {
      var h = m[1];
      if (h.length <= 4) h = h.split('').map(function (x) { return x + x; }).join('');
      return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? Math.round(parseInt(h.slice(6, 8), 16) / 255 * 1000) / 1000 : 1 };
    }
    if (/^#/.test(s)) return { error: 'A HEX colour has 3, 4, 6 or 8 digits from 0–9 and A–F, for example #1F2937.' };
    var fn = s.match(/^(rgba?|hsla?)\(\s*(.*?)\s*\)$/);
    var bare = !fn && /^[\d.\s%,]+$/.test(s) ? s : null;
    if (fn || bare) {
      var kind = fn ? fn[1].slice(0, 3) : 'rgb';
      var args = splitArgs(fn ? fn[2] : bare);
      if (!args || args.parts.length !== 3) return { error: kind === 'rgb' ? 'RGB needs three values, for example rgb(31, 41, 55).' : 'HSL needs three values, for example hsl(215, 28%, 17%).' };
      var a = alphaOf(args.alpha);
      if (isNaN(a)) return { error: 'Opacity must be between 0 and 1, or 0% and 100%.' };
      if (kind === 'rgb') {
        var out = [];
        for (var i = 0; i < 3; i++) {
          var p = args.parts[i].match(new RegExp('^(' + NUM + ')(%)?$'));
          if (!p) return { error: '"' + args.parts[i] + '" is not a number. RGB values go from 0 to 255.' };
          var v = p[2] ? parseFloat(p[1]) / 100 * 255 : parseFloat(p[1]);
          if (v < 0 || v > 255.0001) return { error: 'RGB values go from 0 to 255 (or 0% to 100%).' };
          out.push(Math.round(v));
        }
        return { r: out[0], g: out[1], b: out[2], a: a };
      }
      var hm = args.parts[0].match(new RegExp('^(' + NUM + ')(deg|rad|grad|turn)?$'));
      if (!hm) return { error: 'The hue must be a number of degrees, for example 215.' };
      var hue = parseFloat(hm[1]) * ({ rad: 180 / Math.PI, grad: 0.9, turn: 360 }[hm[2]] || 1);
      var sl = [];
      for (var j = 1; j < 3; j++) {
        var q = args.parts[j].match(new RegExp('^(' + NUM + ')%?$'));
        if (!q) return { error: 'Saturation and lightness are percentages, for example hsl(215, 28%, 17%).' };
        var w = parseFloat(q[1]);
        if (w < 0 || w > 100) return { error: 'Saturation and lightness go from 0% to 100%.' };
        sl.push(w);
      }
      var c = hslToRgb(hue, sl[0], sl[1]); c.a = a;
      return c;
    }
    if (/^[a-z]+$/.test(s) && typeof document !== 'undefined') {
      if (s === 'transparent') return { error: 'Transparent has no colour of its own. Choose the colour that shows through.' };
      var probe = document.createElement('span');
      probe.style.color = s;
      if (probe.style.color) {
        document.body.appendChild(probe);
        var cs = getComputedStyle(probe).color; probe.remove();
        var cm = cs.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
        if (cm) return { r: Math.round(+cm[1]), g: Math.round(+cm[2]), b: Math.round(+cm[3]), a: 1 };
      }
    }
    return { error: 'That is not a colour this tool recognises. Try #1F2937, rgb(31, 41, 55), hsl(215, 28%, 17%) or a name such as navy.' };
  }

  /* ---------- suggestions (OKLCH) ----------
     A suggestion keeps the colour's hue and as much of its chroma as the
     sRGB gamut allows, and moves only its perceptual lightness (OKLab L)
     until the pair reaches the target. Each candidate is rounded to 8-bit
     and its ratio re-measured with the WCAG formula above. */
  function toLinear(c) { return [lin(c.r), lin(c.g), lin(c.b)]; }
  function toOklab(c) {
    var x = toLinear(c);
    var l = Math.cbrt(0.4122214708 * x[0] + 0.5363325363 * x[1] + 0.0514459929 * x[2]);
    var m = Math.cbrt(0.2119034982 * x[0] + 0.6806995451 * x[1] + 0.1073969566 * x[2]);
    var s = Math.cbrt(0.0883024619 * x[0] + 0.2817188376 * x[1] + 0.6299787005 * x[2]);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  function oklabToLinear(L, a, b) {
    var l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.2914855480 * b;
    l = l * l * l; m = m * m * m; s = s * s * s;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  function enc(v) { v = clamp(v, 0, 1); return Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255); }
  function inGamut(x) { return x[0] >= -1e-5 && x[0] <= 1 + 1e-5 && x[1] >= -1e-5 && x[1] <= 1 + 1e-5 && x[2] >= -1e-5 && x[2] <= 1 + 1e-5; }
  function fromOklch(L, C, h) {
    var a = Math.cos(h) * C, b = Math.sin(h) * C, x = oklabToLinear(L, a, b);
    if (!inGamut(x)) {
      var lo = 0, hi = C;
      for (var i = 0; i < 24; i++) { var mid = (lo + hi) / 2; if (inGamut(oklabToLinear(L, Math.cos(h) * mid, Math.sin(h) * mid))) lo = mid; else hi = mid; }
      x = oklabToLinear(L, Math.cos(h) * lo, Math.sin(h) * lo);
    }
    return { r: enc(x[0]), g: enc(x[1]), b: enc(x[2]), a: 1 };
  }
  function distance(a, b) { var p = toOklab(a), q = toOklab(b); return Math.sqrt((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) + (p[2] - q[2]) * (p[2] - q[2])); }

  /* The nearest colour (moving lightness one way) whose contrast with
     `other` is at least `target`, or null when that direction can't get there. */
  function adjust(colour, other, target, dir) {
    var lab = toOklab(colour), L0 = lab[0], C = Math.sqrt(lab[1] * lab[1] + lab[2] * lab[2]), h = Math.atan2(lab[2], lab[1]);
    if (C < 2e-4) C = 0; /* greys stay grey */
    var end = dir > 0 ? 1 : 0, steps = 400, prev = L0, found = null;
    for (var i = 1; i <= steps; i++) {
      var L = L0 + (end - L0) * i / steps, c = fromOklch(L, C, h);
      if (contrast(c, other) >= target) { found = L; break; }
      prev = L;
    }
    if (found === null) return null;
    var lo = prev, hi = found;
    for (var k = 0; k < 30; k++) { var mid = (lo + hi) / 2; if (contrast(fromOklch(mid, C, h), other) >= target) hi = mid; else lo = mid; }
    var best = fromOklch(hi, C, h);
    if (contrast(best, other) < target) best = fromOklch(found, C, h);
    return best;
  }
  /* Up to `max` distinct alternatives for `colour` against `other`. */
  function suggest(colour, other, targets, max) {
    var seen = {}, list = [];
    targets.forEach(function (t) {
      [-1, 1].forEach(function (dir) {
        var c = adjust(colour, other, t, dir);
        if (!c) return;
        var hx = toHex(c);
        if (seen[hx]) return;
        seen[hx] = 1;
        list.push({ colour: c, hex: hx, ratio: contrast(c, other), target: t, dir: luminance(c) > luminance(colour) ? 'lighter' : 'darker', dist: distance(c, colour) });
      });
    });
    list.sort(function (a, b) { return a.target - b.target || a.dist - b.dist; });
    return list.slice(0, max || 4);
  }

  var CRITERIA = [
    { id: 'aa-normal', level: 'AA', name: 'Normal text', min: 4.5, sc: '1.4.3' },
    { id: 'aa-large', level: 'AA', name: 'Large text', min: 3, sc: '1.4.3' },
    { id: 'aaa-normal', level: 'AAA', name: 'Normal text', min: 7, sc: '1.4.6' },
    { id: 'aaa-large', level: 'AAA', name: 'Large text', min: 4.5, sc: '1.4.6' },
    { id: 'ui', level: 'AA', name: 'UI components and graphics', min: 3, sc: '1.4.11' }
  ];
  function evaluate(ratio) { return CRITERIA.map(function (c) { return { id: c.id, level: c.level, name: c.name, min: c.min, sc: c.sc, pass: ratio >= c.min }; }); }

  var API = { parseColor: parseColor, luminance: luminance, contrast: contrast, fmtRatio: fmtRatio, blend: blend, toHex: toHex, toHex8: toHex8, rgbToHsl: rgbToHsl, hslToRgb: hslToRgb, hslParts: hslParts, fmtRgb: fmtRgb, fmtHsl: fmtHsl, suggest: suggest, adjust: adjust, evaluate: evaluate, CRITERIA: CRITERIA };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }

  /* ---------- UI ---------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var ICO = {
    swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M21 16l-4 4-4-4"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
    paste: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>',
    bad: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'
  };

  function colourBlock(id, title, hint) {
    return '<fieldset class="ccc-col" id="ccc-' + id + '">' +
      '<legend>' + title + ' <span>' + hint + '</span></legend>' +
      '<div class="ccc-top">' +
        '<input type="color" class="ccc-pick" data-f="pick" aria-label="' + title + ' colour picker">' +
        '<div class="ccc-hexw"><label for="ccc-' + id + '-hex">HEX</label><input type="text" id="ccc-' + id + '-hex" class="ccc-hex" data-f="hex" autocomplete="off" spellcheck="false" placeholder="#1F2937"></div>' +
        '<button type="button" class="btn btn-ghost ccc-ib" data-act="copy" data-fmt="hex" aria-label="Copy ' + title.toLowerCase() + ' HEX">' + ICO.copy + '</button>' +
        '<button type="button" class="btn btn-ghost ccc-ib" data-act="paste" aria-label="Paste a colour into ' + title.toLowerCase() + '">' + ICO.paste + '</button>' +
      '</div>' +
      '<div class="ccc-fmt"><span class="ccc-fl">RGB</span>' +
        '<input type="number" data-f="r" min="0" max="255" step="1" aria-label="' + title + ' red, 0 to 255">' +
        '<input type="number" data-f="g" min="0" max="255" step="1" aria-label="' + title + ' green, 0 to 255">' +
        '<input type="number" data-f="b" min="0" max="255" step="1" aria-label="' + title + ' blue, 0 to 255">' +
        '<button type="button" class="btn btn-ghost ccc-ib" data-act="copy" data-fmt="rgb" aria-label="Copy ' + title.toLowerCase() + ' RGB">' + ICO.copy + '</button></div>' +
      '<div class="ccc-fmt"><span class="ccc-fl">HSL</span>' +
        '<input type="number" data-f="h" min="0" max="360" step="any" aria-label="' + title + ' hue, 0 to 360 degrees">' +
        '<input type="number" data-f="s" min="0" max="100" step="any" aria-label="' + title + ' saturation, 0 to 100 percent">' +
        '<input type="number" data-f="l" min="0" max="100" step="any" aria-label="' + title + ' lightness, 0 to 100 percent">' +
        '<button type="button" class="btn btn-ghost ccc-ib" data-act="copy" data-fmt="hsl" aria-label="Copy ' + title.toLowerCase() + ' HSL">' + ICO.copy + '</button></div>' +
      '<p class="ccc-err" role="alert" aria-live="polite"></p>' +
      '<p class="ccc-note-a" hidden></p>' +
    '</fieldset>';
  }

  root.TarumakContrast = function (panel, env) {
    env = env || {};
    var toastFn = env.toast || root.toast || function () {};
    var state = { fg: { r: 99, g: 102, b: 241, a: 1 }, bg: { r: 255, g: 255, b: 255, a: 1 } };

    panel.innerHTML =
      '<div class="ccc">' +
        '<div class="ccc-pair">' +
          colourBlock('fg', 'Foreground', 'text or icon') +
          '<button type="button" class="btn btn-ghost ccc-swap" id="cccSwap" aria-label="Swap foreground and background colours">' + ICO.swap + '<span>Swap</span></button>' +
          colourBlock('bg', 'Background', 'behind it') +
        '</div>' +
        '<section class="ccc-card ccc-res" aria-labelledby="cccResH">' +
          '<div class="ccc-ratio"><h3 id="cccResH">Contrast ratio</h3><output id="cccRatio" aria-live="polite"></output><p id="cccSum"></p></div>' +
          '<ul class="ccc-list" id="cccList"></ul>' +
        '</section>' +
        '<section class="ccc-card" aria-labelledby="cccPrevH">' +
          '<div class="ccc-head"><h3 id="cccPrevH">Live preview</h3>' +
            '<div class="ccc-txt"><label>Heading <input type="text" id="cccHead" value="Readable by everyone" maxlength="80"></label>' +
            '<label>Text <input type="text" id="cccBody" value="Good contrast helps people with low vision, older screens and bright sunlight read your content." maxlength="240"></label></div></div>' +
          '<div class="ccc-prev" id="cccPrev">' +
            '<p class="ccc-pl">Heading <i>32px bold</i></p><h2 class="ccc-h" data-t="head"></h2>' +
            '<p class="ccc-pl">Large text <i>24px regular (18pt)</i></p><p class="ccc-lg" data-t="body"></p>' +
            '<p class="ccc-pl">Large bold text <i>18.7px bold (14pt)</i></p><p class="ccc-lgb" data-t="body"></p>' +
            '<p class="ccc-pl">Normal text <i>16px</i></p><p class="ccc-n" data-t="body"></p>' +
            '<p class="ccc-pl">Small text <i>13px</i></p><p class="ccc-sm" data-t="body"></p>' +
            '<p class="ccc-pl">Button and UI components <i>3:1 applies to their edges and icons</i></p>' +
            '<div class="ccc-ui">' +
              '<span class="ccc-pbtn" role="presentation">Get started</span>' +
              '<span class="ccc-pbtn ccc-pout" role="presentation">Learn more</span>' +
              '<span class="ccc-pin" role="presentation">name@example.com</span>' +
              '<span class="ccc-pchk" role="presentation"><b></b>Remember me</span>' +
              '<span class="ccc-pico" role="presentation"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></span>' +
              '<span class="ccc-plink" role="presentation">A text link</span>' +
            '</div>' +
          '</div>' +
          '<p class="ccc-cap">The preview is for looking only. The button uses the foreground as its fill and the background as its label.</p>' +
        '</section>' +
        '<section class="ccc-card" id="cccSugW" aria-labelledby="cccSugH"><h3 id="cccSugH">Accessible colour suggestions</h3><p class="ccc-sugi" id="cccSugI"></p><div class="ccc-sugg" id="cccSug"></div></section>' +
        '<details class="ccc-card ccc-about"><summary>What these results mean</summary>' +
          '<p><b>Large text</b> is at least 18pt (24px) regular or 14pt (about 18.7px) bold. Everything smaller is normal text. Thin or decorative fonts can need more contrast than the ratio suggests.</p>' +
          '<p><b>AA</b> (success criterion 1.4.3) asks for 4.5:1 for normal text and 3:1 for large text. <b>AAA</b> (1.4.6) asks for 7:1 and 4.5:1. <b>Non-text contrast</b> (1.4.11, WCAG 2.1) asks for 3:1 for the parts of buttons, form fields, focus indicators, icons and charts that people need to see to use them.</p>' +
          '<p>Which criterion applies depends on how the colours are used. Text in logos, disabled controls and pure decoration have no contrast requirement, and text over images or gradients must be checked against the lightest or darkest area behind it.</p>' +
          '<p>One passing colour pair does not make a page or website WCAG compliant. Compliance covers every criterion on every page, and contrast is only one of them.</p>' +
        '</details>' +
      '</div>';

    var $ = function (s) { return panel.querySelector(s); };
    var cols = { fg: $('#ccc-fg'), bg: $('#ccc-bg') };
    var prev = $('#cccPrev');

    function field(which, f) { return cols[which].querySelector('[data-f="' + f + '"]'); }
    function setErr(which, msg) { cols[which].querySelector('.ccc-err').textContent = msg || ''; cols[which].classList.toggle('ccc-bad', !!msg); }

    /* Write every format of `which` except the field the user is typing in. */
    function sync(which, except) {
      var c = state[which], hsl = hslParts(c);
      var vals = { pick: toHex(c).toLowerCase(), hex: toHex8(c), r: c.r, g: c.g, b: c.b, h: hsl.h, s: hsl.s, l: hsl.l };
      Object.keys(vals).forEach(function (k) { if (k !== except) field(which, k).value = vals[k]; });
      var note = cols[which].querySelector('.ccc-note-a');
      if (which === 'fg' && c.a < 1) {
        note.hidden = false;
        note.textContent = 'Opacity ' + Math.round(c.a * 100) + '%: checked as ' + toHex(blend(c, state.bg)) + ', the colour it shows over this background.';
      } else note.hidden = true;
    }

    function update() {
      var fg = blend(state.fg, state.bg), bg = state.bg, ratio = contrast(fg, bg), res = evaluate(ratio);
      $('#cccRatio').innerHTML = fmtRatio(ratio) + '<small>:1</small>';
      var aa = ratio >= 4.5, aaL = ratio >= 3, aaa = ratio >= 7;
      $('#cccSum').textContent = aaa ? 'Passes AA and AAA for all text sizes.' : aa ? 'Passes AA for all text. AAA needs 7:1 for normal text.' : aaL ? 'Fails AA for normal text. Passes only for large text and UI components.' : 'Fails AA for every text size and for UI components.';
      $('#cccRatio').className = aa ? 'ok' : aaL ? 'mid' : 'bad';
      $('#cccList').innerHTML = res.map(function (r) {
        return '<li class="' + (r.pass ? 'ok' : 'bad') + '"><span class="ccc-lv">' + r.level + '</span><span class="ccc-nm">' + r.name + '<small>' + r.min + ':1 · SC ' + r.sc + '</small></span><span class="ccc-pf">' + (r.pass ? ICO.ok + 'Pass' : ICO.bad + 'Fail') + '</span></li>';
      }).join('');
      var fgc = toHex(fg), bgc = toHex(bg);
      prev.style.setProperty('--ccc-fg', fgc);
      prev.style.setProperty('--ccc-bg', bgc);
      cols.fg.querySelector('legend').style.setProperty('--sw', fgc);
      cols.bg.querySelector('legend').style.setProperty('--sw', bgc);
      renderSuggestions(fg, bg, ratio);
    }

    function card(s, which) {
      var other = which === 'fg' ? 'background' : 'foreground';
      var lv = s.ratio >= 7 ? 'AAA' : 'AA';
      return '<div class="ccc-s">' +
        '<span class="ccc-sw" style="background:' + (which === 'fg' ? state.bg && toHex(state.bg) : s.hex) + ';color:' + (which === 'fg' ? s.hex : toHex(blend(state.fg, state.bg))) + '">Aa</span>' +
        '<span class="ccc-si"><b>' + s.hex + '</b><small>' + fmtRatio(s.ratio) + ':1 with the ' + other + ' · ' + lv + ' · ' + s.dir + '</small></span>' +
        '<button type="button" class="btn btn-ghost ccc-ib" data-act="copyhex" data-hex="' + s.hex + '" aria-label="Copy ' + s.hex + '">' + ICO.copy + '</button>' +
        '<button type="button" class="btn btn-ghost ccc-use" data-act="use" data-w="' + which + '" data-hex="' + s.hex + '">Use</button>' +
      '</div>';
    }
    function renderSuggestions(fg, bg, ratio) {
      var box = $('#cccSug'), info = $('#cccSugI');
      if (ratio >= 7) { info.textContent = 'This pair already reaches AAA for all text, so no changes are needed.'; box.innerHTML = ''; return; }
      var targets = ratio >= 4.5 ? [7] : [4.5, 7];
      info.textContent = ratio >= 4.5
        ? 'This pair passes AA. To reach AAA (7:1) for normal text, try one of these.'
        : 'This pair fails AA for normal text. These are the closest colours, keeping the hue, that reach 4.5:1 (AA) or 7:1 (AAA).';
      var fs = suggest(fg, bg, targets, 4), bs = suggest(bg, fg, targets, 4);
      var empty = '<p class="ccc-none">No colour in this direction reaches the target. Change the other colour instead.</p>';
      box.innerHTML =
        '<div><h4>Change the foreground</h4>' + (fs.length ? fs.map(function (s) { return card(s, 'fg'); }).join('') : empty) + '</div>' +
        '<div><h4>Change the background</h4>' + (bs.length ? bs.map(function (s) { return card(s, 'bg'); }).join('') : empty) + '</div>';
    }

    function setColour(which, c, except) {
      if (which === 'bg' && c.a < 1) { setErr('bg', 'The background must be opaque. Use the colour you see, without transparency.'); return false; }
      state[which] = { r: c.r, g: c.g, b: c.b, a: c.a === undefined ? 1 : c.a };
      setErr(which, '');
      sync(which, except);
      if (which === 'bg') sync('fg', null);
      update();
      return true;
    }

    function onInput(which, f) {
      var el = field(which, f);
      if (f === 'pick') { setColour(which, parseColor(el.value), 'pick'); return; }
      if (f === 'hex') {
        var c = parseColor(el.value);
        if (c.error) { setErr(which, c.error); return; }
        setColour(which, c, 'hex'); return;
      }
      var grp = 'rgb'.indexOf(f) >= 0 ? ['r', 'g', 'b'] : ['h', 's', 'l'];
      var lim = grp[0] === 'r' ? { r: 255, g: 255, b: 255 } : { h: 360, s: 100, l: 100 };
      var v = {}, bad = '';
      grp.forEach(function (k) {
        var raw = field(which, k).value.trim(), n = Number(raw);
        if (raw === '' || !isFinite(n)) bad = bad || (grp[0] === 'r' ? 'Enter red, green and blue as numbers from 0 to 255.' : 'Enter hue (0–360), saturation and lightness (0–100) as numbers.');
        else if (n < 0 || n > lim[k]) bad = bad || (k === 'h' ? 'Hue goes from 0 to 360 degrees.' : grp[0] === 'r' ? 'RGB values go from 0 to 255.' : 'Saturation and lightness go from 0 to 100.');
        v[k] = n;
      });
      if (bad) { setErr(which, bad); return; }
      var col = grp[0] === 'r' ? { r: Math.round(v.r), g: Math.round(v.g), b: Math.round(v.b) } : hslToRgb(v.h, v.s, v.l);
      col.a = state[which].a;
      setColour(which, col, f);
      /* keep the other members of the edited group as typed */
      grp.forEach(function (k) { if (k !== f) field(which, k).value = String(v[k]); });
    }

    ['fg', 'bg'].forEach(function (which) {
      var col = cols[which];
      col.addEventListener('input', function (e) { var f = e.target.getAttribute('data-f'); if (f) onInput(which, f); });
      col.addEventListener('change', function (e) {
        var f = e.target.getAttribute('data-f');
        if (f && f !== 'pick' && !col.classList.contains('ccc-bad')) sync(which, null);
      });
      col.addEventListener('click', function (e) {
        var b = e.target.closest('[data-act]'); if (!b) return;
        var c = state[which];
        if (b.getAttribute('data-act') === 'copy') {
          var fmt = b.getAttribute('data-fmt'), txt = fmt === 'hex' ? toHex8(c) : fmt === 'rgb' ? fmtRgb(c) : fmtHsl(c);
          copy(txt);
        } else if (b.getAttribute('data-act') === 'paste') {
          if (!navigator.clipboard || !navigator.clipboard.readText) { toastFn('Your browser blocks pasting from a button. Click the HEX field and press Ctrl+V.', 'err'); return; }
          navigator.clipboard.readText().then(function (t) {
            var p = parseColor(t);
            if (p.error) { setErr(which, 'The clipboard does not hold a colour. ' + p.error); return; }
            if (setColour(which, p, null)) toastFn('Pasted ' + toHex8(p), 'ok');
          }).catch(function () { toastFn('Pasting was blocked. Click the HEX field and press Ctrl+V.', 'err'); });
        }
      });
    });

    /* Clipboard API first; the older execCommand route covers browsers and
       embedded views that block it. */
    function copyLegacy(txt) {
      var ta = document.createElement('textarea'), ok = false;
      ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove();
      return ok;
    }
    function copy(txt) {
      var done = function () { toastFn('Copied ' + txt, 'ok'); };
      var fallback = function () { if (copyLegacy(txt)) done(); else toastFn('Copy failed. Select the value and copy it.', 'err'); };
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fallback(); return; }
      navigator.clipboard.writeText(txt).then(done, fallback);
    }

    $('#cccSwap').addEventListener('click', function () {
      var f = blend(state.fg, state.bg), b = state.bg;
      state.fg = { r: b.r, g: b.g, b: b.b, a: 1 }; state.bg = f;
      setErr('fg', ''); setErr('bg', '');
      sync('fg', null); sync('bg', null); update();
    });

    $('#cccSug').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b) return;
      var hex = b.getAttribute('data-hex');
      if (b.getAttribute('data-act') === 'copyhex') { copy(hex); return; }
      var which = b.getAttribute('data-w');
      setColour(which, parseColor(hex), null);
      toastFn((which === 'fg' ? 'Foreground' : 'Background') + ' set to ' + hex, 'ok');
    });

    function texts() {
      var h = $('#cccHead').value || 'Heading', t = $('#cccBody').value || 'Sample text';
      prev.querySelectorAll('[data-t="head"]').forEach(function (el) { el.textContent = h; });
      prev.querySelectorAll('[data-t="body"]').forEach(function (el) { el.textContent = t; });
    }
    $('#cccHead').addEventListener('input', texts);
    $('#cccBody').addEventListener('input', texts);

    texts();
    sync('fg', null); sync('bg', null); update();
  };
})(typeof window !== 'undefined' ? window : this);
