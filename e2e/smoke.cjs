// Demo-mode end-to-end smoke test.  Run: NEXT_PUBLIC_DATA_MODE=demo npm run build && npx next start -p 3210 & node e2e/smoke.cjs
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3210'; const SHOTS = process.env.SHOTS || '';
(async () => {
  const b = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}); const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [];
  p.on('pageerror', (x) => errs.push(x.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|fonts|status of 404/.test(m.text())) errs.push('console: ' + m.text()); });
  let fails = 0; const log = (...a) => console.log(...a);
  const esc = async () => { for (let i = 0; i < 4; i++) await p.keyboard.press('Escape'); };
  const step = async (name, fn) => { try { await fn(); log(errs.length ? 'ERR ' : 'OK  ', name, errs.length ? errs.splice(0) : ''); if (errs.length) fails++; } catch (e) { fails++; log('FAIL', name, e.message.split('\n')[0], errs.splice(0)); if (SHOTS) await p.screenshot({ path: SHOTS + '/fail-' + name.replace(/\W+/g, '_') + '.png' }); await esc(); } };
  const M = () => p.locator('.modal').last(); const L = () => p.locator('.drawer').last(); const btn = (n, loc = p) => loc.getByRole('button', { name: n, exact: true });
  const nav = async (label) => { await p.locator('.side').getByRole('link', { name: label }).click(); await p.waitForTimeout(350); };
  await p.goto(BASE + '/dashboard'); await p.waitForSelector('.side'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('.side');
  const links = await p.locator('.side a.ni').allTextContents();
  await step(`visit all ${links.length} sidebar screens`, async () => { for (const l of links) { await nav(l.replace(/\d+$/, '').trim()); if (await p.locator('.soon b', { hasText: 'problem' }).count()) throw new Error('screen crashed: ' + l); } });
  await step('deep link with params /purchases?new=true opens form', async () => { await p.goto(BASE + '/purchases?new=true'); await p.waitForSelector('.modal', { timeout: 5000 }); await esc(); });
  await step('bills → open bill drawer, GST invoice + QR', async () => { await nav('Bills'); await p.locator('tbody tr').first().click(); await p.waitForSelector('.drawer'); if (!(await L().locator('.qr svg').count()) && !(await L().getByText(/Opening/).count())) throw new Error('no QR'); await esc(); });
  await step('record payment with settle discount', async () => { await nav('Bills'); await p.locator('tbody tr', { hasText: 'Unpaid' }).first().click(); await btn('Record payment', L()).click(); const amt = M().locator('input[type=number]').first(); await p.waitForFunction(() => +document.querySelector('.modal input[type=number]')?.value > 0, null, { timeout: 5000 }); const v = +(await amt.inputValue()); await amt.fill(String(Math.round(v) - 50)); await M().getByText(/Settle the rest/).first().click(); const ref = M().locator('input:not([type])').first(); if (await ref.count()) await ref.fill('UPI/123'); await btn('Save payment').click(); await p.waitForTimeout(300); if (await p.locator('.modal').count()) throw new Error('modal still open'); await esc(); });
  await step('renewal complete (paid)', async () => { await nav('Renewals'); await p.getByRole('tab', { name: /Overdue/ }).click(); await p.locator('tbody tr').first().getByRole('button', { name: 'Complete' }).click(); await p.waitForSelector('.modal'); const sel = M().locator('select').first(); if (!(await sel.inputValue())) await sel.selectOption({ index: 1 }); await M().getByRole('button', { name: /^Complete/ }).last().click(); await p.waitForTimeout(300); if (await p.locator('.modal').count()) throw new Error('modal open: ' + (await M().textContent()).slice(0, 200)); await esc(); });
  await step('cash & bank: deposit + cheque cleared', async () => { await nav('Cash & Bank'); await btn('Deposit cash').click(); await p.fill('#f-amount', '1000'); await M().getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(200); await btn('Cleared').first().click(); });
  await step('global search opens a customer', async () => { await p.fill('input[aria-label="Search everything"]', 'Coastal'); await p.waitForTimeout(200); await p.locator('.gres button').first().dispatchEvent('mousedown'); await p.waitForSelector('.drawer'); await esc(); });
  await step('books balance after flows', async () => { await p.goto(BASE + '/journal'); await p.waitForSelector('.kpis'); const t = await p.locator('.kpis').textContent(); if (!/balanced/i.test(t)) throw new Error(t); });
  await step('data survives reload', async () => { await nav('Payments Received'); const n1 = await p.locator('tbody tr').count(); await p.reload(); await p.waitForSelector('tbody tr'); const n2 = await p.locator('tbody tr').count(); if (n1 !== n2) throw new Error(n1 + ' vs ' + n2); });
  await step('unknown URL → 404 page', async () => { const r = await p.goto(BASE + '/does-not-exist'); if (r.status() !== 404) throw new Error('status ' + r.status()); });
  // ---- Phones: iPhone 14, Pixel 7, small Android. No sideways scroll anywhere, cards for tables, bottom tab bar, sheets fit. ----
  const PHONES = [['iPhone 14', 390, 844, 3], ['Pixel 7', 412, 915, 2.625], ['Small Android', 360, 740, 2]];
  for (const [name, w, h, dpr] of PHONES) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
    const m = await ctx.newPage(); m.on('pageerror', (x) => errs.push(x.message));
    const tooWide = async () => m.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const mstep = (t, fn) => step(`${name}: ${t}`, fn);
    await m.goto(BASE + '/dashboard'); await m.waitForSelector('.bnav');
    await mstep('every screen fits the width', async () => {
      const bad = [];
      for (const l of links) { await m.getByRole('button', { name: 'Open menu' }).click(); await m.locator('.side').getByRole('link', { name: l.replace(/\d+$/, '').trim() }).click(); await m.waitForTimeout(250); const over = await tooWide(); if (over > 1) bad.push(`${l.trim()} (+${over}px)`); if (SHOTS) await m.screenshot({ path: `${SHOTS}/${name.replace(/\W+/g, '_')}-${l.trim().replace(/\W+/g, '_')}.png` }); }
      if (bad.length) throw new Error('horizontal scroll on: ' + bad.join(', '));
    });
    await mstep('bottom tab bar navigates', async () => { await m.locator('.bnav').getByRole('link', { name: 'Bills' }).click(); await m.waitForURL(/\/bills/); await m.locator('.bnav').getByRole('link', { name: 'Home' }).click(); await m.waitForURL(/\/dashboard/); });
    await mstep('tables render as cards', async () => { await m.goto(BASE + '/bills'); await m.waitForSelector('.tbl-cards tbody tr'); if (await m.locator('.tbl-cards thead').isVisible()) throw new Error('table header still visible'); });
    await mstep('drawer fits the screen', async () => { await m.locator('.tbl-cards tbody tr').first().click(); const d = await m.waitForSelector('.drawer'); const bx = await d.boundingBox(); if (bx.width > w + 1 || bx.x < -1) throw new Error('drawer ' + JSON.stringify(bx)); if (await tooWide() > 1) throw new Error('page overflows with drawer'); await m.keyboard.press('Escape'); });
    await mstep('form modal opens as a bottom sheet', async () => { await m.goto(BASE + '/customers'); await m.locator('.top .btn-primary').click(); await m.locator('.menu-p').getByRole('menuitem', { name: 'Customer' }).click(); const md = await m.waitForSelector('.modal'); await m.waitForTimeout(350); const bx = await md.boundingBox(); if (bx.width > w + 1) throw new Error('modal too wide ' + bx.width); if (Math.abs(bx.y + bx.height - h) > 2) throw new Error('not docked to bottom: ' + JSON.stringify(bx)); const fs = await m.locator('.modal .inp').first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize)); if (fs < 16) throw new Error('input font ' + fs + 'px (iOS will zoom)'); await m.keyboard.press('Escape'); });
    await mstep('menu opens as a sheet inside the screen', async () => { await m.goto(BASE + '/dashboard'); await m.locator('.top .menu').last().locator('button').click(); const mp = await m.waitForSelector('.menu-p'); await m.waitForTimeout(300); const bx = await mp.boundingBox(); if (bx.x < -1 || bx.x + bx.width > w + 1 || bx.y + bx.height > h + 1) throw new Error('menu off screen ' + JSON.stringify(bx)); await m.locator('.menu-bg').click({ position: { x: 10, y: 10 } }); if (await m.locator('.menu-p').count()) throw new Error('menu did not close'); });
    await ctx.close();
  }
  // ---- PWA ----
  await step('PWA: manifest, icons and service worker headers', async () => {
    const man = await (await p.request.get(BASE + '/manifest.webmanifest')).json(); if (man.display !== 'standalone' || man.icons.length < 3) throw new Error(JSON.stringify(man));
    for (const ic of man.icons) { const r = await p.request.get(BASE + ic.src); if (!r.ok()) throw new Error(ic.src + ' ' + r.status()); }
    const sw = await p.request.get(BASE + '/sw.js'); if (!sw.ok() || !/no-cache/.test(sw.headers()['cache-control'] || '')) throw new Error('sw.js ' + sw.status() + ' ' + sw.headers()['cache-control']);
    if (!(await p.request.get(BASE + '/apple-icon.png')).ok()) throw new Error('apple-icon missing');
  });
  await step('PWA: service worker installs and offline page shows', async () => {
    const ctx = await b.newContext(); const q = await ctx.newPage(); await q.goto(BASE + '/dashboard');
    await q.evaluate(() => navigator.serviceWorker.ready.then(() => null)); await q.reload(); await q.waitForTimeout(800);
    await ctx.setOffline(true); await q.goto(BASE + '/renewals').catch(() => {}); await q.waitForSelector('text=You\'re offline', { timeout: 5000 }); await ctx.setOffline(false); await ctx.close();
  });
  log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); await b.close(); process.exit(fails ? 1 : 0);
})();
