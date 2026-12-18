// Confronto delle terre dei mazzi creati dal Nuovo mazzo su misura.
//   python3 -m http.server 8080 &   node bozzetti/command-tower/terre.mjs prima|dopo|soglia
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = process.argv[2] || 'prima';
const LIST = [['Teval', 'Reanimator', '3'], ['Atraxa, Praetors', '', '3'], ['Kaalia', '', '4'], ['Sauron', '', '4'], ['The Ur-Dragon', 'Dragons', '4'], ["Y'shtola", '', '4']];
const b = await chromium.launch();
const res = {};
for (const [cmd, theme, br] of LIST) {
  const p = await b.newPage({ viewport: { width: 412, height: 900 } });
  p.on('pageerror', (e) => console.log('ERRORE', e.message));
  await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + '\nwindow.__tw = () => tw;' }); });
  await p.goto('http://localhost:8080/');
  await p.waitForTimeout(1500);
  await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
  await p.waitForSelector('[data-cmd]', { timeout: 30000 });
  await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
  await p.waitForSelector('.thpill', { timeout: 30000 });
  await p.locator('.thpill', { hasText: theme || 'Tutti gli stili' }).first().click();
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.goal', { timeout: 60000 });
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.cf-body .crow', { timeout: 180000 });
  const r = await p.evaluate(() => {
    const t = window.__tw(); const d = t.build.deck;
    const isLand = (c) => /Land/.test((c.type_line || '').split(' // ')[0]);
    const lands = d.cards.filter(isLand);
    const avg = (t.datas.get([...t.datas.keys()].pop()).avg || []).map((a) => a.name);
    return { name: d.name, count: d.cards.reduce((n, c) => n + c.qty, 0), nLands: lands.reduce((n, c) => n + c.qty, 0),
      basics: lands.filter((c) => /Basic/.test(c.type_line)).map((c) => `${c.qty} ${c.name}`),
      nonbasic: lands.filter((c) => !/Basic/.test(c.type_line)).map((c) => c.name),
      avgNonbasic: lands.length ? avg.filter((n) => !/^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(n)) : [] };
  });
  res[`${cmd} B${br}${theme ? ' ' + theme : ''}`] = r;
  console.log(cmd, r.count, r.nLands, r.nonbasic.includes('Command Tower'));
  await p.close();
}
fs.writeFileSync(`bozzetti/command-tower/${out}.json`, JSON.stringify(res, null, 1));
await b.close();
