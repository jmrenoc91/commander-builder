// Bozzetto "Nuovo mazzo su misura": dati veri per bracket 3 → classifica EDHREC → Teval, the Balanced Scale → tema Reanimator.
// Costruisce il mazzo da zero con planFill e le regole del bracket, controllo finale su Spellbook → dati.json.
//   node bozzetti/su-misura/dati.mjs
import fs from 'fs';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { slim } = await import('../../js/api.js');
const { parsePage, pageIndex, parseAverageDeck, averageTargets, planFill, fillCounts, lookup } = await import('../../js/edhrec.js');
const { functionsOf } = await import('../../js/rules.js');
const { parseSpellbook, gameChanger, isMassLandDenial, givesExtraTurn, bracketReport } = await import('../../js/bracket.js');
const dir = new URL('.', import.meta.url).pathname;
const SUB = 'upgraded', SLUG = 'teval-the-balanced-scale', THEME = 'reanimator';
const E = 'https://json.edhrec.com/pages/';
const get = async (u, opt) => { const r = await fetch(u, opt); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const front = (n) => n.split(' // ')[0];
async function collection(names) {
  const out = [];
  for (let i = 0; i < names.length; i += 75) {
    const r = await get('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'cb-test/1' },
      body: JSON.stringify({ identifiers: names.slice(i, i + 75).map((name) => ({ name: front(name) })) }) });
    out.push(...r.data.map(slim));
    await new Promise((r) => setTimeout(r, 120));
  }
  return out;
}
// 1. classifica dei comandanti del bracket 3
const rank = await get(E + `commanders/${SUB}.json`);
async function rankingOf(r) {
  const top = r.container.json_dict.cardlists[0].cardviews.slice(0, 30);
  const topCards = await collection(top.flatMap((c) => c.name.split(' // ')));
  const cardOf = (n) => topCards.find((c) => c.name === n || front(c.name) === n);
  return top.map((c, i) => {
    const one = cardOf(c.name);
    const cs = one ? [one] : c.name.split(' // ').map(cardOf).filter(Boolean);
    return { name: c.name, rank: i + 1, decks: c.num_decks, art: cs.map((x) => x.art), ci: [...new Set(cs.flatMap((x) => x.color_identity))], type: cs[0]?.type_line };
  });
}
const ranking = await rankingOf(rank);
const rankingMonth = await rankingOf(await get(E + `commanders/${SUB}/month.json`));
// 2. temi di Teval nel bracket 3
const tpage = await get(E + `commanders/${SLUG}/${SUB}.json`);
const themes = (tpage.panels?.taglinks || []).slice(0, 12).map((t) => ({ slug: t.slug, name: t.value, decks: t.count }));
const all3 = tpage.container.json_dict.card.num_decks;
// 3. pagina e mazzo medio di bracket 3 + Reanimator
const page = parsePage(await get(E + `commanders/${SLUG}/${SUB}/${THEME}.json`));
const avg = parseAverageDeck(await get(E + `average-decks/${SLUG}/${SUB}/${THEME}.json`));
const idx = pageIndex(page);
const names = [...idx.values()].sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0)).slice(0, 300).map((c) => c.name);
const pool = await collection([...new Set([...names, ...avg.map((a) => a.name)])]);
const byName = new Map(pool.map((c) => [c.name, c]));
const commander = (await collection(['Teval, the Balanced Scale']))[0];
const catsOf = (c) => c.catsManual || functionsOf(c);
const deck = { id: 'new', name: 'Teval · Reanimator', commanders: [commander], cards: [], maybe: [] };
// regole del bracket 3: fino a 3 Game Changer (i più giocati), nessuno di mana veloce, niente MLD, max 1 turno extra
const inc = (c) => lookup(idx, c.name)?.inclusion ?? 0;
const blocked = [];
const gcOk = new Set(pool.filter((c) => gameChanger(c) && gameChanger(c) !== 'fast').sort((a, b) => inc(b) - inc(a)).slice(0, 3).map((c) => c.name));
const extraOk = new Set(pool.filter(givesExtraTurn).sort((a, b) => inc(b) - inc(a)).slice(0, 1).map((c) => c.name));
const ok = (c) => {
  let why = null;
  const g = gameChanger(c);
  if (g === 'fast') why = 'Game Changer di mana veloce';
  else if (g && !gcOk.has(c.name)) why = 'Game Changer oltre i 3';
  else if (isMassLandDenial(c)) why = 'distruzione di terre';
  else if (givesExtraTurn(c) && !extraOk.has(c.name)) why = 'turni extra';
  if (why && inc(c) >= 5) blocked.push({ name: c.name, why, inc: inc(c), img: c.img, art: c.art });
  return !why;
};
const goodPool = pool.filter(ok);
const targets = averageTargets(avg, (n) => byName.get(n) || byName.get(front(n)), catsOf);
let plan, finalDeck, after;
const banned = new Set();
for (let giro = 0; giro < 8; giro++) {
  plan = planFill({ deck, targets, pool: goodPool.filter((c) => !banned.has(c.name)), idx, avg, catsOf, makeRoom: false });
  finalDeck = { ...deck, cards: plan.add.map((a) => ({ ...a.card, qty: a.qty })) };
  const sb = await get('https://backend.commanderspellbook.com/find-my-combos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commanders: [{ card: commander.name, quantity: 1 }], main: finalDeck.cards.map((c) => ({ card: front(c.name), quantity: c.qty })) }) });
  after = bracketReport(finalDeck, parseSpellbook(sb), null);
  const bad = after.two.flatMap((c) => c.cards.filter((n) => n !== front(commander.name)));
  if (!bad.length) break;
  const worst = plan.add.filter((a) => bad.includes(front(a.card.name))).sort((x, y) => inc(x.card) - inc(y.card))[0];
  banned.add(worst.card.name);
  const combo = after.two.find((c) => c.cards.includes(front(worst.card.name)));
  blocked.push({ name: worst.card.name, why: `combo da 2 carte con ${combo.cards.filter((n) => n !== front(worst.card.name)).join(', ')}`, inc: inc(worst.card), img: worst.card.img, art: worst.card.art, check: true });
  console.log('giro', giro, 'scarto', worst.card.name);
}
const price = finalDeck.cards.reduce((s, c) => s + (+c.eur || 0) * c.qty, 0) + (+commander.eur || 0);
const res = {
  ranking, rankingMonth, bc: rank.bracket_counts, themes, all3, theme: THEME, decks: page.num_decks || null,
  commander: { name: commander.name, art: commander.art, img: commander.img, ci: commander.color_identity, mana_cost: commander.mana_cost, type_line: commander.type_line },
  targets, after: fillCounts(finalDeck.cards, catsOf),
  bracket: { app: after.app, gc: after.gc.map((x) => x.card.name), two: after.two.map((c) => c.cards), speed: after.speed ?? null },
  price: Math.round(price),
  cards: finalDeck.cards.map((c) => ({ name: c.name, qty: c.qty, type_line: c.type_line, mana_cost: c.mana_cost, cmc: c.cmc, art: c.art, img: c.img, ci: c.color_identity, eur: c.eur, inc: inc(c), syn: lookup(idx, c.name)?.synergy, why: plan.add.find((a) => a.card.name === c.name)?.why })),
  blocked: blocked.sort((a, b) => (b.inc ?? 0) - (a.inc ?? 0)).slice(0, 10),
};
fs.writeFileSync(dir + 'dati.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ranking: ranking.slice(0, 8).map((r) => [r.name, r.decks, r.ci.join('')]), themes, all3, decks: res.decks, targets, after: res.after, bracket: res.bracket, price: res.price, n: res.cards.reduce((s, c) => s + c.qty, 0), blocked: res.blocked.map((b) => [b.name, b.why, b.inc]) }, null, 1));
