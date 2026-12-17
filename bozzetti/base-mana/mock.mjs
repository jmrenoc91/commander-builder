// Bozzetto "Base di mana sui colori" nel Nuovo mazzo su misura: riquadro nell'anteprima e terre base ridivise.
// App vera su localhost:8080, patch.js aggiunto al volo in fondo ad app.js.
//   python3 -m http.server 8080 &   node bozzetti/base-mana/mock.mjs Teval Reanimator 3 teval
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');
const [cmd = 'Teval', theme = '', br = '3', tag = 'teval'] = process.argv.slice(2);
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
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
await p.waitForTimeout(1500);
const lands = async (name) => {
  await p.evaluate(() => { const s = [...document.querySelectorAll('.cf-body .lsec')].find((x) => x.querySelector('.st')?.textContent === 'Terre'); if (s?.classList.contains('closed')) s.querySelector('.sh').click(); });
  await p.waitForTimeout(400);
  await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Terra base/.test(x.textContent)); document.querySelector('.cf').scrollTop += r.getBoundingClientRect().top - 260; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}${name}` });
};
await lands(`prima-${tag}-terre.png`);
await p.evaluate(() => { document.querySelector('.cf').scrollTop = 0; });
const M = await p.evaluate(() => __bm.run());
console.log(JSON.stringify(M));
await p.addStyleTag({ content: css });
await p.waitForTimeout(400);
await p.evaluate(() => { const s = document.querySelector('.bmp'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 130; });
await p.waitForTimeout(1800);
await p.screenshot({ path: `${dir}1-${tag}-riquadro.png` });
await lands(`2-${tag}-terre.png`);
await b.close();
