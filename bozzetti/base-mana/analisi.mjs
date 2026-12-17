// Analisi: base di mana dei mazzi creati dal Nuovo mazzo su misura (v55), simboli contro fonti per colore.
//   python3 -m http.server 8080 &   node bozzetti/base-mana/analisi.mjs "Teval" Reanimator 3
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [cmd = 'Teval', theme = '', br = '3'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 } });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + '\nwindow.__tw = () => tw;' }); });
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
if (cmd === '?') { console.log(await p.$$eval('[data-cmd]', (a) => a.map((x) => x.textContent.trim().slice(0, 40)).join('\n'))); process.exit(); }
await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.locator('.thpill', { hasText: theme || 'Tutti gli stili' }).first().click();
await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 60000 });
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
const r = await p.evaluate(async () => {
  const { pips } = await import('./js/rules.js');
  const t = window.__tw();
  const d = t.build.deck;
  const ids = [...new Set(d.commanders.flatMap((c) => c.color_identity))];
  const isLand = (c) => /Land/.test((c.type_line || '').split(' // ')[0]);
  const P = {}; const L = {}; const O = {}; const B = {};
  ids.forEach((k) => { P[k] = 0; L[k] = 0; O[k] = 0; B[k] = 0; });
  d.cards.concat(d.commanders.map((c) => ({ ...c, qty: 1 }))).forEach((c) => {
    if (!isLand(c)) { const x = pips(c.mana_cost); ids.forEach((k) => { P[k] += x[k] * (c.qty || 1); }); }
  });
  d.cards.forEach((c) => {
    const pm = c.produced_mana || [];
    ids.forEach((k) => { if (!pm.includes(k)) return; if (isLand(c)) L[k] += c.qty; else O[k] += c.qty; if (/Basic/.test(c.type_line)) B[k] += c.qty; });
  });
  const lands = d.cards.filter(isLand);
  return { ids, pips: P, landSrc: L, otherSrc: O, basics: B, nLands: lands.reduce((n, c) => n + c.qty, 0),
    nonbasic: lands.filter((c) => !/Basic/.test(c.type_line)).map((c) => `${c.name} [${(c.produced_mana || []).join('')}]`),
    avgBasics: (t.datas.get([...t.datas.keys()].pop()).avg || []).filter((a) => /^(Plains|Island|Swamp|Mountain|Forest|Wastes)$/.test(a.name)) };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
