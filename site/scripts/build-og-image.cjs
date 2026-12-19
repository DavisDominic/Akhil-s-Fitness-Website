// Builds the social link-preview image (Open Graph / Twitter Card) at public/images/og-cover.jpg — this is what
// shows up in a WhatsApp/iMessage/Slack/etc. link preview, which previously had no image at all (no og:image
// meta tag existed), just the bare title/description text. 1200x630 is the standard OG image size.
const sharp = require('sharp');
const fs = require('fs');

const W = 1200, H = 630;
const BG = '#080809'; // --ink-950 / --bg-page
const ACCENT = '#FFC518'; // --accent-500

(async () => {
  // Photo panel: right-hand 480px, "cover" fit (crop height, keep full width) with a slight top bias so the
  // face isn't cropped — same object-position convention (50% 12%) used for this portrait elsewhere on the site.
  const panelW = 480, panelH = H;
  const srcMeta = await sharp('public/images/akhil-portrait-816.webp').metadata();
  const scale = panelW / srcMeta.width;
  const scaledH = Math.round(srcMeta.height * scale);
  const cropTop = Math.round((scaledH - panelH) * 0.12);
  const photo = await sharp('public/images/akhil-portrait-816.webp')
    .resize({ width: panelW })
    .extract({ left: 0, top: cropTop, width: panelW, height: panelH })
    .toBuffer();

  const logo = await sharp('public/images/logo.png').resize({ height: 52 }).toBuffer();
  const logoMeta = await sharp(logo).metadata();

  // Text layer: a transparent SVG composited on top, rendered separately from the raster photo/logo since Sharp
  // itself can't draw text — this is the standard way to do it. The headline is upper-cased in the text content
  // itself (matching the site's own heading style), not via CSS text-transform — the SVG renderer Sharp uses
  // (librsvg) doesn't support text-transform, so it would silently render in mixed case instead.
  const svg = `
    <svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <style>
        .h { font: 800 62px/1.08 'Arial', sans-serif; letter-spacing: -1px; }
        .t { font: 400 28px/1.5 'Arial', sans-serif; }
      </style>
      <text x="64" y="300" class="h" fill="#ffffff">DON'T JUST GET FIT.</text>
      <text x="64" y="368" class="h" fill="${ACCENT}">LEARN HOW TO</text>
      <text x="64" y="436" class="h" fill="${ACCENT}">STAY FIT.</text>
      <text x="64" y="500" class="t" fill="#B9B9BD">Personal training that builds</text>
      <text x="64" y="534" class="t" fill="#B9B9BD">fitness that lasts.</text>
    </svg>`;

  const base = sharp({ create: { width: W, height: H, channels: 3, background: BG } });

  await base
    .composite([
      { input: photo, left: W - panelW, top: 0 },
      { input: logo, left: 64, top: 56 },
      { input: Buffer.from(svg), left: 0, top: 0 },
    ])
    .jpeg({ quality: 88 })
    .toFile('public/images/og-cover.jpg');

  const out = await sharp('public/images/og-cover.jpg').metadata();
  console.log(`wrote public/images/og-cover.jpg (${out.width}x${out.height}), logo rendered at ${logoMeta.width}x${logoMeta.height}`);
})();
