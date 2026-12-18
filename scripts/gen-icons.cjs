// Renders src/app/icon.svg to the PNG app icons used by the manifest and iOS.
// Run: node scripts/gen-icons.cjs   (uses the Playwright devDependency; PW_CHANNEL=chrome to use installed Chrome)
const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'src/app/icon.svg'), 'utf8');
const out = [
  ['public/icons/icon-192.png', 192, 0, true], ['public/icons/icon-512.png', 512, 0, true],
  // maskable: full-bleed background, logo inside the 80% safe zone
  ['public/icons/maskable-512.png', 512, 0.12, false],
  // iOS adds its own rounded corners, so the apple icon is square and full-bleed
  ['src/app/apple-icon.png', 180, 0.06, false],
];
(async () => {
  const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
  for (const [file, size, pad, rounded] of out) {
    const p = await b.newPage({ viewport: { width: size, height: size } });
    const inner = Math.round(size * (1 - pad * 2));
    const html = `<html><body style="margin:0;width:${size}px;height:${size}px;display:grid;place-items:center;background:${rounded ? 'transparent' : '#0f766e'}">
      <div style="width:${inner}px;height:${inner}px">${rounded ? svg : svg.replace(/<rect[^>]*\/>/, '')}</div></body></html>`;
    await p.setContent(html.replace('<svg ', '<svg width="100%" height="100%" '));
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    await p.screenshot({ path: path.join(root, file), omitBackground: rounded });
    await p.close(); console.log('wrote', file);
  }
  await b.close();
})();
