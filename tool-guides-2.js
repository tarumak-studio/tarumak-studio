/* tool-guides-2.js — more page-specific text; see tool-guides.js for the rules. */
'use strict';
module.exports = {
  /* ── Images ── */
  'image-compressor': {
    lead: 'Make images much smaller without making them look worse. Smart mode tests each image and keeps the smallest file that still looks the same, PNGs shrink like with TinyPNG, and you can compare before and after. Everything runs on your device.',
    data: {"title": "Real results: five images, before and after", "intro": "We ran five typical files through this tool with the Balanced goal, once in their own format and once as WebP.", "head": ["Image", "Before", "Same format", "As WebP"], "rows": [["Small photo of a cat, JPG, 514 × 510 px", "125 KB", "104 KB (17% smaller)", "69 KB (45% smaller)"], ["4K landscape, JPG, 3840 × 2400 px", "1.32 MB", "346 KB (74% smaller)", "187 KB (86% smaller)"], ["Social media post with a photo, PNG, 1080 × 1350 px", "1.11 MB", "Original kept", "112 KB (90% smaller)"], ["Website screenshot with colour gradients, PNG, 1270 × 760 px", "275 KB", "Original kept", "35 KB (87% smaller)"], ["Logo, PNG, 381 × 381 px", "10.8 KB", "9.9 KB (9% smaller)", "3.7 KB (66% smaller)"]], "note": "What this shows: if your image is a PNG with a photo or gradients in it, changing the format to WebP saves far more than any PNG compression. With the Smallest file goal, the same screenshot stayed a PNG and shrank to 109 KB, using 32 colours. Your own results depend on the picture and on how it was saved before."},
    howTo: [
      ['Add your images', 'Drop in up to 200 JPG, PNG, WebP, AVIF or BMP files, or paste one with Ctrl + V. Compression starts at once.'],
      ['Choose a goal', 'Smart compression with Balanced suits most uses. Choose Best quality for photos you zoom into, or Smallest file for strict upload limits. Manual quality is there if you prefer a fixed number.'],
      ['Set format and size if needed', 'Keep the original format or switch to JPG, WebP or PNG, and reduce the longest side to, for example, 1920 pixels.'],
      ['Check the result', 'Each row shows the size before and after, the quality used and how similar the result is. Press Compare to drag a divider over the image at up to 200%.'],
      ['Download', 'Download images one by one or all together as a ZIP file.']
    ],
    sections: [
      ["Start with the format, then the quality", "Ask what is in the picture. A photo, or a design with a photo in it, belongs in JPG or WebP. Flat graphics with few colours suit PNG. In our tests the choice of format made a much bigger difference than the quality setting."],
      ['A quality chosen for each image', 'A single quality setting is too much for some images and too little for others. Smart mode tries several qualities per image, compares each result with the original using SSIM, a standard similarity measure, and keeps the smallest one that still passes. A minimum quality per goal protects fine texture that a similarity score can miss.'],
      ['PNG compression that really works', 'Saving a PNG again rarely makes it smaller. Here the image is reduced to a palette of up to 256 well-chosen colours, with gentle dithering, and written as a compact indexed PNG, the method TinyPNG made popular. Flat graphics with few colours can shrink by 50 to 80%, and transparency is kept. Files that were already optimised, and screenshots with photos or gradients, gain much less.'],
      ['Never larger than before', 'If a file cannot get smaller in its own format, because it was already compressed hard, you get the original back, marked as already optimised. A photo saved as PNG is reported with a tip to save it as WebP or JPG instead.'],
      ['Resize and compress together', 'A 4000-pixel photo shown 1200 pixels wide wastes most of its data. Setting a longest side reduces the size in sharp, high-quality steps before compressing, which often saves more than compression alone.'],
      ['Private by design', 'Photos, screenshots and documents stay on your device. They are opened, compressed and zipped in your browser, and the downloaded files contain no EXIF data or GPS location.']
    ],
    faq: [
      ['How does Smart compression choose the quality?', 'For every image it tries several qualities, decodes each result and compares it with the original using SSIM, a standard measure of how similar two images look. It keeps the smallest file that stays above the similarity level of your goal, and never goes below a minimum quality that protects fine detail such as skin and hair.'],
      ['Which goal should I choose?', 'Balanced suits websites, e-mail and social media: at normal size the result looks the same as the original. Best quality is for photos you will zoom into or print. Smallest file is for uploads with tight limits, where slight softening of fine detail is acceptable.'],
      ['Can it make PNG files smaller?', 'Yes. Like TinyPNG, it reduces a PNG to a palette of up to 256 colours and writes a new, compact PNG, which can save 50 to 80% on flat graphics that were never optimised. Transparency is kept. If an image has 256 colours or fewer, this is lossless.'],
      ['Why was my file kept as it is?', 'If compressing would make a file larger, or a PNG photo cannot be reduced to a palette without visible banding, you get the original back, marked as already optimised. For a photo saved as PNG, choose WebP or JPG as the output format to make it much smaller.'],
      ['Will compressed images look worse?', 'With Balanced or Best quality, differences are not visible at normal viewing size. Use Compare to check: drag the divider over the image and zoom to 100% or 200%.'],
      ['Can I compress many images at once?', 'Yes, up to 200 at a time. Each one gets its own quality, and you can download them one by one or all together as a ZIP file.'],
      ['Can I resize images while compressing?', 'Yes. Set a longest side such as 1920 or 1280 pixels. Images are only made smaller, never enlarged, which often saves far more than compression alone.'],
      ['Is my image uploaded?', 'No. Everything happens in your browser. The images never leave your device, and closing the page removes them.'],
      ['Which formats are supported?', 'JPG, PNG, WebP, AVIF and BMP can be added. Results can be saved as the same format, JPG, WebP, PNG, or AVIF where the browser can create it. HEIC photos need converting with HEIC to JPG first, and GIFs have their own GIF Compressor.'],
      ['Are EXIF data and location removed?', 'Yes. The compressed file contains only the image, so camera details and GPS location are removed. Photos are turned upright first, using their orientation information.'],
      ['How do I get a file under an exact size, such as 50 KB?', 'Use Compress Image to Exact KB. It searches for the best quality that fits your size limit exactly.']
    ]
  },

  'image-cropper': {
    lead: 'Crop any picture to exactly what you need: drag the box, pick a ratio or a social media size, or type the pixels. Rotate, straighten or crop to a circle, then save as JPG, PNG or WebP. Your image never leaves your device.',
    data: {"title": "How much of your photo does each shape keep?", "intro": "Worked out for a typical 12-megapixel phone photo of 4000 × 3000 pixels, held sideways. The last column is the largest sharp print at 300 DPI.", "head": ["Shape", "Largest crop", "Photo kept", "Sharp print up to"], "rows": [["1:1 square", "3000 × 3000 px", "75%", "10 × 10 in"], ["4:5 portrait", "2400 × 3000 px", "60%", "8 × 10 in"], ["9:16 Story", "1687 × 3000 px", "42%", "5.6 × 10 in"], ["16:9 wide", "4000 × 2250 px", "75%", "13.3 × 7.5 in"], ["3:2 photo print", "4000 × 2667 px", "89%", "13.3 × 8.9 in"], ["21:9 banner", "4000 × 1714 px", "57%", "13.3 × 5.7 in"]], "note": "A Story made from a sideways photo loses more than half of the picture. If you know the photo is for a Story, turn the phone upright: then the same crop keeps 75%."},
    howTo: [
      ['Open an image', 'Drop in a JPG, PNG, WebP, AVIF, GIF or BMP, click to browse, or paste one with Ctrl + V.'],
      ['Choose a shape or size', 'Pick Free, a ratio such as 1:1 or 16:9, a custom ratio, or a preset such as Instagram portrait or YouTube thumbnail. Circle makes a round crop.'],
      ['Place the crop', 'Drag the box to move it, drag a handle to resize it, or draw a new box. For exact results, type X, Y, width and height in pixels.'],
      ['Rotate or straighten if needed', 'Turn the image 90°, flip it, or use the Straighten slider to level a tilted horizon.'],
      ['Choose the output and download', 'Keep the crop size or resize to a set size, pick JPG, PNG or WebP and the quality, check the preview, then download or copy it.']
    ],
    sections: [
      ["Decide where it will be seen before you crop", "Cropping throws pixels away for good, so crop from the original each time instead of cropping a crop. If one photo has to work as a square and as a Story, keep the subject in the middle and leave free space around it."],
      ['An exact copy of your pixels', 'When you only crop, the result is cut straight from the original pixels, without resampling, so nothing gets softer. Large photos are shown smaller on screen, but the crop always uses the full-resolution image.'],
      ['Ready-made sizes for social media and print', 'Presets set the shape and the final size at once: 1080 × 1080 and 1080 × 1350 for Instagram, 1080 × 1920 for Stories and Reels, 1280 × 720 for YouTube thumbnails, banners for X and LinkedIn, and 6 × 4, 5 × 7, 8 × 10 and A4 prints at 300 DPI, with the DPI written into the file.'],
      ['Straighten without empty corners', 'Turning a photo by a few degrees leaves blank corners in most editors. Here the crop box is kept inside the rotated photo, and when you straighten it the box becomes the largest one that fits.'],
      ['Circle crops for profile pictures', 'Choose Circle to cut a round image with a transparent background, saved as PNG or WebP. Most sites show profile pictures as circles, and this lets you see exactly what will be visible.'],
      ['Which shape for what', '1:1 for profile pictures and product tiles, 4:5 for Instagram portrait posts, 9:16 for Stories, 16:9 for video thumbnails and wide headers, 3:2 for 6 × 4 inch prints and 4:3 for presentations.']
    ],
    faq: [
      ['Does cropping reduce quality?', 'No, if you keep the size. Without straightening or resizing, the crop is an exact copy of the original pixels. PNG stays lossless; JPG and WebP are saved once more at the quality you choose (92% by default), which is not visible in normal use.'],
      ['Can I type exact pixel values?', 'Yes. Enter X, Y, width and height in pixels, or set an output size such as 1080 × 1080 and the crop box takes that shape.'],
      ['Which aspect ratios and presets are there?', 'Free, the original ratio, 1:1, 4:5, 3:4, 2:3, 9:16, 16:9, 4:3, 3:2, 21:9 and any custom ratio, plus presets for Instagram, Stories, YouTube, X, LinkedIn, Pinterest, link previews, prints at 300 DPI and wallpapers.'],
      ['Can I crop to a circle?', 'Yes. Choose Circle for a round crop with a transparent background, ideal for profile pictures. Saved as JPG, the corners are filled with a colour you pick.'],
      ['Can I rotate or straighten a photo?', 'Yes. Turn it 90° either way, flip it, or straighten it by up to 45°. While straightening, the crop box stays inside the photo, so there are no empty corners.'],
      ['Is my image uploaded?', 'No. The image is opened and cropped in your browser and never leaves your device.'],
      ['Is transparency kept?', 'Yes, when you save as PNG or WebP. JPG has no transparency, so transparent areas are filled with the background colour you choose.'],
      ['Which formats can I open?', 'JPG, PNG, WebP, AVIF, GIF (first frame) and BMP. You can also paste an image with Ctrl + V. HEIC photos must be converted to JPG first.'],
      ['Are EXIF data and location kept?', 'No. The cropped file contains only the image, so camera details and GPS location are removed. The photo is turned upright first, using its orientation information.'],
      ['Can I undo a change?', 'Yes. Undo and Redo cover moves, resizes, ratios, rotation and straightening. Ctrl + Z and Ctrl + Y work too.']
    ]
  },

  'jpg-to-png': {
    lead: 'Save JPG pictures as PNG when a program insists on it, or before editing, so that repeated saving no longer adds compression damage. Several files can be converted together.',
    howTo: [
      ['Drop your JPG files', 'They are converted as soon as you add them.'],
      ['Check the list', 'Each row shows the old and the new size.'],
      ['Download', 'One by one, or all in a row.']
    ],
    sections: [
      ['What PNG does and does not improve', 'PNG stores every pixel as it is now. It stops further loss, but it cannot bring back detail that JPG compression already removed, and it does not make a blurred picture sharper.'],
      ['Expect big files', 'A photo can become five to ten times larger. That is normal for PNG and the reason photos on the web are rarely published in it.'],
      ['No automatic transparency', 'The white background of a JPG logo stays white. To cut it out use the Background Remover, which saves a transparent PNG.'],
      ['Good reasons to convert', 'Adding text or layers in an editor, screenshots you will annotate several times, or upload forms that accept only PNG.']
    ],
    faq: [
      ['Is there a quality setting?', 'No. PNG is lossless.'],
      ['Will the picture look different?', 'It looks the same as the JPG you put in.'],
      ['Can I make the PNG smaller?', 'Reduce its dimensions, or use WebP if your site allows it.'],
      ['Is rotation from the camera respected?', 'Yes, the picture is saved the right way up.']
    ]
  },
  'png-to-jpg': {
    lead: 'Turn heavy PNG files into compact JPGs for e-mail, forms and documents. Set the quality once and convert as many as you need.',
    howTo: [
      ['Set the quality', '50% to 100%; 92% is the starting value.'],
      ['Drop PNG files', 'Conversion starts straight away.'],
      ['Download the JPGs', 'Individually or all together.']
    ],
    sections: [
      ['Photos yes, line art no', 'Photographs saved as PNG can shrink by 80% or more. Screenshots with text, diagrams and logos often get fuzzy edges in JPG and sometimes even grow. For those keep PNG or use PNG to WebP.'],
      ['What happens to transparency', 'JPG has none, so transparent areas become white. If your logo will sit on a coloured page, that white box will be visible.'],
      ['Choosing the quality', 'Use 90% or more for printing, 80% for web pages and 60 to 70% for quick previews. Compare the sizes shown in the list.']
    ],
    faq: [
      ['Can I choose another background colour?', 'Here it is always white. The Universal Image Converter lets you pick one.'],
      ['Why is my JPG larger than the PNG?', 'The PNG had only a few colours, which PNG compresses very well. Keep the PNG.'],
      ['Can I go back to PNG later?', 'You can convert, but the detail lost in JPG does not return. Keep the original.'],
      ['Are many files saved as a ZIP?', 'No, one after another. The Universal Image Converter makes ZIP files.']
    ]
  },
  'jpg-to-webp': {
    lead: 'Make photos for your website lighter by saving them as WebP. At similar visible quality a WebP file is usually a quarter to a third smaller than the JPG.',
    howTo: [
      ['Choose a quality', 'Start at 80 to 85% for web pages.'],
      ['Add your JPG files', 'A whole gallery is fine.'],
      ['Compare and download', 'Every row shows both sizes.']
    ],
    sections: [
      ['Start from the original', 'Converting a JPG that was already squeezed hard carries its blocks into the WebP and saves little. Use the photo from the camera or the stock site.'],
      ['Why it helps a website', 'Pictures are normally the heaviest part of a page. Lighter ones improve Largest Contentful Paint, one of the Core Web Vitals, especially on mobile connections.'],
      ['Publishing it', 'All current browsers show WebP. For very old ones add a JPG through the HTML picture element. WordPress and most shop systems accept WebP uploads directly.'],
      ['Even smaller', 'AVIF often beats WebP. The Universal Image Converter can create it, at the cost of a slower conversion.']
    ],
    faq: [
      ['Do I lose quality?', 'A little, as in any lossy saving. At 85% it is hard to see.'],
      ['Can the WebP be larger?', 'Yes, with high settings on a heavily compressed JPG. Then lower the quality or keep the JPG.'],
      ['Does it work in Safari?', 'Safari shows WebP but cannot create it with this tool. Use the Universal Image Converter there.'],
      ['Is camera information kept?', 'No, only the picture.']
    ]
  },
  'webp-to-png': {
    lead: 'Open WebP pictures in programs that do not know the format. PNG keeps the transparency and every pixel, which makes it the safe choice for logos, stickers and graphics you want to edit.',
    howTo: [
      ['Drop WebP files', 'One or several; they are converted immediately.'],
      ['Download the PNGs', 'Separately or with Download all.']
    ],
    sections: [
      ['PNG or JPG?', 'Choose PNG for anything with transparent areas, text or flat colours. Choose WebP to JPG for ordinary photos, where PNG would be many times larger.'],
      ['Nothing is lost in this step', 'PNG is lossless, so the result matches the WebP as decoded by your browser. Damage from an earlier lossy WebP stays visible, but no more is added.'],
      ['Animated stickers', 'Only the first frame is saved. To keep movement you need a video or GIF tool; a still PNG cannot hold it.'],
      ['Using stickers elsewhere', 'Chat stickers are usually 512 × 512 px WebP files with transparency. As PNG they can be placed in slides, documents and design programs.']
    ],
    faq: [
      ['Is transparency preserved?', 'Yes, including soft edges.'],
      ['Why is the PNG so much bigger?', 'WebP compresses far better. Size is the price of a lossless, widely supported file.'],
      ['Can I convert many at once?', 'Yes.'],
      ['Can I set the size?', 'Not here. Use the Image Resizer, or resize during conversion in the Universal Image Converter.']
    ]
  },
  'png-to-svg': {
    lead: 'Trace a logo, icon or signature into an SVG that stays sharp at any size and can be recoloured. The tool finds the main colours and draws the outline of each as an editable shape.',
    howTo: [
      ['Load the image', 'PNG, WebP or JPG. Clean, flat artwork works best.'],
      ['Choose the number of colours', '2 to 16. Use as few as the design really has.'],
      ['Set detail and curves', 'Simple, Balanced or Detailed; smooth curves keep real corners sharp.'],
      ['Trace and compare', 'Original and SVG appear side by side.']
    ],
    sections: [
      ['Why few colours are better', 'Soft edges in a picture contain dozens of in-between shades. Asking for 16 colours in a two-colour logo creates thin slivers around every shape. Start with the true number and add one only if something is missing.'],
      ['Use a large source', 'Tracing follows pixels. A 100 px icon gives a bumpy outline, a 1,000 px version of the same icon gives a smooth one.'],
      ['Photos are not suitable', 'A photo turns into a poster-like picture with large files and no extra sharpness. Keep photos as JPG, WebP or AVIF.'],
      ['Editing the result', 'Each colour is one path with its own fill, including holes such as the inside of an O. Open the file in Illustrator, Inkscape or Figma, or change the colour codes in a text editor.']
    ],
    faq: [
      ['Is it just a PNG inside an SVG?', 'No. The shapes are real vector paths.'],
      ['Is transparency kept?', 'Yes, transparent areas are not traced.'],
      ['Can it recognise text?', 'Letters become shapes, not editable text.'],
      ['Can I use it for a cutting machine?', 'Often, with two colours and Simple detail. Check the paths in your cutter’s software.']
    ]
  },
  'svg-to-jpg': {
    lead: 'Turn a vector drawing into a picture that documents, e-mails and social networks accept: JPG with a white background, or PNG with transparency, from 256 to 2048 pixels wide.',
    howTo: [
      ['Choose JPG or PNG', 'JPG has a quality slider, PNG keeps transparency.'],
      ['Pick the width', '256, 512, 1024 or 2048 px. The height follows the drawing.'],
      ['Drop your SVG files', 'Changing a setting converts them again.'],
      ['Download', 'Each file has its own button.']
    ],
    sections: [
      ['Pick the size you need now', 'An SVG can be enlarged without limit, a JPG cannot. Choose the largest size you will use, such as 2048 px for a slide or a print.'],
      ['Missing fonts', 'If the SVG names a font that is not on your device, another one is used. Convert text to outlines in your design program before exporting the SVG.'],
      ['Missing pictures', 'Images and style sheets linked from other addresses are blocked inside an SVG for safety. Embed them before converting.'],
      ['JPG or PNG?', 'Logos and icons belong in PNG: sharp edges, no white box. Choose JPG for illustrations with gradients or when a form asks for it.']
    ],
    faq: [
      ['Why is the background white?', 'JPG cannot be transparent. Select PNG to keep it.'],
      ['Can I enter any width?', 'No, there are four sizes. The Image Resizer does exact values afterwards.'],
      ['My SVG comes out square or distorted. Why?', 'It probably has no width, height or viewBox, so the proportions are unknown. Add a viewBox.'],
      ['Can I convert several files?', 'Yes, drop them together.']
    ]
  },
  'watermark-image': {
    lead: 'Mark a picture with your name or logo before you share it. Place the mark in a corner, in the centre or repeated across the image, and control its size, strength and angle.',
    data: {"title": "What size should the mark be?", "intro": "The size slider is a percentage of the picture’s width, so the mark looks the same on a small copy and on the original. This is how tall the text appears when the picture fills a phone screen 390 pixels wide.", "head": ["Slider", "Text height on a phone", "A logo takes up", "Good for"], "rows": [["2%", "8 px, too small to read", "8% of the width", "Large prints only"], ["3%", "12 px, just readable", "12% of the width", "A quiet signature in a corner"], ["5% (start value)", "20 px, easy to read", "20% of the width", "Social media posts"], ["8%", "31 px", "32% of the width", "Previews for clients"], ["14%", "55 px, dominates the picture", "56% of the width", "Samples that must not be used"]], "note": "A logo is always four times as wide as the text is tall."},
    howTo: [
      ['Open your image', 'JPG, PNG or WebP. The preview updates with every change.'],
      ['Type a text or choose a logo', 'A logo replaces the text. Transparent PNG or SVG logos look best.'],
      ['Adjust it', 'Position, size, opacity, rotation and text colour.'],
      ['Download', 'The file keeps its original format and dimensions.']
    ],
    sections: [
      ["What happens to the file size", "In our tests a JPG photo did not grow: 125 KB became 104 KB with a mark in the corner and 108 KB with a tiled one, because it is saved again at 92%. PNG files grew by 40% or more, from 1.11 MB to 1.57 MB for a social media post and from 275 KB to 551 KB for a screenshot. Run a PNG through the Image Compressor as WebP afterwards."],
      ["Where to put it", "Place the mark over something with detail, such as fabric, leaves or a wall with texture. On an empty sky or a plain background it can be painted out in seconds."],
      ['Corner or tiled?', 'A small mark in a corner looks professional but can be cropped away. Tiled marks across the whole picture are hard to remove and suit previews for clients.'],
      ['How strong should it be?', '30 to 50% opacity is readable without ruining the picture. White text works on most photos; choose a dark colour for bright product shots.'],
      ['What it cannot do', 'No visible watermark is impossible to remove, and AI tools are getting better at it. Share smaller versions, keep the originals and treat the mark as a signature rather than a lock.']
    ],
    faq: [
      ['Can I use text and a logo together?', 'Not in one step. Save with one, then open the result and add the other.'],
      ['Can I mark many pictures at once?', 'No, one at a time.'],
      ['Does the quality change?', 'PNG stays lossless. JPG and WebP are saved again at 92%.'],
      ['Is the position kept for the next picture?', 'Yes, the settings stay until you change them or start over.']
    ]
  },
  'qr-code-generator': {
    lead: 'Create a QR code for a link, a text, an e-mail address or a Wi-Fi network, in your own colours, and save it as a PNG. The code never expires because it contains the information itself.',
    howTo: [
      ['Choose the type', 'Link, Text, Email or Wi-Fi.'],
      ['Enter the content', 'The code is redrawn as you type.'],
      ['Set the colours', 'Keep the foreground clearly darker than the background.'],
      ['Download the PNG', 'Scan it once with a phone before you print it.']
    ],
    sections: [
      ['Static codes', 'There is no redirect, no counter and no subscription behind the code. It also means you cannot change it later: if the link may change, encode an address on your own site that you can redirect.'],
      ['Size and distance', 'A rule of thumb is one tenth of the scanning distance: 2 cm for a leaflet, 10 cm for a poster read from a metre away. Leave an empty margin around it. Short links make coarser patterns that scan more easily.'],
      ['Wi-Fi codes', 'Guests scan and connect without typing. Anyone who can photograph the code has the password, so use a guest network.'],
      ['Colours that work', 'Scanners need contrast. Avoid light codes on dark backgrounds, pastel shades and busy pictures behind the code.']
    ],
    faq: [
      ['Does the code expire?', 'No.'],
      ['Can I see how often it was scanned?', 'Not with a static code. Use a link with UTM parameters and look in your analytics.'],
      ['Can I add a logo in the middle?', 'Not here. Covering part of the code also makes it harder to read.'],
      ['How much text fits?', 'A few hundred characters scan comfortably. The tool tells you when the content is too long.']
    ]
  },
  'ocr-image-to-text': {
    lead: 'Copy the words out of a screenshot, a scanned page or a photographed sign. Choose one of eight languages, drop the image and correct the result before saving it.',
    howTo: [
      ['Choose the language first', 'English, Hindi, French, German, Spanish, Japanese, Simplified Chinese or Arabic.'],
      ['Drop one image', 'The recognition engine and the language data are downloaded on first use.'],
      ['Watch the progress', 'A large picture can take a minute on a slow device.'],
      ['Copy or save', 'Copy the text or download a .txt file.']
    ],
    sections: [
      ['What gives good results', 'Printed text, dark on light, level and in focus, with letters at least 20 px high. Crop away pictures and borders first, and photograph pages in daylight without glare.'],
      ['The language matters', 'The engine compares shapes with the words of the chosen language. English selected for a Hindi page produces nonsense. For mixed pages run it twice.'],
      ['What it struggles with', 'Handwriting, decorative fonts, curved packaging, text over photos and complicated tables. For tables in a PDF try PDF to Excel.'],
      ['Always proofread numbers', '0 and O, 1 and l, 5 and S are easily confused. Check amounts, phone numbers and IBANs against the picture.']
    ],
    faq: [
      ['Is my image uploaded?', 'No. The engine runs in your browser; only the program and language files are downloaded.'],
      ['Can it read a PDF?', 'Convert the pages with PDF to JPG first.'],
      ['Are columns and layout kept?', 'Lines are kept roughly. Columns can be mixed up; crop and read them one at a time.'],
      ['Does it read handwriting?', 'Not reliably. It is made for printed text.']
    ]
  },
  /* ── PDF ── */
  'json-csv-excel-converter': {
    lead: 'Convert between JSON, CSV and Excel in both directions. Nested JSON becomes clear columns and can be rebuilt, CSV quotes and delimiters are handled properly, and every worksheet can be previewed, searched and exported. Your data never leaves your device.',
    howTo: [
      ['Add your data', 'Drop in a .json, .csv, .tsv, .xlsx or .xls file, or switch to Paste data and paste JSON or CSV. Sample data shows how it works.'],
      ['Check the preview', 'The table shows the rows and columns as they will be exported. Choose the worksheet, the delimiter, whether the first row holds column names, and how nested JSON is flattened.'],
      ['Pick columns and rows', 'Untick columns you do not need, sort by any column and search to export only matching rows.'],
      ['Choose the output', 'JSON, CSV or Excel, with options such as layout and indentation, delimiter and header row, or real Excel numbers and dates.'],
      ['Convert and download', 'Press Convert, check the result and download it, or copy JSON and CSV to the clipboard.']
    ],
    sections: [
      ['Nested JSON in a flat table', 'A CSV file or a worksheet is a grid, but JSON can nest objects and arrays. Nested objects become dot columns, such as address.city, and arrays become numbered columns, such as tags.0 and tags.1, so nothing is lost. If you prefer, objects or arrays can stay as JSON text in one cell, simple lists can be joined, or every item of an array of records can get its own row.'],
      ['Back to nested JSON', 'Converting the table back, dot columns are rebuilt into objects and numbered columns into arrays, and JSON text in cells is turned back into objects. A file that went from JSON to CSV and back keeps its structure, with numbers, true and false, and null intact.'],
      ['CSV the way spreadsheets write it', 'Values in quotes may contain commas, line breaks and doubled quotes. The delimiter is detected from the first lines and can be changed, text that is not valid UTF-8 is read as Windows-1252, and when writing, quotes are added only where needed. A UTF-8 BOM helps older Excel versions show accents correctly.'],
      ['Excel values without surprises', 'Dates are read from the cell format and written as ISO dates, numbers stay numbers, and codes such as 007 or long IDs stay text. When creating Excel files, numbers and ISO dates become real Excel values, columns get a sensible width and the header row a filter. Formatting, formulas and charts are not converted.'],
      ['Large files stay responsive', 'Reading, searching, sorting and converting run in a background worker, and the preview shows 100 rows per page, so files with hundreds of thousands of rows do not freeze the page. Everything stays on your device.']
    ],
    faq: [
      ['Which conversions does it do?', 'All six: JSON to CSV, CSV to JSON, JSON to Excel, Excel to JSON, CSV to Excel and Excel to CSV. You can also change a CSV file’s delimiter or reformat JSON. Every output is really converted, not renamed.'],
      ['How is nested JSON turned into columns?', 'By default nested objects become dot columns, so {"address": {"city": "London"}} becomes a column named address.city, and arrays become numbered columns such as tags.0 and tags.1. You can keep objects or arrays as JSON text in one cell instead, join simple arrays into one cell, or give each item of an array of records its own row.'],
      ['Can I get nested JSON back from a CSV or Excel file?', 'Yes. With Rebuild nested objects ticked, dot columns such as address.city become nested objects again and numbered columns such as tags.0 become arrays. Cells that contain JSON text are turned back into objects and arrays as well.'],
      ['Does it handle commas, quotes and line breaks inside CSV values?', 'Yes. The CSV reader follows RFC 4180: values in double quotes may contain the delimiter, line breaks and doubled quotes. Comma, semicolon, tab and pipe delimiters are detected automatically, and you can choose one yourself.'],
      ['Which Excel files can I open?', '.xlsx and .xlsm files, and older .xls files from Excel 97–2003. Every worksheet is listed, hidden ones included, and you can preview and convert one sheet or all of them. Password-protected workbooks cannot be opened.'],
      ['How are dates, numbers and empty cells handled?', 'Excel dates become ISO dates such as 2026-12-02, without time-zone shifts. Numbers stay numbers; text such as 007 or very long IDs stays text so nothing is lost. Empty cells become null, empty text or are left out of the JSON, as you choose.'],
      ['Is formatting kept when converting from or to Excel?', 'No. The converter carries cell values and the table structure. Colours, fonts, merged-cell layout, formulas, charts and images are not converted; formulas are exported as their last calculated values. Excel files it creates have real numbers and dates, column widths and a filter on the header row.'],
      ['Can I choose columns or rows to export?', 'Yes. Untick any column in the preview to leave it out. If you search, you can export only the matching rows, and the rows are exported in the order you sorted them.'],
      ['How large can my file be?', 'Up to 150 MB. The data is read and converted in a background worker, and the preview shows 100 rows per page, so the page stays responsive. Excel itself allows at most 1,048,576 rows per sheet.'],
      ['Is my data uploaded?', 'No. Files and pasted data are processed in your browser and never leave your device. Only the Excel reader library is downloaded from a public CDN when an Excel file is involved.']
    ]
  },
  'exam-photo-signature-resizer': {
    lead: 'Choose your exam, add your photo or signature, and download a JPG with the right pixels and KB. Sizes for IBPS, SSC CGL, UPSC, NEET UG, JEE Main, CUET UG and UGC-NET come from the official notices. Your images never leave your device.',
    howTo: [
      ['Choose your exam', 'You see the KB range, the official size and the document it comes from. For any other form, choose the last option and type in its numbers.'],
      ['Choose photo or signature', 'IBPS also has the left thumb impression and the handwritten declaration, and NEET has finger and thumb impressions.'],
      ['Add the image', 'Take a picture with your phone or drop in a scan. A signature is cropped and its paper turned white automatically.'],
      ['Adjust the crop', 'Drag to move, pinch or scroll to zoom, and rotate or straighten if it is tilted.'],
      ['Download the JPG', 'The checks show the format, the pixels and the exact KB before you download.']
    ],
    table: {
      title: 'Photo and signature size for each exam',
      intro: 'These figures were read in the official documents in December 2026. Exam bodies change them, so compare them with the notice for your own exam before you upload.'
    },
    sections: [
      ['How to photograph your signature', 'Sign with a black pen on plain white paper, without lines. Lay the paper flat in daylight, hold the phone straight above it and fill most of the picture with the signature. Do not use a flash, because it leaves a bright spot. For IBPS, do not sign in capital letters.'],
      ['The UPSC triple signature', 'UPSC asks for three signatures in one image, one below the other, with a gap between them. Write all three on one sheet and take one picture. Files that do not meet the size rules are rejected, according to the UPSC instructions.'],
      ['Why a file can also be too small', 'Most forms have a smallest size as well as a largest one. A 140 × 60 pixel signature is naturally only a few KB, below the 10 KB that IBPS asks for. When that happens, the tool adds harmless filler data that image programs ignore. The picture itself does not change.'],
      ['Photo background', 'Most exams ask for a white or light background. This tool does not change the background of your photo. If yours is not plain, make it white in the Passport Photo Maker, save it, and add that file here.'],
      ['Another form or exam', 'Choose “Other form” and enter the width, height and KB limits from the instructions. If your form only gives a limit in KB, Compress Image to Exact KB does that without cropping.']
    ],
    faq: [
      ['What is the photo and signature size for IBPS?', 'The IBPS notifications ask for a photo of 200 × 230 pixels between 20 and 50 KB, and a signature of 140 × 60 pixels between 10 and 20 KB. The left thumb impression is 240 × 240 pixels, 20 to 50 KB, and the handwritten declaration 800 × 400 pixels, 50 to 100 KB.'],
      ['What is the signature size for SSC CGL 2026?', 'A JPG between 10 and 20 KB, about 6.0 cm wide and 2.0 cm high. One annexure of the same notice says 4.0 × 2.0 cm. SSC gives no size in pixels.'],
      ['Do I upload a photo for SSC CGL?', 'No. According to the 2026 notice, the application takes your photo with the camera while you fill in the form. A picture of an existing photo is rejected.'],
      ['What is the photo and signature size for UPSC?', 'The UPSC upload instructions ask for a JPG photo between 20 and 200 KB, and a JPG with three signatures between 20 and 100 KB and 350 to 500 pixels. The FAQ on the UPSC site mentions up to 300 KB; this tool stays inside the stricter limit.'],
      ['What is the photo and signature size for NEET UG?', 'The NEET (UG) 2026 bulletin asks for a JPG photo between 10 and 200 KB and a JPG signature between 10 and 100 KB. It gives no size in pixels.'],
      ['How do I resize a signature to 20 KB?', 'Choose your exam, or “Other form” with 20 KB as the largest size, and add a picture of your signature. The tool finds the best quality that stays below 20 KB and shows the result.'],
      ['Will my photo or signature be accepted?', 'The tool gets the format, pixels and KB right. No website can promise acceptance: the exam body also checks that the photo is recent and clear and that the signature is readable and matches yours.'],
      ['Is my photo or signature uploaded?', 'No. Everything happens in your browser. Nothing is stored, and closing the page clears it.'],
      ['Does it work on a phone?', 'Yes. You can take the picture with the camera, move it with one finger and pinch to zoom.']
    ]
  },
  'passport-photo-maker': {
    lead: 'Make a passport, visa or ID photo at home. Choose the country, let the face guide size and centre your photo, switch to a plain background if you need one, and print a sheet of copies at the exact size. Your photo never leaves your device.',
    howTo: [
      ['Add a photo', 'Drop in a JPG, PNG or WebP, or take one with your phone camera. Use a recent, sharp, front-facing photo with even light.'],
      ['Choose the country and document', 'The size, head height, background and source of each rule are shown. Pick 300 or 600 DPI, or a custom size.'],
      ['Check the position', 'Auto-position sizes and centres your face. Drag, pinch or zoom until every check is green and the crown is inside the green band.'],
      ['Set the background and light', 'Keep the original background or switch to white, light blue, light grey or your own colour. Small brightness and contrast changes are optional.'],
      ['Download or print', 'Save the single photo as JPG or PNG, or make an A4 or 4 × 6 sheet of copies and download it as PDF, JPG or PNG.']
    ],
    sections: [
      ['Exact size, measured in millimetres', 'Every passport rule is written in millimetres, so the tool works in millimetres too. The pixel size follows from the DPI you choose, and the DPI is written into the JPG and PNG files, so print software uses the right size. In the PDF sheet each photo is placed at its exact position on the page.'],
      ['Photo size is not the whole rule', 'Besides the outer size, authorities check how large the head is, where the eyes are, the background, the light and your expression. The guide shows the head range for the selected document and checks size, centring, tilt and space above the head while you move the photo.'],
      ['Background replacement that respects hair', 'The background is separated by an AI model that runs in your browser. Soft edges are kept, and colour from the old background is removed from strands of hair, so there is no grey halo on a white background. You can make the edge tighter or softer, compare with the original and undo. If the result is not clean, keep the original background.'],
      ['A print sheet that fits the paper', 'Choose A4, Letter, a 4 × 6 or 5 × 7 inch photo print, or any size. The tool fits as many photos as possible with the margin and spacing you set, adds crop marks and a 50 mm line so you can check the print with a ruler.'],
      ['Private by design', 'A passport photo is personal data. Here it is processed only on your device: nothing is uploaded, nothing is stored, and removing the photo or closing the page clears it.']
    ],
    faq: [
      ['Will my photo be accepted?', 'This tool sets the exact photo size and helps you meet the published head-size rules, but no website can guarantee acceptance. The authority also checks lighting, expression, focus, how recent the photo is and whether it was edited. Read the current rules for your document before you print.'],
      ['Is my photo uploaded?', 'No. Cropping, background changes, adjustments, sheets and PDFs are all made in your browser. Face detection uses a 3.7 MB model from this site, and background removal downloads an AI model of about 90 MB once and keeps it in your browser cache. Your photo is never sent.'],
      ['Which countries and documents are included?', 'India passport, India visa and OCI, US passport and visa, UK passport, Canada passport, Australia passport, Schengen visa, Germany passport and ID, China visa and Japan passport. For anything else, choose Custom size and enter the width, height and head size.'],
      ['What is the difference between photo size and head size?', 'Photo size is the paper size of the print, for example 35 × 45 mm. Head size is how large your head must appear inside it, usually measured from the bottom of the chin to the top of the head. Both must be right; the guides show the allowed head range.'],
      ['Can I change the background to white?', 'Yes. Choose White, Light blue, Light grey or any colour. Hair keeps its soft edge, you can make the edge softer or tighter, compare before and after, and undo. Some authorities do not accept digitally edited photos; if yours does not, keep the original background and take the photo against a plain wall.'],
      ['Should I choose 300 or 600 DPI?', '300 DPI is what photo labs and most printers need. 600 DPI gives a larger file with more detail, useful only if your photo is sharp enough. The physical size of the print is the same either way.'],
      ['How do I print the photos at the right size?', 'Download the Sheet PDF and print it at 100% or “Actual size”, not “Fit to page”. Then measure the 50 mm line on the sheet with a ruler. For a photo lab, order a 4 × 6 inch print of the 4 × 6 sheet JPG without cropping.'],
      ['Can I make a photo for an online application?', 'Yes. Presets with an online format, such as the India passport (630 × 810 px, up to 250 KB) or the US visa (600 × 600 px), have a button that saves a JPG in exactly that size.'],
      ['Does it work on a phone?', 'Yes. Take a photo with the camera or choose one from your gallery, then drag with one finger to move it and pinch to zoom.'],
      ['Can I smile or wear glasses?', 'Most countries ask for a neutral expression with the mouth closed. Glasses are not allowed for US passports and are discouraged in many other countries, so remove them if you can.'],
      ['Why does the head guide look slightly off?', 'The tool estimates the top of the head from the face, because hair hides it. If your hair is very full or very short, move or zoom the photo until the crown sits inside the green band.']
    ]
  },
  'pdf-to-word': {
    lead: 'Turn a PDF into a Word document you can edit: real paragraphs, headings, tables and images, not pictures of pages. Scanned pages are read with OCR, and the whole conversion happens on your device.',
    howTo: [
      ['Open your PDF', 'Drop it in or click to browse. You see its size, number of pages and whether it contains text or is scanned.'],
      ['Choose the settings', 'Keep layout for a Word file that looks like the PDF, or Editable text for one flowing document. Choose images, tables, OCR and which pages.'],
      ['Convert to Word', 'Press Convert to Word. The progress shows each page as it is read, recognised and written.'],
      ['Check the result', 'The tool checks the finished file and shows what it found: paragraphs, headings, tables and images, and the first lines of text.'],
      ['Download the .docx', 'Press Download Word (.docx) and open it in Word, LibreOffice, Google Docs or Pages.']
    ],
    sections: [
      ['Editable text, not screenshots', 'Some converters put a picture of each page into Word, which looks right but cannot be edited. This tool reads the text, its position, size and font from the PDF and writes it as Word paragraphs with real styles, so you can change a word, a heading or a table cell straight away.'],
      ['How the layout is rebuilt', 'A PDF only says where each piece of text goes. The converter groups text into lines and paragraphs, finds headings by their size, detects alignment and indents, spots two-column pages by the empty space between the columns, and turns lines drawn around cells into Word tables.'],
      ['Scanned PDFs and OCR', 'A scanned page is a photo of paper and contains no text. When a page has no text layer, it is rendered and read by Tesseract, an open-source OCR engine that runs in your browser. The result is editable, but OCR can misread characters, so check figures and names.'],
      ['Private by design', 'Contracts, CVs and statements are the kind of PDFs people convert most, and the kind that should not be uploaded. Here the PDF is opened, analysed and turned into a Word file by your browser. Closing the page removes it.'],
      ['What to expect', 'Reports, letters, articles and simple forms convert well. Highly designed layouts, text in boxes placed freely on the page, charts and tables without lines are simplified. Mathematical formulas come out as plain text.']
    ],
    faq: [
      ['Is the Word file really editable, or are the pages pictures?', 'It is real, editable text. Words, headings and tables are written as Word paragraphs and tables that you can change, restyle and search. Only images that were images in the PDF stay images.'],
      ['Is my PDF uploaded?', 'No. The PDF is read and converted in your browser, and the Word file is made there too. Nothing is sent to a server. For scanned pages, only the free OCR program and its English language data are downloaded once; your page is not.'],
      ['What is kept from the PDF?', 'Text and paragraphs, headings, font sizes, bold and italic, alignment, line spacing, tables with borders, images, page sizes and margins, page breaks, repeated headers and footers with page numbers, and two-column layouts.'],
      ['What is “Keep layout” and what is “Editable text”?', 'Keep layout starts every PDF page on a new Word page and keeps two-column pages in two columns. Editable text makes one flowing document with columns read one after the other, which is easiest to rewrite.'],
      ['Can it convert scanned PDFs?', 'Yes. Pages that are only an image are recognised with OCR (Tesseract) in your browser. English is available now. Recognised text can contain mistakes, so check names and numbers.'],
      ['Will it look exactly like the PDF?', 'Not always. A PDF stores the position of every letter, while Word flows text into paragraphs. Simple documents come out close to the original; magazines, forms and designs with text boxes are simplified.'],
      ['Are tables converted?', 'Tables drawn with lines are rebuilt as real Word tables, including merged cells across columns. Tables without any lines are kept as text with tabs, because their columns cannot be detected reliably.'],
      ['Can I convert a password-protected PDF?', 'Yes, if you know the password. Enter it when asked; it is used only in your browser.'],
      ['Can I convert only some pages?', 'Yes. Choose Selected pages and type them, for example “1-5, 8”.'],
      ['Which fonts are used?', 'The PDF’s font names are matched to common fonts such as Arial, Times New Roman, Calibri or Courier New. If a font is not installed on your computer, Word shows a similar one.'],
      ['How large can the PDF be?', 'Up to 200 MB. Long documents take longer, especially scanned ones, because each page is recognised separately. You can cancel at any time.']
    ]
  },
  'invoice-generator': {
    lead: 'Fill in your details, add line items and download a professional invoice as a real PDF. Tax, discounts, GST and totals are calculated for you as you type, and nothing leaves your device.',
    howTo: [
      ['Add your business details', 'Enter your business name, address and contact details, and upload your logo. Your details are filled in again for the next invoice once you save a draft.'],
      ['Add the customer', 'Enter who you are billing: name, company, address and, for GST invoices, their GSTIN and state.'],
      ['Set the invoice details', 'Check the invoice number, issue date and payment terms. The due date follows the terms, or you can set it yourself. Choose the currency.'],
      ['Add line items', 'Add as many products or services as you need, with quantity, unit, rate, discount and tax rate. Reorder, duplicate or delete rows; totals update instantly.'],
      ['Choose tax, discounts and charges', 'Pick no tax, a sales tax or VAT, or Indian GST. Add an invoice discount, shipping or other charges and see the full calculation.'],
      ['Pick a template and download', 'Choose Minimal, Corporate, Creative or Indian GST Invoice, set your colours, then save a draft, print, or download the PDF.']
    ],
    sections: [
      ['Totals you can check', 'Every figure is calculated with exact decimal arithmetic, not floating point, and rounded to the currency\u2019s smallest unit at each step. Item discounts come first, then the invoice discount, then charges, then tax on each line. The calculation panel shows each step, so you can follow how the total was reached.'],
      ['GST invoices for India', 'Indian GST mode adds GSTINs (with a check-digit test), HSN/SAC codes, place of supply, CGST and SGST for intra-state supplies or IGST for inter-state supplies, the reverse charge status and an HSN-wise tax summary. You choose the supply type and rates; the tool warns about combinations that do not match, such as an intra-state supply to a different state, but it does not decide your tax treatment.'],
      ['A real PDF that matches the preview', 'The preview and the PDF are drawn from the same page layout with the same font measurements, so what you see is what you download. The PDF has selectable text with embedded fonts, vector lines and your images at full quality, on A4 pages with page numbers.'],
      ['Drafts on your device', 'Saved invoices are kept in this browser\u2019s storage on this device, never on a server. You can open, edit, duplicate and delete them, and export or import a backup file. Clearing your browsing data removes them, so keep the PDFs you send.'],
      ['Private by design', 'Your customers, prices and bank details are never uploaded. Payment details appear only on the invoice itself, and you can choose not to keep them in saved drafts.']
    ],
    faq: [
      ['Is this invoice generator really free?', 'Yes. There is no sign-up, no watermark and no limit on invoices or line items. The invoice is built and turned into a PDF in your browser, so there is nothing to pay for.'],
      ['Are my invoices or bank details uploaded?', 'No. Everything you type, your logo, signature and payment details stay in this browser tab. The PDF is created on your device. The only things the page downloads are its fonts.'],
      ['Where are my saved invoices kept?', 'Save draft keeps the invoice in this browser on this device (in IndexedDB). Drafts are not synced or uploaded, so clearing your browsing data, using private browsing or switching browser or device means they are not there. Download the PDF, or use Export backup, for anything you need to keep.'],
      ['Can I make a GST invoice for India?', 'Yes. Turn on Indian GST, add your GSTIN and the customer\'s, choose the place of supply and whether the supply is intra-state (CGST + SGST) or inter-state (IGST), and pick a rate for each item. The Indian GST Invoice template shows HSN/SAC codes, a tax summary, the place of supply and the reverse charge status. The tool does not decide which tax treatment applies, so check the rules for your supply.'],
      ['In what order are discounts and taxes applied?', 'Quantity times rate gives each line amount. Item discounts come off first, then the invoice discount, which is shared across the items in proportion to their amounts. Shipping and other charges are added with their own tax rate. Tax is then worked out on each line\'s taxable value and rounded to the currency\'s smallest unit, so the line taxes, the tax summary and the total always agree.'],
      ['Which currencies can I use?', 'Indian rupee, US dollar, euro, pound sterling, Canadian, Australian and Singapore dollars, UAE dirham and Japanese yen, plus any other currency you set up with its code, symbol and decimal places. Amounts are only formatted, never converted, so there are no made-up exchange rates.'],
      ['Is the PDF a real document or a screenshot?', 'A real PDF. Text is written as text with embedded fonts, so it stays sharp, searchable and selectable. Lines and boxes are vector graphics, and your logo, signature and stamp are embedded at their full resolution. Pages are A4, numbered when there is more than one.'],
      ['How does invoice numbering work?', 'Each new invoice gets the next number after your saved ones, using a prefix and number of digits you choose, such as INV-0001. You can type any number instead. If a number is already used by a saved invoice, the tool warns you before saving and offers the next free number. It never changes a saved invoice\'s number by itself.'],
      ['What happens with long invoices?', 'Items flow onto as many A4 pages as needed. The table header repeats on each page, a row is never split between pages, and the totals and payment details are kept together. The preview shows the exact page breaks the PDF will have.'],
      ['Can I add my logo, signature and company stamp?', 'Yes. Upload PNG, JPG or WebP images up to 5 MB. Transparent PNGs work best for logos. For signatures and stamps you can make a white background transparent, so a photo of a signature on paper sits cleanly on the invoice.']
    ]
  },
  'edit-pdf': {
    lead: 'Change the words in a PDF, add your own text and drop in images, then download a real edited PDF. Text you edit is replaced in the file itself, not hidden under a white box, and everything happens on your device.',
    howTo: [
      ['Open your PDF', 'Drop it in or click to browse. Pages appear with thumbnails down the side; password-protected files ask for their password.'],
      ['Edit existing text', 'Choose Edit text. Lines that can be edited get a blue outline. Click one and type, and change its size, colour or which edge stays in place.'],
      ['Add text', 'Choose Add text and click on the page. Type in the panel and pick the font, size, colour, style, alignment, line spacing and opacity.'],
      ['Add images', 'Choose Image or drag a JPG, PNG or WebP onto the page. Move, resize, rotate and fade it as needed.'],
      ['Arrange and check', 'Use the layers list to select, reorder, duplicate or delete items. Undo and redo cover every change.'],
      ['Download', 'Press Download edited PDF (or Ctrl+S). The file is built from your original, page by page, in your browser.']
    ],
    sections: [
      ['Real text editing, where the PDF allows it', 'A PDF does not store paragraphs. It stores instructions such as "draw these letters, in this font, at this point". The editor reads those instructions, finds each line of text with its exact position, font, size and colour, and when you edit a line it removes those instructions and writes your text at the same baseline. Nothing is covered up, and the rest of the line does not move.'],
      ['When the original font can be reused', 'Most PDFs embed only the letters they use. If every character you type is in the embedded font, your text is written with it. If not, the closest standard font is used (Helvetica, Times or Courier, or Noto Sans for Greek and Cyrillic) and the panel tells you before you download. You can also choose a standard font yourself.'],
      ['Scanned pages and other limits', 'Scanned pages are pictures of text, so their words need OCR before they can be edited, and the editor says so. Text that is stretched, mirrored, drawn with a font the file does not fully describe, or placed inside an embedded graphic is shown with a grey outline, with the reason. For those, Cover & replace adds a clearly labelled overlay; the original stays in the file underneath.'],
      ['What you see is what you download', 'Added text is laid out with the same font measurements that are used to write the file, so line breaks and line widths match. Edited lines are previewed by building the page with the same code as the download and rendering it. Pages are never turned into pictures, so text you did not change stays selectable and searchable.'],
      ['Private by design', 'Your PDF, its text, your images and any password stay in this browser tab and are gone when you close it. Only the Unicode font, if you use it, is downloaded from this site.']
    ],
    faq: [
      ['Can I edit the text that is already in my PDF?', 'Yes, in most PDFs made from Word, Google Docs, a browser or design software. Choose Edit text, click a line and type. The old text is removed from the page and your new text is written in the same place, in the original font when that font contains every character you typed. The tool shows which lines can be edited and says why when one cannot.'],
      ['Why can some text not be edited?', 'A PDF stores text as positioned drawing instructions, not as paragraphs. Text cannot be edited directly when it is part of a scanned image, drawn with a font the file does not describe fully, stretched or mirrored, or placed inside an embedded graphic. For those you can use Cover & replace, which is clearly marked as an overlay.'],
      ['Can I edit a scanned PDF?', 'Not its existing text. In a scan every word is part of a picture, so it needs OCR (optical character recognition) before it can be edited. You can still add new text and images to a scanned page, or cover an area and type over it.'],
      ['What does Cover & replace do?', 'It puts a box in the background colour over the text and a new text box on top. It looks replaced, but it is an overlay: the original text stays in the file underneath and can still be selected, copied or found by search. Use real text editing where it is available, and never use an overlay to hide confidential information.'],
      ['Is my PDF uploaded?', 'No. The PDF is opened, edited and saved in your browser. The document, its text, your images and any password stay on your device and are gone when you close the page.'],
      ['Will the edited text use the same font?', 'When the font embedded in the PDF contains every character you type, yes. Many PDFs embed only the letters they use, so a new letter may be missing. Then the tool uses the closest standard font (Helvetica, Times or Courier, or Noto Sans for Greek and Cyrillic) and tells you so before you download.'],
      ['Which images can I add?', 'JPG, PNG and WebP, up to 25 MB each. JPG and PNG files are embedded exactly as they are, so there is no quality loss, and PNG transparency is kept. WebP is converted to PNG without loss.'],
      ['Does editing change the rest of my PDF?', 'No. Pages are not turned into pictures. Text you did not touch stays as it was, selectable and searchable, and page sizes, links and other content are kept. Only the lines you edit and the items you add change.'],
      ['Can I edit a password-protected PDF?', 'Yes, if you know its password. You can protect the edited copy with the same password. Restrictions on editing or printing are not carried over.'],
      ['Are there keyboard shortcuts?', 'Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes, Delete removes the selected item, arrow keys nudge it and Ctrl+S downloads the edited PDF. Shortcuts are ignored while you are typing in a text field.']
    ]
  },
  'add-page-numbers-watermark-pdf': {
    lead: 'Number the pages of a PDF and add a watermark such as CONFIDENTIAL, DRAFT or your logo. The preview shows the real finished page while you change the settings, and nothing is uploaded.',
    howTo: [
      ['Open your PDF', 'Drop it in or click to browse. Password-protected files ask for their password.'],
      ['Set the page numbers', 'Choose format, position, font, size and colour, which pages to number and whether to skip the cover.'],
      ['Add a watermark', 'Type a text or choose a logo, then set opacity, rotation and placement: diagonal, centred, at a custom spot or repeated.'],
      ['Check the preview', 'Go through the pages. What you see is the finished page, made by the same code as the download.'],
      ['Apply and download', 'Press Apply changes, then Download PDF. Your original file is not changed.']
    ],
    sections: [
      ['A preview you can trust', 'Many tools draw numbers over a picture of the page and hope the file looks the same. Here each preview is a real one-page PDF made with your settings and displayed by a PDF viewer, so positions, fonts, opacity and rotation in the preview are what you download.'],
      ['Positions on every page size', 'Numbers and watermarks are placed relative to each page as you see it. A landscape page in a portrait document, a page turned by 90 degrees or a page with an unusual size gets its number in the same corner, the right way up.'],
      ['Numbering that fits the document', 'Leave out the cover, start at any number, number only a range such as an appendix, and use “Page 1 of 10” for documents that people print. Text before and after the number lets you add a document name or a reference.'],
      ['Watermarks that do their job', 'A diagonal text across the page is hard to crop away; a repeated pattern is harder still. A faint logo in a corner marks ownership without disturbing reading. Around 15 to 30 percent opacity keeps the text legible underneath.'],
      ['What stays the same', 'Text stays selectable, links keep working and pages keep their size. The numbers and watermark are added on top of the page, or behind it if you choose, using fonts that every PDF reader already has.']
    ],
    faq: [
      ['Does the preview match the downloaded PDF?', 'Yes. The preview is not a drawing over the page: the current page is turned into a real PDF with your settings, by the same code that writes the download, and that file is shown.'],
      ['Is my PDF uploaded?', 'No. It is opened, previewed and changed in your browser. Nothing is sent to a server, and the file is gone when you close the page.'],
      ['Which page number formats are there?', '1, 2, 3; Page 1; Page 1 of 10; and 01, 02, 03. You can add text before and after, for example “Report – ” or “ · Confidential”.'],
      ['Can I leave out the cover page?', 'Yes. Tick “Skip the first page”. Numbering then starts on page 2 with the number you set under Start at, so choose 2 if the cover should still count.'],
      ['Can I number only some pages?', 'Yes. Choose Selected pages and type them, for example “3-12”. “Page 1 of 10” counts only the numbered pages.'],
      ['Can I use my logo as a watermark?', 'Yes. Switch the watermark to Image and choose a PNG or JPG. Transparent PNGs stay transparent. Set width, opacity, rotation and position, or repeat it across the page.'],
      ['Can the watermark go behind the text?', 'Yes, choose Behind the page content. It works for text and drawings. On scanned pages the scan is a picture that covers the whole page, so a watermark behind it is hidden; keep it in front there.'],
      ['Is the original text kept?', 'Yes. Nothing is converted to an image. Text stays selectable and searchable, links keep working and page sizes do not change.'],
      ['Will the file get much bigger?', 'Hardly. Page numbers and text watermarks use fonts built into every PDF reader, so they add a few kilobytes. An image watermark is stored once, however many pages show it.'],
      ['Which characters can I use?', 'Letters of Western European languages, digits and common punctuation. Other scripts and emoji are not available in the built-in PDF fonts; the tool tells you if your text contains one.'],
      ['Can I process a password-protected PDF?', 'Yes, if you know the password. The new copy can be protected with the same password. Restrictions on editing or printing are not carried over.']
    ]
  },
  'sign-pdf': {
    lead: 'Add your signature to a PDF without printing it. Draw it, type it or upload a picture of it, place it on the page and download the signed copy. The document never leaves your device.',
    howTo: [
      ['Open your PDF', 'Drop it in or click to browse. Password-protected files ask for their password.'],
      ['Create your signature', 'Draw it with a mouse, finger or pen, type your name in a handwriting style, or upload a PNG or JPG.'],
      ['Place it', 'Drag it onto the page, then move, resize or rotate it. Use Copy to pages for initials on every page.'],
      ['Apply signatures', 'The signed PDF is created on your device and shown as a preview.'],
      ['Download', 'Check the preview and save the signed copy. Your original file is not changed.']
    ],
    sections: [
      ['A visual signature, not a digital certificate', 'This tool puts an image of your signature on the page, like signing a printout. It does not verify your identity, add a certificate or seal the document against changes. Many everyday documents only need this; contracts in regulated fields, court filings or some government forms may require a certified digital signature. If you are unsure, ask the recipient.'],
      ['Where the signature lands', 'The signature is written exactly where you see it in the preview, whatever the zoom, page size or page rotation. The preview after Apply signatures shows the finished file before you download it.'],
      ['Making a clean signature image', 'Sign in dark ink on white paper, photograph it straight on in daylight and upload it. The white paper is made transparent and empty margins are trimmed, so it sits on the page like ink. Drawn and typed signatures are transparent automatically.'],
      ['Already signed by someone else?', 'If the PDF carries a certified digital signature, any change, including yours, makes that certificate show as invalid. The tool warns you when it finds one. In that case ask the sender how to sign.'],
      ['Keep it private', 'Your document, signature and password stay in this browser tab. When you close it they are gone. Send the signed file only to the people who need it, and protect it with the PDF Password Protector if it contains personal details.']
    ],
    faq: [
      ['Is this a legally valid electronic signature?', 'It places a picture of your signature on the PDF, like signing a printout and scanning it. Many countries accept simple electronic signatures for everyday documents, but the rules differ and some documents need more. Whether it is accepted depends on the recipient and the law that applies. If in doubt, ask them or a lawyer.'],
      ['Is this a certificate-based digital signature?', 'No. It does not add a certificate, does not verify who you are and does not lock the document against later changes. For that you need a signing service or software that issues certified digital signatures.'],
      ['Is my PDF uploaded?', 'No. The PDF is opened, displayed and signed in your browser. Your document, your signature and any password stay on your device and are gone when you close the page.'],
      ['Which ways can I create a signature?', 'Draw it with a mouse, finger or pen, type your name and pick one of six handwriting styles, or upload a PNG or JPG of your real signature. White backgrounds of uploaded images can be made transparent.'],
      ['Can I sign several pages at once?', 'Yes. Place a signature, select it and enter the pages under Copy to pages, for example “all” or “2-4, 6”. It is copied to the same spot on each page.'],
      ['Can I add initials and a signature?', 'Yes. Create as many signatures as you like, for example full signature and initials, and place each one wherever it is needed.'],
      ['Does signing change the rest of my PDF?', 'No. Text, images, links and page sizes stay as they are, and the text remains selectable. The signature is added as an image on top of the page.'],
      ['Can I sign a password-protected PDF?', 'Yes, if you know its password. You can protect the signed copy with the same password. Restrictions on editing or printing are not carried over.'],
      ['Why does it warn about an existing digital signature?', 'Some PDFs are already certified with a digital signature. Any change to such a file, including adding a visible signature, makes that certificate show as invalid. Ask the sender how they want the document signed.'],
      ['Is my signature saved?', 'No. Signatures are kept only while the page is open so you can place them several times. Nothing is stored in your browser or on a server.']
    ]
  },
  'pdf-merger': {
    lead: 'Join several PDFs into one document in the order you choose. Contracts and their appendices, monthly statements, or chapters of a report end up in a single file.',
    howTo: [
      ['Add two or more PDFs', 'You can add more later.'],
      ['Arrange the order', 'Use the arrows to move a file up or down, or the cross to remove it.'],
      ['Press Merge PDFs', 'The result is saved as merged.pdf, with the total page count shown.']
    ],
    sections: [
      ['Pages are copied, not redrawn', 'Text stays searchable, images keep their quality and different page sizes can sit side by side.'],
      ['What may not survive', 'Bookmarks and document properties of the separate files are not carried over, and interactive forms can lose functions. Digital signatures become invalid, as they do after any change.'],
      ['Only some of the pages?', 'Take them out with the PDF Splitter first, or merge everything and delete the rest in the PDF Organizer.'],
      ['Big results', 'The merged file is about as large as the parts together. Run the PDF Compressor before e-mailing it.']
    ],
    faq: [
      ['Can I merge password-protected PDFs?', 'Remove the passwords with PDF Unlock first. If one file is protected, nothing is merged and you are told which.'],
      ['How many files can I join?', 'There is no fixed number; memory is the limit.'],
      ['Can I mix PDFs and pictures?', 'Convert the pictures with Image to PDF, then merge.'],
      ['Is the order by name?', 'Files appear in the order you add them.']
    ]
  },
  'pdf-splitter': {
    lead: 'Take the pages you need out of a PDF. Extract a range into one new file, or save every page as its own PDF.',
    howTo: [
      ['Open the PDF', 'The number of pages is shown.'],
      ['Choose a mode', 'Extract range, or Split every page.'],
      ['Type the pages', 'For example 1-3, 5. Pages are always saved in their original order.'],
      ['Press Split PDF', 'A range is saved as split-pages.pdf; single pages appear in a list.']
    ],
    sections: [
      ['Count sheets, not printed numbers', 'Page 1 is the first sheet of the file. If a cover and contents come first, printed page 1 may be number 3.'],
      ['Typical uses', 'Sending one invoice from a yearly file, separating a chapter for a class, or keeping the signature page of a contract.'],
      ['The size of the parts', 'A single page can be larger than expected when it uses fonts and logos that were shared by the whole document; each part needs its own copy.']
    ],
    faq: [
      ['Can I repeat or reorder pages?', 'For arranging pages the PDF Organizer is easier, because you see them.'],
      ['Are the single pages packed in a ZIP?', 'No, each has its own download button.'],
      ['Does the quality change?', 'No, pages are copied as they are.'],
      ['Can I split by file size?', 'No, only by page numbers.']
    ]
  },
  'pdf-compressor': {
    lead: 'Shrink a PDF by recompressing the photos inside it, while text, links and layout remain exactly as they were. Ideal for scans, brochures and reports with pictures.',
    howTo: [
      ['Open your PDF', 'Its size is shown.'],
      ['Choose a level', 'Light, Balanced or Strong.'],
      ['Press Compress PDF', 'Pictures are processed one by one.'],
      ['Compare and download', 'You see both sizes and the saving.']
    ],
    sections: [
      ['What the levels do', 'Photos are limited to 3,000, 2,000 or 1,400 px on the long side and saved at decreasing quality. Balanced suits screen reading and office printing; Strong is for e-mail limits.'],
      ['Why some files hardly change', 'A PDF made only of text, drawings or fonts has nothing to recompress. Pictures stored in CMYK, with special colour profiles or in formats other than JPG are left alone to avoid damaging them. If no smaller file is possible you are told to keep the original.'],
      ['Nothing is turned into a picture', 'Many online compressors save whole pages as images, which makes text unsearchable. Here the text stays text.'],
      ['Other ways to save space', 'Remove unneeded pages, or scan again in greyscale at 150 to 200 dpi.']
    ],
    faq: [
      ['Is the result checked?', 'Yes. The new file is opened and its page count compared before you can download it.'],
      ['Can it reach an exact size?', 'No. Try a stronger level if it is still too large.'],
      ['Does it work with protected PDFs?', 'Unlock them first.'],
      ['Will print quality suffer?', 'With Light hardly at all. Do not send a Strong version to a print shop.']
    ]
  },
  'pdf-to-jpg': {
    lead: 'Save every page of a PDF as a JPG picture, for slides, social posts, messengers or programs that cannot open PDFs.',
    howTo: [
      ['Drop a PDF', 'Rendering starts by itself.'],
      ['Wait for the pages', 'They appear in a list with their pixel size.'],
      ['Download the ones you need', 'Files are named page-1.jpg, page-2.jpg and so on.']
    ],
    sections: [
      ['Resolution', 'Pages are drawn at twice their nominal size, about 144 dpi: an A4 page becomes roughly 1,190 × 1,680 px. That is sharp on screens and fine for small prints, but below the 300 dpi print shops ask for.'],
      ['Text becomes part of the picture', 'It can no longer be selected. Keep the PDF if someone needs to copy from it, or use PDF to Text.'],
      ['Extracting a photo', 'This tool captures whole pages. To get one picture, crop it out of the page with the Image Cropper.'],
      ['Long documents', 'Each page takes memory. Split a long PDF first if your device slows down.']
    ],
    faq: [
      ['Can I choose PNG?', 'Not here. Convert the JPGs afterwards, though they will not become sharper.'],
      ['Can I download all pages at once?', 'Each page has its own button.'],
      ['Why do colours look slightly different?', 'PDFs prepared for print may use CMYK, which screens can only approximate.'],
      ['Does it open protected PDFs?', 'No, unlock the file first.']
    ]
  },
  'jpg-to-pdf': {
    lead: 'Combine JPG photos or scans into one PDF. The pictures are placed in the document without being compressed again, so what you put in is what you get.',
    howTo: [
      ['Add JPG files', 'Only JPG is accepted here.'],
      ['Arrange the pages', 'Arrows move a page; the cross removes it.'],
      ['Choose Fit to image, A4 or Letter', 'Landscape photos get a landscape sheet.'],
      ['Create PDF', 'The file is saved on your device.']
    ],
    sections: [
      ['Phone photos of documents', 'Most phones save JPG, so this is the direct route from photographing a form to sending it. Straighten and crop the pictures first for a tidy result.'],
      ['How large will it be?', 'Add up the sizes of the JPGs and you have the size of the PDF. Twenty phone photos of 4 MB make an 80 MB file, so run them through the Image Compressor beforehand.'],
      ['Printing', 'Choose A4 or Letter. With Fit to image, a 4,000 px photo becomes a page of more than a metre, which printers scale down unpredictably.']
    ],
    faq: [
      ['My iPhone photos are not accepted. Why?', 'They are probably HEIC. Convert them with HEIC to JPG.'],
      ['Can I add PNG as well?', 'Use Image to PDF, which accepts JPG, PNG and WebP together.'],
      ['Is the order by date?', 'It is the order in which you add them.'],
      ['Can I add a password?', 'Yes, afterwards with the PDF Password Protector.']
    ]
  },
  'png-to-pdf': {
    lead: 'Put PNG screenshots, diagrams or exported designs into a PDF without any loss. Every picture becomes a page, in the order you arrange.',
    howTo: [
      ['Add PNG files', 'Only PNG is accepted on this page.'],
      ['Sort them', 'Move pages with the arrows.'],
      ['Choose the page size', 'Fit to image for screens, A4 or Letter for printing.'],
      ['Create PDF', 'Nothing is uploaded.']
    ],
    sections: [
      ['Why PNG is right for screenshots', 'Text and lines stay crisp because neither PNG nor the PDF compresses them with loss. A JPG of the same screen shows smudges around letters.'],
      ['Transparent areas', 'They stay transparent in the PDF and appear white on paper and in normal viewers. Light artwork that was made for a dark background may therefore be hard to see.'],
      ['Documenting a process', 'Number your screenshots 01, 02, 03, select them together and you get a step-by-step document in the right order.']
    ],
    faq: [
      ['Is the picture quality reduced?', 'No.'],
      ['Why is the PDF large?', 'PNG files of photos are large. Convert photos with PNG to JPG first and use JPG to PDF.'],
      ['Can I put several screenshots on one page?', 'Arrange them with the Image Collage tool first.'],
      ['Can I add captions?', 'Not here. Add text to the pictures before converting.']
    ]
  },
  'pdf-password-protect': {
    lead: 'Encrypt a PDF so that it opens only with your password. The tool uses AES-256, and the text inside stays selectable after unlocking.',
    howTo: [
      ['Open the PDF', 'It stays on your device.'],
      ['Type the password twice', 'At least six characters; longer is much better.'],
      ['Press Protect PDF', 'A new file ending in -protected.pdf is saved.'],
      ['Test it', 'Open the copy before you delete or send anything.']
    ],
    sections: [
      ['There is no way back without the password', 'It is not stored anywhere and cannot be reset. Keep the unprotected original in a safe place and note the password in a password manager.'],
      ['Choosing a password', 'Encryption is only as strong as the password. Four random words or 14 mixed characters resist guessing; a birthday or the recipient’s name does not. The Password Generator makes one for you.'],
      ['Sending it safely', 'Send the file and the password by different routes, for example e-mail and a phone call.'],
      ['What protection does not do', 'Whoever knows the password can copy, print and pass the content on.']
    ],
    faq: [
      ['Which programs can open it?', 'Current versions of Acrobat Reader, browsers and common viewers support AES-256. Very old software may not.'],
      ['Can I forbid only printing?', 'No, this tool sets one password for opening the file.'],
      ['It says the PDF is already protected. What now?', 'Remove the old protection with PDF Unlock, then set a new password.'],
      ['Is my password sent anywhere?', 'No.']
    ]
  },
  'pdf-unlock': {
    lead: 'Make a copy of a PDF that opens without a password, or without the restrictions on printing and copying, when you are entitled to do so. You need the password if the file asks for one.',
    howTo: [
      ['Open the protected PDF', 'You are told if there is nothing to unlock.'],
      ['Enter the password if it has one', 'Leave the field empty for files that open freely but restrict printing or copying.'],
      ['Press Unlock PDF', 'The copy is checked and saved with -unlocked in its name.']
    ],
    sections: [
      ['Two kinds of protection', 'An open password stops anyone from reading the file. A permissions password lets everyone read it but asks viewers to block printing or copying. This tool removes the first with your password and the second directly.'],
      ['It does not crack passwords', 'A wrong or missing password is reported. There is no guessing, and strong encryption cannot be bypassed.'],
      ['Text normally stays text', 'The file is decrypted, so searching and links keep working. If an unusual type of encryption cannot be removed, the pages are rebuilt as images and the tool says so.'],
      ['Use it lawfully', 'Unlock your own documents, or others with permission. Bank statements and payslips are a common case: unlock once, then archive them somewhere safe.']
    ],
    faq: [
      ['I forgot my password. Can this help?', 'No. Ask the sender for a new copy.'],
      ['Is the original changed?', 'No, a new file is created.'],
      ['Why did it say nothing to unlock?', 'The PDF has no encryption. Editing limits may come from your viewer.'],
      ['Are signatures kept?', 'A digital signature becomes invalid when the file changes.']
    ]
  },
  'pdf-reader': {
    lead: 'Read a PDF in the browser without installing anything: thumbnails, zoom, page jump and text search, with the file staying on your device.',
    howTo: [
      ['Drop a PDF', 'It opens on the first page.'],
      ['Move around', 'Use the arrows, type a page number or click a thumbnail.'],
      ['Adjust the view', 'Fit width, fit page, actual size, or zoom in steps. Pinch on a touch screen.'],
      ['Search', 'Type in the search box to find text.']
    ],
    sections: [
      ['When a separate reader helps', 'On a borrowed computer, in a browser that downloads PDFs instead of showing them, or when you do not want to open a document in a cloud account.'],
      ['Search works on text only', 'Scanned pages are pictures, so nothing is found in them. Save the page with PDF to JPG and run it through OCR Image to Text.'],
      ['On a phone', 'The thumbnails are hidden to leave room for the page. Fit width and pinch zoom work best.']
    ],
    faq: [
      ['Can I fill in forms or add notes?', 'No, this is a viewer.'],
      ['Can I print?', 'Use your browser or a PDF program for exact printing.'],
      ['Does it open protected files?', 'Not directly. Unlock them first.'],
      ['Is my reading position saved?', 'No. Nothing is stored after you close the page.']
    ]
  },
  /* ── Converters ── */
  'gif-to-webp': {
    lead: 'Convert a GIF picture to a smaller WebP file. Still GIFs, such as old icons and clip art, keep their transparency; from animated GIFs the first frame is saved.',
    howTo: [
      ['Set the quality', '50 to 100%. For flat graphics stay near the top.'],
      ['Drop your GIF files', 'Several at once if you like.'],
      ['Download the WebP files', 'Sizes are shown before and after.']
    ],
    sections: [
      ['Not for animations', 'The result is a still picture. If you need the movement, make the GIF lighter with the GIF Compressor, or turn the source into an MP4 or WebM video, which is far smaller than any GIF.'],
      ['Getting a poster frame', 'A first frame as WebP is useful as a preview image that loads instantly while the animation or video is fetched.'],
      ['Old GIF graphics', 'GIF has 256 colours and hard-edged transparency. WebP has neither limit, but converting cannot invent the missing shades; redraw the picture if you need smooth edges.']
    ],
    faq: [
      ['Can I choose another frame?', 'No, it is always the first one.'],
      ['Is transparency kept?', 'Yes.'],
      ['Can the WebP be larger?', 'For tiny icons with a few colours it can be. Keep the smaller file.'],
      ['Does it work in Safari?', 'Safari cannot create WebP here. The Universal Image Converter can.']
    ]
  },
  'webp-to-gif': {
    lead: 'Turn a WebP picture into a GIF for software that accepts nothing newer, such as old forum systems, e-mail programs and some embroidery or signage tools.',
    data: {"title": "How big does the GIF get?", "intro": "Four WebP pictures converted with this tool.", "head": ["Picture", "WebP", "GIF"], "rows": [["Photo of a cat, 514 × 510 px", "65 KB", "202 KB (3 times as big)"], ["Social media post with a photo, 1080 × 1350 px", "162 KB", "559 KB (3.5 times)"], ["Website screenshot, 1270 × 760 px, lossless WebP", "198 KB", "166 KB (slightly smaller)"], ["Logo with soft edges, 381 × 381 px, lossless WebP", "5.7 KB", "28 KB (5 times)"]], "note": "Expect a photo to become about three times as big and to look worse. If the program you are sending it to accepts JPG or PNG, WebP to JPG or WebP to PNG is the better choice."},
    howTo: [
      ['Drop a WebP image', 'Other picture formats work too.'],
      ['Wait a moment', 'The colours are reduced and the GIF is written.'],
      ['Download the GIF', 'It keeps the name of your file.']
    ],
    sections: [
      ["Who still asks for a GIF?", "Mostly older systems: forum avatars, some e-mail signature editors, and software for embroidery, engraving or shop signs. Nearly everything else accepts PNG, which keeps every colour and soft edges."],
      ["For a cleaner result", "Resize the picture to the size you need first, because fewer pixels make a much smaller GIF. Logos with a soft shadow look better on a solid background than on a transparent one."],
      ['256 colours at most', 'Photos lose smoothness: skies show bands and skin looks blotchy. Logos and drawings come out well. If the target also accepts JPG or PNG, use those.'],
      ['One frame', 'The result is a still GIF. An animated WebP contributes its first frame only.'],
      ['Transparency', 'GIF knows only fully visible or fully transparent pixels, and soft edges cannot be represented. For clean cut-outs choose WebP to PNG.'],
      ['Making an animation', 'Convert the frames to PNG and put them together in the GIF Maker.']
    ],
    faq: [
      ['Why is the GIF bigger than the WebP?', 'GIF compression dates from 1987 and is much weaker.'],
      ['Can I convert several files?', 'One at a time.'],
      ['Can I keep the animation?', 'No.'],
      ['Are dimensions changed?', 'No.']
    ]
  },
  'gif-compressor': {
    lead: 'Reduce the size of an animated GIF and keep it moving. Choose a level, or control colours, lossy compression and frame clean-up yourself, and compare the result before you save it.',
    howTo: [
      ['Open a GIF', 'Up to 60 MB. You can also paste one.'],
      ['Read the analysis', 'Frames, dimensions, duration and looping are shown.'],
      ['Choose a level', 'Light, Balanced, Strong or Maximum.'],
      ['Fine-tune if needed', 'Colours from 256 down to 16, lossy strength and frame options.']
    ],
    sections: [
      ['Where the size comes from', 'GIF stores each frame as a picture with up to 256 colours. Long clips, large dimensions, camera movement and film grain all cost space, because little repeats from frame to frame.'],
      ['The most effective settings', 'First let duplicate and similar frames be merged, which costs nothing visible. Then go to 128 or 64 colours. Raise lossy compression last: it adds a fine noise that shows in flat areas.'],
      ['What the tool cannot shorten', 'It does not resize or trim. Cutting the width in half saves more than any other step, so export the animation smaller if you have the source.'],
      ['When to leave GIF', 'For anything longer than a few seconds a short MP4 is often ten times smaller and looks better.']
    ],
    faq: [
      ['Will it still loop?', 'Yes, looping and timing are preserved.'],
      ['Is quality lost?', 'With fewer colours or lossy compression, yes. Compare before saving.'],
      ['Does it work for still GIFs?', 'Yes, though PNG or WebP is usually smaller.'],
      ['Are comments in the file kept?', 'No, metadata is left out.']
    ]
  },
  'video-compressor': {
    lead: 'Make a phone video small enough to send. Pick a goal such as Under 16 MB for WhatsApp, trim the parts you don\u2019t need, and save an MP4 that plays almost anywhere, without the video leaving your device.',
    howTo: [
      ['Open a video', 'MP4, MOV, WebM or MKV. Size, length, resolution and bitrate are shown.'],
      ['Choose a goal', 'High quality, Good quality, Smallest file, or a size: 25 MB for email, 16 MB for WhatsApp, 10 MB for Discord, or your own.'],
      ['Trim and adjust', 'Set a start and end, pick a resolution or leave it on Auto, and remove the sound if you don\u2019t need it.'],
      ['Compress and save', 'Watch the result, check the new size, and download the MP4.']
    ],
    sections: [
      ['Where the size goes', 'A video\u2019s size is its bitrate multiplied by its length. Phones record at a high bitrate so nothing is lost, which is why a one-minute clip can be over 100 MB. Lowering the bitrate is what shrinks the file.'],
      ['Why Auto keeps the resolution', 'Browsers encode with the graphics chip, and at the same file size a full-resolution 1080p video looks noticeably sharper than one shrunk to 720p. So Auto keeps the original resolution, up to 1080p or 4K on High quality, and only steps down when a size target leaves too few bits for it, where a smaller clean picture beats a blocky large one.'],
      ['Trimming saves the most', 'Halving the length halves the size at the same quality. Cutting the slow start and end of a clip often does more than any quality setting.'],
      ['Already small videos', 'Videos that were already compressed, such as downloads from social apps, may not shrink much. The tool caps the bitrate below the original so it never makes a file bigger on purpose, and tells you if the result isn\u2019t smaller.']
    ],
    faq: [
      ['Is there a watermark?', 'No.'],
      ['What format do I get?', 'MP4 with H.264 video and AAC sound, the most widely supported combination.'],
      ['Can I compress several videos at once?', 'One at a time.'],
      ['Does it work offline?', 'Yes, once the page has loaded and you have opened one video.']
    ]
  },
  'image-collage': {
    lead: 'Arrange photos in a neat grid for a mood board, a before-and-after or a family post. Choose the columns, the gap and the background, and save the collage as one PNG.',
    howTo: [
      ['Add your photos', 'They fill the grid from left to right in the order you add them.'],
      ['Set the grid', 'Two, three or four columns, a gap of up to 40 px and small, medium or large tiles.'],
      ['Choose a background', 'It shows in the gaps and empty tiles.'],
      ['Build and download', 'The collage is saved as collage.png.']
    ],
    sections: [
      ['Every tile is square', 'Photos are cropped around their centre to fill the tile. If a head is cut off, crop that photo yourself with the Image Cropper first.'],
      ['Complete rows look best', 'Four photos in two columns or nine in three fill the grid. With seven photos, two tiles show the background.'],
      ['How large is it?', 'Tiles are 160, 220 or 320 px. Three columns of large tiles make a picture about 1,000 px wide: good for screens and messengers, too small for a poster.']
    ],
    faq: [
      ['Can I drag photos to new places?', 'No, the order in which you add them counts.'],
      ['Can I add text?', 'Not here.'],
      ['Can I have tiles of different sizes?', 'No, this is a regular grid.'],
      ['Can I save it as JPG?', 'Convert the PNG with PNG to JPG.']
    ]
  },
  'word-to-pdf': {
    lead: 'Turn a .docx document into a PDF when Word is not at hand. Headings, lists, tables and pictures are read from the file and laid out on A4 or Letter pages.',
    howTo: [
      ['Choose the paper size', 'A4 or Letter.'],
      ['Drop a .docx file', 'Old .doc files need to be saved as .docx first.'],
      ['Press Convert to PDF', 'The PDF is saved automatically.']
    ],
    sections: [
      ['A clean version, not a replica', 'The structure of the document is converted and given a standard layout. Fonts, exact page breaks, headers, footers, columns and text boxes can differ from Word. Read the result before you send it.'],
      ['The pages are images', 'The laid-out document is stored as pictures in the PDF, so the text cannot be searched or selected. For official documents, use Word itself, LibreOffice or Google Docs and export a PDF from there.'],
      ['When it is the right tool', 'Letters, notes, essays and simple reports, particularly on a phone or a borrowed computer, and when you do not want to upload the document.']
    ],
    faq: [
      ['Does it support .doc or .odt?', 'No, only .docx.'],
      ['Are comments and tracked changes included?', 'Do not rely on it. Accept or remove changes before converting.'],
      ['Why does a page break come elsewhere?', 'The text is laid out anew with other fonts and spacing.'],
      ['Is the document uploaded?', 'No, it is read inside your browser.']
    ]
  },
  'markdown-to-html': {
    lead: 'Write or paste Markdown on one side and get a live preview and clean HTML on the other. Copy the code or save it as an .html file.',
    howTo: [
      ['Type or paste Markdown', 'The result changes as you write.'],
      ['Switch between preview and code', 'Two buttons above the output.'],
      ['Copy or download', 'Copy the HTML or save it as a file.']
    ],
    sections: [
      ['What is understood', 'Headings, bold and italic, links, images, lists, quotes, code blocks and tables. HTML inside Markdown is passed through.'],
      ['Preview and code can differ', 'Scripts and event handlers are removed from the preview for your safety, but the HTML code shows everything that was in your text. Check code from others before publishing it.'],
      ['Styling', 'The output contains structure, not design. Your site’s own style sheet decides how it looks, which is why it fits into a blog or a newsletter editor without clean-up.'],
      ['Frequent mistakes', 'A missing space after #, no empty line before a list, and links with spaces in the address are the usual reasons something is not formatted.']
    ],
    faq: [
      ['Does it include a full HTML page?', 'You get the content. Put it inside the body of your page.'],
      ['Is syntax highlighting included?', 'Code is marked up, colours are up to your site.'],
      ['Are line breaks kept?', 'A single line break joins the text. Leave an empty line for a new paragraph.'],
      ['Can I go from HTML to Markdown?', 'No, one direction only.']
    ]
  },
  /* ── Marketing ── */
  'social-image-resizer': {
    lead: 'Fit one picture to the sizes social networks expect. Twelve presets cover posts, stories, covers and thumbnails, and you can drag the picture to choose what stays visible.',
    howTo: [
      ['Choose a preset', 'Instagram, Facebook, X, LinkedIn, YouTube, WhatsApp or Pinterest.'],
      ['Load your image', 'Any format your browser shows.'],
      ['Choose a mode', 'Fill & crop, Fit with white bars, or Stretch.'],
      ['Drag and download', 'Move the picture in Fill mode and save a PNG at the exact size.']
    ],
    sections: [
      ['The presets', 'Instagram post 1080 × 1080, portrait 1080 × 1350 and story 1080 × 1920; Facebook post 1200 × 630 and cover 820 × 312; X post 1200 × 675 and header 1500 × 500; LinkedIn post 1200 × 628 and banner 1584 × 396; YouTube thumbnail 1280 × 720; WhatsApp profile 800 × 800; Pinterest pin 1000 × 1500.'],
      ['Keep the middle free', 'Profile pictures and buttons cover parts of covers and stories. Keep faces and text away from the edges, and in stories leave about 250 px empty at the top and bottom.'],
      ['One picture, several sizes', 'Start with a large photo that has space around the subject. A tight portrait cannot become a wide banner without cutting the head.']
    ],
    faq: [
      ['Is a small picture enlarged?', 'Yes, it is scaled up to the preset and may look soft. Use a source at least as large.'],
      ['Can I use a background colour other than white?', 'Not here. Fill the picture instead or prepare the background first.'],
      ['Can I make all sizes at once?', 'One preset at a time; the picture stays loaded.'],
      ['Is PNG accepted everywhere?', 'Yes by these networks, which compress uploads themselves.']
    ]
  },
  'color-palette-gen': {
    lead: 'Find colours that belong together. Take them from a photo you like, or start from one colour and get complementary, triadic, analogous and other schemes to copy.',
    howTo: [
      ['Choose a starting point', 'An image or a base colour.'],
      ['Load the image or pick the colour', 'A palette appears at once.'],
      ['Copy what you need', 'Click a swatch to copy its HEX code.']
    ],
    sections: [
      ['From a photo', 'The most frequent colours are collected and near-duplicates skipped. Photos with one clear mood give better palettes than busy ones; crop to the part you like first.'],
      ['From one colour', 'Complementary colours face each other on the colour wheel and create contrast. Analogous ones sit side by side and feel calm. Triads are lively and need one colour to lead.'],
      ['Using a palette', 'A simple rule is 60% neutral or background, 30% main colour, 10% accent. Keep the accent for buttons and links.'],
      ['Check the contrast', 'Harmony says nothing about legibility. Body text needs a contrast ratio of at least 4.5 to 1 against its background.']
    ],
    faq: [
      ['Is this the same as the Brand Color Extractor?', 'That one looks for the defining colours of a logo and ignores its background. This one collects the common colours of a picture and builds schemes.'],
      ['Which formats can I copy?', 'HEX. The Color Code Converter gives you RGB and HSL.'],
      ['Are colours exact?', 'Image colours are grouped, so they can differ slightly from a single pixel. Use the Color Picker for that.'],
      ['Are palettes saved?', 'No, copy the ones you want to keep.']
    ]
  },
  'cta-button-gen': {
    lead: 'Design a call-to-action button, see it live and take the CSS with you. Adjust text, size, colours, corners and padding, or save the button as a picture for a newsletter.',
    howTo: [
      ['Write the text', 'Two to four words that say what happens next.'],
      ['Adjust the look', 'Font size, colours, border radius and horizontal padding.'],
      ['Copy CSS or download', 'Paste the class into your style sheet, or save a PNG.']
    ],
    sections: [
      ['Wording that works', 'Start with a verb and name the result: “Download the checklist” beats “Submit”. Avoid two equally loud buttons next to each other.'],
      ['Contrast and size', 'Text on the button should have a contrast of at least 4.5 to 1. On phones a button should be at least 44 px high; 16 px text with the generated padding comes close, so add a little vertical padding if necessary.'],
      ['Finish it in your CSS', 'The code covers the normal state. Add a slightly darker colour for hover and a visible outline for keyboard focus.'],
      ['PNG buttons in e-mail', 'Pictures are often blocked. Give the image an alt text and link it, or use a styled link instead.']
    ],
    faq: [
      ['Does it create the link too?', 'No, it creates the look. Apply the class to a link or a button.'],
      ['Can I use a gradient?', 'Make one in the CSS Gradient Generator and replace the background line.'],
      ['Which font is used?', 'The font of your own site.'],
      ['Can I add an icon?', 'An emoji in the text works; other icons need your own HTML.']
    ]
  },
  'utm-builder': {
    lead: 'Tag links so your analytics show which newsletter, post or advert brought each visitor. Build a clean UTM address, or paste an existing one to see what is in it.',
    howTo: [
      ['Enter the page address', 'https is added if you leave it out.'],
      ['Fill in source, medium and campaign', 'Term and content are optional.'],
      ['Build and copy', 'The tool warns you about missing or invalid parts.'],
      ['Or decode', 'Paste a tagged link to list its parameters.']
    ],
    sections: [
      ['What the fields mean', 'Source is where the link stands (newsletter, linkedin). Medium is the kind of traffic (email, social, cpc). Campaign is the action (spring_sale). Content tells two links in one message apart, term holds a paid keyword.'],
      ['Agree on spelling', 'Analytics treats Email, email and e-mail as three media. Use lower case, underscores instead of spaces, and keep a list your whole team uses.'],
      ['Never tag internal links', 'A UTM link from one page of your site to another starts a new session and overwrites where the visitor really came from.'],
      ['Links with # or ?', 'Parameters are placed before any # part and added correctly to addresses that already contain a question mark.']
    ],
    faq: [
      ['Do UTM links hurt SEO?', 'Not if your pages have a canonical link, which tells search engines which address counts.'],
      ['Where do I see the results?', 'In Google Analytics 4 under Reports, Acquisition, Traffic acquisition.'],
      ['Can visitors see the tags?', 'Yes, they are part of the address, so do not put personal data in them.'],
      ['Should I shorten the link?', 'For print and social posts it looks better. The parameters survive the redirect.']
    ]
  },
  'og-image-gen': {
    lead: 'Create the preview picture that appears when a page is shared. Enter a title, a subtitle and your brand, choose three colours and download a 1200 × 630 px PNG.',
    howTo: [
      ['Write the title', 'It wraps over several lines in the preview.'],
      ['Add subtitle and logo text', 'For example your domain and brand name.'],
      ['Choose the colours', 'Background, accent and text.'],
      ['Download and upload', 'Place the file on your site and link it in the og:image tag.']
    ],
    sections: [
      ['Make it readable when small', 'In a feed the picture may be only 300 px wide. Five to eight words and strong contrast work; a whole sentence does not.'],
      ['Adding it to a page', 'Use a full address: <meta property="og:image" content="https://example.com/preview.png">. The Meta Tag Generator writes this together with the other tags.'],
      ['Why the old picture still appears', 'Networks store previews. Use Facebook’s Sharing Debugger or LinkedIn’s Post Inspector to refresh them, or change the file name.'],
      ['Alt text', 'Add og:image:alt with a short description so people using screen readers know what is shown.']
    ],
    faq: [
      ['Can I upload a photo or logo file?', 'No, the design is made of text and colours.'],
      ['Does one size fit every network?', '1200 × 630 px is accepted by Facebook, LinkedIn, X, WhatsApp, Slack and others.'],
      ['Do I need a different picture for every page?', 'It helps. At least give your most shared pages their own.'],
      ['Is the PNG too heavy?', 'Flat designs are small. If needed, convert to JPG.']
    ]
  },
  'pdf-lead-magnet': {
    lead: 'Turn a list of tips, steps or resources into a simple branded PDF you can offer in return for a newsletter sign-up. Type one item per line and choose a layout.',
    howTo: [
      ['Choose a template', 'Checklist, step-by-step guide, cheatsheet or resource list.'],
      ['Enter title, brand and colour', 'They form the header and footer.'],
      ['Write one item per line', 'New pages are added when the list is long.'],
      ['Generate the PDF', 'It is named after your title.']
    ],
    sections: [
      ['Short and useful wins', 'A one-page checklist that saves somebody an hour is worth more than a 30-page e-book nobody opens. Solve one concrete problem and name it in the title.'],
      ['Keep items short', 'Long items wrap onto further lines, but a checklist is easiest to use when each point fits on one, about 80 characters.'],
      ['Letters the PDF knows', 'The built-in font covers Western European languages. If your text contains other scripts or emoji, the tool names the character instead of making a broken file.'],
      ['Delivering it', 'Link the file in the welcome e-mail instead of the thank-you page, so that the address has to be real.']
    ],
    faq: [
      ['Can I add my logo?', 'Only your brand name as text.'],
      ['Is there any branding from this site?', 'No. The footer shows only your brand and the page number.'],
      ['Which page size is used?', 'A4.'],
      ['Can I edit the PDF later?', 'Change the text here and generate it again.']
    ]
  },
  'brand-color-extract': {
    lead: 'Read the colours of a logo and get them as HEX, RGB and HSL, plus CSS variables for your project. White, grey and black backdrops are left out so the brand colours come first.',
    howTo: [
      ['Upload the logo', 'A large PNG with a transparent background is ideal.'],
      ['Look at the swatches', 'Up to six colours, the most used first.'],
      ['Copy', 'Click a swatch, copy the CSS variables or save the palette as PNG.']
    ],
    sections: [
      ['How colours are chosen', 'The picture is searched for clearly different colours that cover a visible area. The blended pixels along edges are ignored, and each result is a colour that really occurs in the file where possible.'],
      ['The source matters', 'A JPG screenshot of a logo contains compression noise and slightly wrong shades. Ask for the original file, or look the values up in the brand guide, which always overrides a measurement.'],
      ['Using the CSS variables', 'Paste the block into your style sheet and write var(--brand-primary) wherever the colour is needed. Changing the brand then means changing one line.'],
      ['Other people’s brands', 'Colours can be part of a trademark. Use competitors’ palettes for comparison, not as your own identity.']
    ],
    faq: [
      ['Why is black or grey missing?', 'Neutral backdrops are skipped. Neutral colours inside the logo are listed after the others.'],
      ['Does it work with photos?', 'It does, but the Color Palette Generator is made for that.'],
      ['Can I get Pantone or CMYK values?', 'No. They depend on ink and paper and need a colour library.'],
      ['Can I upload an SVG?', 'If your browser displays it as an image, yes.']
    ]
  },
  'hashtag-gen': {
    lead: 'Get a shuffled set of established hashtags for design, marketing, photography, business or technology posts and copy them in one click.',
    howTo: [
      ['Choose a category', 'Five are available.'],
      ['Say how many you want', 'Each category holds up to 30.'],
      ['Generate and copy', 'Press again for a different selection.']
    ],
    sections: [
      ['A starting set, not live data', 'The lists are fixed and do not measure current popularity. Look a tag up in the app before you use it, to see whether the posts match yours and whether it is still active.'],
      ['Mix large and small tags', 'Broad tags such as #Photography bury a new post within seconds. Add two or three specific ones, such as your city, your technique or your niche, where you can stay visible.'],
      ['How many?', 'Instagram allows 30 but suggests three to five; LinkedIn posts work well with three; on X one or two are enough. Relevance matters more than number.'],
      ['Accessibility', 'Capitalise each word, as in #WebDesign, so that screen readers pronounce it correctly.']
    ],
    faq: [
      ['Can I enter my own topic?', 'No, choose one of the five categories.'],
      ['How many tags does a category have?', '30. If you ask for more, you get all 30.'],
      ['Are banned hashtags filtered?', 'The lists contain common professional tags, but platforms change their rules. Check if a post gets unusually little reach.'],
      ['Caption or first comment?', 'Both work on Instagram. Choose whichever you find tidier.']
    ]
  },
  /* ── Developer ── */
  'password-generator': {
    lead: 'Generate random passwords of 8 to 64 characters with the browser’s cryptographic random source. Nothing is sent or stored, and the strength is shown in bits.',
    howTo: [
      ['Choose the length', '16 is the default; use 20 or more for important accounts.'],
      ['Choose the characters', 'Upper case, numbers and symbols can be switched off if a site forbids them.'],
      ['Generate and copy', 'Every selected kind of character is guaranteed to appear.']
    ],
    sections: [
      ['Why the randomness matters', 'Characters are drawn without bias from the operating system’s secure generator, the same source used for encryption keys. People cannot do this in their heads: invented passwords follow patterns that attackers try first.'],
      ['Reading the strength', 'Each bit doubles the number of attempts needed. Below 50 bits is weak, 75 to 110 is strong, above that very strong. Sixteen characters with all types give a little over 100 bits.'],
      ['Length beats symbols', 'If a site refuses symbols, add three characters instead.'],
      ['Where to keep them', 'Use a password manager with one long passphrase you can remember, and turn on two-factor sign-in. Never use the same password twice.']
    ],
    faq: [
      ['Can you see my password?', 'No. It is created in your browser and disappears with the page.'],
      ['Is it safe on a shared computer?', 'Close the page afterwards and clear the clipboard, for example by copying another text.'],
      ['Why does a site reject it?', 'Some limit the length or certain symbols. Switch symbols off and make it longer.'],
      ['How often should I change passwords?', 'When there is reason to suspect a leak. Routine changes lead to weaker ones.']
    ]
  },
  'css-gradient-gen': {
    lead: 'Build linear, radial or conic CSS gradients with as many colours as you like, see them at once and copy the code, with prefixes for old browsers where they are needed.',
    howTo: [
      ['Choose the type', 'Linear and conic gradients have an angle.'],
      ['Set the colours', 'Each has a position from 0 to 100%. Add or remove as many as you need.'],
      ['Repeat if you want stripes', 'Tick Repeat to continue the pattern.'],
      ['Copy CSS', 'Paste it into your style sheet.']
    ],
    sections: [
      ['Avoiding the grey middle', 'Blue to yellow or red to green passes through a muddy grey. Put a third colour between them, such as violet or orange, and the transition stays vivid.'],
      ['Hard edges and stripes', 'Give two colours the same position to get a sharp line. Together with Repeat this makes stripes without an image.'],
      ['Conic gradients', 'They turn around the centre and are the simplest way to draw pie charts, colour wheels and loading rings.'],
      ['Text on gradients', 'Check the contrast at both ends. A semi-transparent dark layer behind the text is a simple remedy.']
    ],
    faq: [
      ['Is a gradient faster than an image?', 'Yes. It needs no download and stays sharp at any size.'],
      ['Do I need the -webkit- line?', 'Only for very old browsers. You can delete it.'],
      ['Can I use transparency?', 'The colour fields are opaque. Add alpha to the codes after copying.'],
      ['Why does my gradient show bands?', 'Very subtle transitions over large areas can band on some screens. Increase the colour difference.']
    ]
  },
  'base64-encoder': {
    lead: 'Convert text to Base64 and back, including accents, emoji and other scripts. URL-safe output, missing padding and data addresses are handled, and errors are explained.',
    howTo: [
      ['Choose Encode or Decode', 'Swap moves the result back into the input.'],
      ['Paste your text', 'Line breaks in Base64 do not matter.'],
      ['Convert and copy', 'Tick URL-safe for use in links and tokens.']
    ],
    sections: [
      ['What Base64 is for', 'It writes any data with 64 harmless characters so that it survives systems made for text: e-mail attachments, JSON fields, HTTP headers and images embedded in CSS. The result is about a third longer.'],
      ['It is not encryption', 'Anyone can decode it in a second. Never hide passwords or keys with it.'],
      ['The URL-safe variant', 'Plus and slash have a meaning in addresses, so they are replaced by minus and underscore and the equals signs are dropped. JSON Web Tokens use this form; decode the part before the first dot to see the header.'],
      ['When decoding fails', 'You are told about an invalid character or a cut-off string. If the content is valid but not text, it is probably a picture or a compressed file.']
    ],
    faq: [
      ['Which text encoding is used?', 'UTF-8.'],
      ['Can I encode a file?', 'This tool handles text only.'],
      ['What do the equals signs mean?', 'They fill the last group of four characters. They carry no data.'],
      ['Why does another tool give a different result?', 'It may use another text encoding or add line breaks.']
    ]
  },
  'json-formatter': {
    lead: 'Check, indent or minify JSON without changing a single value. Long numbers and escaped characters stay exactly as they were, which many formatters get wrong.',
    howTo: [
      ['Paste your JSON', 'It is checked while you type.'],
      ['Format or Minify', 'Indent it for reading or remove all spaces for sending.'],
      ['Copy', 'The result replaces the text in the box.']
    ],
    sections: [
      ['Why exact numbers matter', 'JavaScript keeps about 16 digits. A formatter that reads and rewrites the data turns the ID 12345678901234567890 into 12345678901234567000. Here the original characters are kept and only the white space changes.'],
      ['The usual errors', 'A comma after the last item, single quotes instead of double ones, keys without quotes, comments, and NaN or undefined are all invalid in JSON, even though JavaScript accepts them.'],
      ['Reading error messages', 'The position counts characters from the start. The real mistake is often just before it, for instance a missing comma in the previous line.'],
      ['Private data', 'API answers often contain tokens and customer data. Nothing you paste leaves the page.']
    ],
    faq: [
      ['Does it sort keys?', 'No, the order is preserved.'],
      ['Can it repair broken JSON?', 'No, it shows where the problem is.'],
      ['Is there a size limit?', 'No fixed limit; several megabytes may take a moment.'],
      ['Are duplicate keys reported?', 'No. They are technically allowed, but most programs keep only the last one.']
    ]
  },
  'meta-tag-gen': {
    lead: 'Write the title, description, canonical, Open Graph and X Card tags of a page in one go. Character counters help with length and special characters are escaped correctly.',
    howTo: [
      ['Enter title and description', 'The counters show the length.'],
      ['Add page and image address', 'Both are optional but recommended.'],
      ['Generate', 'Tags for missing fields are left out instead of being empty.'],
      ['Copy into the head', 'Replace existing tags rather than adding a second set.']
    ],
    sections: [
      ['Titles', 'Put the topic first and the brand last, and keep it under about 60 characters. Every page needs its own; Google rewrites titles that are repeated or stuffed with keywords.'],
      ['Descriptions', 'They do not raise the ranking, but they persuade people to click. Say what the page offers in 120 to 160 characters.'],
      ['Canonical', 'It names the preferred address when the same page can be reached in several ways, for example with tracking parameters. Use the full address with https.'],
      ['Open Graph', 'These tags control the preview on social networks and in chats. The picture should be 1200 × 630 px; the Open Graph Image Generator makes one.']
    ],
    faq: [
      ['Do I need the keywords tag?', 'No. Google has ignored it for many years.'],
      ['Why does Google show another description?', 'It often quotes a passage that fits the search better.'],
      ['Where do I paste the tags in WordPress?', 'Use the fields of your SEO plugin instead, which create the same tags.'],
      ['How do I test the preview?', 'With Facebook’s Sharing Debugger or LinkedIn’s Post Inspector.']
    ]
  },
  'color-contrast-checker': {
    lead: 'Check whether text and background colours have enough contrast for WCAG AA and AAA. Enter colours as HEX, RGB or HSL, see the exact ratio and a live preview, and get the closest accessible colours when a pair fails.',
    howTo: [
      ['Enter the foreground colour', 'The colour of the text, icon or border. Type HEX, RGB or HSL, paste any CSS colour or use the picker; the other formats follow.'],
      ['Enter the background colour', 'The colour directly behind it. Use Swap to check the reverse, for example a light button label on a dark fill.'],
      ['Read the ratio and results', 'Each WCAG criterion shows Pass or Fail: AA and AAA for normal and large text, and 3:1 for UI components and graphics.'],
      ['Check the preview', 'Headings, body text, small and large text, a button, a form field and an icon update as you change the colours. Type your own heading and text.'],
      ['Apply a suggestion', 'If the pair fails, pick the closest passing foreground or background colour, check its ratio, and press Use or copy its HEX code.']
    ],
    sections: [
      ['How the ratio is calculated', 'Each channel is divided by 255 and converted to linear light: values up to 0.04045 are divided by 12.92, larger ones become ((c + 0.055) / 1.055) to the power 2.4. Relative luminance is 0.2126 R + 0.7152 G + 0.0722 B, and the contrast ratio is (L1 + 0.05) / (L2 + 0.05) with the lighter colour on top. The result runs from 1:1 to 21:1.'],
      ['Which threshold applies', 'Normal text needs 4.5:1 for AA and 7:1 for AAA. Large text, at least 18pt (24px) regular or 14pt (about 18.7px) bold, needs 3:1 for AA and 4.5:1 for AAA. The visible parts of buttons, form fields, focus indicators, icons and charts need 3:1 against what is next to them.'],
      ['No rounding up', 'WCAG thresholds are exact. A pair at 4.49:1 fails AA for normal text even though it looks close. The checker compares the unrounded ratio and cuts the number it displays to two decimals rather than rounding it.'],
      ['Suggestions that keep your colour', 'Suggestions keep the hue and as much colourfulness as the screen can show, and move only the perceived lightness in the OKLCH colour space until the pair passes. Each one is rounded to a real HEX colour and measured again, so the ratio shown is the ratio you get.'],
      ['What a pass does and does not mean', 'Contrast requirements depend on how colours are used: logos, disabled controls and decoration are exempt, and text over images must be checked against the lightest or darkest area behind it. One passing pair does not make a page or website WCAG compliant.']
    ],
    faq: [
      ["How is the contrast ratio calculated?", "With the WCAG formula. Each colour’s red, green and blue values are converted to linear light, combined into relative luminance (0.2126 R + 0.7152 G + 0.0722 B), and the ratio is (L1 + 0.05) / (L2 + 0.05), where L1 is the lighter colour. It runs from 1:1 for identical colours to 21:1 for black on white."], ["What contrast do I need for WCAG AA and AAA?", "AA (success criterion 1.4.3) needs 4.5:1 for normal text and 3:1 for large text. AAA (1.4.6) needs 7:1 for normal text and 4.5:1 for large text. Buttons, form field borders, focus indicators, icons and chart elements need 3:1 under non-text contrast (1.4.11, WCAG 2.1)."], ["What counts as large text?", "At least 18pt (24px) in a regular weight, or 14pt (about 18.7px) in bold. Everything smaller is normal text."], ["Why does 4.49:1 fail when it is almost 4.5:1?", "WCAG thresholds are exact, so the ratio is not rounded up. The checker compares the unrounded ratio and truncates the number it shows, so it never displays 4.50 for a pair that fails."], ["How do the colour suggestions work?", "Each suggestion keeps the hue and as much of the colourfulness as possible and changes only the perceived lightness (OKLCH), stopping at the first colour that reaches 4.5:1 or 7:1. Every suggestion is rounded to a real HEX colour and its ratio measured again before it is shown."], ["Can I check a transparent text colour?", "Yes. Give the foreground an opacity, for example rgba(0, 0, 0, 0.6) or an eight-digit HEX code, and it is checked as the colour it shows over the background. The background must be opaque."], ["Does a passing result make my website accessible?", "No. A passing pair only shows that these two colours have enough contrast for the use you check. Compliance depends on every criterion on every page, and contrast requirements depend on how the colours are actually used."], ["Are my colours sent anywhere?", "No. All calculations run in your browser."]
    ]
  },
  'color-converter': {
    lead: 'Type a colour in any CSS notation and get it as HEX, RGB, HSL, HSB and a CSS variable. Names such as tomato, short HEX codes and transparent colours are understood.',
    howTo: [
      ['Enter a colour', 'For example #6366f1, rgb(99 102 241), hsl(239 84% 67%) or tomato. Or use the picker.'],
      ['Read all formats', 'They update together.'],
      ['Click to copy', 'Each line copies its value.']
    ],
    sections: [
      ['Which notation when', 'HEX is compact and works everywhere. RGB is handy in scripts. HSL is the easiest to adjust by hand: change the lightness for hover states, the saturation for calmer versions. HSB, also called HSV, is what design programs show in their pickers.'],
      ['HSL and HSB are not the same', 'Both start with hue, but 50% lightness in HSL is the full colour, while in HSB the full colour has 100% brightness. Mixing them up gives wrong shades.'],
      ['Transparency', 'With an alpha value you get RGBA, HSLA and eight-digit HEX, where the last two digits are the opacity: 80 is about 50%.'],
      ['Rounding', 'HSL and HSB are shown in whole numbers, so converting back can differ by one step. Keep HEX or RGB as your reference.']
    ],
    faq: [
      ['Can it convert to CMYK?', 'No. That needs a profile of the printer and paper.'],
      ['Does it understand oklch?', 'If your browser does, the colour may be accepted, though values outside the normal range cannot be shown exactly.'],
      ['Is #fff the same as #ffffff?', 'Yes.'],
      ['How do I check contrast?', 'Use a contrast checker with the HEX values; this tool only converts.']
    ]
  },
  'url-encoder': {
    lead: 'Encode text for use in a web address, or read an encoded one. Choose between a single value and a complete link, and get a clear message when something cannot be decoded.',
    howTo: [
      ['Choose Encode or Decode', 'The options change accordingly.'],
      ['Paste your text', 'Tick Full URL if it is a whole link.'],
      ['Convert and copy', 'For form data, tick the plus option when decoding.']
    ],
    sections: [
      ['One value or a whole link?', 'A value that goes after an equals sign must have every special character encoded, including / and &. In a whole link those characters have a job and must stay. Encoding a whole link as a value breaks it.'],
      ['Spaces: %20 or +', 'In a path a space is %20. In data sent by web forms it may be a plus sign. That is why a decoded search term can show plus signs unless you tick the option.'],
      ['Double encoding', 'If you see %2520, a value has been encoded twice: %25 is the percent sign itself. Decode it twice and fix the code that did it.'],
      ['International characters', 'Letters outside English are written as UTF-8 bytes: é becomes %C3%A9.']
    ],
    faq: [
      ['Which characters never need encoding?', 'Letters, digits and - _ . ~'],
      ['Why can’t my text be decoded?', 'A percent sign must be followed by two hexadecimal digits. The position of the first bad one is shown.'],
      ['Is it the same as Base64?', 'No. Base64 rewrites everything, URL encoding only the characters that are unsafe.'],
      ['Can I encode several lines?', 'Yes. Line breaks become %0A.']
    ]
  },
  'text-diff': {
    lead: 'Paste two versions of a text and see what was added and removed, down to single words. Lines that moved little are matched, so one inserted paragraph does not mark everything after it.',
    howTo: [
      ['Paste the original', 'On the left.'],
      ['Paste the changed text', 'On the right.'],
      ['Press Compare', 'Additions are green, removals red and struck through, with a count above.']
    ],
    sections: [
      ['Lines first, then words', 'Unchanged lines are found with the same method used by version control systems. Lines that changed are then compared word by word, so you see the edit and not just the line.'],
      ['Reading the numbers', 'A changed line counts as one removed and one added. Word counts show how large the edit really was.'],
      ['White space counts', 'Different indentation or a trailing space is a difference. If everything seems changed, one version may use other line endings or tabs: paste both into a plain editor first.'],
      ['Good uses', 'Checking a contract that came back from the other side, comparing configuration files, or finding what an editor did to your article.']
    ],
    faq: [
      ['Can I compare Word or PDF files?', 'Copy the text into the boxes. PDF to Text helps with PDFs.'],
      ['Is upper and lower case significant?', 'Yes.'],
      ['Can I save the comparison?', 'Not as a file. Take a screenshot or print the page.'],
      ['Are confidential texts safe?', 'They are compared in your browser and not sent anywhere.']
    ]
  },
  'regex-tester': {
    lead: 'Try a regular expression on your own text and watch the matches light up as you type. Capture groups, including named ones, are listed, and broken patterns are explained.',
    howTo: [
      ['Type a pattern', 'Without the slashes.'],
      ['Set the flags', 'g for all matches, i to ignore case, m for line starts and ends.'],
      ['Paste test text', 'Matches and groups update live.']
    ],
    sections: [
      ['JavaScript flavour', 'Patterns run in your browser’s engine. Most syntax is the same in Python, PHP or Java, but lookbehind, named groups and Unicode classes are written or supported differently in some of them.'],
      ['Frequent mistakes', 'An unescaped dot matches any character, so write \\. for a real one. A greedy .* takes as much as it can; .*? stops at the first chance. ^ and $ mean the whole text unless m is on.'],
      ['Slow patterns', 'Nested repetition such as (a+)+ can take extremely long on certain text and freeze the page. Avoid repeating something that is itself repeated.'],
      ['Test what should not match', 'A pattern that finds all valid entries may also accept wrong ones. Put counter-examples in the text as well.']
    ],
    faq: [
      ['Can it replace text?', 'No, it finds matches.'],
      ['Why are only the first groups shown?', 'Groups are listed for the first match to keep the view readable.'],
      ['How many matches are shown?', 'Up to 5,000.'],
      ['Can I check e-mail addresses with a regex?', 'Only roughly. Sending a confirmation message is the reliable test.']
    ]
  },
  'slug-generator': {
    lead: 'Turn a headline into a clean address ending: lower case, hyphens or underscores, no special characters. Accents are simplified, and Cyrillic and Greek letters are transcribed.',
    howTo: [
      ['Type or paste a title', 'The slug appears as you type.'],
      ['Choose the separator', 'Hyphens for web pages, underscores for file names.'],
      ['Copy', 'The length is shown next to it.']
    ],
    sections: [
      ['What makes a good slug', 'Three to six meaningful words. Leave out filler such as “the” or “how to” if the meaning survives, and leave out years and numbers that will change.'],
      ['Hyphens or underscores?', 'Google recommends hyphens, because it reads them as spaces between words.'],
      ['Languages', 'Ü becomes u, ß becomes ss, ø becomes o, and Cyrillic and Greek are written in Latin letters. Characters that cannot be converted, such as Chinese or Hindi, are left out and you are told; use an English version of the title.'],
      ['Changing a slug later', 'Every old link breaks unless you add a permanent (301) redirect from the old address to the new one.']
    ],
    faq: [
      ['Is there a maximum length?', 'Technically a very long one. Under 60 characters is practical.'],
      ['Are stop words removed?', 'No, you decide what to shorten.'],
      ['Why lower case?', 'Some servers treat Page and page as two addresses.'],
      ['Does the slug affect ranking?', 'Slightly. Its main value is that people understand the link.']
    ]
  },
  'text-case-converter': {
    lead: 'Change the case of a text with one click: upper, lower, title and sentence case for writing, and camelCase, PascalCase, snake_case and kebab-case for code.',
    howTo: [
      ['Paste your text', 'Several lines are fine.'],
      ['Press a style', 'The result appears below.'],
      ['Copy, or use it as input', 'Chain two conversions with Use as input.']
    ],
    sections: [
      ['Title case and small words', 'Words such as a, the, and, of, in and to stay lower case unless they begin a title or sentence, close to what most English style guides ask. Other languages capitalise titles differently, so use sentence case there.'],
      ['Code styles', 'camelCase is common for JavaScript variables, PascalCase for classes, snake_case for Python and databases, kebab-case for CSS and addresses. Existing camelCase and abbreviations are split sensibly: parseHTTPResponse becomes parse_http_response.'],
      ['Names need a second look', 'No program knows that McDonald, iPhone or van Gogh have their own spelling. Check proper names after converting.'],
      ['All capitals', 'Long passages in capitals are tiring to read and screen readers may spell them out. Prefer bold or a heading.']
    ],
    faq: [
      ['Does it work with accents and other alphabets?', 'Yes, wherever the script has upper and lower case.'],
      ['Are apostrophes kept?', 'In normal text yes; in code styles they are dropped.'],
      ['Is each line treated separately?', 'In the code styles yes, which is useful for lists of names.'],
      ['Can I undo it?', 'The original stays in the upper box until you replace it.']
    ]
  },
  'timestamp-converter': {
    lead: 'Translate Unix timestamps into dates and back. Seconds, milliseconds, microseconds and nanoseconds are recognised automatically, and you see local time, UTC and ISO 8601 together.',
    howTo: [
      ['Paste a timestamp', 'The unit is detected from its size.'],
      ['Read the date', 'Local time with your time zone, UTC and ISO.'],
      ['Or choose a date', 'Say whether it is UTC or your local time and get seconds and milliseconds.']
    ],
    sections: [
      ['What the number means', 'Seconds since midnight UTC on 1 January 1970. Ten digits are seconds and thirteen milliseconds for today’s dates; the tool tells you how it read your number.'],
      ['Time zones', 'A timestamp has no time zone, it names one moment everywhere. Differences appear only when it is displayed. If a result is off by whole hours, a local time was treated as UTC or the other way round.'],
      ['The year 2038', 'Systems that store seconds in a signed 32-bit number overflow on 19 January 2038. Use 64-bit values in new databases.'],
      ['In code', 'JavaScript’s Date.now() gives milliseconds, Python’s time.time() and PHP’s time() give seconds. Forgetting the factor of 1,000 leads to dates in 1970 or far in the future.']
    ],
    faq: [
      ['Can timestamps be negative?', 'Yes, for dates before 1970.'],
      ['Are leap seconds counted?', 'No, Unix time ignores them.'],
      ['Which format should I store?', 'A timestamp or ISO 8601 in UTC. Convert to local time only for display.'],
      ['Is daylight saving time considered?', 'Yes, for your own time zone at the date in question.']
    ]
  }
};
