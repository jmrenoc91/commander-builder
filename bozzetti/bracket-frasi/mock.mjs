// Bozzetto: frasi del riquadro Bracket al positivo ("ammesse dal bracket 4") e criteri sotto il bracket del mazzo
// senza pillola ("ok nel bracket 5"). Krenko (5 per Blood Moon) ed Etali di Rabbit (4 per le combo da 2 carte).
//   python3 -m http.server 8080 &   node bozzetti/bracket-frasi/mock.mjs [prefisso]
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const pre = process.argv[2] || 'dopo';
const decks = [JSON.parse(fs.readFileSync(dir + '../combo/etali.json')), ...JSON.parse(fs.readFileSync(dir + '../home/decks.json'))];
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(800);
for (const [id, name] of [['krenk', 'krenko'], ['etrab', 'etali-rabbit']]) {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr'); await pg.waitForTimeout(500);
  await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 60000 });
  await pg.waitForTimeout(800);
  await pg.evaluate(() => scrollTo(0, document.querySelector('.kbr').getBoundingClientRect().top + scrollY - 110)); await pg.waitForTimeout(600);
  await pg.screenshot({ path: `${dir}${pre}-${name}.png` });
}
await b.close();
