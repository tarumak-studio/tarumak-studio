/* templates-loader.js — build-time reader for templates-content/.
 *
 * Kept completely separate from the TOOLS registry in data.js: templates
 * are never counted as tools, never appear in the AI tab, and never show
 * up in tool search.
 *
 * Every folder in templates-content/ is one kit. Its kit.json holds the
 * text; its previews/ folder holds the images. Nothing is hardcoded here:
 * niche names come from the folder name (the URL slug) and kit.json.
 *
 * Rules (also documented in templates-content/README.md):
 *   - previews are sorted by file name; the first is the card + OG image
 *   - a kit with 0 previews is hidden (no card, no page)
 *   - a kit is shown as live only with status "live" (or the section
 *     default) AND at least minPreviewsLive previews; with fewer it stays
 *     "coming soon" and the build prints a warning
 *   - a paid kit marked live with no price or checkoutUrl FAILS the build
 *   - any Canva design/share link anywhere in templates-content FAILS the
 *     build (buyers get those from the payment platform, never from here)
 *   - images that are not WebP/PNG, larger than 200 KB, or not 1080 px
 *     wide produce warnings (no conversion: no dependencies)
 *
 * Usage:
 *   const { loadTemplates } = require('./templates-loader.js');
 *   const T = loadTemplates();   // throws on a hard error
 *   T.kits, T.visible, T.anyLive, T.bundle, T.warnings, T.config
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CONTENT_DIR = 'templates-content';
const IMG_EXT = /\.(webp|png|jpe?g|avif|gif)$/i;
const GOOD_EXT = /\.(webp|png)$/i;
const MAX_BYTES = 200 * 1024;
const TARGET_WIDTH = 1080;
/* Canva design, share and short links. Matching is deliberately broad. */
const CANVA_LINK = /canva\.(com|link)\/(design|d\/|brand|templates?\/E)|canva\.link\//i;

/* ── Image size from the file header (PNG, WebP, JPEG) — no dependencies ── */
function imageSize(buf) {
  if (buf.length > 24 && buf.toString('ascii', 1, 4) === 'PNG') {
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = buf.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') {
      const b0 = buf[21], b1 = buf[22], b2 = buf[23], b3 = buf[24];
      return { w: 1 + (((b1 & 0x3f) << 8) | b0), h: 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) };
    }
    if (chunk === 'VP8X') return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  }
  if (buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const m = buf[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      }
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  return null;
}

/* "03-weekend-special_v2.webp" -> "Weekend special v2" */
function altFromName(file) {
  let s = file.replace(IMG_EXT, '').replace(/^[\d\s._-]+/, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s) s = 'Template preview';
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function str(v, d) { return typeof v === 'string' ? v.trim() : d; }
function arr(v) { return Array.isArray(v) ? v : []; }
function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : (typeof v === 'string' && v.trim() && isFinite(+v) ? +v : null); }
function hostOk(url, hosts) {
  try { const h = new URL(url).hostname.toLowerCase(); return hosts.some(x => h === x || h.endsWith('.' + x)); }
  catch (e) { return false; }
}

function loadTemplates(opts) {
  opts = opts || {};
  /* Fresh read each call: the config may be edited between builds */
  const cfgPath = require.resolve('./templates-config.js');
  delete require.cache[cfgPath];
  const config = require(cfgPath);
  const dir = path.join(ROOT, opts.contentDir || CONTENT_DIR);
  const warnings = [];
  const errors = [];
  const warn = m => warnings.push(m);
  const minLive = config.minPreviewsLive || 6;
  const hosts = config.checkoutHosts || [];

  if (!fs.existsSync(dir)) return { config, kits: [], visible: [], anyLive: false, bundle: null, warnings: ['no ' + CONTENT_DIR + '/ folder'] };

  const kits = [];
  for (const slug of fs.readdirSync(dir).sort()) {
    const kdir = path.join(dir, slug);
    if (slug.startsWith('.') || slug.startsWith('_') || !fs.statSync(kdir).isDirectory()) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      errors.push(`${slug}/: folder names become URLs, so use lowercase letters, digits and hyphens only (e.g. "cafe-restaurant")`);
      continue;
    }
    let raw = {}, rawText = '';
    const kjson = path.join(kdir, 'kit.json');
    if (fs.existsSync(kjson)) {
      rawText = fs.readFileSync(kjson, 'utf8').replace(/^﻿/, '');
      try { raw = JSON.parse(rawText); }
      catch (e) { errors.push(`${slug}/kit.json is not valid JSON: ${e.message}`); continue; }
    } else warn(`${slug}/: no kit.json, using defaults`);
    if (CANVA_LINK.test(rawText)) errors.push(`${slug}/kit.json contains a Canva link. Canva links must never be in this repo; buyers get them from the payment platform.`);

    /* Previews */
    const pdir = path.join(kdir, 'previews');
    const files = fs.existsSync(pdir) ? fs.readdirSync(pdir).filter(f => !f.startsWith('.')) : [];
    const altMap = (raw.alt && typeof raw.alt === 'object') ? raw.alt : {};
    const previews = [];
    for (const f of files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
      if (!IMG_EXT.test(f)) { warn(`${slug}/previews/${f}: not an image, ignored`); continue; }
      if (/\s/.test(f)) warn(`${slug}/previews/${f}: spaces in file names make ugly URLs; use hyphens`);
      const fp = path.join(pdir, f);
      const buf = fs.readFileSync(fp);
      const size = imageSize(buf);
      if (!GOOD_EXT.test(f)) warn(`${slug}/previews/${f}: use WebP (or PNG), not ${path.extname(f).slice(1).toUpperCase()}`);
      if (buf.length > MAX_BYTES) warn(`${slug}/previews/${f}: ${Math.round(buf.length / 1024)} KB, keep previews under 200 KB`);
      if (!size) warn(`${slug}/previews/${f}: could not read the image size`);
      else if (size.w !== TARGET_WIDTH) warn(`${slug}/previews/${f}: ${size.w}px wide, previews should be ${TARGET_WIDTH}px wide`);
      previews.push({
        file: f,
        /* ?v= is a hash of the file, so a replaced preview gets a new URL and no
         * browser or Cloudflare cache keeps showing the old picture. */
        url: '/' + CONTENT_DIR + '/' + slug + '/previews/' + encodeURIComponent(f) + '?v=' + require('crypto').createHash('sha1').update(buf).digest('hex').slice(0, 8),
        w: size ? size.w : 1080, h: size ? size.h : 1350,
        bytes: buf.length,
        alt: str(altMap[f], '') || altFromName(f)
      });
    }

    const isFree = raw.isFree === true;
    const wanted = str(raw.status, '') || config.sectionStatus || 'coming_soon';
    if (wanted !== 'live' && wanted !== 'coming_soon') errors.push(`${slug}/kit.json: status must be "live" or "coming_soon", not "${wanted}"`);
    const price = isFree ? 0 : num(raw.price);
    const checkoutUrl = str(raw.checkoutUrl, '');
    const freeUrl = str(raw.freeUrl, '');
    for (const [k, u] of [['checkoutUrl', checkoutUrl], ['freeUrl', freeUrl]]) {
      if (!u) continue;
      if (!/^https:\/\//.test(u)) errors.push(`${slug}/kit.json: ${k} must start with https://`);
      else if (hosts.length && !hostOk(u, hosts)) warn(`${slug}/kit.json: ${k} is not on ${hosts.join(' / ')}. Check it is the payment platform's product page.`);
    }

    let status = wanted === 'live' ? 'live' : 'coming_soon';
    if (status === 'live') {
      if (!isFree && (price === null || price <= 0)) errors.push(`${slug}: marked live but has no price in kit.json`);
      if (!isFree && !checkoutUrl) errors.push(`${slug}: marked live but has no checkoutUrl in kit.json`);
      if (previews.length < minLive) {
        warn(`${slug}: marked live but has ${previews.length} preview(s); it needs at least ${minLive}, so it stays "coming soon"`);
        status = 'coming_soon';
      }
    }

    const title = str(raw.title, '') || slug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    kits.push({
      slug, title, status, isFree,
      price: status === 'live' ? price : null,
      checkoutUrl: status === 'live' && !isFree ? checkoutUrl : '',
      freeUrl: status === 'live' && isFree ? freeUrl : '',
      niche: str(raw.niche, '') || title.replace(/\s*kit$/i, ''),
      shortDesc: str(raw.shortDesc, '') || `Editable Canva templates for ${title.replace(/\s*kit$/i, '')}.`,
      longDesc: str(raw.longDesc, ''),
      includes: arr(raw.includes).filter(x => typeof x === 'string' && x.trim()),
      faqs: arr(raw.faqs).filter(x => x && (x.q || x[0]) && (x.a || x[1])).map(x => Array.isArray(x) ? { q: x[0], a: x[1] } : { q: x.q, a: x.a }),
      demoVideo: str(raw.demoVideo, ''),
      previews,
      count: previews.length,
      hidden: previews.length === 0
    });
  }

  /* Free kit(s) first, then the rest in folder order */
  kits.sort((a, b) => (b.isFree - a.isFree) || a.slug.localeCompare(b.slug));
  const visible = kits.filter(k => !k.hidden);
  const anyLive = visible.some(k => k.status === 'live');

  /* All-access bundle — derived, never hand-counted */
  const b = config.bundle || {};
  const livePaid = visible.filter(k => k.status === 'live' && !k.isFree);
  const paidVisible = visible.filter(k => !k.isFree);
  let bundle = null;
  if (paidVisible.length) {
    let bStatus = b.status === 'live' ? 'live' : 'coming_soon';
    if (bStatus === 'live') {
      if (num(b.price) === null || num(b.price) <= 0) errors.push('templates-config.js: bundle is marked live but has no price');
      if (!str(b.checkoutUrl, '')) errors.push('templates-config.js: bundle is marked live but has no checkoutUrl');
      if (!livePaid.length) { warn('bundle is marked live but no paid kit is live yet, so it stays "coming soon"'); bStatus = 'coming_soon'; }
    }
    const src = bStatus === 'live' ? livePaid : paidVisible;
    bundle = {
      title: str(b.title, '') || 'All-access bundle',
      status: bStatus,
      price: bStatus === 'live' ? num(b.price) : null,
      checkoutUrl: bStatus === 'live' ? str(b.checkoutUrl, '') : '',
      shortDesc: str(b.shortDesc, ''),
      kitCount: src.length,
      count: src.reduce((n, k) => n + k.count, 0),
      /* Second picture, so it differs from the first kit's own card */
      thumb: src[0] && (src[0].previews[1] || src[0].previews[0])
    };
  }

  if (!opts.quiet) warnings.forEach(w => console.warn('  [templates] warning: ' + w));
  if (errors.length) {
    const e = new Error('Templates build failed:\n  - ' + errors.join('\n  - '));
    e.templateErrors = errors;
    throw e;
  }
  return { config, kits, visible, anyLive, bundle, warnings };
}

/* Header pill etc. must never take the whole site build down because of a
   typo in one kit.json: callers outside the Templates build use this. */
function templatesAnyLiveSafe() {
  try { return loadTemplates({ quiet: true }).anyLive; }
  catch (e) { console.warn('  [templates] ' + e.message.split('\n')[0] + ' (header shows "Soon")'); return false; }
}

module.exports = { loadTemplates, templatesAnyLiveSafe, imageSize, altFromName, CANVA_LINK };
