// Test delle funzioni pure: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slim, edhrecSlug, functionTags } from '../js/api.js';
import { CONFIG } from '../js/config.js';
import * as store from '../js/store.js';
import { validate, stats, pairAllowed, maxCopies, canBeCommander, pips, mainType, deckIdentity, manaBase, buildLibrary, mulliganBottom, functionCounts } from '../js/rules.js';
import { parseList, exportList } from '../js/deckio.js';

const card = (o) => ({
  id: o.name, oracle_id: o.name, name: o.name, mana_cost: '', cmc: 0, type_line: 'Instant',
  oracle_text: '', color_identity: [], keywords: [], legal: 'legal', eur: '1.00', eur_foil: null, qty: 1, ...o,
});

test('slim: carta bifronte prende immagini e testo delle facce', () => {
  const raw = {
    id: 'x', oracle_id: 'o', name: 'Delver of Secrets // Insectile Aberration', lang: 'en', cmc: 1,
    type_line: 'Creature — Human Wizard // Creature — Human Insect', color_identity: ['U'], legalities: { commander: 'legal' },
    prices: { eur: '0.20', eur_foil: '1.50' }, set: 'isd', set_name: 'Innistrad', collector_number: '51',
    card_faces: [
      { name: 'Delver of Secrets', mana_cost: '{U}', type_line: 'Creature — Human Wizard', oracle_text: 'A', colors: ['U'], image_uris: { normal: 'f.jpg', small: 'fs.jpg', art_crop: 'fa.jpg' } },
      { name: 'Insectile Aberration', mana_cost: '', type_line: 'Creature — Human Insect', oracle_text: 'Flying', image_uris: { normal: 'b.jpg' } },
    ],
  };
  const s = slim(raw);
  assert.equal(s.img, 'f.jpg');
  assert.equal(s.img_back, 'b.jpg');
  assert.equal(s.art, 'fa.jpg');
  assert.equal(s.mana_cost, '{U}');
  assert.equal(s.printed_text, null);
  assert.equal(s.eur, '0.20');
  assert.equal(s.legal, 'legal');
});

test('slim: carta italiana usa printed_*', () => {
  const s = slim({ id: 'i', name: 'Sol Ring', printed_name: 'Anello del Sole', printed_text: 'TAP: aggiungi {C}{C}.', lang: 'it',
    image_uris: { normal: 'it.jpg' }, image_status: 'highres_scan', legalities: {}, prices: {} });
  assert.equal(s.printed_name, 'Anello del Sole');
  assert.equal(s.image_ok, true);
  assert.equal(s.legal, 'not_legal');
});

test('comandanti e coppie', () => {
  const atraxa = card({ name: 'Atraxa', type_line: 'Legendary Creature — Phyrexian Angel Horror' });
  const teferi = card({ name: 'Teferi, Temporal Archmage', type_line: 'Legendary Planeswalker — Teferi', oracle_text: 'Teferi, Temporal Archmage can be your commander.' });
  const tymna = card({ name: 'Tymna', type_line: 'Legendary Creature — Human Cleric', oracle_text: 'Lifelink\nPartner (You can have two commanders if both have partner.)' });
  const thrasios = card({ name: 'Thrasios', type_line: 'Legendary Creature — Merfolk Wizard', oracle_text: '{4}: Scry 1.\nPartner (You can have two commanders if both have partner.)' });
  const pir = card({ name: "Pir, Imaginative Rascal", type_line: 'Legendary Creature — Human', oracle_text: 'Partner with Toothy, Imaginary Friend (When this creature enters...)' });
  const toothy = card({ name: 'Toothy, Imaginary Friend', type_line: 'Legendary Creature — Illusion', oracle_text: 'Partner with Pir, Imaginative Rascal (When this creature enters...)' });
  const wilson = card({ name: 'Wilson', type_line: 'Legendary Creature — Bear Warrior', oracle_text: 'Reach, trample\nChoose a Background (You can have a Background as a second commander.)' });
  const bg = card({ name: 'Raised by Giants', type_line: 'Legendary Enchantment — Background' });
  const sol = card({ name: 'Sol Ring', type_line: 'Artifact' });

  assert.ok(canBeCommander(atraxa));
  assert.ok(canBeCommander(teferi));
  assert.ok(!canBeCommander(sol));
  assert.ok(pairAllowed(tymna, thrasios));
  assert.ok(!pairAllowed(tymna, atraxa));
  assert.ok(pairAllowed(pir, toothy));
  assert.ok(!pairAllowed(pir, tymna));
  assert.ok(pairAllowed(wilson, bg));
  assert.ok(pairAllowed(bg, wilson));
  assert.ok(!pairAllowed(atraxa, bg));
});

test('copie consentite', () => {
  assert.equal(maxCopies(card({ name: 'Forest', type_line: 'Basic Land — Forest' })), Infinity);
  assert.equal(maxCopies(card({ name: 'Snow-Covered Island', type_line: 'Basic Snow Land — Island' })), Infinity);
  assert.equal(maxCopies(card({ name: 'Relentless Rats', oracle_text: 'A deck can have any number of cards named Relentless Rats.' })), Infinity);
  assert.equal(maxCopies(card({ name: 'Seven Dwarves', oracle_text: 'A deck can have up to seven cards named Seven Dwarves.' })), 7);
  assert.equal(maxCopies(card({ name: 'Sol Ring' })), 1);
  assert.equal(maxCopies(card({ name: 'Dryad Arbor', type_line: 'Land Creature — Forest Dryad' })), 1);
});

test('validazione di un mazzo completo e corretto', () => {
  const cmd = card({ name: 'Krenko', type_line: 'Legendary Creature — Goblin', color_identity: ['R'] });
  const cards = [
    card({ name: 'Mountain', type_line: 'Basic Land — Mountain', qty: 36, eur: '0.05' }),
    ...Array.from({ length: 63 }, (_, i) => card({ name: `Goblin ${i}`, type_line: 'Creature — Goblin', cmc: (i % 6) + 1, mana_cost: '{R}', color_identity: ['R'] })),
  ];
  const deck = { commanders: [cmd], cards };
  const res = validate(deck);
  assert.deepEqual(res.filter((r) => r.level === 'error'), []);
  const s = stats(deck);
  assert.equal(s.total, 100);
  assert.equal(s.lands, 36);
  assert.equal(s.colorPips.R, 63);
  assert.equal(s.curve.reduce((a, b) => a + b, 0), 63);
});

test('validazione trova gli errori', () => {
  const cmd = card({ name: 'Krenko', type_line: 'Legendary Creature — Goblin', color_identity: ['R'] });
  const deck = {
    commanders: [cmd],
    cards: [
      card({ name: 'Counterspell', color_identity: ['U'] }),
      card({ name: 'Mana Crypt', type_line: 'Artifact', legal: 'banned' }),
      card({ name: 'Lightning Bolt', qty: 2, color_identity: ['R'] }),
      card({ name: 'Krenko', type_line: 'Legendary Creature — Goblin', color_identity: ['R'] }),
    ],
  };
  const msgs = validate(deck).filter((r) => r.level === 'error').map((r) => r.msg).join(' | ');
  assert.match(msgs, /6 carte su 100/);
  assert.match(msgs, /identità di colore/);
  assert.match(msgs, /non legali/);
  assert.match(msgs, /Copie multiple/);
  const dup = validate(deck).find((r) => r.msg.startsWith('Copie'));
  assert.deepEqual(dup.cards.sort(), ['Krenko ×2', 'Lightning Bolt ×2']);
  assert.deepEqual(deckIdentity({ commanders: [cmd, card({ name: 'x', color_identity: ['W', 'G'] })] }), ['W', 'R', 'G']);
});

test('simboli di mana e tipi', () => {
  assert.deepEqual(pips('{2}{W/U}{B/P}{2/G}{C}'), { W: 1, U: 1, B: 1, R: 0, G: 1, C: 1 });
  assert.equal(mainType(card({ name: 'a', type_line: 'Artifact Creature — Golem' })), 'Creature');
  assert.equal(mainType(card({ name: 'b', type_line: 'Artifact Land' })), 'Land');
  assert.equal(mainType(card({ name: 'c', type_line: 'Kindred Instant — Goblin' })), 'Instant');
  assert.equal(mainType(card({ name: 'd', type_line: 'Sorcery // Instant' })), 'Sorcery');
});

test('import di liste in vari formati', () => {
  const txt = `Commander
1 Atraxa, Praetors' Voice

Deck
1 Sol Ring (C21) 263
1x Arcane Signet
2 Plains *F*
1 Brainstorm (STA) 13 *E*
1 Fire // Ice

Sideboard
1 Swords to Plowshares`;
  const p = parseList(txt);
  assert.deepEqual(p.commanders, [{ qty: 1, name: "Atraxa, Praetors' Voice" }]);
  assert.deepEqual(p.cards[0], { qty: 1, name: 'Sol Ring', set: 'c21', cn: '263' });
  assert.deepEqual(p.cards[1], { qty: 1, name: 'Arcane Signet' });
  assert.deepEqual(p.cards[2], { qty: 2, name: 'Plains' });
  assert.deepEqual(p.cards[3], { qty: 1, name: 'Brainstorm', set: 'sta', cn: '13' });
  assert.deepEqual(p.cards[4], { qty: 1, name: 'Fire // Ice' });
  assert.equal(p.cards.length, 5);
  assert.equal(p.skipped.length, 1);

  const arch = parseList("1x Krenko, Mob Boss (ddt) 52 [Commander{top}]\n1x Goblin Bombardment (mh2) 279 [Enchantment]");
  assert.equal(arch.commanders[0].name, 'Krenko, Mob Boss');
  assert.equal(arch.cards[0].set, 'mh2');

  const mtgo = parseList('1 Krenko, Mob Boss *CMDR*\n1 Sol Ring');
  assert.equal(mtgo.commanders.length, 1);
  assert.equal(mtgo.cards.length, 1);
});

test('export e re-import danno la stessa lista', () => {
  const deck = {
    commanders: [card({ name: 'Krenko, Mob Boss', set: 'ddt', cn: '52', type_line: 'Legendary Creature — Goblin' })],
    cards: [
      card({ name: 'Mountain', type_line: 'Basic Land — Mountain', qty: 30, set: 'dmu', cn: '269' }),
      card({ name: 'Sol Ring', type_line: 'Artifact', set: 'c21', cn: '263', foil: true }),
    ],
  };
  const txt = exportList(deck);
  const back = parseList(txt);
  assert.equal(back.commanders[0].name, 'Krenko, Mob Boss');
  assert.deepEqual(back.cards.map((c) => [c.qty, c.name, c.set]), [[1, 'Sol Ring', 'c21'], [30, 'Mountain', 'dmu']]);
  assert.ok(!exportList(deck, { withSet: false }).includes('(DMU)'));
});

test('indirizzi EDHREC', () => {
  assert.equal(edhrecSlug(["Atraxa, Praetors' Voice"]), 'atraxa-praetors-voice');
  assert.equal(edhrecSlug(['Krenko, Mob Boss']), 'krenko-mob-boss');
  assert.equal(edhrecSlug(['Jötun Grunt']), 'jotun-grunt');
  assert.equal(edhrecSlug(['Esika, God of the Tree // The Prismatic Bridge']), 'esika-god-of-the-tree');
  assert.equal(edhrecSlug(['Thrasios, Triton Hero', 'Tymna the Weaver']), 'thrasios-triton-hero-tymna-the-weaver');
  assert.equal(edhrecSlug(['Tymna the Weaver', 'Thrasios, Triton Hero']), 'thrasios-triton-hero-tymna-the-weaver');
});

test('base di mana', () => {
  const cmd = card({ name: 'Boros', type_line: 'Legendary Creature — Human', color_identity: ['R', 'W'] });
  const deck = {
    commanders: [cmd],
    cards: [
      card({ name: 'Mountain', type_line: 'Basic Land — Mountain', qty: 30, produced_mana: ['R'] }),
      card({ name: 'Plains', type_line: 'Basic Land — Plains', qty: 2, produced_mana: ['W'] }),
      card({ name: 'Sacred Foundry', type_line: 'Land — Mountain Plains', produced_mana: ['R', 'W'] }),
      card({ name: 'Boros Signet', type_line: 'Artifact', mana_cost: '{2}', cmc: 2, produced_mana: ['R', 'W'] }),
      card({ name: 'Bolt', mana_cost: '{R}', cmc: 1, qty: 1 }),
      card({ name: 'Wrath', mana_cost: '{2}{W}{W}', cmc: 4, qty: 1 }),
    ],
  };
  const [w, r] = manaBase(deck);
  assert.equal(w.color, 'W');
  assert.equal(w.landSources, 3);
  assert.equal(r.landSources, 31);
  assert.equal(w.otherSources, 1);
  assert.ok(Math.abs(w.pipShare - 2 / 3) < 1e-9);
  assert.equal(w.short, true);
  assert.equal(r.short, false);
  assert.ok(validate(deck).some((v) => v.level === 'warn' && v.msg.startsWith('Bianco')));
  // Carte vecchie senza dati sul mana prodotto: nessun avviso
  deck.cards[0] = { ...deck.cards[0], produced_mana: undefined };
  assert.equal(manaBase(deck)[0].short, false);
});

test('mano di prova', () => {
  const deck = { commanders: [], cards: [card({ name: 'Forest', type_line: 'Basic Land — Forest', qty: 40 }), card({ name: 'Sol Ring' })] };
  const lib = buildLibrary(deck);
  assert.equal(lib.length, 41);
  assert.equal(lib.filter((c) => c.name === 'Sol Ring').length, 1);
  assert.deepEqual([0, 1, 2, 3].map(mulliganBottom), [0, 0, 1, 2]);
});

test('lista forse in import/export', () => {
  const p = parseList('Deck\n1 Sol Ring\n\nMaybeboard\n1 Mana Vault\n\nSideboard\n1 Plains');
  assert.deepEqual(p.maybe, [{ qty: 1, name: 'Mana Vault' }]);
  assert.equal(p.skipped.length, 1);
  const txt = exportList({ commanders: [], cards: [card({ name: 'Sol Ring', set: 'c21', cn: '263' })], maybe: [card({ name: 'Mana Vault', set: '2xm', cn: '1' })] });
  assert.match(txt, /Maybeboard\n1 Mana Vault \(2XM\) 1$/);
  assert.equal(parseList(txt).maybe[0].name, 'Mana Vault');
});

test('backup e ripristino', () => {
  const d = store.createDeck('Prova');
  d.cards.push(card({ name: 'Sol Ring' }));
  const json = store.backupJson();
  store.deleteDeck(d.id);
  assert.equal(store.getDeck(d.id), null);
  assert.deepEqual(store.restoreBackup(json), { added: 1, updated: 0 });
  assert.equal(store.getDeck(d.id).cards[0].name, 'Sol Ring');
  assert.deepEqual(store.restoreBackup(json), { added: 0, updated: 0 });
  assert.throws(() => store.restoreBackup('{"decks":[]}'), /Non è un backup/);
  // Mazzo vecchio senza "forse": viene completato
  const old = JSON.stringify({ app: 'commander-builder', decks: [{ id: 'old1', name: 'Vecchio', commanders: [], cards: [] }] });
  store.restoreBackup(old);
  assert.deepEqual(store.getDeck('old1').maybe, []);
});

test('conteggio per funzione', () => {
  const tags = { a: ['ramp'], b: ['ramp', 'draw'], c: [], d: undefined };
  const deck = { commanders: [], cards: [
    card({ name: 'A', oracle_id: 'a', qty: 1 }), card({ name: 'B', oracle_id: 'b' }),
    card({ name: 'C', oracle_id: 'c' }), card({ name: 'D', oracle_id: 'd' }),
    card({ name: 'E', oracle_id: 'e', catsManual: ['wipe'] }),
  ] };
  const { categories, unknown } = functionCounts(deck, (c) => (Array.isArray(c.catsManual) ? c.catsManual : tags[c.oracle_id] ?? null));
  const by = Object.fromEntries(categories.map((c) => [c.key, c]));
  assert.equal(unknown, 1);
  assert.equal(by.ramp.count, 2);
  assert.equal(by.ramp.status, 'low');
  assert.equal(by.draw.count, 1);
  assert.equal(by.wipe.count, 1);
  assert.equal(by.tutor.status, 'none');
});

test('etichette Scryfall: una per categoria, errori saltati', async () => {
  const seen = [];
  globalThis.fetch = async (url) => {
    const q = new URL(url).searchParams.get('q');
    seen.push(q);
    const ok = (data) => ({ ok: true, status: 200, json: async () => ({ object: 'list', has_more: false, data }) });
    if (q.includes('otag:sweeper')) return { ok: false, status: 400, json: async () => ({ details: 'unknown tag' }) };
    if (q.includes('otag:ramp')) return ok([{ id: '1', oracle_id: 'o1', name: 'Sol Ring' }]);
    if (q.includes('otag:card-advantage')) return ok([{ id: '1', oracle_id: 'o1', name: 'Sol Ring' }, { id: '2', oracle_id: 'o2', name: 'Rhystic Study' }]);
    if (q.includes('otag:boardwipe')) return ok([{ id: '3', oracle_id: 'o3', name: 'Wrath' }]);
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const r = await functionTags(['o1', 'o2', 'o3', 'o4'], CONFIG.CATEGORIES, 2);
  assert.deepEqual(r, { o1: ['ramp', 'draw'], o2: ['draw'], o3: ['wipe'], o4: [] });
  assert.ok(seen[0].startsWith('(oracleid:o1 or oracleid:o2) otag:'));
  assert.equal(seen.length, 2 * CONFIG.CATEGORIES.reduce((n, c) => n + c.tags.length, 0));
});

test('import da ManaBox con sezioni tra parentesi quadre', () => {
  const txt = `[COMMANDER]
1 Etali, Primal Conqueror

[PLANESWALKER]
1 Domri, Anarch of Bolas

[CREATURE]
1 Allosaurus Shepherd
1 Birgi, God of Storytelling // Harnfel, Horn of Bounty
1 _____ Goblin

[ARTEFATTI]
1 Sol Ring

[TERRE]
6 Mountain
1 Yavimaya, Cradle of Growth

[MAYBEBOARD]
1 Mana Vault

[SIDEBOARD]
1 Pyroblast`;
  const p = parseList(txt);
  assert.deepEqual(p.commanders, [{ qty: 1, name: 'Etali, Primal Conqueror' }]);
  assert.deepEqual(p.cards.map((c) => c.name), [
    'Domri, Anarch of Bolas', 'Allosaurus Shepherd', 'Birgi, God of Storytelling // Harnfel, Horn of Bounty',
    '_____ Goblin', 'Sol Ring', 'Mountain', 'Yavimaya, Cradle of Growth',
  ]);
  assert.equal(p.cards.find((c) => c.name === 'Mountain').qty, 6);
  assert.deepEqual(p.maybe.map((c) => c.name), ['Mana Vault']);
  assert.deepEqual(p.skipped.map((c) => c.name), ['Pyroblast']);
  assert.ok([...p.commanders, ...p.cards, ...p.maybe].every((c) => c.name.trim()));
  // Marcatore Archidekt in fondo alla riga: resta un marcatore, non un'intestazione
  assert.equal(parseList('1x Krenko, Mob Boss (ddt) 52 [Commander{top}]').commanders[0].name, 'Krenko, Mob Boss');
});
