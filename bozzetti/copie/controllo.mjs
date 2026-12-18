// Confronto v63: copie dal mazzo medio per le carte che ne ammettono più di una (Nazgûl, Rat Colony…).
// prima = edhrec.js con una copia sola (sostituzione al volo), dopo = codice attuale.
//   python3 -m http.server 8080 &   node bozzetti/copie/controllo.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
// [nome nella classifica o da cercare, stile, bracket, budget, cerca?]
const LIST = [['Sauron', '', '3', 0], ['Sauron', '', '4', 0], ['Sauron', '', '4', 100], ['Marrow-Gnawer', 'Rat Colony', '2', 0, true],
  ['Marrow-Gnawer', 'Rats', '3', 0, true], ['Teval', 'Reanimator', '3', 0]];
const b = await chromium.launch();
async function run([cmd, theme, br, budget, search], old) {
  const p = await b.newPage({ viewport: { width: 412, height: 900 } });
  p.on('pageerror', (e) => console.log('ERRORE', e.message));
  await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + '\nwindow.__tw = () => tw;' }); });
  if (old) await p.route('**/js/edhrec.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()).replace('qty = copies(c)) => {', 'qty = 1) => {') }); });
  await p.goto('http://localhost:8080/');
  await p.waitForTimeout(1500);
  await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
  await p.waitForSelector('[data-cmd]', { timeout: 30000 });
  if (search) { await p.fill('#tw-q', cmd); await p.press('#tw-q', 'Enter'); await p.waitForTimeout(4000); }
  await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
  await p.waitForSelector('.thpill', { timeout: 30000 });
  await p.locator('.thpill', { hasText: theme || 'Tutti gli stili' }).first().click();
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.goal', { timeout: 60000 });
  if (budget) { await p.click(`[data-bt="${budget}"]`); await p.waitForTimeout(1500); }
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.cf-body .crow', { timeout: 180000 });
  await p.waitForFunction(() => window.__tw().build && window.__tw().build.speed, null, { timeout: 90000 });
  const r = await p.evaluate(async () => {
    const { functionsOf, maxCopies, isBasic } = await import('./js/rules.js');
    const { fillCounts, lookup } = await import('./js/edhrec.js');
    const t = window.__tw(); const bd = t.build; const d = bd.deck;
    const pb = (c) => Number(c.eur) || 0;
    const multi = d.cards.filter((c) => !isBasic(c) && maxCopies(c) > 1).map((c) => `${c.qty}× ${c.name}`);
    const names = new Set(d.cards.map((c) => c.name));
    return {
      count: d.cards.reduce((n, c) => n + c.qty, 0), multi, names: [...names],
      counts: fillCounts(d.cards, functionsOf), eur: Math.round(d.cards.reduce((n, c) => n + pb(c) * c.qty, 0)),
      budget: bd.budget ? { total: Math.round(bd.budget.total), swaps: bd.budget.swaps.length } : null,
      cmdTurn: bd.speed.cmdTurn && +bd.speed.cmdTurn.toFixed(2), combo6: Math.round(100 * (bd.speed.comboBy[6] || 0)),
      app: bd.report?.app ?? null, gc: bd.report?.gc?.length ?? null,
      inc: Object.fromEntries(d.cards.filter((c) => !isBasic(c)).map((c) => [c.name, lookup(bd.idx, c.name)?.inclusion ?? null])),
    };
  });
  await p.close();
  return r;
}
const res = {};
for (const it of LIST) {
  const k = `${it[0]} B${it[2]}${it[1] ? ' ' + it[1] : ''}${it[3] ? ` budget ${it[3]} €` : ''}`;
  try { res[k] = { prima: await run(it, true), dopo: await run(it, false) }; console.log(k, 'ok', res[k].prima.multi, res[k].dopo.multi, res[k].dopo.count); }
  catch (e) { console.log(k, 'ERRORE', e.message.split('\n')[0]); }
  fs.writeFileSync('bozzetti/copie/controllo.json', JSON.stringify(res, null, 1));
}
await b.close();
