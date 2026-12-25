/* pdftoexcel-engine.js — Tarumak Studio PDF to Excel engine
 *
 * HONESTY NOTE (read before assuming this matches Acrobat/SmallPDF):
 * There is no ML-based table detector here. This is a real, well-established
 * technique — the same family of approach used by open-source tools like
 * pdfplumber and Camelot's "stream" mode: read each text run's actual (x,y)
 * position from the PDF's own content stream (or, for scanned pages, from
 * OCR word bounding boxes), cluster runs into rows by shared Y position and
 * into columns by the horizontal space they share (so left-aligned, centred
 * and right-aligned columns all work), then place each run into its
 * (row, column) cell. It works well on clean, evenly-spaced tabular data —
 * invoices, exports from spreadsheets, bank statements, most real-world
 * "print to PDF" tables. It does NOT reconstruct tables via drawn ruling
 * lines (that needs the PDF's raw vector operator stream, a materially
 * bigger scope — noted as a future improvement, not silently attempted).
 * The tool's own UI and FAQ must say this plainly, not imply parity with
 * server-side ML table detection.
 *
 * All clustering/grid/classification logic below is pure (no DOM, no
 * pdf.js, no Tesseract) so it can be unit-tested with synthetic data.
 */
(function () {
  'use strict';
  if (window.PdfToExcelEngine) return;

  /* ── Row clustering: group positioned items sharing a Y band ────────
     Greedy nearest-cluster assignment against a running average, which
     tolerates the small per-character baseline jitter real PDFs have
     without needing a fixed grid. */
  function clusterRows(items, yTolerance) {
    var sorted = items.slice().sort(function (a, b) { return a.y - b.y; });
    var rows = [];
    for (var i = 0; i < sorted.length; i++) {
      var it = sorted[i], row = null;
      for (var r = 0; r < rows.length; r++) {
        if (Math.abs(rows[r].yAvg - it.y) <= yTolerance) { row = rows[r]; break; }
      }
      if (!row) { row = { yAvg: it.y, items: [] }; rows.push(row); }
      row.items.push(it);
      var sum = 0; for (var k = 0; k < row.items.length; k++) sum += row.items[k].y;
      row.yAvg = sum / row.items.length;
    }
    rows.forEach(function (row) { row.items.sort(function (a, b) { return a.x - b.x; }); });
    rows.sort(function (a, b) { return a.yAvg - b.yAvg; });
    return rows;
  }

  /* ── Merge adjacent words within a row into "cell runs" ──────────────
     Column-boundary detection below treats each run's START x as a
     column candidate. Without this pass, a two-word cell like "New York"
     — two separate PDF text items with a small (~1-6pt) gap between them
     — gets misread as two DIFFERENT columns, because the second word's
     raw x-start can be far enough from the first to look like a new
     column on its own. The fix: collapse words separated by a SMALL gap
     (ordinary inter-word spacing) into one run before column detection
     ever sees them; only a LARGE gap (an actual column boundary) should
     produce a new run. wordGap is deliberately much smaller than the
     xTolerance used for column clustering — they answer different
     questions ("is this the same word-cluster" vs "is this the same
     column across rows"). */
  /* wordGap accepts either a fixed number (existing behavior, exactly as
     before) or the string 'auto', which scales the gap to each row's own
     font size instead of using one constant for every row. A fixed 3pt
     gap works for typical 10-12pt body text but is too tight for a large
     18pt name or heading, where normal single-space gaps are
     proportionally wider — exactly the case that caused "Marco" and
     "Torres" to stay two separate runs instead of merging into one name
     during testing. 'auto' is opt-in so nothing that already depends on
     a fixed gap changes behavior. */
  function mergeWordRuns(rows, wordGap) {
    var auto = wordGap === 'auto';
    return rows.map(function (row) {
      var runs = [];
      var rowGap = gapForRow(row, auto ? autoGapForRow(row) : wordGap);
      row.items.forEach(function (it) {
        var last = runs[runs.length - 1];
        if (last && (it.x - (last.x + last.w)) <= rowGap) {
          last.text += ' ' + it.text;
          last.w = (it.x + it.w) - last.x;
          if (isBoldFont(it.fontName)) last.bold = true;
          if (isItalicFont(it.fontName)) last.italic = true;
          if (it.fontSize) last.maxFontSize = Math.max(last.maxFontSize || 0, it.fontSize);
        } else {
          runs.push({
            text: it.text, x: it.x, w: it.w, y: it.y,
            bold: isBoldFont(it.fontName), italic: isItalicFont(it.fontName),
            maxFontSize: it.fontSize || 0
          });
        }
      });
      return { yAvg: row.yAvg, items: runs };
    });
  }
  /* A space is wider in larger text, so the gap grows with it. Words read
     by OCR have no font size, and their boxes hug the letters, which makes
     the spaces look wider still; there the height of the words is used. */
  function gapForRow(row, gap) {
    var ocr = row.items.filter(function (it) { return it.ocr; }).map(function (it) { return it.h; }).sort(function (a, b) { return a - b; });
    if (ocr.length) return Math.max(gap, ocr[Math.floor(ocr.length / 2)] * 0.7);
    var size = 10;
    row.items.forEach(function (it) { if (it.fontSize) size = Math.max(size, it.fontSize); });
    return Math.max(gap, Math.min(gap * size / 10, size * 0.4));
  }
  function autoGapForRow(row) {
    var maxSize = 10;
    row.items.forEach(function (it) { if (it.fontSize) maxSize = Math.max(maxSize, it.fontSize); });
    return Math.max(3, maxSize * 0.32);
  }

  /* ── Column detection: cluster X-start positions across ALL rows into
     shared column anchors. Real tabular data — even without ruling lines
     — reuses the same handful of X starts row after row; this is exactly
     the signal that makes whitespace-based extraction work. Operates on
     merged cell runs (see mergeWordRuns), not raw words. ── */
  function detectColumnBoundaries(rows, xTolerance) {
    var xs = [];
    rows.forEach(function (row) { row.items.forEach(function (it) { xs.push(it.x); }); });
    xs.sort(function (a, b) { return a - b; });
    var cols = [];
    for (var i = 0; i < xs.length; i++) {
      var x = xs[i], col = null;
      for (var c = 0; c < cols.length; c++) {
        if (Math.abs(cols[c].xAvg - x) <= xTolerance) { col = cols[c]; break; }
      }
      if (!col) { col = { xAvg: x, count: 0 }; cols.push(col); }
      col.xAvg = (col.xAvg * col.count + x) / (col.count + 1);
      col.count++;
    }
    cols.sort(function (a, b) { return a.xAvg - b.xAvg; });
    return cols.map(function (c) { return c.xAvg; });
  }

  /* ── Column layout: which stretches of the page's width are columns? ──
     Clustering START positions only works for left-aligned text: in a
     right-aligned column "2" and "10" start in different places, and so
     does their heading. What the cells of any column do share, however
     they are aligned, is horizontal space. So:
       1. Take the rows with two or more cells (titles and paragraphs say
          nothing about columns) and join all cells that overlap.
       2. A cell reaching over several columns (a heading such as "2025"
          above Q1 and Q2) glues them together. While a row still has two
          cells inside one column, cut it where the most rows have a gap
          and the fewest cells cross — if the gaps are at least as many.
       3. A left-aligned heading above short right-aligned numbers may
          not touch them at all. If a column holds only its heading, and
          the neighbour has none, they belong together.
     Returns [{lo, hi}], left to right. ── */
  function layoutColumns(rows) {
    var multi = rows.filter(function (r) { return r.items.length > 1; });
    var src = multi.length ? multi : rows;
    var runs = [];
    src.forEach(function (r, ri) {
      r.items.forEach(function (it) { runs.push({ lo: it.x, hi: it.x + Math.max(it.w, 1), row: ri }); });
    });
    function join(list) {
      var out = [];
      list.slice().sort(function (a, b) { return a.lo - b.lo; }).forEach(function (r) {
        var last = out[out.length - 1];
        if (last && r.lo < last.hi - 0.5) { last.hi = Math.max(last.hi, r.hi); last.runs.push(r); }
        else out.push({ lo: r.lo, hi: r.hi, runs: [r] });
      });
      return out;
    }
    function cut(col) {
      var byRow = {}, clash = false;
      col.runs.forEach(function (r) {
        if (byRow[r.row]) clash = true;
        (byRow[r.row] = byRow[r.row] || []).push(r);
      });
      if (!clash) return [col];
      var edges = [];
      col.runs.forEach(function (r) { edges.push(r.lo, r.hi); });
      edges.sort(function (a, b) { return a - b; });
      var keys = Object.keys(byRow), best = null;
      for (var i = 1; i < edges.length; i++) {
        var width = edges[i] - edges[i - 1];
        if (width < 0.2) continue;
        var m = (edges[i] + edges[i - 1]) / 2, gaps = 0, crossed = 0;
        keys.forEach(function (k) {
          var left = false, right = false, over = false;
          byRow[k].forEach(function (r) { if (r.hi <= m) left = true; else if (r.lo >= m) right = true; else over = true; });
          if (over) crossed++; else if (left && right) gaps++;
        });
        if (!gaps || gaps < crossed) continue;
        var score = gaps - 2 * crossed;
        if (!best || score > best.score || (score === best.score && width > best.width)) best = { m: m, score: score, width: width };
      }
      if (!best) return [col];
      var parts = join(col.runs.filter(function (r) { return r.hi <= best.m || r.lo >= best.m; }));
      return Array.prototype.concat.apply([], parts.map(cut));
    }
    var cols = Array.prototype.concat.apply([], join(runs).map(cut));
    cols.sort(function (a, b) { return a.lo - b.lo; });

    function has(col, row) { return col.runs.some(function (r) { return r.row === row; }); }
    function pair(a, b) { /* one is only a heading, the other has none */
      return (a.runs.length === 1 && has(a, 0) && !has(b, 0)) || (b.runs.length === 1 && has(b, 0) && !has(a, 0));
    }
    /* Match as many headings as possible, then prefer the smaller gaps.
       Taking them one by one can give "Price" to the quantities. */
    if (multi.length > 2) {
      var plan = [{ n: 0, d: 0, from: -1 }];
      for (var c = 1; c <= cols.length; c++) {
        plan[c] = { n: plan[c - 1].n, d: plan[c - 1].d, from: c - 1 };
        if (c > 1 && pair(cols[c - 2], cols[c - 1])) {
          var n = plan[c - 2].n + 1, d = plan[c - 2].d + cols[c - 1].lo - cols[c - 2].hi;
          if (n > plan[c].n || (n === plan[c].n && d < plan[c].d)) plan[c] = { n: n, d: d, from: c - 2 };
        }
      }
      for (var e = cols.length; e > 0; e = plan[e].from) {
        if (e - plan[e].from === 2) cols.splice(e - 2, 2, { lo: cols[e - 2].lo, hi: cols[e - 1].hi, runs: cols[e - 2].runs.concat(cols[e - 1].runs) });
      }
    }
    return cols.map(function (c) { return { lo: c.lo, hi: c.hi }; });
  }

  /* The column a cell belongs to: the one it shares most space with. A
     cell that covers most of several columns goes into the first of them,
     as a merged heading does in a spreadsheet. */
  function columnFor(it, columns) {
    var lo = it.x, hi = it.x + Math.max(it.w, 1), best = 0, bestOver = 0, near = Infinity, nearest = 0;
    for (var c = 0; c < columns.length; c++) {
      var over = Math.min(hi, columns[c].hi) - Math.max(lo, columns[c].lo);
      if (over > 0) {
        if (over >= (columns[c].hi - columns[c].lo) * 0.6 && over < (hi - lo) * 0.9) return c;
        if (over > bestOver) { bestOver = over; best = c; }
      } else if (-over < near) { near = -over; nearest = c; }
    }
    return bestOver ? best : nearest;
  }

  /* ── A cell whose text wraps onto several lines ───────────────────────
     Its lines sit close together, and the other cells of that row have
     only one line. Lines are joined into one row when a tight group has
     exactly one line with the most cells, the rest hold no numbers, and
     the space around the group is clearly larger than the space inside. */
  function joinWrappedLines(rows) {
    function size(row) { var m = maxRowFontSize(row); return m || 10; }
    function gap(i) { return rows[i].yAvg - rows[i - 1].yAvg; }
    var out = [], i = 0;
    while (i < rows.length) {
      var j = i, inside = 0;
      while (j + 1 < rows.length && gap(j + 1) <= 1.45 * Math.min(size(rows[j]), size(rows[j + 1]))) { j++; inside = Math.max(inside, gap(j)); }
      var group = rows.slice(i, j + 1);
      var most = Math.max.apply(null, group.map(function (r) { return r.items.length; }));
      var full = group.filter(function (r) { return r.items.length === most; });
      var before = i ? gap(i) : Infinity, after = j + 1 < rows.length ? gap(j + 1) : Infinity;
      if (group.length > 1 && most > 1 && full.length === 1 && Math.min(before, after) >= inside * 1.2 && (i || j + 1 < rows.length) &&
          group.every(function (r) { return r === full[0] || !r.items.some(function (it) { return isNumeric(it.text); }); })) {
        out.push({ yAvg: full[0].yAvg, items: Array.prototype.concat.apply([], group.map(function (r) { return r.items; })) });
      } else out.push.apply(out, group);
      i = j + 1;
    }
    return out;
  }
  function isNumeric(s) { return /^[\s(+-]*[$€£¥₹]?\s*[\d.,]*\d[\d.,]*\s*[%)]?$/.test(s); }

  /* ── Build the row×column text grid, bucketing each item into its
     column. Multiple items landing in the same cell (e.g.
     "Total" and "Cost" both under one wide header) are joined with a
     space rather than one silently overwriting the other. ── */
  function buildGrid(rows, columns) {
    var fmt = rows.map(function () {
      var r = new Array(columns.length);
      for (var i = 0; i < r.length; i++) r[i] = { bold: false, italic: false, maxFontSize: 0 };
      return r;
    });
    var grid = rows.map(function (row, rIdx) {
      var cells = new Array(columns.length);
      for (var i = 0; i < cells.length; i++) cells[i] = '';
      row.items.forEach(function (it) {
        var bestIdx = columnFor(it, columns);
        cells[bestIdx] = cells[bestIdx] ? cells[bestIdx] + ' ' + it.text : it.text;
        if (it.bold) fmt[rIdx][bestIdx].bold = true;
        if (it.italic) fmt[rIdx][bestIdx].italic = true;
        if (it.maxFontSize) fmt[rIdx][bestIdx].maxFontSize = Math.max(fmt[rIdx][bestIdx].maxFontSize, it.maxFontSize);
      });
      return cells;
    });
    return { grid: grid, fmt: fmt };
  }

  /* ── Cell type classification ────────────────────────────────────────
     Numbers/currency: safe to coerce to a real numeric cell — parsing
     "$1,234.56" -> 1234.56 is unambiguous.
     Dates: DELIBERATELY kept as readable text, not coerced to an Excel
     date serial. "03/04/2026" is genuinely ambiguous (US MM/DD vs
     international DD/MM) with no reliable way to tell from the text
     alone — silently guessing risks writing a WRONG date into someone's
     spreadsheet, which is worse than a plain but correct text cell. */
  function classifyCell(text) {
    var t = (text || '').trim();
    if (!t) return { type: 's', value: '' };
    if (/^[$€£¥]?\s*-?[\d,]+\.?\d*\s*[$€£¥]?%?$/.test(t) && /\d/.test(t)) {
      var isPct = /%$/.test(t);
      var num = parseFloat(t.replace(/[^0-9.\-]/g, ''));
      if (!isNaN(num)) return { type: 'n', value: isPct ? num / 100 : num, display: t };
    }
    return { type: 's', value: t };
  }

  /* ── Merged-cell heuristic ────────────────────────────────────────────
     A row with far fewer populated cells than the page's typical column
     count, whose one populated cell sits at the row's leftmost column,
     reads as a section header/merged banner (e.g. "Q1 Results" spanning
     the full table width) rather than a sparse data row. Real PDF merge
     info isn't exposed via text position alone, so this is a considered
     approximation — documented, not asserted as exact. */
  function detectMergeRows(grid, typicalColCount) {
    var merges = [];
    grid.forEach(function (row, rIdx) {
      var populated = row.reduce(function (n, c) { return n + (c ? 1 : 0); }, 0);
      if (populated === 1 && row[0] && typicalColCount > 2) {
        merges.push({ row: rIdx, fromCol: 0, toCol: typicalColCount - 1 });
      }
    });
    return merges;
  }

  /* ── Orchestration: positioned items -> grid, given tunable tolerances
     (Best/Balanced/Fast quality tiers translate to tolerance choices at
     the call site, not different algorithms). ── */
  /* ── Document classification ──────────────────────────────────────
     HONESTY NOTE: this is rule-based structural analysis, not a trained
     classifier. It answers a narrower, defensible question — "does this
     page look grid-like, card-like, or prose-like?" — using signals we
     can actually measure (item count, column-alignment strength, font-
     size spread, line length). It does NOT attempt to distinguish
     semantically similar layouts that share the same visual structure
     (e.g. "invoice" vs "price list" vs "bank statement" all look like
     the same grid-of-numbers signature; "brochure" vs "magazine" vs
     "manual" all look like the same multi-column-prose signature). We
     return four honestly-distinguishable buckets, each mapped to a
     genuinely different reconstruction strategy, plus a qualitative
     confidence (based on how many signals agree, not a manufactured
     percentage) and the actual reasons — shown to the user, not hidden. */
  function classifyPage(items, pageWidth) {
    if (!items.length) return { type: 'mixed', confidence: 'low', reasons: ['No text detected on this page.'] };
    var reasons = [];
    var n = items.length;
    var sizes = items.map(function (it) { return it.fontSize || 10; }).sort(function (a, b) { return a - b; });
    var medianSize = sizes[Math.floor(sizes.length / 2)];
    var minSize = sizes[0];
    var maxSize = sizes[sizes.length - 1];
    /* Compared against minSize, not medianSize: with a small sample, a
       title split across multiple items (a first name and last name as
       two separate text items, for instance) can itself dominate the
       item count and pull the median toward the large size rather than
       the body-text size, masking a real dominant title. minSize stays
       anchored to the smallest text on the page regardless of how many
       items share the large size. */
    var hasLargeTitle = maxSize >= minSize * 1.4 && maxSize >= 14;

    var rows = mergeWordRuns(clusterRows(items, 3), 'auto');
    var colXs = detectColumnBoundaries(rows, 8);
    /* Real table signal: does a SMALL set of X-positions get hit by a
       MEANINGFUL share of distinct rows, not just "this row happens to
       have more than one word"? A name like "Marco Torres" and a price
       row like "Widget    $12.99" both have 2+ items per row — the
       difference is that a real table column recurs at the same X
       across many different rows, while prose word-starts don't. */
    var rowsHittingCol = colXs.map(function (cx) {
      var count = 0;
      rows.forEach(function (row) {
        if (row.items.some(function (it) { return Math.abs(it.x - cx) <= 8; })) count++;
      });
      return count;
    });
    /* The leftmost column is almost always just the shared left margin —
       every left-aligned block of text has one, table or not, so on its
       own it's not evidence of a grid. Only count column 2 onward:
       finding via testing (the brief's own business-card example) that
       counting the margin column let a plain left-aligned card trip the
       table threshold. */
    var nonMarginHits = rowsHittingCol.slice(1);
    var realColumns = nonMarginHits.filter(function (c) { return rows.length && (c / rows.length) >= 0.3; }).length;
    /* Require a real minimum sample size before trusting a "recurring
       column" statistic — with only a handful of rows, 30% is just one
       or two rows, which coincidental alignment can satisfy by chance
       (found during testing: short, unrelated second-words on a business
       card landing within the clustering tolerance of each other). */
    var strongTable = realColumns >= 2 && colXs.length <= 12 && rows.length >= 6;
    var columnAlignmentScore = rows.length ? Math.max.apply(null, rowsHittingCol.concat([0])) / rows.length : 0;

    var totalChars = items.reduce(function (s, it) { return s + (it.text || '').length; }, 0);
    var avgLineLen = rows.length ? totalChars / rows.length : 0;
    var isVeryShort = n <= 30 && rows.length <= 14;

    /* A small table is still a table: several rows that share the same cell
       positions. Without this, anything under 6 rows was read as prose and
       the whole table landed in one cell. */
    function sameEdge(a, b) { return Math.abs(a.x - b.x) <= 5 || Math.abs(a.x + a.w - b.x - b.w) <= 5; }
    /* Cells are set well apart. Justified prose also leaves gaps between
       words, but narrower ones, and its words don't line up row after row. */
    var cellRows = rows.filter(function (r) {
      for (var i = 1; i < r.items.length; i++) if (r.items[i].x - r.items[i - 1].x - r.items[i - 1].w < medianSize) return false;
      return r.items.length > 1;
    });
    function lined(group) {
      var need = (group.length - 1) * 0.6;
      return group.filter(function (row) {
        return row.items.filter(function (it) {
          return group.filter(function (o) { return o !== row && o.items.some(function (b) { return sameEdge(it, b); }); }).length >= need;
        }).length >= row.items.length * 0.75;
      });
    }
    var wide = lined(cellRows.filter(function (r) { return r.items.length >= 3; })).length;
    var pairs = lined(cellRows.filter(function (r) { return r.items.length === 2; }));
    var numPairs = pairs.filter(function (r) { return isNumeric(r.items[1].text); }).length;
    /* Titles, address lines and the extra lines of a wrapped cell are short
       and stand alone. They don't make a page less of a table; full-width
       lines of prose do. */
    var textLo = Math.min.apply(null, items.map(function (it) { return it.x; }));
    var textHi = Math.max.apply(null, items.map(function (it) { return it.x + it.w; }));
    var judged = rows.filter(function (r) { return r.items.length > 1 || r.items[0].w > (textHi - textLo) * 0.5; }).length;
    if ((wide >= 3 && wide >= judged * 0.5) ||
        (pairs.length >= 4 && pairs.length >= rows.length * 0.6 && numPairs >= pairs.length * 0.6)) {
      reasons.push((wide >= 3 ? wide : pairs.length) + ' of ' + rows.length + ' rows share the same cell positions.');
      return { type: 'table', confidence: 'medium', reasons: reasons };
    }

    /* Card-likelihood is checked first and on its own merits, not merely
       as a "table signal absent" fallback — a very short document with a
       dominant large title is distinctive enough that it shouldn't be
       overridden by a borderline/coincidental table signal, which is
       exactly the failure mode a small row count makes possible. */
    if (isVeryShort && hasLargeTitle) {
      reasons.push(n + ' text items total \u2014 a very short document.');
      reasons.push('A dominant large title/name (font size ' + Math.round(maxSize) + 'pt vs a ' + Math.round(medianSize) + 'pt median) suggests a name or heading, not a data grid.');
      if (realColumns === 0) reasons.push('No column position repeats across multiple rows.');
      var conf = (n <= 18 && maxSize >= minSize * 1.8 && !strongTable) ? 'high' : 'medium';
      return { type: 'card', confidence: conf, reasons: reasons };
    }
    if (strongTable) {
      reasons.push(realColumns + ' column position(s) each recur across at least 30% of rows.');
      reasons.push(colXs.length + ' distinct column positions detected overall.');
      var conf2 = columnAlignmentScore >= 0.7 ? 'high' : 'medium';
      return { type: 'table', confidence: conf2, reasons: reasons };
    }
    if (avgLineLen >= 45 && rows.length >= 6) {
      reasons.push('Long average line length (' + Math.round(avgLineLen) + ' characters) with no recurring column alignment \u2014 reads like continuous prose.');
      var conf3 = (avgLineLen >= 60 && realColumns === 0) ? 'high' : 'medium';
      return { type: 'report', confidence: conf3, reasons: reasons };
    }
    reasons.push('No single pattern (grid, short card, or long-form prose) dominated strongly enough to classify confidently.');
    return { type: 'mixed', confidence: 'low', reasons: reasons };
  }

  /* ── Paragraph-block grouping ──────────────────────────────────────
     The reconstruction path for 'card' and 'report' pages, and the
     direct fix for the exact bug the brief opens with: a name, handle,
     title line and quote getting torn across unrelated grid cells
     (A4/A5/A6/B6) because the table-grid path assumes everything is a
     table row. This instead groups consecutive rows into logical blocks
     — a new block starts on a real Y-gap (a paragraph/section break) or
     a real jump in font size (a new heading) — and emits ONE block per
     output row, with the full text joined and wrapped, rather than
     splitting it across columns it was never meant to occupy. */
  function groupIntoParagraphBlocks(rows, opts) {
    opts = opts || {};
    var gapMult = opts.gapMultiplier || 1.8;
    if (!rows.length) return [];
    var gaps = [];
    for (var i = 1; i < rows.length; i++) gaps.push(rows[i].yAvg - rows[i - 1].yAvg);
    var sorted = gaps.slice().sort(function (a, b) { return a - b; });
    var median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 14;
    var threshold = Math.max(median * gapMult, median + 6);

    var blocks = [];
    var current = { rows: [rows[0]], maxFontSize: maxRowFontSize(rows[0]) };
    for (var j = 1; j < rows.length; j++) {
      var prevSize = current.maxFontSize;
      var thisSize = maxRowFontSize(rows[j]);
      var bigGap = gaps[j - 1] > threshold;
      var fontJump = prevSize && thisSize && (thisSize / prevSize >= 1.35 || prevSize / thisSize >= 1.35);
      if (bigGap || fontJump) {
        blocks.push(current);
        current = { rows: [rows[j]], maxFontSize: thisSize };
      } else {
        current.rows.push(rows[j]);
        current.maxFontSize = Math.max(current.maxFontSize, thisSize);
      }
    }
    blocks.push(current);

    return blocks.map(function (b) {
      var lineTexts = b.rows.map(function (row) { return row.items.map(function (it) { return it.text; }).join(' '); });
      var anyBold = b.rows.some(function (row) { return row.items.some(function (it) { return it.bold; }); });
      var anyItalic = b.rows.some(function (row) { return row.items.some(function (it) { return it.italic; }); });
      return { text: lineTexts.join('\n'), lineCount: lineTexts.length, bold: anyBold, italic: anyItalic, fontSize: b.maxFontSize };
    });
  }
  function maxRowFontSize(row) {
    var m = 0;
    row.items.forEach(function (it) { if (it.maxFontSize) m = Math.max(m, it.maxFontSize); });
    return m;
  }

  /* ── Multi-column reading order ────────────────────────────────────
     Detects a real gap in the page's X-position histogram (e.g. a
     two-column brochure/report) and, when found, splits items into
     column groups so each column reads top-to-bottom on its own before
     moving to the next column — rather than naively sorting by Y alone,
     which would interleave two unrelated columns' sentences together.
     Only splits when the gap is genuinely wide (a real column gutter,
     not just uneven word spacing); a normal single-column page returns
     unchanged. */
  function detectReadingColumns(items, pageWidth) {
    if (!items.length || !pageWidth) return [items];
    var xs = items.map(function (it) { return it.x; }).sort(function (a, b) { return a - b; });
    var gutterMin = pageWidth * 0.06;
    var bestGap = 0, bestSplit = null;
    for (var i = 1; i < xs.length; i++) {
      var gap = xs[i] - xs[i - 1];
      if (gap > bestGap) { bestGap = gap; bestSplit = (xs[i] + xs[i - 1]) / 2; }
    }
    if (bestGap < gutterMin || bestSplit === null) return [items];
    var left = items.filter(function (it) { return it.x < bestSplit; });
    var right = items.filter(function (it) { return it.x >= bestSplit; });
    /* A genuine 2-column layout has multiple independent ROWS flowing on
       each side — not just 3+ items, which one wide line (a single row
       whose content happens to reach further right than usual) can
       satisfy on its own. Found via testing: a short business card with
       one long line was being split into fake "columns" this way,
       silently scrambling unrelated fields together on reconstruction. */
    var leftRowCount = countDistinctRows(left);
    var rightRowCount = countDistinctRows(right);
    /* 8, not 3 — found via testing that 3 is trivially satisfied by any
       left-aligned multi-word document (the shared margin plus a few
       varying second-word positions easily produces 3+ "rows" on each
       side of some split point, even with no real second column at
       all). Requiring 8 means a short document (a business card, at
       isVeryShort's <=14-row ceiling) structurally cannot trigger a
       split, while a genuinely long two-column page still can. */
    if (leftRowCount < 8 || rightRowCount < 8) return [items];
    return [left, right];
  }
  function countDistinctRows(items) {
    var ys = items.map(function (it) { return it.y; }).sort(function (a, b) { return a - b; });
    var count = 0, lastY = null;
    ys.forEach(function (y) { if (lastY === null || Math.abs(y - lastY) > 3) { count++; lastY = y; } });
    return count;
  }

  function blocksToGrid(blocks) {
    var grid = [], fmt = [];
    blocks.forEach(function (b) {
      grid.push([b.text]);
      fmt.push([{ bold: b.bold, italic: b.italic, maxFontSize: b.fontSize }]);
    });
    return { grid: grid, fmt: fmt, merges: [], columnCount: 1 };
  }

  /* ── Smart reconstruction: the actual "Smart Auto" / "Preserve Visual
     Layout" engine. Classifies the page, detects real multi-column
     layout, and routes each column to the strategy that actually fits
     it — table grid for table-like content, paragraph blocks (readable,
     unsplit sentences) for card/report/mixed content. Returns one
     {grid,fmt,merges} per detected column IN READING ORDER (left column
     fully, then right column), plus the classification actually used,
     so callers can show it to the user rather than hide the reasoning. */
  function reconstructSmart(items, pageWidth, opts) {
    opts = opts || {};
    var yTol = opts.yTolerance || 3, wordGap = opts.wordGap != null ? opts.wordGap : 'auto';
    var classification = classifyPage(items, pageWidth);
    /* A table is never read column by column: a long list has the same wide
       gaps as a two-column page, and used to lose its first column here. */
    if (classification.type === 'table') {
      return { classification: classification, multiColumn: false, results: reconstructPageBlocks(items, opts) };
    }
    var columnGroups = detectReadingColumns(items, pageWidth);
    var multiColumn = columnGroups.length > 1;
    var results = columnGroups.map(function (colItems) {
      var rows = mergeWordRuns(clusterRows(colItems, yTol), wordGap);
      var blocks = groupIntoParagraphBlocks(rows, opts);
      return blocksToGrid(blocks);
    });
    return { classification: classification, multiColumn: multiColumn, results: results };
  }

  function reconstructTable(items, opts) {
    opts = opts || {};
    var yTol = opts.yTolerance || 3;
    var wordGap = opts.wordGap != null ? opts.wordGap : 3;
    if (!items.length) return { grid: [], fmt: [], merges: [] };
    var rows = clusterRows(items, yTol);
    rows = mergeWordRuns(rows, wordGap);
    return tableFromRows(rows);
  }

  /* ── Multi-table-per-page detection ──────────────────────────────────
     reconstructTable (above) treats every item on a page as ONE table.
     That's wrong when a page genuinely has two independent tables with
     real vertical space between them — say, a summary table then a
     detail table below it. This detects those breaks and processes each
     block separately, so unrelated tables never get merged into one
     misaligned grid. Added as a NEW function, not a change to
     reconstructTable itself — existing callers are unaffected. */
  function splitRowsIntoBlocks(rows, gapMultiplier, minAbsoluteGap) {
    if (rows.length < 3) return [rows];
    var gaps = [];
    for (var i = 1; i < rows.length; i++) gaps.push(rows[i].yAvg - rows[i - 1].yAvg);
    var sorted = gaps.slice().sort(function (a, b) { return a - b; });
    var median = sorted[Math.floor(sorted.length / 2)] || 12;
    /* The usual distance between table rows, not between the lines of a
       wrapped cell, decides what counts as a break. */
    var usual = sorted[Math.floor((sorted.length - 1) * 0.8)];
    var threshold = Math.max(median * (gapMultiplier || 2.5), minAbsoluteGap || 24, usual * 1.6);
    var blocks = [], current = [rows[0]];
    for (var j = 1; j < rows.length; j++) {
      if (gaps[j - 1] > threshold) { blocks.push(current); current = []; }
      current.push(rows[j]);
    }
    blocks.push(current);
    /* A heading on its own belongs to the table below it. */
    for (var b = 0; b < blocks.length - 1; b++) {
      if (blocks[b].length === 1 && blocks[b][0].items.length === 1) { blocks[b + 1] = blocks[b].concat(blocks[b + 1]); blocks.splice(b, 1); b--; }
    }
    return blocks;
  }

  /* Shared by both single- and multi-table paths: rows (already
     clustered + word-merged) -> {grid, fmt, merges, columnCount}. This
     is exactly what reconstructTable did inline; factored out so
     reconstructPageBlocks can call it once per detected table block
     without duplicating the column-detection/grid-build/merge-detect
     logic a second time. */
  function tableFromRows(rows) {
    var columns = layoutColumns(rows);
    var built = buildGrid(joinWrappedLines(rows), columns);
    var grid = built.grid, fmt = built.fmt;
    var colCounts = {};
    grid.forEach(function (row) {
      var n = row.reduce(function (c, v) { return c + (v ? 1 : 0); }, 0);
      colCounts[n] = (colCounts[n] || 0) + 1;
    });
    var typical = 0, best = -1;
    Object.keys(colCounts).forEach(function (k) { if (colCounts[k] > best) { best = colCounts[k]; typical = +k; } });
    var merges = detectMergeRows(grid, typical);
    return { grid: grid, fmt: fmt, merges: merges, columnCount: columns.length };
  }

  function reconstructPageBlocks(items, opts) {
    opts = opts || {};
    var yTol = opts.yTolerance || 3;
    var wordGap = opts.wordGap != null ? opts.wordGap : 3;
    if (!items.length) return [];
    var rows = clusterRows(items, yTol);
    rows = mergeWordRuns(rows, wordGap);
    var blocks = splitRowsIntoBlocks(rows, opts.gapMultiplier, opts.minAbsoluteGap);
    return blocks.map(function (blockRows) { return tableFromRows(blockRows); });
  }

  /* ── pdf.js text items -> normalized {text,x,y,w,h,fontName,fontSize},
     top-down Y.

     IMPORTANT CORRECTION (found via a real test file, confirmed against
     pdf.js's own API docs and issue tracker): item.fontName is NOT the
     PDF's actual font name — pdf.js's own docs describe it as "Font name
     used by PDF.js for converted font", an internal alias like
     "g_d0_f1". Running isBoldFont() against that alias can never work;
     it was checking the wrong string. The real name has to come from
     page.commonObjs.get(item.fontName), resolved by the caller (pdf.js
     needs the page's font resources loaded first, which this pure
     engine file has no access to) and passed in as realFontNames — a
     plain {alias: realName} map. When no map is given, or an alias
     isn't in it, this now honestly falls back to no bold/italic
     detection for that run rather than silently checking an alias that
     was never going to match. */
  function fromPdfTextContent(textContent, viewportHeight, realFontNames) {
    return textContent.items
      .filter(function (it) { return it.str && it.str.trim(); })
      .map(function (it) {
        var tx = it.transform;
        var x = tx[4], yBottomUp = tx[5];
        var realName = (realFontNames && realFontNames[it.fontName]) || '';
        return {
          text: it.str, x: x, y: viewportHeight - yBottomUp,
          w: it.width || 0, h: it.height || Math.abs(tx[3]) || 10,
          fontName: realName, fontSize: Math.abs(tx[3]) || 10
        };
      });
  }

  /* ── Bold/italic from the PDF's own embedded font name ───────────────
     pdf.js exposes the font's internal PostScript-ish name (e.g.
     "g_d0_f1" is a subset alias, but the ORIGINAL family name — the one
     that actually says "Bold"/"Italic" — is available on many PDFs via
     this same field once pdf.js resolves it; when it isn't (some
     subsetted fonts genuinely don't expose a readable name), this simply
     returns false rather than guessing. Never invents a name PDF didn't
     provide. */
  function isBoldFont(fontName) {
    return /bold|black|heavy|semibold|extrabold/i.test(fontName || '');
  }
  function isItalicFont(fontName) {
    return /italic|oblique/i.test(fontName || '');
  }

  /* ── Tesseract word boxes -> the same normalized shape, converted from
     rendered-canvas pixel space back to page-point space using the same
     scale factor the canvas was rendered at. ── */
  function fromOcrWords(words, renderScale) {
    return (words || [])
      .filter(function (w) { return w.text && w.text.trim(); })
      .map(function (w) {
        var b = w.bbox;
        return {
          text: w.text, x: b.x0 / renderScale, y: b.y0 / renderScale,
          w: (b.x1 - b.x0) / renderScale, h: (b.y1 - b.y0) / renderScale, ocr: true
        };
      });
  }

  /* ── A page is "scanned" if it has effectively no extractable text.
     Threshold: fewer than 8 non-whitespace characters total is treated
     as noise (stray watermarks, page numbers) rather than real content. */
  function isScannedPage(textContent) {
    var total = 0;
    textContent.items.forEach(function (it) { total += (it.str || '').replace(/\s/g, '').length; });
    return total < 8;
  }

  /* ── Repeated header/footer detection across pages ───────────────────
     Real page furniture — a letterhead line, "Page 3 of 12" — repeats
     essentially verbatim at the same position (first or last row) on
     most pages of a multi-page document. Genuine table data almost
     never does that (different rows on every page). Requires at least
     3 pages and the text to repeat on a real majority, not just twice,
     to avoid flagging a genuinely repeated DATA value (e.g. the same
     company name heading every table) as furniture. Returns the exact
     text strings to exclude, not page/row indices — callers filter by
     matching text, which is robust even if page ordering changes. */
  function detectRepeatedFurniture(perPageFirstLast) {
    if (perPageFirstLast.length < 3) return { headers: [], footers: [] };
    function majorityRepeated(strs) {
      var counts = {};
      strs.forEach(function (s) { var k = (s || '').trim(); if (k) counts[k] = (counts[k] || 0) + 1; });
      var out = [];
      Object.keys(counts).forEach(function (k) { if (counts[k] >= Math.ceil(strs.length * 0.6)) out.push(k); });
      return out;
    }
    return {
      headers: majorityRepeated(perPageFirstLast.map(function (p) { return p.first; })),
      footers: majorityRepeated(perPageFirstLast.map(function (p) { return p.last; }))
    };
  }

  window.PdfToExcelEngine = {
    version: '3.1',
    clusterRows: clusterRows,
    mergeWordRuns: mergeWordRuns,
    detectColumnBoundaries: detectColumnBoundaries,
    layoutColumns: layoutColumns,
    joinWrappedLines: joinWrappedLines,
    buildGrid: buildGrid,
    classifyCell: classifyCell,
    detectMergeRows: detectMergeRows,
    reconstructTable: reconstructTable,
    reconstructPageBlocks: reconstructPageBlocks,
    splitRowsIntoBlocks: splitRowsIntoBlocks,
    detectRepeatedFurniture: detectRepeatedFurniture,
    isBoldFont: isBoldFont,
    isItalicFont: isItalicFont,
    fromPdfTextContent: fromPdfTextContent,
    fromOcrWords: fromOcrWords,
    isScannedPage: isScannedPage,
    classifyPage: classifyPage,
    groupIntoParagraphBlocks: groupIntoParagraphBlocks,
    detectReadingColumns: detectReadingColumns,
    reconstructSmart: reconstructSmart,
    blocksToGrid: blocksToGrid
  };
  try { console.log('[pdf-to-excel] engine v3.1 loaded'); } catch (e) {}
})();
