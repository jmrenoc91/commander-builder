// Controllo approfondito (v62): stessi mazzi col motore di prima (soglia 101 = passaggio spento) e con la soglia 60.
//   python3 -m http.server 8080 &   node bozzetti/command-tower/controllo.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const LIST = [['Krenko', '', '2'], ['Lathril', '', '2'], ['Teval', 'Reanimator', '3'], ['Atraxa, Praetors', '', '3'], ['Edgar Markov', '', '3'],
  ['Hearthhull', '', '3'], ['Kaalia', '', '4'], ['Sauron', '', '4'], ['The Ur-Dragon', 'Dragons', '4'], ["Y'shtola", '', '4'],
  ['Kinnan', '', '5'], ['Kraum', '', '5']];
const b = await chromium.launch();
async function run(cmd, theme, br, soglia) {
  const p = await b.newPage({ viewport: { width: 412, height: 900 } });
  p.on('pageerror', (e) => console.log('ERRORE', e.message));
  await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + '\nwindow.__tw = () => tw;' }); });
  await p.route('**/js/config.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()).replace('FILL_LAND_AVG_MIN: 60', `FILL_LAND_AVG_MIN: ${soglia}`) }); });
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
  await p.waitForFunction(() => window.__tw().build && window.__tw().build.speed, null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    const { manaBase, sourceColors, deckIdentity } = await import('./js/rules.js');
    const { lookup } = await import('./js/edhrec.js');
    const t = window.__tw(); const bd = t.build; const d = { ...bd.deck, commanders: t.pick.cards };
    const isLand = (c) => /Land/.test((c.type_line || '').split(' // ')[0]);
    const ids = deckIdentity(d);
    const tapped = (c) => /enters( the battlefield)? tapped/i.test(c.oracle_text || '') && !/unless|you may pay|if you control|you may reveal/i.test(c.oracle_text || '');
    const cond = (c) => /enters( the battlefield)? tapped/i.test(c.oracle_text || '') && !tapped(c);
    const lands = d.cards.filter(isLand);
    const nb = lands.filter((c) => !/Basic/.test(c.type_line));
    // colori disponibili: carte (copie) e simulazione semplice della mano
    const deckList = d.cards.flatMap((c) => Array(c.qty).fill(c));
    const cols = deckList.map((c) => (isLand(c) ? sourceColors(c, ids).colors : null));
    let s = 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const allBy = { 3: 0, 4: 0 }; const N = 4000;
    for (let g = 0; g < N; g++) {
      const ord = deckList.map((_, i) => i); for (let i = ord.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [ord[i], ord[j]] = [ord[j], ord[i]]; }
      for (const T of [3, 4]) {
        const seen = ord.slice(0, 7 + T - 1).filter((i) => cols[i]).slice(0, T);
        const have = new Set(seen.flatMap((i) => cols[i]));
        if (ids.every((k) => have.has(k))) allBy[T]++;
      }
    }
    const eur = (c) => Number(c.eur) || 0;
    return {
      name: d.name, count: d.cards.reduce((n, c) => n + c.qty, 0), lands: lands.reduce((n, c) => n + c.qty, 0),
      nonbasic: nb.map((c) => { const m = lookup(bd.idx, c.name) || {}; return `${c.name} (${m.inclusion ?? '?'}%, ${m.synergy ?? '?'})`; }),
      basics: lands.filter((c) => /Basic/.test(c.type_line)).map((c) => `${c.qty} ${c.name}`).join(', '),
      tapped: lands.filter(tapped).length, cond: lands.filter(cond).length,
      colorless: nb.filter((c) => !sourceColors(c, ids).colors.length).length,
      src: Object.fromEntries(manaBase(d).map((m) => [m.color, `${m.landSources} (${Math.round(m.pipShare * 100)}% costi)`])),
      allColors: { t3: Math.round(100 * allBy[3] / N), t4: Math.round(100 * allBy[4] / N) },
      cmdTurn: bd.speed.cmdTurn && +bd.speed.cmdTurn.toFixed(2), combo6: Math.round(100 * (bd.speed.comboBy[6] || 0)),
      eur: Math.round(d.cards.reduce((n, c) => n + eur(c) * c.qty, 0)), app: bd.report?.app ?? null,
      landInc: Math.round(nb.reduce((n, c) => n + ((lookup(bd.idx, c.name) || {}).inclusion || 0), 0) / Math.max(1, nb.length)),
    };
  });
  await p.close();
  return r;
}
const res = fs.existsSync('bozzetti/command-tower/controllo.json') ? JSON.parse(fs.readFileSync('bozzetti/command-tower/controllo.json')) : {};
for (const [cmd, theme, br] of LIST) {
  const k = `${cmd} B${br}${theme ? ' ' + theme : ''}`;
  if (res[k]) continue;
  try {
    res[k] = { prima: await run(cmd, theme, br, 101), dopo: await run(cmd, theme, br, 60) };
    console.log(k, 'ok');
  } catch (e) { console.log(k, 'ERRORE', e.message.split('\n')[0]); }
  fs.writeFileSync('bozzetti/command-tower/controllo.json', JSON.stringify(res, null, 1));
}
await b.close();
