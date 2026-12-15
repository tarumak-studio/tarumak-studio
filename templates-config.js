/* templates-config.js — section-level settings for the Templates section.
 *
 * Build-time only (read by templates-loader.js / build-templates-page.js /
 * header-chrome.js / build-tool-pages.js). Nothing here is a secret: every
 * value ends up in public HTML anyway. NEVER put a Canva template link here
 * or anywhere in this repo — buyers get those from the payment platform.
 *
 * After changing this file, rebuild: node build-site.js
 */
'use strict';
module.exports = {
  /* Default status for a kit whose kit.json has no "status".
     "coming_soon" | "live". A kit is only ever shown as live when its own
     checks pass (see templates-loader.js). */
  sectionStatus: 'coming_soon',

  /* A kit needs at least this many preview images to be shown as live. */
  minPreviewsLive: 6,

  /* Prices in kit.json are plain numbers in this currency. */
  currency: 'INR',          /* ISO 4217 code, used in Product JSON-LD */
  currencySymbol: '₹',      /* shown on the page */
  numberLocale: 'en-IN',    /* digit grouping on the page: ₹1,499 / ₹1,00,000 */

  /* Waitlist form. Posts JSON to endpoint. accessKey is sent as
     "access_key" (Web3Forms, the provider the contact form already uses,
     so it is already allowed by the Content-Security-Policy in _headers).
     If endpoint is empty the form falls back to opening an email to
     fallbackEmail, and says so. Changing provider: set endpoint (and add
     its host to connect-src in _headers) and update the privacy policy. */
  waitlist: {
    endpoint: 'https://api.web3forms.com/submit',
    accessKey: '4185a8d9-0033-4e86-8c04-6b9faa283c61',
    fallbackEmail: ['makenster', 'gmail.com'].join('@'),
    businessTypes: ['Café / restaurant', 'Salon / spa', 'Gym / fitness', 'Real estate', 'Hotel / hospitality', 'Bakery', 'Retail / boutique', 'Clinic / dental', 'Coaching / education', 'Solar / energy', 'Other']
  },

  /* All-access bundle: every live paid kit. Its template count is computed.
     Shown as live only when status is "live", price and checkoutUrl are
     set, and at least one paid kit is live (the build fails otherwise). */
  bundle: {
    title: 'All-access bundle',
    status: 'coming_soon',
    price: null,              /* e.g. 999 */
    checkoutUrl: '',          /* Gumroad / Lemon Squeezy product URL */
    shortDesc: 'Every niche kit in one purchase, including kits added later.'
  },

  /* Cross-promotion card on tool pages, shown BELOW the tool after the
     visitor has used it (downloaded, copied or finished processing).
     enabled: "auto" = on as soon as any kit is live; true; false.
     tools: per-tool switch or message override (false = off for that tool). */
  promo: {
    enabled: 'auto',
    message: 'Using this for your business\u2019s Instagram? Get free editable Canva templates \u2192',
    href: '/templates',
    tools: {
      'background-remover': true,
      'ai-photo-enhancer': true,
      'ai-image-upscaler': true,
      'og-image-gen': true,
      'cta-button-gen': true
    }
  },

  /* Free tools linked from every kit page */
  relatedTools: ['background-remover', 'ai-photo-enhancer', 'og-image-gen'],

  /* Hosts a checkoutUrl / freeUrl may point to (build warns otherwise) */
  checkoutHosts: ['gumroad.com', 'lemonsqueezy.com']
};
