# Launching the Templates section

The section ships in **coming soon** mode: a waitlist, no prices, no
checkout links and no Product/Offer structured data anywhere. Every tool
stays free; templates never limit, paywall or watermark a tool.

How to add content, image rules and kit.json fields:
[templates-content/README.md](templates-content/README.md).

## Files

| File | What it does |
|---|---|
| `templates-content/<slug>/kit.json` + `previews/` | One folder per kit (10 niches + `free-starter-kit`) |
| `templates-config.js` | Section status, currency, waitlist endpoint, bundle price/checkout, promo switch, related tools |
| `templates-loader.js` | Reads the folders, counts previews, applies the rules, fails or warns |
| `build-templates-page.js` | Writes `templates.html`, `templates/<slug>.html`, `sitemap-templates.xml` |
| `templates.css`, `templates.js` | Section styles; waitlist form and click events |
| `templates-promo.js` | The small card below 5 tools, after use |
| `build-site.js` | Runs every page build in the right order |
| `.github/workflows/templates-build.yml` | Rebuilds and commits when `templates-content/` or the config changes |
| `index.html` → `header-chrome.js` → `resync-chrome.js` | Templates link in the nav, mobile menu and footer; the "Soon" pill |
| `main.css` | "Soon" pill; header now fits at every width |
| `terms.html`, `privacy-policy.html` | Template license and refund policy; waitlist privacy (signups stay with Web3Forms) |
| `_headers`, `_redirects` | No-cache for the pages, 1-hour cache for previews; `/templates.html` and `/templates/` → `/templates` |

## GA4 events

All go through `trackEvent()` → `_ga()`, so nothing is sent without
analytics consent. The email address is never sent.

| Event | Parameters | When |
|---|---|---|
| `template_card_click` | `slug`, `is_free` | A kit card on /templates |
| `template_cta_click` | `slug`, `is_free` | Buy / Get it free / Join the waitlist buttons |
| `waitlist_submit` | `kit`, `business_type`, `method` (form/mailto) | Signup accepted |
| `waitlist_error` | `kit`, `reason` (timeout/offline/request_failed) | Signup failed |
| `tool_promo_click` | `source_tool` | The card below a tool |

In GA4, mark `waitlist_submit` (and later `template_cta_click`) as key
events: Admin → Events → toggle "Mark as key event".

## Commands

```
node build-site.js            # rebuild everything
node build-site.js --check    # rebuild + fail if anything is still out of date
node build-templates-page.js  # only the Templates pages
```

## Before the first deploy (one-time)

1. **GitHub Actions write access**: repository Settings → Actions → General
   → Workflow permissions → "Read and write permissions" → Save. Without it,
   uploads won't rebuild the pages.
2. **Waitlist test**: on the preview, join the waitlist with your own
   address and check the email from Web3Forms arrives.
3. **Legal text**: the license and refund policy in terms.html are written
   (one business per license, 14-day refunds for broken links, wrong or
   misdescribed kits and duplicates). Make sure the refund terms you set on
   Gumroad / Lemon Squeezy match. The privacy policy says signups stay
   in your inbox via Web3Forms; update it if you ever move them to an
   email-list service.
4. **Currency**: prices are in INR (₹, Indian digit grouping such as
   ₹1,499). Set your Gumroad / Lemon Squeezy products to INR too, so the
   price on the site matches checkout. To change it, edit `currency`,
   `currencySymbol` and `numberLocale` in templates-config.js.

## Going live (per kit)

- [ ] Product created on Gumroad / Lemon Squeezy, Canva links in its delivery content
- [ ] At least 6 previews, WebP, 1080 px wide, under 200 KB, named in order
- [ ] kit.json: `title`, `shortDesc`, `longDesc`, `includes`, `price`, `checkoutUrl`, `"status": "live"`
- [ ] Commit, wait for the Action and the deploy, open `/templates/<slug>`
- [ ] Buy button opens the right product; the price matches
- [ ] Test the purchase once (platform test mode or a 100% discount code)
- [ ] Rich Results Test on the kit page shows a valid Product

Free kit: same, with `"isFree": true` and a `freeUrl` (a $0 product), or no
`freeUrl` to collect emails through the waitlist form instead.

Bundle: in templates-config.js set `bundle.status: "live"`, `price` and
`checkoutUrl` once at least one paid kit is live. Its template count is
computed from the live kits.

When the first kit goes live, the "Soon" pill disappears from every page
and the promo card switches on (`promo.enabled: "auto"`). Turn the promo
off, or change its text per tool, in `templates-config.js`.

## After a deploy

Pages are served with `max-age=0` / `no-cache`, so a deploy shows up at
once and no Cloudflare purge is needed. Only if a replaced preview image
(same file name) still shows the old picture: Cloudflare dashboard →
your domain → Caching → Configuration → **Purge Cache → Custom purge**,
and enter the image URL(s).

## Not built yet

- No email list software: signups arrive as emails from Web3Forms. Sending
  the launch email (and handling unsubscribes) is manual until you pick a
  provider; then set `waitlist.endpoint`, add its host to `connect-src` in
  `_headers`, and update the privacy policy.
- Free kit delivery by email is manual (you reply with the free link).
- Templates are not in the ⌘K search.
- No bundle page: the bundle card links straight to its checkout.
- No image conversion: the build warns about large or non-WebP images
  but doesn't fix them.

## Known side effects in this change

- French Academy moved from the top menu and mobile menu to the footer
  only, which made room to show "Home" in the top bar again.
- The desktop top bar is now Home · Tools · Templates · Blog. Compare,
  About and Contact are in the footer and the mobile drawer.
- The image category's mega-menu "NEW" badge has expired (90-day rule) and
  now shows "Editor's Pick". The menu counts were refreshed (23 → 24 Image Tools).
