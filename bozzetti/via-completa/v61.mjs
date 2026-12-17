// Prova della v61 nell'app vera: riga "Per scendere al bracket N" in Controlli (Etali di Rabbit, Krenko), "Vedi i consigli"
// (Prosper), Mazzo medio senza pulsante, menu del mazzo, indirizzo vecchio #/fill, prima apertura senza "Cerco le combo…" fermo.
//   python3 -m http.server 8080 &   node bozzetti/via-completa/v61.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = [JSON.parse(fs.readFileSync(dir + '../combo/etali.json')), ...JSON.parse(fs.readFileSync(dir + '../home/decks.json'))];
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
pg.on('pageerror', (e) => console.log('ERRORE', e.message));
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(800);
const ck = async (id) => {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr');
  // niente uscita e rientro: con la correzione la scheda si aggiorna da sola
  await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 90000 });
  await pg.waitForTimeout(1200);
};
const shot = async (n, sel, off = 110) => {
  await pg.evaluate(([s, o]) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - o), [sel, off]);
  await pg.waitForTimeout(1200); await pg.screenshot({ path: `${dir}v61-${n}.png` });
};
await ck('etrab');
console.log('Etali:', await pg.evaluate(() => document.querySelector('.kdown')?.innerText.replace(/\s+/g, ' ')));
await shot('etali', '.kbr');
// tocco sulla riga → scheda carta
await pg.click('.kdown .crow'); await pg.waitForTimeout(1200);
console.log('scheda:', await pg.evaluate(() => document.querySelector('.sheet .sc-name, .sheet h2, .sheet')?.innerText.slice(0, 40).replace(/\s+/g, ' ')));
await pg.goBack(); await pg.waitForTimeout(800);
await ck('krenk');
console.log('Krenko:', await pg.evaluate(() => document.querySelector('.kdown')?.innerText.replace(/\s+/g, ' ')));
await shot('krenko', '.kbr');
for (const id of ['etali', 'atrax', 'tymna']) {
  await ck(id);
  console.log(id, await pg.evaluate(() => document.querySelector('.bverd .bv1')?.innerText + ' | ' + (document.querySelector('.kdown')?.innerText.replace(/\s+/g, ' ') || '(niente riga)')));
}
await ck('prosp');
await shot('prosper-controlli', '[data-fix]', 300);
await pg.click('[data-fix="ideas"]'); await pg.waitForTimeout(1500);
console.log('dopo Vedi i consigli:', await pg.evaluate(() => location.hash + ' ' + document.querySelector('.iseg .on, [data-v].on')?.innerText));
await pg.click('[data-v="avg"]'); await pg.waitForSelector('.avbox', { timeout: 90000 }); await pg.waitForTimeout(800);
console.log('pulsante nel mazzo medio:', await pg.evaluate(() => !!document.querySelector('.avbtn')));
await shot('mazzo-medio', '.avbox', 160);
await pg.evaluate(() => { location.hash = '#/fill/prosp/2'; }); await pg.waitForTimeout(800);
console.log('#/fill →', await pg.evaluate(() => location.hash));
await b.close();
