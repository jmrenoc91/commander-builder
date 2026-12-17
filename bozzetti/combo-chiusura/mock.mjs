// Bozzetto "Combo per chiudere" nel Nuovo mazzo su misura (bracket 4–5): riquadro nel passo Obiettivi e nell'anteprima.
// App vera su localhost:8080, patch.js aggiunto al volo in fondo ad app.js.
//   python3 -m http.server 8080 &   node bozzetti/combo-chiusura/mock.mjs Sauron "" 4 sauron 0
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');
const [cmd = 'Sauron', theme = '', br = '4', tag = 'sauron', selS = '0', only4 = ''] = process.argv.slice(2);
const sel = +selS;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + patch }); });
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.locator('.thpill', { hasText: theme || 'Tutti gli stili' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 60000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: css });
console.log(JSON.stringify(await p.evaluate((s) => __cc.step4(s), sel), null, 1));
await p.waitForTimeout(1500);
await p.evaluate(() => { const s = document.querySelector('.ccp'); document.querySelector('.cf-body').closest('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${dir}1-${tag}-obiettivi.png` });
if (!only4) {
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
  console.log(JSON.stringify(await p.evaluate((s) => __cc.step5(s), sel)));
  await p.addStyleTag({ content: css });
  await p.waitForTimeout(2500);
  await p.evaluate(() => { const s = document.querySelector('.ccres'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}2-${tag}-anteprima.png` });
  await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Combo per chiudere/.test(x.textContent)); const s = r.closest('.lsec'); if (s.classList.contains('closed')) s.querySelector('.sh').click(); });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Combo per chiudere/.test(x.textContent)); document.querySelector('.cf').scrollTop += r.getBoundingClientRect().top - 300; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}3-${tag}-righe.png` });
}
await b.close();
