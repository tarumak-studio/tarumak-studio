/* datacv-engine.js — JSON ↔ CSV / Excel Converter (Tarumak Studio)
 *
 * Loaded only on its own page by INIT['json-csv-excel-converter'] in
 * converter-tools.js. The same file runs twice: on the page it builds the
 * interface, and as a Web Worker it reads, previews and converts the data,
 * so large files do not freeze the page. If a worker cannot start, the same
 * code runs on the page instead. Nothing is uploaded.
 *
 * Reading. CSV is parsed by an RFC 4180 parser (quotes, doubled quotes,
 * delimiters and line breaks inside quotes, BOM, CRLF/LF), with the
 * delimiter detected from the first lines. Text is read as UTF-8, or as
 * Windows-1252 when it is not valid UTF-8. JSON may be an array, an object
 * (each array of records in it becomes a table, like sheets) or JSON Lines.
 * Excel files are read with SheetJS (Community Edition, the same version as
 * the PDF to Excel tool); dates are taken from the cell's number format and
 * written as ISO 8601 text, without time-zone shifts.
 *
 * Flattening. Nested objects become dot columns (address.city); arrays
 * become numbered columns (tags.0), JSON text in one cell, or a joined
 * list; one array of records can be expanded into one row per item. When
 * converting a table back to JSON, dot columns can be rebuilt into nested
 * objects and arrays, and JSON text in cells can be parsed back.
 *
 * Writing. CSV with a chosen delimiter, quoting only where needed (or all),
 * optional BOM. JSON as an array of objects, an array of rows or JSON Lines.
 * XLSX with real numbers, booleans and (optionally) dates, column widths
 * and a filter on the header row. Formatting, formulas, charts and images
 * of a source workbook are not carried over: cell values only.
 */
(function () {
  'use strict';

  var IS_WORKER = typeof document === 'undefined' && typeof importScripts === 'function';
  var G = IS_WORKER ? self : (typeof window !== 'undefined' ? window : globalThis);
  if (!IS_WORKER && G.TarumakDataConverter) return;
  var SELF_SRC = !IS_WORKER && typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  var XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  var MAX_XL_ROWS = 1048576, MAX_XL_COLS = 16384, MAX_XL_TEXT = 32767;

  /* =====================================================================
     CORE (runs in the worker, or on the page as a fallback)
     ===================================================================== */
  var XL = null, LOADER = null;
  function needXLSX() {
    if (XL) return Promise.resolve(XL);
    if (IS_WORKER) {
      try { importScripts(XLSX_URL); } catch (e) { return Promise.reject(new Error('The Excel reader could not be downloaded. Check your connection and try again.')); }
      XL = self.XLSX; return XL ? Promise.resolve(XL) : Promise.reject(new Error('The Excel reader could not be started.'));
    }
    return LOADER(XLSX_URL, 'XLSX').then(function (x) { if (!x) throw new Error('The Excel reader could not be started.'); XL = x; return x; },
      function () { throw new Error('The Excel reader could not be downloaded. Check your connection and try again.'); });
  }

  var hasOwn = Object.prototype.hasOwnProperty;
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function isPrim(v) { return v === null || typeof v !== 'object'; }
  function setK(o, k, v) { if (k === '__proto__' || k === 'constructor' || k === 'prototype') Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true }); else o[k] = v; }
  function getK(o, k) { return hasOwn.call(o, k) ? o[k] : undefined; }
  function isEmpty(v) { return v === null || v === undefined || v === ''; }

  /* ---------- text decoding ---------- */
  function decodeText(buf) {
    var u = new Uint8Array(buf);
    if (u[0] === 0xFF && u[1] === 0xFE) return { text: new TextDecoder('utf-16le').decode(u.subarray(2)), enc: 'UTF-16' };
    if (u[0] === 0xFE && u[1] === 0xFF) return { text: new TextDecoder('utf-16be').decode(u.subarray(2)), enc: 'UTF-16' };
    var bom = u[0] === 0xEF && u[1] === 0xBB && u[2] === 0xBF;
    try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bom ? u.subarray(3) : u), enc: 'UTF-8' }; }
    catch (e) { return { text: new TextDecoder('windows-1252').decode(u), enc: 'Windows-1252 (not valid UTF-8)' }; }
  }

  /* ---------- CSV ---------- */
  var DELIMS = [',', ';', '\t', '|'];
  function detectDelim(s) {
    var lim = Math.min(s.length, 65536), counts = {}, line = {}, q = false, lines = 0, i, c;
    DELIMS.forEach(function (d) { counts[d] = []; line[d] = 0; });
    for (i = 0; i < lim && lines < 60; i++) {
      c = s[i];
      if (c === '"') q = !q;
      else if (!q && (c === '\n' || c === '\r')) {
        if (c === '\r' && s[i + 1] === '\n') i++;
        DELIMS.forEach(function (d) { counts[d].push(line[d]); line[d] = 0; }); lines++;
      } else if (!q && line[c] !== undefined) line[c]++;
    }
    if (lines < 60) DELIMS.forEach(function (d) { if (line[d] || lines === 0) counts[d].push(line[d]); });
    var best = ',', bestScore = 0;
    DELIMS.forEach(function (d) {
      var freq = {}, top = 0, mode = 0;
      counts[d].forEach(function (n) { if (n > 0) { freq[n] = (freq[n] || 0) + 1; if (freq[n] > top) { top = freq[n]; mode = n; } } });
      var score = top * 1000 + mode;
      if (top && score > bestScore) { bestScore = score; best = d; }
    });
    return best;
  }
  function parseCSV(s, d) {
    var rows = [], row = [], n = s.length, i = 0, dc = d.charCodeAt(0), unclosed = 0, c, st, val;
    if (s.charCodeAt(0) === 0xFEFF) i = 1;
    for (;;) {
      if (i < n && s.charCodeAt(i) === 34) {
        var j = i + 1, buf = '';
        for (;;) {
          var k = s.indexOf('"', j);
          if (k < 0) { buf += s.slice(j); i = n; unclosed++; break; }
          buf += s.slice(j, k);
          if (s.charCodeAt(k + 1) === 34) { buf += '"'; j = k + 2; } else { i = k + 1; break; }
        }
        st = i; while (i < n) { c = s.charCodeAt(i); if (c === dc || c === 10 || c === 13) break; i++; }
        val = i > st ? buf + s.slice(st, i) : buf;
      } else {
        st = i; while (i < n) { c = s.charCodeAt(i); if (c === dc || c === 10 || c === 13) break; i++; }
        val = s.slice(st, i);
      }
      row.push(val);
      if (i >= n) { rows.push(row); break; }
      c = s.charCodeAt(i);
      if (c === dc) { i++; if (i >= n) { row.push(''); rows.push(row); break; } continue; }
      i += (c === 13 && s.charCodeAt(i + 1) === 10) ? 2 : 1;
      rows.push(row); row = [];
      if (i >= n) break;
    }
    var out = [];
    for (i = 0; i < rows.length; i++) { var r = rows[i]; if (!(r.length === 1 && r[0] === '')) out.push(r); }
    return { rows: out, unclosed: unclosed };
  }
  function csvField(s, d, all) {
    if (all || s.indexOf(d) >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0 || s.indexOf('\r') >= 0) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function cellText(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object') return JSON.stringify(v);
    return String(v);
  }

  /* ---------- JSON ---------- */
  function jsonError(e, text) {
    var m = String(e && e.message || e), pos = /position (\d+)/.exec(m), lc = /line (\d+) column (\d+)/.exec(m), line, col;
    if (lc) { line = +lc[1]; col = +lc[2]; }
    else if (pos) { var p = +pos[1], before = text.slice(0, p); line = before.split('\n').length; col = p - before.lastIndexOf('\n'); }
    var msg = m.replace(/^JSON\.parse: /, '').replace(/ in JSON at position \d+.*$/, '').replace(/^Unexpected token (.), ".*$/, 'Unexpected character $1');
    if (msg.length > 120) msg = msg.slice(0, 120) + '…';
    return line ? 'Invalid JSON at line ' + line + ', column ' + col + ': ' + msg + '.' : 'Invalid JSON: ' + msg + '.';
  }
  function parseJSON(text) {
    var t = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
    try { return { value: JSON.parse(t) }; }
    catch (e) {
      var lines = t.split(/\r?\n/).filter(function (l) { return l.trim(); });
      if (lines.length > 1 && /^\s*[\{\[]/.test(lines[0])) {
        try { return { value: lines.map(function (l) { return JSON.parse(l); }), jsonl: true }; } catch (e2) { /* report the first error */ }
      }
      return { error: jsonError(e, t) };
    }
  }
  function looksJSON(text) { var m = /^﻿?\s*([\{\[])/.exec(text); return !!m; }

  /* tables from a JSON value: one array → one table; an object holding
     arrays of records → one table per array (like sheets), plus the whole
     object as one row. */
  function jsonTables(v) {
    if (Array.isArray(v)) return [gridOrRecords('Data', v)];
    if (isObj(v)) {
      var t = [];
      Object.keys(v).forEach(function (k) {
        var a = v[k];
        if (Array.isArray(a) && a.length && a.some(function (x) { return x !== null && typeof x === 'object'; })) t.push(gridOrRecords(k, a));
      });
      t.push({ name: t.length ? 'Whole object (one row)' : 'Data', records: [v], whole: t.length > 0 });
      return t;
    }
    return [{ name: 'Data', records: [v] }];
  }
  function gridOrRecords(name, a) {
    if (a.length && a.every(function (r) { return Array.isArray(r) && r.every(isPrim); })) return { name: name, grid: a.map(function (r) { return r.slice(); }), jsonGrid: true };
    return { name: name, records: a };
  }

  /* ---------- flattening ---------- */
  function newNode() { return { c: new Map(), leaf: false }; }
  function flattenRecords(records, o) {
    var root = newNode(), rows = new Array(records.length), wide = 0;
    function put(out, segs, v) {
      var key = segs.join('.'), node = root;
      for (var i = 0; i < segs.length; i++) { var nx = node.c.get(segs[i]); if (!nx) { nx = newNode(); node.c.set(segs[i], nx); } node = nx; }
      node.leaf = true; node.key = key; out[key] = v;
    }
    function fl(v, segs, out, depth) {
      if (v !== null && typeof v === 'object') {
        if (depth > 60) { put(out, segs.length ? segs : ['value'], v); return; }
        if (Array.isArray(v)) {
          if (segs.length && o.arrays !== 'index') {
            put(out, segs, o.arrays === 'join' && v.every(isPrim) ? v.map(function (x) { return x === null ? '' : String(x); }).join('; ') : v);
            return;
          }
          if (!v.length) { put(out, segs.length ? segs : ['value'], v); return; }
          for (var i = 0; i < v.length; i++) fl(v[i], segs.concat(String(i)), out, depth + 1);
          return;
        }
        if (segs.length && o.objects === 'json') { put(out, segs, v); return; }
        var ks = Object.keys(v);
        if (!ks.length) { put(out, segs.length ? segs : ['value'], v); return; }
        for (var j = 0; j < ks.length; j++) fl(v[ks[j]], segs.concat(ks[j]), out, depth + 1);
        return;
      }
      put(out, segs.length ? segs : ['value'], v);
    }
    for (var r = 0; r < records.length; r++) { var out = Object.create(null); fl(records[r], [], out, 0); rows[r] = out; }
    var headers = [];
    (function walk(n) { n.c.forEach(function (ch) { if (ch.leaf) headers.push(ch.key); walk(ch); }); })(root);
    var seen = Object.create(null);
    headers = headers.filter(function (h) { if (seen[h]) return false; seen[h] = 1; return true; });
    var grid = rows.map(function (out) { var a = new Array(headers.length); for (var c = 0; c < headers.length; c++) { var v = out[headers[c]]; a[c] = v === undefined ? null : v; } return a; });
    wide = headers.length;
    return { headers: headers, rows: grid, wide: wide };
  }
  /* array-of-record fields that can be expanded into one row per item */
  function expandPaths(records) {
    var found = Object.create(null), list = [];
    function scan(v, segs, depth) {
      if (!isObj(v) || depth > 3) return;
      Object.keys(v).forEach(function (k) {
        var x = v[k], p = segs.concat(k);
        if (Array.isArray(x)) { if (x.some(isObj)) { var key = p.join('.'); if (!found[key]) { found[key] = 1; list.push(key); } } }
        else if (isObj(x)) scan(x, p, depth + 1);
      });
    }
    for (var i = 0; i < records.length && i < 2000; i++) scan(records[i], [], 0);
    return list.slice(0, 40);
  }
  function expandRecords(records, path) {
    var segs = path.split('.'), out = [];
    records.forEach(function (rec) {
      var cur = rec;
      for (var i = 0; i < segs.length && isObj(cur); i++) cur = getK(cur, segs[i]);
      if (!Array.isArray(cur) || !cur.length || !isObj(rec)) { out.push(rec); return; }
      cur.forEach(function (item) { out.push(withPath(rec, segs, 0, item)); });
    });
    return out;
  }
  function withPath(o, segs, i, val) {
    var c = Object.create(null); Object.keys(o).forEach(function (k) { c[k] = o[k]; });
    c[segs[i]] = i === segs.length - 1 ? val : withPath(isObj(o[segs[i]]) ? o[segs[i]] : {}, segs, i + 1, val);
    return c;
  }

  /* ---------- rebuilding nested JSON from dot columns ---------- */
  function setDeep(obj, segs, val) {
    var cur = obj;
    for (var i = 0; i < segs.length - 1; i++) {
      var k = segs[i], num = /^\d+$/.test(segs[i + 1]), ex;
      if (Array.isArray(cur)) { if (!/^\d+$/.test(k)) return false; ex = cur[+k]; }
      else ex = getK(cur, k);
      if (ex === undefined || ex === null) { ex = num ? [] : {}; if (Array.isArray(cur)) cur[+k] = ex; else setK(cur, k, ex); }
      else if (typeof ex !== 'object') return false;
      cur = ex;
    }
    var last = segs[segs.length - 1];
    if (Array.isArray(cur)) { if (!/^\d+$/.test(last) || +last > 1e6) return false; if (cur[+last] !== undefined && typeof cur[+last] === 'object' && cur[+last] !== null) return false; cur[+last] = val; return true; }
    var old = getK(cur, last);
    if (old !== undefined && old !== null && typeof old === 'object') return false;
    setK(cur, last, val); return true;
  }
  function compact(v) {
    if (Array.isArray(v)) { var a = []; for (var i = 0; i < v.length; i++) if (v[i] !== undefined) a.push(compact(v[i])); return a; }
    if (isObj(v)) { for (var k in v) if (hasOwn.call(v, k)) v[k] = compact(v[k]); }
    return v;
  }

  /* ---------- value typing ---------- */
  function strToValue(s, types) {
    if (!types) return s;
    var n = excelNumber(s);
    if (n !== null) return n;
    if (s === 'true' || s === 'TRUE' || s === 'True') return true;
    if (s === 'false' || s === 'FALSE' || s === 'False') return false;
    return s;
  }
  function excelNumber(s) {
    if (!/^-?(0|[1-9]\d*)(\.\d+)?$/.test(s)) return null;
    if (s.replace(/[-.]/g, '').replace(/^0+/, '').length > 15) return null;
    return Number(s);
  }
  function isoToSerial(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(s);
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3], h = +(m[4] || 0), mi = +(m[5] || 0), se = +(m[6] || 0);
    var t = Date.UTC(y, mo - 1, d, h, mi, se), dt = new Date(t);
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d || h > 23 || mi > 59 || se > 59 || y < 1900) return null;
    return { v: (t - Date.UTC(1899, 11, 30)) / 864e5, z: m[4] ? 'yyyy-mm-dd hh:mm' + (m[6] ? ':ss' : '') : 'yyyy-mm-dd' };
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  /* ---------- Excel reading ---------- */
  function sheetGrid(X, wb, idx, o) {
    var ws = wb.Sheets[wb.SheetNames[idx]];
    if (!ws || !ws['!ref']) return [];
    var rg = X.utils.decode_range(ws['!ref']), d1904 = !!(wb.Workbook && wb.Workbook.WBProps && wb.Workbook.WBProps.date1904);
    var cols = [], c, r;
    for (c = rg.s.c; c <= rg.e.c; c++) cols.push(X.utils.encode_col(c));
    var fill = null;
    if (o.mergeFill && ws['!merges']) {
      fill = Object.create(null);
      ws['!merges'].forEach(function (m) {
        var src = ws[X.utils.encode_cell(m.s)];
        for (var rr = m.s.r; rr <= m.e.r; rr++) for (var cc = m.s.c; cc <= m.e.c; cc++) if (rr !== m.s.r || cc !== m.s.c) fill[cols[cc - rg.s.c] + (rr + 1)] = src;
      });
    }
    var grid = [], maxC = 0;
    for (r = rg.s.r; r <= rg.e.r; r++) {
      var row = new Array(cols.length), any = false, last = -1;
      for (c = 0; c < cols.length; c++) {
        var addr = cols[c] + (r + 1), cell = ws[addr] || (fill && fill[addr]);
        var v = cellValue(X, cell, o, d1904);
        row[c] = v; if (v !== null) { any = true; last = c; }
      }
      if (!any) continue;
      row.length = last + 1; if (last + 1 > maxC) maxC = last + 1;
      grid.push(row);
    }
    grid.forEach(function (row) { for (var i = row.length; i < maxC; i++) row.push(null); });
    return grid;
  }
  function cellValue(X, cell, o, d1904) {
    if (!cell || cell.v === undefined || cell.v === null) return null;
    if (o.displayed && cell.w !== undefined) return cell.w;
    switch (cell.t) {
      case 'n':
        if (cell.z && X.SSF.is_date(cell.z)) {
          var p = X.SSF.parse_date_code(cell.v, { date1904: d1904 });
          if (p) {
            var date = p.y + '-' + pad2(p.m) + '-' + pad2(p.d), time = pad2(p.H) + ':' + pad2(p.M) + ':' + pad2(p.S);
            if (cell.v < 1 && cell.v >= 0) return time;
            return (p.H || p.M || p.S) ? date + 'T' + time : date;
          }
        }
        return Number.isInteger(cell.v) ? cell.v : +cell.v.toPrecision(15);
      case 'b': return !!cell.v;
      case 'e': return cell.w || '#ERROR';
      case 'd': return cell.v instanceof Date ? cell.v.toISOString().slice(0, 19) : String(cell.v);
      case 's': return cell.v === '' ? null : String(cell.v);
      default: return cell.v;
    }
  }

  /* ---------- state ---------- */
  var SRC = null, MAT = null, VIEW = null;

  function load(m) {
    SRC = null; MAT = null; VIEW = null;
    var u = m.buf ? new Uint8Array(m.buf) : null, ext = (m.name || '').toLowerCase().split('.').pop();
    var isZip = u && u[0] === 0x50 && u[1] === 0x4B, isCfb = u && u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0;
    if (u && (isZip || isCfb || ext === 'xls' || ext === 'xlsx' || ext === 'xlsm')) {
      if (isZip && ext === 'json') throw new Error('This file is a ZIP archive, not JSON.');
      return needXLSX().then(function (X) {
        var wb;
        try { wb = X.read(u, { type: 'array', cellNF: true, cellDates: false, cellStyles: false, sheetStubs: false }); }
        catch (e) { throw new Error(/password|encrypt/i.test(e.message) ? 'This workbook is password-protected. Open it in Excel, remove the password and try again.' : 'This file could not be read as an Excel workbook. It may be damaged, or not really an Excel file.'); }
        if (!wb.SheetNames.length) throw new Error('This workbook contains no worksheets.');
        var hid = (wb.Workbook && wb.Workbook.Sheets) || [];
        SRC = { kind: 'xlsx', wb: wb, tables: wb.SheetNames.map(function (n, i) { return { name: n, sheet: i, hidden: !!(hid[i] && hid[i].Hidden) }; }), cache: {} };
        var warn = [];
        if (wb.SheetNames.some(function (n) { var ws = wb.Sheets[n]; return ws && Object.keys(ws).some(function (k) { return k[0] !== '!' && ws[k].f; }); })) warn.push('Formulas are exported as their last calculated values.');
        return info(isCfb ? 'Excel 97–2003 (.xls)' : 'Excel (.xlsx)', '', warn);
      });
    }
    var dec = u ? decodeText(m.buf) : { text: m.text, enc: '' }, text = dec.text;
    if (!text.trim()) throw new Error(u ? 'This file is empty.' : 'Paste some JSON or CSV first.');
    if (text.indexOf('\u0000') >= 0 && text.indexOf('\u0000') < 4096) throw new Error('This looks like a binary file, not JSON, CSV or Excel.');
    var fmt = m.fmt && m.fmt !== 'auto' ? m.fmt : (ext === 'json' || ext === 'jsonl' || ext === 'ndjson' || (ext !== 'csv' && ext !== 'tsv' && looksJSON(text)) ? 'json' : 'csv');
    if (fmt === 'json') {
      var p = parseJSON(text);
      if (p.error) throw new Error(p.error);
      var w = [];
      if (/[\[:,]\s*-?\d{16,}/.test(text.slice(0, 2e6))) w.push('Some numbers have 16 or more digits. JavaScript keeps only about 15–17 significant digits, so very long IDs may change. Store them as text ("…") in the JSON to keep them exact.');
      SRC = { kind: 'json', value: p.value, tables: jsonTables(p.value), cache: {} };
      return Promise.resolve(info(p.jsonl ? 'JSON Lines' : 'JSON', dec.enc, w));
    }
    SRC = { kind: 'csv', text: text, auto: m.delim && m.delim !== 'auto' ? m.delim : detectDelim(text), tables: [{ name: m.name ? m.name.replace(/\.[^.]+$/, '') : 'Data' }], cache: {} };
    return Promise.resolve(info(ext === 'tsv' ? 'TSV' : 'CSV', dec.enc, []));
  }
  function info(label, enc, warn) {
    return { format: label, kind: SRC.kind, encoding: enc, delim: SRC.auto || '', tables: SRC.tables.map(function (t) { return { name: t.name, hidden: !!t.hidden, whole: !!t.whole, grid: !!t.grid }; }), warnings: warn };
  }

  function dedupe(hs) {
    var seen = Object.create(null), renamed = 0;
    var out = hs.map(function (h, i) {
      var s = h === null || h === undefined || String(h).trim() === '' ? 'Column ' + (i + 1) : String(h).trim(), b = s, k = 2;
      if (s !== String(h === null || h === undefined ? '' : h)) renamed++;
      while (seen[s]) { s = b + '_' + k++; }
      if (s !== b) renamed++;
      seen[s] = 1; return s;
    });
    return { headers: out, renamed: renamed };
  }

  /* the table as headers + rows for the current read options */
  function materialize(ti, o) {
    var t = SRC.tables[ti]; if (!t) throw new Error('This table no longer exists.');
    var key = ti + '|' + JSON.stringify([o.header, o.delim, o.objects, o.arrays, o.expand, o.displayed, o.mergeFill]);
    if (MAT && MAT.key === key) return Promise.resolve(MAT);
    var p;
    if (SRC.kind === 'xlsx') p = needXLSX().then(function (X) { return { grid: sheetGrid(X, SRC.wb, t.sheet, o), warn: [] }; });
    else if (SRC.kind === 'csv') {
      var d = o.delim && o.delim !== 'auto' ? o.delim : SRC.auto, pc = SRC.cache['csv' + d];
      if (!pc) pc = SRC.cache['csv' + d] = parseCSV(SRC.text, d);
      var warn = [];
      if (pc.unclosed) warn.push('A quoted field is never closed, so the rest of the file was read as one value. Check for a missing " character.');
      p = Promise.resolve({ grid: pc.rows, warn: warn, csv: true, delim: d });
    } else if (t.grid) p = Promise.resolve({ grid: t.grid, warn: [] });
    else {
      var recs = t.records, paths = expandPaths(recs), w2 = [];
      if (o.expand && paths.indexOf(o.expand) >= 0) recs = expandRecords(recs, o.expand);
      var f = flattenRecords(recs, o);
      if (f.wide > 2000) w2.push('Flattening created ' + f.wide.toLocaleString() + ' columns. If arrays are long, choose “Arrays: JSON text in one cell”.');
      MAT = { key: key, headers: f.headers, rows: f.rows, warn: w2, paths: paths, typed: true, nested: f.headers.some(function (h) { return h.indexOf('.') > 0; }) };
      return Promise.resolve(MAT);
    }
    return p.then(function (g) {
      var grid = g.grid, width = 0, i;
      for (i = 0; i < grid.length; i++) if (grid[i].length > width) width = grid[i].length;
      var headers, rows, warn = g.warn.slice(), ragged = 0;
      if (o.header && grid.length) {
        var dd = dedupe(grid[0].concat(new Array(Math.max(0, width - grid[0].length)).fill(null)));
        headers = dd.headers; rows = grid.slice(1);
        if (dd.renamed) warn.push('Empty or repeated column names were renamed (for example “Column 3” or “name_2”).');
      } else { headers = []; for (i = 0; i < width; i++) headers.push('Column ' + (i + 1)); rows = grid; }
      if (g.csv) {
        var hl = o.header && grid.length ? grid[0].length : -1;
        rows = rows.map(function (r) { if (hl >= 0 && r.length !== hl) ragged++; if (r.length < width) { r = r.slice(); while (r.length < width) r.push(''); } return r; });
        if (ragged) warn.push(ragged.toLocaleString() + ' row' + (ragged > 1 ? 's have' : ' has') + ' a different number of fields than the header row. Missing fields were left empty; check the delimiter if this looks wrong.');
        if (width === 1 && grid.length > 1) warn.push('Only one column was found. If your data has several columns, choose the right delimiter.');
      }
      MAT = { key: key, headers: headers, rows: rows, warn: warn, paths: [], typed: !g.csv, csv: !!g.csv, delim: g.delim || '', nested: headers.some(function (h) { return h.indexOf('.') > 0; }) };
      return MAT;
    });
  }

  var collator = typeof Intl !== 'undefined' ? new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }) : null;
  function cmp(a, b) {
    var ea = isEmpty(a), eb = isEmpty(b);
    if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    var sa = typeof a === 'object' ? JSON.stringify(a) : String(a), sb = typeof b === 'object' ? JSON.stringify(b) : String(b);
    return collator ? collator.compare(sa, sb) : (sa < sb ? -1 : sa > sb ? 1 : 0);
  }
  function viewIndex(M, q, sort) {
    var key = M.key + '|' + q + '|' + (sort ? sort.col + sort.dir : '');
    if (VIEW && VIEW.key === key) return VIEW.idx;
    var idx = [], n = M.rows.length, i;
    if (q) {
      var ql = q.toLowerCase();
      if (!M.text) { M.text = new Array(n); }
      for (i = 0; i < n; i++) {
        var t = M.text[i];
        if (t === undefined) { t = M.text[i] = M.rows[i].map(cellText).join('\u0001').toLowerCase(); }
        if (t.indexOf(ql) >= 0) idx.push(i);
      }
    } else { idx = new Array(n); for (i = 0; i < n; i++) idx[i] = i; }
    if (sort && sort.col < M.headers.length) {
      var c = sort.col, dir = sort.dir === 'desc' ? -1 : 1, rows = M.rows;
      idx.sort(function (x, y) { var r = cmp(rows[x][c], rows[y][c]); if (isEmpty(rows[x][c]) || isEmpty(rows[y][c])) return r || x - y; return r * dir || x - y; });
    }
    VIEW = { key: key, idx: idx };
    return idx;
  }
  function display(v) {
    if (v === null || v === undefined) return null;
    var s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    return s.length > 300 ? s.slice(0, 300) + '…' : s;
  }

  function view(m) {
    return materialize(m.table, m.opts).then(function (M) {
      var idx = viewIndex(M, m.q || '', m.sort), size = m.pageSize || 100, pages = Math.max(1, Math.ceil(idx.length / size)), page = Math.min(Math.max(0, m.page || 0), pages - 1);
      var rows = [], kinds = [];
      for (var i = page * size; i < Math.min(idx.length, (page + 1) * size); i++) {
        var r = M.rows[idx[i]]; rows.push({ n: idx[i] + 1, c: r.map(display) });
      }
      for (var c = 0; c < M.headers.length; c++) {
        var k = '';
        for (var j = 0; j < M.rows.length && j < 200; j++) { var v = M.rows[j][c]; if (!isEmpty(v)) { k = typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : typeof v === 'object' ? 'o' : 's'; break; } }
        kinds.push(k);
      }
      return { headers: M.headers, kinds: kinds, total: M.rows.length, count: idx.length, page: page, pages: pages, rows: rows, warnings: M.warn, paths: M.paths, nested: M.nested, delim: M.delim };
    });
  }

  /* ---------- writing ---------- */
  function pickCols(M, off) { var cols = []; for (var c = 0; c < M.headers.length; c++) if (!off || off.indexOf(M.headers[c]) < 0) cols.push(c); return cols; }
  function toRecords(M, idx, cols, o, srcKind, ti) {
    var t = SRC.tables[ti];
    /* JSON in, JSON out, nothing removed or expanded: the original records */
    if (srcKind === 'json' && t.records && cols.length === M.headers.length && !o.expandUsed && o.nest) return idx.map(function (i) { return t.records[i]; });
    var segs = cols.map(function (c) { var h = M.headers[c]; return o.nest && h.indexOf('.') > 0 && h.split('.').every(function (s) { return s !== ''; }) ? h.split('.') : null; });
    var types = o.types && !M.typed;
    return idx.map(function (i) {
      var row = M.rows[i], obj = {};
      for (var k = 0; k < cols.length; k++) {
        var v = row[cols[k]], h = M.headers[cols[k]], sg = segs[k];
        if (typeof v === 'string') {
          if (o.parseJson && (v[0] === '{' || v[0] === '[')) { try { v = JSON.parse(v); } catch (e) { /* keep text */ } }
          else if (types) v = strToValue(v, true);
        }
        if (isEmpty(v)) {
          if (o.empty === 'omit' || (sg && sg.some(function (s) { return /^\d+$/.test(s); }))) continue;
          v = o.empty === 'empty' ? '' : null;
        }
        if (!sg || !setDeep(obj, sg, v)) setK(obj, h, v);
      }
      return sg_any(segs) ? compact(obj) : obj;
    });
  }
  function sg_any(segs) { for (var i = 0; i < segs.length; i++) if (segs[i]) return true; return false; }
  function toRows(M, idx, cols, o) {
    var types = o.types && !M.typed;
    return idx.map(function (i) { var r = M.rows[i]; return cols.map(function (c) { var v = r[c]; return typeof v === 'string' && types ? strToValue(v, true) : (v === undefined ? null : v); }); });
  }
  function jsonText(v, indent) { return JSON.stringify(v, null, indent === 'min' ? 0 : indent === 'tab' ? '\t' : +indent || 2); }
  function csvText(M, idx, cols, o) {
    var d = o.delim === '\\t' ? '\t' : o.delim || ',', nl = '\r\n', parts = [];
    if (o.header) parts.push(cols.map(function (c) { return csvField(M.headers[c], d, o.quoteAll); }).join(d));
    for (var i = 0; i < idx.length; i++) { var r = M.rows[idx[i]]; parts.push(cols.map(function (c) { return csvField(cellText(r[c]), d, o.quoteAll); }).join(d)); }
    return (o.bom ? '﻿' : '') + parts.join(nl) + (parts.length ? nl : '');
  }
  function sheetName(n, used) {
    var s = String(n || 'Sheet').replace(/[\\\/\?\*\[\]:]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 31) || 'Sheet', b = s, k = 2;
    while (used[s.toLowerCase()]) { var suf = ' (' + k++ + ')'; s = b.slice(0, 31 - suf.length) + suf; }
    used[s.toLowerCase()] = 1; return s;
  }
  function buildSheet(X, M, idx, cols, o, warn) {
    if (idx.length + (o.header ? 1 : 0) > MAX_XL_ROWS) throw new Error('Excel allows at most 1,048,576 rows per sheet. This table has ' + idx.length.toLocaleString() + '. Export to CSV instead, or search to export fewer rows.');
    if (cols.length > MAX_XL_COLS) throw new Error('Excel allows at most 16,384 columns. This table has ' + cols.length.toLocaleString() + '. Choose fewer columns, or “Arrays: JSON text in one cell”.');
    var ws = {}, enc = cols.map(function (c, k) { return X.utils.encode_col(k); }), r0 = 0, cut = 0, width = cols.map(function (c) { return Math.min(60, Math.max(6, String(M.headers[c]).length + 2)); });
    if (o.header) { cols.forEach(function (c, k) { ws[enc[k] + '1'] = { t: 's', v: M.headers[c] }; }); r0 = 1; }
    for (var i = 0; i < idx.length; i++) {
      var row = M.rows[idx[i]], rn = i + r0 + 1;
      for (var k = 0; k < cols.length; k++) {
        var v = row[cols[k]], cell = null;
        if (isEmpty(v)) continue;
        if (typeof v === 'number') cell = isFinite(v) ? { t: 'n', v: v } : { t: 's', v: String(v) };
        else if (typeof v === 'boolean') cell = { t: 'b', v: v };
        else if (typeof v === 'object') cell = { t: 's', v: JSON.stringify(v) };
        else {
          var s = String(v), num, dt;
          if (o.dates && (dt = isoToSerial(s))) cell = { t: 'n', v: dt.v, z: dt.z };
          else if (o.numbers && !M.typed && (num = excelNumber(s)) !== null) cell = { t: 'n', v: num };
          else if (o.numbers && !M.typed && (s === 'true' || s === 'false' || s === 'TRUE' || s === 'FALSE')) cell = { t: 'b', v: s.toLowerCase() === 'true' };
          else cell = { t: 's', v: s };
        }
        if (cell.t === 's' && cell.v.length > MAX_XL_TEXT) { cell.v = cell.v.slice(0, MAX_XL_TEXT); cut++; }
        ws[enc[k] + rn] = cell;
        if (i < 1000) { var L = cell.z ? cell.z.length : String(cell.v).length; if (L + 2 > width[k]) width[k] = Math.min(60, L + 2); }
      }
    }
    var lastR = Math.max(0, idx.length + r0 - 1), lastC = Math.max(0, cols.length - 1);
    ws['!ref'] = 'A1:' + X.utils.encode_col(lastC) + (lastR + 1);
    ws['!cols'] = width.map(function (w) { return { wch: w }; });
    if (o.header && cols.length && idx.length) ws['!autofilter'] = { ref: 'A1:' + X.utils.encode_col(lastC) + (lastR + 1) };
    if (cut) warn.push(cut.toLocaleString() + ' cell' + (cut > 1 ? 's were' : ' was') + ' longer than Excel’s limit of 32,767 characters and ' + (cut > 1 ? 'were' : 'was') + ' shortened.');
    return ws;
  }

  /* ZIP writing. Entries are deflated with the browser's CompressionStream
     when it exists (SheetJS's own in-browser deflate is weak), else stored. */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  var CAN_DEFLATE = typeof CompressionStream !== 'undefined' && typeof Response !== 'undefined' && typeof Blob !== 'undefined';
  function deflateRaw(u) {
    if (!CAN_DEFLATE) return Promise.resolve(null);
    try { return new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }
  /* entries: [{name: Uint8Array, data: Uint8Array (uncompressed), crc?}] */
  function buildZip(entries) {
    return Promise.all(entries.map(function (en) {
      if (en.crc === undefined) en.crc = crc32(en.data);
      return (en.data.length > 64 ? deflateRaw(en.data) : Promise.resolve(null)).then(function (c) {
        if (c && c.length < en.data.length) { en.comp = c; en.method = 8; } else { en.comp = en.data; en.method = 0; }
        return en;
      });
    })).then(function (list) {
      var parts = [], central = [], off = 0, d = new Date();
      var dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
      list.forEach(function (f) {
        var h = new DataView(new ArrayBuffer(30));
        h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, f.method, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
        h.setUint32(14, f.crc, true); h.setUint32(18, f.comp.length, true); h.setUint32(22, f.data.length, true); h.setUint16(26, f.name.length, true);
        parts.push(new Uint8Array(h.buffer), f.name, f.comp);
        var c = new DataView(new ArrayBuffer(46));
        c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, f.method, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
        c.setUint32(16, f.crc, true); c.setUint32(20, f.comp.length, true); c.setUint32(24, f.data.length, true); c.setUint16(28, f.name.length, true); c.setUint32(42, off, true);
        central.push(new Uint8Array(c.buffer), f.name);
        off += 30 + f.name.length + f.comp.length;
      });
      var cs = 0; central.forEach(function (p) { cs += p.length; });
      var e = new DataView(new ArrayBuffer(22));
      e.setUint32(0, 0x06054b50, true); e.setUint16(8, list.length, true); e.setUint16(10, list.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
      var all = parts.concat(central, [new Uint8Array(e.buffer)]), len = 0; all.forEach(function (p) { len += p.length; });
      var out = new Uint8Array(len), o = 0; all.forEach(function (p) { out.set(p, o); o += p.length; });
      return out;
    });
  }
  /* read the stored entries of an uncompressed ZIP (SheetJS output) */
  function storedEntries(u) {
    var dv = new DataView(u.buffer, u.byteOffset, u.byteLength), e = u.length - 22;
    while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return null;
    var n = dv.getUint16(e + 10, true), off = dv.getUint32(e + 16, true), list = [];
    for (var i = 0; i < n; i++) {
      if (dv.getUint32(off, true) !== 0x02014b50 || dv.getUint16(off + 10, true) !== 0) return null;
      var crc = dv.getUint32(off + 16, true), csz = dv.getUint32(off + 20, true), nl = dv.getUint16(off + 28, true), xl = dv.getUint16(off + 30, true), cl = dv.getUint16(off + 32, true), lho = dv.getUint32(off + 42, true);
      var ds = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      list.push({ name: u.slice(off + 46, off + 46 + nl), data: u.subarray(ds, ds + csz), crc: crc });
      off += 46 + nl + xl + cl;
    }
    return list;
  }
  function writeXlsx(X, wb) {
    if (CAN_DEFLATE) {
      var raw = new Uint8Array(X.write(wb, { bookType: 'xlsx', type: 'array', compression: false })), en = storedEntries(raw);
      if (en) return buildZip(en).then(function (z) { return z.buffer; });
    }
    return Promise.resolve(X.write(wb, { bookType: 'xlsx', type: 'array', compression: true }));
  }

  function exportData(m) {
    var o = m.out, warn = [], enc = new TextEncoder();
    var list = m.all ? SRC.tables.map(function (t, i) { return i; }).filter(function (i) { return !SRC.tables[i].whole; }) : [m.table];
    var done = [];
    return list.reduce(function (p, ti) {
      return p.then(function () {
        return materialize(ti, m.opts).then(function (M) {
          var cur = ti === m.table, idx = cur ? viewIndex(M, m.onlyMatches ? (m.q || '') : '', m.sort) : viewIndex(M, '', null), cols = pickCols(M, cur ? m.off : null);
          if (!cols.length) throw new Error('Select at least one column to export.');
          done.push({ name: SRC.tables[ti].name, M: M, idx: idx.slice(), cols: cols, ti: ti });
          M.warn.forEach(function (w) { if (warn.indexOf(w) < 0 && /renamed|different number|never closed/.test(w)) warn.push(w); });
        });
      });
    }, Promise.resolve()).then(function () {
      var first = done[0], rowsOut = first.idx.length, colsOut = first.cols.length;
      if (m.target === 'json') {
        var mk = function (d) {
          var oo = { nest: o.nest, types: o.types, parseJson: o.parseJson, empty: o.empty, expandUsed: !!m.opts.expand, filtered: d.idx.length !== d.M.rows.length || !!(m.sort && d.ti === m.table) };
          if (o.layout === 'arrays') { var rws = toRows(d.M, d.idx, d.cols, oo); if (m.opts.header !== false || SRC.kind === 'json') rws.unshift(d.cols.map(function (c) { return d.M.headers[c]; })); return rws; }
          return toRecords(d.M, d.idx, d.cols, oo, SRC.kind, d.ti);
        };
        var text;
        if (o.layout === 'jsonl') {
          if (done.length > 1) throw new Error('JSON Lines holds one table. Export one sheet, or choose “Array of objects”.');
          text = mk(first).map(function (r) { return JSON.stringify(r); }).join('\n') + '\n';
        } else if (done.length > 1) { var obj = {}; done.forEach(function (d) { setK(obj, d.name, mk(d)); }); text = jsonText(obj, o.indent); }
        else text = jsonText(mk(first), o.indent);
        var b = enc.encode(text);
        return { files: [{ buf: b.buffer, ext: o.layout === 'jsonl' ? 'jsonl' : 'json', mime: 'application/json' }], text: text.length > 400000 ? text.slice(0, 400000) : text, cut: text.length > 400000, warnings: warn, rows: rowsOut, cols: colsOut, tables: done.length };
      }
      if (m.target === 'csv') {
        var ext = o.delim === '\\t' ? 'tsv' : 'csv';
        var texts = done.map(function (d) { return csvText(d.M, d.idx, d.cols, o); });
        if (done.length > 1) {
          var used = {};
          return buildZip(done.map(function (d, i) { var n = sheetName(d.name, used).replace(/[\\\/:*?"<>|]/g, '_'); return { name: enc.encode(n + '.' + ext), data: enc.encode(texts[i]) }; })).then(function (z) {
            return { files: [{ buf: z.buffer, ext: 'zip', mime: 'application/zip' }], text: texts[0].slice(0, 400000), cut: true, warnings: warn, rows: rowsOut, cols: colsOut, tables: done.length };
          });
        }
        var bb = enc.encode(texts[0]);
        return { files: [{ buf: bb.buffer, ext: ext, mime: ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv' }], text: texts[0].length > 400000 ? texts[0].slice(0, 400000) : texts[0], cut: texts[0].length > 400000, warnings: warn, rows: rowsOut, cols: colsOut, tables: 1 };
      }
      return needXLSX().then(function (X) {
        var wb = X.utils.book_new(), used = {};
        done.forEach(function (d) { X.utils.book_append_sheet(wb, buildSheet(X, d.M, d.idx, d.cols, o, warn), sheetName(done.length > 1 || !o.sheet ? d.name : o.sheet, used)); });
        return writeXlsx(X, wb).then(function (out) {
          return { files: [{ buf: out, ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }], warnings: warn, rows: rowsOut, cols: colsOut, tables: done.length };
        });
      });
    });
  }

  function handle(m) {
    var p;
    try {
      if (m.cmd === 'load') p = load(m);
      else if (!SRC) p = Promise.reject(new Error('Add data first.'));
      else if (m.cmd === 'view') p = view(m);
      else if (m.cmd === 'export') p = exportData(m);
      else if (m.cmd === 'ping') p = Promise.resolve({ ready: true });
      else p = Promise.reject(new Error('Unknown command'));
    } catch (e) { p = Promise.reject(e); }
    return p.then(function (r) { return { id: m.id, ok: true, r: r }; }, function (e) { return { id: m.id, ok: false, error: (e && e.message) || String(e) }; });
  }

  /* test hook for Node (not used by the page) */
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { parseCSV: parseCSV, detectDelim: detectDelim, parseJSON: parseJSON, jsonTables: jsonTables, flattenRecords: flattenRecords, expandRecords: expandRecords, setDeep: setDeep, csvText: csvText, strToValue: strToValue, excelNumber: excelNumber, isoToSerial: isoToSerial, handle: handle, _setXLSX: function (x) { XL = x; } };
    return;
  }

  if (IS_WORKER) {
    self.onmessage = function (e) {
      handle(e.data).then(function (res) {
        var tr = [];
        if (res.ok && res.r && res.r.files) res.r.files.forEach(function (f) { if (f.buf instanceof ArrayBuffer) tr.push(f.buf); });
        self.postMessage(res, tr);
      });
    };
    return;
  }

  /* =====================================================================
     PAGE (interface)
     ===================================================================== */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var DELIM_NAMES = { ',': 'Comma', ';': 'Semicolon', '\t': 'Tab', '|': 'Pipe' };
  var SAMPLE_JSON = JSON.stringify([
    { id: 1, name: 'John Smith', email: 'john@example.com', active: true, address: { city: 'London', country: 'UK' }, tags: ['customer', 'newsletter'], orders: 3, lastOrder: '2026-11-14', note: null },
    { id: 2, name: 'Priya Sharma', email: 'priya@example.com', active: true, address: { city: 'Mumbai', country: 'India' }, tags: ['customer'], orders: 12, lastOrder: '2026-11-28', note: 'Prefers e-mail, “not” phone' },
    { id: 3, name: 'Lukas Müller', email: 'lukas@example.com', active: false, address: { city: 'Berlin', country: 'Germany' }, tags: [], orders: 0, lastOrder: null, note: 'Signed up at the fair, 2026' }
  ], null, 2);
  var SAMPLE_CSV = 'id,name,email,city,country,orders,amount,last_order,note\r\n1,John Smith,john@example.com,London,UK,3,149.90,2026-11-14,\r\n2,Priya Sharma,priya@example.com,Mumbai,India,12,1820.50,2026-11-28,"Prefers e-mail, not phone"\r\n3,Lukas Müller,lukas@example.com,Berlin,Germany,0,0,,"Signed up at the fair\r\n(second line)"\r\n4,"Chloé ""Coco"" Martin",chloe@example.com,Paris,France,5,310.00,2026-10-02,\r\n';

  function hiJSON(s) {
    return esc(s).replace(/(&quot;(?:\\.|[^\\&]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)/g, function (m, str, colon, lit, num) {
      if (str) return '<span class="' + (colon ? 'dcv-k' : 'dcv-s') + '">' + str + '</span>' + (colon || '');
      if (lit) return '<span class="dcv-l">' + lit + '</span>';
      return '<span class="dcv-n">' + num + '</span>';
    });
  }
  function hiCSV(s, d) {
    var out = '', i = 0, n = s.length, col = 0;
    while (i < n) {
      var c = s[i];
      if (c === '"') { var j = i + 1; for (;;) { var k = s.indexOf('"', j); if (k < 0) { j = n; break; } if (s[k + 1] === '"') { j = k + 2; continue; } j = k + 1; break; } out += '<span class="dcv-s">' + esc(s.slice(i, j)) + '</span>'; i = j; continue; }
      if (c === d) { out += '<span class="dcv-d">' + esc(c === '\t' ? '\t' : c) + '</span>'; col++; i++; continue; }
      if (c === '\n' || c === '\r') { out += c; col = 0; i++; continue; }
      var st = i; while (i < n && s[i] !== d && s[i] !== '"' && s[i] !== '\n' && s[i] !== '\r') i++;
      out += '<span class="dcv-c' + (col % 2) + '">' + esc(s.slice(st, i)) + '</span>';
    }
    return out;
  }

  function makeChannel(loader) {
    var pending = {}, seq = 0, w = null, inline = false, onmsg = function (d) { var cb = pending[d.id]; if (cb) { delete pending[d.id]; cb(d); } };
    function startInline() { inline = true; LOADER = loader; }
    var ready = new Promise(function (res) {
      if (!SELF_SRC || typeof Worker === 'undefined') { startInline(); res(); return; }
      var t;
      try { w = new Worker(SELF_SRC); } catch (e) { startInline(); res(); return; }
      t = setTimeout(function () { w.terminate(); w = null; startInline(); res(); }, 8000);
      w.onmessage = function (e) { if (e.data && e.data.id === 0) { clearTimeout(t); w.onmessage = function (ev) { onmsg(ev.data); }; res(); } };
      w.onerror = function (e) { if (e.preventDefault) e.preventDefault(); clearTimeout(t); if (w) w.terminate(); w = null; startInline(); res(); };
      w.postMessage({ id: 0, cmd: 'ping' });
    });
    return {
      send: function (m, transfer) {
        return ready.then(function () {
          return new Promise(function (ok, no) {
            m.id = ++seq;
            pending[m.id] = function (d) { if (d.ok) ok(d.r); else no(new Error(d.error)); };
            if (inline) setTimeout(function () { handle(m).then(onmsg); }, 0);
            else w.postMessage(m, transfer || []);
          });
        });
      },
      stop: function () { if (w) w.terminate(); }
    };
  }

  G.TarumakDataConverter = function (panel, env) {
    var $ = function (s) { return panel.querySelector(s); };
    var ch = makeChannel(env.loadScript);
    var S = { src: null, info: null, table: 0, q: '', sort: null, page: 0, off: [], view: null, read: { header: true, delim: 'auto', objects: 'flat', arrays: 'index', expand: '', displayed: false, mergeFill: false }, target: 'csv', base: 'data', result: null, mode: 'file', pasteFmt: 'auto' };
    var MAX = 150 * 1048576;

    panel.innerHTML =
      '<div class="dcv">' +
      '<div class="seg icp-seg dcv-tabs" role="tablist" aria-label="How to add data"><button type="button" role="tab" data-m="file" class="active" aria-selected="true">Upload a file</button><button type="button" role="tab" data-m="paste" aria-selected="false">Paste data</button></div>' +
      '<div class="dcv-in" data-p="file">' +
        '<div class="drop" id="dcvDrop" tabindex="0" role="button" aria-label="Drop a JSON, CSV or Excel file here or click to choose one">' +
          '<input type="file" id="dcvFile" accept=".json,.jsonl,.ndjson,.csv,.tsv,.txt,.xlsx,.xlsm,.xls,application/json,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden aria-hidden="true" tabindex="-1">' +
          '<div class="di">' + env.UP + '</div><h3>Drop a JSON, CSV or Excel file here or click to choose one</h3>' +
          '<p>Convert JSON to CSV or Excel, CSV to JSON or Excel, and Excel to JSON or CSV. Up to 150 MB.</p>' +
          '<p class="d-trust">Runs in your browser. Your file is not uploaded.</p>' +
          '<div class="formats"><span class="chip">JSON</span><span class="chip">CSV</span><span class="chip">TSV</span><span class="chip">XLSX</span><span class="chip">XLS</span></div></div>' +
        '<div class="sgp-file" id="dcvCard" hidden><div class="sgp-fname"><b id="dcvName"></b><span id="dcvMeta"></span></div><div class="dcv-row"><button class="btn btn-ghost icp-b" type="button" id="dcvReplace">Replace file</button><button class="btn btn-ghost icp-b" type="button" id="dcvRemove">Remove</button></div></div>' +
      '</div>' +
      '<div class="dcv-in" data-p="paste" hidden>' +
        '<div class="dcv-bar"><label class="dcv-inl">Data type <select id="dcvPFmt"><option value="auto">Detect automatically</option><option value="json">JSON</option><option value="csv">CSV / TSV</option></select></label>' +
          '<span class="sgp-sp"></span><button class="btn btn-ghost icp-b" type="button" id="dcvSJ">Sample JSON</button><button class="btn btn-ghost icp-b" type="button" id="dcvSC">Sample CSV</button><button class="btn btn-ghost icp-b" type="button" id="dcvPretty" title="Format the pasted JSON with indentation">Format JSON</button><button class="btn btn-ghost icp-b" type="button" id="dcvClr">Clear</button></div>' +
        '<div class="dcv-ed"><pre class="dcv-hl" id="dcvHl" aria-hidden="true"></pre><textarea id="dcvTa" spellcheck="false" wrap="off" autocomplete="off" aria-label="Paste JSON or CSV here" placeholder="Paste JSON (an array or object) or CSV here…"></textarea></div>' +
        '<p class="dcv-val" id="dcvVal" role="status"></p>' +
      '</div>' +
      '<div class="status" id="dcvSt" role="status"></div>' +
      '<div class="dcv-warn sgp-warn" id="dcvWarn" hidden></div>' +
      '<section class="dcv-card" id="dcvPrev" hidden aria-labelledby="dcvPrevH">' +
        '<div class="dcv-head"><h3 id="dcvPrevH">Preview</h3><span class="dcv-count" id="dcvCount"></span></div>' +
        '<div class="dcv-opts">' +
          '<label class="pnw-f" id="dcvTblBox" hidden><span id="dcvTblL">Worksheet</span><select id="dcvTbl"></select></label>' +
          '<label class="pnw-f" id="dcvDelimBox" hidden><span>Delimiter</span><select id="dcvDelim"><option value="auto">Detect</option><option value=",">Comma ( , )</option><option value=";">Semicolon ( ; )</option><option value="\t">Tab</option><option value="|">Pipe ( | )</option></select></label>' +
          '<label class="sgp-chk" id="dcvHdrBox" hidden><input type="checkbox" id="dcvHdr" checked> First row contains column names</label>' +
          '<label class="pnw-f" id="dcvObjBox" hidden><span>Nested objects</span><select id="dcvObj"><option value="flat">Dot columns (address.city)</option><option value="json">JSON text in one cell</option></select></label>' +
          '<label class="pnw-f" id="dcvArrBox" hidden><span>Arrays</span><select id="dcvArr"><option value="index">Numbered columns (tags.0, tags.1)</option><option value="join">Joined list (a; b)</option><option value="json">JSON text in one cell</option></select></label>' +
          '<label class="pnw-f" id="dcvExpBox" hidden><span>One row per item of</span><select id="dcvExp"></select></label>' +
          '<label class="sgp-chk" id="dcvDispBox" hidden><input type="checkbox" id="dcvDisp"> Values as shown in Excel (formatted text)</label>' +
          '<label class="sgp-chk" id="dcvMergeBox" hidden><input type="checkbox" id="dcvMerge"> Fill merged cells with their value</label>' +
        '</div>' +
        '<p class="icp-note" id="dcvFlatNote" hidden></p>' +
        '<div class="dcv-bar"><input type="search" id="dcvQ" placeholder="Search in the data" aria-label="Search in the data"><span class="sgp-sp"></span><span class="dcv-colsel" id="dcvColSel"></span><button class="btn btn-ghost icp-b" type="button" id="dcvAll">All columns</button><button class="btn btn-ghost icp-b" type="button" id="dcvNone">No columns</button></div>' +
        '<div class="dcv-tw" id="dcvTw" tabindex="0" role="region" aria-label="Data preview"><table class="dcv-t" id="dcvT"></table></div>' +
        '<div class="dcv-pg"><button class="sgp-ib" type="button" id="dcvPrevP" aria-label="Previous page">‹</button><span id="dcvPgT"></span><button class="sgp-ib" type="button" id="dcvNextP" aria-label="Next page">›</button><span class="icp-note">Tick a column name to include it. Click a name to sort.</span></div>' +
      '</section>' +
      '<section class="dcv-card" id="dcvConv" hidden aria-labelledby="dcvConvH">' +
        '<div class="dcv-head"><h3 id="dcvConvH">Convert</h3></div>' +
        '<div class="pnw-f"><b>Convert to</b><div class="seg icp-seg" id="dcvTo" role="group" aria-label="Output format"><button type="button" data-t="json">JSON</button><button type="button" data-t="csv" class="active">CSV</button><button type="button" data-t="xlsx">Excel (.xlsx)</button></div></div>' +
        '<div class="icp-row" id="dcvScopeBox" hidden><label class="pnw-f"><span>What to export</span><select id="dcvScope"><option value="one">Selected worksheet only</option><option value="all">All worksheets</option></select></label></div>' +
        '<div class="dcv-o" data-o="json">' +
          '<div class="icp-row"><label class="pnw-f"><span>Layout</span><select id="dcvLayout"><option value="objects">Array of objects</option><option value="arrays">Array of rows (arrays)</option><option value="jsonl">JSON Lines (one object per line)</option></select></label>' +
          '<label class="pnw-f"><span>Indentation</span><select id="dcvIndent"><option value="2">2 spaces</option><option value="4">4 spaces</option><option value="tab">Tabs</option><option value="min">None (minified)</option></select></label>' +
          '<label class="pnw-f"><span>Empty cells</span><select id="dcvEmpty"><option value="null">null</option><option value="empty">Empty text ""</option><option value="omit">Leave the key out</option></select></label></div>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvNest" checked> Rebuild nested objects from dot columns (address.city → {"address": {"city": …}})</label>' +
          '<label class="sgp-chk" id="dcvTypesBox"><input type="checkbox" id="dcvTypes" checked> Detect numbers and true / false (text like 007 stays text)</label>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvPJ" checked> Turn JSON text in cells back into objects and arrays</label>' +
        '</div>' +
        '<div class="dcv-o" data-o="csv" hidden>' +
          '<div class="icp-row"><label class="pnw-f"><span>Delimiter</span><select id="dcvOD"><option value=",">Comma ( , )</option><option value=";">Semicolon ( ; ), for Excel in many European languages</option><option value="\\t">Tab (.tsv)</option><option value="|">Pipe ( | )</option></select></label></div>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvOH" checked> Include the header row</label>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvQA"> Put quotes around every value</label>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvBom"> Add a UTF-8 BOM, so Excel shows accents and other scripts correctly</label>' +
        '</div>' +
        '<div class="dcv-o" data-o="xlsx" hidden>' +
          '<div class="icp-row"><label class="pnw-f" id="dcvSheetBox"><span>Sheet name</span><input type="text" id="dcvSheet" maxlength="31" placeholder="Sheet1"></label></div>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvXH" checked> Include the header row (with a filter)</label>' +
          '<label class="sgp-chk" id="dcvXNBox"><input type="checkbox" id="dcvXN" checked> Store numbers as numbers (text like 007 stays text)</label>' +
          '<label class="sgp-chk"><input type="checkbox" id="dcvXD" checked> Turn ISO dates (2026-12-02) into real Excel dates</label>' +
        '</div>' +
        '<label class="sgp-chk" id="dcvOnlyBox" hidden><input type="checkbox" id="dcvOnly" checked> Export only the <span id="dcvOnlyN"></span> rows that match the search</label>' +
        '<div class="dcv-name"><label class="pnw-f"><span>File name</span><span class="dcv-fn"><input type="text" id="dcvFn" maxlength="120" spellcheck="false"><em id="dcvExt">.csv</em></span></label></div>' +
        '<div class="icp-actions"><button class="btn btn-primary" type="button" id="dcvGo">Convert to CSV</button></div>' +
        '<div class="dcv-res" id="dcvRes" hidden>' +
          '<div class="dcv-resh"><div><b id="dcvResN"></b><span id="dcvResM"></span></div><div class="dcv-row"><button class="btn btn-primary" type="button" id="dcvDl">Download</button><button class="btn btn-ghost" type="button" id="dcvCopy">Copy</button></div></div>' +
          '<pre class="dcv-out" id="dcvOut" tabindex="0" aria-label="Converted data"></pre>' +
        '</div>' +
      '</section>' +
      '</div>';

    var drop = $('#dcvDrop'), file = $('#dcvFile'), ta = $('#dcvTa'), hl = $('#dcvHl');
    function status(msg, err, busy) { var st = $('#dcvSt'); st.className = 'status' + (msg ? ' show' : '') + (err ? ' err' : ''); st.textContent = msg || ''; panel.setAttribute('aria-busy', busy ? 'true' : 'false'); }
    function warnings(list) { var w = $('#dcvWarn'); w.hidden = !list.length; w.innerHTML = list.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join(''); }

    /* ---- input mode tabs ---- */
    panel.querySelectorAll('.dcv-tabs button').forEach(function (b) {
      b.onclick = function () {
        S.mode = b.dataset.m;
        panel.querySelectorAll('.dcv-tabs button').forEach(function (x) { var on = x === b; x.classList.toggle('active', on); x.setAttribute('aria-selected', on); });
        panel.querySelectorAll('.dcv-in').forEach(function (p) { p.hidden = p.dataset.p !== S.mode; });
        if (S.mode === 'paste') { ta.focus(); if (ta.value.trim()) schedulePaste(); }
        else if (S.fileData) loadSource(S.fileData);
        else { S.src = null; reset(); }
      };
    });

    /* ---- file input ---- */
    function pick(files) {
      var f = files && files[0]; if (!f) return;
      var ext = f.name.toLowerCase().split('.').pop();
      if (['json', 'jsonl', 'ndjson', 'csv', 'tsv', 'txt', 'xlsx', 'xlsm', 'xls'].indexOf(ext) < 0) { status('“' + f.name + '” is not a JSON, CSV or Excel file. Choose a .json, .csv, .tsv, .xlsx or .xls file.', true); return; }
      if (f.size > MAX) { status('This file is ' + env.fmtBytes(f.size) + '. The limit is 150 MB.', true); return; }
      if (!f.size) { status('This file is empty.', true); return; }
      if (window.trackEvent) window.trackEvent('tool_upload', { file_type: ext, file_count: 1 });
      S.base = f.name.replace(/\.[^.]+$/, '') || 'data';
      S.read.delim = 'auto'; S.read.header = true; $('#dcvDelim').options[0].textContent = 'Detect';
      status('Reading ' + f.name + '…', false, true);
      f.arrayBuffer().then(function (buf) {
        S.fileData = { name: f.name, size: f.size, buf: buf };
        $('#dcvName').textContent = f.name; $('#dcvMeta').textContent = env.fmtBytes(f.size);
        $('#dcvCard').hidden = false; drop.hidden = true;
        loadSource(S.fileData);
      }, function () { status('This file could not be read.', true); });
      file.value = '';
    }
    drop.onclick = function () { file.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
    ['dragover', 'dragenter'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('drag'); }); });
    drop.addEventListener('drop', function (e) { pick(e.dataTransfer.files); });
    file.onchange = function () { pick(file.files); };
    $('#dcvReplace').onclick = function () { file.click(); };
    $('#dcvRemove').onclick = function () { S.fileData = null; $('#dcvCard').hidden = true; drop.hidden = false; S.src = null; reset(); status(''); };

    /* ---- paste editor ---- */
    var pasteT = 0;
    function paint() {
      var v = ta.value;
      if (v.length > 200000) { hl.textContent = ''; ta.classList.add('dcv-plain'); return; }
      ta.classList.remove('dcv-plain');
      var fmt = S.pasteFmt === 'auto' ? (looksJSON(v) ? 'json' : 'csv') : S.pasteFmt;
      hl.innerHTML = (fmt === 'json' ? hiJSON(v) : hiCSV(v, S.read.delim !== 'auto' ? S.read.delim : detectDelim(v))) + '\n ';
      syncScroll();
    }
    function syncScroll() { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; }
    ta.addEventListener('scroll', syncScroll);
    ta.addEventListener('input', function () { paint(); schedulePaste(); });
    function schedulePaste() { clearTimeout(pasteT); pasteT = setTimeout(function () { var v = ta.value; if (!v.trim()) { $('#dcvVal').textContent = ''; $('#dcvVal').className = 'dcv-val'; S.src = null; reset(); return; } S.base = S.base && S.mode === 'file' ? S.base : 'data'; loadSource({ text: v, fmt: S.pasteFmt }); }, 350); }
    $('#dcvPFmt').onchange = function () { S.pasteFmt = this.value; paint(); schedulePaste(); };
    $('#dcvSJ').onclick = function () { ta.value = SAMPLE_JSON; S.pasteFmt = 'auto'; $('#dcvPFmt').value = 'auto'; paint(); schedulePaste(); };
    $('#dcvSC').onclick = function () { ta.value = SAMPLE_CSV; S.pasteFmt = 'auto'; $('#dcvPFmt').value = 'auto'; paint(); schedulePaste(); };
    $('#dcvClr').onclick = function () { ta.value = ''; paint(); schedulePaste(); ta.focus(); };
    $('#dcvPretty').onclick = function () {
      var p = parseJSON(ta.value);
      if (p.error) { $('#dcvVal').textContent = '✗ ' + p.error; $('#dcvVal').className = 'dcv-val bad'; return; }
      if (ta.value.length > 20e6) return;
      ta.value = JSON.stringify(p.value, null, 2); paint(); schedulePaste();
    };

    /* ---- loading ---- */
    var loadSeq = 0;
    function loadSource(d) {
      var my = ++loadSeq, isPaste = !d.buf;
      status(isPaste ? '' : 'Reading the data…', false, true);
      var msg = { cmd: 'load', name: d.name || '', fmt: d.fmt || 'auto', delim: S.read.delim };
      if (d.buf) msg.buf = d.buf.slice(0); else msg.text = d.text;
      ch.send(msg, msg.buf ? [msg.buf] : []).then(function (info) {
        if (my !== loadSeq) return;
        S.src = info; S.table = Math.max(0, info.tables.findIndex(function (t) { return !t.hidden && !t.whole; })); if (S.table < 0) S.table = 0;
        S.off = []; S.q = ''; S.sort = null; S.page = 0; S.read.expand = ''; $('#dcvQ').value = ''; S.result = null; $('#dcvRes').hidden = true;
        if (isPaste) { var rows = ''; $('#dcvVal').textContent = '✓ Valid ' + info.format + (info.delim ? ' (' + DELIM_NAMES[info.delim] + ' separated)' : '') + rows; $('#dcvVal').className = 'dcv-val ok'; status(''); }
        else status('');
        if (info.kind === 'json' && S.target === 'json') setTarget('csv');
        else if (info.kind === 'csv' && S.target === 'csv') setTarget('xlsx');
        else if (info.kind === 'xlsx' && S.target === 'xlsx') setTarget('csv');
        else setTarget(S.target);
        setupReadOpts(); requestView();
      }, function (e) {
        if (my !== loadSeq) return;
        S.src = null; reset();
        if (isPaste) { $('#dcvVal').textContent = '✗ ' + e.message; $('#dcvVal').className = 'dcv-val bad'; status(''); }
        else status(e.message, true);
      });
    }
    function reset() { $('#dcvPrev').hidden = true; $('#dcvConv').hidden = true; warnings([]); }

    function setupReadOpts() {
      var k = S.src.kind, multi = S.src.tables.length > 1;
      $('#dcvTblBox').hidden = !multi; $('#dcvTblL').textContent = k === 'xlsx' ? 'Worksheet' : 'Table';
      $('#dcvTbl').innerHTML = S.src.tables.map(function (t, i) { return '<option value="' + i + '"' + (i === S.table ? ' selected' : '') + '>' + esc(t.name) + (t.hidden ? ' (hidden)' : '') + '</option>'; }).join('');
      $('#dcvDelimBox').hidden = k !== 'csv'; $('#dcvDelim').value = S.read.delim;
      $('#dcvHdrBox').hidden = k === 'json' && !S.src.tables[S.table].grid; $('#dcvHdr').checked = S.read.header;
      $('#dcvObjBox').hidden = $('#dcvArrBox').hidden = k !== 'json';
      $('#dcvDispBox').hidden = $('#dcvMergeBox').hidden = k !== 'xlsx';
      $('#dcvScopeBox').hidden = !multi;
      $('#dcvTypesBox').hidden = k !== 'csv'; $('#dcvXNBox').hidden = k !== 'csv';
      $('#dcvSheet').value = k === 'xlsx' ? S.src.tables[S.table].name.slice(0, 31) : '';
      $('#dcvFn').value = S.base;
    }
    $('#dcvTbl').onchange = function () { S.table = +this.value; setupReadOpts(); S.off = []; S.sort = null; S.page = 0; S.read.expand = ''; if (S.src.kind === 'xlsx') $('#dcvSheet').value = S.src.tables[S.table].name.slice(0, 31); requestView(); };
    $('#dcvDelim').onchange = function () { S.read.delim = this.value; S.off = []; S.sort = null; S.page = 0; requestView(); if (S.mode === 'paste') paint(); };
    $('#dcvHdr').onchange = function () { S.read.header = this.checked; S.off = []; S.sort = null; S.page = 0; $('#dcvOH').checked = $('#dcvXH').checked = this.checked; if (!this.checked && $('#dcvLayout').value === 'objects') $('#dcvLayout').value = 'arrays'; requestView(); };
    $('#dcvObj').onchange = function () { S.read.objects = this.value; S.off = []; S.sort = null; requestView(); };
    $('#dcvArr').onchange = function () { S.read.arrays = this.value; S.off = []; S.sort = null; requestView(); };
    $('#dcvExp').onchange = function () { S.read.expand = this.value; S.off = []; S.sort = null; S.page = 0; requestView(); };
    $('#dcvDisp').onchange = function () { S.read.displayed = this.checked; requestView(); };
    $('#dcvMerge').onchange = function () { S.read.mergeFill = this.checked; requestView(); };
    var qT = 0;
    $('#dcvQ').oninput = function () { var v = this.value; clearTimeout(qT); qT = setTimeout(function () { S.q = v.trim(); S.page = 0; requestView(); }, 250); };
    $('#dcvPrevP').onclick = function () { if (S.page > 0) { S.page--; requestView(); } };
    $('#dcvNextP').onclick = function () { if (S.view && S.page < S.view.pages - 1) { S.page++; requestView(); } };
    $('#dcvAll').onclick = function () { S.off = []; renderTable(); };
    $('#dcvNone').onclick = function () { if (S.view) S.off = S.view.headers.slice(); renderTable(); };

    var viewSeq = 0;
    function requestView() {
      if (!S.src) return;
      var my = ++viewSeq;
      $('#dcvTw').classList.add('dcv-busy');
      ch.send({ cmd: 'view', table: S.table, opts: S.read, q: S.q, sort: S.sort, page: S.page, pageSize: 100 }).then(function (v) {
        if (my !== viewSeq) return;
        S.view = v; S.page = v.page;
        $('#dcvTw').classList.remove('dcv-busy');
        $('#dcvPrev').hidden = false; $('#dcvConv').hidden = false;
        var w = (S.src.warnings || []).concat(v.warnings || []);
        warnings(w);
        if (S.src.kind === 'csv' && S.read.delim === 'auto' && v.delim) { var o = $('#dcvDelim').options[0]; o.textContent = 'Detect (' + DELIM_NAMES[v.delim] + ')'; }
        var ex = $('#dcvExpBox');
        ex.hidden = !(S.src.kind === 'json' && v.paths && v.paths.length);
        if (!ex.hidden) $('#dcvExp').innerHTML = '<option value="">— keep one row per record —</option>' + v.paths.map(function (p) { return '<option value="' + esc(p) + '"' + (p === S.read.expand ? ' selected' : '') + '>' + esc(p) + '</option>'; }).join('');
        flatNote(v);
        renderTable();
      }, function (e) { if (my !== viewSeq) return; $('#dcvTw').classList.remove('dcv-busy'); status(e.message, true); });
    }
    function flatNote(v) {
      var n = $('#dcvFlatNote');
      if (S.src.kind !== 'json') { n.hidden = true; return; }
      var t = [];
      t.push(S.read.objects === 'flat' ? 'Nested objects become dot columns, for example address.city.' : 'Nested objects are kept as JSON text in one cell.');
      t.push(S.read.arrays === 'index' ? 'Arrays become numbered columns (tags.0, tags.1); empty arrays are written as [].' : S.read.arrays === 'join' ? 'Arrays of simple values are joined with “; ” in one cell; arrays of objects are kept as JSON text. A joined list cannot be turned back into an array automatically.' : 'Arrays are kept as JSON text in one cell, such as ["a","b"].');
      if (S.read.expand) t.push('Each item of ' + S.read.expand + ' gets its own row; the other fields are repeated.');
      t.push('Converting back to JSON with “Rebuild nested objects” and “Turn JSON text back into objects” restores this structure.');
      n.textContent = t.join(' '); n.hidden = false;
    }
    function renderTable() {
      var v = S.view; if (!v) return;
      var sel = v.headers.length - v.headers.filter(function (h) { return S.off.indexOf(h) >= 0; }).length;
      $('#dcvCount').textContent = v.total.toLocaleString() + ' row' + (v.total === 1 ? '' : 's') + ' × ' + v.headers.length.toLocaleString() + ' column' + (v.headers.length === 1 ? '' : 's') + (S.q ? ' · ' + v.count.toLocaleString() + ' match' + (v.count === 1 ? '' : 'es') : '');
      $('#dcvColSel').textContent = sel.toLocaleString() + ' of ' + v.headers.length.toLocaleString() + ' columns selected';
      var kindL = { n: 'number', b: 'true/false', o: 'JSON', s: 'text' };
      var h = '<thead><tr><th class="dcv-rn" scope="col">#</th>' + v.headers.map(function (name, i) {
        var on = S.off.indexOf(name) < 0, so = S.sort && S.sort.col === i ? S.sort.dir : '';
        return '<th scope="col" class="' + (on ? '' : 'dcv-offc') + '"' + (so ? ' aria-sort="' + (so === 'asc' ? 'ascending' : 'descending') + '"' : '') + '><div class="dcv-th"><input type="checkbox" data-c="' + i + '"' + (on ? ' checked' : '') + ' aria-label="Include column ' + esc(name) + '"><button type="button" data-s="' + i + '" title="Sort by ' + esc(name) + '">' + esc(name) + '<i>' + (so === 'asc' ? ' ▲' : so === 'desc' ? ' ▼' : '') + '</i></button></div>' + (v.kinds[i] ? '<small>' + kindL[v.kinds[i]] + '</small>' : '') + '</th>';
      }).join('') + '</tr></thead><tbody>';
      if (!v.rows.length) h += '<tr><td class="dcv-empty" colspan="' + (v.headers.length + 1) + '">' + (S.q ? 'No rows match “' + esc(S.q) + '”.' : 'This table has no data rows.') + '</td></tr>';
      v.rows.forEach(function (r) {
        h += '<tr><td class="dcv-rn">' + r.n + '</td>' + r.c.map(function (c, i) { var off = S.off.indexOf(v.headers[i]) >= 0 ? ' class="dcv-offc"' : ''; return c === null ? '<td' + off + '></td>' : '<td' + off + (c.length > 30 || c.indexOf('\n') >= 0 ? ' title="' + esc(c) + '"' : '') + '>' + esc(c.replace(/\r?\n/g, ' ↵ ')) + '</td>'; }).join('') + '</tr>';
      });
      $('#dcvT').innerHTML = h + '</tbody>';
      $('#dcvPgT').textContent = 'Page ' + (v.page + 1).toLocaleString() + ' of ' + v.pages.toLocaleString();
      $('#dcvPrevP').disabled = v.page <= 0; $('#dcvNextP').disabled = v.page >= v.pages - 1;
      $('#dcvOnlyBox').hidden = !S.q || v.count === v.total; $('#dcvOnlyN').textContent = v.count.toLocaleString();
    }
    $('#dcvT').addEventListener('change', function (e) {
      var c = e.target.dataset.c; if (c === undefined) return;
      var name = S.view.headers[+c], k = S.off.indexOf(name);
      if (e.target.checked && k >= 0) S.off.splice(k, 1); else if (!e.target.checked && k < 0) S.off.push(name);
      renderTable();
    });
    $('#dcvT').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-s]'); if (!b) return;
      var c = +b.dataset.s;
      S.sort = !S.sort || S.sort.col !== c ? { col: c, dir: 'asc' } : S.sort.dir === 'asc' ? { col: c, dir: 'desc' } : null;
      S.page = 0; requestView();
    });

    /* ---- output ---- */
    var EXT = { json: 'json', csv: 'csv', xlsx: 'xlsx' }, LABEL = { json: 'JSON', csv: 'CSV', xlsx: 'Excel' };
    function outExt() { if (S.target === 'json') return $('#dcvLayout').value === 'jsonl' ? 'jsonl' : 'json'; if (S.target === 'csv') { if (S.src && S.src.tables.length > 1 && $('#dcvScope').value === 'all') return 'zip'; return $('#dcvOD').value === '\\t' ? 'tsv' : 'csv'; } return 'xlsx'; }
    function setTarget(t) {
      S.target = t;
      panel.querySelectorAll('#dcvTo button').forEach(function (b) { var on = b.dataset.t === t; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on); });
      panel.querySelectorAll('.dcv-o').forEach(function (o) { o.hidden = o.dataset.o !== t; });
      $('#dcvGo').textContent = 'Convert to ' + LABEL[t];
      $('#dcvExt').textContent = '.' + outExt();
      $('#dcvSheetBox').hidden = !!(S.src && S.src.tables.length > 1 && $('#dcvScope').value === 'all');
      S.result = null; $('#dcvRes').hidden = true;
    }
    panel.querySelectorAll('#dcvTo button').forEach(function (b) { b.onclick = function () { setTarget(b.dataset.t); }; });
    ['#dcvLayout', '#dcvOD', '#dcvScope'].forEach(function (s) { $(s).addEventListener('change', function () { setTarget(S.target); }); });

    function outOpts() {
      if (S.target === 'json') return { layout: $('#dcvLayout').value, indent: $('#dcvIndent').value, empty: $('#dcvEmpty').value, nest: $('#dcvNest').checked, types: $('#dcvTypes').checked, parseJson: $('#dcvPJ').checked };
      if (S.target === 'csv') return { delim: $('#dcvOD').value, header: $('#dcvOH').checked, quoteAll: $('#dcvQA').checked, bom: $('#dcvBom').checked };
      return { header: $('#dcvXH').checked, numbers: $('#dcvXN').checked, dates: $('#dcvXD').checked, sheet: $('#dcvSheet').value.trim() };
    }
    function fileName() { var b = ($('#dcvFn').value || '').trim().replace(/[\\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '') || 'data'; return b + '.' + outExt(); }
    var busy = false;
    $('#dcvGo').onclick = function () {
      if (busy || !S.src) return;
      busy = true; var go = $('#dcvGo'); go.disabled = true; go.textContent = 'Converting…';
      status('Converting…', false, true);
      var all = S.src.tables.length > 1 && $('#dcvScope').value === 'all';
      ch.send({ cmd: 'export', table: S.table, all: all, opts: S.read, q: S.q, onlyMatches: !!S.q && $('#dcvOnly').checked, sort: S.sort, off: S.off, target: S.target, out: outOpts() }).then(function (r) {
        busy = false; go.disabled = false; setTarget(S.target);
        var f = r.files[0], blob = new Blob([f.buf], { type: f.mime });
        S.result = { blob: blob, name: fileName(), text: r.text, cut: r.cut, mime: f.mime };
        $('#dcvRes').hidden = false;
        $('#dcvResN').textContent = S.result.name;
        $('#dcvResM').textContent = env.fmtBytes(blob.size) + ' · ' + r.rows.toLocaleString() + ' row' + (r.rows === 1 ? '' : 's') + ' × ' + r.cols.toLocaleString() + ' column' + (r.cols === 1 ? '' : 's') + (r.tables > 1 ? ' · ' + r.tables + ' ' + (S.target === 'xlsx' ? 'worksheets' : S.target === 'csv' ? 'CSV files in a ZIP' : 'tables') : '');
        var out = $('#dcvOut');
        if (r.text !== undefined) {
          out.hidden = false;
          var shown = r.text.length > 60000 ? r.text.slice(0, 60000) : r.text;
          out.innerHTML = (S.target === 'json' && shown.length < 200000 ? hiJSON(shown) : esc(shown)) + (r.text.length > 60000 || r.cut ? '\n<span class="dcv-more">… preview shortened. The download contains everything.</span>' : '');
        } else { out.hidden = true; }
        $('#dcvCopy').hidden = r.text === undefined || r.cut || blob.size > 20 * 1048576;
        warnings((S.src.warnings || []).concat(r.warnings || []).filter(function (x, i, a) { return a.indexOf(x) === i; }));
        status('');
        if (window.trackEvent) window.trackEvent('tool_convert', { tool: 'json-csv-excel-converter', from: S.src.kind, to: S.target });
      }, function (e) { busy = false; go.disabled = false; setTarget(S.target); status(e.message, true); });
    };
    $('#dcvDl').onclick = function () { if (S.result) env.download(S.result.blob, fileName()); };
    $('#dcvCopy').onclick = function () {
      if (!S.result) return;
      S.result.blob.text().then(function (t) { return navigator.clipboard.writeText(t.replace(/^﻿/, '')); }).then(function () { var b = $('#dcvCopy'); b.textContent = 'Copied'; setTimeout(function () { b.textContent = 'Copy'; }, 1500); }, function () { status('Copying is not allowed here. Use Download instead.', true); });
    };
    $('#dcvFn').addEventListener('input', function () { if (S.result) $('#dcvResN').textContent = fileName(); });
    panel.addEventListener('change', function (e) { if (e.target.closest('#dcvConv') && e.target.id !== 'dcvFn') { S.result = null; $('#dcvRes').hidden = true; } });
  };
})();
