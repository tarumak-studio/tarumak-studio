/* photo-pages-content.js — text for the pages about one photo document.
 * Each page opens the Passport Photo Maker with `preset` already chosen.
 * Built by build-photo-pages.js. Rules were read at the linked sources in
 * December 2026 unless a row says otherwise; keep the presets in
 * passport-engine.js in step with these tables.
 * Section items: a string is a paragraph, an array is a list. HTML allowed.
 */
'use strict';
const L = (href, text) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${text}</a>`;
const IN_PASSPORT = 'https://www.eoibogota.gov.in/content/Guidelines-for-uploading-of-ICAO-photograph-signature-and-Documents-which-are-mandatory-at-applicants-level_1.pdf';
const OCI_FAQ = 'https://ociservices.gov.in/onlineOCI/faq';
const VANCOUVER = 'https://www.cgivancouver.gov.in/public_files/assets/pdf/OCI-Photo-Specification.pdf';
const VFS_US = 'https://www.vfsglobal.com/one-pager/india/united-states-of-america/oci-services/index.html';
const US_PHOTOS = 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos.html';
const US_DIGITAL = 'https://travel.state.gov/content/travel/en/us-visas/visa-information-resources/photos/digital-image-requirements.html';

const PHOTO_PAGES = [
  {
    slug: 'india-passport-photo', preset: 'india-passport', crumb: 'India passport photo',
    title: 'India Passport Photo Size: 630 × 810 px Maker, Free',
    desc: 'Make an Indian passport photo in 630 × 810 px on white, with the face at 80–85% as the official guidelines ask. Free, private, nothing is uploaded.',
    h1: 'India passport photo: 630 × 810 px and 35 × 45 mm',
    lead: 'Crop your photo to the size in the Indian passport photo guidelines and check the face height before you upload it. The tool below is already set to India passport.',
    card: 'India passport photo', cardText: '630 × 810 px, white background, face at 80–85% of the photo.',
    table: {
      title: 'Indian passport photo rules',
      rows: [
        ['Image size', '630 × 810 px, in colour'],
        ['Print size', '35 × 45 mm has the same shape. Some missions abroad ask for 2 × 2 in instead'],
        ['Face', '80–85% of the photo, with the top of the shoulders visible'],
        ['Background', 'White'],
        ['Head', 'Full head from the top of the hair to the bottom of the chin, centred and not tilted'],
        ['Expression', 'Natural, mouth closed, eyes open, looking at the camera'],
        ['Glasses', 'Taken off, to avoid reflections'],
        ['Head covering', 'Only for religious reasons. The face must be visible from chin to forehead, with both edges'],
        ['Editing', 'The photo should be “unaltered by computer software”'],
        ['File size', 'Not given in the guidelines. Most guides report 250 KB, so the tool stays under that']
      ],
      note: `Source: ${L(IN_PASSPORT, 'photo guidelines for passport applications (PDF)')}, published by the Embassy of India, Bogotá. Read in December 2026.`
    },
    sections: [
      ['Take the photo so it needs no editing', [
        'The guidelines say the photo should not be altered by software. They do not say how that applies to cropping, but you cannot reach 630 × 810 px without it. Changing the background, smoothing skin or using a filter is a different matter, so get those things right in the room:',
        ['Stand about half a metre in front of a plain white wall, so that your shadow falls below the frame.', 'Put the phone at eye level, 1.5 metres away. That distance is in the guidelines: closer than that, the nose looks larger and the ears smaller.', 'Face a window. Light from one side leaves half the face dark, and the guidelines show side, top and bottom lighting as rejected examples.', 'Wear a colour that stands out from the wall. A white shirt disappears into it.', 'Ask someone else to take it. A selfie at arm’s length is too close.'],
        'If your wall is not white, the tool can replace the background. Treat that as a fallback, because it is an edit.'
      ]],
      ['Why the face looks so large', [
        'Many passport rules ask for a head of 70–80% of the photo height. The Indian guidelines ask for 80–85%, which is 36 to 38 mm on a 45 mm print. They also want the full head in the picture, from the top of the hair to the chin.',
        'The guidelines do not say whether hair counts towards the 80–85%. The tool can only measure the skull, from the chin to the crown, and hair usually adds 2 to 4 mm above it. It therefore asks for 32 to 36 mm from the chin to the crown, which brings most heads to about 80–85% with the hair. If your hair is high, zoom out until all of it is in the picture; if you have none, zoom in to the upper end of the range.'
      ]],
      ['Uploading it to Passport Seva', [
        'The same document explains the upload for people who apply through an Indian embassy or consulate:',
        ['After you submit the form, open <b>My Application</b>, click the three dots and choose <b>Upload Recent Photograph/Signature</b>.', 'You have 12 upload attempts for one application, counting the photo, the signature and the documents.', 'After 12 attempts the form cannot be used any more and you have to fill in a new one, so check the file first.'],
        'In the tool, use the button <b>Online upload JPG (630 × 810 px)</b>. It saves the exact pixels and lowers the JPG quality only if the file would be over 250 KB.'
      ]],
      ['Applying from abroad? Check the print size', [
        `Printed photos are where missions differ. The ${L(VANCOUVER, 'sheet from the Consulate General of India in Vancouver')}, for example, asks for 2 × 2 inch passport photos with the head 35–40 mm high. If your mission says the same, choose <b>India visa or mission print (2 × 2 in)</b> in the tool.`
      ]],
      ['Photos of babies and children', [
        'The child must be alone in the picture: the guidelines reject a toy, a supporting hand, another person or a patterned seat in the frame. The simplest way is to lay a baby on a plain white sheet and take the photo from directly above, with your shadow out of the way.',
        'The face detector is less reliable with very young babies. If it finds no face, position the photo by hand with the guide lines.'
      ]]
    ],
    faq: [
      ['What is the size of an Indian passport photo in pixels?', '630 pixels wide and 810 pixels high, in colour on a white background. That is the size in the photo guidelines published by Indian embassies for passport applications.'],
      ['What is the KB limit for the photo?', 'The photo guidelines give no limit. Most guides report 250 KB, so this tool keeps the upload file under 250 KB. If the upload page shows another number, follow the page.'],
      ['Is an Indian passport photo 35 × 45 mm or 2 × 2 inches?', 'The online photo of 630 × 810 px has the shape of 35 × 45 mm. Some missions abroad, such as the consulate in Vancouver, ask for printed photos of 2 × 2 inches. Check the page of the office where you apply.'],
      ['Can I make the background white with the tool?', 'Yes, but the guidelines ask for a photo that is not altered by software. A photo taken in front of a white wall is the safer choice.'],
      ['Can I wear glasses?', 'The guidelines say glasses should be taken off to avoid reflections.'],
      ['Does the tool guarantee that my photo is accepted?', 'No. It sets the size and checks the position of the face. The passport office also looks at the light, the sharpness and your expression, and it can take a new photo of you.']
    ]
  },
  {
    slug: 'oci-photo', preset: 'india-oci', crumb: 'OCI photo',
    title: 'OCI Photo Size: Square JPG Under 200 KB, Not White',
    desc: 'Make an OCI card photo for the online form: a square JPG of 200 to 900 px, under 200 KB, on a light background that is not white. Free and private.',
    h1: 'OCI photo: square, under 200 KB and not on white',
    lead: 'The OCI portal wants a square photo with a light background that is not white, which surprises people who bring a normal passport photo. The tool below is already set to OCI and warns you if the background is white.',
    card: 'OCI card photo', cardText: 'Square, 200–900 px, up to 200 KB, light background but not white.',
    table: {
      title: 'OCI photo and signature rules',
      rows: [
        ['Photo shape', 'Square: width and height must be equal'],
        ['Photo pixels', 'At least 200 × 200, at most 900 × 900'],
        ['Print size', 'Not less than 51 × 51 mm'],
        ['Face', '“80% coverage of face”, in the middle, with head and shoulders from the front'],
        ['Background', '“Plain light color background (not white)”, without a border'],
        ['Format', 'JPG or JPEG, for the photo and the signature'],
        ['File size', 'Up to 200 KB for each of the two files'],
        ['Signature shape', 'Three times as wide as high, for example 600 × 200 px (VFS Global, United States)']
      ],
      note: `Sources: ${L(OCI_FAQ, 'Online OCI Services, frequently asked questions')} and, for the signature shape, ${L(VFS_US, 'VFS Global, OCI services in the United States')}. Read in December 2026.`
    },
    sections: [
      ['The background: light, but not white', [
        'The portal says photos that do not meet its standards will be rejected and may delay the application, and white is the easiest rule to miss. Three ways to get it right:',
        ['Take the photo in front of a pale blue, pale grey or cream wall.', 'Hang up a plain light blue or light grey bed sheet, pulled flat, and stand half a metre in front of it.', 'If you already have a good photo on white, choose <b>Light blue</b> or <b>Light grey</b> in step 3 of the tool. The hair keeps its soft edge.'],
        `There is a contradiction you may run into: the ${L(VANCOUVER, 'photo sheet of the consulate in Vancouver')} asks for plain white or off-white on printed photos. For the online upload, follow the portal. For printed photos, follow the office that receives them.`
      ]],
      ['What “80% coverage of face” means in practice', [
        'The portal does not explain how it measures the 80%. The Vancouver sheet is more precise: the face takes 70 to 80% of the photo, or 35 to 40 mm on a 2 × 2 inch photo. The tool uses that range, so the result fits both descriptions as closely as possible.',
        'This is a larger head than on a US passport photo, which is also 2 × 2 inches. A US photo reused for OCI often has a head that is too small as well as a white background.'
      ]],
      ['Making the signature file', [
        'Sign on plain white paper with a dark pen, take a photo from straight above in daylight, and then:',
        ['Open the <a href="/exam-photo-signature-resizer">Exam Photo and Signature Resizer</a>, choose <b>Other form</b> and then <b>Signature</b>.', 'Set 600 × 200 px and a maximum of 200 KB.', 'Crop close to the signature and download the JPG.'],
        'VFS Global accepts signature files from 200 × 67 to 1500 × 500 px and up to 500 KB. The portal’s own limit is 200 KB, so a file of 600 × 200 px under 200 KB meets both.'
      ]],
      ['Two sets of limits, one file that fits both', [
        'VFS Global in the United States lists photos up to 1500 × 1500 px and 500 KB, while the OCI portal stops at 900 × 900 px and 200 KB. The tool saves 600 × 600 px under 200 KB, which is inside both limits.'
      ]]
    ],
    faq: [
      ['What size is an OCI photo?', 'Square, between 200 × 200 and 900 × 900 pixels, as a JPG of up to 200 KB. For a print, at least 51 × 51 mm. This tool saves 600 × 600 pixels.'],
      ['Can the background of an OCI photo be white?', 'Not for the online application. The OCI portal asks for a plain, light coloured background and adds “not white”. Light blue and light grey are safe choices.'],
      ['Can I use my US passport photo for OCI?', 'Usually not without changes. The shape is the same, but a US photo has a white or off-white background and often a smaller head than OCI asks for.'],
      ['What size should the OCI signature be?', 'A JPG of up to 200 KB. VFS Global in the United States asks for a shape of 3 to 1, from 200 × 67 to 1500 × 500 pixels. 600 × 200 pixels works well.'],
      ['Do I also need printed photos?', 'It depends on the office that handles your application. Check its checklist, and print at 2 × 2 inches with the Sheet PDF if it asks for prints.'],
      ['Is my photo uploaded to this website?', 'No. The photo is cropped and saved on your own device. Only you upload the finished file, to the OCI portal.']
    ]
  },
  {
    slug: 'us-visa-photo', preset: 'us-visa', crumb: 'US visa photo',
    title: 'US Visa Photo Size: 600 × 600 px for DS-160, Free',
    desc: 'Make a US visa photo for the DS-160: 2 × 2 in, 600 × 600 px, under 240 KB, with head and eye height checked for you. Free, and nothing is uploaded.',
    h1: 'US visa photo: 600 × 600 px for the DS-160',
    lead: 'A US visa photo has a rule most countries do not have: your eyes must be at a certain height. The tool below is already set to US visa and measures both the head and the eyes.',
    card: 'US visa photo', cardText: '600 × 600 px, under 240 KB, with head and eye height checked.',
    table: {
      title: 'US visa photo rules',
      rows: [
        ['Print size', '2 × 2 in (51 × 51 mm)'],
        ['Upload size', 'Square JPG, 600 × 600 px'],
        ['File size', 'Up to 240 KB'],
        ['Head height', '1 to 1⅜ in (25–35 mm) from the chin to the top of the head: about 50–69% of the photo'],
        ['Eye height', '1⅛ to 1⅜ in from the bottom: 56–69% of the photo'],
        ['Background', 'Plain white or off-white'],
        ['Age of the photo', 'Taken within the last 6 months'],
        ['Glasses', 'Not allowed since November 2016'],
        ['Editing', 'No digital change to your appearance']
      ],
      note: `Official pages to check before you upload: ${L(US_PHOTOS, 'Photo Requirements')} and ${L(US_DIGITAL, 'Digital Image Requirements')}, U.S. Department of State. We last compared these numbers with the published rules in November 2026.`
    },
    sections: [
      ['Head and eyes: two measurements at once', [
        'Zooming in to make the head larger also moves the eyes, so it is easy to fix one rule and break the other. On a photo of 600 × 600 px the two rules look like this:',
        ['The head, from the chin to the top of the head, is 300 to 414 px high.', 'The eyes are 336 to 414 px above the bottom edge, so between 186 and 264 px below the top.', 'The face is in the middle, looking straight at the camera.'],
        'Auto-position sets both. The list under the photo shows each measurement in green or red while you drag or zoom.'
      ]],
      ['Taking the photo at home', [
        'Leave more space around the head than you think you need. This photo is square, and a tall phone picture that is cropped close at the sides cannot be made square later without cutting off the shoulders.',
        ['Stand in front of a plain white or off-white wall, with light from the front.', 'Take off your glasses, headphones and hat. A head covering worn every day for religious reasons is allowed if the whole face is visible.', 'Wear normal clothes, not a uniform.', 'Keep both eyes open and a neutral expression.', 'Turn off beauty mode. Many phones have it on by default, and it changes the skin and the shape of the face.']
      ]],
      ['If the DS-160 does not accept the file', [
        ['<b>Too large:</b> the limit is 240 KB. The upload button in the tool stays under it.', '<b>Not square:</b> even one pixel of difference counts. Use the upload button, not a screenshot of the preview.', '<b>Wrong format:</b> the form takes JPG. An iPhone may save HEIC; change it first with the <a href="/heic-to-jpg">HEIC to JPG Converter</a>.', '<b>Head size:</b> look at the checks under the photo and correct the red ones.'],
        'Your embassy or consulate also decides whether you bring a printed photo to the interview. For that, print the 2 × 2 inch sheet at 100%, on photo paper.'
      ]],
      ['US visa and US passport photos are nearly the same', [
        'Both are 2 × 2 inches with the same head height and no glasses. For the visa, this tool also checks the eye height and keeps the file under 240 KB. A photo that passes here has the right size for a US passport too, but the passport form has its own upload page and rules.'
      ]]
    ],
    faq: [
      ['What size is a US visa photo in pixels?', '600 × 600 pixels is the size this tool saves for the DS-160. The photo must be square, a JPG and not larger than 240 KB. Printed, it is 2 × 2 inches.'],
      ['How large should my head be?', 'Between 1 and 1⅜ inches from the chin to the top of the head on a 2 × 2 inch photo. That is about 50 to 69% of the height.'],
      ['Can I wear glasses in a US visa photo?', 'No. Glasses have not been allowed in US visa photos since November 2016, apart from rare medical cases.'],
      ['Can I use a photo from my last visa?', 'Only if it was taken in the last 6 months and still looks like you.'],
      ['Can I remove the background with the tool?', 'The tool can do it, but the State Department does not accept photos changed to alter how you look, and a poor cut-out around the hair is easy to see. A photo in front of a white wall is the better choice.'],
      ['Is this an official US government tool?', 'No. Tarumak Studio is an independent website. It helps with the size and position of the photo; the consular officer decides whether it is accepted.']
    ]
  }
];
module.exports = { PHOTO_PAGES };
