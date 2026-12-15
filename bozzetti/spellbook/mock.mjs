// Bozzetto v37: combo da Commander Spellbook (attraverso il ponte), salvate per mazzo, ripiego su EDHREC.
// Fatto con l'app vera già modificata (non rilasciata). Il ponte accetta localhost:8080, quindi dalla radice del repo:
//   python3 -m http.server 8080 &   poi   node bozzetti/spellbook/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(1000);
async function shot(id, name, { open = ['two', 'more'], pages = 2, end = false } = {}) {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr'); await pg.waitForTimeout(500);
  await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 30000 });
  await pg.waitForTimeout(800);
  for (const k of open) { const t = await pg.$(`.kbr [data-tog="${k}"]`); if (t) { await t.click(); await pg.waitForTimeout(400); } }
  const y = await pg.evaluate((end) => { const r = document.querySelector('.kbr').getBoundingClientRect(); return (end ? r.bottom - 860 : r.top - 110) + scrollY; }, end);
  for (let n = 0; n < pages; n++) {
    await pg.evaluate((v) => scrollTo(0, v), y + n * 720); await pg.waitForTimeout(600);
    await pg.screenshot({ path: `${dir}${name}-${n + 1}.png` });
  }
}
await shot('etali', '1-etali', { pages: 3 });
await shot('krenk', '2-krenko', { pages: 2 });
// Spellbook non risponde e niente di salvato (mazzo Tymna mai aperto): combo da EDHREC.
await pg.route('**/cb-spellbook.j-minotti.workers.dev/**', (r) => r.abort());
await shot('tymna', '3-tymna-senza-spellbook', { open: [], pages: 1, end: true });
await b.close();
