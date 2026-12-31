/* build-photo-pages.js — pages for one photo document (India passport, OCI,
 * US visa). Text: photo-pages-content.js. Each page mounts the real Passport
 * Photo Maker with that document chosen (data-tool-preset on <body>).
 * They are not extra tools, so the tool count does not change.
 * Listed in sitemap-pages.xml by build-tool-pages.js. Run after it.
 */
'use strict';
const fs = require('fs');
const {
  esc, SITE, TODAY, TOOL_CSS, TOOLS_BY_SLUG, relCard, getChrome, withActiveNav,
  COOKIE_BAR, trustLine, toolLibTags, toolBundleTags
} = require('./build-tool-pages.js');
const { PHOTO_PAGES } = require('./photo-pages-content.js');
const TOOL = 'passport-photo-maker';
const { CHROME_TOP, FOOTER, HEAD_LINKS, MEGA_MENU_SCRIPT, TOAST_RACK, NAV_RESPONSIVE_SCRIPT } = getChrome();
const RELATED = ['exam-photo-signature-resizer', 'compress-image-to-exact-kb', 'heic-to-jpg'];
const strip = s => s.replace(/<[^>]+>/g, '');
const item = x => Array.isArray(x) ? `<ul>${x.map(l => `<li>${l}</li>`).join('')}</ul>` : `<p>${x}</p>`;

function page(p) {
  const url = `${SITE}/${p.slug}`;
  if (p.title.length > 62 || p.desc.length > 160) throw new Error(`build-photo-pages: title or description too long on ${p.slug}`);
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': url + '#page', url, name: p.title, description: p.desc, isPartOf: { '@id': SITE + '/#website' }, dateModified: TODAY },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'Passport Photo Maker', item: `${SITE}/${TOOL}` },
        { '@type': 'ListItem', position: 3, name: p.crumb }] },
      { '@type': 'FAQPage', mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: strip(a) } })) }
    ]
  };
  const others = PHOTO_PAGES.filter(o => o !== p);
  return `<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(p.desc)}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Tarumak Studio">
  <meta property="og:title" content="${esc(p.title)}">
  <meta property="og:description" content="${esc(p.desc)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${SITE}/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(p.title)}">
  <meta name="twitter:description" content="${esc(p.desc)}">
  <meta name="twitter:image" content="${SITE}/og-image.png">
  ${HEAD_LINKS}
  <link rel="stylesheet" href="/tools.css">
  <link rel="stylesheet" href="/tool-variants.css">
  <style>${TOOL_CSS}.tp-guide-text li{font-size:15px;line-height:1.7;color:var(--text-dim);margin:4px 0}.tp-guide-text ul{max-width:760px;padding-left:22px;margin:8px 0 14px}.trust-line-lib{white-space:normal!important}.pp-table{min-width:0}.pp-table th{width:30%}</style>
  <script type="application/ld+json">${JSON.stringify(schema)}</script>
</head>
<body data-tool-slug="${TOOL}" data-tool-name="Passport Photo Maker" data-tool-preset="${p.preset}">
${TOAST_RACK}
${withActiveNav(CHROME_TOP, 'all')}
<main>
  <div class="tp-wrap">

    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/">Home</a>
      <a href="/${TOOL}">Passport Photo Maker</a>
      <span class="crumb-current" aria-current="page">${esc(p.crumb)}</span>
    </nav>

    <section class="tp-hero">
      <h1>${esc(p.h1)}</h1>
      <p class="tp-lead">${esc(p.lead)}</p>
    </section>

    <section class="tp-mount" aria-label="Passport Photo Maker tool">
      <div id="toolPanel" class="tp-panel-frame">
        <div class="tp-panel-loading"><span class="dot"></span><span class="dot" style="animation-delay:.18s"></span><span class="dot" style="animation-delay:.36s"></span>Loading the photo tool\u2026</div>
        <noscript><p style="text-align:center;color:var(--text-dim);padding:20px">This tool runs entirely in your browser and needs JavaScript enabled.</p></noscript>
      </div>
      ${trustLine(TOOL, 'image', true)}
    </section>

    <section class="tp-sec tp-guide-text" aria-labelledby="pp-rules">
      <h2 id="pp-rules">${esc(p.table.title)}</h2>
      <div class="exr-tw" tabindex="0" role="region" aria-labelledby="pp-rules"><table class="exr-table pp-table"><tbody>${p.table.rows.map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody></table></div>
      <p>${p.table.note}</p>
    </section>

    ${p.sections.map(([h, body]) => `<section class="tp-sec tp-guide-text">
      <h2>${esc(h)}</h2>
      ${body.map(item).join('\n      ')}
    </section>`).join('\n\n    ')}

    <section class="tp-sec tp-faq" aria-labelledby="tp-faq-h">
      <h2 id="tp-faq-h">Questions and answers</h2>
      ${p.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n      ')}
    </section>

    <section class="tp-sec" aria-labelledby="tp-rel">
      <h2 id="tp-rel">Related tools</h2>
      <div class="tp-related">
        ${others.map(o => `<a class="tp-rel-card" href="/${o.slug}"><h3>${esc(o.card)}</h3><p>${esc(o.cardText)}</p><span class="tp-rel-cta">See the rules \u2192</span></a>`).concat([TOOL].concat(RELATED).map(s => relCard(TOOLS_BY_SLUG[s]))).join('\n        ')}
      </div>
    </section>

  </div>
</main>
${FOOTER}

${COOKIE_BAR}
${toolLibTags(TOOL)}<script src="/config.js" defer></script>
<script src="/utils.js" defer></script>
<script src="/tool-helpers.js" defer></script>
<script src="/data.js" defer></script>
${toolBundleTags(TOOL)}<script src="/features.js" defer></script>
${MEGA_MENU_SCRIPT}
${NAV_RESPONSIVE_SCRIPT}
<script src="/analytics.js" defer></script>
<script src="/static-tool-bootstrap.js" defer></script>
</body>
</html>`;
}
PHOTO_PAGES.forEach(p => fs.writeFileSync(p.slug + '.html', page(p)));
console.log(`Wrote ${PHOTO_PAGES.length} photo pages`);
