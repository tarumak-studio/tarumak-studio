/* TARUMAK STUDIO — data.js
   TOOLS array, categories, icons, INIT/FEAT/FAQ registries.
   INIT is populated by tool files loaded after this. */

const CAT={image:'Image Tools',pdf:'PDF Tools',converter:'Converter Tools',marketing:'Marketing Tools',developer:'Developer & SEO'};

  /* ──────────────────────────────────────────────────
     CAT_META — category metadata for the new homepage
     category cards. Description shown under the title;
     popular: 3-4 hand-picked tool slugs shown as chips.
  ────────────────────────────────────────────────── */
  const CAT_META={
    /* popular[] slugs are verified against the real TOOLS array by
       header-chrome.js at build time (throws if one doesn't resolve) —
       this caught 5 stale slugs here (merge-pdf, split-pdf, compress-pdf,
       og-image-generator, color-palette) that had been silently vanishing
       from the live nav dropdown for who knows how long, since the old
       bake logic just skipped anything it couldn't find. Fixed to the
       real slugs. The first TWO entries in each popular[] are treated as
       the "starred" picks in the mega menu — order here is meaningful.

       blurbs: a short (~7-9 word) one-liner per popular[] slug for the
       mega-menu row, kept separate from each tool's longer marketing
       description (TOOLS[..][3]) which is too long next to an icon.

       thumbs: a tiny (28x20) representative SVG per popular[] slug —
       real per-tool visual recognition, not another category-level icon.
       Kept intentionally simple line art (matching the site's existing
       icon language) so 20 of these cost nothing in bundle size or
       render time.

       highlight: the small callout card at the foot of each category's
       preview. Only 'image' uses type:'new' — the 3 AI tools were
       genuinely just added. dateAdded (ISO) makes that claim
       self-expiring: header-chrome.js checks it against the build date
       at build time and only shows the NEW badge within ~90 days,
       falling back to 'pick' automatically afterward — no one has to
       remember to remove a stale "new" claim by hand. The other four
       categories use type:'pick' ("Editor's Pick"), a curatorial
       statement rather than an unverifiable usage claim — this site has
       no real analytics yet (see the AI-Powered tab reasoning below), so
       a "Most Popular" badge here would be exactly the fabricated-numbers
       problem that reasoning already warns against.

       illustration: small inline SVG, animated via CSS classes in
       mega-menu.css (transform/opacity only, gated behind
       prefers-reduced-motion: no-preference). */
    image:{
      tagline:'Compress, resize, crop and optimize images instantly.',
      desc:'Compress, resize, remove backgrounds and optimize images.',
      popular:['ai-object-remover','ai-photo-enhancer','ai-image-upscaler','background-remover'],
      placeholders:['Remove background…','Upscale image…','Compress JPG…','Resize PNG…'],
      blurbs:{
        'ai-object-remover':'Paint over anything to erase it cleanly.',
        'ai-photo-enhancer':'Auto-fix exposure, color and noise in one tap.',
        'ai-image-upscaler':'Enlarge photos 2\u00d7 or 4\u00d7, edges still crisp.',
        'background-remover':'Erase any background in a single click.'
      },
      thumbs:{
        'ai-object-remover':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="2" width="24" height="16" rx="2" stroke="currentColor" stroke-width="1.6" opacity=".5"/><circle cx="14" cy="10" r="5" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.4 2.2" opacity=".9"/></svg>',
        'ai-photo-enhancer':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="2" width="12" height="16" rx="2" fill="currentColor" opacity=".18"/><rect x="14" y="2" width="12" height="16" rx="2" stroke="currentColor" stroke-width="1.6" opacity=".9"/><circle cx="20" cy="7" r="2.3" stroke="currentColor" stroke-width="1.4" opacity=".9"/></svg>',
        'ai-image-upscaler':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="6" width="8" height="8" rx="1.5" stroke="currentColor" stroke-width="1.6" opacity=".55"/><rect x="13" y="2" width="13" height="16" rx="2" stroke="currentColor" stroke-width="1.6" opacity=".9"/><path d="M10 10h3m0 0-1.6-1.6M13 10l-1.6 1.6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/></svg>',
        'background-remover':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="2" width="12" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-dasharray="1.6 1.6" opacity=".45"/><circle cx="8" cy="10" r="4.4" fill="currentColor" opacity=".22"/><rect x="14" y="2" width="12" height="16" rx="2" stroke="currentColor" stroke-width="1.6" opacity=".9"/><circle cx="20" cy="10" r="4.4" fill="currentColor" opacity=".8"/></svg>'
      },
      highlight:{type:'new',slug:'ai-object-remover',label:'Recently Added',dateAdded:'2026-06-15'},
      illustration:'<svg class="mega-illo" viewBox="0 0 160 100" fill="none" aria-hidden="true">'
        +'<rect class="illo-float illo-d1" x="20" y="34" width="52" height="40" rx="7" fill="currentColor" opacity=".12"/>'
        +'<rect class="illo-float illo-d2" x="42" y="24" width="52" height="40" rx="7" fill="currentColor" opacity=".18" transform="rotate(-6 68 44)"/>'
        +'<rect class="illo-float illo-d3" x="64" y="30" width="52" height="40" rx="7" stroke="currentColor" stroke-width="2" opacity=".55"/>'
        +'<circle class="illo-float illo-d3" cx="80" cy="46" r="6" stroke="currentColor" stroke-width="2" opacity=".7"/>'
        +'<path class="illo-sparkle" d="M132 20l3.2 8.8L144 32l-8.8 3.2L132 44l-3.2-8.8L120 32l8.8-3.2z" fill="currentColor"/>'
        +'</svg>'
    },
    pdf:{
      tagline:'Merge, split, rotate and convert PDFs — fully in-browser.',
      desc:'Merge, split, compress and convert PDFs, no upload required.',
      popular:['pdf-merger','pdf-compressor','pdf-splitter','pdf-to-jpg'],
      placeholders:['Merge PDFs…','Split PDF…','Compress PDF…','Convert PDF…'],
      blurbs:{
        'pdf-merger':'Combine any number of PDFs into one file.',
        'pdf-compressor':'Shrink PDF size without losing readability.',
        'pdf-splitter':'Pull pages out or split into separate files.',
        'pdf-to-jpg':'Turn each PDF page into a sharp JPG image.'
      },
      thumbs:{
        'pdf-merger':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="1" y="1" width="10" height="13" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".5"/><rect x="1" y="6" width="10" height="13" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".85"/><path d="M13 10h6m0 0-2.2-2.2M19 10l-2.2 2.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/><rect x="20" y="3" width="7" height="14" rx="1.6" stroke="currentColor" stroke-width="1.6" opacity=".9"/></svg>',
        'pdf-compressor':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="8" y="1" width="12" height="16" rx="1.8" stroke="currentColor" stroke-width="1.6" opacity=".9"/><path d="M14 6v5m0 0-2-2m2 2 2-2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><path d="M10 15h8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".5"/></svg>',
        'pdf-splitter':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="4" y="1" width="9" height="16" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".9"/><rect x="15" y="1" width="9" height="16" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".55"/><line x1="14" y1="1" x2="14" y2="17" stroke="currentColor" stroke-width="1.3" stroke-dasharray="1.8 1.8" opacity=".7"/></svg>',
        'pdf-to-jpg':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="1" y="2" width="11" height="15" rx="1.6" stroke="currentColor" stroke-width="1.6" opacity=".9"/><path d="M14 9h6m0 0-2-2m2 2-2 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/><rect x="21" y="3" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.4" opacity=".9"/><circle cx="23" cy="5" r=".8" fill="currentColor"/></svg>'
      },
      highlight:{type:'pick',slug:'pdf-merger',label:'Editor\u2019s Pick'},
      illustration:'<svg class="mega-illo" viewBox="0 0 160 100" fill="none" aria-hidden="true">'
        +'<rect class="illo-float illo-d1" x="34" y="40" width="46" height="56" rx="5" fill="currentColor" opacity=".12"/>'
        +'<rect class="illo-float illo-d2" x="46" y="30" width="46" height="56" rx="5" fill="currentColor" opacity=".2"/>'
        +'<rect class="illo-float illo-d3" x="58" y="20" width="46" height="56" rx="5" stroke="currentColor" stroke-width="2" opacity=".6"/>'
        +'<path class="illo-float illo-d3" d="M90 20v14h14z" fill="currentColor" opacity=".35"/>'
        +'<line class="illo-float illo-d3" x1="66" y1="42" x2="94" y2="42" stroke="currentColor" stroke-width="2" opacity=".4"/>'
        +'<line class="illo-float illo-d3" x1="66" y1="52" x2="94" y2="52" stroke="currentColor" stroke-width="2" opacity=".4"/>'
        +'</svg>'
    },
    developer:{
      tagline:'JSON, Regex, Base64, color and SEO utilities for builders.',
      desc:'JSON, Regex, Base64 and color utilities built for developers.',
      popular:['json-formatter','regex-tester','color-converter','base64-encoder'],
      placeholders:['Beautify JSON…','Test Regex…','Encode Base64…'],
      blurbs:{
        'json-formatter':'Format, validate and beautify JSON instantly.',
        'regex-tester':'Test patterns with live match highlighting.',
        'color-converter':'Convert HEX, RGB and HSL in one place.',
        'base64-encoder':'Encode or decode Base64 text and files.'
      },
      thumbs:{
        'json-formatter':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><path d="M11 3c-2.5 0-3 1.3-3 3.5S7.5 10 5 10c2.5 0 3 1.3 3 3.5S8 17 11 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity=".85"/><path d="M17 3c2.5 0 3 1.3 3 3.5S19.5 10 22 10c-2.5 0-3 1.3-3 3.5S18 17 17 17" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity=".85"/></svg>',
        'regex-tester':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><path d="M4 17 12 3" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" opacity=".7"/><circle cx="17" cy="6" r="1.6" fill="currentColor" opacity=".85"/><path d="M20 10h4M20 14h4M20 6h2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" opacity=".55"/></svg>',
        'color-converter':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><circle cx="9" cy="10" r="6.5" fill="currentColor" opacity=".28"/><circle cx="15" cy="7" r="6.5" fill="currentColor" opacity=".4"/><circle cx="15" cy="13" r="6.5" fill="currentColor" opacity=".55"/></svg>',
        'base64-encoder':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="4" width="8" height="12" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".85"/><path d="M12 10h4m0 0-1.8-1.8M16 10l-1.8 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><rect x="18" y="4" width="8" height="12" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".5"/></svg>'
      },
      highlight:{type:'pick',slug:'json-formatter',label:'Editor\u2019s Pick'},
      illustration:'<svg class="mega-illo" viewBox="0 0 160 100" fill="none" aria-hidden="true">'
        +'<path class="illo-float illo-d1" d="M46 26c-8 0-10 4-10 12s-2 12 -10 12c8 0 10 4 10 12s2 12 10 12" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".55"/>'
        +'<path class="illo-float illo-d2" d="M114 26c8 0 10 4 10 12s2 12 10 12c-8 0-10 4-10 12s-2 12-10 12" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity=".55"/>'
        +'<rect class="illo-cursor" x="77" y="38" width="4" height="24" fill="currentColor"/>'
        +'<rect class="illo-float illo-d3" x="56" y="70" width="18" height="9" rx="3" fill="currentColor" opacity=".2"/>'
        +'<rect class="illo-float illo-d1" x="86" y="70" width="18" height="9" rx="3" fill="currentColor" opacity=".2"/>'
        +'</svg>'
    },
    marketing:{
      tagline:'UTM builders, OG images, CTAs and campaign tools.',
      desc:'UTM links, OG images and CTAs for marketers and creators.',
      popular:['utm-builder','og-image-gen','qr-code-generator','color-palette-gen'],
      placeholders:['Create QR code…','Generate Open Graph image…','Build a UTM link…'],
      blurbs:{
        'utm-builder':'Build trackable campaign links in seconds.',
        'og-image-gen':'Create social preview images that get clicks.',
        'qr-code-generator':'Generate a scannable QR code for any link.',
        'color-palette-gen':'Extract or build a matching color palette.'
      },
      thumbs:{
        'utm-builder':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="7" width="10" height="6" rx="3" stroke="currentColor" stroke-width="1.6" opacity=".85" transform="rotate(-20 7 10)"/><rect x="16" y="7" width="10" height="6" rx="3" stroke="currentColor" stroke-width="1.6" opacity=".6" transform="rotate(-20 21 10)"/></svg>',
        'og-image-gen':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="2" width="24" height="16" rx="2" stroke="currentColor" stroke-width="1.6" opacity=".85"/><circle cx="8" cy="8" r="2" stroke="currentColor" stroke-width="1.4" opacity=".8"/><path d="M2 15l6-5 5 4 4-3 7 6" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/></svg>',
        'qr-code-generator':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="3" y="2" width="5" height="5" fill="currentColor" opacity=".85"/><rect x="20" y="2" width="5" height="5" fill="currentColor" opacity=".85"/><rect x="3" y="13" width="5" height="5" fill="currentColor" opacity=".85"/><rect x="11" y="2" width="2" height="2" fill="currentColor" opacity=".55"/><rect x="15" y="5" width="2" height="2" fill="currentColor" opacity=".55"/><rect x="11" y="9" width="2" height="2" fill="currentColor" opacity=".55"/><rect x="15" y="13" width="2" height="2" fill="currentColor" opacity=".55"/><rect x="20" y="13" width="5" height="5" fill="currentColor" opacity=".5"/></svg>',
        'color-palette-gen':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><circle cx="5" cy="10" r="4" fill="currentColor" opacity=".3"/><circle cx="12" cy="10" r="4" fill="currentColor" opacity=".48"/><circle cx="19" cy="10" r="4" fill="currentColor" opacity=".66"/><circle cx="26" cy="10" r="4" fill="currentColor" opacity=".85"/></svg>'
      },
      highlight:{type:'pick',slug:'og-image-gen',label:'Editor\u2019s Pick'},
      illustration:'<svg class="mega-illo" viewBox="0 0 160 100" fill="none" aria-hidden="true">'
        +'<rect class="illo-float illo-d1" x="24" y="24" width="60" height="56" rx="10" stroke="currentColor" stroke-width="2" opacity=".55"/>'
        +'<circle class="illo-float illo-d1" cx="38" cy="38" r="6" fill="currentColor" opacity=".3"/>'
        +'<line class="illo-float illo-d1" x1="50" y1="35" x2="74" y2="35" stroke="currentColor" stroke-width="2" opacity=".35"/>'
        +'<line class="illo-float illo-d1" x1="50" y1="42" x2="68" y2="42" stroke="currentColor" stroke-width="2" opacity=".35"/>'
        +'<path class="illo-heart" d="M38 60c-8-5-12-14-6-19 3-2.6 7-2 9 1 2-3 6-3.6 9-1 6 5 2 14-6 19-2 1.3-4 1.3-6 0z" fill="currentColor" opacity=".5"/>'
        +'<rect class="illo-bar illo-b1" x="98" y="52" width="10" height="28" rx="2" fill="currentColor" opacity=".3"/>'
        +'<rect class="illo-bar illo-b2" x="114" y="38" width="10" height="42" rx="2" fill="currentColor" opacity=".45"/>'
        +'<rect class="illo-bar illo-b3" x="130" y="22" width="10" height="58" rx="2" fill="currentColor" opacity=".6"/>'
        +'</svg>'
    },
    converter:{
      tagline:'Convert between popular image, document and text formats.',
      desc:'Convert between image, document and text formats instantly.',
      popular:['word-to-pdf','markdown-to-html','png-to-svg','png-to-jpg'],
      placeholders:['PNG to JPG…','Word to PDF…','Markdown to HTML…'],
      blurbs:{
        'word-to-pdf':'Turn a Word doc into a shareable PDF.',
        'markdown-to-html':'Convert Markdown into clean, ready HTML.',
        'png-to-svg':'Trace a PNG into a scalable vector file.',
        'png-to-jpg':'Convert PNG to JPG to save file size.'
      },
      thumbs:{
        'word-to-pdf':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="1" y="2" width="10" height="15" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".85"/><text x="2.6" y="12" font-size="6.5" font-weight="700" fill="currentColor" opacity=".9">W</text><path d="M13 9h5m0 0-1.8-1.8M18 9l-1.8 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><rect x="19" y="2" width="8" height="15" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".55"/></svg>',
        'markdown-to-html':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><text x="1" y="13" font-size="8" font-weight="700" fill="currentColor" opacity=".85">M\u2193</text><path d="M14 10h5m0 0-1.8-1.8M19 10l-1.8 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><text x="20" y="13" font-size="7" font-weight="700" fill="currentColor" opacity=".6">&lt;/&gt;</text></svg>',
        'png-to-svg':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="1" y="4" width="2.4" height="2.4" fill="currentColor" opacity=".7"/><rect x="4" y="4" width="2.4" height="2.4" fill="currentColor" opacity=".7"/><rect x="1" y="7" width="2.4" height="2.4" fill="currentColor" opacity=".7"/><rect x="4" y="7" width="2.4" height="2.4" fill="currentColor" opacity=".7"/><path d="M10 10h5m0 0-1.8-1.8M15 10l-1.8 1.8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/><path d="M18 15c2-8 5-11 8-11" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".85"/></svg>',
        'png-to-jpg':'<svg viewBox="0 0 28 20" fill="none" aria-hidden="true"><rect x="2" y="3" width="11" height="11" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".85"/><rect x="15" y="6" width="11" height="11" rx="1.6" stroke="currentColor" stroke-width="1.5" opacity=".5"/></svg>'
      },
      highlight:{type:'new',slug:'video-compressor',label:'Recently Added',dateAdded:'2026-12-12'},
      illustration:'<svg class="mega-illo" viewBox="0 0 160 100" fill="none" aria-hidden="true">'
        +'<rect class="illo-float illo-d1" x="18" y="26" width="42" height="52" rx="6" stroke="currentColor" stroke-width="2" opacity=".55"/>'
        +'<line x1="26" y1="40" x2="52" y2="40" stroke="currentColor" stroke-width="2" opacity=".35"/>'
        +'<line x1="26" y1="50" x2="52" y2="50" stroke="currentColor" stroke-width="2" opacity=".35"/>'
        +'<line x1="26" y1="60" x2="44" y2="60" stroke="currentColor" stroke-width="2" opacity=".35"/>'
        +'<path class="illo-arrow" d="M68 52h30m0 0-8-8m8 8-8 8" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>'
        +'<rect class="illo-float illo-d2" x="100" y="22" width="42" height="52" rx="14" fill="currentColor" opacity=".14"/>'
        +'<rect class="illo-float illo-d2" x="100" y="22" width="42" height="52" rx="14" stroke="currentColor" stroke-width="2" opacity=".5"/>'
        +'</svg>'
    }
  }


  /* ──────────────────────────────────────────────────
     FEATURED — flagship tools shown in the homepage
     "Featured Tools" section. Curated, not automatic —
     update slugs here as priorities shift. hook is a
     short, punchy line distinct from the tool's normal
     card description (used only in the featured section).
  ────────────────────────────────────────────────── */
  /* Single source of truth for "our AI-branded tools" — read by
     header-chrome.js at build time (mega menu's AI Tools tab) AND by
     app.js at runtime (homepage AI Studio section), so adding a 5th AI
     tool later means changing this one array, not two separate
     hardcoded copies that could drift apart. */
  const AI_STUDIO_SLUGS=['background-remover','ai-object-remover','ai-photo-enhancer','ai-image-upscaler'];

  /* TOOL_DATES — real dateAdded per tool, ONLY where genuinely known.
     This is deliberately NOT populated for all 70 tools: this project has
     no verified creation date for the ~65 tools that predate this
     tracking, and inventing one for them would be exactly the kind of
     fabricated-precision this codebase has consistently avoided (see the
     CAT_META highlight comment on the same subject). The tools below are
     the ones actually built across this project's own sessions, in their
     real order — a genuine "recently added" list, not a padded one.
     Same 90-day self-expiring convention as CAT_META's per-category
     highlight (reused directly, not reinvented, by build-tool-pages.js). */
  const TOOL_DATES={
    'ai-object-remover':'2026-06-15',
    'ai-photo-enhancer':'2026-06-20',
    'ai-image-upscaler':'2026-06-24',
    'pdf-to-excel':'2026-07-13',
    'video-compressor':'2026-12-12'
  };

  /* Sparse per-tool "date added" map — extends the SAME pattern already
     used by CAT_META.<cat>.highlight.dateAdded (one tool per category),
     to the WHOLE site, so a genuine, scalable "Recently Added" section
     can work across all 70+ tools instead of just 5 category highlights.
     Only tools added recently need an entry — anything absent is simply
     treated as "not recent" by any consumer. Real dates only; nothing
     here is backfilled/guessed for older tools. */
  const DATE_ADDED={
    'ai-object-remover':'2026-06-15',
    'ai-photo-enhancer':'2026-06-18',
    'ai-image-upscaler':'2026-06-22',
    'pdf-to-excel':'2026-07-16',
    'video-compressor':'2026-12-12'
  };

  const FEATURED=[
    {slug:'background-remover',  hook:'Erase any background in one click — no design skill needed.'},
    {slug:'ai-object-remover',   hook:'Paint over anything you want gone — it vanishes, seamlessly.'},
    {slug:'ai-photo-enhancer',   hook:'Auto-fix exposure, color and noise in one click — no editing skill needed.'},
    {slug:'ai-image-upscaler',   hook:'Enlarge any photo 2\u00d7 or 4\u00d7 while keeping edges crisp and clean.'},
    {slug:'video-compressor',    hook:'Shrink phone videos for WhatsApp, email and uploads \u2014 no upload, no watermark.'},
    {slug:'pdf-to-word',         hook:'Turn any PDF into an editable Word document, with OCR for scans.'},
    {slug:'pdf-compressor',      hook:'Shrink large PDFs so they fit email and upload limits.'},
    {slug:'qr-code-generator',   hook:'Make a QR code for any link, text or phone number and download it as a PNG.'}
  ];
const ICON={image:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></svg>',pdf:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',converter:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h13l-3-3M20 17H7l3 3"/></svg>',marketing:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>',developer:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>'};

/* build a standard dropzone panel; returns refs */
function dz(panel,o){o=o||{};
  panel.innerHTML='<div class="drop '+(o.pdf?'pdf':'')+'" id="d_drop"><input type="file" id="d_file" accept="'+(o.accept||'*/*')+'" '+(o.multiple?'multiple':'')+' hidden>'+
    '<div class="di">'+UP+'</div><h3>'+(o.title||'Drop files here or click to browse')+'</h3><p>'+(o.sub||'')+'</p>'+
    '<div class="formats">'+(o.formats||[]).map(f=>'<span class="chip">'+f+'</span>').join('')+'</div></div>'+
    '<div class="controls" id="d_controls"></div><div class="results" id="d_results"></div><div class="actions" id="d_actions"></div><div class="status" id="d_status"></div>';
  const r={drop:$('#d_drop',panel),file:$('#d_file',panel),controls:$('#d_controls',panel),results:$('#d_results',panel),actions:$('#d_actions',panel),status:$('#d_status',panel)};
  return r;
}
function setStatus(el,msg,err){el.className='status show'+(err?' err':'');el.textContent=msg;}
function row(box,thumb,name,meta,onDl){box.classList.add('show');const d=document.createElement('div');d.className='row';
  d.innerHTML=(thumb?'<img class="thumb" src="'+thumb+'">':'<div class="thumb" style="display:grid;place-items:center;color:var(--accent)">'+ICON.pdf+'</div>')+
  '<div class="meta"><div class="nm">'+name+'</div><div class="sz">'+meta+'</div></div>';
  const b=document.createElement('button');b.className='btn btn-primary dl';b.textContent='Download';b.onclick=onDl;d.appendChild(b);box.appendChild(d);return d;}

/* ---------- tool registry ---------- */
const INIT={};            /* slug -> init(panel) */
const TOOL_ARTICLES={
  'image-compressor':['compress-images-without-losing-quality'],
  'image-converter':['jpg-vs-png-vs-webp','compress-images-without-losing-quality'],
  'compress-image-to-exact-kb':['compress-images-without-losing-quality'],
  'image-resizer':['social-media-image-sizes-2026','instagram-story-size-guide'],
  'image-cropper':['social-media-image-sizes-2026','best-free-tools-designers-2026'],
  'exam-photo-signature-resizer':['compress-images-without-losing-quality'],
  'passport-photo-maker':['how-to-remove-image-background-free','compress-images-without-losing-quality'],
  'jpg-to-png':['jpg-vs-png-vs-webp'],
  'png-to-jpg':['jpg-vs-png-vs-webp'],
  'jpg-to-webp':['jpg-vs-png-vs-webp'],
  'webp-to-jpg':['jpg-vs-png-vs-webp'],
  'png-to-webp':['jpg-vs-png-vs-webp'],
  'webp-to-png':['jpg-vs-png-vs-webp'],
  'png-to-svg':['best-free-tools-designers-2026'],
  'svg-to-jpg':['best-free-tools-designers-2026'],
  'image-to-pdf':['convert-jpg-to-pdf','best-free-pdf-tools-2026'],
  'watermark-image':['add-watermark-photos'],
  'exif-remover':['best-free-tools-designers-2026'],
  'qr-code-generator':['create-qr-code-business'],
  'pdf-merger':['merge-pdf-online-free','best-free-pdf-tools-2026'],
  'pdf-splitter':['best-free-pdf-tools-2026'],
  'pdf-compressor':['reduce-pdf-file-size','best-free-pdf-tools-2026'],
  'pdf-to-jpg':['pdf-to-jpg-convert','best-free-pdf-tools-2026'],
  'jpg-to-pdf':['convert-jpg-to-pdf','best-free-pdf-tools-2026'],
  'png-to-pdf':['best-free-pdf-tools-2026'],
  'pdf-to-text':['best-free-pdf-tools-2026'],
  'edit-pdf':['best-free-pdf-tools-2026','merge-pdf-online-free'],
  'invoice-generator':['best-free-pdf-tools-2026'],
  'sign-pdf':['best-free-pdf-tools-2026','merge-pdf-online-free'],
  'add-page-numbers-watermark-pdf':['best-free-pdf-tools-2026','add-watermark-photos'],
  'pdf-to-word':['best-free-pdf-tools-2026','how-to-convert-word-to-pdf'],
  'pdf-password-protect':['best-free-pdf-tools-2026'],
  'pdf-unlock':['best-free-pdf-tools-2026'],
  'pdf-page-rotator':['best-free-pdf-tools-2026'],
  'pdf-page-remover':['best-free-pdf-tools-2026'],
  'pdf-organizer':['best-free-pdf-tools-2026'],
  'scan-to-pdf':['best-free-pdf-tools-2026'],
  'images-to-pdf':['best-free-pdf-tools-2026'],
  'pdf-reader':['best-free-pdf-tools-2026'],
  'txt-to-pdf':['best-free-pdf-tools-2026'],
  'html-to-pdf':['meta-tags-seo-guide','best-free-tools-designers-2026'],
  'gif-maker':['create-gif-from-images'],
  'gif-to-webp':['jpg-vs-png-vs-webp'],
  'webp-to-gif':['jpg-vs-png-vs-webp'],
  'color-picker':['brand-color-extraction-guide','color-palette-brand-guide'],
  'image-collage':['best-free-tools-designers-2026'],
  'favicon-generator':['best-favicon-size'],
  'social-image-resizer':['social-media-image-sizes-2026','instagram-story-size-guide'],
  'color-palette-gen':['color-palette-brand-guide','brand-color-extraction-guide'],
  'ad-copy-gen':['best-free-marketing-tools','best-free-tools-designers-2026'],
  'cta-button-gen':['best-free-marketing-tools'],
  'utm-builder':['utm-link-builder-guide'],
  'og-image-gen':['what-is-open-graph-image','meta-tags-seo-guide'],
  'pdf-lead-magnet':['create-pdf-lead-magnet'],
  'brand-color-extract':['brand-color-extraction-guide','color-palette-brand-guide'],
  'word-counter':['meta-tags-seo-guide','best-free-tools-designers-2026'],
  'password-generator':['best-free-tools-designers-2026'],
  'css-gradient-gen':['best-free-tools-designers-2026'],
  'base64-encoder':['meta-tags-seo-guide'],
  'json-formatter':['best-free-tools-designers-2026'],
  'meta-tag-gen':['meta-tags-seo-guide'],
  'hashtag-gen':['hashtag-strategy-instagram'],
  'lorem-ipsum':['best-free-tools-designers-2026'],
  'color-converter':['brand-color-extraction-guide','color-palette-brand-guide'],
  'color-contrast-checker':['color-palette-brand-guide','brand-color-extraction-guide'],
  
  'base64-encoder':[['What can I encode with Base64?','Text strings, HTML, JavaScript, CSS and binary files such as images and PDFs. Base64-encoded images can be embedded directly in HTML or CSS without a separate file request.'],['Why is Base64 used?','It encodes binary data as ASCII text, making it safe to include inside JSON, HTML attributes, XML documents and email messages.'],['Does encoding increase file size?','Yes — Base64 encoding increases size by approximately 33%. It is a trade-off: convenience of inline embedding at the cost of size.']],
  'url-encoder':['utm-link-builder-guide','meta-tags-seo-guide'],
  'word-to-pdf':['how-to-convert-word-to-pdf','convert-jpg-to-pdf','best-free-pdf-tools-2026'],
  'json-csv-excel-converter':['json-formatting-validation-guide'],
  'markdown-to-html':['markdown-to-html-guide','meta-tags-seo-guide','best-free-tools-designers-2026'],
  'text-diff':['how-to-compare-two-texts','best-free-tools-designers-2026'],
  'regex-tester':['regex-guide-for-beginners','how-to-compare-two-texts'],
  'slug-generator':['how-to-create-seo-friendly-url-slugs','utm-link-builder-guide','meta-tags-seo-guide'],
  'text-case-converter':['text-case-formats-guide','how-to-create-seo-friendly-url-slugs'],
  'timestamp-converter':['unix-timestamps-explained','json-formatting-validation-guide'],
};
const FEAT={};            /* slug -> [[title,desc],...] optional */
const AI_SUMMARY={
  'image-compressor':'This free image compressor reduces JPG, PNG, WebP, AVIF and BMP files in the browser. Smart mode picks the lowest quality that keeps an SSIM similarity target, PNGs are reduced to an optimised palette like TinyPNG, and batches of up to 200 images can be resized, compared before and after, and downloaded as a ZIP. Nothing is uploaded.',
  'image-converter':'This free image converter turns JPG, PNG, WebP, AVIF, HEIC, GIF and BMP images into JPG, PNG, WebP or AVIF in batches, entirely in your browser.',
  'compress-image-to-exact-kb':'This free tool compresses a JPG, PNG or WebP image to a target file size in KB, adjusting quality and, if needed, dimensions, entirely in your browser.',
  'image-resizer':'This free image resizer changes the dimensions of JPG, PNG, WebP, AVIF, GIF and BMP images in the browser by pixels, percentage, longest or shortest side, or print size in cm, mm or inches at a chosen DPI. Exact sizes can be fitted, cropped, padded or stretched; presets cover social media, screens and prints; Lanczos resampling runs in a Web Worker; batches of 200 download as a ZIP. Nothing is uploaded.',
  'image-cropper':'This free image cropper crops JPG, PNG, WebP, AVIF, GIF and BMP images in the browser to free, fixed or custom aspect ratios, exact pixel areas, social media and print presets, or a circle, with rotation, flipping, straightening, resizing and JPG, PNG or WebP output. Unresized crops are exact pixel copies.',
  'exam-photo-signature-resizer':'This free tool makes the photo, signature, thumb impression and handwritten declaration files for Indian exam forms, including IBPS, SSC CGL, UPSC, NEET UG, JEE Main, CUET UG and UGC-NET, as JPG files with the right pixel size and KB range. It crops, cleans the paper background and runs entirely in your browser.',
  'passport-photo-maker':'This free passport photo maker crops a photo to official passport, visa and ID sizes for India, the US, the UK, Canada, Australia, Schengen and more, can replace the background with an in-browser AI model, and makes printable A4 or 4x6 sheets and PDFs. It does not guarantee acceptance by any authority.',
  'jpg-to-png':'This free converter changes JPG images to PNG format while preserving full quality, processed locally in your browser.',
  'png-to-jpg':'This free converter changes PNG images to JPG format with adjustable quality, processed locally in your browser.',
  'jpg-to-webp':'This free converter changes JPG images to modern WebP format, producing files 25-35% smaller, processed entirely in your browser.',
  'webp-to-jpg':'This free converter changes WebP images to JPG format for universal compatibility, processed locally in your browser.',
  'png-to-webp':'This free converter changes PNG images to WebP format with transparency preserved, producing files 26-34% smaller, processed in-browser.',
  'webp-to-png':'This free converter changes WebP images to lossless PNG format, processed entirely in your browser.',
  'png-to-svg':'This free PNG to SVG converter traces raster logos, icons and simple graphics into clean, editable vector paths — processed entirely in your browser.',
  'svg-to-jpg':'This free SVG to JPG converter renders vector graphics to raster JPG files with adjustable quality, processed in-browser.',
  'image-to-pdf':'This free image to PDF converter combines JPG, PNG, and WebP files into a single multi-page PDF document, processed in-browser.',
  'watermark-image':'This free watermark tool adds a text or logo watermark to images with control over position, opacity, size, and rotation, processed in-browser.',
  'exif-remover':'This free EXIF remover strips GPS location, camera metadata, and personal information from JPG photos before sharing, processed locally.',
  'qr-code-generator':'This free QR code generator encodes URLs, text, Wi-Fi credentials, vCard contacts, and email as scannable QR codes, exportable as PNG or SVG.',
  'pdf-merger':'This free online PDF merger combines multiple PDF files into a single document with drag-and-drop page ordering, processed entirely in your browser.',
  'pdf-splitter':'This free PDF splitter extracts specific pages or page ranges from a PDF into separate files, processed in your browser.',
  'pdf-compressor':'This free PDF compressor shrinks the photos inside your PDF at three compression levels while keeping text selectable, processed entirely in your browser.',
  'pdf-to-jpg':'This free PDF to JPG converter exports every page of a PDF as a separate JPG image at 150 or 300 DPI, processed in-browser.',
  'jpg-to-pdf':'This free JPG to PDF converter combines JPG images into a single multi-page PDF with A4, Letter, or custom page sizes, processed in-browser.',
  'png-to-pdf':'This free PNG to PDF converter combines PNG images into a single multi-page PDF preserving transparency, processed in-browser.',
  'pdf-to-text':'This free PDF to text extractor pulls plain-text content from searchable PDFs and exports it as a .txt file, processed in-browser.',
  'edit-pdf':'This free PDF editor edits existing text in place where the PDF allows it, and adds text boxes and images to any page, entirely in your browser. Scanned pages need OCR before their text can be edited.',
  'invoice-generator':'This free invoice generator builds invoices with line items, discounts, sales tax or Indian GST (CGST, SGST and IGST) and your logo, then creates a text-based A4 PDF in your browser without uploading anything.',
  'sign-pdf':'This free PDF signing tool lets you draw, type or upload a signature and place it on any page of a PDF, entirely in your browser. It adds a visual signature, not a certificate-based digital signature.',
  'add-page-numbers-watermark-pdf':'This free tool adds page numbers in four formats and six positions, and a text or image watermark with opacity, rotation and tiling, to a PDF in your browser, with a live preview of the real output.',
  'pdf-to-word':'This free PDF to Word converter turns a PDF into an editable .docx in the browser, rebuilding paragraphs, headings, tables, images, headers and footers from the PDF, with OCR for scanned pages. It approximates the layout rather than copying it exactly.',
  'pdf-password-protect':'This free PDF protector adds AES-256 encryption so your PDF needs a password to open, while text, links and layout stay exactly as they are.',
  'pdf-unlock':'This free PDF unlocker removes password protection and owner restrictions from PDFs you have permission to modify, processed in-browser.',
  'pdf-page-rotator':'This free PDF page rotator rotates individual pages or all pages by 90, 180, or 270 degrees, processed entirely in your browser.',
  'pdf-page-remover':'This free PDF page remover deletes specific pages or page ranges from a PDF document, processed in-browser.',
  'pdf-organizer':'This free PDF organizer rearranges, rotates, and deletes pages in a visual drag-and-drop interface, processed in-browser.',
  'scan-to-pdf':'This free scan to PDF tool converts phone photos or scanned images into multi-page PDF documents, processed in-browser.',
  'images-to-pdf':'This free images to PDF tool combines JPG, PNG, and WebP files into a multi-page PDF with custom page size and margins, processed in-browser.',
  'pdf-reader':'This free PDF reader opens and renders PDF documents in your browser including password-protected files, with no upload required.',
  'txt-to-pdf':'This free TXT to PDF converter turns plain text files into formatted PDF documents with clean typography, processed in-browser.',
  'html-to-pdf':'This free HTML to PDF converter renders pasted HTML and inline CSS into a PDF document, processed entirely in your browser.',
  'gif-maker':'This free GIF maker combines multiple JPG, PNG, or WebP images into an animated GIF with adjustable frame delay, processed in-browser.',
  'gif-to-webp':'This free GIF to WebP converter turns a GIF into a smaller still WebP image (animated GIFs use their first frame), processed in-browser.',
  'webp-to-gif':'This free WebP to GIF converter turns a WebP image into a GIF for older platforms (animated WebP files use their first frame), processed in-browser.',
  'gif-compressor':'This free GIF compressor reduces animated GIF file size by cutting the color palette, removing duplicate frames, and applying lossy compression \u2014 while keeping the animation intact, processed entirely in your browser.',
  'video-compressor':'This free video compressor shrinks MP4, MOV, WebM and MKV videos to a smaller MP4 for WhatsApp, email and uploads, with target sizes, resolution, trimming and audio removal, encoded entirely in your browser with no upload.',
  'color-picker':'This free color picker reads pixel-perfect HEX, RGB, and HSL values from any pixel in an uploaded image, processed in-browser.',
  'image-collage':'This free image collage maker combines multiple photos into grid layouts (2-4 cells) with adjustable spacing, exportable as JPG or PNG.',
  'favicon-generator':'This free favicon generator outputs all standard sizes (16x16, 32x32, 48x48, 180x180, 192x192, 512x512) for websites and PWA manifests.',
  'social-image-resizer':'This free social media image resizer outputs every required dimension for Instagram, Facebook, Twitter/X, LinkedIn, YouTube, Pinterest, and TikTok.',
  'color-palette-gen':'This free color palette generator extracts up to 8 dominant colors from any uploaded image with HEX, RGB, and HSL values, processed in-browser.',
  'ad-copy-gen':'This free ad copy generator produces headlines, body text, and calls-to-action for social media, Google, and display advertising in multiple tones.',
  'cta-button-gen':'This free CTA button generator outputs ready-to-use HTML and CSS for call-to-action buttons with full customization of color, size, and hover state.',
  'utm-builder':'This free UTM link builder generates Google Analytics campaign tracking URLs with source, medium, campaign, term, and content parameters.',
  'og-image-gen':'This free Open Graph image generator creates 1200x630 pixel social media preview images for Facebook, LinkedIn, and Twitter, exportable as PNG.',
  'pdf-lead-magnet':'This free PDF lead magnet builder creates branded checklists, guides, and resource lists for email list building, exportable as PDF.',
  'brand-color-extract':'This free brand color extractor identifies the most prominent colors from a logo image, filtering out white and grey backgrounds.',
  'word-counter':'This free word counter shows real-time counts of words, characters with and without spaces, sentences, paragraphs, and estimated reading time.',
  'password-generator':'This free password generator creates cryptographically random passwords using window.crypto.getRandomValues with customizable length and character sets.',
  'css-gradient-gen':'This free CSS gradient generator creates linear, radial, and conic gradients with unlimited color stops and copy-ready CSS output.',
  'base64-encoder':'This free Base64 encoder and decoder converts text, HTML, JavaScript, CSS, and binary files to and from Base64 ASCII format, processed in-browser.',
  'json-formatter':'This free JSON formatter and validator pretty-prints JSON with indentation, validates syntax with line-level error reporting, and minifies for production.',
  'meta-tag-gen':'This free meta tag generator outputs ready-to-copy HTML for title, description, Open Graph, Twitter Card, and robots meta tags.',
  'hashtag-gen':'This free hashtag generator suggests Instagram, TikTok, and X hashtag combinations balancing high-reach, medium-reach, and niche tags.',
  'lorem-ipsum':'This free Lorem Ipsum generator produces placeholder text in paragraphs, sentences, or words at any quantity for design mockups.',
  'color-converter':'This free color converter translates between HEX, RGB, RGBA, HSL, HSLA, HSB, and CSS named colors with instant updates across all formats.',
  'color-contrast-checker':'This free color contrast checker measures the WCAG contrast ratio between a text colour and its background with the official relative luminance formula, shows pass or fail for AA and AAA normal and large text and for 3:1 non-text contrast, previews the pair live and suggests the closest accessible colours. Nothing is uploaded.',
  'url-encoder':'This free URL encoder and decoder converts text to and from percent-encoded format for safe inclusion in URLs, query strings, and API requests.',
  'word-to-pdf':'This free Word to PDF converter changes .docx files to PDF directly in your browser without uploading them to any server.',
  'json-csv-excel-converter':'This free JSON, CSV and Excel converter turns JSON into CSV or XLSX, CSV into JSON or XLSX, and Excel workbooks (.xlsx and .xls) into JSON or CSV in the browser. Nested JSON is flattened into dot columns and can be rebuilt; CSV quoting, delimiters and multiple worksheets are handled; a searchable, sortable preview lets you choose columns. Nothing is uploaded.',
  'markdown-to-html':'This free Markdown to HTML converter transforms Markdown text to clean HTML with a live preview pane and one-click copy, processed in your browser.',
  'text-diff':'This free text diff checker compares two texts word-by-word and highlights every addition, deletion and change between them, processed entirely in your browser.',
  'regex-tester':'This free regex tester tests regular expressions against any string in real time, highlighting all matches and showing capture group values, processed in your browser.',
  'slug-generator':'This free URL slug generator converts any text into a clean, SEO-friendly slug using hyphens or underscores, removing special characters and accents.',
  'text-case-converter':'This free text case converter changes text between UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case, kebab-case and PascalCase instantly.',
  'timestamp-converter':'This free timestamp converter shows the current UNIX timestamp live, converts UNIX timestamps to human-readable dates, and converts dates back to UNIX timestamps.',
};
const FAQ={
  'image-compressor':[['How does Smart compression choose the quality?','For every image it tries several qualities, decodes each result and compares it with the original using SSIM, a standard measure of how similar two images look. It keeps the smallest file that stays above the similarity level of your goal, and never goes below a minimum quality that protects fine detail such as skin and hair.'],['Which goal should I choose?','Balanced suits websites, e-mail and social media: at normal size the result looks the same as the original. Best quality is for photos you will zoom into or print. Smallest file is for uploads with tight limits, where slight softening of fine detail is acceptable.'],['Can it make PNG files smaller?','Yes. Like TinyPNG, it reduces a PNG to a palette of up to 256 colours and writes a new, compact PNG, which usually saves 50 to 80% on logos, icons, screenshots and graphics. Transparency is kept. If an image has 256 colours or fewer, this is lossless.'],['Why was my file kept as it is?','If compressing would make a file larger, or a PNG photo cannot be reduced to a palette without visible banding, you get the original back, marked as already optimised. For a photo saved as PNG, choose WebP or JPG as the output format to make it much smaller.'],['Will compressed images look worse?','With Balanced or Best quality, differences are not visible at normal viewing size. Use Compare to check: drag the divider over the image and zoom to 100% or 200%.'],['Can I compress many images at once?','Yes, up to 200 at a time. Each one gets its own quality, and you can download them one by one or all together as a ZIP file.'],['Can I resize images while compressing?','Yes. Set a longest side such as 1920 or 1280 pixels. Images are only made smaller, never enlarged, which often saves far more than compression alone.'],['Is my image uploaded?','No. Everything happens in your browser. The images never leave your device, and closing the page removes them.'],['Which formats are supported?','JPG, PNG, WebP, AVIF and BMP can be added. Results can be saved as the same format, JPG, WebP, PNG, or AVIF where the browser can create it. HEIC photos need converting with HEIC to JPG first, and GIFs have their own GIF Compressor.'],['Are EXIF data and location removed?','Yes. The compressed file contains only the image, so camera details and GPS location are removed. Photos are turned upright first, using their orientation information.'],['How do I get a file under an exact size, such as 50 KB?','Use Compress Image to Exact KB. It searches for the best quality that fits your size limit exactly.']],
  'image-resizer':[['Will my image be stretched?','No. Enter only a width or only a height and the other side follows the proportions of each image. When you enter both, choose Fit inside, Fill and crop, or Pad; only Stretch changes the proportions, and it says so.'],['How do I resize to an exact size like 1080 × 1080 without distortion?','Enter both sizes, or choose a preset, and pick Fill and crop to the exact size. The picture is scaled to cover the box and the overflow is cut off; you choose whether the centre, top, bottom, left or right is kept. Fit and pad keeps the whole picture and fills the rest with a colour or transparency.'],['Can I resize many images at once?','Yes, up to 200. Each image gets its own size according to the rule you choose, the list shows every result before you start, and you can download them one by one or as a ZIP file.'],['Can I resize in centimetres, millimetres or inches?','Yes. Choose Print size, enter the size and the resolution (300 DPI for photo prints). The pixel size is calculated for you and the DPI is written into JPG and PNG files, so printing software uses the right size.'],['Which quality setting should I use?','Best uses Lanczos resampling, the sharpest common method, without the moiré and jagged edges of simple scaling; it runs in the background so the page stays responsive. Fast uses the browser’s own scaling and is quicker for very large batches.'],['Does enlarging make an image sharper?','No. Enlarging spreads the same detail over more pixels, so it looks softer; the list marks enlarged images. Tick Never enlarge smaller images to leave them as they are, or use the AI Image Upscaler for real enlargement.'],['Does transparency survive?','Yes with PNG and WebP, including the padding if you choose Transparent. JPG cannot store transparency, so transparent areas become white or the padding colour.'],['Will a portrait photo be cropped to a landscape size?','Not with Match each image’s orientation ticked (the default): a 6 × 4 in size becomes 4 × 6 in for portrait photos, so batches of mixed photos all fit.'],['Is my image uploaded?','No. Images are opened and resized in your browser and never leave your device. The resized files contain no EXIF data or GPS location.'],['Can I crop or compress as well?','For a free-form crop use the Image Cropper. To reach a file size in KB after resizing, use the Image Compressor or Compress Image to Exact KB.']],
  'image-cropper':[['Does cropping reduce quality?','No, if you keep the size. Without straightening or resizing, the crop is an exact copy of the original pixels. PNG stays lossless; JPG and WebP are saved once more at the quality you choose (92% by default), which is not visible in normal use.'],['Can I type exact pixel values?','Yes. Enter X, Y, width and height in pixels, or set an output size such as 1080 × 1080 and the crop box takes that shape.'],['Which aspect ratios and presets are there?','Free, the original ratio, 1:1, 4:5, 3:4, 2:3, 9:16, 16:9, 4:3, 3:2, 21:9 and any custom ratio, plus presets for Instagram, Stories, YouTube, X, LinkedIn, Pinterest, link previews, prints at 300 DPI and wallpapers.'],['Can I crop to a circle?','Yes. Choose Circle for a round crop with a transparent background, ideal for profile pictures. Saved as JPG, the corners are filled with a colour you pick.'],['Can I rotate or straighten a photo?','Yes. Turn it 90° either way, flip it, or straighten it by up to 45°. While straightening, the crop box stays inside the photo, so there are no empty corners.'],['Is my image uploaded?','No. The image is opened and cropped in your browser and never leaves your device.'],['Is transparency kept?','Yes, when you save as PNG or WebP. JPG has no transparency, so transparent areas are filled with the background colour you choose.'],['Which formats can I open?','JPG, PNG, WebP, AVIF, GIF (first frame) and BMP. You can also paste an image with Ctrl + V. HEIC photos must be converted to JPG first.'],['Are EXIF data and location kept?','No. The cropped file contains only the image, so camera details and GPS location are removed. The photo is turned upright first, using its orientation information.'],['Can I undo a change?','Yes. Undo and Redo cover moves, resizes, ratios, rotation and straightening. Ctrl + Z and Ctrl + Y work too.']],
  'jpg-to-png':[['Why would I convert JPG to PNG?','PNG supports transparency and uses lossless compression, making it the right choice for logos, UI graphics and any image that needs sharp, clean edges.'],['Will the converted PNG be larger than the JPG?','Usually yes — PNG stores all pixel data without compression losses, so files are larger. Use JPG for photos and PNG for graphics.'],['Is there any quality loss in the conversion?','No — converting JPG to PNG is lossless. However, any quality already lost during the original JPG compression cannot be recovered.']],
  'png-to-jpg':[['Why convert PNG to JPG?','JPG files are significantly smaller than PNG, which speeds up page load times and makes sharing by email or social media easier.'],['Will PNG transparency survive the conversion?','No — JPG does not support transparency. Any transparent areas will be filled with a white background.'],['Can I set the JPG quality level?','Yes — a quality slider lets you choose the balance between file size and visual quality. 85% is a good default for most uses.']],
  'jpg-to-webp':[['What is WebP and why convert to it?','WebP is a modern image format developed by Google. It produces files 25–35% smaller than JPG at the same visual quality, improving page speed scores.'],['Is WebP supported in all browsers?','All modern browsers (Chrome, Firefox, Safari 14+, Edge) support WebP. Internet Explorer does not. For maximum compatibility, keep a JPG fallback.'],['Does WebP support transparency like PNG?','Yes — WebP supports both lossless compression and alpha transparency, making it suitable as a replacement for both JPG and PNG.']],
  'webp-to-jpg':[['Why convert WebP to JPG?','Some older software, social media platforms and email clients do not support WebP. Converting to JPG ensures the image displays everywhere.'],['Does the conversion reduce image quality?','Slightly, since JPG uses lossy compression. Setting quality to 85–90% keeps the visual result close to the original WebP.'],['Can I batch-convert multiple WebP files?','Yes — drop multiple WebP images at once and download the converted JPGs together as a ZIP.']],
  'png-to-webp':[['How much smaller will the WebP file be?','Typically 26–34% smaller than the original PNG while maintaining the same visual quality and transparency support.'],['Is PNG transparency preserved when converting to WebP?','Yes — WebP fully supports alpha transparency, so transparent areas in your PNG are carried through to the output.'],['Is there any quality loss in PNG to WebP conversion?','In lossless mode, no. In lossy mode, a small amount of quality is traded for additional file size savings — you can control this with the quality slider.']],
  'webp-to-png':[['When would I need to convert WebP to PNG?','When your image editing software does not support WebP, or when you need a universally accepted format for email attachments or legacy systems.'],['Is WebP to PNG conversion lossless?','Yes — PNG is a lossless format. As long as the source WebP was lossless, all original quality is preserved in the output.'],['Does this tool work on mobile?','Yes — all Tarumak Studio tools run in any modern mobile browser. No app download required.']],
  'png-to-svg':[['What kind of images work best?','Logos, icons, signatures and simple flat-color graphics trace beautifully. Detailed photographs are not a good fit for vector tracing — they produce very large, noisy SVGs.'],['Is the SVG editable?','Yes — the output is standard SVG paths grouped by color, so you can open and edit it in Figma, Illustrator, Inkscape or any vector editor.'],['Does it handle transparent PNGs?','Yes — transparent areas stay transparent in the SVG. Only visible pixels are traced.']],
  'svg-to-jpg':[['What is the difference between SVG to PNG and SVG to JPG?','PNG supports transparency; JPG does not. Use SVG to JPG when file size matters more than a transparent background — for example, for social media posts or hero images.'],['Can I set the JPG quality for the output?','Yes — a quality slider is available. 90% is recommended for preserving the crisp lines typical in SVG-sourced artwork.'],['Will text inside the SVG render correctly?','Yes — text paths and embedded fonts in the SVG are rendered as part of the raster output.']],
  'image-to-pdf':[['Can I combine multiple images into one PDF?','Yes — add several images and each becomes a separate page in the PDF, in the order you arrange them.'],['What page size will the PDF use?','The default matches each image dimensions. You can also choose standard A4 or Letter page sizes with optional margins.'],['What image formats are supported?','JPG, PNG and WebP.']],
  'watermark-image':[['Can I use my logo as a watermark?','Yes — choose a logo image or type text, then set position, opacity, size and rotation.'],['Does watermarking affect the original image quality?','The image keeps its size and format. JPG and WebP photos are saved again at high quality (92%); PNG stays lossless.'],['Can I remove the watermark later?','The watermark is baked into the downloaded file. Keep your unwatermarked original before running this tool.']],
  'exif-remover':[['What is EXIF data and why should I remove it?','EXIF metadata embedded in photos can contain your GPS location, camera model, date and time. Removing it before sharing images online protects your privacy.'],['Which file types carry EXIF data?','JPG files are the most common carriers. PNG and WebP carry much less metadata by comparison.'],['Is my original file modified?','No — the tool creates a new clean copy. Your original file is not touched.']],
  'qr-code-generator':[['What types of data can I encode in a QR code?','URLs, plain text, email addresses, phone numbers, SMS messages, Wi-Fi credentials and vCard contact data.'],['What format is the downloaded QR code?','PNG and SVG. Use SVG for print materials — it scales to any size without pixelation.'],['Is there a limit to how much data I can encode?','Technically up to 3,000 characters, but more data means a denser QR code that is harder to scan. Keep URLs under 150 characters for best results.']],
  'pdf-merger':[['How many PDFs can I merge at once?','There is no hard limit. You can merge as many files as your browser memory allows. Very large files may be slow.'],['Can I reorder files before merging?','Yes — drag the files into the order you want before clicking Merge. The final PDF follows that sequence.'],['Is the merged PDF stored anywhere?','No. All processing happens locally. The merged file is generated in your browser and downloaded directly.']],
  'pdf-splitter':[['Can I extract only specific pages?','Yes — enter individual page numbers (e.g. 1, 3, 5) or page ranges (e.g. 2-6) to extract exactly the pages you need.'],['Does splitting produce separate PDF files?','Yes — each split range becomes its own PDF file, downloadable individually or as a ZIP.'],['Is the original PDF affected by splitting?','No — the original file is never modified. The tool creates new PDF files from the pages you specify.']],
  'pdf-compressor':[['How much can the file size be reduced?','Typically 20–70%, depending on content. PDFs heavy with high-resolution images compress the most.'],['Will text remain readable after compression?','Yes — text in PDFs is vector-based and is not affected by compression. Only embedded images are resampled.'],['Can I choose the compression level?','Yes — Strong, Balanced or Light. Strong gives the smallest file; Light keeps photos closest to the original.'],['What if my PDF has no photos?','Text-only PDFs usually shrink a little. If the result is not smaller, the tool tells you to keep your original instead of giving you a bigger file.']],
  'pdf-to-jpg':[['Does it convert all pages?','Yes — every page in the PDF becomes a separate JPG image, packaged in a ZIP file for download.'],['What resolution are the output images?','150 DPI by default, suitable for screens and web use. A higher resolution option (300 DPI) is available for print quality.'],['What if my PDF is password-protected?','You will need to unlock the PDF first using the PDF Unlock tool before converting to JPG.']],
  'jpg-to-pdf':[['Can I combine multiple JPG files into one PDF?','Yes — add multiple JPG files and each becomes a separate page in the PDF.'],['Is image quality reduced when embedding JPG into PDF?','No — the JPG images are embedded without re-compression. The quality you upload is the quality in the PDF.'],['Can I set the page size?','Yes — options include matching the image dimensions, A4 and Letter, with adjustable margins.']],
  'png-to-pdf':[['Does PNG to PDF preserve transparency?','PDF supports transparency, so transparent areas in your PNG images appear correctly in the output.'],['Can I include multiple PNG files in one PDF?','Yes — add several PNGs and each becomes a page in the PDF.'],['Can I set the page orientation?','Yes — portrait and landscape options are available, along with A4 and Letter page sizes.']],
  'pdf-to-text':[['Can it extract text from scanned PDFs?','Only from text-based (searchable) PDFs. Scanned PDFs that are photographs of text require OCR software.'],['What output format is the extracted text?','Plain text (.txt), which opens in any text editor, word processor or code editor.'],['Is formatting like columns and tables preserved?','Basic paragraph structure is preserved. Complex multi-column layouts may not convert perfectly to plain text.']],
  'pdf-password-protect':[['What encryption standard is used?','256-bit AES encryption — the same standard used by modern PDF viewers and recommended for sensitive documents.'],['Does protecting the PDF change its content?','No — the original pages are encrypted as they are. Text stays selectable and searchable once the password is entered.'],['Can the password be removed later?','Yes — use the PDF Unlock tool with the correct password to remove protection from your own documents.']],
  'pdf-unlock':[['Can this unlock any password-protected PDF?','Only if you know the user password. This tool is designed for recovering access to your own documents, not bypassing security without authorisation.'],['Does it remove editing and printing restrictions?','Yes — it creates a copy with no password and no restrictions, keeping text, links and layout. In rare cases with an unusual encryption type, pages are rebuilt as images instead and the tool tells you.'],['Is it legal to use this tool?','Use it only on PDFs you own or have explicit permission to modify. Bypassing protection on documents you do not own may violate copyright law.']],
  'pdf-page-rotator':[['Can I rotate individual pages without affecting others?','Yes — select specific pages and choose 90, 180 or 270 degree rotation. Unselected pages remain unchanged.'],['Is there a way to rotate all pages at once?','Yes — a Rotate All option applies the same rotation angle to every page in the document.'],['Is the rotation permanent in the output PDF?','Yes — the downloaded PDF has rotated pages baked in. Keep your original PDF if you may need to change the rotation later.']],
  'pdf-page-remover':[['Can I preview pages before removing them?','Yes — thumbnail previews are shown for all pages so you can confirm which ones to remove before downloading.'],['Can I remove non-consecutive pages in one step?','Yes — select any combination of individual pages or ranges and remove them all at once.'],['Can I undo a removal after downloading?','Not from the tool — keep your original PDF before making changes so you can recover removed pages if needed.']],
  'pdf-organizer':[['What can the PDF Organizer do?','Reorder, rotate and delete pages in a PDF — all from a visual drag-and-drop interface in one session before downloading.'],['Does it work on large PDFs?','Yes, though rendering thumbnail previews for very large PDFs may take a moment depending on your device.'],['Is there a page limit?','No hard limit. The tool handles as many pages as your browser memory allows.']],
  'scan-to-pdf':[['Do I need a scanner to use this tool?','No — you can take a photo with your phone camera and upload it. The tool converts the image into a PDF page.'],['Can I include multiple scans in one PDF?','Yes — add multiple images and they are combined into a single multi-page PDF in the order you arrange them.'],['Does the tool make scanned text searchable (OCR)?','No — the output is an image-based PDF. The text in scans is not indexed or searchable without separate OCR software.']],
  'images-to-pdf':[['What image formats can I combine into a PDF?','JPG, PNG and WebP images are all supported.'],['Can I reorder images before converting?','Yes — drag images into your preferred order. The PDF pages will follow that sequence.'],['What page size is used?','The default matches each image dimensions. A4 and Letter presets with adjustable margins are also available.']],
  'pdf-reader':[['Can I annotate or highlight text in the PDF Reader?','The reader is designed for viewing. For annotations, highlighting or editing, use a PDF editor application.'],['Does it open password-protected PDFs?','Yes — you will be prompted to enter the password when you open a protected file.'],['Is my PDF uploaded to a server?','No — the PDF is loaded and rendered entirely in your browser memory. Nothing is sent to any server.']],
  'txt-to-pdf':[['Will the formatting of my text file be preserved?','Line breaks and spacing are preserved. Rich text formatting such as bold, italic or headings from word processors is not carried through.'],['What font and page size are used?','A clean sans-serif font at 12pt, on A4 or Letter. Text in scripts the PDF font does not include (such as Hindi, Urdu, Arabic, Chinese or Cyrillic) is placed as page images, so it looks right but cannot be selected.'],['Is there a character or file size limit?','No hard limit. Very large text files may take a moment to convert.']],
  'html-to-pdf':[['Will my CSS styles appear in the PDF?','Inline and embedded CSS is supported. External stylesheets and fonts loaded from remote URLs depend on your browser ability to fetch them.'],['Will images in the HTML render?','Images using base64 data URIs will always render. Images referencing external URLs will render if your browser can access them.'],['Can I convert a live web page?','Paste the HTML source code of the page. The tool does not fetch and render live URLs directly — copy the page source and paste it in.']],
  'gif-maker':[['What image formats can I use to make a GIF?','JPG, PNG and WebP images. Each image becomes one frame in the animated GIF.'],['Can I control the speed of the GIF?','Yes — set the delay between frames in milliseconds. 100ms is a medium speed; lower is faster, higher is slower.'],['Why is my GIF file large?','GIF is an inefficient format for animations with many colours. Limit the number of frames and colours per frame to keep file sizes manageable.']],
  'gif-to-webp':[['Does it keep the animation?','No — browsers cannot encode animated WebP, so an animated GIF is converted from its first frame into a still WebP. To make an animation smaller, use the GIF Compressor.'],['Does Safari support WebP?','Safari 14 and later supports WebP images.']],
  'webp-to-gif':[['Does the conversion preserve animation?','No — animated WebP files are converted from their first frame into a single-frame GIF.'],['Why would I convert from WebP to GIF?','GIF is more widely supported across older email clients, messaging apps and platforms that do not handle WebP.'],['Will the GIF file be larger than the WebP?','Usually yes — GIF uses a less efficient compression algorithm than WebP, so file sizes increase in the conversion.']],
  'color-picker':[['How accurate is the colour reading?','It reads the exact pixel value under your cursor, giving you the precise HEX, RGB and HSL values for that pixel.'],['Can I pick multiple colours from one image?','Yes — click different areas of the image and each click copies the colour value. Results are listed below the image.'],['What colour formats are shown?','HEX, RGB and HSL are all displayed simultaneously for every colour you pick.']],
  'image-collage':[['Can I choose the collage layout?','Multiple grid layouts are available — 2, 3 and 4 photo grids in different arrangements.'],['What output format is the finished collage?','JPG or PNG. PNG is recommended if any collage images have transparent areas.'],['Can I adjust spacing between photos?','Yes — a gap setting controls the pixel spacing between collage cells.']],
  'favicon-generator':[['What favicon sizes does this tool output?','16x16, 32x32, 48x48, 180x180 (Apple touch icon), 192x192 and 512x512 — all standard sizes required by modern browsers and PWA manifests.'],['What is the best input image for a favicon?','A square image (1:1 ratio) with a transparent background, at least 512x512 pixels. SVG or high-resolution PNG gives the cleanest result.'],['What HTML code do I add to use the favicon?','Add to your head tag: link rel icon type image/png sizes 32x32 href /favicon-32x32.png and link rel apple-touch-icon href /apple-touch-icon.png']],
  'social-image-resizer':[['Which social media platforms are supported?','Instagram (post, story, reel), Facebook (post, cover, ad), Twitter/X, LinkedIn, YouTube (thumbnail, channel art), Pinterest and TikTok.'],['Are the dimensions updated for 2026?','Yes — dimensions are kept current with the latest platform specifications. Always preview after resizing to confirm the key content is within the crop boundary.'],['Will resizing crop part of my image?','The tool shows a crop preview so you can reposition the image before confirming. Adjust until the important content is within the crop boundary.']],
  'color-palette-gen':[['How many colours are extracted from my image?','Up to 8 dominant colours, displayed with HEX, RGB and HSL values. You can copy any value with one click.'],['What algorithm does the colour extraction use?','A colour quantisation algorithm that groups similar pixels and identifies the most visually representative values in your image.'],['Can I use the extracted colours in design tools?','Yes — copy any HEX code and paste it directly into Figma, Canva, Adobe Illustrator, Photoshop or any design application.']],
  'ad-copy-gen':[['What types of ad copy can it generate?','Headlines, body text, calls-to-action and taglines for social media ads, Google Ads and display advertising.'],['Can I choose a tone for the copy?','Yes — select from professional, casual, urgent, empathetic and humorous tones depending on your campaign.'],['Do I need to create an account?','No — the tool is fully free with no sign-up required.']],
  'cta-button-gen':[['What does the CTA Button Generator output?','A ready-to-use HTML and CSS snippet that you paste directly into your webpage, email or landing page builder.'],['Can I customise colours, size and border radius?','Yes — full controls for background colour, text colour, font size, padding, border radius and hover state are included.'],['Does it generate hover state styles?','Yes — the CSS output includes hover state declarations automatically.']],
  'utm-builder':[['What are UTM parameters?','UTM parameters are tags appended to URLs that tell Google Analytics which campaign, source, medium, term and content drove traffic to a page.'],['Which UTM fields are required?','Source (e.g. google, newsletter) and Medium (e.g. cpc, email) are required. Campaign name is strongly recommended. Term and Content are optional.'],['Do UTM parameters affect SEO?','No. Google ignores UTM parameters for ranking purposes. They are only used by analytics tools to attribute traffic sources.']],
  'og-image-gen':[['What size should an Open Graph image be?','1200 by 630 pixels is the recommended size for Facebook, LinkedIn and most other platforms. Twitter also accepts this size.'],['What format should I use?','PNG is recommended — it gives sharp text and graphics. JPG is also accepted but may show compression artefacts on text.'],['How do I add the OG image to my website?','Add this in your head tag: meta property og:image content https://yourdomain.com/og-image.png — replace the URL with your hosted image path.']],
  'pdf-lead-magnet':[['What is a PDF lead magnet?','A free downloadable resource — such as a checklist, guide or template — offered to visitors in exchange for their email address.'],['Can I add my branding to the PDF?','Yes — add your logo, set brand colours and choose fonts to match your visual identity before exporting.'],['What templates are available?','Checklists, step-by-step guides, resource lists, ebook layouts and case study templates.']],
  'brand-color-extract':[['Can I extract brand colours from a logo image?','Yes — upload your logo and the tool identifies the most prominent colours used, filtering out common background colours like white and light grey.'],['How many colours are extracted?','Up to 6 brand colours, each shown with HEX, RGB and HSL values.'],['Can I use these colours immediately in design tools?','Yes — copy any colour value and paste it directly into Figma, Canva, Adobe XD or any other design application.']],
  'word-counter':[['Does the word count update in real time?','Yes — counts update instantly as you type or paste text, with no need to click a button.'],['What counts are shown besides words?','Characters with spaces, characters without spaces, sentences, paragraphs and an estimated reading time.'],['Is there a text length limit?','No — the counter handles documents of any length.']],
  'password-generator':[['How are the passwords generated?','Using your browser built-in cryptographic random number generator (window.crypto.getRandomValues), not a predictable algorithm. This makes them genuinely random.'],['Are generated passwords stored or sent anywhere?','No — everything happens locally in your browser. Generated passwords are never transmitted to any server.'],['How long should my password be?','At least 16 characters for standard accounts, 20 or more for high-security accounts such as email, banking or password managers.']],
  'css-gradient-gen':[['What gradient types can I create?','Linear, radial and conic gradients with unlimited colour stops, full angle control and gradient repeat options.'],['Does it include browser vendor prefixes?','Yes — the output includes -webkit- prefixes to ensure compatibility with older browsers alongside the standard CSS property.'],['Can I copy the CSS with one click?','Yes — a Copy button copies the complete CSS property value, ready to paste into your stylesheet.']],
  'base64-encoder':[['What can I encode with Base64?','Text strings, HTML, JavaScript, CSS and binary files such as images and PDFs. Base64-encoded images can be embedded directly in HTML or CSS without a separate file request.'],['Why is Base64 used?','It encodes binary data as ASCII text, making it safe to include inside JSON, HTML attributes, XML documents and email messages.'],['Does encoding increase file size?','Yes — Base64 encoding increases size by approximately 33%. It is a trade-off: convenience of inline embedding at the cost of size.']],
  'json-formatter':[['What does the JSON Formatter and Validator do?','It validates your JSON for syntax errors, formats it with proper indentation for readability, and provides a minify option to strip whitespace for production use.'],['Does it show which line has a JSON error?','Yes — the validator identifies the line and column of the syntax error and highlights the issue.'],['Can it handle nested or deeply structured JSON?','Yes — there is no nesting depth limit. Large or deeply nested JSON may take a moment to format on slower devices.']],
  'meta-tag-gen':[['Which meta tags does it generate?','Title, meta description, Open Graph (og:title, og:description, og:image, og:url, og:type), Twitter Card and robots meta tags — all as a ready-to-copy HTML snippet.'],['How long should a meta title be?','50 to 60 characters. Google truncates titles longer than approximately 600 pixels wide, which corresponds to around 60 characters in a standard font.'],['How long should a meta description be?','120 to 160 characters. Google may show longer text but typically truncates around 160 characters in search results.']],
  'hashtag-gen':[['How many hashtags should I use on Instagram?','Instagram recommends 3 to 5 highly relevant hashtags for best reach. The old practice of using 30 generic hashtags is no longer effective.'],['Does the generator check hashtag popularity?','The output includes a mix of high-reach, medium-reach and niche hashtags to balance discoverability with relevance to your specific audience.'],['Should I use the same hashtags on every post?','Rotating your hashtag sets is recommended. Repeating identical hashtags on every post can be interpreted as spam behaviour by platforms.']],
  'lorem-ipsum':[['What is Lorem Ipsum text for?','Lorem Ipsum is placeholder text used in design and typesetting to show what a layout looks like with realistic-length content, without distracting readers with real words.'],['Can I generate paragraphs, sentences or words?','Yes — choose from paragraphs, sentences or individual words, and set the quantity you need.'],['Is Lorem Ipsum based on real Latin?','Yes — it derives from a passage in Cicero De Finibus Bonorum et Malorum written in 45 BC, scrambled to be non-readable.']],
  'color-converter':[['What colour formats does it convert between?','HEX, RGB, RGBA, HSL, HSLA and HSB/HSV. Enter a value in any format and all other formats update instantly.'],['Can I enter a CSS named colour like tomato?','Yes — type any valid CSS named colour and get its HEX, RGB and HSL equivalents immediately.'],['Why do colours look different on screen vs print?','Screens use RGB (additive, light-based) colour; print uses CMYK (subtractive, ink-based) colour. The same HEX value produces a visually different colour on paper.']],
  'color-contrast-checker':[["How is the contrast ratio calculated?", "With the WCAG formula. Each colour’s red, green and blue values are converted to linear light, combined into relative luminance (0.2126 R + 0.7152 G + 0.0722 B), and the ratio is (L1 + 0.05) / (L2 + 0.05), where L1 is the lighter colour. It runs from 1:1 for identical colours to 21:1 for black on white."], ["What contrast do I need for WCAG AA and AAA?", "AA (success criterion 1.4.3) needs 4.5:1 for normal text and 3:1 for large text. AAA (1.4.6) needs 7:1 for normal text and 4.5:1 for large text. Buttons, form field borders, focus indicators, icons and chart elements need 3:1 under non-text contrast (1.4.11, WCAG 2.1)."], ["What counts as large text?", "At least 18pt (24px) in a regular weight, or 14pt (about 18.7px) in bold. Everything smaller is normal text."], ["Why does 4.49:1 fail when it is almost 4.5:1?", "WCAG thresholds are exact, so the ratio is not rounded up. The checker compares the unrounded ratio and truncates the number it shows, so it never displays 4.50 for a pair that fails."], ["How do the colour suggestions work?", "Each suggestion keeps the hue and as much of the colourfulness as possible and changes only the perceived lightness (OKLCH), stopping at the first colour that reaches 4.5:1 or 7:1. Every suggestion is rounded to a real HEX colour and its ratio measured again before it is shown."], ["Can I check a transparent text colour?", "Yes. Give the foreground an opacity, for example rgba(0, 0, 0, 0.6) or an eight-digit HEX code, and it is checked as the colour it shows over the background. The background must be opaque."], ["Does a passing result make my website accessible?", "No. A passing pair only shows that these two colours have enough contrast for the use you check. Compliance depends on every criterion on every page, and contrast requirements depend on how the colours are actually used."], ["Are my colours sent anywhere?", "No. All calculations run in your browser."]],
  
  'base64-encoder':[['What can I encode with Base64?','Text strings, HTML, JavaScript, CSS and binary files such as images and PDFs. Base64-encoded images can be embedded directly in HTML or CSS.'],['Why is Base64 used?','It encodes binary data as ASCII text, making it safe to include inside JSON, HTML attributes, XML documents and email messages.'],['Does encoding increase file size?','Yes - Base64 encoding increases size by approximately 33%. It is a trade-off: inline convenience at the cost of larger file size.']],'url-encoder':[['What is URL encoding?','URL encoding converts characters that are not safe in URLs into a percent-encoded format. For example, a space becomes %20 and an ampersand becomes %26.'],['When should I use URL encoding?','When building query strings, passing URLs inside other URLs, constructing API requests, or sending any special characters in URL parameters.'],['What is the difference between encode and decode?','Encoding converts readable text into URL-safe format. Decoding reverses this — converting percent-encoded sequences back into readable characters.']],
  'word-to-pdf':[['Can I convert any Word document?','Yes — .docx files are supported. The tool uses mammoth.js to extract the document content and convert it to HTML, then your browser\'s print-to-PDF function creates the PDF.'],['Will the formatting be preserved?','Basic formatting including headings, bold, italic, lists, and tables is preserved. Complex formatting like multi-column layouts and custom fonts may not carry through exactly.'],['Is my document uploaded anywhere?','No. Everything happens in your browser using the mammoth.js library. Your document never leaves your device.']],
  'markdown-to-html':[['Which Markdown syntax is supported?','CommonMark specification — headings, bold, italic, links, images, lists, code blocks, blockquotes, and tables are all supported.'],['Can I download the converted HTML?','Yes — the Download .html button wraps the output in a complete HTML document and downloads it as a .html file.'],['Does it update in real time?','Yes — the preview and HTML output update as you type in the Markdown input panel.']],
  'text-diff':[['How does the diff algorithm work?','It compares the texts line by line with the Myers algorithm (the one git uses by default), then compares word by word inside each changed block.'],['Can I diff large documents?','Yes. Long texts that are mostly the same compare quickly. If two blocks have very little in common, they are shown as fully removed and fully added.'],['Does it show character-level or word-level differences?','Word-level differences. Whitespace between words is preserved so the output is readable.']],
  'regex-tester':[['What regex syntax does this tool use?','JavaScript\'s built-in RegExp engine, which follows ECMAScript standards. Most standard regex syntax (character classes, quantifiers, groups, lookaheads) is supported.'],['What do the g, i, and m flags do?','g (global) finds all matches not just the first. i makes the pattern case-insensitive. m makes ^ and $ match the start and end of each line rather than the whole string.'],['Can I test capture groups?','Yes — the first match\'s capture groups ($1, $2, etc.) are displayed below the test string.']],
  'slug-generator':[['What characters are removed from the slug?','All characters except a-z, 0-9, hyphens, and underscores are removed. Accented characters (é, ñ, ü) are converted to their ASCII equivalents before removal.'],['Can I choose underscores instead of hyphens?','Yes — toggle between hyphen-separated and underscore_separated output using the buttons above the result.'],['What is a URL slug used for?','A slug is the URL-safe version of a page title used in website addresses. For example \'How to Create a QR Code\' becomes how-to-create-a-qr-code.']],
  'text-case-converter':[['What case formats are supported?','UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case, kebab-case, and PascalCase.'],['What is the difference between camelCase and PascalCase?','camelCase starts with a lowercase letter (myVariableName). PascalCase starts with an uppercase letter (MyVariableName). Both are commonly used in programming.'],['Can I chain conversions?','Yes — use the \'Use as input\' button to swap the output back to the input field, then apply another case conversion.']],
  'timestamp-converter':[['What is a UNIX timestamp?','A UNIX timestamp is the number of seconds that have elapsed since January 1, 1970, at 00:00:00 UTC. It is the standard way computers represent moments in time.'],['Why does the tool auto-detect seconds vs milliseconds?','JavaScript uses milliseconds, most backend systems use seconds. If the input is 13 digits or more it is treated as milliseconds and divided by 1000 automatically.'],['Can I convert a specific date to a UNIX timestamp?','Yes — use the Human to Unix section to pick any date and time and get the corresponding UNIX timestamp in both seconds and milliseconds.']],
};             /* slug -> [[q,a],...] optional */
/* metadata for all 38 tools */
const TOOLS=[
 ['image-compressor','Image Compressor','image','Compress JPG, PNG and WebP images online. Smart mode finds the lowest quality that still looks the same; PNGs shrink up to 80%. Batch, ZIP, no upload.',['JPG','PNG','WebP','Batch','Smart']],
 ['compress-image-to-exact-kb','Compress Image to Exact KB','image','Compress a JPG, PNG or WebP image to a target size such as 20, 50 or 100 KB. Free and private: it runs in your browser and shows the real file size.',['JPG','PNG','WEBP']],
 ['image-resizer','Image Resizer','image','Resize images by pixels, percent, longest side or print size. Fit, crop or pad to exact sizes, presets, sharp Lanczos quality. Batch + ZIP, no upload.',['JPG','PNG','WebP','Batch','Print size']],
 ['image-cropper','Image Cropper','image','Crop images online to any ratio, exact pixel size or social media preset. Rotate, straighten, crop to a circle and save as JPG, PNG or WebP. No upload.',['JPG','PNG','WebP','Circle Crop']],
 ['exam-photo-signature-resizer','Exam Photo and Signature Resizer','image','Resize your photo and signature for IBPS, SSC, UPSC, NEET, JEE, CUET and UGC-NET forms. The right pixels and KB, checked for you. Free, no upload.',['JPG','PNG','WEBP']],
 ['passport-photo-maker','Passport Photo Maker','image','Make passport and ID photos for India, the US, UK, Canada, Australia, Schengen and more. Crop, change the background, print sheets. Free, no upload.',['ID Photo','Print Sheet','Privacy Safe']],
 ['image-converter','Universal Image Converter','image','Convert JPG, PNG, WebP, AVIF, HEIC, GIF and BMP images to JPG, PNG, WebP or AVIF. Convert many at once, download as ZIP. Free and private, no upload.',['JPG','PNG','WEBP','AVIF','HEIC']],
 ['jpg-to-png','JPG to PNG Converter','image','Convert JPG to PNG online for free. Preserve transparency and get lossless quality — instant conversion, no uploads.',['JPG→PNG']],
 ['png-to-jpg','PNG to JPG Converter','image','Convert PNG to JPG online to reduce file size for web and email. Adjust quality level before downloading.',['PNG→JPG']],
 ['jpg-to-webp','JPG to WebP Converter','image','Convert JPG to WebP online — get files 25–35% smaller than JPG with the same visual quality. Works in all modern browsers.',['JPG→WEBP']],
 ['webp-to-jpg','WebP to JPG Converter','image','Convert WebP images to JPG online for compatibility with older software, email clients and social media platforms.',['WEBP→JPG']],
 ['png-to-webp','PNG to WebP Converter','image','Convert PNG to WebP online and save up to 26% file size. Keeps transparency. Ideal for web performance and Core Web Vitals.',['PNG→WEBP']],
 ['webp-to-png','WebP to PNG Converter','image','Convert WebP to PNG for full compatibility with all image editors, design tools and platforms that do not yet support WebP.',['WEBP→PNG']],
 ['png-to-svg','PNG to SVG Converter','image','Convert PNG logos, icons and simple graphics into clean, editable SVG vectors with intelligent tracing — free and fully in-browser.',['PNG→SVG']],
 ['svg-to-jpg','SVG to JPG Converter','image','Convert SVG to JPG or PNG online. Choose the output size, JPG quality, or PNG to keep transparency.',['SVG→JPG']],
 ['image-to-pdf','Image to PDF Converter','image','Convert JPG or PNG images to a PDF document online. Combine multiple images into one PDF in seconds — no software needed.',['IMG→PDF']],
 ['watermark-image','Watermark Image Tool','image','Add a text or image watermark to photos online. Adjust opacity, size and position. Protect your images before sharing.',['JPG','PNG']],
 ['exif-remover','EXIF Data Remover','image','Remove EXIF metadata from photos to protect your privacy. Strips GPS location, camera model and timestamps from JPG files.',['JPG']],
 ['qr-code-generator','QR Code Generator','image','Generate a free QR code for any URL, text, email or phone number. Download as high-resolution PNG — no sign-up required.',['PNG']],
 ['pdf-merger','PDF Merger','pdf','Merge multiple PDF files into one online for free. Drag to reorder pages before combining — no uploads, no sign-up.',['PDF']],
 ['pdf-splitter','PDF Splitter','pdf','Split a PDF into separate pages or extract a specific page range online. Download as individual PDFs instantly.',['PDF']],
 ['pdf-compressor','PDF Compressor','pdf','Compress PDF file size online for free. Reduce large PDFs for email attachments and web uploads — all in your browser.',['PDF']],
 ['pdf-to-jpg','PDF to JPG Converter','pdf','Convert PDF pages to JPG images online. Extract every page as a high-quality image — free, fast and private.',['PDF→JPG']],
 ['pdf-to-excel','PDF to Excel Converter','pdf','Convert PDF tables to Excel (.xlsx) online. Reconstructs rows and columns from real text positions, with OCR for scanned pages — free, private, no upload.',['PDF→XLSX']],
 ['jpg-to-pdf','JPG to PDF Converter','pdf','Convert JPG images to PDF online in seconds. Combine multiple JPGs into one PDF or convert individually.',['JPG→PDF']],
 ['png-to-pdf','PNG to PDF Converter','pdf','Convert PNG images to PDF online. Preserves transparency as white background. Merge multiple PNGs into one document.',['PNG→PDF']],
 ['pdf-to-text','PDF to Text Converter','pdf','Extract text from a PDF file online. Convert PDF to plain TXT for editing, copying or analysis — no software needed.',['PDF→TXT']],
 ['edit-pdf','Edit PDF Online','pdf','Edit PDF text, add text boxes and images, then download the edited PDF. Free, and it runs in your browser, so your document is never uploaded.',['PDF','EDIT']],
 ['invoice-generator','Invoice Generator','pdf','Create professional invoices with GST, tax, discounts and your logo, then download a real PDF. Free, no sign-up, and nothing is uploaded.',['PDF','GST']],
 ['sign-pdf','Sign PDF Online','pdf','Sign a PDF free: draw, type or upload your signature and place it on any page. It runs in your browser, so your document is never uploaded.',['PDF','SIGN']],
 ['add-page-numbers-watermark-pdf','Add Page Numbers & Watermark to PDF','pdf','Add page numbers and a text or image watermark to a PDF, with a live preview of the real result. Free, and it runs in your browser: no upload.',['PDF']],
 ['pdf-to-word','PDF to Word Converter','pdf','Convert PDF to an editable Word document (.docx): text, headings, tables, images and layout, with OCR for scans. Free, runs in your browser: no upload.',['PDF→DOCX']],
 ['pdf-password-protect','PDF Password Protector','pdf','Add password protection to a PDF online. Encrypt your PDF before sharing to prevent unauthorised access.',['PDF']],
 ['pdf-unlock','PDF Unlock Tool','pdf','Remove the password from a PDF you own. Creates an unlocked copy that opens and prints without a password.',['PDF']],
 ['pdf-page-rotator','PDF Page Rotator','pdf','Rotate PDF pages online — rotate individual pages or the entire document 90° or 180°. Download the corrected PDF.',['PDF']],
 ['pdf-page-remover','PDF Page Remover','pdf','Delete specific pages from a PDF online. Enter page numbers or ranges and download the PDF with those pages removed.',['PDF']],
 ['pdf-organizer','PDF Organizer','pdf','Reorder PDF pages online with drag-and-drop thumbnail view. Rearrange, rotate and preview before downloading.',['PDF']],
 ['scan-to-pdf','Scan to PDF Tool','pdf','Scan documents to PDF using your device camera. Capture multiple pages and merge them into a single PDF file.',['IMG→PDF']],
 ['images-to-pdf','Multiple Images to PDF','pdf','Convert multiple images to a single PDF online. Drag in JPG, PNG or WebP files, reorder them and download.',['IMG→PDF']],
 ['pdf-reader','PDF Reader Web App','pdf','Read and view PDF files online without downloading software. Navigate pages and zoom in — all in your browser.',['PDF']],
 ['txt-to-pdf','TXT to PDF Converter','converter','Convert plain text files to PDF online. Paste text or upload a .txt file and download a formatted PDF document.',['TXT→PDF']],
 ['html-to-pdf','HTML to PDF Converter','converter','Convert HTML to PDF online. Paste HTML code and generate a PDF document — useful for web page archiving.',['HTML→PDF']],
 ['gif-maker','GIF Maker','converter','Create animated GIFs from multiple images online. Set frame duration and loop settings — free GIF creator in your browser.',['IMG→GIF']],
 ['gif-to-webp','GIF to WebP Converter','converter','Convert a GIF to a smaller WebP image online. Animated GIFs are converted from their first frame; to shrink an animation, use the GIF Compressor.',['GIF→WEBP']],
 ['webp-to-gif','WebP to GIF Converter','converter','Convert a WebP image to GIF for older browsers, email clients and apps. Animated WebP files are converted from their first frame.',['WEBP→GIF']],
 ['gif-compressor','GIF Compressor','converter','Compress animated GIFs online for free. Reduce file size while preserving animation \u2014 browser-based, privacy-first, no uploads.',['GIF Compress']],
 ['video-compressor','Video Compressor','converter','Compress videos online for free. Shrink MP4, MOV and WebM files to a target size for WhatsApp, email or uploads \u2014 encoded on your device, no upload, no watermark.',['MP4','MOV','WEBM']],
 ['color-picker','Color Picker from Image','converter','Pick and identify any color from an uploaded image. Get HEX, RGB and HSL values — free online eyedropper tool.',['HEX','RGB']],
 ['image-collage','Image Collage Maker','converter','Create a photo collage online from multiple images. Choose grid layout, gaps and background color — download as PNG.',['JPG','PNG']],
 ['favicon-generator','Favicon Generator','converter','Generate favicons for your website from any image. Creates all required sizes (16x16 to 512x512) — free, instant.',['ICO','PNG']],
 ['social-image-resizer','Social Media Image Resizer','marketing','Resize images for Instagram, Facebook, Twitter, LinkedIn, YouTube and 8 more platforms. Exact pixel dimensions, drag-to-crop.',['RESIZE','SOCIAL','CANVAS']],
 ['color-palette-gen','Color Palette Generator','marketing','Extract a color palette from any image or generate harmonious color schemes (complementary, triadic, analogous) from a base color.',['PALETTE','HEX','CSS']],
 ['ad-copy-gen','Ad Copy Generator','marketing','Generate ad headlines, body copy and CTAs for Facebook, Google and Instagram ads. Template-based, no AI subscription needed.',['ADS','COPY','HEADLINES']],
 ['cta-button-gen','CTA Button Generator','marketing','Design CTA buttons with live preview. Adjust color, radius, size and padding — copy the CSS or download as PNG.',['CTA','BUTTON','CSS']],
 ['utm-builder','UTM Link Builder','marketing','Build UTM campaign URLs for Google Analytics 4. Track source, medium, campaign and content. Also decodes existing UTM links.',['UTM','GA4','TRACKING']],
 ['og-image-gen','Open Graph Image Generator','marketing','Create Open Graph images (1200x630) for social media link previews. Add title, brand colors and logo — download as PNG.',['OG','1200x630','SOCIAL']],
 ['pdf-lead-magnet','PDF Lead Magnet Creator','marketing','Create professional PDF lead magnets — checklists, guides and cheatsheets — to grow your email list. Download instantly.',['PDF','CHECKLIST','LEAD']],
 ['brand-color-extract','Brand Color Extractor','marketing','Extract brand colors from any logo or image. Get HEX, RGB and HSL values plus ready-to-paste CSS custom properties.',['BRAND','HEX','EXTRACT']],
 ['word-counter','Word & Character Counter','developer','Count words, characters, sentences and reading time. Essential for bloggers, copywriters and SEO content creators.',['WORDS','CHARS','SEO']],
 ['password-generator','Secure Password Generator','developer','Generate strong random passwords with custom length, uppercase, numbers and symbols. Uses cryptographic randomness.',['PASSWORD','SECURE','RANDOM']],
 ['css-gradient-gen','CSS Gradient Generator','developer','Create beautiful CSS linear and radial gradients with a live visual picker. Copy the ready-to-use CSS code.',['CSS','GRADIENT','DESIGN']],
 ['base64-encoder','Base64 Encoder & Decoder','developer','Encode text to Base64 and decode Base64 strings back to plain text. Essential for web developers and API work.',['BASE64','ENCODE','DECODE']],
 ['json-formatter','JSON Formatter & Validator','developer','Format, beautify and validate JSON data online. Minify JSON and highlight syntax errors with clear messages.',['JSON','FORMAT','VALIDATE']],
 ['meta-tag-gen','Meta Tag Generator','developer','Generate SEO title tags, meta descriptions and Open Graph tags for any web page. Copy-ready HTML output.',['SEO','META','HTML']],
 ['hashtag-gen','Hashtag Generator','developer','Generate targeted hashtags for Instagram, Twitter and LinkedIn from design, marketing, business and tech categories.',['HASHTAG','SOCIAL','SEO']],
 ['lorem-ipsum','Lorem Ipsum Generator','developer','Generate placeholder text in paragraphs, sentences or words. Start with classic Lorem ipsum or use random text.',['LOREM','PLACEHOLDER','TEXT']],
 ['color-converter','Color Code Converter','developer','Convert between HEX, RGB and HSL color formats instantly. Click any result to copy to clipboard.',['HEX','RGB','HSL']],
 ['color-contrast-checker','Color Contrast Checker','developer','Check the WCAG contrast ratio of text and background colours. AA and AAA pass or fail, live preview and accessible colour suggestions.',['WCAG','AA','AAA']],
 ['url-encoder','URL Encoder & Decoder','developer','Encode special characters in URLs for safe transmission. Decode URL-encoded strings back to readable text.',['URL','ENCODE','DECODE']],

  /* ── New tools batch 2 ── */
  ['word-to-pdf','Word to PDF Converter','converter','Convert Word (.docx) documents to PDF directly in your browser. No upload — files stay on your device.',['DOCX','PDF','CONVERT']],
  ['json-csv-excel-converter','JSON ↔ CSV / Excel Converter','converter','Convert JSON to CSV or Excel, CSV to JSON or Excel, and Excel to JSON or CSV. Nested JSON, multiple sheets, preview and search. Free, no upload.',['JSON','CSV','XLSX']],
  ['markdown-to-html','Markdown to HTML Converter','converter','Convert Markdown text to clean HTML instantly. Preview the output and copy the generated HTML code.',['MARKDOWN','HTML','PREVIEW']],
  ['text-diff','Text Diff Checker','developer','Compare two texts and highlight every addition, deletion and change between them.',['DIFF','COMPARE','TEXT']],
  ['regex-tester','Regex Tester','developer','Test regular expressions against any string. See matches highlighted in real time with capture group details.',['REGEX','PATTERN','TEST']],
  ['slug-generator','Slug Generator','developer','Convert any text into a clean, SEO-friendly URL slug. Removes special characters and formats with hyphens.',['SLUG','URL','SEO']],
  ['text-case-converter','Text Case Converter','developer','Convert text between UPPERCASE, lowercase, Title Case, Sentence case, camelCase, snake_case and kebab-case.',['CASE','FORMAT','TEXT']],
  ['timestamp-converter','Timestamp Converter','developer','Convert UNIX timestamps to human-readable dates and back. Show current timestamp in seconds and milliseconds.',['UNIX','DATE','TIME']],
  ['ai-object-remover','AI Object Remover','image','Remove unwanted objects, people, text, wires and watermarks from photos. Paint over anything and the background rebuilds itself — free, in your browser.',['Content-Aware Fill','Brush & Rectangle','Privacy Safe']],
  ['ai-photo-enhancer','AI Photo Enhancer','image','Enhance photos automatically: fix exposure, color, noise and sharpness with intelligent auto-analysis in your browser. Presets for portraits, night shots, documents and old photos.',['Auto-Fix','Presets','Privacy Safe']],
  ['ai-image-upscaler','AI Image Upscaler','image','Upscale images 2x or 4x with AI directly in your browser. Enlarge photos, art and product shots with sharp edges and preserved detail — no upload, free.',['AI-Powered','2x / 4x','Privacy Safe']],
 ['background-remover','Background Remover','image','Remove backgrounds from images automatically using AI. Works on people, products, logos and objects. Downloads as transparent PNG.',['AI-Powered','Transparent PNG','Privacy Safe']],
  ['ocr-image-to-text','OCR Image to Text','image','Extract text from any image — screenshots, scanned documents or photos of signs. Powered by Tesseract.js in your browser.',['Multi-Language','Copy & Download','Privacy Safe']],
  ['heic-to-jpg','HEIC to JPG Converter','image','Convert iPhone HEIC and HEIF photos to JPG or PNG online. Batch convert multiple files at once — no upload, no server, all in your browser.',['Batch','JPG & PNG','iPhone Photos']]
];

/* ── Search: moved here from app.js ──────────────────────────
   matchTools() (and its helpers) is called from features.js's nav
   search on EVERY page \u2014 homepage, tool pages, and now every
   static page \u2014 but only data.js loads everywhere search does.
   app.js is homepage-only. Keeping this in app.js meant the nav
   search on all 66 tool pages threw "matchTools is not defined"
   the instant anyone typed into it \u2014 a real bug, not moved
   here for tidiness. One definition, used by every page. */
var EXT_SYNONYMS={jpeg:'jpg',jpg:'jpeg',yml:'yaml',yaml:'yml',htm:'html',
  cleanup:'remove',
  'remove object':'object',
  'remove objects':'object',
  restore:'old photo',
  quality:'enhance',
  spreadsheet:'excel'};
function normalizeSearchTerm(raw){
  var t=raw.toLowerCase().trim();
  if(t.charAt(0)==='.')t=t.slice(1);
  return t;
}

/* escapeHtml \u2014 minimal, used before wrapping any user-typed
   substring in <mark> so a search term can never inject HTML. */
function escapeHtml(s){
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

/* highlightMatch \u2014 wraps the first case-insensitive occurrence
   of `term` inside `text` in <mark>, HTML-escaping everything
   else. Falls back to plain escaped text if no match is found
   (e.g. the match came from the description/category, not the
   visible name). */
function highlightMatch(text,term){
  if(!term)return escapeHtml(text);
  var idx=text.toLowerCase().indexOf(term.toLowerCase());
  if(idx<0)return escapeHtml(text);
  return escapeHtml(text.slice(0,idx))+'<mark>'+escapeHtml(text.slice(idx,idx+term.length))+'</mark>'+escapeHtml(text.slice(idx+term.length));
}

/* matchTools \u2014 the shared ranking/matching logic. Checks name,
   description, category label AND slug (slugs like "jpg-to-png"
   catch extension searches that the display name alone might
   miss), plus a small extension-synonym pass. Name matches are
   ranked before description/category-only matches. */
function matchTools(rawTerm,limit){
  var t=normalizeSearchTerm(rawTerm);
  if(!t)return [];
  var syn=EXT_SYNONYMS[t];
  function hit(x){
    var name=x[1].toLowerCase(),desc=x[3].toLowerCase(),cat=CAT[x[2]].toLowerCase(),slug=x[0].toLowerCase();
    var terms=syn?[t,syn]:[t];
    return terms.some(function(term){
      return name.indexOf(term)>-1||slug.indexOf(term)>-1||desc.indexOf(term)>-1||cat.indexOf(term)>-1;
    });
  }
  function nameHit(x){
    var name=x[1].toLowerCase(),slug=x[0].toLowerCase();
    var terms=syn?[t,syn]:[t];
    return terms.some(function(term){ return name.indexOf(term)>-1||slug.indexOf(term)>-1; });
  }
  var all=TOOLS.filter(hit);
  all.sort(function(a,b){
    var an=nameHit(a)?0:1, bn=nameHit(b)?0:1;
    return an-bn;
  });
  return all.slice(0,limit||8);
}

const bySlug=s=>TOOLS.find(t=>t[0]===s);

/* ---------- home grid ---------- */
let activeCat='all',term='';
const tabsEl=$('#tabs'),gridEl=$('#grid');

AI_SUMMARY['ai-object-remover']='Removes objects via brush/rectangle mask + content-aware fill on-device (multiscale diffusion reconstruction + patch-based texture synthesis). Optional cloud tier for LaMa/diffusion inpainting. Input: JPG/PNG/WebP/AVIF ≤16MP. Output: PNG/JPG/WEBP.';
AI_SUMMARY['ai-photo-enhancer']='Enhances photos via on-device auto-analysis (histogram, white balance, noise, sharpness) driving a correction pipeline: tone, color, edge-safe denoise, clarity, gated sharpening. Optional cloud engine adds neural face restoration. Input: JPG/PNG/WebP/AVIF. Output: PNG/JPG/WEBP.';
AI_SUMMARY['ai-image-upscaler']='Upscales images 2x/4x using an ESRGAN super-resolution model in the browser (UpscalerJS + TF.js from CDN), with an automatic high-quality resampling fallback. Input: JPG/PNG/WebP/AVIF. Output: PNG/JPG/WEBP. No upload.';
AI_SUMMARY['background-remover']='Removes image backgrounds using AI (ONNX WASM). Input: JPG/PNG/WebP. Output: transparent PNG. Model runs entirely in the browser — no file upload.';
AI_SUMMARY['ocr-image-to-text']='Extracts text from images using Tesseract.js OCR. Supports English, Hindi, French, German, Spanish, Japanese, Chinese, Arabic. Output: plain text.';
AI_SUMMARY['heic-to-jpg']='Converts iPhone HEIC/HEIF photos to JPG or PNG using heic2any. Batch processing supported. No upload required — runs in browser.';
FAQ['background-remover']=[["How long does background removal take?", "AI mode downloads the neural model once \u2014 about 100 MB, cached by your browser \u2014 so the first run can take several minutes on a slow connection. After that, removals often take 10 to 30 seconds, depending on your device. Solid mode is instant and needs no download at all."], ["What image types work best?", "AI mode handles people, products, animals and complex scenes \u2014 including hair and soft edges. For logos or product shots on a flat colour, Solid mode is instant and gives razor-sharp edges. Extremely busy scenes where subject and background share fine detail can still challenge any remover."], ["Is my photo sent to a server?", "No. Your photo is processed entirely in your browser using WebAssembly \u2014 it never uploads anywhere. The AI model file itself is downloaded to your device from a CDN once (like any script or font a website loads), then cached. Your image never travels in the other direction."]];
FAQ['ocr-image-to-text']=[["What languages are supported?", "English, Hindi, French, German, Spanish, Japanese, Chinese Simplified, and Arabic. Select the language before processing for best accuracy. Multi-language documents should use the primary language of the text."], ["What image quality do I need for good results?", "Images should be at least 300 DPI with clear, high-contrast text. Blurry, low-light or heavily compressed images reduce accuracy. Printed text is recognised more accurately than handwriting."], ["Can it read handwritten text?", "The tool can recognise clear, neat handwriting in some cases, but accuracy is lower than for printed text. For best handwriting results, use a high-resolution scan with good lighting."]];
FAQ['heic-to-jpg']=[["Why are my iPhone photos in HEIC format?", "Apple introduced HEIC (High Efficiency Image Container) in iOS 11 as the default camera format. HEIC files are typically 50% smaller than JPG at the same quality. However, many apps and platforms still don't support HEIC, making conversion necessary."], ["Should I choose JPG or PNG output?", "Choose JPG for smaller file sizes \u2014 ideal for sharing, social media, and general use. Choose PNG if you need lossless quality (no compression artifacts), for example when converting product photos or images you will edit further."], ["Can I convert multiple HEIC files at once?", "Yes \u2014 the tool supports batch conversion. Drop multiple HEIC files at once and they are all converted and available for individual download."]];
FAQ['word-to-pdf']=[
  ["Is this a real PDF, or does it just open the print dialog?","A real PDF, generated programmatically in your browser and downloaded automatically \u2014 there is no print dialog anywhere in this tool. The document is rendered using the same fonts, headings, bold/italic, lists, tables and spacing as the original, then written into an actual PDF file page by page."],
  ["Will the text be selectable/searchable in the PDF?","Not currently \u2014 each page is rendered as a high-quality image and embedded in the PDF, which preserves visual formatting very faithfully but means the text isn't selectable or searchable, and the file is somewhat larger than a text-based PDF. This trade-off exists because faithfully reproducing arbitrary real-world Word formatting (custom fonts, complex tables, mixed layouts) is far more reliable by rendering exactly what the browser displays than by hand-reconstructing every element as native PDF text."],
  ["How are page breaks decided?","The tool measures every paragraph, heading, list item and table row before generating the PDF, and only breaks a page at one of those boundaries \u2014 never through the middle of a paragraph or table row. It does not yet read explicit \u201cinsert page break\u201d marks from the original Word document; very long single elements (e.g. one huge image) may still span awkwardly if no natural break exists nearby."],
  ["What if my document uses custom named styles?","Standard styles (Heading 1\u20134, Title, Subtitle, Quote, Strong, Emphasis) are mapped to matching PDF formatting. Highly customised or unusual Word template styles may render as plain paragraphs if Word uses non-standard style names."],
  ["Are my files uploaded anywhere?","No \u2014 reading the DOCX, converting it, and generating the PDF all happen locally in your browser. Nothing is sent to a server."]
];
FAQ['json-csv-excel-converter']=[
  ['Which conversions does it do?','All six: JSON to CSV, CSV to JSON, JSON to Excel, Excel to JSON, CSV to Excel and Excel to CSV. You can also change a CSV file’s delimiter or reformat JSON. Every output is really converted, not renamed.'],
  ['How is nested JSON turned into columns?','By default nested objects become dot columns, so {"address": {"city": "London"}} becomes a column named address.city, and arrays become numbered columns such as tags.0 and tags.1. You can keep objects or arrays as JSON text in one cell instead, join simple arrays into one cell, or give each item of an array of records its own row.'],
  ['Can I get nested JSON back from a CSV or Excel file?','Yes. With Rebuild nested objects ticked, dot columns such as address.city become nested objects again and numbered columns such as tags.0 become arrays. Cells that contain JSON text are turned back into objects and arrays as well.'],
  ['Does it handle commas, quotes and line breaks inside CSV values?','Yes. The CSV reader follows RFC 4180: values in double quotes may contain the delimiter, line breaks and doubled quotes. Comma, semicolon, tab and pipe delimiters are detected automatically, and you can choose one yourself.'],
  ['Which Excel files can I open?','.xlsx and .xlsm files, and older .xls files from Excel 97–2003. Every worksheet is listed, hidden ones included, and you can preview and convert one sheet or all of them. Password-protected workbooks cannot be opened.'],
  ['How are dates, numbers and empty cells handled?','Excel dates become ISO dates such as 2026-12-02, without time-zone shifts. Numbers stay numbers; text such as 007 or very long IDs stays text so nothing is lost. Empty cells become null, empty text or are left out of the JSON, as you choose.'],
  ['Is formatting kept when converting from or to Excel?','No. The converter carries cell values and the table structure. Colours, fonts, merged-cell layout, formulas, charts and images are not converted; formulas are exported as their last calculated values. Excel files it creates have real numbers and dates, column widths and a filter on the header row.'],
  ['Can I choose columns or rows to export?','Yes. Untick any column in the preview to leave it out. If you search, you can export only the matching rows, and the rows are exported in the order you sorted them.'],
  ['How large can my file be?','Up to 150 MB. The data is read and converted in a background worker, and the preview shows 100 rows per page, so the page stays responsive. Excel itself allows at most 1,048,576 rows per sheet.'],
  ['Is my data uploaded?','No. Files and pasted data are processed in your browser and never leave your device. Only the Excel reader library is downloaded from a public CDN when an Excel file is involved.']
];
FAQ['pdf-to-excel']=[
  ["How does the table extraction work?","The tool reads each text run's real position on the page from the PDF's own content stream, then groups runs into rows by shared vertical position and into columns by shared horizontal start position \u2014 the same technique used by well-known open-source PDF table tools. It works best when the text in each column starts at the same place. Numbers lined up on the right can land one column off, so check them. It does not detect tables via drawn ruling lines, so very unusual layouts may need manual cleanup afterward."],
  ["Does it preserve bold text and other formatting?","When you choose \"Preserve formatting,\" the tool detects bold and italic text directly from the PDF's own font information and recreates it in the spreadsheet, along with light cell borders. This depends on a formatting library loading successfully \u2014 if it doesn't (rare, but possible on an unreliable connection), the tool says so plainly in the conversion report and exports the data unstyled rather than silently claiming formatting that isn't actually there. Choose \"Data only\" if you don't need styling and want the fastest, simplest export."],
  ["Does it handle multiple tables on one page?","Yes \u2014 the tool looks for real gaps in the vertical spacing between rows to tell genuinely separate tables apart, rather than treating everything on a page as one table. Two unrelated tables on the same page are kept distinct instead of being merged into one misaligned grid."],
  ["Does it work on scanned PDFs?","Yes \u2014 pages with no selectable text are automatically run through on-device OCR (the same engine as the OCR Image to Text tool), then the same row/column reconstruction is applied to the recognized words. OCR accuracy depends on scan quality; low-resolution scans may extract less reliably."],
  ["Will dates convert correctly?","Dates are kept as readable text rather than converted to Excel's internal date format. Date text is genuinely ambiguous (03/04/2026 could mean different days in different countries) \u2014 guessing wrong would silently corrupt a date in your spreadsheet, so the tool preserves the text exactly as printed instead."],
  ["Can it open password-protected PDFs?","Yes \u2014 if a PDF needs a password to open, the tool will ask for it before processing. The password is only used locally to decrypt the file in your browser; it is never sent anywhere."],
  ["Does it preserve merged cells?","It approximates section-header-style merged rows (a single wide label spanning what would otherwise be several columns) as a real merged cell in the output. This is a best-effort heuristic, not exact PDF structural data, since PDFs don't expose table cell-merge information directly."],
  ["What output formats are available?","Excel (.xlsx) with formatting preserved, Excel (.xlsx) with data only for a simpler file, or plain CSV. All three come from the same table-reconstruction pass \u2014 the choice only affects how the result is packaged, not how tables are detected."],
  ["How does document type detection work?","It's rule-based structural analysis, not a trained AI model \u2014 the tool measures real signals (how short the page is, whether a large title dominates, whether column positions genuinely repeat across many rows) and reports a plain High/Medium/Low confidence with the actual reasons, rather than an invented precise percentage. It reliably tells short documents, table-structured documents, and long-form prose apart; it doesn't attempt to guess a specific document genre (invoice vs. price list vs. bank statement all share the same underlying grid structure)."],
  ["What's the difference between the reconstruction modes?","Smart Auto detects each page's structure and reconstructs it accordingly \u2014 recommended for most PDFs. Preserve Visual Layout always groups content into readable blocks instead of a grid, which suits business cards, resumes and other non-tabular documents. Editable Spreadsheet always uses the table-grid path, best when you plan to edit or run formulas on the result. Tables Only extracts exclusively what was classified as tabular content, skipping surrounding text. Text Only is a simple reading-order dump with no grid at all."],
  ["Can it embed logos or images into the spreadsheet?","Not currently \u2014 the underlying spreadsheet library the tool uses doesn't support writing images into cells. Images in the source PDF are skipped rather than silently dropped without mention; this is a real, known limitation, not an oversight."]
];
FAQ['ai-image-upscaler']=[
 ['How does the AI upscaling work?','The default engine runs an ESRGAN super-resolution model directly in your browser (downloaded once from a CDN, then cached). For large photos where full-resolution neural inference would take minutes, the tool downscales to a size the model can process quickly, runs genuine AI detail recovery on that, then resizes to your exact target dimensions \u2014 real neural enhancement either way, not skipped for being large. If your browser can\u2019t run the model at all, the tool falls back to a multi-pass reconstruction (noise cleanup, progressive resizing, local-contrast recovery, edge-aware sharpening) \u2014 real image science, clearly labeled as non-AI, never presented as the neural engine.'],
 ['Is my image uploaded anywhere?','No. Both engines process your image entirely on your device. The only network activity is downloading the AI model file itself \u2014 your image never leaves your browser.'],
 ['Does it preserve transparency?','Yes \u2014 PNG and WEBP output keep the alpha channel intact. JPG doesn\u2019t support transparency, so transparent areas are flattened onto white for that format only.'],
 ['What\u2019s the maximum image size?','Input is capped at 25 megapixels and output at 64 megapixels to keep processing stable in browser memory. For very large photos, use 2\u00d7 rather than 4\u00d7.'],
 ['Which formats are supported?','JPG, PNG and WEBP everywhere; AVIF works in browsers that can decode it natively (all recent Chrome, Edge and Firefox versions).']
];
FAQ['ai-photo-enhancer']=[["How does the enhancement work?","The tool analyzes your photo's histogram, color balance, noise and sharpness on your device, then applies targeted corrections: white balance, exposure, contrast, shadow/highlight recovery, vibrance, edge-safe noise reduction, clarity and gated sharpening \u2014 plus a baseline color and clarity lift even on photos that already measure well, since a statistically \"fine\" photo can still look flat next to nothing. It is honest image science running in your browser \u2014 and it always labels which engine produced your result."],["Is my photo uploaded anywhere?","No. The default engine processes everything on your device. An optional cloud engine for AI face restoration can be enabled by the site, and the tool will clearly say so whenever it is used."],["Does it enhance faces?","The Portrait preset includes a skin-tone-aware smoothing pass \u2014 pixels in a typical skin-tone color range get light blemish softening, while eyes, hair and everything else are left untouched (and get the tool's normal sharpening), which is the same colour-range technique used as a first pass in a lot of photo apps. This is a colour heuristic, not face detection \u2014 it can't specifically locate or sharpen an eye. Real facial reconstruction (Remini-class) needs a server GPU model, available via the optional cloud engine."],["Can I control how strong the enhancement is?","Yes \u2014 Subtle, Balanced, Strong or Maximum, applied on top of whichever preset is selected. Corrective adjustments (fixing an actually-too-dark exposure or a color cast) aren't scaled by this, only the stylistic ones (contrast, vibrance, clarity, sharpness) \u2014 so Subtle won't leave a genuinely underexposed photo still dark."],["Does it preserve transparency?","Yes \u2014 the alpha channel is never modified. PNG and WEBP keep transparency; JPG flattens onto white."],["What are the presets?","Auto applies corrections derived from the analysis of your specific photo. Portrait, Landscape, Night, Document, Product, Old Photo and Anime are tuned starting points \u2014 adjusting any slider switches to Custom."]];
FAQ['ai-object-remover']=[["How does the removal work?","You paint a mask over unwanted objects; the engine reconstructs the hidden background from the surrounding pixels using content-aware fill \u2014 multiscale reconstruction, edge detection that reconnects interrupted lines (fences, railings, horizons) through the removed area, patch-based texture matching, and an automatic refinement pass if the first fill looks too smooth for its surroundings. The same family of techniques behind Photoshop's original Content-Aware Fill. It runs entirely on your device and always labels which engine produced your result."],["What does it remove well?","Power lines, trash, text, logos, people and objects on textured or repeating backgrounds \u2014 sky, grass, walls, water, roads, sand. Very large removals across complex structure (a person covering detailed architecture) are harder for on-device reconstruction; an optional cloud AI inpainting engine can be enabled by the site for those cases, and the tool will say clearly when it's used."],["Can I remove multiple objects?","Yes \u2014 paint several areas and remove them in one pass, or use \u201cRemove more\u201d to keep cleaning up the result iteratively."],["Is my photo uploaded anywhere?","No \u2014 the default engine processes everything in your browser. Nothing leaves your device."],["Can I remove watermarks?","Only from images you own or have rights to edit. Removing watermarks from other people's work violates copyright \u2014 please respect creators."]];
FAQ['exif-remover']=[['How does it remove metadata?','Re-drawing the photo onto a fresh canvas discards EXIF data like GPS location and camera model, then re-exports a clean JPG.'],['Are my files uploaded?','No — it all happens in your browser.']];
FAQ['gif-to-webp']=[['Does it keep animation?','This converts the first frame to a still WebP image. Animated-WebP encoding isn\'t supported by browsers.'],['Are my files uploaded?','No — conversion is fully local.']];
FAQ['webp-to-gif']=[['Does it keep animation?','This converts a still WebP into a single-frame GIF. Decoding animated WebP frames is not supported by browsers.'],['Are my files uploaded?','No — conversion is fully local.']];
FAQ['compress-image-to-exact-kb']=[
  ['How do I compress an image to exactly 50 KB?','Drop in your image, press the 50 KB button and choose Compress Image. The tool tests many quality levels and, if it has to, smaller dimensions, and keeps the best version that is not larger than 50 KB. The result shows the actual size next to your target.'],
  ['Why is my file slightly smaller than the target?','Image quality moves in steps, so file sizes jump too. The tool picks the largest result that stays at or under your target, because upload forms normally reject anything over the limit. If you need the size to the byte, turn on “Match the target to the byte” in Compression settings.'],
  ['What does “Match the target to the byte” do?','It adds filler data that image programs ignore, so the file size equals your target. The picture does not change at all. It is off by default because it makes the file bigger without making it look better. With WebP, an odd number of bytes can leave a 1-byte difference.'],
  ['What if the target cannot be reached?','The tool tells you so, shows the smallest size it managed and suggests a realistic target. This mostly happens when you ask it to keep the dimensions, or to keep a photo as PNG.'],
  ['Will the dimensions of my image change?','Only if lowering quality is not enough, or if you set a longest side. Choose “Keep dimensions” to prevent resizing. The result always shows the original and new dimensions.'],
  ['Is 1 KB 1,024 or 1,000 bytes?','Most upload forms and Windows count 1,024 bytes, which is the default here. If your form counts 1,000 bytes, change it in Compression settings. The exact number of bytes is always shown.'],
  ['Does it keep transparency?','Yes, with WebP or PNG output. Automatic picks WebP or PNG for a transparent image, whichever keeps it larger. JPG cannot store transparency, so those areas are filled with a background colour you choose.'],
  ['Why is PNG harder to shrink?','PNG has no quality setting. The tool can only use fewer colours or smaller dimensions. That works well for logos and screenshots. Photos shrink much further as JPG or WebP.'],
  ['Is photo information such as location kept?','When the image is compressed again, hidden data such as location and camera details is removed. If your file is already under the target it is kept exactly as it is, including that data.']
];
FAQ['image-converter']=[
  ['Which formats can I convert from and to?','You can add JPG, PNG, WebP, AVIF, HEIC/HEIF, GIF and BMP images. You can convert them to JPG, PNG, WebP or AVIF.'],
  ['Can I convert HEIC photos from my iPhone to JPG?','Yes. Add your .heic or .heif files, choose JPG and press Convert. If your browser cannot read HEIC itself, a decoder is downloaded once and runs on your device. Your photos are not uploaded.'],
  ['Can it create HEIC files?','No. HEIC can only be read, not created, because there is no dependable HEIC encoder that runs in a browser. AVIF is the closest alternative: it is based on similar technology, makes small files and opens in every current browser.'],
  ['How many images can I convert at once?','Up to 100 images of up to 80 MB each. When they are done you can download them one by one or all together as a ZIP file.'],
  ['Will transparent backgrounds be kept?','Yes in PNG, WebP and AVIF. JPG cannot store transparency, so see-through areas are filled with a background colour you choose.'],
  ['What quality should I choose?','The starting values suit most photos: 90% for JPG, 85% for WebP and 60% for AVIF. The scales are not comparable, so AVIF at 60% can look as good as JPG at 90%. PNG is lossless and has no quality setting.'],
  ['Why is my converted file larger than the original?','This happens when you convert a compressed photo to PNG, which stores every pixel without loss, or re-save it at a higher quality. The list always shows the real size and whether it became smaller or larger.'],
  ['Can I resize images while converting?','Yes. Enter a width, a height or both. With “Keep proportions” on, each image is fitted inside that size without stretching.'],
  ['What happens to animated GIFs?','Only the first frame is converted, and the list says so. To keep an animation smaller, use the GIF Compressor.'],
  ['Why is AVIF slower?','AVIF takes much more calculation than JPG or WebP. The first conversion also downloads the encoder, about 3.5 MB. After that a large photo can still take several seconds.'],
  ['Is photo information such as location kept?','No. Converting creates a new file with only the picture, so location, camera details and other hidden data are removed.']
];
FAQ['sign-pdf']=[
  ['Is this a legally valid electronic signature?','It places a picture of your signature on the PDF, like signing a printout and scanning it. Many countries accept simple electronic signatures for everyday documents, but the rules differ and some documents need more. Whether it is accepted depends on the recipient and the law that applies. If in doubt, ask them or a lawyer.'],
  ['Is this a certificate-based digital signature?','No. It does not add a certificate, does not verify who you are and does not lock the document against later changes. For that you need a signing service or software that issues certified digital signatures.'],
  ['Is my PDF uploaded?','No. The PDF is opened, displayed and signed in your browser. Your document, your signature and any password stay on your device and are gone when you close the page.'],
  ['Which ways can I create a signature?','Draw it with a mouse, finger or pen, type your name and pick one of six handwriting styles, or upload a PNG or JPG of your real signature. White backgrounds of uploaded images can be made transparent.'],
  ['Can I sign several pages at once?','Yes. Place a signature, select it and enter the pages under Copy to pages, for example “all” or “2-4, 6”. It is copied to the same spot on each page.'],
  ['Can I add initials and a signature?','Yes. Create as many signatures as you like, for example full signature and initials, and place each one wherever it is needed.'],
  ['Does signing change the rest of my PDF?','No. Text, images, links and page sizes stay as they are, and the text remains selectable. The signature is added as an image on top of the page.'],
  ['Can I sign a password-protected PDF?','Yes, if you know its password. You can protect the signed copy with the same password. Restrictions on editing or printing are not carried over.'],
  ['Why does it warn about an existing digital signature?','Some PDFs are already certified with a digital signature. Any change to such a file, including adding a visible signature, makes that certificate show as invalid. Ask the sender how they want the document signed.'],
  ['Is my signature saved?','No. Signatures are kept only while the page is open so you can place them several times. Nothing is stored in your browser or on a server.']
];
FAQ['invoice-generator']=[
  ['Is this invoice generator really free?','Yes. There is no sign-up, no watermark and no limit on invoices or line items. The invoice is built and turned into a PDF in your browser, so there is nothing to pay for.'],
  ['Are my invoices or bank details uploaded?','No. Everything you type, your logo, signature and payment details stay in this browser tab. The PDF is created on your device. The only things the page downloads are its fonts.'],
  ['Where are my saved invoices kept?','Save draft keeps the invoice in this browser on this device (in IndexedDB). Drafts are not synced or uploaded, so clearing your browsing data, using private browsing or switching browser or device means they are not there. Download the PDF, or use Export backup, for anything you need to keep.'],
  ['Can I make a GST invoice for India?','Yes. Turn on Indian GST, add your GSTIN and the customer\'s, choose the place of supply and whether the supply is intra-state (CGST + SGST) or inter-state (IGST), and pick a rate for each item. The Indian GST Invoice template shows HSN/SAC codes, a tax summary, the place of supply and the reverse charge status. The tool does not decide which tax treatment applies, so check the rules for your supply.'],
  ['In what order are discounts and taxes applied?','Quantity times rate gives each line amount. Item discounts come off first, then the invoice discount, which is shared across the items in proportion to their amounts. Shipping and other charges are added with their own tax rate. Tax is then worked out on each line\'s taxable value and rounded to the currency\'s smallest unit, so the line taxes, the tax summary and the total always agree.'],
  ['Which currencies can I use?','Indian rupee, US dollar, euro, pound sterling, Canadian, Australian and Singapore dollars, UAE dirham and Japanese yen, plus any other currency you set up with its code, symbol and decimal places. Amounts are only formatted, never converted, so there are no made-up exchange rates.'],
  ['Is the PDF a real document or a screenshot?','A real PDF. Text is written as text with embedded fonts, so it stays sharp, searchable and selectable. Lines and boxes are vector graphics, and your logo, signature and stamp are embedded at their full resolution. Pages are A4, numbered when there is more than one.'],
  ['How does invoice numbering work?','Each new invoice gets the next number after your saved ones, using a prefix and number of digits you choose, such as INV-0001. You can type any number instead. If a number is already used by a saved invoice, the tool warns you before saving and offers the next free number. It never changes a saved invoice\'s number by itself.'],
  ['What happens with long invoices?','Items flow onto as many A4 pages as needed. The table header repeats on each page, a row is never split between pages, and the totals and payment details are kept together. The preview shows the exact page breaks the PDF will have.'],
  ['Can I add my logo, signature and company stamp?','Yes. Upload PNG, JPG or WebP images up to 5 MB. Transparent PNGs work best for logos. For signatures and stamps you can make a white background transparent, so a photo of a signature on paper sits cleanly on the invoice.']
];
FAQ['edit-pdf']=[
  ['Can I edit the text that is already in my PDF?','Yes, in most PDFs made from Word, Google Docs, a browser or design software. Choose Edit text, click a line and type. The old text is removed from the page and your new text is written in the same place, in the original font when that font contains every character you typed. The tool shows which lines can be edited and says why when one cannot.'],
  ['Why can some text not be edited?','A PDF stores text as positioned drawing instructions, not as paragraphs. Text cannot be edited directly when it is part of a scanned image, drawn with a font the file does not describe fully, stretched or mirrored, or placed inside an embedded graphic. For those you can use Cover & replace, which is clearly marked as an overlay.'],
  ['Can I edit a scanned PDF?','Not its existing text. In a scan every word is part of a picture, so it needs OCR (optical character recognition) before it can be edited. You can still add new text and images to a scanned page, or cover an area and type over it.'],
  ['What does Cover & replace do?','It puts a box in the background colour over the text and a new text box on top. It looks replaced, but it is an overlay: the original text stays in the file underneath and can still be selected, copied or found by search. Use real text editing where it is available, and never use an overlay to hide confidential information.'],
  ['Is my PDF uploaded?','No. The PDF is opened, edited and saved in your browser. The document, its text, your images and any password stay on your device and are gone when you close the page.'],
  ['Will the edited text use the same font?','When the font embedded in the PDF contains every character you type, yes. Many PDFs embed only the letters they use, so a new letter may be missing. Then the tool uses the closest standard font (Helvetica, Times or Courier, or Noto Sans for Greek and Cyrillic) and tells you so before you download.'],
  ['Which images can I add?','JPG, PNG and WebP, up to 25 MB each. JPG and PNG files are embedded exactly as they are, so there is no quality loss, and PNG transparency is kept. WebP is converted to PNG without loss.'],
  ['Does editing change the rest of my PDF?','No. Pages are not turned into pictures. Text you did not touch stays as it was, selectable and searchable, and page sizes, links and other content are kept. Only the lines you edit and the items you add change.'],
  ['Can I edit a password-protected PDF?','Yes, if you know its password. You can protect the edited copy with the same password. Restrictions on editing or printing are not carried over.'],
  ['Are there keyboard shortcuts?','Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes, Delete removes the selected item, arrow keys nudge it and Ctrl+S downloads the edited PDF. Shortcuts are ignored while you are typing in a text field.']
];
FAQ['add-page-numbers-watermark-pdf']=[
  ['Does the preview match the downloaded PDF?','Yes. The preview is not a drawing over the page: the current page is turned into a real PDF with your settings, by the same code that writes the download, and that file is shown.'],
  ['Is my PDF uploaded?','No. It is opened, previewed and changed in your browser. Nothing is sent to a server, and the file is gone when you close the page.'],
  ['Which page number formats are there?','1, 2, 3; Page 1; Page 1 of 10; and 01, 02, 03. You can add text before and after, for example “Report – ” or “ · Confidential”.'],
  ['Can I leave out the cover page?','Yes. Tick “Skip the first page”. Numbering then starts on page 2 with the number you set under Start at, so choose 2 if the cover should still count.'],
  ['Can I number only some pages?','Yes. Choose Selected pages and type them, for example “3-12”. “Page 1 of 10” counts only the numbered pages.'],
  ['Can I use my logo as a watermark?','Yes. Switch the watermark to Image and choose a PNG or JPG. Transparent PNGs stay transparent. Set width, opacity, rotation and position, or repeat it across the page.'],
  ['Can the watermark go behind the text?','Yes, choose Behind the page content. It works for text and drawings. On scanned pages the scan is a picture that covers the whole page, so a watermark behind it is hidden; keep it in front there.'],
  ['Is the original text kept?','Yes. Nothing is converted to an image. Text stays selectable and searchable, links keep working and page sizes do not change.'],
  ['Will the file get much bigger?','Hardly. Page numbers and text watermarks use fonts built into every PDF reader, so they add a few kilobytes. An image watermark is stored once, however many pages show it.'],
  ['Which characters can I use?','Letters of Western European languages, digits and common punctuation. Other scripts and emoji are not available in the built-in PDF fonts; the tool tells you if your text contains one.'],
  ['Can I process a password-protected PDF?','Yes, if you know the password. The new copy can be protected with the same password. Restrictions on editing or printing are not carried over.']
];
FAQ['pdf-to-word']=[
  ['Is the Word file really editable, or are the pages pictures?','It is real, editable text. Words, headings and tables are written as Word paragraphs and tables that you can change, restyle and search. Only images that were images in the PDF stay images.'],
  ['Is my PDF uploaded?','No. The PDF is read and converted in your browser, and the Word file is made there too. Nothing is sent to a server. For scanned pages, only the free OCR program and its English language data are downloaded once; your page is not.'],
  ['What is kept from the PDF?','Text and paragraphs, headings, font sizes, bold and italic, alignment, line spacing, tables with borders, images, page sizes and margins, page breaks, repeated headers and footers with page numbers, and two-column layouts.'],
  ['What is “Keep layout” and what is “Editable text”?','Keep layout starts every PDF page on a new Word page and keeps two-column pages in two columns. Editable text makes one flowing document with columns read one after the other, which is easiest to rewrite.'],
  ['Can it convert scanned PDFs?','Yes. Pages that are only an image are recognised with OCR (Tesseract) in your browser. English is available now. Recognised text can contain mistakes, so check names and numbers.'],
  ['Will it look exactly like the PDF?','Not always. A PDF stores the position of every letter, while Word flows text into paragraphs. Simple documents come out close to the original; magazines, forms and designs with text boxes are simplified.'],
  ['Are tables converted?','Tables drawn with lines are rebuilt as real Word tables, including merged cells across columns. Tables without any lines are kept as text with tabs, because their columns cannot be detected reliably.'],
  ['Can I convert a password-protected PDF?','Yes, if you know the password. Enter it when asked; it is used only in your browser.'],
  ['Can I convert only some pages?','Yes. Choose Selected pages and type them, for example “1-5, 8”.'],
  ['Which fonts are used?','The PDF’s font names are matched to common fonts such as Arial, Times New Roman, Calibri or Courier New. If a font is not installed on your computer, Word shows a similar one.'],
  ['How large can the PDF be?','Up to 200 MB. Long documents take longer, especially scanned ones, because each page is recognised separately. You can cancel at any time.']
];
FAQ['passport-photo-maker']=[
  ['Will my photo be accepted?','This tool sets the exact photo size and helps you meet the published head-size rules, but no website can guarantee acceptance. The authority also checks lighting, expression, focus, how recent the photo is and whether it was edited. Read the current rules for your document before you print.'],
  ['Is my photo uploaded?','No. Cropping, background changes, adjustments, sheets and PDFs are all made in your browser. Face detection uses a 3.7 MB model from this site, and background removal downloads an AI model of about 90 MB once and keeps it in your browser cache. Your photo is never sent.'],
  ['Which countries and documents are included?','India passport, India visa and OCI, US passport and visa, UK passport, Canada passport, Australia passport, Schengen visa, Germany passport and ID, China visa and Japan passport. For anything else, choose Custom size and enter the width, height and head size.'],
  ['What is the difference between photo size and head size?','Photo size is the paper size of the print, for example 35 × 45 mm. Head size is how large your head must appear inside it, usually measured from the bottom of the chin to the top of the head. Both must be right; the guides show the allowed head range.'],
  ['Can I change the background to white?','Yes. Choose White, Light blue, Light grey or any colour. Hair keeps its soft edge, you can make the edge softer or tighter, compare before and after, and undo. Some authorities do not accept digitally edited photos; if yours does not, keep the original background and take the photo against a plain wall.'],
  ['Should I choose 300 or 600 DPI?','300 DPI is what photo labs and most printers need. 600 DPI gives a larger file with more detail, useful only if your photo is sharp enough. The physical size of the print is the same either way.'],
  ['How do I print the photos at the right size?','Download the Sheet PDF and print it at 100% or “Actual size”, not “Fit to page”. Then measure the 50 mm line on the sheet with a ruler. For a photo lab, order a 4 × 6 inch print of the 4 × 6 sheet JPG without cropping.'],
  ['Can I make a photo for an online application?','Yes. Presets with an online format, such as the India passport (630 × 810 px, up to 250 KB) or the US visa (600 × 600 px), have a button that saves a JPG in exactly that size.'],
  ['Does it work on a phone?','Yes. Take a photo with the camera or choose one from your gallery, then drag with one finger to move it and pinch to zoom.'],
  ['Can I smile or wear glasses?','Most countries ask for a neutral expression with the mouth closed. Glasses are not allowed for US passports and are discouraged in many other countries, so remove them if you can.'],
  ['Why does the head guide look slightly off?','The tool estimates the top of the head from the face, because hair hides it. If your hair is very full or very short, move or zoom the photo until the crown sits inside the green band.']
];
FAQ['gif-compressor']=[
  ['How much can GIFs be compressed?','It depends heavily on the source — a GIF with a lot of flat color and repeated frames can shrink dramatically (often 60–80%+) at the Balanced or Strong setting; a GIF that\'s already tightly optimized, or full of noisy photographic content, will compress less. The live stats panel gives an estimate before you commit, and the actual result is always shown after.'],
  ['Will the animation be preserved?','Yes — frame count (minus any duplicates you choose to remove), timing, and loop behavior are all preserved. Removing a duplicate frame adds its display time to the frame it matched, so total animation duration doesn\'t change.'],
  ['Can transparent GIFs be compressed?','Transparency is read and preserved during decoding. Very fine partial-transparency effects some GIFs simulate can be affected by aggressive color reduction, the same way they would be with any GIF re-encode.'],
  ['Does it work offline?','Yes, once the page and its compression engine have loaded once, compression itself needs no network connection — decoding, palette reduction, and re-encoding all happen in your browser.'],
  ['What\'s the maximum file size?','60MB — set by what a browser tab can reliably hold in memory while decoding every frame, not an artificial account-tier limit.'],
  ['Does quality decrease?','Reducing colors and increasing lossy compression are real trade-offs — smaller files can show visible banding or dithering at aggressive settings. Light and Balanced are built to be close to invisible on typical GIFs; Strong and Maximum prioritize file size and will show more visible compromise.'],
  ['Can I compress multiple GIFs?','One at a time currently. Batch compression is a planned addition — see the tool\'s roadmap.'],
  ['Is my GIF uploaded anywhere?','No — decoding, analysis, and re-encoding all happen locally in your browser using a from-scratch GIF encoder/decoder built for this site. The file never leaves your device.']
];

FAQ['video-compressor']=[
  ['Is my video uploaded anywhere?','No. The video is read and re-encoded by your own browser using its built-in video encoder. Nothing is sent to a server, which is also why there is no waiting for an upload.'],
  ['Which formats can I compress?','MP4, MOV (including iPhone videos), M4V, WebM and MKV, as long as your browser can decode the video inside. The result is always an MP4 with H.264 video, which plays almost everywhere.'],
  ['How do I make a video small enough for WhatsApp or email?','Choose Under 16 MB for WhatsApp or Under 25 MB for email. The tool works out the bitrate from the video length, keeps the full resolution unless the target is too small to carry it, and runs a second pass if the first result comes out above the target.'],
  ['Why is the result sometimes above my target size?','A target that is very small for the length of the clip cannot be met without the picture falling apart, so the tool tells you before you start. Trimming the video or choosing a lower resolution fixes it.'],
  ['Will the quality drop?','A little detail is always traded for size, but Good quality keeps full 1080p sharpness at roughly half the size of a typical phone video, and is hard to tell apart even on a large screen. High quality keeps 4K and more detail for editing or archiving. Smallest file and small size targets use much less data, so fast motion and fine texture soften.'],
  ['Which browsers work?','Current Chrome and Edge on computers and Android, Safari 16.4 or newer on iPhone, iPad and Mac, and Firefox 130 or newer on computers. Older browsers show a message instead of failing.'],
  ['How long does it take?','Usually faster than the video plays on a recent computer, because the browser uses the graphics chip to encode. Long or 4K videos on older phones can take several minutes. Keep the tab open while it runs.'],
  ['Is there a file size limit?','There is no fixed limit. Files up to a few hundred megabytes work on most phones; very large files (over about 1.5 GB) are better done on a computer because the compressed result is held in memory before you save it.']
];

TOOL_ARTICLES['background-remover']=['how-to-remove-image-background-free'];
TOOL_ARTICLES['ocr-image-to-text']=[ 'exif-data-privacy-guide' ];
TOOL_ARTICLES['heic-to-jpg']=[ 'jpg-vs-png-vs-webp' ];