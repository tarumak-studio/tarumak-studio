/* build-page-dates.js — gives every page the date its own wording last changed.
 *
 * Why: the other build scripts stamp TODAY on every sitemap entry and every
 * dateModified, so all pages claimed to have changed on each build. Search
 * engines stop trusting such dates. This step runs after them and writes
 * the true date into the sitemaps, the JSON-LD and "Updated Month YYYY".
 *
 * page-dates.json holds, per page, the date and a fingerprint of the text.
 * If the fingerprint differs from the page just built, the page changed
 * and its date becomes today. The first dates came from the git history.
 *
 * Not counted as a change: header, footer, scripts, links to related
 * pages, tool counts, dates, and sentences that 20 or more pages share.
 */
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const SITE = 'https://tarumakstudio.com';
const TODAY = new Date().toISOString().slice(0, 10);
const STORE = 'page-dates.json';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function blocks(html) {
  const meta = [(html.match(/<title>([^<]*)/) || [])[1], (html.match(/<meta name="description" content="([^"]*)/) || [])[1]];
  let s = html.slice(Math.max(0, html.indexOf('<body')));
  s = s.replace(/<(script|style|svg|nav|header|footer|noscript|template)\b[\s\S]*?<\/\1>/g, ' ');
  const end = [s.search(/<h[23][^>]*>\s*Related (?:tools|guides|articles|comparisons)/), s.search(/← (?:Previous|All articles)/)].filter(i => i > 0);
  if (end.length) s = s.slice(0, Math.min(...end));
  s = s.replace(/<\/?(?:a|b|strong|em|i|code|span|br|sup|sub|small)\b[^>]*>/g, ' ');
  return meta.concat(s.split(/<[^>]+>/)).map(t => (t || '')
    .replace(/Updated [A-Z][a-z]+ \d{4}/g, '').replace(/\d{4}-\d\d-\d\d/g, '')
    .replace(/\b\d+\+?(?= (?:free|browser|tools|online)\b)/g, 'N').replace(/\s+/g, ' ').trim()).filter(t => /[a-z0-9]/i.test(t));
}

function main() {
  const maps = fs.readdirSync('.').filter(f => /^sitemap-.+\.xml$/.test(f)).sort();
  const pages = [];
  maps.forEach(m => [...fs.readFileSync(m, 'utf8').matchAll(/<loc>https:\/\/tarumakstudio\.com\/?([^<]*)<\/loc>/g)].forEach(([, slug]) => {
    const file = [slug ? slug + '.html' : 'index.html', slug + '/index.html'].find(f => fs.existsSync(f));
    if (!file) throw new Error('build-page-dates: no file for /' + slug + ' in ' + m);
    pages.push({ slug, file, html: fs.readFileSync(file, 'utf8') });
  }));
  const seen = new Map();
  pages.forEach(p => { p.blocks = blocks(p.html); new Set(p.blocks).forEach(b => seen.set(b, (seen.get(b) || 0) + 1)); });
  const old = fs.existsSync(STORE) ? JSON.parse(fs.readFileSync(STORE, 'utf8')) : {};
  const now = {}, changed = [];
  pages.sort((a, b) => (a.slug < b.slug ? -1 : 1)).forEach(p => {
    const key = '/' + p.slug, was = old[key];
    const text = crypto.createHash('sha1').update(p.blocks.filter(b => seen.get(b) < 20).join('\n')).digest('hex').slice(0, 12);
    const same = was && (was.text === text || !was.text);
    now[key] = { published: (was && was.published) || TODAY, modified: same ? was.modified : TODAY, text };
    if (!same) changed.push(key);
    const d = now[key], [y, mo] = d.modified.split('-');
    const out = p.html
      .replace(/("dateModified":\s*")[^"]*(")/g, `$1${d.modified}$2`)
      .replace(/("datePublished":\s*")[^"]*(")/g, p.slug.startsWith('article-') ? '$&' : `$1${d.published}$2`)
      .replace(/Updated [A-Z][a-z]+ \d{4}/g, p.slug.startsWith('article-') ? `Updated ${MONTHS[mo - 1]} ${y}` : '$&');
    if (out !== p.html) fs.writeFileSync(p.file, out);
  });
  const newest = {};
  maps.forEach(m => {
    const xml = fs.readFileSync(m, 'utf8').replace(/(<loc>https:\/\/tarumakstudio\.com\/?([^<]*)<\/loc>)(?:<lastmod>[^<]*<\/lastmod>)?/g, (all, loc, slug) => {
      const d = now['/' + slug].modified;
      if (!newest[m] || d > newest[m]) newest[m] = d;
      return `${loc}<lastmod>${d}</lastmod>`;
    });
    fs.writeFileSync(m, xml);
  });
  fs.writeFileSync('sitemap.xml', fs.readFileSync('sitemap.xml', 'utf8')
    .replace(/(<loc>https:\/\/tarumakstudio\.com\/([^<]*)<\/loc>)(?:<lastmod>[^<]*<\/lastmod>)?/g, (all, loc, m) => newest[m] ? `${loc}<lastmod>${newest[m]}</lastmod>` : all));
  fs.writeFileSync(STORE, '{\n' + Object.keys(now).map(k => `  ${JSON.stringify(k)}: ${JSON.stringify(now[k])}`).join(',\n') + '\n}\n');
  console.log(`Page dates: ${pages.length} pages, ${changed.length} changed today${changed.length ? ': ' + changed.slice(0, 12).join(' ') : ''}`);
}
module.exports = { blocks };
if (require.main === module) main();
