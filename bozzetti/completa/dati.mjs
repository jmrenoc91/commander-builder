// Bozzetto "Completa su misura" con bracket scelto: prepara i dati veri (EDHREC bracket 3 di Etali,
// carte da Scryfall, combo da Spellbook) e prova la regola del bracket sull'Etali di Rabbit → dati.json.
//   node bozzetti/completa/dati.mjs
import fs from 'fs';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { slim } = await import('../../js/api.js');
const { parsePage, pageIndex, parseAverageDeck, averageTargets, planFill, fillCounts, FILL_KEYS, lookup } = await import('../../js/edhrec.js');
const { functionsOf } = await import('../../js/rules.js');
const { parseSpellbook, parseSpellbookAlmost, comboSize, gameChanger, isMassLandDenial, givesExtraTurn, bracketReport } = await import('../../js/bracket.js');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + '../combo/etali.json'));
const BR = 3;
const SUB = { 1: 'exhibition', 2: 'core', 3: 'upgraded', 4: 'optimized', 5: 'cedh' }[BR];
const get = async (u, opt) => { const r = await fetch(u, opt); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const page = parsePage(await get(`https://json.edhrec.com/pages/commanders/etali-primal-conqueror/${SUB}.json`));
const avg = parseAverageDeck(await get(`https://json.edhrec.com/pages/average-decks/etali-primal-conqueror/${SUB}.json`));
const idx = pageIndex(page);
const names = [...idx.values()].sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0)).slice(0, 300).map((c) => c.name);
const all = [...new Set([...names, ...avg.map((a) => a.name)])];
const pool = [];
for (let i = 0; i < all.length; i += 75) {
  const r = await get('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'cb-test/1' },
    body: JSON.stringify({ identifiers: all.slice(i, i + 75).map((name) => ({ name: name.split(' // ')[0] })) }) });
  pool.push(...r.data.map(slim));
  await new Promise((r) => setTimeout(r, 120));
}
const catsOf = (c) => c.catsManual || functionsOf(c);
const byName = new Map(pool.map((c) => [c.name, c]));
// Combo del mazzo da Spellbook (complete e a una carta).
const body = { commanders: deck.commanders.map((c) => ({ card: c.name.split(' // ')[0], quantity: 1 })), main: deck.cards.map((c) => ({ card: c.name.split(' // ')[0], quantity: c.qty })) };
const sb = await get('https://backend.commanderspellbook.com/find-my-combos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const combos = parseSpellbook(sb);
const almost = parseSpellbookAlmost(sb, deck);
const before = bracketReport(deck, combos, null);

// ---- prototipo della regola del bracket ----
const LIM = { 1: { gc: 0, fast: 0, mld: false, extra: 1, two: false }, 2: { gc: 0, fast: 0, mld: false, extra: 1, two: false },
  3: { gc: 3, fast: 0, mld: false, extra: 1, two: false }, 4: { gc: 6, fast: 3, mld: false, extra: Infinity, two: true }, 5: { gc: Infinity, fast: Infinity, mld: true, extra: Infinity, two: true } }[BR];
const out = []; // carte del mazzo che superano il bracket
const front = (n) => n.split(' // ')[0];
const twoIn = combos.filter((c) => comboSize(c) <= 2);
if (!LIM.two) {
  // il pezzo che sta in più combo da 2 carte esce per primo (es. Terror of the Peaks), finché non ne resta nessuna
  let left = [...twoIn];
  while (left.length) {
    const cnt = new Map();
    left.forEach((c) => c.cards.forEach((n) => { if (!deck.commanders.some((k) => front(k.name) === n)) cnt.set(n, (cnt.get(n) || 0) + 1); }));
    const [n] = [...cnt].sort((a, b) => b[1] - a[1] || (lookup(idx, a[0])?.inclusion ?? 0) - (lookup(idx, b[0])?.inclusion ?? 0))[0];
    const card = deck.cards.find((c) => front(c.name) === n);
    const why = left.filter((c) => c.cards.includes(n));
    out.push({ card, reason: why.length > 1 ? `in ${why.length} combo da 2 carte` : 'in una combo da 2 carte', combos: why.map((c) => c.cards) });
    left = left.filter((c) => !c.cards.includes(n));
  }
}
const gcs = deck.cards.filter(gameChanger);
const fasts = gcs.filter((c) => gameChanger(c) === 'fast');
let gcLeft = gcs.length, fastLeft = fasts.length;
[...gcs].sort((a, b) => (lookup(idx, a.name)?.inclusion ?? 0) - (lookup(idx, b.name)?.inclusion ?? 0)).forEach((c) => {
  if (out.some((o) => o.card === c)) return;
  const isFast = gameChanger(c) === 'fast';
  if (gcLeft > LIM.gc || (isFast && fastLeft > LIM.fast)) { out.push({ card: c, reason: isFast ? 'mana veloce, Game Changer' : 'Game Changer di troppo' }); gcLeft--; if (isFast) fastLeft--; }
});
if (!LIM.mld) deck.cards.filter(isMassLandDenial).forEach((c) => out.push({ card: c, reason: 'distruzione di terre' }));
const extras = deck.cards.filter(givesExtraTurn);
extras.slice(LIM.extra).forEach((c) => out.push({ card: c, reason: 'turni extra' }));

// candidate: niente che superi i limiti né che completi una combo da 2 carte
const completes = new Set(almost.filter((c) => comboSize(c) <= 2).map((c) => c.missing));
const blocked = [];
const okCand = (c) => {
  const g = gameChanger(c);
  let why = null;
  if (g && (gcLeft + 1 > LIM.gc || (g === 'fast' && fastLeft + 1 > LIM.fast))) why = 'Game Changer';
  else if (!LIM.mld && isMassLandDenial(c)) why = 'distruzione di terre';
  else if (givesExtraTurn(c) && extras.length - out.filter((o) => o.reason === 'turni extra').length + 1 > LIM.extra) why = 'turni extra';
  else if (!LIM.two && completes.has(front(c.name))) why = 'farebbe una combo da 2 carte';
  if (why) blocked.push({ name: c.name, why, inc: lookup(idx, c.name)?.inclusion });
  return !why;
};
const trimmed = { ...deck, cards: deck.cards.filter((c) => !out.some((o) => o.card === c)) };
const goodPool = pool.filter(okCand);
const avgTargets = averageTargets(avg, (n) => byName.get(n) || byName.get(front(n)), catsOf);
// Piano, poi controllo finale su Spellbook: se le carte nuove formano una combo da 2 carte tra loro o col mazzo,
// la meno giocata delle nuove viene scartata e si rifà il piano (al massimo 4 giri).
let plan, finalDeck, after;
const banned = new Set();
for (let giro = 0; giro < 4; giro++) {
  plan = planFill({ deck: trimmed, targets: avgTargets, pool: goodPool.filter((c) => !banned.has(c.name)), idx, avg, catsOf, makeRoom: false });
  finalDeck = { ...trimmed, cards: [...trimmed.cards, ...plan.add.map((a) => ({ ...a.card, qty: a.qty }))] };
  const sb2 = await get('https://backend.commanderspellbook.com/find-my-combos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, main: finalDeck.cards.map((c) => ({ card: front(c.name), quantity: c.qty })) }) });
  after = bracketReport(finalDeck, parseSpellbook(sb2), null);
  const added = new Set(plan.add.map((a) => front(a.card.name)));
  const bad = LIM.two ? [] : after.two.flatMap((c) => c.cards.filter((n) => added.has(n)));
  if (!bad.length) break;
  const worst = plan.add.filter((a) => bad.includes(front(a.card.name))).sort((x, y) => (lookup(idx, x.card.name)?.inclusion ?? 0) - (lookup(idx, y.card.name)?.inclusion ?? 0))[0];
  banned.add(worst.card.name);
  blocked.push({ name: worst.card.name, why: `combo da 2 carte con ${after.two.find((c) => c.cards.includes(front(worst.card.name))).cards.filter((n) => n !== front(worst.card.name)).join(', ')}`, inc: lookup(idx, worst.card.name)?.inclusion, check: true });
  console.log('giro', giro, 'scarto', worst.card.name);
}
const res = {
  bracket: BR, decks: page.num_decks || null, before: { app: before.app, two: before.two.map((c) => c.cards), gc: before.gc.map((x) => x.card.name) },
  after: { app: after.app, two: after.two.map((c) => c.cards), gc: after.gc.map((x) => x.card.name) },
  counts: { now: fillCounts(deck.cards, catsOf), targets: avgTargets, before: plan.before, after: plan.after },
  out: out.map((o) => ({ name: o.card.name, reason: o.reason, combos: o.combos, art: o.card.art, img: o.card.img, mana_cost: o.card.mana_cost, type_line: o.card.type_line, color_identity: o.card.color_identity, inc: lookup(idx, o.card.name)?.inclusion })),
  remove: plan.remove.map((r) => ({ name: r.card.name, keys: r.keys, art: r.card.art, mana_cost: r.card.mana_cost, type_line: r.card.type_line, color_identity: r.card.color_identity, inc: lookup(idx, r.card.name)?.inclusion })),
  add: plan.add.map((a) => ({ name: a.card.name, qty: a.qty, why: a.why, img: a.card.img, inc: lookup(idx, a.card.name)?.inclusion, syn: lookup(idx, a.card.name)?.synergy })),
  swaps: plan.swaps.map((s) => ({ key: s.key, out: s.out.name, in: s.in.name, outArt: s.out.art, inImg: s.in.img, inArt: s.in.art, outInc: lookup(idx, s.out.name)?.inclusion, inInc: lookup(idx, s.in.name)?.inclusion })),
  blocked: blocked.sort((a, b) => (b.inc ?? 0) - (a.inc ?? 0)).slice(0, 12).map((b) => ({ ...b, art: byName.get(b.name)?.art, img: byName.get(b.name)?.img })),
  deckSize: deck.cards.reduce((n, c) => n + c.qty, 0) + deck.commanders.length,
};
fs.writeFileSync(dir + 'dati.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, out: res.out.map((o) => [o.name, o.reason]), remove: res.remove.map((r) => [r.name, r.keys]), add: res.add.map((a) => [a.name, a.why, a.inc]), swaps: res.swaps.map((s) => [s.key, s.out, s.in]), blocked: res.blocked }, null, 1));
