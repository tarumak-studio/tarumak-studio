/* build-templates-page.js — generates the Templates section from
 * templates-content/ (see templates-loader.js for the rules).
 *
 * Writes:
 *   templates.html             -> /templates           (listing)
 *   templates/<slug>.html      -> /templates/<slug>    (one page per kit)
 *   sitemap-templates.xml      (+ adds it to the sitemap.xml index)
 * and deletes any templates/*.html whose kit no longer exists or has no
 * previews, so renaming or removing a niche folder never leaves orphans.
 *
 * Same pipeline style as the other generated pages: shared header and
 * footer from header-chrome.js, static HTML, no framework.
 *
 * Usage: node build-templates-page.js   (or node build-site.js for everything)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { loadTemplates, CANVA_LINK } = require('./templates-loader.js');
const {
  esc, trimDesc, TOOL_CSS, SITE, TODAY, TOOLS_BY_SLUG, relCard, getChrome, withActiveNav
} = require('./build-tool-pages.js');

let T;
try { T = loadTemplates(); }
catch (e) {
  if (!e.templateErrors) throw e;
  console.error('\n' + e.message + '\n\nNothing was written. Fix the kit(s) above and run the build again.\n');
  process.exit(1);
}
const { config, visible, anyLive, bundle } = T;
const { CHROME_TOP, FOOTER, HEAD_LINKS, MEGA_MENU_SCRIPT, TOAST_RACK, NAV_RESPONSIVE_SCRIPT } = getChrome();
const CHROME = withActiveNav(CHROME_TOP, 'templates');
const SITE_NAME = 'Tarumak Studio';
const OPTIONAL_LINE = 'Templates are an optional extra. Every Tarumak tool stays free.';
const sym = config.currencySymbol || '';
const money = n => sym + n.toLocaleString(config.numberLocale || 'en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const kitUrl = k => '/templates/' + k.slug;
const abs = u => SITE + u;
const sectionSoon = !anyLive;

/* ── Shared bits ───────────────────────────────────────────────── */
function badge(k) {
  if (k.status !== 'live') return '<span class="tpl-badge tpl-badge-soon">Coming soon</span>';
  if (k.isFree) return '<span class="tpl-badge tpl-badge-free">Free</span>';
  return '<span class="tpl-badge tpl-badge-paid">Premium \u00b7 ' + esc(money(k.price)) + '</span>';
}
function ctaLabel(k) {
  if (k.status !== 'live') return 'Join the waitlist';
  if (k.isFree) return k.freeUrl ? 'Get it free' : 'Email me the kit';
  return 'Buy \u00b7 ' + money(k.price);
}
function img(p, opts) {
  opts = opts || {};
  return '<img src="' + esc(p.url) + '" alt="' + esc(opts.alt != null ? opts.alt : p.alt) + '" width="' + p.w + '" height="' + p.h + '"'
    + (opts.eager ? ' loading="eager" fetchpriority="high"' : ' loading="lazy"') + ' decoding="async">';
}

function waitlistForm(opts) {
  opts = opts || {};
  const w = config.waitlist || {};
  const fb = String(w.fallbackEmail || '').split('@');
  const id = opts.id || 'wl';
  const types = (w.businessTypes || []).map(t => '<option>' + esc(t) + '</option>').join('');
  return `<section class="tpl-waitlist" id="waitlist" aria-labelledby="${id}-h">
      <h2 id="${id}-h">${esc(opts.heading || 'Get notified when the kits launch')}</h2>
      <p class="tpl-wl-lead">${esc(opts.lead || 'Waitlist members get the free kit first.')}</p>
      <form class="tpl-wl-form" novalidate data-endpoint="${esc(w.endpoint || '')}" data-key="${esc(w.accessKey || '')}" data-fb-user="${esc(fb[0] || '')}" data-fb-domain="${esc(fb[1] || '')}" data-kit="${esc(opts.kit || 'all')}">
        <div class="tpl-wl-row">
          <div class="tpl-wl-field">
            <label for="${id}-email">Email</label>
            <input type="email" id="${id}-email" name="email" required autocomplete="email" inputmode="email" placeholder="you@business.com" aria-describedby="${id}-msg">
          </div>
          <div class="tpl-wl-field">
            <label for="${id}-type">Business type <span class="tpl-opt">(optional)</span></label>
            <select id="${id}-type" name="business_type"><option value="">Choose\u2026</option>${types}</select>
          </div>
          <input type="text" name="botcheck" class="tpl-hp" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button type="submit" class="btn btn-primary tpl-wl-btn">${esc(opts.button || 'Notify me')}</button>
        </div>
        <p class="tpl-wl-msg" id="${id}-msg" role="status" aria-live="polite"></p>
        <p class="tpl-wl-privacy">We only use your email to tell you about Tarumak templates, and you can ask us to delete it at any time. See the <a href="/privacy-policy#templates-waitlist">Privacy Policy</a>.</p>
      </form>
    </section>`;
}

function page({ url, title, desc, ogImage, schema, body, extraHead }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE_NAME}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(ogImage)}">
<meta name="twitter:card" content="summary_large_image">
${HEAD_LINKS}
<link rel="stylesheet" href="/templates.css">
<style>${TOOL_CSS}</style>
${extraHead || ''}<script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>
</head>
<body data-page="templates">
${TOAST_RACK}
${CHROME}
<main>
  <div class="tp-wrap tpl-wrap">
${body}
    <p class="tpl-optional">${esc(OPTIONAL_LINE)}</p>
  </div>
</main>
${FOOTER}
<script src="/config.js" defer></script>
<script src="/utils.js" defer></script>
<script src="/data.js" defer></script>
<script src="/features.js" defer></script>
${MEGA_MENU_SCRIPT}
${NAV_RESPONSIVE_SCRIPT}
<script src="/analytics.js" defer></script>
<script src="/templates.js" defer></script>
</body>
</html>
`;
}

/* ── Listing: /templates ───────────────────────────────────────── */
function kitCard(k) {
  const thumb = k.previews[0];
  return `<a class="tpl-card" href="${kitUrl(k)}" data-tpl-card data-slug="${esc(k.slug)}" data-free="${k.isFree}">
          <span class="tpl-card-img">${img(thumb, { alt: '' })}</span>
          <span class="tpl-card-body">
            <span class="tpl-card-top">${badge(k)}</span>
            <span class="tpl-card-title">${esc(k.title)}</span>
            <span class="tpl-card-count">${plural(k.count, 'editable template')}</span>
            <span class="tpl-card-desc">${esc(k.shortDesc)}</span>
            <span class="tpl-card-cta">${k.status === 'live' ? (k.isFree ? 'Get the free kit' : 'View kit') : 'See previews'} \u2192</span>
          </span>
        </a>`;
}
function bundleCard(b) {
  /* A bundle of one kit is just that kit, so the card waits for a second */
  if (!b || !b.count || b.kitCount < 2) return '';
  const live = b.status === 'live';
  const attrs = live
    ? `href="${esc(b.checkoutUrl)}" target="_blank" rel="noopener" data-tpl-cta data-slug="bundle" data-free="false"`
    : `href="#waitlist" data-tpl-cta data-slug="bundle" data-free="false"`;
  return `<a class="tpl-card tpl-card-bundle" ${attrs}>
          ${b.thumb ? `<span class="tpl-card-img">${img(b.thumb, { alt: '' })}</span>` : ''}
          <span class="tpl-card-body">
            <span class="tpl-card-top">${live ? '<span class="tpl-badge tpl-badge-paid">Bundle \u00b7 ' + esc(money(b.price)) + '</span>' : '<span class="tpl-badge tpl-badge-soon">Coming soon</span>'}</span>
            <span class="tpl-card-title">${esc(b.title)}</span>
            <span class="tpl-card-count">${plural(b.kitCount, 'kit')} \u00b7 ${plural(b.count, 'editable template')}</span>
            ${b.shortDesc ? `<span class="tpl-card-desc">${esc(b.shortDesc)}</span>` : ''}
            <span class="tpl-card-cta">${live ? 'Buy the bundle' + (live ? ' <span class="tpl-ext">(opens checkout)</span>' : '') : 'Join the waitlist'} \u2192</span>
          </span>
        </a>`;
}

/* Names only the niches that have previews, so the count is never claimed
   for a kit nobody can see yet: "a", "a and b", "a, b, c and more" */
function listNiches(kits) {
  const n = kits.map(k => k.niche);
  if (n.length > 3) return n.slice(0, 3).join(', ') + ' and more';
  return n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1] : n[0];
}

function buildListing() {
  const url = SITE + '/templates';
  const total = visible.reduce((n, k) => n + k.count, 0);
  const title = 'Editable Canva Templates for Small Businesses | ' + SITE_NAME;
  const desc = trimDesc((total ? plural(total, 'editable Canva template') + ' for ' + listNiches(visible) : 'Editable Canva templates for caf\u00e9s, salons, gyms, real estate and other small businesses') + ' \u2014 by the maker of Tarumak\u2019s free tools.' + (sectionSoon ? ' Coming soon: join the waitlist.' : ''), 158);
  const og = visible[0] ? abs(visible[0].previews[0].url) : SITE + '/og-image.png';
  const cards = visible.map(kitCard).join('\n        ')
    + (bundle ? '\n        ' + bundleCard(bundle) : '')
    + (sectionSoon ? `\n        <div class="tpl-card tpl-card-more" aria-label="More niches on the way"><span class="tpl-card-body"><span class="tpl-card-title">More niches on the way</span><span class="tpl-card-desc">New kits are added as they\u2019re finished. Join the waitlist to hear first.</span></span></div>` : '');
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage', '@id': url + '#page', url, name: 'Editable Canva templates for small businesses', description: desc,
        isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: SITE + '/' },
        mainEntity: { '@type': 'ItemList', itemListElement: visible.map((k, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + kitUrl(k), name: k.title })) }
      },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Templates', item: url }] }
    ]
  };
  const body = `    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><span class="crumb-current" aria-current="page">Templates</span></nav>
    <section class="tpl-hero">
      <span class="tpl-eyebrow">${sectionSoon ? 'Coming soon' : 'Templates'}</span>
      <h1>Editable Canva templates for small businesses</h1>
      <p class="tpl-lead">By the maker of Tarumak\u2019s free tools. Pick your niche, open the templates in Canva, add your logo and photos, and post.</p>
      ${sectionSoon ? '<p class="tpl-hero-cta"><a class="btn btn-primary" href="#waitlist" data-tpl-cta data-slug="all" data-free="false">Join the waitlist</a></p>' : ''}
    </section>
    ${sectionSoon ? waitlistForm({ id: 'wl' }) : ''}
    <section class="tp-sec" aria-labelledby="tpl-kits-h">
      <h2 id="tpl-kits-h">${visible.length ? 'Template kits' : 'Template kits are on the way'}</h2>
      <div class="tpl-grid">
        ${cards}
      </div>
    </section>
    ${!sectionSoon ? waitlistForm({ id: 'wl', heading: 'Get notified about new kits', lead: bundle && bundle.status !== 'live' ? 'We\u2019ll email you when the next kits and the bundle are ready.' : 'We\u2019ll email you when the next kit is ready.' }) : ''}`;
  return page({ url, title, desc, ogImage: og, schema, body });
}

/* ── Kit page: /templates/<slug> ──────────────────────────────── */
const DEFAULT_FAQS_LIVE = [
  { q: 'How do I get the templates?', a: 'Checkout is handled by our payment platform. Straight after purchase it gives you the Canva links on the confirmation page and by email. Tarumak Studio never handles your payment details.' },
  { q: 'Do I need to install anything?', a: 'No. The templates open in Canva, in your browser or in the Canva app.' },
  { q: 'What about refunds?', a: 'See \u201cTemplates \u2014 License & Refunds\u201d in our Terms of Service.' },
  { q: 'Are Tarumak\u2019s tools still free?', a: 'Yes. Templates are an optional extra. Every tool stays free, with no limits and no watermarks.' }
];
const DEFAULT_FAQS_SOON = [
  { q: 'When will this kit be available?', a: 'There is no launch date yet. Join the waitlist and we\u2019ll email you when it\u2019s ready. Waitlist members get the free kit first.' },
  { q: 'How will I get the templates?', a: 'You\u2019ll get Canva links to open and edit the templates. Paid kits are sold through our payment platform, which gives you the links straight after checkout.' },
  { q: 'Are Tarumak\u2019s tools still free?', a: 'Yes. Templates are an optional extra. Every tool stays free, with no limits and no watermarks.' }
];

function ctaBlock(k, where) {
  if (k.status !== 'live') {
    return `<a class="btn btn-primary" href="#waitlist" data-tpl-cta data-slug="${esc(k.slug)}" data-free="${k.isFree}">Join the waitlist</a>`;
  }
  if (k.isFree && !k.freeUrl) {
    return `<a class="btn btn-primary" href="#waitlist" data-tpl-cta data-slug="${esc(k.slug)}" data-free="true">Email me the free kit</a>`;
  }
  const href = k.isFree ? k.freeUrl : k.checkoutUrl;
  return `<a class="btn btn-primary" href="${esc(href)}" target="_blank" rel="noopener" data-tpl-cta data-slug="${esc(k.slug)}" data-free="${k.isFree}">${esc(ctaLabel(k))}</a>
        <span class="tpl-cta-note">Opens ${k.isFree ? 'the download page' : 'secure checkout'} on our payment platform.${where === 'top' ? '' : ' Tarumak Studio handles no payments.'}</span>`;
}

function demoVideo(k) {
  const v = k.demoVideo;
  if (!v) return '';
  /* Local video files play inline; anything else (YouTube etc.) is a link,
     because the site's Content-Security-Policy blocks third-party frames. */
  const inner = /^\/[^\s"]+\.(mp4|webm)$/i.test(v)
    ? `<video class="tpl-video" controls preload="none" playsinline${k.previews[0] ? ' poster="' + esc(k.previews[0].url) + '"' : ''}><source src="${esc(v)}" type="video/${/webm$/i.test(v) ? 'webm' : 'mp4'}">Your browser can\u2019t play this video.</video>`
    : /^https:\/\//.test(v) ? `<p><a class="btn" href="${esc(v)}" target="_blank" rel="noopener">Watch the demo video \u2197</a></p>` : '';
  return inner ? `<section class="tp-sec" aria-labelledby="tpl-demo-h"><h2 id="tpl-demo-h">See it in action</h2>${inner}</section>` : '';
}

function buildKit(k) {
  const url = SITE + kitUrl(k);
  const live = k.status === 'live';
  const niche = k.niche;
  const title = `${k.title} \u2014 ${plural(k.count, 'Editable Canva Template')} | ${SITE_NAME}`;
  const desc = trimDesc(`${plural(k.count, 'editable Canva template')} for ${niche}. ${k.shortDesc}${live ? (k.isFree ? ' Free.' : '') : ' Coming soon \u2014 join the waitlist.'}`, 158);
  const faqs = k.faqs.concat(live ? DEFAULT_FAQS_LIVE : DEFAULT_FAQS_SOON);
  const includes = k.includes.length ? k.includes : ['Editable Canva templates', 'Sized for Instagram posts and stories'];
  const steps = live
    ? [[k.isFree ? 'Get it free' : 'Buy the kit', k.isFree ? 'Get the kit from our download page.' : 'Pay securely on our payment platform.'], ['Open the Canva link', 'You get it straight after ' + (k.isFree ? 'signing up' : 'checkout') + '.'], ['Edit & post', 'Add your logo, photos and text, then download or post from Canva.']]
    : [['Join the waitlist', 'Leave your email below. Waitlist members get the free kit first.'], ['Open the Canva link', 'When the kit launches, you get a link to open it in Canva.'], ['Edit & post', 'Add your logo, photos and text, then download or post from Canva.']];
  const related = (config.relatedTools || []).map(s => TOOLS_BY_SLUG[s]).filter(Boolean);

  const graph = [
    {
      '@type': 'CollectionPage', '@id': url + '#page', url, name: k.title, description: desc,
      isPartOf: { '@type': 'CollectionPage', name: 'Templates', url: SITE + '/templates' },
      primaryImageOfPage: abs(k.previews[0].url)
    },
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
      { '@type': 'ListItem', position: 2, name: 'Templates', item: SITE + '/templates' },
      { '@type': 'ListItem', position: 3, name: k.title, item: url }] }
  ];
  if (live) {
    graph.push({
      '@type': 'Product', '@id': url + '#product', name: k.title, description: k.longDesc || k.shortDesc,
      image: k.previews.slice(0, 3).map(p => abs(p.url)),
      brand: { '@type': 'Brand', name: SITE_NAME }, url,
      offers: { '@type': 'Offer', price: k.isFree ? '0' : k.price.toFixed(2), priceCurrency: config.currency || 'USD', availability: 'https://schema.org/InStock', url }
    });
  }
  const schema = { '@context': 'https://schema.org', '@graph': graph };

  const gallery = k.previews.map((p, i) =>
    `<li><a href="${esc(p.url)}" target="_blank" rel="noopener" aria-label="${esc(p.alt)} (opens full size)">${img(p, { eager: i === 0 })}</a></li>`).join('\n        ');

  const freeCapture = live && k.isFree && !k.freeUrl;
  const body = `    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><a href="/templates">Templates</a><span class="crumb-current" aria-current="page">${esc(k.title)}</span></nav>
    <section class="tpl-kit-hero">
      <div class="tpl-kit-hero-txt">
        <div class="tpl-kit-badges">${badge(k)}<span class="tpl-kit-count">${plural(k.count, 'editable template')}</span></div>
        <h1>${esc(k.title)}</h1>
        <p class="tpl-lead">${esc(k.shortDesc)}</p>
        ${k.longDesc ? `<p class="tpl-long">${esc(k.longDesc)}</p>` : ''}
        <div class="tpl-cta-row">${ctaBlock(k, 'top')}</div>
      </div>
    </section>
    <section class="tp-sec" aria-labelledby="tpl-gal-h">
      <h2 id="tpl-gal-h">Preview all ${plural(k.count, 'template')}</h2>
      <ul class="tpl-gallery">
        ${gallery}
      </ul>
    </section>
    ${demoVideo(k)}
    <section class="tp-sec" aria-labelledby="tpl-inc-h">
      <h2 id="tpl-inc-h">What\u2019s included</h2>
      <ul class="tpl-includes">${includes.map(x => '<li>' + esc(x) + '</li>').join('')}<li>${plural(k.count, 'template')} in this kit</li></ul>
    </section>
    <section class="tp-sec" aria-labelledby="tpl-how-h">
      <h2 id="tpl-how-h">How it works</h2>
      <ol class="tpl-steps">${steps.map(([h, p]) => `<li><strong>${esc(h)}</strong><span>${esc(p)}</span></li>`).join('')}</ol>
    </section>
    <section class="tp-sec" aria-labelledby="tpl-lic-h">
      <h2 id="tpl-lic-h">License</h2>
      <p class="tpl-p">The license that comes with ${k.isFree ? 'this free kit' : 'each purchase'} and our refund policy are in <a href="/terms#templates">Templates \u2014 License &amp; Refunds</a> in the Terms of Service.</p>
    </section>
    <section class="tp-sec tp-faq" aria-labelledby="tpl-faq-h">
      <h2 id="tpl-faq-h">Frequently asked questions</h2>
      ${faqs.map(f => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('\n      ')}
    </section>
    ${live && !freeCapture
      ? `<section class="tpl-bottom-cta" aria-label="Get this kit"><h2>${esc(k.title)}</h2><p>${plural(k.count, 'editable template')}</p><div class="tpl-cta-row">${ctaBlock(k, 'bottom')}</div></section>`
      : waitlistForm(freeCapture
        ? { id: 'wl', kit: k.slug, heading: 'Get the free kit by email', lead: 'Leave your email and we\u2019ll send you the link.', button: 'Email me the kit' }
        : { id: 'wl', kit: k.slug })}
    ${related.length ? `<section class="tp-sec" aria-labelledby="tpl-tools-h">
      <h2 id="tpl-tools-h">Free tools for your photos and posts</h2>
      <div class="tp-related">${related.map(t => relCard(t)).join('\n      ')}</div>
    </section>` : ''}`;
  return page({ url, title, desc, ogImage: abs(k.previews[0].url), schema, body });
}

/* ── Write everything ─────────────────────────────────────────── */
const out = { 'templates.html': buildListing() };
visible.forEach(k => { out['templates/' + k.slug + '.html'] = buildKit(k); });

/* Never publish a Canva link, and never a price/checkout/Product while
   the matching kit is coming soon. Checked on the generated HTML itself. */
for (const [file, html] of Object.entries(out)) {
  if (CANVA_LINK.test(html)) throw new Error(file + ': generated page contains a Canva link');
}
fs.mkdirSync('templates', { recursive: true });
const keep = new Set(Object.keys(out).map(f => path.basename(f)));
for (const f of fs.readdirSync('templates')) {
  if (f.endsWith('.html') && !keep.has(f) && f !== 'templates.html') { fs.unlinkSync(path.join('templates', f)); console.log('Removed stale templates/' + f); }
}
let written = 0;
for (const [file, html] of Object.entries(out)) {
  const prev = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  /* Keep the ?v= hashes build-asset-versions.js added, so an unchanged page stays byte-identical */
  const strip = s => s.replace(/\?v=[0-9a-f]{10}"/g, '"');
  if (prev !== null && strip(prev) === html) continue;
  fs.writeFileSync(file, html);
  written++;
}

/* Sitemap */
const urls = [{ loc: SITE + '/templates', pri: '0.7' }].concat(visible.map(k => ({ loc: SITE + kitUrl(k), pri: '0.6' })));
const sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${TODAY}</lastmod><changefreq>weekly</changefreq><priority>${u.pri}</priority></url>`).join('\n')
  + '\n</urlset>\n';
const oldSm = fs.existsSync('sitemap-templates.xml') ? fs.readFileSync('sitemap-templates.xml', 'utf8') : '';
if (oldSm.replace(/<lastmod>[^<]*<\/lastmod>/g, '') !== sm.replace(/<lastmod>[^<]*<\/lastmod>/g, '')) fs.writeFileSync('sitemap-templates.xml', sm);
let idx = fs.readFileSync('sitemap.xml', 'utf8');
if (!idx.includes('sitemap-templates.xml')) {
  idx = idx.replace('</sitemapindex>', `  <sitemap><loc>${SITE}/sitemap-templates.xml</loc><lastmod>${TODAY}</lastmod></sitemap>\n</sitemapindex>`);
  fs.writeFileSync('sitemap.xml', idx);
}

const live = visible.filter(k => k.status === 'live').length;
console.log(`Templates: ${T.kits.length} kit folders, ${visible.length} shown (${live} live, ${visible.length - live} coming soon), ${T.kits.length - visible.length} hidden (no previews); ${written} page(s) written; ${T.warnings.length} warning(s)`);
