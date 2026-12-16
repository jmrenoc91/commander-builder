// Bozzetto: velocità confrontata col bracket 4 quando il mazzo è già 4 per le regole.
// App vera servita su localhost:8080 (il ponte Spellbook accetta solo quello), dalla radice del repo:
//   python3 -m http.server 8080 &   poi   node bozzetti/velocita-b4/mock.mjs [prefisso]
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const pre = process.argv[2] || 'dopo';
const decks = [JSON.parse(fs.readFileSync(dir + '../combo/etali.json')), ...JSON.parse(fs.readFileSync(dir + '../home/decks.json'))];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(1000);
async function shot(id, name) {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr'); await pg.waitForTimeout(500);
  await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 60000 });
  await pg.waitForTimeout(800);
  const top = await pg.evaluate(() => document.querySelector('.kbr').getBoundingClientRect().top + scrollY - 110);
  await pg.evaluate((v) => scrollTo(0, v), top); await pg.waitForTimeout(600);
  await pg.screenshot({ path: `${dir}${pre}-${name}-1.png` });
  const y = await pg.evaluate(() => { const r = [...document.querySelectorAll('.kbr .krule')].find((e) => /Velocità/.test(e.textContent)).getBoundingClientRect(); return r.top + scrollY - 420; });
  await pg.evaluate((v) => scrollTo(0, v), y); await pg.waitForTimeout(600);
  await pg.screenshot({ path: `${dir}${pre}-${name}-2.png` });
}
for (const [id, n] of [['etrab', 'etali-rabbit'], ['tymna', 'tymna'], ['krenk', 'krenko']]) await shot(id, n);
await b.close();
