// Prova della v59 nell'app vera: node bozzetti/partner-ricerca/v59.mjs tymna "Kraum" 5 v59-tymna "WUBR" p
// argomenti: ricerca, partner da scegliere ("" = da solo), bracket, nome delle foto, colori, "p" = anche il passo Stile
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const [q = 'tymna', partner = '', br = '5', tag = 'v59-tymna', colors = '', st = ''] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
for (const g of colors) { await p.click(`[data-gem="${g}"]`); await p.waitForTimeout(300); }
await p.fill('#tw-q', q); await p.press('#tw-q', 'Enter');
await p.waitForSelector('.subh:has-text("Risultati")', { timeout: 30000 });
console.log('risultati:', await p.evaluate(() => [...document.querySelectorAll('#tw-list .cmd')].map((x) => x.innerText.replace(/\n/g, ' · ')).join(' | ')));
await p.locator('[data-cmd]').first().click();
await p.waitForSelector('.ppopt', { timeout: 30000 });
console.log('avanti prima:', await p.locator('[data-tw="next"]').innerText(), await p.locator('[data-tw="next"]').isDisabled());
if (partner) await p.locator('.ppopt', { hasText: partner }).first().click();
await p.waitForTimeout(2000);
console.log('opzioni:', await p.evaluate(() => [...document.querySelectorAll('.ppopt')].map((x) => (x.classList.contains('on') ? '* ' : '') + x.innerText.replace(/\n/g, ' ')).join(' | ')));
await p.screenshot({ path: `${dir}${tag}.png` });
if (st) {
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.thpill', { timeout: 30000 });
  await p.waitForTimeout(2500);
  console.log('stile:', await p.evaluate(() => document.querySelector('.cf-body')?.innerText.slice(0, 200).replace(/\n/g, ' · ')));
  await p.screenshot({ path: `${dir}${tag}-stile.png` });
}
await b.close();
