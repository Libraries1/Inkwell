// Screenshots of every screen in every theme (Phase 3 check).
// Usage: npm run build && npx vite preview --port 4173, then: node scripts/screens.cjs <out-dir> [theme]
// Needs Playwright (npx playwright install chromium) and a fresh browser profile, so the welcome screens show.
const { chromium } = require('playwright');
const THEMES = ['obsidian','inkwell','candlelight','parchment','vellum'];
const NAMES = {obsidian:'Obsidian',inkwell:'Inkwell',candlelight:'Candlelight',parchment:'Parchment',vellum:'Vellum'};
const out = process.argv[2]; const only = process.argv[3];
(async () => {
  const b = await chromium.launch();
  for (const th of THEMES) {
    if (only && only !== th) continue;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(String(e))); p.on('console', m => m.type()==='error' && errs.push(m.text()));
    await p.goto(process.env.URL || 'http://localhost:4173/Inkwell/'); await p.waitForTimeout(1200);
    if (th === 'inkwell') await p.screenshot({ path: `${out}/welcome-1.png` });
    await p.getByRole('button', { name: 'Next' }).click();
    await p.getByRole('button', { name: NAMES[th], exact: false }).first().click();
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/${th}-welcome-2.png` });
    await p.getByRole('button', { name: 'Start studying' }).click();
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}/${th}-home.png` });
    await p.getByRole('button', { name: 'Settings' }).last().click(); await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}/${th}-settings.png` });
    await p.getByRole('button', { name: 'Library' }).click(); await p.waitForTimeout(300);
    await p.getByRole('button', { name: /Study everything/ }).click(); await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${th}-study-front.png` });
    await p.getByRole('button', { name: 'Show answer' }).click(); await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/${th}-study-back.png` });
    await p.getByRole('button', { name: /^Easy/ }).click(); await p.waitForTimeout(350);
    await p.screenshot({ path: `${out}/${th}-study-nailed.png` });
    for (let i = 0; i < 60; i++) {
      const show = p.getByRole('button', { name: /Show answer|Check/ });
      if (!(await show.count())) break;
      if ((await show.textContent()).includes('Check')) { await p.locator('textarea, input[type=text]').first().fill('x'); }
      await show.click(); await p.waitForTimeout(80);
      await p.getByRole('button', { name: /^Easy/ }).click(); await p.waitForTimeout(150);
    }
    await p.waitForTimeout(800);
    await p.screenshot({ path: `${out}/${th}-done.png` });
    console.log(th, errs.length ? errs : 'no errors');
    await ctx.close();
  }
  await b.close();
})();
