// Foto della scheda Stats di oggi (mazzo di Etali). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/stats/prima.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => { localStorage.setItem('cb.decks', JSON.stringify(d)); }, decks);
await pg.reload(); await pg.waitForTimeout(1000);
await pg.evaluate(() => { location.hash = '#/deck/etali/stats'; });
await pg.waitForSelector('.curve', { timeout: 30000 }); await pg.waitForTimeout(1500);
const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
for (const [dy, n] of [[0, '0-prima-1'], [780, '0-prima-2'], [1560, '0-prima-3'], [2340, '0-prima-4']]) {
  await pg.evaluate((v) => scrollTo(0, v), y + dy); await pg.waitForTimeout(500);
  await pg.screenshot({ path: dir + n + '.png' });
}
await b.close();
