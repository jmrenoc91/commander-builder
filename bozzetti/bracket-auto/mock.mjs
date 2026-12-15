// Bozzetto v36: il bracket lo decide l'app (niente bracket scelto), provvisorio sotto le 100 carte.
// Fatto con l'app vera già modificata (non rilasciata). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/bracket-auto/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
// Krenko incompleto: 12 carte in meno (Blood Moon resta), per mostrare il bracket provvisorio.
const k = decks.find((d) => d.id === 'krenk');
decks.push({ ...k, id: 'krinc', name: 'Krenko in costruzione', cards: k.cards.filter((c, i) => c.name === 'Blood Moon' || /Basic/.test(c.type_line) || i % 6 !== 1) });
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload(); await pg.waitForTimeout(1000);
async function shot(id, name, pages = 1) {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr'); await pg.waitForTimeout(4000);
  await pg.waitForLoadState('networkidle');
  const y = await pg.evaluate(() => document.querySelector('.kchecks').getBoundingClientRect().top + scrollY - 120);
  for (let n = 0; n < pages; n++) {
    await pg.evaluate((v) => scrollTo(0, v), y + n * 700); await pg.waitForTimeout(500);
    await pg.screenshot({ path: `${dir}${name}-${n + 1}.png` });
  }
}
await shot('krenk', '1-krenko', 2);
await shot('krinc', '2-krenko-incompleto');
await shot('prosp', '3-prosper-incompleto');
await shot('etali', '4-etali');
await b.close();
