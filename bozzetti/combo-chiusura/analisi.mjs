// Analisi: combo nei mazzi creati dal Nuovo mazzo su misura in bracket 4–5 e combo EDHREC del comandante che vincono.
//   python3 -m http.server 8080 &   node bozzetti/combo-chiusura/analisi.mjs "Teval" "" 4
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [cmd = 'Teval', theme = '', br = '4'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 } });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + '\nwindow.__tw = () => tw;' }); });
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.locator('.thpill', { hasText: theme || 'Tutti gli stili' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 60000 });
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
const r = await p.evaluate(async () => {
  const api = await import('./js/api.js');
  const { comboSize } = await import('./js/bracket.js');
  const t = window.__tw();
  const d = t.build.deck;
  const names = new Set([...d.cards, ...d.commanders].map((c) => c.name.split(' // ')[0]));
  const WIN = /loses? the game|^Win the game|damage|lifeloss|^Infinite mill$|^Each opponent/i;
  const edh = await api.edhrecCombos(t.pick.cards.map((c) => c.name));
  const inDeck = (t.build.combos || []).map((c) => `${c.count} [${comboSize(c)}] ${c.cards.join(' + ')} | ${c.results.slice(0, 3).join('; ')}`);
  const wins = edh.filter((c) => c.results.some((x) => WIN.test(x))).slice(0, 15)
    .map((c) => `${c.count} ${c.cards.map((x) => (names.has(x) ? `*${x}` : x)).join(' + ')} | ${c.results.filter((x) => WIN.test(x)).slice(0, 2).join('; ')}`);
  return { name: t.name, inDeck, edhTotal: edh.length, wins };
});
console.log(JSON.stringify(r, null, 1));
await b.close();
