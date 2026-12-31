/* build-site.js — runs every page build in the right order.
 *
 *   node build-site.js           rebuild everything
 *   node build-site.js --check   rebuild, then fail if resync or asset
 *                                hashes still find something to change
 *
 * Order matters:
 *   1. build-templates-page.js  templates/ pages (fails on a bad kit)
 *   2. build-tool-pages.js      tool pages, sitemaps, homepage counts
 *   3. build-tools-page.js      /tools
 *   4. build-category-pages.js  the 5 category pages
 *   5. build-comparison-pages.js /compare and comparison pages
 *   6. build-photo-pages.js   passport and visa photo pages
 *      build-404.js
 *   7. resync-chrome.js         header/footer onto hand-written pages
 *   8. build-page-dates.js     true change dates in sitemaps and pages
 *   9. build-asset-versions.js  ?v= hashes on every page
 * Used by the GitHub Action in .github/workflows/templates-build.yml too.
 */
'use strict';
const { execFileSync } = require('child_process');
const steps = [
  'build-templates-page.js', 'build-tool-pages.js', 'build-tools-page.js',
  'build-category-pages.js', 'build-comparison-pages.js', 'build-photo-pages.js', 'build-404.js',
  'resync-chrome.js', 'build-page-dates.js', 'build-asset-versions.js'
];
for (const s of steps) {
  process.stdout.write('\n> node ' + s + '\n');
  execFileSync(process.execPath, [s], { stdio: 'inherit', cwd: __dirname });
}
if (process.argv.includes('--check')) {
  const out = execFileSync(process.execPath, ['resync-chrome.js'], { cwd: __dirname, encoding: 'utf8' });
  if (!/Updated: 0 \|/.test(out)) { console.error('resync-chrome.js is not idempotent:\n' + out); process.exit(1); }
  execFileSync(process.execPath, ['build-asset-versions.js', '--check'], { stdio: 'inherit', cwd: __dirname });
}
console.log('\nSite build complete.');
