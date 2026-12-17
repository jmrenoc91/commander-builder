// Analisi: velocità (simulazione del bracket) dei mazzi creati dal Nuovo mazzo su misura.
//   python3 -m http.server 8080 &   node bozzetti/velocita-sumisura/analisi.mjs "Teval" "" 4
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
  const { simulate, deckCombos, comboSize, bracketReport } = await import('./js/bracket.js');
  const t = window.__tw();
  const d = t.build.deck;
  const combos = deckCombos(d, t.build.combos || []);
  const sp = simulate({ deck: d, combos, games: 2000 });
  const rep = bracketReport(d, t.build.combos || [], sp);
  return { name: t.name, n: t.n, cmdTurn: +sp.cmdTurn.toFixed(2), t6: Math.round(sp.comboBy[6] * 100), t5: Math.round(sp.comboBy[5] * 100),
    app: rep.app, combos: combos.map((c) => `[${comboSize(c)}] ${c.cards.join(' + ')}`).slice(0, 8) };
});
console.log(JSON.stringify(r));
await b.close();
