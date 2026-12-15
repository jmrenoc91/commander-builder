// Foto della scheda Cerca di oggi (dentro il mazzo di Etali e ricerca globale). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/cerca/prima.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => { localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.homeIntroDone', '1'); }, decks);
await pg.reload(); await pg.waitForTimeout(1200);
await pg.evaluate(() => { location.hash = '#/deck/etali/search'; });
await pg.waitForSelector('.grid .grid-card', { timeout: 60000 });
await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(800);
const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(500);
await pg.screenshot({ path: dir + '0-prima.png' });
await pg.evaluate(() => { location.hash = '#/search'; });
await pg.waitForTimeout(500);
await pg.fill('#q', 'dragon');
await pg.waitForSelector('.grid .grid-card', { timeout: 60000 });
await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(800);
await pg.screenshot({ path: dir + '0-prima-globale.png' });
await b.close();
