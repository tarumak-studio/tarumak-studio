/* tool-content.js — Tarumak Studio tool-page VARIANT SYSTEM data.
 *
 * This file exists to fix one specific problem: every one of the 66 tool
 * pages used to render the exact same five benefit cards, the exact same
 * six feature tags, and the exact same four how-to steps, in the exact
 * same order, with only the tool name swapped in. Structurally identical
 * pages read as templated regardless of how good the copy is.
 *
 * Two tiers of content, by design, not by accident:
 *
 * 1. TOOL_META — hand-authored per tool. Every claim in here was checked
 *    against that tool's real INIT[] implementation before being written
 *    (e.g. OCR's 8 languages, the compressor's real 10-100% quality
 *    slider, PDF Merger's actual up/down reorder buttons — not "drag to
 *    reorder", which the tool doesn't do). This is the full-fidelity
 *    tier: bespoke hero, bespoke benefits, bespoke use cases, bespoke
 *    tips — one flagship tool per category (plus two extra in Image,
 *    since the brief named Background Remover, Image Compressor AND OCR
 *    explicitly as different-hero examples).
 *
 * 2. CAT_DEFAULTS — category-level pools for every tool NOT in TOOL_META.
 *    These are still real, true, category-appropriate content (never a
 *    fabricated specific claim about a tool's mechanics) — but instead of
 *    one fixed list, each category has a POOL of 6-8 real options, and
 *    build-tool-pages.js picks a deterministic subset + order per tool
 *    (seeded by the tool's own slug, so it's stable across rebuilds, not
 *    random). Two tools in the same category will not show the identical
 *    benefit set in the identical order. This is a floor, not a ceiling:
 *    hand-authoring TOOL_META entries for more tools over time is how the
 *    ceiling extends — see NAV... no, see TOOL-VARIANT-SYSTEM.md for the
 *    rollout plan.
 *
 * HERO TYPES (visual family, rendered by build-tool-pages.js + styled by
 * tool-variants.css): 'compare' (before/after slider), 'scan' (document
 * scan-line + language badges), 'workflow' (stacked/fanning documents),
 * 'code' (console mock with syntax-colored lines), 'live' (animated
 * live-preview card), 'convert' (format-A -> arrow -> format-B badges).
 *
 * LAYOUT VARIANTS (section composition, matching the brief's A/B/C/D):
 *   A = hero, tool, benefits, howto, usecases, faq, related, guides, cta
 *   B = hero, comparison, tool, benefits(trimmed), faq, guides, related, cta
 *   C = hero, tool, tips, mistakes, faq, related, cta
 *   D = hero, tool, usecases, workflow, guides, related, cta
 * These are implemented as one data-driven section dispatcher in
 * build-tool-pages.js, not four copy-pasted template functions — so
 * adding a variant E later is a data change, not a new template to keep
 * in sync with the other four.
 */
'use strict';

/* ────────────────────────────────────────────────────────────────
   Small deterministic helpers — used by build-tool-pages.js to pick
   a stable-but-varied subset/order from a CAT_DEFAULTS pool per tool.
   Seeded by the slug's own hash, so two separate builds of the same
   site produce byte-identical output (important: this is a static
   site with no server, so "random" would mean "different every git
   diff" for no reason) while two different tools in the same
   category still get visibly different selections.
──────────────────────────────────────────────────────────────── */
function slugHash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function seededPick(pool, n, seed) {
  const arr = pool.slice();
  let s = seed || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr.slice(0, Math.min(n, arr.length));
}

/* ────────────────────────────────────────────────────────────────
   CAT_DEFAULTS — one entry per category. Every string here is
   generically true for the WHOLE category (verified against the
   site's existing IS_FILE_TOOL classifier and real CDN/library
   list) — nothing here asserts a specific mechanic (like "batch
   processing" or "no file size limit") that isn't true for every
   single tool in the category, since that can't be individually
   verified for all 59 non-flagship tools from this data file alone.
──────────────────────────────────────────────────────────────── */
const CAT_DEFAULTS = {
  image: {
    hero: 'compare', variant: 'A', accent: '#22d3ee',
    benefitPool: [
      ['zap', 'Instant, not queued', 'Results appear the moment {name} finishes on your own device \u2014 no upload wait, no server queue.'],
      ['monitor', 'Processed on your device', '{name} runs locally in your browser. Nothing is sent anywhere, so there is nothing to wait on and nothing to trust with your files.'],
      ['gem', 'Full quality output', 'You get exactly what {name} produces \u2014 no forced extra compression, no watermark, no resolution cap behind a paywall.'],
      ['shield', 'No account, ever', 'Open the tool and use it immediately. No sign-up, no email, no usage cap.'],
      ['heart', 'Genuinely free', '{name} has no premium tier hiding behind this free version \u2014 what you see is the whole tool.'],
      ['layers', 'Built for real files', '{name} works with the formats you actually have \u2014 no forced re-export from another app first.']
    ],
    featurePool: ['Drag & drop upload', 'Keyboard accessible', 'Works in any modern browser', 'No sign-up required', 'No watermark added', 'Mobile & tablet friendly', 'Original aspect ratio preserved', 'Loads once, works offline after'],
    useCasePool: [
      ['E-commerce listings', 'Product photos that need to load fast and look consistent across a whole catalog.'],
      ['Social media graphics', 'Quick turnarounds for posts, stories and profile assets without opening a design app.'],
      ['Website performance', 'Smaller, better-optimized images that help real Core Web Vitals scores, not just file size.'],
      ['Email newsletters', 'Images sized and compressed so they do not get clipped or trigger spam filters.'],
      ['Client delivery', 'A fast way to prep final assets before handing off a project.']
    ],
    ctaVerb: 'Process another image'
  },
  pdf: {
    hero: 'workflow', variant: 'D', accent: '#a78bfa',
    benefitPool: [
      ['zap', 'No install, no wait', '{name} works the moment the page loads \u2014 no desktop software, no plugin, no account.'],
      ['monitor', 'Processed on your device', 'Your PDF is handled locally in your browser. It is never uploaded to a server to do the work.'],
      ['shield', 'No account, ever', 'Open the tool and use it immediately \u2014 no sign-up, no email required.'],
      ['gem', 'Nothing gated', 'Every feature you see in {name} is available \u2014 no page-count limit, no watermark, no premium tier.'],
      ['heart', 'Genuinely free', 'There is no premium version of {name} hiding better output behind a paywall.']
    ],
    featurePool: ['Works in any modern browser', 'No file uploaded to a server', 'No sign-up required', 'No watermark added', 'Keyboard accessible', 'Mobile friendly'],
    useCasePool: [
      ['Tax and financial documents', 'Handling paperwork you would rather not upload to a third-party server.'],
      ['Client contracts & proposals', 'Preparing documents for a client without installing desktop PDF software.'],
      ['Reports and internal docs', 'Quick document prep before sharing internally or with stakeholders.'],
      ['Scanned paperwork', 'Cleaning up documents that started life as a phone camera scan.'],
      ['Signed agreements', 'Getting a document into its final, shareable shape.']
    ],
    workflowSteps: ['Add your PDF file(s)', 'Set the options for this tool', 'Preview the result before downloading', 'Download the finished file'],
    ctaVerb: 'Process another PDF'
  },
  developer: {
    hero: 'code', variant: 'C', accent: '#34d399',
    benefitPool: [
      ['zap', 'Instant, keystroke by keystroke', '{name} responds as you type \u2014 no round trip to a server for every change.'],
      ['monitor', 'Processed on your device', 'Your input is handled locally in the browser and never sent to a server.'],
      ['shield', 'No account, ever', 'Open the tool and use it immediately \u2014 no sign-up required.'],
      ['gem', 'Nothing gated', 'Every feature of {name} is available for free, with no usage limit.'],
      ['layers', 'Built for real workflows', '{name} is built around how the data actually shows up in practice, not a toy example.']
    ],
    featurePool: ['Works offline after first load', 'No sign-up required', 'Keyboard accessible', 'No usage limit', 'Mobile friendly', 'No watermark or attribution required'],
    useCasePool: [
      ['API response debugging', 'Making sense of a payload that came back as one unreadable line.'],
      ['Config file editing', 'Checking a config file is valid before it breaks a deploy.'],
      ['Webhook payload inspection', 'Reading through incoming data from a third-party integration.'],
      ['Learning & teaching', 'A quick, no-install way to demonstrate a concept to someone else.']
    ],
    tipsPool: [
      'Keep a working copy of your input before running a destructive operation \u2014 undo is a browser back-button, not a history stack.',
      'When something looks wrong, check the start of the input first \u2014 most parsing errors cascade from one early character.',
      'Bookmark this page. It is a static URL with no login, so it works the same way every time you need it.'
    ],
    mistakePool: [
      'Assuming a paid tool would give a more "official" result \u2014 the underlying parsing logic is the same either way.',
      'Not checking for trailing commas, smart quotes, or copy-pasted invisible characters \u2014 the most common source of a confusing error.',
      'Working directly on the only copy of an important file instead of a duplicate.'
    ],
    ctaVerb: 'Run another one'
  },
  marketing: {
    hero: 'live', variant: 'B', accent: '#fb923c',
    benefitPool: [
      ['zap', 'See it update live', '{name} redraws its preview as you change the inputs \u2014 no separate "generate" step to wait on.'],
      ['monitor', 'Made on your device', 'Nothing you type into {name} is sent to a server \u2014 the output is built locally in your browser.'],
      ['shield', 'No account, ever', 'Open the tool and use it immediately \u2014 no sign-up required.'],
      ['gem', 'Full-resolution download', 'The file you download is the real output \u2014 no watermark, no locked "preview only" quality.'],
      ['heart', 'Genuinely free', '{name} is not a free trial of a paid tool \u2014 there is no premium tier behind it.']
    ],
    featurePool: ['Live preview as you type', 'No sign-up required', 'No watermark added', 'Mobile friendly', 'Works in any modern browser', 'No usage limit'],
    useCasePool: [
      ['Social media campaigns', 'Quick creative assets for a specific post or promotion.'],
      ['Email marketing', 'Elements that need to look right without a design tool subscription.'],
      ['Landing pages', 'Supporting assets for a page that needs to ship today, not next sprint.'],
      ['Client presentations', 'Polished output to hand to a client without extra software.']
    ],
    comparisonIntro: 'What changes when {name} does this instead of doing it by hand.',
    ctaVerb: 'Create another'
  },
  converter: {
    hero: 'convert', variant: 'B', accent: '#a3e635',
    benefitPool: [
      ['zap', 'Instant conversion', '{name} converts the moment you drop a file \u2014 no queue, no email-when-ready wait.'],
      ['monitor', 'Processed on your device', 'The conversion runs locally in your browser \u2014 your file is never uploaded to do the work.'],
      ['shield', 'No account, ever', 'Open the tool and use it immediately \u2014 no sign-up required.'],
      ['gem', 'Full quality output', 'You get exactly what the conversion produces \u2014 no forced extra compression, no watermark.'],
      ['heart', 'Genuinely free', 'There is no premium tier of {name} hiding a better export behind a paywall.']
    ],
    featurePool: ['Works in any modern browser', 'No sign-up required', 'No watermark added', 'Mobile friendly', 'Drag & drop upload', 'No file uploaded to a server'],
    useCasePool: [
      ['Cross-platform compatibility', 'Getting a file into a format the next app or person can actually open.'],
      ['Meeting a size or format requirement', 'A form, upload portal or platform that only accepts one specific format.'],
      ['Archiving in a durable format', 'Converting something fragile or proprietary into a format that will still open in ten years.'],
      ['Cleaning up before sharing', 'One less "can you resend that as a ___" reply to deal with.']
    ],
    comparisonIntro: 'The trade-off between the two formats {name} sits between.',
    ctaVerb: 'Convert another file'
  }
};

/* ────────────────────────────────────────────────────────────────
   WORKFLOW_NEXT — cross-CATEGORY related-tool recommendations,
   keyed by slug. Where a tool has an entry here, it overrides the
   old "same category only" related-tools logic with what someone
   doing this task would realistically reach for next, even if that
   tool lives in a different category page. Not exhaustive by design
   (that would mean hand-curating 66 workflows) \u2014 tools without
   an entry fall back to the existing same-category logic, which is
   itself still a reasonable default.
──────────────────────────────────────────────────────────────── */
const WORKFLOW_NEXT = {
  'background-remover': ['ai-object-remover', 'ai-photo-enhancer', 'ai-image-upscaler', 'image-compressor', 'watermark-image'],
  'ai-image-upscaler': ['ai-object-remover', 'ai-photo-enhancer', 'background-remover', 'image-compressor', 'image-resizer'],
  'ai-photo-enhancer': ['ai-object-remover', 'ai-image-upscaler', 'image-compressor', 'background-remover'],
  'ai-object-remover': ['ai-photo-enhancer', 'ai-image-upscaler', 'background-remover', 'image-compressor', 'watermark-image'],
  'compress-image-to-exact-kb': ['image-compressor', 'exam-photo-signature-resizer', 'image-resizer', 'image-cropper', 'png-to-webp', 'exif-remover', 'pdf-compressor'],
  'image-converter': ['image-compressor', 'compress-image-to-exact-kb', 'heic-to-jpg', 'image-resizer', 'png-to-svg', 'image-to-pdf'],
  'image-compressor': ['background-remover', 'image-resizer', 'png-to-webp', 'social-image-resizer'],
  'ocr-image-to-text': ['pdf-to-text', 'text-diff', 'word-counter', 'markdown-to-html'],
  'invoice-generator': ['sign-pdf', 'edit-pdf', 'pdf-compressor', 'pdf-merger', 'pdf-password-protect', 'add-page-numbers-watermark-pdf'],
  'edit-pdf': ['sign-pdf', 'add-page-numbers-watermark-pdf', 'pdf-to-word', 'pdf-compressor', 'pdf-organizer', 'pdf-merger'],
  'add-page-numbers-watermark-pdf': ['pdf-merger', 'sign-pdf', 'pdf-password-protect', 'pdf-compressor', 'watermark-image', 'pdf-organizer'],
  'sign-pdf': ['pdf-merger', 'pdf-password-protect', 'pdf-compressor', 'jpg-to-pdf', 'scan-to-pdf', 'pdf-organizer'],
  'pdf-merger': ['pdf-compressor', 'pdf-splitter', 'pdf-page-rotator', 'pdf-to-excel', 'pdf-organizer'],
  'exam-photo-signature-resizer': ['passport-photo-maker', 'compress-image-to-exact-kb', 'background-remover', 'image-cropper', 'image-to-pdf', 'heic-to-jpg'],
  'passport-photo-maker': ['background-remover', 'exam-photo-signature-resizer', 'compress-image-to-exact-kb', 'image-resizer', 'ai-photo-enhancer', 'image-to-pdf'],
  'pdf-to-word': ['pdf-to-excel', 'pdf-to-text', 'word-to-pdf', 'ocr-image-to-text', 'pdf-compressor', 'pdf-merger'],
  'json-csv-excel-converter': ['json-formatter', 'pdf-to-excel', 'text-diff', 'markdown-to-html'],
  'pdf-to-excel': ['pdf-to-text', 'ocr-image-to-text', 'pdf-merger', 'pdf-compressor'],
  'json-formatter': ['base64-encoder', 'regex-tester', 'url-encoder', 'timestamp-converter'],
  'color-contrast-checker': ['color-converter', 'color-palette-gen', 'css-gradient-gen', 'cta-button-gen'],
  'og-image-gen': ['social-image-resizer', 'qr-code-generator', 'color-palette-gen', 'utm-builder'],
  'word-to-pdf': ['pdf-compressor', 'pdf-merger', 'html-to-pdf', 'txt-to-pdf']
};

/* ────────────────────────────────────────────────────────────────
   TOOL_META — the 7 hand-verified flagship tools. Every mechanic
   named below was confirmed directly in image-tools.js / pdf-tools.js
   / developer-tools.js / marketing-tools.js before being written.
──────────────────────────────────────────────────────────────── */
const TOOL_META = {

  'ai-image-upscaler': {
    accent: '#22d3ee',
    benefits: [
      ['zap', 'Real neural AI when your browser supports it', 'Runs an ESRGAN super-resolution model via TensorFlow.js directly in your browser. For large photos, it downscales to a size the model can process quickly, runs genuine AI detail recovery on that, then resizes to your exact target \u2014 real neural enhancement, not skipped for being large.'],
      ['layers', 'Honest fallback, not a silent downgrade', 'If your browser can\u2019t run the neural model, a multi-pass reconstruction \u2014 noise cleanup, local-contrast recovery, edge-aware sharpening \u2014 runs instead, clearly labeled as non-AI. It never claims to be the neural engine when it isn\u2019t.'],
      ['monitor', 'Nothing uploaded', 'The only network activity is downloading the AI model file itself, once. Your image is processed and never leaves your device.'],
      ['gem', 'Full-resolution output, no catch', 'No watermark, no forced downscale, no premium wall on the 4\u00d7 factor.']
    ],
    features: ['ESRGAN neural upscaling in-browser', '2\u00d7 and 4\u00d7 scale factors', 'Multi-pass classical fallback engine', 'Real-time engine indicator (shows which one ran)', 'PNG, JPG and WEBP output', 'No sign-up required'],
    useCases: [
      ['Client delivery', 'Enlarge a final image without redoing the shoot or the render.'],
      ['E-commerce listings', 'Product photos that need to be sharp at a larger display size.'],
      ['Old or small source photos', 'Bring a low-resolution scan or an old digital photo up to a usable size.'],
      ['Print-ready assets', 'Increase pixel dimensions before a print job that needs more resolution than the original file has.']
    ],
    tips: [
      '2\u00d7 is the safer choice for photos with fine detail like hair, text or fabric weave \u2014 4\u00d7 asks the model to invent more, which occasionally shows.',
      'The neural engine needs WebGL. If your browser or device blocks it, the classical fallback still improves detail \u2014 just through denoise and sharpening rather than learned pattern recovery.',
      'Check which engine actually ran in the result summary \u2014 it\u2019s stated plainly, not hidden.'
    ],
    mistakes: [
      'Expecting 4\u00d7 to look like a photo genuinely taken at that resolution \u2014 upscaling recovers plausible detail, it doesn\u2019t recreate information the camera never captured.',
      'Upscaling an already out-of-focus or heavily compressed source and expecting a sharp result \u2014 no upscaler can reverse severe original blur or JPEG artifacting.',
      'Running very large source images at 4\u00d7 on an older device \u2014 processing time scales with output pixel count; try 2\u00d7 first on anything already above a few megapixels.'
    ],
    howAIWorks: [
      ['Check what your browser can run', 'The tool checks whether your browser supports the neural model at usable speed. Most modern desktop and mobile browsers do.'],
      ['Recover real detail with AI', 'A neural network trained specifically for upscaling \u2014 called ESRGAN \u2014 examines patterns like edges and textures in your photo and generates plausible new pixels to fill in the added resolution.'],
      ['Fall back honestly if it can\u2019t', 'If the neural model isn\u2019t available, a multi-pass classical pipeline runs instead \u2014 cleaning noise, boosting local contrast, and sharpening edges. It\u2019s labeled plainly as the non-AI engine, never presented as the neural one.'],
      ['Match your exact target size', 'The result is resized precisely to your chosen 2\u00d7 or 4\u00d7 dimensions before you download it.']
    ],
    ctaVerb: 'Upscale another image'
  },

  'ai-photo-enhancer': {
    accent: '#22d3ee',
    benefits: [
      ['zap', 'Analyzes your actual photo, not a fixed filter', 'Measures your photo\u2019s real exposure, contrast, color balance, noise level and sharpness on your device, then corrects specifically what\u2019s off \u2014 rather than applying the same look to every image.'],
      ['gem', 'A deliberate lift, even on a good photo', 'A photo that measures fine can still look flat next to nothing. A moderate clarity and color boost is applied even then \u2014 tuned to look intentional, not invisible, without oversharpening or oversaturating.'],
      ['layers', 'Strength control tied to real math', 'Subtle through Maximum scales the stylistic adjustments \u2014 contrast, vibrance, clarity, sharpness. Corrective fixes, like a genuinely too-dark exposure, are never scaled down by mistake.'],
      ['monitor', 'Processed on your device', 'Runs entirely in your browser. Nothing is uploaded to enhance it.']
    ],
    features: ['Real histogram, noise and sharpness analysis', 'Auto plus 7 tuned presets', 'Subtle to Maximum strength control', 'Skin-tone-aware Portrait smoothing', 'PNG, JPG and WEBP output', 'No sign-up required'],
    useCases: [
      ['Phone photos before sharing', 'Fix exposure and color balance on a photo taken quickly, without opening a full editor.'],
      ['Old or faded photos', 'The Old Photo preset targets fading, low contrast, noise and yellow tint specifically.'],
      ['Product and portrait shots', 'Dedicated presets tune the correction for what the photo actually is.'],
      ['Batch prep for a gallery or listing', 'A consistent, quick pass across several photos before publishing.']
    ],
    tips: [
      'Auto works well for most photos \u2014 switch to a preset only when the subject clearly matches it, like Portrait for faces or Old Photo for scans.',
      'If a result feels heavier than expected on an already-decent photo, try Subtle strength rather than assuming the tool got it wrong \u2014 Balanced is tuned to add a deliberate, visible lift by design.',
      'Portrait mode\u2019s skin smoothing is a colour-range heuristic, not face detection \u2014 it works best on genuinely photographic skin tones, not illustration or heavily stylized photos.'
    ],
    mistakes: [
      'Expecting Portrait mode to reshape or retouch facial features \u2014 it only lightly softens skin-toned pixels by colour; it can\u2019t find or edit an eye, a jawline, or anything structural.',
      'Assuming a subtle-looking result means the tool didn\u2019t work \u2014 check the enhancement summary, which lists exactly what was corrected.',
      'Running Maximum strength as a default \u2014 it\u2019s intentionally the strongest setting; Balanced is the tuned, recommended starting point.'
    ],
    howAIWorks: [
      ['Analyze your specific photo', 'The tool measures your photo\u2019s actual exposure, contrast, color balance, noise and sharpness \u2014 real pixel analysis, not a guess about what a typical photo needs.'],
      ['Correct what\u2019s actually wrong', 'Based on that analysis, it lifts shadows, recovers blown highlights, corrects color casts and reduces noise \u2014 but only where your photo genuinely needs it.'],
      ['Add a deliberate finishing lift', 'A moderate clarity and color boost is applied on top of the correction, tuned to read as an intentional improvement rather than disappear next to the original.'],
      ['Respect your strength setting', 'Your Subtle through Maximum choice scales the stylistic adjustments up or down. Corrective fixes, like a genuinely too-dark exposure, stay accurate regardless of that setting.']
    ],
    ctaVerb: 'Enhance another photo'
  },

  'ai-object-remover': {
    accent: '#22d3ee',
    benefits: [
      ['zap', 'Reconstructs structure, not just blur', 'The algorithm reads lines, edges and texture at the boundary of your selection and propagates that structure inward \u2014 straight lines that continue through the removed area stay straight, rather than smearing.'],
      ['gem', 'Checks its own work', 'After filling the selection, an automatic pass re-examines the result for leftover artifacts and touches them up before showing you the output.'],
      ['layers', 'Undo history while you work', 'Paint over the wrong area and undo it \u2014 no need to start over from the original image.'],
      ['monitor', 'Processed on your device', 'Nothing is uploaded. The image and the mask you paint both stay on your device.']
    ],
    features: ['Structure-propagation fill algorithm', 'Automatic artifact-refinement pass', 'Brush and rectangle selection tools', 'Undo and redo history', 'PNG, JPG and WEBP output', 'No sign-up required'],
    useCases: [
      ['Distracting background elements', 'A stray person, wire, or object that pulls focus from the actual subject.'],
      ['Watermarks and timestamps', 'Clean up an old photo or a screenshot before reusing it.'],
      ['Product photography touch-ups', 'Remove a stand, clip, or reflection left in frame.'],
      ['Real estate and listing photos', 'Clear small clutter without re-shooting.']
    ],
    tips: [
      'Paint slightly beyond the object\u2019s actual edges, not just the object itself \u2014 a mask that hugs the edge too tightly can leave a faint outline behind.',
      'For objects on a patterned or textured background, a careful, deliberate brush stroke gives the algorithm more surrounding context to reconstruct from.',
      'Working in smaller sections on a large object tends to look more convincing than one very large single-pass removal.'
    ],
    mistakes: [
      'Trying to remove something covering most of the frame in one pass \u2014 above roughly 60% of the image, there isn\u2019t enough surrounding context left to reconstruct convincingly; the tool will say so rather than produce a bad result.',
      'Expecting a removal over a highly unique background \u2014 a face, a specific object \u2014 to recreate the literal thing that was behind it. The algorithm reconstructs plausible structure, not a memory of what was actually there.',
      'Skipping a zoomed-in check of the result \u2014 soft seams are sometimes only visible at real pixel size, not in a shrunk-to-fit preview.'
    ],
    howAIWorks: [
      ['You mark what to remove', 'Paint over the object with the brush or rectangle tool. Nothing happens to the rest of the image \u2014 only the area you select.'],
      ['Detect the surrounding structure', 'The algorithm reads the lines, edges and texture right at the boundary of your selection to understand what should logically continue through it.'],
      ['Reconstruct the region', 'It fills the selection by propagating that surrounding structure inward, rather than blurring or smearing nearby pixels together.'],
      ['Check and refine automatically', 'A second pass re-examines the result for leftover artifacts and touches them up before showing you the output.']
    ],
    ctaVerb: 'Remove another object'
  },

  'background-remover': {
    hero: 'compare', heroVariant: 'checkerboard', variant: 'C', accent: '#22d3ee',
    benefits: [
      ['zap', 'Real AI, not a color-key trick', 'Runs a real segmentation model (@imgly/background-removal) directly in your browser \u2014 it understands hair and edges, it does not just key out one flat color.'],
      ['monitor', 'The model runs on your device', 'The AI model downloads once and then runs locally \u2014 your photo is never uploaded anywhere to be processed.'],
      ['layers', 'Transparent PNG, not a white box', 'Output is a real transparent PNG you can drop onto any background \u2014 not a checkered thumbnail you still have to fix.'],
      ['gem', 'No manual masking', 'No lasso tool, no brush-and-erase \u2014 the model finds the subject for you.']
    ],
    features: ['Real AI segmentation model', 'Transparent PNG output', 'Runs after first load, even offline', 'No sign-up required', 'No watermark added', 'Works on portraits and objects'],
    useCases: [
      ['Amazon & e-commerce listings', 'Clean, consistent product shots on a pure white or transparent background.'],
      ['LinkedIn & profile photos', 'Swap a busy backdrop for something simpler without a photo editor.'],
      ['Marketing creatives', 'Cut a subject out to composite into an ad, banner or social post.'],
      ['Presentation graphics', 'Product or headshot cutouts that drop cleanly into a slide.']
    ],
    tips: [
      'Good, even lighting on the subject gives the model the cleanest edge \u2014 harsh shadows are the most common cause of a rough cutout.',
      'If the result is imperfect around fine hair, a second pass at a slightly higher source resolution often helps.',
      'Save the transparent PNG rather than flattening it early \u2014 you can always add a new background later without redoing the cutout.'
    ],
    mistakes: [
      'Using a low-resolution or heavily compressed source photo \u2014 the model can only find edges that are actually visible in the pixels.',
      'Expecting a perfect result on very fine, wind-blown hair or semi-transparent fabric \u2014 genuinely hard cases for any segmentation model, not just this one.',
      'Flattening onto a background immediately, then needing a different one later.'
    ],
    relatedComparisons: ['tarumak-vs-removebg', 'tarumak-vs-canva-bg-remover'],
    ctaVerb: 'Remove another background'
  },

  'compress-image-to-exact-kb': {
    seoTitle: 'Compress Image to Exact KB Online – Free Image Compressor',
    lead: 'Need a photo under 20 KB, 50 KB or 100 KB for an application form, exam portal or website? Enter the size in KB and this free image compressor finds the best quality that fits. You see the target and the actual file size side by side, and your image never leaves your device.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Best quality that fits', 'It searches many quality levels and keeps the best result at or under your target, instead of guessing once.'],
      ['layers', 'Target and actual size, side by side', 'You always see the real size of the file you download, in KB and in bytes. A near miss is never called exact.'],
      ['monitor', 'Nothing is uploaded', 'Compression runs on your device, in the background, so the page stays responsive with large photos.'],
      ['zap', 'Resizes only when needed', 'Quality goes first. Dimensions shrink only if quality alone cannot reach the size, and you can forbid it.']
    ],
    features: ['Any target from 1 KB', '20, 50, 100, 200 and 500 KB presets', 'JPG, WebP and PNG output', 'Keeps transparency in WebP and PNG', 'Before and after preview', 'Optional exact-to-the-byte size'],
    useCases: [
      ['Government and exam forms', 'Photo and signature uploads that only accept files under 20, 50 or 100 KB.'],
      ['Job and college applications', 'Portals that reject a photo or scan for being a few KB too large.'],
      ['Website images', 'Keeping a banner or product photo inside a page-weight budget.'],
      ['Email and chat', 'Getting a picture under an attachment limit in one try.']
    ],
    howTo: [
      ['Add your image', 'Drag in a JPG, PNG or WebP, or click to browse. It stays on your device.'],
      ['Enter the target size in KB', 'Type a number or press 20, 50, 100, 200 or 500 KB.'],
      ['Adjust the settings if you need to', 'Choose the output format, limit the quality, or keep the dimensions unchanged.'],
      ['Press Compress Image', 'The tool tests quality levels and, if necessary, smaller dimensions until it finds the best fit.'],
      ['Compare and download', 'Check the target, the actual size and both previews, then download the file.']
    ],
    tips: [],
    ctaVerb: 'Compress another image'
  },
  'image-converter': {
    seoTitle: 'Free Online Image Converter – JPG, PNG, WebP, AVIF & HEIC',
    lead: 'Convert one image or a hundred. Add JPG, PNG, WebP, AVIF, HEIC, GIF or BMP files and turn them into JPG, PNG, WebP or AVIF, with control over quality, size and transparency. Everything happens on your device, and you can download the results one by one or as a ZIP.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['layers', 'Many formats in one place', 'Mix JPG, PNG, WebP, AVIF, HEIC, GIF and BMP files in a single batch and convert them all together.'],
      ['monitor', 'Nothing is uploaded', 'Your images are decoded and encoded on your device, in the background, so the page stays responsive.'],
      ['gem', 'Real conversion', 'Every picture is decoded and encoded again in the new format, then checked before you get it. A file is never just renamed.'],
      ['zap', 'Batch and ZIP', 'Follow the progress of each image, see the size before and after, and download everything in one ZIP.']
    ],
    features: ['Reads JPG, PNG, WebP, AVIF, HEIC, GIF and BMP', 'Creates JPG, PNG, WebP and AVIF', 'Up to 100 images at once', 'Keeps transparency in PNG, WebP and AVIF', 'Resize and rename while converting', 'Download all as ZIP'],
    useCases: [
      ['iPhone photos', 'Turning HEIC photos into JPG so they open on any computer or upload form.'],
      ['Faster websites', 'Converting JPG and PNG images to WebP or AVIF for smaller pages.'],
      ['Old software', 'Changing WebP or AVIF downloads to PNG or JPG for programs that cannot open them.'],
      ['Consistent folders', 'Bringing a mixed set of pictures to one format, size and naming style.']
    ],
    howTo: [
      ['Add your images', 'Drag them in or click to browse. You can mix formats and add up to 100 images.'],
      ['Choose the output format', 'Pick JPG, PNG, WebP or AVIF. A short note explains what each one is good for.'],
      ['Set quality and size', 'Keep the defaults, or change the quality, dimensions, background colour and file names.'],
      ['Press Convert', 'Each image shows its own progress. You can cancel at any time.'],
      ['Check and download', 'Click a thumbnail to compare before and after, then download one image or all of them as a ZIP.']
    ],
    tips: [],
    ctaVerb: 'Convert more images'
  },
  'image-resizer': {
    seoTitle: 'Image Resizer Online Free – Resize Photos in Pixels, % or cm',
    lead: 'Change the size of one image or a whole batch: by pixels, percentage, longest side or print size. Fit, crop or pad to an exact size without distortion, use a preset, and get sharp results. Your images never leave your device.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Exact sizes, no distortion', 'Fit, fill and crop, or pad to any size; only Stretch changes proportions, and only if you choose it.'],
      ['layers', 'Every way to size', 'Pixels, percent, longest or shortest side, print size in cm, mm or inches, and presets.'],
      ['zap', 'Sharp Lanczos quality', 'Cleaner edges than simple scaling, computed in the background so the page stays responsive.'],
      ['monitor', 'Nothing is uploaded', 'Up to 200 images resized in your browser and downloaded as a ZIP.']
    ],
    features: ['Pixels, percent, longest or shortest side', 'Print size in cm, mm or inches with DPI', 'Fit, fill and crop, pad or stretch', 'Social media, screen and print presets', 'Lanczos resampling', 'Batch resize with ZIP download'],
    useCases: [
      ['Social media', 'Making photos exactly 1080 × 1350 or 1280 × 720 without squashing them.'],
      ['Websites and e-mail', 'Bringing a folder of photos down to 1920 or 1200 px wide before uploading.'],
      ['Prints', 'Preparing 6 × 4 in or A4 prints at 300 DPI, with portrait photos kept upright.'],
      ['Forms and portals', 'Meeting a required pixel size for an application or profile.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Resize more images'
  },
  'image-compressor': {
    seoTitle: 'Image Compressor Online Free – Compress JPG, PNG & WebP',
    lead: 'Make images much smaller without making them look worse. Smart mode tests each image and keeps the smallest file that still looks the same, PNGs shrink like with TinyPNG, and you can compare before and after. Everything runs on your device.',
    hero: 'compare', heroVariant: 'meter', variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Smart quality per image', 'Each image gets the lowest quality that still looks the same, checked with SSIM.'],
      ['layers', 'Real PNG compression', 'PNGs are reduced to an optimised palette and usually shrink by 50 to 80%, with transparency kept.'],
      ['zap', 'Batch, resize and ZIP', 'Up to 200 images at once, optional resizing and one ZIP download.'],
      ['monitor', 'Nothing is uploaded', 'Everything runs in your browser, and EXIF and GPS data are removed.']
    ],
    features: ['Smart mode with three quality goals', 'Manual quality and PNG colour count', 'JPG, PNG, WebP and AVIF output', 'Resize to a longest side', 'Before and after comparison up to 200%', 'Download all as ZIP'],
    useCases: [
      ['Faster websites', 'Shrinking product photos and blog images so pages load quickly.'],
      ['E-mail and chat', 'Sending a batch of photos without hitting attachment limits.'],
      ['Logos and screenshots', 'Cutting PNG graphics to a fraction of their size without losing transparency.'],
      ['Uploads and forms', 'Getting photos small enough for portals that limit file size.']
    ],
    howTo: [],
    tips: [],
    relatedComparisons: ['tarumak-vs-tinypng'],
    ctaVerb: 'Compress more images'
  },


  'ocr-image-to-text': {
    hero: 'scan', variant: 'C', accent: '#22d3ee',
    benefits: [
      ['zap', '8 languages, one tool', 'English, Hindi, French, German, Spanish, Japanese, Simplified Chinese and Arabic \u2014 pick the language before you scan.'],
      ['monitor', 'The OCR engine runs on your device', 'Powered by Tesseract.js, downloaded once and run locally \u2014 your photo or scan is never uploaded to a server.'],
      ['gem', 'Live progress, not a spinner', 'Watch the actual recognition percentage tick up while it reads your image.'],
      ['layers', 'Copy the text instantly', 'Extracted text lands in an editable box \u2014 select and copy, no extra export step.']
    ],
    features: ['8 supported languages', 'Live recognition progress', 'Works on photos and scans', 'No sign-up required', 'No watermark added', 'Runs after first load, even offline'],
    useCases: [
      ['Invoices & receipts', 'Pulling line-item text out of a photographed receipt instead of retyping it.'],
      ['Business cards', 'Getting a name, number or email out of a photo without manual entry.'],
      ['Scanned books & documents', 'Making an old scanned page searchable or editable again.'],
      ['Screenshots', 'Extracting text from a screenshot when the original file is not available.']
    ],
    tips: [
      'Straight, well-lit, in-focus photos read far better than an angled or blurry one \u2014 recognition quality depends entirely on what the model can actually see.',
      'Select the correct language before scanning \u2014 running English OCR on Hindi text will produce garbled output no matter how clean the photo is.',
      'For a printed page, a flat scan will always out-perform a handheld photo at an angle.'
    ],
    mistakes: [
      'Scanning at an angle or in low light and expecting clean output \u2014 OCR accuracy tracks image quality closely.',
      'Leaving the language on the default when the source text is in a different one.',
      'Trying to OCR handwriting \u2014 Tesseract-based OCR is built for printed text, not handwritten notes.'
    ],
    ctaVerb: 'Extract more text'
  },

  'image-cropper': {
    seoTitle: 'Image Cropper Online Free – Crop Photos to Any Size or Ratio',
    lead: 'Crop any picture to exactly what you need: drag the box, pick a ratio or a social media size, or type the pixels. Rotate, straighten or crop to a circle, then save as JPG, PNG or WebP. Your image never leaves your device.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Pixel-exact crops', 'Without resizing, the crop is an exact copy of the original pixels at full resolution.'],
      ['layers', 'Every common size', 'Ratios, custom ratios, typed pixel values and presets for Instagram, YouTube, X, LinkedIn and print.'],
      ['zap', 'Rotate, straighten, circle', 'Turn, flip or level a photo and crop it to a circle, with no empty corners.'],
      ['monitor', 'Nothing is uploaded', 'The image is cropped in your browser and never leaves your device.']
    ],
    features: ['Free, fixed and custom aspect ratios', 'Exact X, Y, width and height in pixels', 'Social media and print presets', 'Rotate, flip and straighten', 'Circle crop with transparency', 'JPG, PNG or WebP with quality control'],
    useCases: [
      ['Social media posts', 'Cropping a photo to 1080 × 1350 for Instagram or 1280 × 720 for a YouTube thumbnail.'],
      ['Profile pictures', 'Cutting a round avatar from a group photo.'],
      ['Prints', 'Cropping to 6 × 4 or 8 × 10 inches at 300 DPI before ordering prints.'],
      ['Documents and websites', 'Trimming a screenshot or product photo to the exact pixel size a page needs.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Crop another image'
  },
  'color-contrast-checker': {
    seoTitle: 'Color Contrast Checker – WCAG AA & AAA Contrast Ratio, Free',
    h1: 'Colour Contrast Checker (WCAG)',
    lead: 'Check whether text and background colours have enough contrast for WCAG AA and AAA. Enter colours as HEX, RGB or HSL, see the exact ratio and a live preview, and get the closest accessible colours when a pair fails.',
    variant: 'A', accent: '#facc15',
    benefits: [
      ['gem', 'The official WCAG formula', 'Relative luminance from linearised sRGB and (L1 + 0.05) / (L2 + 0.05), with exact thresholds and no rounding up.'],
      ['layers', 'Every criterion at once', 'AA and AAA for normal and large text, plus 3:1 non-text contrast for buttons, fields and icons.'],
      ['zap', 'Fixes, not just a fail', 'The closest colours that pass, keeping the hue, each with its measured ratio.'],
      ['monitor', 'Nothing is uploaded', 'Everything is calculated in your browser.']
    ],
    features: ['HEX, RGB, HSL, CSS names and a colour picker', 'Formats stay in sync as you type', 'Copy, paste and swap colours', 'Live preview of text, buttons and form fields', 'Pass or fail for AA, AAA and non-text contrast', 'Accessible foreground and background suggestions'],
    useCases: [
      ['Design systems', 'Checking brand colours for text, buttons and links before they become tokens.'],
      ['Accessibility reviews', 'Confirming a reported contrast issue and finding the nearest compliant colour.'],
      ['Websites and apps', 'Picking text colours for light and dark themes that stay readable.'],
      ['Documents and slides', 'Making sure coloured headings and callouts are readable for everyone.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Check another pair'
  },
  'json-csv-excel-converter': {
    seoTitle: 'JSON to CSV & Excel Converter – CSV and Excel to JSON, Free',
    h1: 'JSON, CSV and Excel Converter',
    lead: 'Convert between JSON, CSV and Excel in both directions. Nested JSON becomes clear columns and can be rebuilt, CSV quotes and delimiters are handled properly, and every worksheet can be previewed, searched and exported. Your data never leaves your device.',
    variant: 'A', accent: '#a3e635',
    benefits: [
      ['layers', 'All six directions', 'JSON to CSV or Excel, CSV to JSON or Excel, Excel to JSON or CSV, with real conversion, not renamed files.'],
      ['gem', 'Nested JSON done right', 'Dot columns, numbered array columns, JSON text or one row per item, and a way back to nested JSON.'],
      ['zap', 'Preview before you export', 'Search, sort and pick columns in a paged table that stays fast with hundreds of thousands of rows.'],
      ['monitor', 'Nothing is uploaded', 'Files and pasted data are converted in your browser.']
    ],
    features: ['JSON, JSON Lines, CSV, TSV, XLSX and XLS input', 'Comma, semicolon, tab and pipe delimiters', 'Flatten and rebuild nested JSON', 'Worksheet preview and selection, or all sheets', 'Search, sort and column selection', 'Excel output with real numbers and dates'],
    useCases: [
      ['APIs to spreadsheets', 'Opening a JSON export from an API or database in Excel or Google Sheets.'],
      ['Spreadsheets to code', 'Turning a product list or price sheet into JSON for a website or app.'],
      ['Data clean-up', 'Picking the columns and rows you need and saving them with a different delimiter.'],
      ['Imports and migrations', 'Preparing CSV for a CRM, shop or newsletter tool that expects a set format.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Convert another file'
  },
  'exam-photo-signature-resizer': {
    seoTitle: 'Photo and Signature Resizer for Exam Forms (IBPS, SSC, NEET)',
    h1: 'Photo and Signature Resizer for Exam Forms',
    lead: 'Choose your exam, add your photo or signature, and download a JPG with the right pixels and KB. Sizes for IBPS, SSC CGL, UPSC, NEET UG, JEE Main, CUET UG and UGC-NET come from the official notices. Your images never leave your device.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Sizes from official notices', 'Every preset was read in the exam body\u2019s own document, which is named next to the size.'],
      ['zap', 'Pixels and KB together', 'The file gets the right width, height and a size between the smallest and largest KB allowed.'],
      ['layers', 'Clean signatures', 'Shadows and yellow paper turn white, the ink gets darker, and the signature is cropped for you.'],
      ['monitor', 'Nothing is uploaded', 'Your photo and signature are personal data. They are processed only on your device.']
    ],
    features: ['IBPS, SSC, UPSC, NEET, JEE, CUET and UGC-NET', 'Photo, signature, thumb impression and declaration', 'Automatic signature crop', 'White paper and darker ink', 'Move, zoom, rotate and straighten', 'Custom size for any other form'],
    useCases: [
      ['Bank exams', 'All four IBPS images: photo, signature, left thumb impression and handwritten declaration.'],
      ['SSC applications', 'A signature between 10 and 20 KB in the wide shape the notice asks for.'],
      ['Entrance tests', 'Photo and signature files for NEET UG, JEE Main, CUET UG and UGC-NET.'],
      ['State and college forms', 'Any other form: type in the width, height and KB limits it gives.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Make another file'
  },
  'passport-photo-maker': {
    seoTitle: 'Free Passport Photo Maker Online – Create Passport & ID Photos',
    h1: 'Passport Photo Maker Online',
    lead: 'Make a passport, visa or ID photo at home. Choose the country, let the face guide size and centre your photo, switch to a plain background if you need one, and print a sheet of copies at the exact size. Your photo never leaves your device.',
    variant: 'A', accent: '#22d3ee',
    benefits: [
      ['gem', 'Official sizes', 'Presets for India, the US, the UK, Canada, Australia, Schengen and more, each with its head-size rule and source.'],
      ['monitor', 'Nothing is uploaded', 'Face detection, background removal and the print sheet are all made in your browser.'],
      ['layers', 'Print-ready sheets', 'A4, 4 × 6 in or custom paper, filled automatically, with crop marks, as PDF, JPG or PNG.'],
      ['zap', 'Guided positioning', 'The face guide sizes and centres your head and checks the result as you move the photo.']
    ],
    features: ['Country and document presets', '300, 600 or custom DPI', 'Face-guided crop, zoom and rotate', 'White, light blue, grey or custom background', 'Brightness, contrast, exposure and sharpness', 'A4 and 4 × 6 photo sheets and PDF'],
    useCases: [
      ['Passport renewal', 'Printing two identical photos at the right size instead of visiting a studio.'],
      ['Visa applications', 'Making a Schengen, US or China visa photo with the required background.'],
      ['Online applications', 'Saving a photo in the exact pixel size a portal asks for, such as 630 × 810 px.'],
      ['ID cards and forms', 'Photos for driving licences, student cards and exam forms in a custom size.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Make another photo'
  },
  'pdf-to-word': {
    seoTitle: 'PDF to Word Converter Online Free – Convert PDF to DOCX',
    lead: 'Turn a PDF into a Word document you can edit: real paragraphs, headings, tables and images, not pictures of pages. Scanned pages are read with OCR, and the whole conversion happens on your device.',
    variant: 'A', accent: '#60a5fa',
    benefits: [
      ['gem', 'Real Word text', 'Paragraphs, headings and tables are written as editable Word content, not as pictures of pages.'],
      ['monitor', 'Nothing is uploaded', 'The PDF is read and converted in your browser. It never reaches a server.'],
      ['layers', 'Layout rebuilt', 'Font sizes, bold and italic, alignment, tables, images, headers, footers and two-column pages carry over.'],
      ['zap', 'Scans too', 'Pages without text are recognised with OCR, so scanned PDFs become editable as well.']
    ],
    features: ['Editable .docx output', 'Headings, bold, italic and font sizes', 'Tables with borders and merged cells', 'Images, headers, footers and page numbers', 'Two-column layouts', 'OCR for scanned pages'],
    useCases: [
      ['Updating an old document', 'Getting a report or policy back into Word when only the PDF is left.'],
      ['Editing a CV', 'Changing a CV that was saved as PDF without retyping it.'],
      ['Reusing text from scans', 'Recognising a scanned letter so it can be quoted or corrected.'],
      ['Working on contracts', 'Proposing changes to a PDF agreement in Word with tracked changes.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Convert another PDF'
  },
  'invoice-generator': {
    seoTitle: 'Free Invoice Generator Online – Create & Download PDF Invoices',
    h1: 'Free Invoice Generator Online',
    lead: 'Fill in your details, add line items and download a professional invoice as a real PDF. Tax, discounts, GST and totals are calculated for you as you type, and nothing leaves your device.',
    variant: 'A', accent: '#a78bfa',
    benefits: [
      ['zap', 'Totals worked out for you', 'Discounts, charges, tax and balance due update as you type, with exact decimal arithmetic and a step-by-step breakdown.'],
      ['layers', 'GST-ready templates', 'Four print-ready designs, including an Indian GST tax invoice with CGST, SGST or IGST, HSN/SAC codes and a tax summary.'],
      ['gem', 'A real PDF', 'Selectable, searchable text with embedded fonts, sharp vector lines and your logo, signature and stamp at full quality.'],
      ['monitor', 'Nothing is uploaded', 'Invoices, customers and bank details stay on your device. Drafts are saved in your browser, not on a server.']
    ],
    features: ['Unlimited line items with discounts and tax', 'Indian GST: CGST + SGST or IGST', 'Nine currencies plus custom ones', 'Logo, signature and stamp', 'Drafts, duplicates and automatic numbering', 'Multi-page A4 PDF with page numbers'],
    useCases: [
      ['Freelancers', 'Billing clients for hours, projects or retainers, with your bank or UPI details on the invoice.'],
      ['Small businesses in India', 'Issuing GST tax invoices with HSN/SAC codes and CGST, SGST or IGST.'],
      ['International clients', 'Invoicing in dollars, euros, pounds, dirhams or yen with the right symbols and decimals.'],
      ['Shops and agencies', 'Keeping numbered invoices as drafts on one computer and printing or emailing the PDF.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Create another invoice'
  },
  'edit-pdf': {
    seoTitle: 'Edit PDF Online Free – Edit Text, Add Text & Images',
    h1: 'Edit PDF Online – Add Text & Images',
    lead: 'Change the words in a PDF, add your own text and drop in images, then download a real edited PDF. Text you edit is replaced in the file itself, not hidden under a white box, and everything happens on your device.',
    variant: 'A', accent: '#a78bfa',
    benefits: [
      ['gem', 'Real text edits', 'Existing text is replaced in the page itself, in the original font where possible, instead of being hidden under a white box.'],
      ['monitor', 'Nothing is uploaded', 'The PDF is opened, edited and saved in your browser. Your document and images never reach a server.'],
      ['layers', 'Text, images and layers', 'Add text boxes and JPG, PNG or WebP images, then move, resize, rotate, fade, reorder and duplicate them.'],
      ['zap', 'Honest about limits', 'Each line shows whether it can be edited. Scanned pages and unusual fonts are explained, with a clearly labelled overlay option.']
    ],
    features: ['Edit existing PDF text where supported', 'Add text boxes with fonts, styles and alignment', 'Insert JPG, PNG and WebP images', 'Move, resize and rotate anything', 'Layers, undo, redo and keyboard shortcuts', 'Works with password-protected PDFs'],
    useCases: [
      ['Fix a typo or a date', 'Correcting a name, number or date in a PDF when the original document is not to hand.'],
      ['Fill in a non-fillable form', 'Typing answers onto a form that was saved as a plain PDF.'],
      ['Add a logo or stamp', 'Placing a logo, photo, stamp or signature image on a page.'],
      ['Annotate a handout', 'Adding notes, labels or headings to slides, worksheets and reports.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Edit another PDF'
  },
  'add-page-numbers-watermark-pdf': {
    seoTitle: 'Add Page Numbers & Watermark to PDF Online Free',
    lead: 'Number the pages of a PDF and add a watermark such as CONFIDENTIAL, DRAFT or your logo. The preview shows the real finished page while you change the settings, and nothing is uploaded.',
    variant: 'A', accent: '#a78bfa',
    benefits: [
      ['gem', 'Preview equals download', 'Each preview is a real PDF page made with your settings by the same code as the download, so what you see is what you get.'],
      ['monitor', 'Nothing is uploaded', 'The PDF is opened, previewed and changed in your browser. It never reaches a server.'],
      ['layers', 'Numbers and watermark together', 'Add page numbers, a text or image watermark, or both, in one pass.'],
      ['zap', 'The rest stays the same', 'Text stays selectable, links keep working and page sizes do not change.']
    ],
    features: ['Four number formats and six positions', 'Skip the cover, start at any number', 'Number only selected pages', 'Text or image watermark with transparency', 'Diagonal, centred, custom or tiled', 'In front of or behind the content'],
    useCases: [
      ['Reports and theses', 'Adding “Page 1 of 24” to a document assembled from several files.'],
      ['Drafts for review', 'Marking every page DRAFT or CONFIDENTIAL before sending it out.'],
      ['Client proofs', 'Putting a faint logo across a portfolio or quote so it is clear who made it.'],
      ['Court and office bundles', 'Numbering pages so everyone can refer to the same page in a meeting.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Edit another PDF'
  },
  'sign-pdf': {
    seoTitle: 'Sign PDF Online Free – Add Your Signature to PDF | Tarumak Studio',
    lead: 'Add your signature to a PDF without printing it. Draw it, type it or upload a picture of it, place it on the page and download the signed copy. The document never leaves your device.',
    variant: 'A', accent: '#a78bfa',
    benefits: [
      ['monitor', 'Nothing is uploaded', 'The PDF is opened, shown and signed in your browser. Your document and signature never reach a server.'],
      ['layers', 'Three ways to sign', 'Draw with a mouse, finger or pen, type your name in a handwriting style, or upload a photo or scan of your real signature.'],
      ['gem', 'Exact placement', 'Move, resize and rotate the signature on the page. It lands in the file exactly where you see it, at any zoom.'],
      ['zap', 'The rest stays the same', 'Text, links and page sizes are kept and the text stays selectable. The signature is added on top.']
    ],
    features: ['Draw, type or upload a signature', 'Transparent background for uploaded signatures', 'Move, resize and rotate on the page', 'Several signatures and initials', 'Copy a signature to many pages', 'Works with password-protected PDFs'],
    useCases: [
      ['Forms and applications', 'Signing a consent form, an application or a declaration that must be returned as a PDF.'],
      ['Freelance paperwork', 'Signing quotes, delivery notes and simple agreements without printing and scanning.'],
      ['Initials on every page', 'Adding initials to each page of a longer document in one step.'],
      ['Approvals', 'Marking an invoice, timesheet or report as approved with your signature.']
    ],
    howTo: [],
    tips: [],
    ctaVerb: 'Sign another PDF'
  },
  'pdf-merger': {
    hero: 'workflow', heroVariant: 'stack', variant: 'D', accent: '#a78bfa',
    benefits: [
      ['zap', 'Merge as many as you need', 'No arbitrary two-file limit \u2014 add every PDF you need combined into one.'],
      ['layers', 'Reorder before you merge', 'Move any file up or down with one click until the order is right \u2014 no need to re-drop files to fix a mistake.'],
      ['monitor', 'Processed on your device', 'Merging happens locally in your browser using pdf-lib \u2014 your files are never uploaded to a server.'],
      ['gem', 'One clean output file', 'The merged PDF keeps every page from every source file, in the order you set.']
    ],
    features: ['Unlimited files per merge', 'One-click reorder (move up/down)', 'Remove a file before merging', 'No sign-up required', 'Works in any modern browser', 'No file uploaded to a server'],
    useCases: [
      ['Tax and financial documents', 'Combining several statements or receipts into one file for an accountant.'],
      ['Client proposals', 'Merging a cover letter, the proposal itself, and an appendix into one document.'],
      ['Contracts with attachments', 'Keeping a signed contract and its exhibits together as a single file.'],
      ['Multi-part reports', 'Combining separately-authored sections into one final report.']
    ],
    howTo: [
      ['Drop in two or more PDF files', 'Add every file you want combined \u2014 nothing is uploaded to a server.'],
      ['Check the order', 'Files list in the order you added them, each showing its position.'],
      ['Reorder if needed', 'Use the up/down arrows on any file to move it \u2014 no need to start over.'],
      ['Merge and download', 'The combined PDF downloads instantly, with every page in the order you set.']
    ],
    ctaVerb: 'Merge another set of PDFs'
  },

  'json-formatter': {
    hero: 'code', variant: 'C', accent: '#34d399',
    benefits: [
      ['zap', 'Format, minify or validate', 'One tool for all three \u2014 not a separate page for each.'],
      ['monitor', 'Processed on your device', 'Your JSON is validated and formatted locally in the browser \u2014 never sent to a server.'],
      ['layers', 'Errors point to the real problem', 'Validation catches malformed JSON before you waste time debugging the wrong thing.'],
      ['gem', 'No account, no size limit', 'Paste JSON of any size, as many times as you need, with no sign-up.']
    ],
    features: ['Format (beautify) with 2-space indent', 'Minify for production use', 'Live validation as you type', 'No sign-up required', 'Works offline after first load', 'No usage limit'],
    useCases: [
      ['API response debugging', 'Turning a one-line API response into something you can actually read and reason about.'],
      ['Config file cleanup', 'Reformatting a config file someone else minified, so you can safely edit it.'],
      ['Webhook payload inspection', 'Reading through incoming JSON from a third-party integration during debugging.'],
      ['Trimming before production', 'Minifying a finished config or data file to shave bytes before deployment.']
    ],
    tips: [
      'Format first, read the structure, then decide what to change \u2014 it is much easier to spot a misplaced bracket in indented JSON.',
      'Keep the minified version for production and the formatted version for your own editing \u2014 the tool switches between them instantly, so there is no reason to keep only one.',
      'If validation fails, check the very start of the file first \u2014 a stray character there is the single most common cause.'
    ],
    mistakes: [
      'Trailing commas after the last item in an object or array \u2014 valid in JavaScript object literals, invalid in JSON.',
      'Smart/curly quotes from a word processor instead of straight quotes \u2014 an easy way to accidentally break otherwise-correct JSON.',
      'Forgetting to re-minify after a manual edit to an already-minified file, leaving inconsistent formatting in production.'
    ],
    ctaVerb: 'Format more JSON'
  },

  'og-image-gen': {
    hero: 'live', heroVariant: 'social-card', variant: 'B', accent: '#fb923c',
    benefits: [
      ['zap', 'Live canvas preview', 'Every change \u2014 title, colors, logo text \u2014 redraws the preview instantly, at the real 1200\\u00d7630 OG size.'],
      ['gem', 'Full brand control', 'Set your own background, accent and text colors, plus a logo wordmark \u2014 not a fixed template with one swappable headline.'],
      ['monitor', 'Built on your device', 'The image is drawn locally on an HTML canvas \u2014 nothing about your title or branding is sent to a server.'],
      ['layers', 'Correct dimensions, every time', 'Ships at exactly 1200\\u00d7630 \u2014 the size link previews actually expect, so it never displays cropped oddly.']
    ],
    features: ['Live 1200\\u00d7630 canvas preview', 'Custom background, accent & text color', 'Optional logo wordmark', 'Automatic title word-wrap', 'No sign-up required', 'PNG download'],
    useCases: [
      ['Blog post link previews', 'A consistent-looking card whenever a post gets shared on social media or Slack.'],
      ['Landing page shares', 'A branded preview image instead of whatever a platform picks by default.'],
      ['Client site deliverables', 'A quick OG image for a client site that does not have design software on hand.'],
      ['A/B testing headlines', 'Generating a few variants quickly to see which preview gets more clicks.']
    ],
    comparisonIntro: 'A page with no Open Graph image gets a blank or randomly-cropped preview when shared \u2014 one with a proper 1200\\u00d7630 card looks intentional wherever it is linked.',
    ctaVerb: 'Create another OG image'
  },

  'word-to-pdf': {
    hero: 'convert', variant: 'B', accent: '#a3e635',
    benefits: [
      ['zap', 'Instant conversion', 'Converts the moment you drop a .docx file \u2014 no email-when-ready wait.'],
      ['gem', 'Formatting mostly survives', 'Headings, bold, italic, lists and tables carry through \u2014 built on mammoth.js, not a screenshot of the page.'],
      ['monitor', 'Processed on your device', 'Your document is converted locally in the browser and never uploaded to a server.'],
      ['shield', 'No account, ever', 'Open the tool and convert immediately \u2014 no sign-up required.']
    ],
    features: ['Preserves headings, lists & tables', 'No file uploaded to a server', 'No sign-up required', 'Works in any modern browser', 'No watermark added', '.docx input only'],
    useCases: [
      ['Job applications', 'Sending a resume as a PDF so formatting cannot shift on someone else\u2019s machine.'],
      ['Client deliverables', 'Handing off a document in a format the client cannot accidentally edit.'],
      ['Archiving', 'Converting an old Word file into a more durable, widely-readable format.'],
      ['Submission portals', 'Meeting a "PDF only" requirement on a form or application.']
    ],
    comparisonIntro: 'A .docx file can shift its layout depending on the fonts installed on whoever opens it; a PDF looks identical everywhere it is opened.',
    ctaVerb: 'Convert another document'
  }
};

if (typeof module !== 'undefined') module.exports = { CAT_DEFAULTS, WORKFLOW_NEXT, TOOL_META, slugHash, seededPick };
