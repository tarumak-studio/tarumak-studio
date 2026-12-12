/* build-category-pages.js — generates the 5 category landing pages from
   category-content.js. Run after build-tool-pages.js (reuses its
   exports; does not retrigger tool-page generation, same
   require.main-guarded pattern as build-comparison-pages.js).

   Usage: node build-category-pages.js
*/
'use strict';
const fs = require('fs');
const {
  esc, trimDesc, relCard, TOOL_CSS, SITE, TODAY,
  TOOLS, TOOLS_BY_SLUG, ARTICLES, ICON,
  getChrome, withActiveNav,
} = require('./build-tool-pages.js');
const { CATEGORIES } = require('./category-content.js');
const { COMPARISONS } = require('./comparison-content.js');

const { CHROME_TOP, FOOTER, HEAD_LINKS, MEGA_MENU_SCRIPT, NAV_RESPONSIVE_SCRIPT, TOAST_RACK } = getChrome();

/* ── Validation: every real tool in a category must appear in exactly
   one group. This runs on every build, not just once by hand — if a
   tool is renamed, added, or removed in data.js and category-content.js
   isn't updated to match, the build fails loudly here instead of
   silently dropping (or duplicating) a tool on the live page. */
function validateCategory(catKey, cat) {
  const realSlugs = new Set(TOOLS.filter(t => t[2] === cat.dataCat).map(t => t[0]));
  const grouped = [];
  cat.groups.forEach(([, slugs]) => slugs.forEach(s => grouped.push(s)));
  const invalid = grouped.filter(s => !realSlugs.has(s));
  if (invalid.length) throw new Error(`category-content.js [${catKey}]: groups reference non-existent tools: ${invalid.join(', ')}`);
  const counts = {};
  grouped.forEach(s => { counts[s] = (counts[s] || 0) + 1; });
  const missing = [...realSlugs].filter(s => !counts[s]);
  const dup = Object.keys(counts).filter(s => counts[s] > 1);
  if (missing.length) throw new Error(`category-content.js [${catKey}]: real tools missing from any group: ${missing.join(', ')}`);
  if (dup.length) throw new Error(`category-content.js [${catKey}]: tools appear in more than one group: ${dup.join(', ')}`);
  const featInvalid = cat.featured.map(f => f[0]).filter(s => !realSlugs.has(s));
  if (featInvalid.length) throw new Error(`category-content.js [${catKey}]: invalid featured slugs: ${featInvalid.join(', ')}`);
  const wfInvalid = cat.workflow.steps.map(s => s[0]).filter(s => !realSlugs.has(s));
  if (wfInvalid.length) throw new Error(`category-content.js [${catKey}]: invalid workflow slugs: ${wfInvalid.join(', ')}`);
}

function accentStyle(cat) {
  return `--cat-accent:${cat.accent};--cat-accent-bg:color-mix(in srgb, ${cat.accent} 12%, transparent);--cat-accent-border:color-mix(in srgb, ${cat.accent} 30%, var(--border))`;
}

function renderHero(cat) {
  const style = accentStyle(cat);
  return `<div class="cat-hero-row" style="${style}">
    <div class="cat-hero-copy">
      <div class="cat-eyebrow" style="color:${cat.accent}">${esc(cat.eyebrow)}</div>
      <h1 class="cat-h1">${esc(cat.heroTitle)}</h1>
      <p class="cat-hero-sub">${esc(cat.heroSubtitle)}</p>
      ${renderFacts(cat)}
    </div>
    <div class="cat-hero-illust" aria-hidden="true">${ICON[cat.dataCat] || ''}</div>
  </div>`;
}

function renderFeatured(cat) {
  const items = cat.featured.map(([slug, badge]) => TOOLS_BY_SLUG[slug] ? [TOOLS_BY_SLUG[slug], badge] : null).filter(Boolean);
  if (!items.length) return '';
  return `<section aria-labelledby="cat-featured-h" style="margin-top:28px">
    <div class="cat-group-head"><h2 id="cat-featured-h">Featured ${esc(cat.name)}</h2></div>
    <div class="cat-featured-grid">
      ${items.map(([t, badge]) => `<a class="cat-featured-tool" href="/${t[0]}"><span class="badge">${esc(badge)}</span><h3>${esc(t[1])}</h3><p>${esc(trimDesc(t[3], 110))}</p><span class="cta">Open tool <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span></a>`).join('\n      ')}
    </div>
  </section>`;
}

function renderFilterBar(cat) {
  return `<div class="cat-filter-bar" role="search">
    <input type="search" id="catFilterInput" placeholder="Filter ${esc(cat.name.toLowerCase())}\u2026" aria-label="Filter tools on this page" autocomplete="off">
    <button class="cat-filter-chip active" data-catgroup="all" aria-pressed="true">All</button>
    ${cat.groups.map(([title]) => `<button class="cat-filter-chip" data-catgroup="${esc(title)}" aria-pressed="false">${esc(title)}</button>`).join('')}
  </div>`;
}

/* Card tags: the tool's own format tags from data.js (first 3, short
   ones only), with "A\u2192B" pairs shown as a from/to chip. */
function cardTags(t) {
  const tags = (t[4] || []).filter(x => x.length <= 14).slice(0, 3);
  if (!tags.length) return '';
  return `<span class="ctc-tags">${tags.map(x => {
    const m = x.split('\u2192');
    return m.length === 2
      ? `<span class="ctc-tag ctc-pair">${esc(m[0])}<i aria-hidden="true">\u2192</i>${esc(m[1])}</span>`
      : `<span class="ctc-tag">${esc(x)}</span>`;
  }).join('')}</span>`;
}

const CARD_ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

/* Group icons: one Lucide-style glyph per group (keyed by group title)
   so cards vary across sections; falls back to the category icon. */
const G = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
const GROUP_ICON = {
  'AI Tools': G('<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  'Format Converters': G('<path d="M7 4L3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 0 8h-1"/><path d="M17 20l4-4-4-4"/><path d="M21 16H8"/>'),
  'Editing & Optimization': G('<path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/>'),
  'Metadata & Privacy': G('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'),
  'Utilities': G('<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>'),
  'Convert': G('<path d="M7 4L3 8l4 4"/><path d="M3 8h13a4 4 0 0 1 0 8h-1"/><path d="M17 20l4-4-4-4"/><path d="M21 16H8"/>'),
  'Organize & Edit': G('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  'Compress': G('<path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="M14 10l7-7"/><path d="M3 21l7-7"/>'),
  'Security': G('<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  'Create': G('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 12v6"/><path d="M9 15h6"/>'),
  'Encoding & Formatting': G('<path d="M16 18l6-6-6-6"/><path d="M8 6l-6 6 6 6"/>'),
  'Text & Content': G('<path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/>'),
  'SEO & Meta': G('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  'Generators & Utilities': G('<path d="M12 2v4"/><path d="M12 18v4"/><path d="M4.9 4.9l2.8 2.8"/><path d="M16.3 16.3l2.8 2.8"/><path d="M2 12h4"/><path d="M18 12h4"/><path d="M4.9 19.1l2.8-2.8"/><path d="M16.3 7.7l2.8-2.8"/>'),
  'Campaign Tools': G('<path d="M3 11l18-5v12L3 14z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>'),
  'Design Assets': G('<circle cx="13.5" cy="6.5" r="1.5"/><circle cx="17.5" cy="10.5" r="1.5"/><circle cx="8.5" cy="7.5" r="1.5"/><circle cx="6.5" cy="12.5" r="1.5"/><path d="M12 2a10 10 0 0 0 0 20c1.1 0 2-.9 2-2 0-.5-.2-1-.5-1.3-.3-.4-.5-.8-.5-1.3 0-1.1.9-2 2-2h2.4A5.6 5.6 0 0 0 22 10c0-4.4-4.5-8-10-8z"/>'),
  'Social Media': G('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4"/><path d="M15.4 6.5l-6.8 4"/>'),
  'Document Converters': G('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/>'),
  'Data Converters': G('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'),
  'Image & Animation': G('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M10 9l5 3-5 3z"/>'),
  'Web Assets': G('<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15 15 0 0 1 0 20a15 15 0 0 1 0-20"/>'),
};

function toolCard(t, isAi, groupIcon) {
  return `<a href="/${t[0]}" class="cat-tool-card" data-tool-name="${esc(t[1].toLowerCase())}">`
    + `<span class="ctc-top"><span class="ctc-ico" aria-hidden="true">${groupIcon || ICON[t[2]] || ''}</span>`
    + (isAi ? '<span class="ctc-ai">AI</span>' : '')
    + `<span class="cat-arrow">${CARD_ARROW}</span></span>`
    + `<h3>${esc(t[1])}</h3><p>${esc(trimDesc(t[3], 100))}</p>${cardTags(t)}</a>`;
}

function renderGroups(cat) {
  return cat.groups.map(([title, slugs]) => {
    const tools = slugs.map(s => TOOLS_BY_SLUG[s]).filter(Boolean);
    return `<div class="cat-group" data-group="${esc(title)}">
      <div class="cat-group-head"><h2>${esc(title)}</h2><span class="count">${tools.length} tool${tools.length === 1 ? '' : 's'}</span></div>
      <div class="cat-group-grid">
        ${tools.map(t => toolCard(t, /^AI\b/.test(title), GROUP_ICON[title])).join('\n        ')}
      </div>
    </div>`;
  }).join('\n    ');
}

function renderWorkflow(cat) {
  const steps = cat.workflow.steps.map(([slug, label]) => TOOLS_BY_SLUG[slug] ? [TOOLS_BY_SLUG[slug], label] : null).filter(Boolean);
  if (!steps.length) return '';
  const arrow = '<svg class="cat-workflow-arrow" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  return `<section aria-labelledby="cat-wf-h" style="margin-top:34px">
    <div class="cat-group-head"><h2 id="cat-wf-h">${esc(cat.workflow.title)}</h2></div>
    <div class="cat-workflow">
      ${steps.map(([t, label], i) => `<a href="/${t[0]}" class="cat-workflow-step"><span class="wf-n">${i + 1}</span><span>${esc(label)}</span></a>${i < steps.length - 1 ? arrow : ''}`).join('\n      ')}
    </div>
  </section>`;
}

function renderInsights(cat) {
  return `<section aria-labelledby="cat-insight-h" style="margin-top:34px">
    <div class="cat-group-head"><h2 id="cat-insight-h">Why This Matters</h2></div>
    <div class="tp-benefits">
      ${cat.insights.map(([title, body]) => `<div class="cat-insight"><h3>${esc(title)}</h3><p>${esc(body)}</p></div>`).join('\n      ')}
    </div>
  </section>`;
}

function renderLead(cat) {
  if (!cat.leadParagraph) return '';
  return `<p class="cat-lead">${esc(cat.leadParagraph)}</p>`;
}

/* One compact row in the hero: the tool count (counted from the groups
   below, so it can't go stale) followed by the trust points. Replaces the
   old stat cards + separate trust row, which repeated the same claims
   ("100% runs locally" / "Runs locally in your browser"). cat.stats is no
   longer rendered. */
function toolCount(cat) {
  const s = new Set();
  cat.groups.forEach(([, slugs]) => slugs.forEach(x => { if (TOOLS_BY_SLUG[x]) s.add(x); }));
  return s.size;
}
function renderFacts(cat) {
  return `<div class="cat-trust-row cat-facts"><span class="cat-fact-count"><b>${toolCount(cat)}</b> free tools</span>${cat.trust.map(t => `<span>${esc(t)}</span>`).join('')}</div>`;
}

function renderCompare(cat) {
  if (!cat.compareLinks.length) return '';
  const byslug = {}; COMPARISONS.forEach(c => { byslug[c.slug] = c; });
  const items = cat.compareLinks.map(s => byslug[s]).filter(Boolean);
  if (!items.length) return '';
  return `<section aria-labelledby="cat-cmp-h" style="margin-top:34px">
    <div class="cat-group-head"><h2 id="cat-cmp-h">See How We Compare</h2></div>
    <div class="cmp-related-row">${items.map(c => `<a href="/${c.slug}">Tarumak Studio vs ${esc(c.competitor)}</a>`).join('')}</div>
  </section>`;
}

function renderGuides(cat) {
  const guides = Object.keys(ARTICLES).filter(k => ARTICLES[k].cat === cat.name).map(k => ARTICLES[k]).slice(0, 9);
  if (!guides.length) return '';
  return `<section aria-labelledby="cat-guides-h" style="margin-top:34px">
    <div class="cat-group-head"><h2 id="cat-guides-h">Guides and Articles</h2></div>
    <div class="tp-guides">
      ${guides.map(g => `<a class="tp-guide cat-article-card" href="${g.url.replace(SITE, '')}"><span class="tp-g-badge">Guide</span><h3>${esc(g.title)}</h3><span class="tp-g-meta">${esc(g.date)} \u00b7 ${esc(g.read)} read</span></a>`).join('\n      ')}
    </div>
  </section>`;
}

function renderFAQ(cat) {
  return `<section class="tp-faq" aria-labelledby="cat-faq-h" style="margin-top:34px">
    <div class="cat-group-head"><h2 id="cat-faq-h">Frequently Asked Questions</h2></div>
    ${cat.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n    ')}
  </section>`;
}

function schemaGraph(cat) {
  const url = `${SITE}/${cat.slug}`;
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'CollectionPage', '@id': url + '#page', url, name: cat.heroTitle, description: trimDesc(cat.heroSubtitle, 160), isPartOf: { '@id': SITE + '/#website' }, dateModified: TODAY },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Tools', item: SITE + '/tools' }, { '@type': 'ListItem', position: 3, name: cat.name }] },
      { '@type': 'FAQPage', mainEntity: cat.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
    ],
  };
}

function buildCategoryPage(catKey, cat) {
  validateCategory(catKey, cat);
  const url = `${SITE}/${cat.slug}`;
  const schema = schemaGraph(cat);
  const active = withActiveNav(CHROME_TOP, 'all');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${esc(cat.pageTitle || cat.heroTitle)} | Tarumak Studio</title>
<meta name="description" content="${esc(trimDesc(cat.heroSubtitle, 160))}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(cat.heroTitle)}">
<meta property="og:description" content="${esc(trimDesc(cat.heroSubtitle, 160))}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
${HEAD_LINKS}
<style>${TOOL_CSS}</style>
<script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body>
${TOAST_RACK}
${active}
<main>
  <div class="cat-wrap" style="${accentStyle(cat)}">
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a><a href="/tools">Tools</a><span class="crumb-current" aria-current="page">${esc(cat.name)}</span></nav>
    ${renderHero(cat)}
    ${renderFeatured(cat)}
    ${renderFilterBar(cat)}
    ${renderGroups(cat)}
    ${renderLead(cat)}
    ${renderWorkflow(cat)}
    ${renderInsights(cat)}
    ${renderCompare(cat)}
    ${renderGuides(cat)}
    ${renderFAQ(cat)}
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
</body>
</html>`;
}

if (require.main === module) {
  let written = 0;
  Object.keys(CATEGORIES).forEach(catKey => {
    const cat = CATEGORIES[catKey];
    fs.writeFileSync(cat.slug + '.html', buildCategoryPage(catKey, cat));
    written++;
  });
  console.log(`Wrote ${written} category pages (validated: every real tool present exactly once per category)`);
}

module.exports = { buildCategoryPage, validateCategory };
