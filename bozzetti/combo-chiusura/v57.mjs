// Prova della v57 nell'app vera: Combo per chiudere nel Nuovo mazzo su misura (bracket 4–5).
//   python3 -m http.server 8080 &   node bozzetti/combo-chiusura/v57.mjs Sauron "" 4 sauron 1
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const [cmd = 'Sauron', theme = '', br = '4', tag = 'sauron', pickS = '1', only4 = ''] = process.argv.slice(2);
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
const has = await p.$('.ccp');
console.log('riquadro:', !!has);
if (!has) { await b.close(); process.exit(); }
await p.waitForSelector('.ccp .ccopt', { timeout: 60000 });
await p.waitForSelector('.ccp .ccal', { timeout: 60000 });
if (+pickS > 0) await p.locator('.ccopt').nth(+pickS).click();
await p.waitForTimeout(1200);
await p.evaluate(() => { const s = document.querySelector('.ccp'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${dir}v57-${tag}-obiettivi.png` });
console.log(await p.$eval('.ccp', (e) => e.innerText.replace(/\n+/g, ' | ')));
if (only4) { await b.close(); process.exit(); }
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
await p.waitForTimeout(1500);
const cc = await p.$('.ccres');
console.log('anteprima riquadro:', !!cc, await p.$eval('.res', (e) => e.innerText.replace(/\n+/g, ' | ')));
if (cc) {
  await p.evaluate(() => { const s = document.querySelector('.ccres'); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}v57-${tag}-anteprima.png` });
  await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Combo per chiudere/.test(x.textContent)); const s = r.closest('.lsec'); if (s.classList.contains('closed')) s.querySelector('.sh').click(); });
  await p.waitForTimeout(500);
  await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Combo per chiudere/.test(x.textContent)); document.querySelector('.cf').scrollTop += r.getBoundingClientRect().top - 300; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}v57-${tag}-righe.png` });
  console.log('righe:', await p.$$eval('.cf-body .crow', (r) => r.filter((x) => /Combo per chiudere/.test(x.textContent)).map((x) => `${x.innerText.replace(/\n+/g, ' ')} [azioni: ${x.closest('.rwrap').querySelectorAll('.acts button').length}]`).join(' || ')));
}
await p.click('.cf .go:not(.off)');
await p.waitForTimeout(2500);
console.log('mazzo creato:', await p.evaluate(() => { const ds = JSON.parse(localStorage.getItem('cb.decks')); const d = ds[ds.length - 1] || Object.values(ds).pop(); return `${d.name} ${d.cards.reduce((s, c) => s + c.qty, 0)} carte, ${d.cards.filter((c) => /Peer into the Abyss|Sheoldred, the Apocalypse|Thassa|Consultation/.test(c.name)).map((c) => c.name).join(', ')}`; }));
await b.close();
