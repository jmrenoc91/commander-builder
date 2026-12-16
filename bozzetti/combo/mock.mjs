// Bozzetto v40: sezione Combo nella scheda Mazzo (Etali di Rabbit), fatta con l'app vera modificata (non rilasciata).
// Il ponte accetta localhost:8080, quindi dalla radice del repo:
//   python3 -m http.server 8080 &   node bozzetti/combo/deck.mjs (una volta)   node bozzetti/combo/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + 'etali.json'));
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify([d])); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, deck);
await pg.reload(); await pg.waitForTimeout(800);
await pg.evaluate(() => { location.hash = '#/deck/etrab/deck'; });
await pg.waitForSelector('.cbsec', { timeout: 30000 });
await pg.waitForFunction(() => !/Cerco le combo/.test(document.querySelector('.cbsec')?.textContent || ''), null, { timeout: 30000 });
await pg.waitForTimeout(1500);
const top = async (sel, off = 120) => { await pg.evaluate(([s, o]) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - o), [sel, off]); await pg.waitForTimeout(700); };
const shot = (n) => pg.screenshot({ path: `${dir}${n}.png` });
// 1. sezione chiusa (solo "Combo"), poi aperta con i gruppi
await top('#cb-sec', 500); await shot('0-chiusa');
await pg.click('[data-toggle="combo:open"]'); await pg.waitForTimeout(400);
await top('#cb-sec', 200); await shot('1-sezione');
// 2. Da 2 carte aperta, prima combo aperta
await pg.click('[data-cbg="two"]'); await pg.waitForTimeout(300);
await pg.click('.cbgrp:first-child .cbit [data-cbt]'); await pg.waitForTimeout(1200);
await top('#cb-sec', 110); await shot('2-due-carte');
await pg.click('.cbgrp:first-child .cbit [data-cbt]'); await pg.click('[data-cbg="two"]');
// 3. Ti manca una carta: Dualcaster Mage + Twinflame
await pg.click('[data-cbg="almost"]'); await pg.waitForTimeout(300);
const k = await pg.evaluate(() => [...document.querySelectorAll('[data-cbt]')].map((x) => x.dataset.cbt).find((x) => /Dualcaster Mage/.test(x) && /Twinflame/.test(x)));
console.log('combo', k);
if (k) {
  await pg.click(`[data-cbt="${k}"]`); await pg.waitForTimeout(1500);
  console.log(await pg.evaluate(() => [location.hash, !!document.querySelector('.cbit.open'), document.querySelector('.sheet') ? 'sheet' : '']));
  await top('.cbit.open', 110); await shot('3-ti-manca');
}
await b.close();
