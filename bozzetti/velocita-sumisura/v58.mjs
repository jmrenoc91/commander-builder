// Prova della v58 nell'app vera (senza patch): node bozzetti/velocita-sumisura/v58.mjs Kaalia "" 4 v58-kaalia 0
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const [cmd = 'Kaalia', theme = '', br = '4', tag = 'v58-kaalia', cc = '0'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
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
await p.waitForTimeout(1500);
console.log(await p.evaluate(() => [document.querySelector('.cf-body .res .rtx')?.innerText, document.querySelector('.vsp')?.innerText || '(niente riquadro)'].join('\n---\n')));
await p.evaluate(() => { const s = document.querySelector('.cf-body .spanel:has(.res)'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${dir}${tag}.png` });
await b.close();
