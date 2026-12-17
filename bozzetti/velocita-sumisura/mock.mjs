// Bozzetto "Velocità nel Nuovo mazzo su misura": riga nel riquadro del bracket e riquadro "Velocità stimata".
// App vera su localhost:8080, patch.js aggiunto al volo in fondo ad app.js. cc = combo per chiudere da scegliere (0 = nessuna).
//   python3 -m http.server 8080 &   node bozzetti/velocita-sumisura/mock.mjs Kaalia "" 4 kaalia 0
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');
const [cmd = 'Kaalia', theme = '', br = '4', tag = 'kaalia', cc = '0'] = process.argv.slice(2);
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
if (+cc) { await p.waitForSelector('.ccp .ccopt', { timeout: 60000 }); await p.locator('.ccopt').nth(+cc).click(); }
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
await p.waitForTimeout(1000);
console.log(JSON.stringify(await p.evaluate(() => __vs.run())));
await p.addStyleTag({ content: css });
await p.waitForTimeout(1500);
await p.evaluate(() => { const s = document.querySelector('.cf-body .spanel:has(.res)'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${dir}${tag}.png` });
await b.close();
