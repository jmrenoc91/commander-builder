// Bozzetto "Completa su misura" col motore della v47 e la scelta dello stile (Etali di Rabbit, bracket 3).
// Dati veri da EDHREC (bracket + stile), Scryfall e Spellbook → dati2.json. Uso, dalla radice del repo:
//   node bozzetti/completa/dati2.mjs [stile] [fai-spazio 0/1]
import fs from 'fs';
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const { slim } = await import('../../js/api.js');
const { parsePage, pageIndex, parseAverageDeck, averageTargets, planFill, fillCounts, lookup } = await import('../../js/edhrec.js');
const { functionsOf } = await import('../../js/rules.js');
const { parseSpellbook, comboSize, gameChanger, isMassLandDenial, givesExtraTurn, bracketReport } = await import('../../js/bracket.js');
const { bracketPool, BRACKET_LIMITS } = await import('../../js/sumisura.js');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + '../combo/etali.json'));
const BR = 3;
const THEME = process.argv[2] ?? 'ramp';
const ROOM = process.argv[3] === '1';
const SUB = { 1: 'exhibition', 2: 'core', 3: 'upgraded', 4: 'optimized', 5: 'cedh' }[BR];
const SLUG = 'etali-primal-conqueror';
const get = async (u, opt) => { const r = await fetch(u, opt); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const E = (p) => get(`https://json.edhrec.com/pages/${p}.json`);
const front = (n) => n.split(' // ')[0];

const brPage = parsePage(await E(`commanders/${SLUG}/${SUB}`));
const themes = (brPage.themes || []).slice(0, 12);
const tp = THEME ? `/${THEME}` : '';
const page = parsePage(await E(`commanders/${SLUG}/${SUB}${tp}`));
const avg = parseAverageDeck(await E(`average-decks/${SLUG}/${SUB}${tp}`));
const idx = pageIndex(page);
const allIdx = pageIndex(parsePage(await E(`commanders/${SLUG}`))); // tutti i mazzi del comandante, per le carte che lo stile non ha
const names = [...idx.values()].sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0)).slice(0, 300).map((c) => c.name);
const all = [...new Set([...names, ...avg.map((a) => a.name)])];
const pool = [];
for (let i = 0; i < all.length; i += 75) {
  const r = await get('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'cb-test/1' },
    body: JSON.stringify({ identifiers: all.slice(i, i + 75).map((name) => ({ name: front(name) })) }) });
  pool.push(...r.data.map(slim));
  await new Promise((r) => setTimeout(r, 120));
}
const catsOf = (c) => c.catsManual || functionsOf(c);
const byName = new Map(pool.map((c) => [c.name, c]));
const inc = (c) => lookup(idx, c.name)?.inclusion ?? 0;
const sbFind = async (d) => parseSpellbook(await get('https://backend.commanderspellbook.com/find-my-combos', { method: 'POST', headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ commanders: d.commanders.map((c) => ({ card: front(c.name), quantity: 1 })), main: d.cards.map((c) => ({ card: front(c.name), quantity: c.qty })) }) }));
const combos = await sbFind(deck);
const before = bracketReport(deck, combos, null);
const L = BRACKET_LIMITS[BR];

// 1. carte del mazzo che il bracket non ammette (escono e vanno in Forse)
const out = [];
if (!L.two) {
  let left = combos.filter((c) => comboSize(c) <= 2);
  while (left.length) {
    const cnt = new Map();
    left.forEach((c) => c.cards.forEach((n) => { if (!deck.commanders.some((k) => front(k.name) === n)) cnt.set(n, (cnt.get(n) || 0) + 1); }));
    const [n] = [...cnt].sort((a, b) => b[1] - a[1] || inc({ name: a[0] }) - inc({ name: b[0] }))[0];
    const card = deck.cards.find((c) => front(c.name) === n);
    const why = left.filter((c) => c.cards.includes(n));
    out.push({ card, reason: why.length > 1 ? `In <b>${why.length} combo da 2 carte</b>` : 'In <b>una combo da 2 carte</b>', combos: why.map((c) => c.cards) });
    left = left.filter((c) => !c.cards.includes(n));
  }
}
const kept0 = deck.cards.filter((c) => !out.some((o) => o.card === c));
// Game Changer, distruzione di terre, turni extra del mazzo oltre il limite: bracketPool sulle carte del mazzo
const deckCheck = bracketPool(kept0, BR, inc, deck.commanders);
deckCheck.blocked.forEach((b) => out.push({ card: b.card, reason: b.why }));
const kept = kept0.filter((c) => !deckCheck.blocked.some((b) => b.card === c));

// 2. candidate: tolte quelle che il bracket non ammette, contando i Game Changer e i turni extra che restano nel mazzo
const owned = new Set([...kept, ...deck.commanders].map((c) => front(c.name)));
const cand = pool.filter((c) => !owned.has(front(c.name)));
const { ok, blocked } = bracketPool(cand, BR, inc, [...deck.commanders, ...kept.filter((c) => gameChanger(c) || givesExtraTurn(c))]);
const targets = averageTargets(avg, (n) => byName.get(n) || byName.get(front(n)), catsOf);
const base = { ...deck, cards: kept };
const banned = new Set();
let plan, finalDeck, after;
for (let r = 0; r < 8; r++) {
  plan = planFill({ deck: base, targets, pool: ok.filter((c) => !banned.has(c.name)), idx, avg, catsOf, makeRoom: ROOM });
  const rm = new Set(plan.remove.map((x) => x.card.name));
  finalDeck = { ...base, cards: [...kept.filter((c) => !rm.has(c.name)), ...plan.add.map((a) => ({ ...a.card, qty: a.qty }))] };
  const cmb = await sbFind(finalDeck);
  after = bracketReport(finalDeck, cmb, null);
  const added = new Set(plan.add.map((a) => front(a.card.name)));
  const bad = L.two ? [] : after.two.flatMap((c) => c.cards.filter((n) => added.has(n)));
  if (!bad.length) break;
  const worst = plan.add.filter((a) => bad.includes(front(a.card.name))).sort((x, y) => inc(x.card) - inc(y.card))[0];
  banned.add(worst.card.name);
  blocked.push({ card: worst.card, why: 'combo da 2 carte', with: after.two.find((c) => c.cards.includes(front(worst.card.name))).cards.filter((n) => n !== front(worst.card.name)) });
  console.log('giro', r, 'scarto', worst.card.name);
}
const sm = (c) => ({ name: c.name, art: c.art, img: c.img, mana_cost: c.mana_cost, type_line: c.type_line, color_identity: c.color_identity, inc: lookup(idx, c.name)?.inclusion ?? null, syn: lookup(idx, c.name)?.synergy ?? null, eur: c.eur });
const swapOut = new Set(plan.swaps.map((s) => s.out.name));
const noEdh = kept.filter((c) => !/Basic Land/.test(c.type_line) && !lookup(allIdx, c.name) && !swapOut.has(c.name));
const res = {
  noEdh: noEdh.map(sm),
  bracket: BR, theme: THEME, room: ROOM, decks: page.numDecks || null, brDecks: brPage.numDecks || null,
  themes: themes.map((t) => ({ name: t.name, slug: t.slug, count: t.count })),
  before: { app: before.app, two: before.two.map((c) => c.cards), gc: before.gc.map((x) => x.card.name) },
  after: { app: after.app, two: after.two.map((c) => c.cards), gc: after.gc.map((x) => x.card.name) },
  counts: { now: fillCounts(deck.cards, catsOf), targets, after: plan.after },
  out: out.map((o) => ({ ...sm(o.card), reason: o.reason, combos: o.combos })),
  remove: plan.remove.map((r) => ({ ...sm(r.card), keys: r.keys })),
  add: plan.add.map((a) => ({ ...sm(a.card), qty: a.qty, why: a.why })),
  swaps: plan.swaps.map((s) => ({ key: s.key, out: s.out.name, in: s.in.name, outArt: s.out.art, inArt: s.in.art, outInc: lookup(idx, s.out.name)?.inclusion ?? null, outAll: lookup(allIdx, s.out.name)?.inclusion ?? null, inInc: lookup(idx, s.in.name)?.inclusion ?? null })),
  blocked: blocked.sort((a, b) => inc(b.card) - inc(a.card)).slice(0, 12).map((b) => ({ ...sm(b.card), why: b.why, with: b.with })),
};
fs.writeFileSync(dir + 'dati2.json', JSON.stringify(res, null, 1));
console.log(JSON.stringify({ ...res, themes: res.themes.length, out: res.out.map((o) => [o.name, o.reason]), remove: res.remove.map((r) => [r.name, r.keys]), add: res.add.map((a) => [a.name, a.why, a.inc]), swaps: res.swaps.map((s) => [s.key, s.out, s.in]), blocked: res.blocked.map((b) => [b.name, b.why, b.inc]) }, null, 1));
