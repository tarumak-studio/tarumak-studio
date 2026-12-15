# Templates content

Everything on tarumakstudio.com/templates is built from this folder.
Each folder here is one kit. The folder name is the page address:
`cafe-restaurant/` becomes `tarumakstudio.com/templates/cafe-restaurant`.

```
templates-content/
  cafe-restaurant/
    kit.json        the kit's text, price and status
    previews/       preview images (any number)
```

**Never put a Canva template link in this folder or anywhere in the
repository.** Buyers get the Canva links from the payment platform after
checkout. The build stops with an error if it finds one.

## Upload preview images from the GitHub website

1. Open the repository on github.com and go to
   `templates-content/<kit>/previews/`.
2. Click **Add file → Upload files**, drag the images in, and click
   **Commit changes** (committing straight to `main` is fine).
3. That's it. A GitHub Action rebuilds the pages (about 1–2 minutes) and
   Cloudflare publishes them (another 1–2 minutes). You can watch it under
   the repository's **Actions** tab. If it fails, GitHub emails you, and the
   error says which kit and what is wrong.

To remove or rename an image, open it on GitHub, then use the **…** menu
(Delete file) or the pencil (to rename the file).

## Image rules

| Rule | Why |
|---|---|
| WebP (PNG also works) | Small files, fast pages |
| 1080 px wide (for example 1080×1350 for a post, 1080×1920 for a story) | Sharp on phones, no wasted bytes |
| Under 200 KB each | Pages stay fast |
| Name files in the order you want them shown: `01-menu-board.webp`, `02-todays-special.webp` … | Images are sorted by file name. The **first** one is the card picture and the social-share picture |
| Lowercase, hyphens, no spaces | Clean addresses |

The build only **warns** about images that break these rules; it never
converts them (that would need extra software). Fix them before you upload,
for example with Tarumak's own Image Compressor, Image Resizer and image
converter tools.

**Alt text** (read out by screen readers) comes from the file name:
`02-todays-special.webp` becomes "Todays special". To write your own, add
it to `"alt"` in kit.json:

```json
"alt": { "02-todays-special.webp": "Today's special post with a latte photo" }
```

## kit.json

```json
{
  "title": "Café & Restaurant Kit",
  "status": "coming_soon",
  "isFree": false,
  "price": 29,
  "checkoutUrl": "https://yourname.gumroad.com/l/cafe-kit",
  "shortDesc": "One sentence for cards and search results.",
  "longDesc": "Two or three sentences for the kit page (optional).",
  "includes": ["Editable Canva templates", "Sized for Instagram posts and stories"],
  "faqs": [{ "q": "A question?", "a": "The answer." }],
  "demoVideo": "",
  "alt": {}
}
```

| Field | Notes |
|---|---|
| `title` | Shown everywhere. If missing, made from the folder name |
| `niche` | Optional. Who the kit is for, as it reads after "templates for" in search results (`solar installers`). If missing, the title without "Kit" |
| `status` | `"coming_soon"` or `"live"`. If missing, the section default in `templates-config.js` |
| `isFree` | `true` for the free kit. It needs no price; give it a `freeUrl` (a $0 Gumroad / Lemon Squeezy product) or leave that empty to collect emails instead |
| `price` | A number in the currency set in `templates-config.js` (INR now, so `999` shows as ₹999). Only shown when live |
| `checkoutUrl` | The payment platform's product page. Only shown when live |
| `shortDesc`, `longDesc` | Plain text |
| `includes` | Bullet list under "What's included". The template count is added automatically |
| `faqs` | Extra questions, shown before the standard ones |
| `demoVideo` | Optional. A video file in this repo (`/templates-content/cafe-restaurant/demo.mp4`) plays on the page; any other `https://` link (YouTube etc.) becomes a "Watch the demo" button, because the site's security settings block embedded players |
| `alt` | Optional alt text per file name |

Never type a template count anywhere: it is always counted from the files.

## What shows where

| Previews in the folder | What happens |
|---|---|
| 0 | Hidden: no card, no page |
| 1–5 | Card and page, always "Coming soon" (even if kit.json says live; the build warns) |
| 6 or more | Card and page; live if `status` is `"live"` |

The minimum (6) is `minPreviewsLive` in `templates-config.js`.

## Set a kit live

1. Create the product on Gumroad or Lemon Squeezy and put the Canva links
   in the product's delivery content there.
2. In kit.json set `"status": "live"`, the `price` and the `checkoutUrl`.
3. Commit. The build **fails** if a live paid kit has no price or no
   checkoutUrl, so a half-set-up kit can never go live by accident.

When the first kit goes live, the "Soon" pill disappears from the menu, and
the promo card on the 5 tool pages switches on. The waitlist stays on pages
that still have something coming soon.

## Add, rename or remove a niche

- **Add**: create a new folder (lowercase-with-hyphens) with a kit.json and a
  `previews/` folder. On GitHub: Add file → Create new file, type
  `new-niche/kit.json`, paste a kit.json, and commit.
- **Rename**: renaming the folder changes the page address. The old page is
  removed automatically; add a redirect to `_redirects` if the old address
  was shared anywhere.
- **Remove**: delete the folder (or all its previews).

## Rebuild by hand

```
node build-site.js
```

This runs every page build in order. `node build-templates-page.js` alone
rebuilds only the Templates pages; use build-site.js whenever a kit's status
changes, because the menu pill and the tool-page promo depend on it.
