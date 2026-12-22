// Test delle funzioni pure: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { slim, edhrecSlug, collection, search, pickItalian } from '../js/api.js';
import { CONFIG } from '../js/config.js';
import * as store from '../js/store.js';
import { validate, stats, pairAllowed, partnerKind, maxCopies, canBeCommander, pips, mainType, deckIdentity, manaBase, buildLibrary, mulliganBottom, functionCounts, functionsOf, filterPrints, artGroups, colorCurve, typeCurve, deckTint, matchWords, frontFace, subtypeOf, sectionSummary, rowActions, tokenGroups, tokenName, tokenImg, tokenSub, deckActivity, sortDecks, deckState, timeAgo, searchQuery, pushRecent, dropRecent, deckChoices, decksWith, checkReport, cardmarketLink, entersTapped } from '../js/rules.js';
import { parseList, exportList } from '../js/deckio.js';
import { gameChanger, isMassLandDenial, givesExtraTurn, parseCombos, parseSpellbook, parseSpellbookAlmost, deckCombos, comboSize, comboText, manaInfo, simulate, bracketReport, speedCmp, GAME_CHANGERS } from '../js/bracket.js';
import { featureIt, comboResultsIt } from '../js/comboit.js';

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
  assert.match(msgs, /1 carta non legale/);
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
  assert.deepEqual(p.cards[2], { qty: 2, name: 'Plains', foil: true });
  assert.deepEqual(p.cards[3], { qty: 1, name: 'Brainstorm', foil: true, set: 'sta', cn: '13' });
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

test('ultimo backup: conta solo i mazzi nuovi o cambiati, non i prezzi', () => {
  store.setSetting('backup', undefined);
  assert.equal(store.backupState(), null);
  const d = store.createDeck('Firma');
  d.cards.push({ ...card({ name: 'Sol Ring' }), id: 'x1', qty: 1, eur: 1 });
  store.markBackup();
  assert.equal(store.backupState().changed, 0);
  d.cards[0].eur = 9;
  store.touch(d);
  assert.equal(store.backupState().changed, 0);
  d.cards[0].foil = true;
  assert.equal(store.backupState().changed, 1);
  const n = store.createDeck('Nuovo');
  assert.equal(store.backupState().changed, 2);
  store.deleteDeck(d.id);
  store.deleteDeck(n.id);
  assert.equal(store.backupState().changed, 0);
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


test('funzioni riconosciute dal testo delle carte', () => {
  const C = (name, type_line, oracle_text) => ({ name, type_line, oracle_text });
  const cases = [
   [C('Sol Ring','Artifact','{T}: Add {C}{C}.'), ['rocks']],
   [C('Arcane Signet','Artifact',"{T}: Add one mana of any color in your commander's color identity."), ['rocks']],
   [C('Steel Overseer','Artifact Creature — Construct','{T}: Put a +1/+1 counter on each artifact creature you control.'), []],
   [C('Palladium Myr','Artifact Creature — Myr','{T}: Add {C}{C}.'), ['ramp']],
   [C("Wayfarer's Bauble",'Artifact','{2}, {T}, Sacrifice Wayfarer\'s Bauble: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), ['ramp']],
   [C('Birds of Paradise','Creature — Bird','Flying\n{T}: Add one mana of any color.'), ['ramp']],
   [C('Windswept Heath','Land','{T}, Pay 1 life, Sacrifice Windswept Heath: Search your library for a Forest or Plains card, put it onto the battlefield, then shuffle.'), []],
   [C('Evolving Wilds','Land','{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.'), []],
   [C('Arbor Elf','Creature — Elf Druid','{T}: Untap target Forest.'), []],
   [C('Cultivate','Sorcery','Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.'), ['ramp']],
   [C('Three Visits','Sorcery','Search your library for a Forest card, put that card onto the battlefield, then shuffle.'), ['ramp']],
   [C('Dark Ritual','Instant','Add {B}{B}{B}.'), []],
   [C('Beast Within','Instant',"Destroy target permanent. Its controller creates a 3/3 green Beast creature token."), ['removal']],
   [C('Chaos Warp','Instant',"The owner of target permanent shuffles it into their library, then reveals the top card of their library. If it's a permanent card, they put it onto the battlefield."), ['removal']],
   [C('Abrade','Instant','Choose one —\n• Abrade deals 3 damage to target creature.\n• Destroy target artifact.'), ['removal']],
   [C('Swords to Plowshares','Instant','Exile target creature. Its controller gains life equal to its power.'), ['removal']],
   [C('Cloudshift','Instant','Exile target creature you control, then return that card to the battlefield under your control.'), []],
   [C('Wrath of God','Sorcery',"Destroy all creatures. They can't be regenerated."), ['wipe']],
   [C('Blasphemous Act','Sorcery','This spell costs {1} less to cast for each creature on the battlefield.\nBlasphemous Act deals 13 damage to each creature.'), ['wipe']],
   [C('Rhystic Study','Enchantment','Whenever an opponent casts a spell, you may draw a card unless that player pays {1}.'), ['draw']],
   [C('Harmonize','Sorcery','Draw three cards.'), ['draw']],
   [C('Demonic Tutor','Sorcery','Search your library for a card, put that card into your hand, then shuffle.'), ['tutor']],
   [C('Counterspell','Instant','Counter target spell.'), ['counter']],
   [C('Lightning Bolt','Instant','Lightning Bolt deals 3 damage to any target.'), ['removal']],
   [C('Etali, Primal Conqueror','Legendary Creature — Elder Dinosaur','Trample\nWhen Etali, Primal Conqueror enters, exile cards from the top of each player\'s library until you exile a nonland card. You may cast any number of spells from among the nonland cards exiled this way without paying their mana costs.'), []],
   [C('Jeska\'s Will','Sorcery','Choose one. If you control a commander as you cast this spell, you may choose both instead.\n• Add {R} for each card in target opponent\'s hand.\n• Exile the top three cards of your library. You may play them this turn.'), ['draw']],
   [C('Mountain','Basic Land — Mountain','({T}: Add {R}.)'), []],
   [C('Rogue\'s Passage','Land','{T}: Add {C}.\n{4}, {T}: Target creature can\'t be blocked this turn.'), []],
   [C('Kodama\'s Reach','Sorcery — Arcane','Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.'), ['ramp']],
   [C('Toxic Deluge','Sorcery','As an additional cost to cast this spell, pay X life.\nAll creatures get -X/-X until end of turn.'), ['wipe']],
   [C('Generous Gift','Instant','Destroy target permanent. Its controller creates a 3/3 green Elephant creature token.'), ['removal']],
   [C('Guttural Response','Instant','Counter target blue instant spell.'), ['counter']],
   [C('Worldly Tutor','Instant','Search your library for a creature card, reveal it, then shuffle and put the card on top.'), ['tutor']],
   [C('Phyrexian Arena','Enchantment','At the beginning of your upkeep, you draw a card and you lose 1 life.'), ['draw']],
   [C('Exploration','Enchantment','You may play an additional land on each of your turns.'), ['ramp']],
   [C('Ancient Grudge','Instant','Destroy target artifact.\nFlashback {G}'), ['removal']],
   [C('Domri, Anarch of Bolas','Legendary Planeswalker — Domri','+1: Add {R} or {G}. Creature spells you cast this turn can\'t be countered.\n+1: Creatures you control get +1/+0 until end of turn.\n−2: Target creature you control fights target creature you don\'t control.'), ['ramp','removal']],
   // Bersagli legati al combattimento: non sono rimozioni (le magie "that blocked this turn" sì).
   [C('Tinder Wall','Creature — Plant Wall','Defender\nSacrifice this creature: Add {R}{R}.\n{R}, Sacrifice this creature: It deals 2 damage to target creature it\'s blocking.'), ['ramp']],
   [C('Flowstone Salamander','Creature — Salamander','{R}: This creature deals 1 damage to target creature blocking it.'), []],
   [C('Cromat','Legendary Creature — Illusion','{W}{B}: Destroy target creature blocking or blocked by Cromat.\n{B}{G}: Regenerate Cromat.'), []],
   [C('Arc Spitter','Artifact — Equipment','Equipped creature has "{1}: This creature deals 1 damage to target creature that\'s blocking it."'), []],
   [C('Sizzling Barrage','Instant','Sizzling Barrage deals 4 damage to target creature that blocked this turn.'), ['removal']],
   [C('You Cannot Pass!','Instant','Destroy target creature that blocked or was blocked by a legendary creature this turn.'), ['removal']],
  ];
  for (const [c, exp] of cases) assert.deepEqual(functionsOf(c).sort(), [...exp].sort(), c.name);
});

test('coda Scryfall: le richieste partono senza aspettarsi e quelle in primo piano passano prima', async () => {
  const started = [];
  globalThis.fetch = async (url, opts) => {
    started.push({ what: opts?.body ? 'low' : 'high', t: Date.now() });
    await new Promise((r) => setTimeout(r, 400)); // risposta lenta
    if (opts?.body) return { ok: true, status: 200, json: async () => ({ data: [], not_found: [] }) };
    return { ok: true, status: 200, json: async () => ({ object: 'list', data: [], has_more: false, total_cards: 0 }) };
  };
  const t0 = Date.now();
  const ids = Array.from({ length: 150 }, (_, i) => ({ id: String(i) })); // 2 richieste in sottofondo
  const low = collection(ids, { low: true });
  const high = search('sol ring');
  await Promise.all([low, high]);
  assert.deepEqual(started.map((x) => x.what), ['low', 'high', 'low']);
  // 3 risposte da 400 ms: in fila servirebbero 1,2 s; in parallelo meno di 0,9 s
  assert.ok(Date.now() - t0 < 900, `troppo lento: ${Date.now() - t0} ms`);
});

// ---------- EDHREC ----------
import { parsePage, parseAverageDeck, pageIndex, lookup, sortIdeas, cutCandidates, gapSuggestions, typeComparison, averageDiff, FILL_KEYS, averageTargets, planFill, pageTargets, mergeTargets } from '../js/edhrec.js';

const edhPage = {
  creature: 28.4, land: 36.2, instant: 10, sorcery: 8, artifact: 10, enchantment: 6, planeswalker: 0.4,
  similar: ['Tasigur, the Golden Fang', 'Muldrotha, the Gravetide', null],
  panels: { taglinks: [{ value: 'Tokens', slug: 'tokens', count: 300 }, { value: 'Counters', slug: 'counters', count: 900 }, { value: '' }] },
  container: { json_dict: {
    card: { num_decks: 1200 },
    cardlists: [
      { header: 'High Synergy Cards', cardviews: [{ name: 'Doubling Season', num_decks: 600, potential_decks: 1200, synergy: 0.45 }] },
      { header: 'Top Cards', cardviews: [
        { name: 'Sol Ring', num_decks: 1100, potential_decks: 1200, synergy: 0.01 },
        { name: 'Doubling Season', num_decks: 600, potential_decks: 1200, synergy: 0.45 },
        { name: 'Esika, God of the Tree', num_decks: 120, potential_decks: 1200, synergy: -0.02 },
      ] },
      { header: 'Empty', cardviews: [] },
    ],
  } },
};

test('EDHREC: lettura della pagina con temi, tipi medi e numero di mazzi', () => {
  const p = parsePage(edhPage);
  assert.deepEqual(p.lists.map((l) => l.title), ['Alta sinergia', 'Più giocate']);
  assert.deepEqual(p.lists[1].cards[0], { name: 'Sol Ring', inclusion: 92, synergy: 1 });
  assert.deepEqual(p.themes.map((t) => t.slug), ['counters', 'tokens']);
  assert.equal(p.types.Land, 36.2);
  assert.equal(p.types.Battle, undefined);
  assert.equal(p.numDecks, 1200);
  assert.deepEqual(p.similar, ['Tasigur, the Golden Fang', 'Muldrotha, the Gravetide']);
  assert.deepEqual(parsePage({}), { lists: [], themes: [], types: null, numDecks: null, similar: [] });
});

test('EDHREC: indice, nomi bifronte e ordinamenti', () => {
  const idx = pageIndex(parsePage(edhPage));
  assert.equal(idx.size, 3);
  assert.equal(lookup(idx, 'Esika, God of the Tree // The Prismatic Bridge').inclusion, 10);
  assert.equal(lookup(idx, 'Nope'), null);
  const cards = [{ name: 'Sol Ring', eur: '2' }, { name: 'Doubling Season', eur: '40' }, { name: 'X', eur: null }];
  const meta = (c) => lookup(idx, c.name);
  assert.deepEqual(sortIdeas(cards, 'inclusion', meta).map((c) => c.name), ['Sol Ring', 'Doubling Season', 'X']);
  assert.deepEqual(sortIdeas(cards, 'synergy', meta).map((c) => c.name), ['Doubling Season', 'Sol Ring', 'X']);
  assert.deepEqual(sortIdeas(cards, 'price', meta).map((c) => c.name), ['Sol Ring', 'Doubling Season', 'X']);
});

test('EDHREC: lista media e differenze col mazzo', () => {
  const avg = parseAverageDeck({ deck: ['1 Sol Ring', '1 Doubling Season', '10 Forest', 'riga strana'] });
  assert.deepEqual(avg, [{ qty: 1, name: 'Sol Ring' }, { qty: 1, name: 'Doubling Season' }, { qty: 10, name: 'Forest' }]);
  assert.deepEqual(parseAverageDeck(null), []);
  // Formato vero di EDHREC (estratto della lista media di Teval, dicembre 2026)
  const real = parseAverageDeck({ deck: {
    commander: ['Teval, Arbiter of Virtue'],
    commander_v2: [['Teval, Arbiter of Virtue', 1]],
    cards: {
      Artifact: [['Arcane Signet', 1], ['Sol Ring', 1]],
      Land: [['Breeding Pool', 1], ['Forest', 4]],
      Creature: [],
      Strano: 'non una lista',
    },
  } });
  assert.deepEqual(real, [
    { qty: 1, name: 'Arcane Signet' }, { qty: 1, name: 'Sol Ring' },
    { qty: 1, name: 'Breeding Pool' }, { qty: 4, name: 'Forest' },
  ]);
  assert.deepEqual(parseAverageDeck({ deck: {} }), []);
  const deck = { commanders: [], cards: [
    card({ name: 'Sol Ring', type_line: 'Artifact' }),
    card({ name: 'Forest', type_line: 'Basic Land — Forest', qty: 4 }),
    card({ name: 'Pet Card', type_line: 'Creature' }),
  ], maybe: [] };
  const d = averageDiff(deck, avg);
  assert.deepEqual(d.missing, [{ qty: 1, name: 'Doubling Season' }, { qty: 6, name: 'Forest' }]);
  assert.deepEqual(d.extra.map((c) => c.name), ['Pet Card']);
});

test('EDHREC: possibili tagli, funzioni scarse e tipi', () => {
  const idx = pageIndex(parsePage(edhPage));
  const deck = { commanders: [], cards: [
    card({ name: 'Sol Ring', type_line: 'Artifact', oracle_text: '{T}: Add {C}{C}.' }),
    card({ name: 'Doubling Season', type_line: 'Enchantment' }),
    card({ name: 'Pet Card', type_line: 'Creature' }),
    card({ name: 'Forest', type_line: 'Basic Land — Forest', qty: 30 }),
  ], maybe: [] };
  const cuts = cutCandidates(deck, idx, 5);
  assert.deepEqual(cuts.map((x) => x.card.name), ['Pet Card', 'Doubling Season', 'Sol Ring']);
  assert.equal(cuts[0].missing, true);

  const pool = [
    card({ name: 'Arcane Signet', type_line: 'Artifact', oracle_text: '{T}: Add one mana of any color in your commander\'s color identity.' }),
    card({ name: 'Sol Ring', type_line: 'Artifact', oracle_text: '{T}: Add {C}{C}.' }),
    card({ name: 'Llama', type_line: 'Creature' }),
  ];
  const gaps = gapSuggestions(deck, functionsOf, pool, idx, functionsOf, 5);
  const rocks = gaps.find((g) => g.key === 'rocks');
  assert.equal(rocks.count, 1);
  assert.equal(rocks.need, CONFIG.CATEGORIES.find((c) => c.key === 'rocks').range[0] - 1);
  assert.deepEqual(rocks.cards.map((c) => c.name), ['Arcane Signet']);

  const t = typeComparison(deck, parsePage(edhPage).types);
  assert.deepEqual(t.find((r) => r.type === 'Land'), { type: 'Land', mine: 30, avg: 36 });
  assert.deepEqual(t.find((r) => r.type === 'Creature'), { type: 'Creature', mine: 1, avg: 28 });
  assert.equal(t.find((r) => r.type === 'Planeswalker'), undefined);
  assert.deepEqual(typeComparison(deck, null), []);
});

// ---------- Completa su misura ----------
const F = {
  land: (name, o = {}) => card({ name, type_line: 'Land', ...o }),
  basic: (name) => card({ name, type_line: `Basic Land — ${name}` }),
  rock: (name) => card({ name, type_line: 'Artifact', oracle_text: '{T}: Add {C}.' }),
  draw: (name) => card({ name, type_line: 'Sorcery', oracle_text: 'Draw two cards.' }),
  kill: (name) => card({ name, type_line: 'Instant', oracle_text: 'Destroy target creature.' }),
  bear: (name) => card({ name, type_line: 'Creature — Bear' }),
};
const meta = (rows) => new Map(rows.map(([name, inclusion, synergy = 0]) => [name, { name, inclusion, synergy }]));

test('Completa su misura: obiettivi dal mazzo medio', () => {
  const cardsBy = new Map([F.basic('Forest'), F.land('Temple'), F.rock('Sol Ring'), F.draw('Divination'), F.bear('Bear')].map((c) => [c.name, c]));
  const avg = [{ name: 'Forest', qty: 10 }, { name: 'Temple', qty: 1 }, { name: 'Sol Ring', qty: 1 }, { name: 'Divination', qty: 1 }, { name: 'Bear', qty: 1 }, { name: 'Ignota', qty: 1 }];
  const t = averageTargets(avg, (n) => cardsBy.get(n), functionsOf);
  assert.equal(t.land, 11);
  assert.equal(t.rocks, 1);
  assert.equal(t.draw, 1);
  assert.equal(t.removal, 0);
  assert.deepEqual(Object.keys(t), FILL_KEYS);
});

test('Completa su misura: mazzo senza terre, base dal mazzo medio e poi le altre voci', () => {
  const deck = { commanders: [card({ name: 'Boss', type_line: 'Legendary Creature' })], cards: [F.draw('Mio Draw')], maybe: [] };
  const pool = [F.basic('Forest'), F.basic('Island'), F.land('Shock', { legal: 'legal' }), F.land('Utility'), F.land('Bandita', { legal: 'banned' }),
    F.rock('Sol Ring'), F.rock('Mind Stone'), F.draw('Divination'), F.kill('Murder'), F.bear('Sinergico'), F.bear('Popolare'), F.bear('Comune')];
  const idx = meta([['Shock', 40], ['Utility', 10, 30], ['Bandita', 99], ['Sol Ring', 90], ['Mind Stone', 50], ['Divination', 30], ['Murder', 60],
    ['Sinergico', 5, 40], ['Popolare', 70], ['Comune', 20]]);
  const avg = [{ name: 'Forest', qty: 3 }, { name: 'Island', qty: 2 }];
  const targets = { land: 7, rocks: 1, ramp: 0, draw: 1, removal: 1, wipe: 0, tutor: 0, counter: 0 };
  const plan = planFill({ deck, targets, pool, idx, avg, catsOf: functionsOf, size: 13 });
  const got = plan.add.map((a) => `${a.why}:${a.card.name}${a.qty > 1 ? `x${a.qty}` : ''}`);
  // base con le quantità medie, poi le terre per percentuale + sinergia (v74), la bandita mai;
  // funzioni per popolarità (Sol Ring prima di Mind Stone), il draw c'è già;
  // posti liberi: la sinergica prima della popolare.
  assert.deepEqual(got, ['basic:Forestx3', 'basic:Islandx2', 'land:Shock', 'land:Utility', 'rocks:Sol Ring', 'removal:Murder', 'syn:Sinergico', 'pop:Popolare']);
  assert.equal(plan.after.land, 7);
  assert.equal(plan.after.rocks, 1);
  assert.equal(plan.left, 0);
  assert.equal(deck.cards.length, 1, 'il mazzo non viene toccato');
});

test('Su misura: le terre non base molto giocate del mazzo medio entrano prima delle sinergiche (v62)', () => {
  const deck = { commanders: [card({ name: 'Boss', type_line: 'Legendary Creature' })], cards: [], maybe: [] };
  const pool = [F.basic('Forest'), F.land('Command Tower'), F.land('Media'), F.land('Sin A'), F.land('Sin B'), F.land('Sin C')];
  const idx = meta([['Command Tower', 97, 5], ['Media', 40, 2], ['Sin A', 30, 40], ['Sin B', 25, 30], ['Sin C', 20, 20]]);
  // Media è nel mazzo medio ma sotto FILL_LAND_AVG_MIN: resta in coda (40 + 2 contro 30 + 40 e 25 + 30, v74)
  const avg = [{ name: 'Forest', qty: 1 }, { name: 'Command Tower', qty: 1 }, { name: 'Media', qty: 1 }];
  const plan = planFill({ deck, targets: { land: 4 }, pool, idx, avg, catsOf: functionsOf, size: 5, fresh: true });
  assert.deepEqual(plan.add.map((a) => a.card.name), ['Forest', 'Command Tower', 'Sin A', 'Sin B']);
});

test('Su misura: terre per percentuale + sinergia, tappate indietro, al massimo 3 incolori (v74)', () => {
  const boss = card({ name: 'Boss', type_line: 'Legendary Creature', color_identity: ['U', 'B'] });
  const deck = { commanders: [boss], cards: [], maybe: [] };
  const ub = { produced_mana: ['U', 'B'] };
  const pool = [
    F.land('Precon', { ...ub, oracle_text: 'This land enters tapped.' }),
    F.land('Fetch', { oracle_text: '{T}, Pay 1 life, Sacrifice this land: Search your library for an Island or Swamp card, put it onto the battlefield, then shuffle.' }),
    F.land('Check', { ...ub, oracle_text: 'This land enters tapped unless you control an Island or a Swamp.' }),
    F.land('Wilds', { oracle_text: '{T}, Sacrifice this land: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.' }),
    F.land('Incolore A', { produced_mana: ['C'] }), F.land('Incolore B', { produced_mana: ['C'] }),
    F.land('Incolore C', { produced_mana: ['C'] }), F.land('Incolore D', { produced_mana: ['C'] }),
  ];
  // punteggi: Precon 60+30−15 = 75, Fetch 45+5 = 50, Check 50+20 = 70, Wilds 40−15 = 25, incolori 80, 72, 60, 55
  const idx = meta([['Precon', 60, 30], ['Fetch', 45, 5], ['Check', 50, 20], ['Wilds', 40, 0],
    ['Incolore A', 40, 40], ['Incolore B', 40, 32], ['Incolore C', 30, 30], ['Incolore D', 30, 25]]);
  const plan = planFill({ deck, targets: { land: 7 }, pool, idx, catsOf: functionsOf, size: 8 });
  // Incolore D resta fuori: già 3 terre che non danno i colori del mazzo
  assert.deepEqual(plan.add.map((a) => a.card.name), ['Incolore A', 'Precon', 'Incolore B', 'Check', 'Incolore C', 'Fetch', 'Wilds']);
  assert.equal(entersTapped(pool[0]), true);
  assert.equal(entersTapped(pool[1]), false);
  assert.equal(entersTapped(pool[2]), false);
  assert.equal(entersTapped(pool[3]), true);
  assert.equal(entersTapped(F.land('Shock', { oracle_text: 'As this land enters, you may pay 2 life. If you don\'t, it enters tapped.' })), false);
  assert.equal(entersTapped(F.land('Fabled', { oracle_text: 'Search your library for a basic land card, put it onto the battlefield tapped, then shuffle. Then if you control four or more lands, untap that land.' })), false);
});

test('Su misura: le carte con più copie entrano con le copie del mazzo medio (v63)', () => {
  const deck = { commanders: [card({ name: 'Boss', type_line: 'Legendary Creature' })], cards: [], maybe: [] };
  const naz = card({ name: 'Nazgûl', type_line: 'Creature — Wraith Knight', oracle_text: 'Deathtouch\nA deck can have up to nine cards named Nazgûl.' });
  const rats = card({ name: 'Relentless Rats', type_line: 'Creature — Rat', oracle_text: 'A deck can have any number of cards named Relentless Rats.' });
  const pool = [naz, rats, F.bear('Orso'), F.bear('Lupo'), F.bear('Gatto')];
  const idx = meta([['Nazgûl', 64, 58], ['Relentless Rats', 30, 40], ['Orso', 50], ['Lupo', 40], ['Gatto', 30]]);
  // Nazgûl 12 nel mazzo medio ma al massimo 9; Relentless Rats non c'è: una copia
  const avg = [{ name: 'Nazgûl', qty: 12 }];
  const plan = planFill({ deck, targets: {}, pool, idx, avg, catsOf: functionsOf, size: 12 });
  assert.deepEqual(plan.add.map((a) => [a.card.name, a.qty]), [['Nazgûl', 9], ['Relentless Rats', 1], ['Orso', 1]]);
  // mai oltre i posti liberi
  const small = planFill({ deck, targets: {}, pool, idx, avg, catsOf: functionsOf, size: 5 });
  assert.deepEqual(small.add.map((a) => [a.card.name, a.qty]), [['Nazgûl', 4]]);
});

test('Completa su misura: posti liberi saltano le voci già all\'obiettivo, base a giro se mancano terre', () => {
  const deck = { commanders: [], cards: [card({ ...F.basic('Forest'), qty: 2 }), F.rock('Sol Ring')], maybe: [] };
  const pool = [F.basic('Forest'), F.basic('Island'), F.rock('Mind Stone'), F.bear('Orso')];
  const idx = meta([['Mind Stone', 90, 50], ['Orso', 10]]);
  const avg = [{ name: 'Forest', qty: 5 }, { name: 'Island', qty: 5 }];
  const plan = planFill({ deck, targets: { land: 5, rocks: 1 }, pool, idx, avg, catsOf: functionsOf, size: 9 });
  assert.deepEqual(plan.add.map((a) => [a.card.name, a.qty]), [['Forest', 2], ['Island', 1], ['Orso', 1]]);
  assert.equal(plan.left, 2, 'Mind Stone resta fuori: le rocce sono già all\'obiettivo');
});

test('Completa su misura: esuberi e scambi', () => {
  const deck = { commanders: [], cards: [F.rock('Rara'), F.rock('Media'), F.rock('Top'), F.draw('Draw Raro'),
    card({ name: 'Rock Draw', type_line: 'Artifact', oracle_text: '{T}: Add {C}.\nDraw a card.' })], maybe: [] };
  const pool = [F.draw('Draw Top'), F.rock('Sol Ring')];
  const idx = meta([['Rara', 2], ['Media', 30], ['Top', 80], ['Draw Raro', 5], ['Rock Draw', 1], ['Draw Top', 60], ['Sol Ring', 95]]);
  const targets = { rocks: 2, draw: 3 };
  const off = planFill({ deck, targets, pool, idx, catsOf: functionsOf, size: 5 });
  assert.deepEqual(off.remove, []);
  // Rock Draw è la meno giocata ma porterebbe le pescate sotto l'obiettivo: esce Rara.
  const on = planFill({ deck, targets, pool, idx, catsOf: functionsOf, size: 5, makeRoom: true });
  assert.deepEqual(on.remove.map((r) => [r.card.name, r.keys]), [['Rara', ['rocks']], ['Media', ['rocks']]]);
  assert.equal(on.after.rocks, 2);
  assert.deepEqual(on.add.map((a) => a.card.name), ['Draw Top']);
  // Sol Ring (95%) non entra: rocce all'obiettivo. Resta come scambio per la roccia meno giocata rimasta.
  assert.deepEqual(on.swaps.map((s) => [s.key, s.out.name, s.in.name]), [['rocks', 'Rock Draw', 'Sol Ring']]);
});

test('pickItalian: stampa nitida, tipo italiano preso da un\'altra stampa', () => {
  const p = (o) => ({ cn: '1', type_line: 'Artifact', printed_type_line: null, hires: false, image_ok: true, ...o });
  const list = [
    p({ set: 'eoc' }),
    p({ set: 'trc', hires: true }),
    p({ set: 'soc', hires: true, printed_type_line: 'Artefatto' }),
    p({ set: 'old', printed_type_line: 'Artefatto vecchio' }),
  ];
  const it = pickItalian(list);
  assert.equal(it.set, 'trc');
  assert.equal(it.printed_type_line, 'Artefatto');
  assert.equal(it.itv, 5);
  assert.deepEqual(it.itHi.map((x) => x[0]), ['trc', 'soc']);
  assert.deepEqual(it.itLow, ['eoc:1', 'old:1']);
  // tipo uguale a quello inglese (carte bifronte ridotte da slim) = mancante
  const dfc = pickItalian([p({ set: 'a', hires: true, printed_type_line: 'Artifact' }), p({ set: 'b', printed_type_line: 'Artefatto' })]);
  assert.equal(dfc.set, 'a');
  assert.equal(dfc.printed_type_line, 'Artefatto');
  // nessuna stampa col tipo: resta com'è
  assert.equal(pickItalian([p({ hires: true })]).printed_type_line, null);
  assert.equal(pickItalian([]), null);
});

test('pickItalian: testo italiano preso da un\'altra stampa se manca o è in inglese', () => {
  const p = (o) => ({ type_line: 'Sorcery', printed_type_line: 'Stregoneria', oracle_text: 'Search your library for up to two basic land cards.', hires: false, image_ok: true, ...o });
  const ita = 'Passa in rassegna il tuo grimorio per trovare fino a due carte terra base.';
  // testo inglese sulla stampa scelta (come EOC su Scryfall)
  let it = pickItalian([p({ set: 'eoc', printed_text: 'Search your library for up to two basic land cards, reveal them.' }), p({ set: 'tdc', printed_text: ita })]);
  assert.equal(it.set, 'eoc');
  assert.equal(it.printed_text, ita);
  // testo vuoto
  it = pickItalian([p({ set: '7ed', hires: true, printed_text: null }), p({ set: 'cmr', printed_text: ita })]);
  assert.equal(it.printed_text, ita);
  // testo uguale all'oracle inglese
  const sol = (o) => p({ oracle_text: '{T}: Add {C}{C}.', ...o });
  it = pickItalian([sol({ hires: true, printed_text: '{T}: Add {C}{C}.' }), sol({ printed_text: '{T}: Aggiungi {C}{C}.' })]);
  assert.equal(it.printed_text, '{T}: Aggiungi {C}{C}.');
  // testo italiano già presente: resta
  assert.equal(pickItalian([p({ hires: true, printed_text: ita })]).printed_text, ita);
  assert.equal(pickItalian([p({ hires: true, printed_text: ita })]).textEn, false);
  // nessuna stampa col testo italiano (carte nuove di EOE): niente testo, segnata da riprovare
  it = pickItalian([p({ set: 'eoe', hires: true, printed_text: 'Search your library for up to two basic land cards, reveal them.' })]);
  assert.equal(it.printed_text, null);
  assert.equal(it.textEn, true);
  // carta senza testo (creatura vanilla): non manca niente
  assert.equal(pickItalian([p({ oracle_text: '', printed_text: null, hires: true })]).textEn, false);
});

test('filterPrints: set, codice, numero, anno; più parole tutte richieste', () => {
  const ps = [
    { id: 'a', set: 'c21', set_name: 'Commander 2021', cn: '263', released: '2021-04-23' },
    { id: 'b', set: 'ltc', set_name: 'Tales of Middle-earth Commander', cn: '284', released: '2023-06-23' },
    { id: 'c', set: 'sld', set_name: 'Secret Lair Drop', cn: '1512', released: '2023-11-10' },
  ];
  assert.deepEqual(filterPrints(ps, '').map((p) => p.id), ['a', 'b', 'c']);
  assert.deepEqual(filterPrints(ps, 'C21').map((p) => p.id), ['a']);
  assert.deepEqual(filterPrints(ps, 'commander').map((p) => p.id), ['a', 'b']);
  assert.deepEqual(filterPrints(ps, '2023').map((p) => p.id), ['b', 'c']);
  assert.deepEqual(filterPrints(ps, 'commander 2023').map((p) => p.id), ['b']);
  assert.deepEqual(filterPrints(ps, '#1512').map((p) => p.id), ['c']);
});

test('artGroups: un gruppo per illustrazione, copertina = stampa scelta, prezzo minimo', () => {
  const ps = [
    { id: 'a', illus: 'x', eur: '2.00' },
    { id: 'b', illus: 'y', eur: null },
    { id: 'c', illus: 'x', eur: '0.50' },
    { id: 'd', illus: null, eur: '9.00' },
  ];
  const g = artGroups(ps, 'c');
  assert.equal(g.length, 3);
  assert.deepEqual(g[0].prints.map((p) => p.id), ['a', 'c']);
  assert.equal(g[0].cover.id, 'c');
  assert.equal(g[0].minEur, 0.5);
  assert.equal(g[1].minEur, null);
  assert.equal(g[2].key, 'd'); // senza illustrazione: gruppo a sé
  assert.equal(artGroups(ps)[0].cover.id, 'a');
});

test('colorCurve: terre escluse, 6+ in fondo, multicolore e incolore', () => {
  const deck = { commanders: [], cards: [
    card({ name: 'Bolt', cmc: 1, colors: ['R'], qty: 2 }),
    card({ name: 'Ghave', cmc: 3, colors: ['W', 'B', 'G'] }),
    card({ name: 'Sol Ring', cmc: 1, colors: [], type_line: 'Artifact' }),
    card({ name: 'Emrakul', cmc: 15, colors: [] , type_line: 'Creature — Eldrazi' }),
    card({ name: 'Forest', type_line: 'Basic Land — Forest', colors: [], qty: 10 }),
  ] };
  const c = colorCurve(deck);
  assert.equal(c.length, 7);
  assert.equal(c[1].R, 2);
  assert.equal(c[1].C, 1);
  assert.equal(c[3].M, 1);
  assert.equal(c[6].C, 1);
  assert.equal(c[0].C, 0); // le terre non contano
});

test('typeCurve: creature e altre magie, terre escluse, ultima colonna = N+', () => {
  const deck = { commanders: [], cards: [
    card({ name: 'Bolt', cmc: 1, type_line: 'Instant', qty: 2 }),
    card({ name: 'Elf', cmc: 1, type_line: 'Creature — Elf' }),
    card({ name: 'Emrakul', cmc: 15, type_line: 'Creature — Eldrazi' }),
    card({ name: 'Forest', type_line: 'Basic Land — Forest', qty: 10 }),
  ] };
  const { cre, oth } = typeCurve(deck);
  assert.equal(cre.length, 8);
  assert.equal(oth[1], 2);
  assert.equal(cre[1], 1);
  assert.equal(cre[7], 1);
  assert.equal(cre[0] + oth[0], 0); // le terre non contano
  assert.equal(typeCurve(deck, 6).cre[6], 1);
});

test('deckTint: due colori, uno solo, incolore', () => {
  const [a, b] = deckTint(['R', 'G']);
  assert.notEqual(a, b);
  const [m1, m2] = deckTint(['U']);
  assert.notEqual(m1, m2);
  assert.equal(deckTint([]).length, 2);
});

test('matchWords: tutte le parole, in inglese o in italiano', () => {
  assert.ok(matchWords(['Sol Ring', 'Anello del Sole'], 'anello'));
  assert.ok(matchWords(['Sol Ring', 'Anello del Sole'], 'sol ring'));
  assert.ok(!matchWords(['Sol Ring'], 'sol forest'));
  assert.ok(matchWords(['Sol Ring'], '  '));
});

test('frontFace e subtypeOf: faccia davanti, sottotipo o tipo', () => {
  assert.equal(frontFace('Birgi, God of Storytelling // Harnfel, Horn of Bounty'), 'Birgi, God of Storytelling');
  assert.equal(frontFace(null), '');
  assert.equal(subtypeOf({ type_line: 'Creature — Elf Druid' }), 'Elf Druid');
  assert.equal(subtypeOf({ type_line: 'Artifact' }), 'Artifact');
  assert.equal(subtypeOf({ type_line: 'Legendary Creature — God // Legendary Artifact' }), 'God');
});

test('sectionSummary: copie, valore e le 3 più care', () => {
  const s = sectionSummary([
    card({ name: 'A', eur: '1.00', qty: 2 }), card({ name: 'B', eur: '10.00' }), card({ name: 'C', eur: null }),
    card({ name: 'D', eur: '5.00' }), card({ name: 'E', eur: '3.00' }),
  ]);
  assert.equal(s.count, 6);
  assert.equal(s.total, 20);
  assert.deepEqual(s.top.map((c) => c.name), ['B', 'D', 'E']);
});

test('rowActions: singleton, terre base, forse, comandante', () => {
  assert.deepEqual(rowActions(card({ name: 'Sol Ring', type_line: 'Artifact' }), 'card'), ['maybe', 'remove']);
  assert.deepEqual(rowActions(card({ name: 'Forest', type_line: 'Basic Land — Forest', qty: 10 }), 'card'), ['copy', 'maybe', 'minus']);
  assert.deepEqual(rowActions(card({ name: 'Forest', type_line: 'Basic Land — Forest' }), 'card'), ['copy', 'maybe', 'remove']);
  assert.deepEqual(rowActions(card({ name: 'X' }), 'maybe'), ['deck', 'remove']);
  assert.deepEqual(rowActions(card({ name: 'X' }), 'cmd'), []);
});

// ---------- v23: sezione Token ----------
test('slim: tok prende pedine e segnalini di gioco, non le altre carte collegate', () => {
  const s = slim({
    id: 'rag', name: 'Ragavan', type_line: 'Legendary Creature — Monkey Pirate', power: '2', toughness: '1', legalities: {},
    all_parts: [
      { id: 'rag', component: 'combo_piece', name: 'Ragavan', type_line: 'Legendary Creature — Monkey Pirate' },
      { id: 'kari', component: 'combo_piece', name: 'Kari Zev', type_line: 'Legendary Creature — Human Pirate' },
      { id: 'tre', component: 'token', name: 'Treasure', type_line: 'Token Artifact — Treasure' },
      { id: 'mon', component: 'combo_piece', name: 'The Monarch', type_line: 'Card' },
      { id: 'dun', component: 'combo_piece', name: 'Tomb of Annihilation', type_line: 'Dungeon' },
      { id: 'emb', component: 'combo_piece', name: 'Elspeth Emblem', type_line: 'Emblem — Elspeth' },
      { id: 'tre', component: 'token', name: 'Treasure', type_line: 'Token Artifact — Treasure' },
    ],
  });
  assert.deepEqual(s.tok, ['tre', 'mon', 'dun', 'emb']);
  assert.equal(s.pt, '2/1');
  assert.deepEqual(slim({ id: 'x', name: 'X', legalities: {} }).tok, []);
});

test('tokenGroups: raggruppa per pedina, ordina, esclude Forse, segnala dati mancanti', () => {
  const T = {
    t1: { id: 't1', oracle_id: 'TRE', name: 'Treasure', type_line: 'Token Artifact — Treasure', img: 't1.jpg' },
    t2: { id: 't2', oracle_id: 'TRE', name: 'Treasure', type_line: 'Token Artifact — Treasure', img: 't2.jpg' },
    z: { id: 'z', oracle_id: 'ZOM', name: 'Zombie', type_line: 'Token Creature — Zombie', pt: '2/2' },
    m: { id: 'm', oracle_id: 'MON', name: 'The Monarch', type_line: 'Card' },
    d: { id: 'd', oracle_id: 'DUN', name: 'Lost Mine of Phandelver', type_line: 'Dungeon' },
    i: { id: 'i', oracle_id: 'INI', name: 'Undercity // The Initiative', type_line: 'Dungeon — Undercity // Card', img: 'u.jpg', img_back: 'ini.jpg' },
  };
  const deck = {
    commanders: [card({ name: 'Prosper', tok: ['t1'] })],
    cards: [card({ name: 'Ragavan', tok: ['t2'] }), card({ name: 'Big Score', tok: ['t1'] }), card({ name: 'Grave Titan', tok: ['z'] }),
      card({ name: 'Custodi Lich', tok: ['m'] }), card({ name: 'Acererak', tok: ['z', 'd'] }), card({ name: 'Caves Adventurer', tok: ['i'] }),
      card({ name: 'Old', tok: undefined }), card({ name: 'Nuova', tok: ['x'] })],
    maybe: [card({ name: 'Dockside', tok: ['t1'] })],
  };
  const r = tokenGroups(deck, (id) => T[id] || null);
  assert.deepEqual(r.tokens.map((g) => [g.t.name, g.by.map((c) => c.name)]), [
    ['Treasure', ['Prosper', 'Big Score', 'Ragavan']], // il comandante per primo, Forse esclusa
    ['Zombie', ['Acererak', 'Grave Titan']],
  ]);
  assert.deepEqual(r.game.map((g) => tokenName(g.t)), ['The Monarch', 'The Initiative', 'Lost Mine of Phandelver']);
  assert.deepEqual(r.missing, ['x']);
  assert.deepEqual(r.unknown.map((c) => c.name), ['Old']);
  assert.equal(tokenImg(T.i), 'ini.jpg');
  assert.equal(tokenSub(T.z), '2/2 · Creature — Zombie');
  assert.equal(tokenSub(T.t1), 'Artifact — Treasure');
  assert.equal(tokenSub(T.i), 'Iniziativa · Undercity');
  assert.equal(tokenSub({ name: 'Copy', type_line: 'Token' }), 'Copia di un permanente');
  assert.equal(tokenSub({ name: 'Elspeth Emblem', type_line: 'Emblem — Elspeth' }), 'Emblema');
  assert.equal(tokenSub({ name: 'The Ring // The Ring Tempts You', type_line: 'Emblem // Card' }), "L'Anello");
});

test('home: ultima attività, ordine dei mazzi, tempo trascorso', () => {
  const card = (name, price, qty = 1) => ({ name, type_line: 'Artifact', oracle_text: '', prices: { eur: String(price) }, qty });
  const a = { name: 'Zeta', commanders: [], cards: [card('A', 10)], updatedAt: 100, openedAt: 500 };
  const b = { name: 'alfa', commanders: [], cards: [card('B', 50)], updatedAt: 300 };
  const c = { name: 'Beta', commanders: [], cards: [], updatedAt: 200 };
  assert.equal(deckActivity(a), 500);
  assert.equal(deckActivity(b), 300);
  assert.deepEqual(sortDecks([a, b, c]).map((d) => d.name), ['Zeta', 'alfa', 'Beta']);
  assert.deepEqual(sortDecks([a, b, c], 'name').map((d) => d.name), ['alfa', 'Beta', 'Zeta']);
  const now = new Date(2026, 5, 10, 12, 0).getTime();
  assert.equal(timeAgo(now - 20e3, now), 'adesso');
  assert.equal(timeAgo(now - 5 * 60e3, now), '5 min fa');
  assert.equal(timeAgo(now - 3600e3, now), '1 ora fa');
  assert.equal(timeAgo(now - 5 * 3600e3, now), '5 ore fa');
  assert.equal(timeAgo(new Date(2026, 5, 9, 9, 0).getTime(), now), 'ieri');
  assert.equal(timeAgo(new Date(2026, 5, 6, 9, 0).getTime(), now), '4 giorni fa');
  assert.equal(timeAgo(0, now), '');
});

test('home: stato del mazzo con fasce tipiche', () => {
  const land = { name: 'Mountain', type_line: 'Basic Land — Mountain', oracle_text: '({T}: Add {R}.)', qty: 36 };
  const draw = { name: 'Harmonize', type_line: 'Sorcery', oracle_text: 'Draw three cards.', qty: 13 };
  const deck = { commanders: [], cards: [land, draw] };
  const st = deckState(deck, (c) => (c.name === 'Harmonize' ? ['draw'] : []));
  const by = Object.fromEntries(st.map((x) => [x.key, x]));
  assert.deepEqual(st.map((x) => x.label), ['Terre', 'Rocce', 'Ramp', 'Pescate', 'Rimozioni', 'Wipe']);
  assert.equal(by.land.st, 'ok');
  assert.equal(by.draw.st, 'high');
  assert.equal(by.draw.diff, 1);
  assert.equal(by.removal.st, 'low');
  assert.equal(by.removal.diff, 8);
});

test('cerca: query, ricerche recenti, mazzi che contengono la carta', () => {
  const etali = { commanders: [{ name: 'Etali', color_identity: ['R'] }], cards: [{ name: 'Sol Ring', qty: 1 }] };
  const f = { cmdOnly: false, identity: true, legal: true };
  assert.equal(searchQuery({ q: ' dragon ', type: 'creature', filters: f }, etali), 'dragon t:creature id<=r legal:commander');
  assert.equal(searchQuery({ q: '', type: '', filters: { ...f, identity: false, legal: false } }, etali), '');
  assert.equal(searchQuery({ q: '', type: '', filters: { legal: false } }, null), 'game:paper');
  assert.equal(searchQuery({ q: '', type: 'land', filters: { cmdOnly: true, identity: true, legal: true } }, null), 't:land legal:commander');
  assert.equal(searchQuery({ q: '', type: '', filters: { cmdOnly: true, identity: true, legal: false } }, { commanders: [], cards: [] }), 'is:commander');
  assert.deepEqual(pushRecent(['Sol Ring', 'dragon'], ' Dragon ', 3), ['Dragon', 'Sol Ring']);
  assert.deepEqual(pushRecent(['a', 'b', 'c'], 'd', 3), ['d', 'a', 'b']);
  assert.deepEqual(pushRecent(['a'], '  ', 3), ['a']);
  const other = { commanders: [{ name: 'Sol Ring' }], cards: [] };
  assert.equal(decksWith([etali, other, { commanders: [], cards: [] }], 'Sol Ring').length, 2);
});

test('checkReport: regole con i problemi prima, carte coinvolte e pulsanti', () => {
  const cmd = card({ name: 'Krenko', type_line: 'Legendary Creature — Goblin', color_identity: ['R'] });
  const deck = {
    commanders: [cmd],
    maybe: [],
    cards: [
      card({ name: 'Counterspell', color_identity: ['U'] }),
      card({ name: 'Mana Crypt', type_line: 'Artifact', legal: 'banned' }),
      card({ name: 'Lightning Bolt', qty: 2, color_identity: ['R'] }),
    ],
  };
  const { rules } = checkReport(deck, () => []);
  assert.deepEqual(rules.map((r) => [r.key, r.ok]), [['count', false], ['identity', false], ['legal', false], ['single', false], ['cmd', true]]);
  const by = Object.fromEntries(rules.map((r) => [r.key, r]));
  assert.equal(by.count.detail, 'ne mancano 95');
  assert.equal(by.count.fix, 'ideas');
  assert.equal(by.identity.detail, '1 carta fuori dai colori di Krenko');
  assert.equal(by.identity.fix, 'offMaybe');
  assert.deepEqual(by.identity.cards.map((x) => [x.card.name, x.kind]), [['Counterspell', 'card']]);
  assert.equal(by.legal.detail, '1 carta bandita o non ammessa in Commander');
  assert.deepEqual(by.single.cards.map((x) => x.card.name), ['Lightning Bolt']);
  // Senza comandante: niente identità, niente "Vedi i consigli".
  const empty = checkReport({ commanders: [], cards: [], maybe: [] }, () => []);
  assert.equal(empty.rules[0].title, 'Nessun comandante');
  assert.equal(empty.rules.find((r) => r.key === 'count').fix, undefined);
  assert.ok(!empty.rules.some((r) => r.key === 'identity'));
});

// ---------- bracket (v34) ----------

test('bracket: Game Changer per categoria, anche per nome della faccia davanti', () => {
  assert.equal(Object.keys(GAME_CHANGERS).length, 59);
  assert.equal(gameChanger(card({ name: 'Mana Vault' })), 'fast');
  assert.equal(gameChanger(card({ name: "Tergrid, God of Fright // Tergrid's Lantern" })), 'disrupt');
  assert.equal(gameChanger(card({ name: 'Sol Ring' })), null);
  assert.ok(isMassLandDenial(card({ name: 'Blood Moon' })));
  assert.ok(!isMassLandDenial(card({ name: 'Wrath of God' })));
});

test('bracket: turni extra dal testo, escluse le carte che li vietano', () => {
  assert.ok(givesExtraTurn(card({ oracle_text: 'Take an extra turn after this one.' })));
  assert.ok(givesExtraTurn(card({ oracle_text: 'Target player takes an extra turn after this one.' })));
  assert.ok(!givesExtraTurn(card({ oracle_text: "Players can't take extra turns." })));
});

test('bracket: combo EDHREC lette, tenute solo quelle con tutti i pezzi nel mazzo', () => {
  const json = { container: { json_dict: { cardlists: [
    { cardviews: [{ name: "Thassa's Oracle" }, { name: 'Demonic Consultation' }], combo: { results: ['Exile your library', 'Win the game'], count: 900 } },
    { cardviews: [{ name: 'Dualcaster Mage' }, { name: 'Twinflame' }], combo: { results: ['Infinite creature ETB', 'Infinite creature tokens with haste'] } },
    { cardviews: [{ name: 'Solo' }], combo: { results: [] } },
  ] } } };
  const combos = parseCombos(json);
  assert.equal(combos.length, 2);
  assert.deepEqual(combos[0].cards, ["Thassa's Oracle", 'Demonic Consultation']);
  const deck = { commanders: [card({ name: 'Kess' })], cards: [card({ name: "Thassa's Oracle" }), card({ name: 'Demonic Consultation' }), card({ name: 'Twinflame' })] };
  assert.equal(deckCombos(deck, combos).length, 1);
  assert.equal(comboText(combos[0].results), 'Vinci la partita, Esili il tuo grimorio');
  assert.equal(comboText(combos[1].results), "Entrate in campo all'infinito, Pedine creatura all'infinito con rapidità");
  assert.equal(comboText(['Infinite red mana', 'Infinite mana creatures you control can produce']), "Mana rosso all'infinito, Mana all'infinito dalle creature che controlli");
  assert.equal(comboText(['Something new']), 'Something new');
});

test('bracket: modello del mana', () => {
  assert.deepEqual(manaInfo(card({ name: 'Sol Ring', type_line: 'Artifact', oracle_text: '{T}: Add {C}{C}.' })), { kind: 'rock', n: 2, tapped: false });
  assert.equal(manaInfo(card({ name: 'Llanowar Elves', type_line: 'Creature — Elf Druid', oracle_text: '{T}: Add {G}.' })).kind, 'dork');
  assert.equal(manaInfo(card({ name: 'Arcane Signet', type_line: 'Artifact', oracle_text: "{T}: Add one mana of any color in your commander's color identity." })).n, 1);
  assert.equal(manaInfo(card({ name: 'Talisman', type_line: 'Artifact', oracle_text: '{1}, {T}: Add {W}{U}.' })).n, 1);
  assert.equal(manaInfo(card({ name: "Nature's Lore", type_line: 'Sorcery', cmc: 2, oracle_text: 'Search your library for a Forest card, put that card onto the battlefield, then shuffle.' })).kind, 'fetchland');
  assert.equal(manaInfo(card({ name: 'Dark Ritual', type_line: 'Instant', cmc: 1, oracle_text: 'Add {B}{B}{B}.' })).n, 2);
});

const simDeck = (extra = []) => {
  const land = card({ name: 'Mountain', type_line: 'Basic Land — Mountain', oracle_text: '({T}: Add {R}.)', qty: 36 });
  const filler = Array.from({ length: 61 - extra.length }, (_, i) => card({ name: `Bear ${i}`, type_line: 'Creature — Bear', cmc: 4 }));
  return { commanders: [card({ name: 'Boss', type_line: 'Legendary Creature — Goblin', cmc: 4 })], cards: [land, ...filler, ...extra] };
};

test('bracket: simulazione con seme (stessi numeri a ogni apertura), comandante al turno 4 con sole terre', () => {
  const pieces = [card({ name: 'Piece A', type_line: 'Artifact', cmc: 2 }), card({ name: 'Piece B', type_line: 'Artifact', cmc: 2 })];
  const deck = simDeck(pieces);
  const combos = [{ cards: ['Piece A', 'Piece B'], results: [] }];
  const a = simulate({ deck, combos, games: 400 });
  const b = simulate({ deck, combos, games: 400 });
  assert.deepEqual(a, b);
  assert.ok(a.cmdTurn >= 4 && a.cmdTurn < 5);
  for (let t = 2; t <= 10; t++) assert.ok(a.comboBy[t] >= a.comboBy[t - 1]);
  assert.ok(a.comboBy[10] > 0);
  assert.equal(simulate({ deck, combos: [], games: 100 }).comboBy[10], 0);
});

test('bracket: correzioni della simulazione (v38)', () => {
  // carte che il testo non faceva riconoscere
  assert.equal(manaInfo(card({ name: 'Arbor Elf', type_line: 'Creature — Elf Druid', oracle_text: '{T}: Untap target Forest.' })).kind, 'dork');
  assert.equal(manaInfo(card({ name: 'Wild Growth', type_line: 'Enchantment — Aura', cmc: 1, oracle_text: 'Enchant land\nWhenever enchanted land is tapped for mana, its controller adds an additional {G}.' })).kind, 'rock');
  assert.equal(manaInfo(card({ name: "Jeska's Will", type_line: 'Sorcery', cmc: 3 })).n, 3);
  // Cultivate: una terra in campo tappata
  assert.deepEqual(manaInfo(card({ name: 'Cultivate', type_line: 'Sorcery', cmc: 3, oracle_text: 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.' })), { kind: 'fetchland', n: 1, tapped: true });
  // shockland e Game Trail stappate, Commercial District tappata
  assert.equal(manaInfo(card({ name: 'Stomping Ground', type_line: 'Land — Mountain Forest', oracle_text: '({T}: Add {R} or {G}.)\nAs Stomping Ground enters, you may pay 2 life. If you don\'t, it enters tapped.' })).tapped, false);
  assert.equal(manaInfo(card({ name: 'Game Trail', type_line: 'Land', oracle_text: 'As Game Trail enters, you may reveal a Mountain or Forest card from your hand. If you don\'t, Game Trail enters tapped.\n{T}: Add {R} or {G}.' })).tapped, false);
  assert.equal(manaInfo(card({ name: 'Commercial District', type_line: 'Land — Mountain Forest', oracle_text: '({T}: Add {R} or {G}.)\nCommercial District enters tapped.' })).tapped, true);
  // un comandante da 7 con 7 rituali da +2: i rituali servono anche al comandante
  const big = (extra) => ({ ...simDeck(extra), commanders: [card({ name: 'Big Boss', type_line: 'Legendary Creature — Dinosaur', cmc: 7 })] });
  const rit = Array.from({ length: 12 }, (_, i) => card({ name: `Song ${i}`, type_line: 'Instant', cmc: 1, oracle_text: 'Add {R}{R}{R}.' }));
  const without = simulate({ deck: big([]), combos: [], games: 400 }).cmdTurn;
  const withRit = simulate({ deck: big(rit), combos: [], games: 400 }).cmdTurn;
  assert.ok(withRit < without - 0.5, `${withRit} vs ${without}`);
  // Spirit Guide: si esiliano dalla mano senza pagare
  const sg = Array.from({ length: 12 }, () => card({ name: 'Simian Spirit Guide', type_line: 'Creature — Ape Spirit', cmc: 3 }));
  assert.ok(simulate({ deck: big(sg), combos: [], games: 400 }).cmdTurn < without - 0.5);
  // carta a due facce con una terra sul retro: conta come terra
  const mdfc = Array.from({ length: 20 }, (_, i) => card({ name: `Disciple ${i}`, type_line: 'Creature — Elf // Land', cmc: 6, oracle_text: '—\n—\n{T}: Add {G}.' }));
  const lands = { ...simDeck([]), cards: [card({ name: 'Mountain', type_line: 'Basic Land — Mountain', oracle_text: '({T}: Add {R}.)', qty: 16 }), ...Array.from({ length: 63 }, (_, i) => card({ name: `Bear ${i}`, type_line: 'Creature — Bear', cmc: 4 })), ...mdfc] };
  const noMdfc = { ...lands, cards: lands.cards.map((c) => c.name.startsWith('Disciple') ? { ...c, type_line: 'Creature — Elf' } : c) };
  assert.ok(simulate({ deck: lands, combos: [], games: 400 }).cmdTurn < simulate({ deck: noMdfc, combos: [], games: 400 }).cmdTurn);
});

test('bracket: bracket secondo le regole e la velocità', () => {
  const gc = (names) => names.map((name) => card({ name }));
  const base = { commanders: [card({ name: 'Boss' })], cards: [] };
  assert.equal(bracketReport(base, [], null).appLabel, '1–2');
  // fino a 3 Game Changer senza mana veloce = 3; con mana veloce = 4; oltre 6 = 5
  assert.equal(bracketReport({ ...base, cards: gc(['Demonic Tutor', 'Rhystic Study', 'Cyclonic Rift']) }, [], null).app, 3);
  assert.equal(bracketReport({ ...base, cards: gc(['Demonic Tutor', 'Mana Vault']) }, [], null).app, 4);
  assert.equal(bracketReport({ ...base, cards: gc(['Mana Vault', 'Chrome Mox', 'Mox Diamond', 'Ancient Tomb']) }, [], null).app, 5);
  assert.equal(bracketReport({ ...base, cards: gc(['Demonic Tutor', 'Vampiric Tutor', 'Imperial Seal', 'Rhystic Study', 'Smothering Tithe', 'Cyclonic Rift', 'Force of Will']) }, [], null).app, 5);
  // distruzione di terre = 5; combo da 2 carte = 4; più turni extra = 4
  assert.equal(bracketReport({ ...base, cards: gc(['Blood Moon']) }, [], null).app, 5);
  const two = { ...base, cards: gc(['A', 'B']) };
  assert.equal(bracketReport(two, [{ cards: ['A', 'B'], results: [] }], null).app, 4);
  assert.equal(bracketReport(two, [{ cards: ['A', 'B', 'C'], results: [] }], null).app, 1);
  const turns = { ...base, cards: [card({ name: 'T1', oracle_text: 'Take an extra turn after this one.' }), card({ name: 'T2', oracle_text: 'Take an extra turn after this one.' })] };
  assert.equal(bracketReport(turns, [], null).app, 4);
  // velocità: combo pronta entro il turno 6 in almeno il 25% delle partite = almeno 4
  const comboBy = [0, 0, 0, 0, 0, 0, CONFIG.BRACKET_FAST[1], 0.3, 0.4, 0.5, 0.6];
  assert.equal(bracketReport(base, [], { comboBy, cmdTurn: 4 }).mins.speed, 4);
  // il bracket lo decide l'app: un vecchio campo bracket salvato nel mazzo non cambia niente
  assert.equal(bracketReport({ ...base, bracket: 3, cards: gc(['Blood Moon']) }, [], null).app, 5);
});

test('parseSpellbook: combo da Commander Spellbook (v37)', () => {
  const card = (name) => ({ card: { name } });
  const json = { results: { included: [
    { uses: [card('Food Chain'), card('Squee, the Immortal')], produces: [{ feature: { name: 'Infinite colored mana that can only be spent to cast creature spells' } }], popularity: 100, manaNeeded: '' },
    { uses: [card('Dualcaster Mage'), card('Twinflame')], produces: [{ feature: { name: 'Infinite creature tokens with haste' } }], popularity: 900, manaNeeded: '{2}{R}{R}{R}' },
    { uses: [card('Etali, Primal Conqueror // Etali, Primal Sickness'), card('Solo')], produces: [], popularity: 5 },
    { uses: [card('Solo')], produces: [], popularity: 1000 },
  ], almostIncluded: [{ uses: [card('A'), card('B')] }] } };
  const list = parseSpellbook(json);
  // solo le combo complete con almeno 2 pezzi, dalle più giocate, nomi con la sola faccia davanti
  assert.deepEqual(list.map((c) => c.cards), [['Dualcaster Mage', 'Twinflame'], ['Food Chain', 'Squee, the Immortal'], ['Etali, Primal Conqueror', 'Solo']]);
  assert.equal(list[0].mana, '{2}{R}{R}{R}');
  assert.equal(comboText(list[0].results), "Pedine creatura all'infinito con rapidità");
  // stesso formato delle combo EDHREC: deckCombos le filtra allo stesso modo
  const deck = { commanders: [{ name: 'Etali, Primal Conqueror // Etali, Primal Sickness' }], cards: [{ name: 'Solo' }, { name: 'Food Chain' }] };
  assert.equal(deckCombos(deck, list).length, 1);
  assert.deepEqual(parseSpellbook(null), []);
});

test('pezzi generici di Spellbook contano come carte (v42)', () => {
  const card = (name) => ({ card: { name } });
  const json = { results: { included: [
    { uses: [card('Hullbreaker Horror'), card('Sol Ring')], requires: [{ template: { name: 'Permanent Castable for {C}' }, quantity: 1 }],
      easyPrerequisites: 'All permanents on the battlefield.', produces: [{ feature: { name: 'Infinite colorless mana' } }], popularity: 50 },
    { uses: [card('Dualcaster Mage'), card('Twinflame')], requires: [], produces: [], popularity: 10 },
  ] } };
  const [hull, dual] = parseSpellbook(json);
  assert.deepEqual(hull.req, [{ name: 'Permanent Castable for {C}', n: 1 }]);
  // il pezzo generico non sta più tra le condizioni di "Ti serve"
  assert.deepEqual(hull.pre, ['All permanents on the battlefield.']);
  assert.equal(comboSize(hull), 3);
  assert.equal(comboSize(dual), 2);
  assert.equal(comboSize({ cards: ['A', 'B'] }), 2); // combo EDHREC, senza req
  // nel bracket: Hullbreaker + Sol Ring è da 3 carte e non alza il bracket; Dualcaster + Twinflame sì
  const base = { commanders: [{ name: 'Jace' }], cards: ['Hullbreaker Horror', 'Sol Ring'].map((name) => ({ name, qty: 1 })) };
  const r = bracketReport(base, [hull], null);
  assert.equal(r.two.length, 0);
  assert.equal(r.more.length, 1);
  assert.equal(r.app, 1);
  const r2 = bracketReport({ ...base, cards: [...base.cards, { name: 'Dualcaster Mage', qty: 1 }, { name: 'Twinflame', qty: 1 }] }, [hull, dual], null);
  assert.equal(r2.two.length, 1);
  assert.equal(r2.app, 4);
});

test('tutor di un tipo qualsiasi, senza le ricerche di terre (v46)', () => {
  const tutor = (type_line, oracle_text) => functionsOf({ type_line, oracle_text }).includes('tutor');
  assert.ok(tutor('Creature — Goblin', 'When Goblin Matron enters, you may search your library for a Goblin card, reveal that card, put it into your hand, then shuffle.'));
  assert.ok(tutor('Creature — Goblin', 'When Goblin Recruiter enters, search your library for any number of Goblin cards, reveal them, then shuffle and put those cards on top of your library in any order.'));
  assert.ok(tutor('Sorcery', 'Search your library for a green creature card, put it onto the battlefield, then shuffle.')); // Natural Order
  assert.ok(tutor('Creature — Human Rebel', '{3}, {T}: Search your library for a Rebel permanent card with mana value 3 or less, put it onto the battlefield, then shuffle.'));
  assert.ok(!tutor('Sorcery', 'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.')); // Cultivate
  assert.ok(!tutor('Sorcery', 'Sacrifice X lands. Search your library for up to that many land cards, put them onto the battlefield tapped, then shuffle.')); // Scapeshift
  assert.ok(!tutor('Land', '{T}, Pay 1 life, Sacrifice this land: Search your library for a Forest or Plains card, put it onto the battlefield, then shuffle.'));
  assert.ok(!tutor('Instant', 'Search your library for a Plains card. If target opponent controls more lands than you, you may search your library for an additional Plains card.')); // Tithe
});

test('Tesori come ramp: più volte o almeno 2 insieme, non uno solo una volta (v45)', () => {
  const ramp = (type_line, oracle_text) => functionsOf({ type_line, oracle_text }).includes('ramp');
  const T = ' (It\'s an artifact with "{T}, Sacrifice this token: Add one mana of any color.")';
  assert.ok(ramp('Enchantment', 'Whenever an opponent draws a card, that player may pay {2}. If the player doesn\'t, you create a Treasure token.' + T)); // Smothering Tithe
  assert.ok(ramp('Legendary Creature — Monkey Pirate', 'Trample, haste\nWhenever Ragavan deals combat damage to a player, create a Treasure token and exile the top card of that player\'s library.'));
  assert.ok(ramp('Instant', 'Draw two cards and create two Treasure tokens.' + T)); // Big Score
  assert.ok(ramp('Creature — Dragon', 'Flying\nWhen this creature enters, create two Treasure tokens.')); // Rapacious Dragon
  assert.ok(ramp('Artifact', '{2}, {T}: Draw a card, then discard a card. Create a Treasure token.')); // Collector's Vault
  assert.ok(ramp('Enchantment', 'At the beginning of your precombat main phase, choose one or more. Each mode must target a different player.\n• Sell Contraband — Create a Treasure token. You lose 1 life.')); // Black Market Connections
  assert.ok(!ramp('Instant', 'As an additional cost to cast this spell, sacrifice a creature or artifact.\nDraw two cards and create a Treasure token.')); // Deadly Dispute
  assert.ok(!ramp('Creature — Human Citizen', 'When this creature enters, create a Treasure token.\nWhenever another creature you control enters, you gain 1 life.')); // Prosperous Innkeeper
  assert.ok(!ramp('Instant', 'Counter target noncreature spell. Its controller creates two Treasure tokens.')); // An Offer You Can't Refuse
  assert.ok(!ramp('Legendary Planeswalker — Vraska', '+2: Create a 2/2 black Pirate creature token with menace.\n−3: Destroy target artifact, creature, or enchantment. Create a Treasure token.'));
});

test('pezzi presi dal grimorio non contano come carte (v43)', () => {
  const use = (name, zones) => ({ card: { name }, zoneLocations: zones });
  const json = { results: { included: [
    { uses: [use('Conspicuous Snoop', ['B']), use('Kiki-Jiki, Mirror Breaker', ['L']), use('Goblin Recruiter', ['H'])], requires: [], produces: [], popularity: 30 },
  ] } };
  const [snoop] = parseSpellbook(json);
  assert.equal(comboSize(snoop), 2);
  assert.equal(comboSize({ ...snoop, zones: [['B'], ['B', 'L'], ['H']] }), 3); // non solo dal grimorio: conta
  const deck = { commanders: [{ name: 'Krenko, Mob Boss' }], cards: ['Conspicuous Snoop', 'Kiki-Jiki, Mirror Breaker', 'Goblin Recruiter'].map((name) => ({ name, qty: 1 })) };
  const r = bracketReport(deck, [snoop], null);
  assert.equal(r.two.length, 1);
  assert.equal(r.more.length, 0);
  assert.equal(r.app, 4);
});

test('canBeCommander: Veicoli e Astronavi leggendari con forza e costituzione, Grist (v39)', () => {
  const hearthhull = { name: 'Hearthhull, the Worldseed', type_line: 'Legendary Artifact — Spacecraft', pt: '6/7', oracle_text: 'Station (Tap another creature you control: ...)' };
  const shorikai = { name: 'Shorikai, Genesis Engine', type_line: 'Legendary Artifact — Vehicle', pt: '8/8', oracle_text: 'Crew 8' };
  const vecchia = { name: 'Heart of Kiran', type_line: 'Legendary Artifact — Vehicle', oracle_text: 'Crew 3' }; // salvata prima della v23
  const ds9 = { name: 'Deep Space 9', type_line: 'Legendary Artifact — Spacecraft', pt: null, oracle_text: 'Station' };
  const veicolo = { name: 'Smuggler\'s Copter', type_line: 'Artifact — Vehicle', pt: '3/3', oracle_text: 'Crew 1' };
  const grist = { name: 'Grist, the Hunger Tide', type_line: 'Legendary Planeswalker — Grist', oracle_text: "As long as Grist, the Hunger Tide isn't on the battlefield, it's a 1/1 Insect creature in addition to its other types." };
  const teferi = { name: 'Teferi, Hero of Dominaria', type_line: 'Legendary Planeswalker — Teferi', oracle_text: '+1: Draw a card.' };
  assert.ok(canBeCommander(hearthhull));
  assert.ok(canBeCommander(shorikai));
  assert.ok(canBeCommander(vecchia));
  assert.ok(canBeCommander(grist));
  assert.ok(!canBeCommander(ds9));
  assert.ok(!canBeCommander(veicolo));
  assert.ok(!canBeCommander(teferi));
});

test('combo: cosa fa in italiano (v40)', () => {
  assert.equal(featureIt('Infinite colored mana'), "Mana colorato all'infinito");
  assert.equal(featureIt('Infinite creature tokens with haste'), "Pedine creatura all'infinito con rapidità");
  assert.equal(featureIt('Infinite damage'), "Danni all'infinito");
  assert.equal(featureIt('Win the game'), 'Vinci la partita');
  assert.equal(featureIt('Frase che non esiste'), null);
  // vittorie e danni prima, quello che non si riconosce resta in inglese, niente doppioni
  assert.deepEqual(comboResultsIt(['Something odd', 'Infinite damage', 'Infinite damage', 'Win the game']),
    ['Vinci la partita', "Danni all'infinito", 'Something odd']);
});

test('parseSpellbookAlmost: combo a cui manca una carta sola (v40)', () => {
  const combo = (names, results) => ({ uses: names.map((n) => ({ card: { name: n }, zoneLocations: ['B'] })), produces: results.map((r) => ({ feature: { name: r, status: 'S' } })), description: 'Step one\nStep two', popularity: 10 });
  const json = { results: { almostIncluded: [combo(['Dualcaster Mage', 'Twinflame'], ['Infinite creature tokens with haste']), combo(['A', 'B', 'C'], ['Infinite mana'])] } };
  const deck = { commanders: [{ name: 'Cmd' }], cards: [{ name: 'Twinflame' }, { name: 'A' }] };
  const list = parseSpellbookAlmost(json, deck);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].missing, ['Dualcaster Mage']);
  assert.deepEqual(list[0].how, ['Step one', 'Step two']);
});

// ---------- v47: Nuovo mazzo su misura ----------
import { colorSlug, colorLabel, colorQuery, pairColorQuery, fitsColors, rankingPath, parseRanking, rankingCards, bracketPool, buildTailored, tailoredName, defaultTargets, bracketOut, fitBudget, similarity, fastMax, fastList, fastChoice, gcMakeRoom } from '../js/sumisura.js';
import { pageIndex as pIdx } from '../js/edhrec.js';

test('su misura: indirizzi EDHREC della classifica e colori', () => {
  assert.equal(rankingPath(3), 'commanders/upgraded');
  assert.equal(rankingPath(1, 'week'), 'commanders/exhibition/week');
  assert.equal(rankingPath(5, 'month', ['G', 'U', 'B']), 'commanders/sultai/cedh/month');
  assert.equal(colorSlug(['C']), 'colorless');
  assert.equal(colorSlug(['W', 'U', 'B', 'R', 'G']), 'five-color');
  assert.equal(colorSlug([]), null);
  assert.equal(colorLabel(['W']), 'Solo bianco');
  assert.equal(colorLabel(['R', 'W']), 'Boros');
  assert.equal(colorQuery(['G', 'B']), 'id=bg');
  assert.equal(colorQuery(['C']), 'id=c');
  const r = parseRanking({ bracket_counts: { 3: 9 }, container: { json_dict: { cardlists: [{ cardviews: [{ name: 'Frodo // Sam', sanitized: 'frodo-sam', num_decks: 12 }] }] } } });
  assert.deepEqual(r, { list: [{ name: 'Frodo // Sam', slug: 'frodo-sam', decks: 12 }], counts: { 3: 9 } });
  // carta bifronte = una carta sola; coppia = due carte
  const cards = { 'Esika // Bridge': { name: 'Esika // Bridge' }, Frodo: { name: 'Frodo' }, Sam: { name: 'Sam' } };
  assert.equal(rankingCards('Esika // Bridge', (n) => cards[n]).length, 1);
  assert.deepEqual(rankingCards('Frodo // Sam', (n) => cards[n]).map((c) => c.name), ['Frodo', 'Sam']);
  assert.equal(tailoredName([{ name: 'Teval, the Balanced Scale' }], 'Reanimator'), 'Teval Reanimator');
  assert.equal(tailoredName([{ name: 'Frodo, Adventurous Hobbit' }, { name: 'Samwise Gamgee' }]), 'Frodo & Samwise');
  assert.equal(defaultTargets().land, CONFIG.LANDS_RANGE[0] + 1);
});

test('su misura: le regole del bracket tolgono le carte non ammesse', () => {
  const inc = { 'Demonic Tutor': 50, 'Cyclonic Rift': 40, 'Rhystic Study': 30, 'Smothering Tithe': 20, 'Mana Vault': 60, Armageddon: 10, 'Time Warp': 15, 'Temporal Manipulation': 12, Opt: 5 };
  const pool = Object.keys(inc).map((name) => card({ name, oracle_text: /Time Warp|Temporal/.test(name) ? 'Target player takes an extra turn after this one.' : '' }));
  const b3 = bracketPool(pool, 3, (c) => inc[c.name]);
  assert.deepEqual(b3.ok.map((c) => c.name).sort(), ['Cyclonic Rift', 'Demonic Tutor', 'Opt', 'Rhystic Study', 'Time Warp']);
  const why = Object.fromEntries(b3.blocked.map((b) => [b.card.name, b.why]));
  assert.equal(why['Mana Vault'], 'Game Changer di mana veloce');
  assert.equal(why['Smothering Tithe'], 'Game Changer oltre i 3');
  assert.equal(why.Armageddon, 'distruzione di terre');
  assert.equal(why['Temporal Manipulation'], 'turni extra oltre 1');
  assert.equal(bracketPool(pool, 2, (c) => inc[c.name]).ok.filter((c) => GAME_CHANGERS[c.name]).length, 0);
  // il Game Changer del comandante conta nel limite
  assert.equal(bracketPool(pool, 3, (c) => inc[c.name], [card({ name: 'Tergrid, God of Fright' })]).ok.filter((c) => GAME_CHANGERS[c.name]).length, 2);
  const b4 = bracketPool(pool, 4, (c) => inc[c.name]);
  assert.ok(b4.ok.some((c) => c.name === 'Mana Vault') && b4.ok.some((c) => c.name === 'Temporal Manipulation'));
  assert.ok(!b4.ok.some((c) => c.name === 'Armageddon'));
  assert.equal(bracketPool(pool, 5, (c) => inc[c.name]).blocked.length, 0);
});

test('obiettivi: stima dalla pagina quando il mazzo medio non ha tutor (v50)', () => {
  const tutor = (name) => card({ name, type_line: 'Sorcery', oracle_text: 'Search your library for a card, put that card into your graveyard, then shuffle.' });
  const pool = [tutor('Entomb'), tutor('Buried Alive'), tutor('Gifts'), tutor('Entomb'), card({ name: 'Bear', type_line: 'Creature — Bear' })];
  const idx = new Map([['Entomb', { name: 'Entomb', inclusion: 60 }], ['Buried Alive', { name: 'Buried Alive', inclusion: 30 }], ['Gifts', { name: 'Gifts', inclusion: 20 }], ['Bear', { name: 'Bear', inclusion: 90 }]]);
  const est = pageTargets(pool, idx, functionsOf);
  assert.equal(Math.round(est.tutor * 10) / 10, 1.1); // Entomb contata una volta
  const avgT = Object.fromEntries(FILL_KEYS.map((k) => [k, 0]));
  avgT.land = 37; avgT.draw = 8;
  const t = mergeTargets(avgT, { ...est, draw: 3.4, land: 20 });
  assert.equal(t.tutor, 1);
  assert.equal(t.draw, 8); // vale il più alto
  assert.equal(t.land, 37);
});

test('su misura: una carta arrivata due volte occupa un posto solo tra i Game Changer (v49)', () => {
  // le candidate sono le più giocate + il mazzo medio: i Game Changer del mazzo medio arrivano due volte
  const inc = { 'Cyclonic Rift': 52, 'Smothering Tithe': 50, "Teferi's Protection": 47, 'Demonic Tutor': 42, 'Rhystic Study': 41, 'Vampiric Tutor': 32, 'Ancient Tomb': 30, 'Mana Vault': 20, 'Time Warp': 15, 'Temporal Manipulation': 12 };
  const one = Object.keys(inc).map((name) => card({ name, oracle_text: /Time Warp|Temporal/.test(name) ? 'Target player takes an extra turn after this one.' : '' }));
  const pool = [...one, ...one.map((c) => ({ ...c }))];
  const gc = (r) => r.ok.filter((c) => GAME_CHANGERS[c.name]).map((c) => c.name);
  assert.deepEqual(gc(bracketPool(pool, 4, (c) => inc[c.name])), ['Cyclonic Rift', 'Smothering Tithe', "Teferi's Protection", 'Demonic Tutor', 'Rhystic Study', 'Vampiric Tutor']);
  assert.equal(gc(bracketPool(pool, 3, (c) => inc[c.name])).length, 3);
  // mana veloce: Ancient Tomb occupa un posto solo dei 3
  const fast = { 'Ancient Tomb': 60, 'Mana Vault': 55, 'Chrome Mox': 50, 'Mox Diamond': 45 };
  const f1 = Object.keys(fast).map((name) => card({ name }));
  assert.equal(gc(bracketPool([...f1, ...f1], 4, (c) => fast[c.name])).length, 3);
  // turni extra: nel bracket 3 ne resta uno
  assert.deepEqual(bracketPool(pool, 3, (c) => inc[c.name]).ok.filter((c) => /Warp|Temporal/.test(c.name)).map((c) => c.name), ['Time Warp']);
  // nessun doppione tra le carte ammesse
  const ok = bracketPool(pool, 5, (c) => inc[c.name]).ok.map((c) => c.name);
  assert.equal(new Set(ok).size, ok.length);
});

test('su misura: il mazzo nuovo scarta le combo da 2 carte e rifà il piano', async () => {
  const cmd = card({ name: 'Boss', type_line: 'Legendary Creature — Elf', color_identity: ['G'] });
  const forest = card({ name: 'Forest', type_line: 'Basic Land — Forest', color_identity: [] });
  const spells = Array.from({ length: 70 }, (_, i) => card({ name: `Spell ${i}`, type_line: 'Creature — Elf' }));
  const pieceA = card({ name: 'Combo A', type_line: 'Creature — Elf' });
  const pieceB = card({ name: 'Combo B', type_line: 'Creature — Elf' });
  const page = { lists: [{ title: 'x', cards: [...spells, pieceA, pieceB].map((c, i) => ({ name: c.name, inclusion: c === pieceA ? 90 : c === pieceB ? 80 : 50 - i / 2, synergy: 0 })) }] };
  const idx = pIdx(page);
  const targets = { land: 36, rocks: 0, ramp: 0, draw: 0, removal: 0, wipe: 0, tutor: 0, counter: 0 };
  let calls = 0;
  const findCombos = async (deck) => { calls++; return [{ cards: ['Combo A', 'Combo B'], results: ['Infinite mana'], count: 1 }]; };
  const r3 = await buildTailored({ commanders: [cmd], n: 3, targets, pool: [forest, pieceA, pieceB, ...spells], idx, avg: [{ name: 'Forest', qty: 36 }], catsOf: () => [], findCombos });
  const names = r3.deck.cards.map((c) => c.name);
  assert.ok(names.includes('Combo A') && !names.includes('Combo B'), 'esce il pezzo meno giocato');
  assert.equal(r3.deck.cards.reduce((s, c) => s + c.qty, 0), 99);
  assert.deepEqual(r3.blocked.find((b) => b.with)?.with, ['Combo A']);
  assert.equal(r3.report.two.length, 0);
  assert.equal(calls, 2);
  // nel bracket 4 le combo sono ammesse
  const r4 = await buildTailored({ commanders: [cmd], n: 4, targets, pool: [forest, pieceA, pieceB, ...spells], idx, avg: [{ name: 'Forest', qty: 36 }], catsOf: () => [], findCombos });
  assert.equal(r4.report.two.length, 1);
  // Spellbook che non risponde: il mazzo c'è lo stesso, combo non controllate
  const r0 = await buildTailored({ commanders: [cmd], n: 3, targets, pool: [forest, ...spells], idx, avg: [{ name: 'Forest', qty: 36 }], catsOf: () => [], findCombos: async () => { throw new Error('giù'); } });
  assert.equal(r0.checked, false);
  assert.equal(r0.deck.cards.reduce((s, c) => s + c.qty, 0), 99);
});

test('su misura (v54): carte bloccate restano, escluse non entrano, nelle combo esce la carta non bloccata', async () => {
  const cmd = card({ name: 'Boss', type_line: 'Legendary Creature — Elf', color_identity: ['G'] });
  const forest = card({ name: 'Forest', type_line: 'Basic Land — Forest', color_identity: [] });
  const swamp = card({ name: 'Swamp', type_line: 'Basic Land — Swamp', color_identity: [] });
  const dual = card({ name: 'Dual', type_line: 'Land' });
  const spells = Array.from({ length: 70 }, (_, i) => card({ name: `Spell ${i}`, type_line: 'Creature — Elf' }));
  const pieceA = card({ name: 'Combo A', type_line: 'Creature — Elf' });
  const pieceB = card({ name: 'Combo B', type_line: 'Creature — Elf' });
  const page = { lists: [{ title: 'x', cards: [...spells, pieceA, pieceB, dual].map((c, i) => ({ name: c.name, inclusion: c === pieceA ? 90 : c === pieceB ? 80 : 50 - i / 2, synergy: 0 })) }] };
  const idx = pIdx(page);
  const targets = { land: 36, rocks: 0, ramp: 0, draw: 0, removal: 0, wipe: 0, tutor: 0, counter: 0 };
  const findCombos = async () => [{ cards: ['Combo A', 'Combo B'], results: ['Infinite mana'], count: 1 }];
  const pool = [forest, swamp, dual, pieceA, pieceB, ...spells];
  const avg = [{ name: 'Forest', qty: 20 }, { name: 'Swamp', qty: 15 }];
  const last = spells[69];
  const r = await buildTailored({ commanders: [cmd], n: 3, targets, pool, idx, avg, catsOf: () => [], findCombos,
    locked: [pieceB, last, dual], excluded: ['Spell 0'] });
  const names = r.deck.cards.map((c) => c.name);
  assert.ok(names.includes('Combo B') && !names.includes('Combo A'), 'la carta bloccata resta, esce l\'altro pezzo');
  assert.ok(names.includes('Spell 69'), 'la carta bloccata meno giocata resta');
  assert.ok(!names.includes('Spell 0'), 'la carta esclusa non entra');
  assert.equal(r.deck.cards.reduce((s, c) => s + c.qty, 0), 99);
  // con una terra bloccata le base restano quelle del mazzo medio
  assert.equal(r.deck.cards.find((c) => c.name === 'Forest').qty, 20);
  assert.equal(r.deck.cards.find((c) => c.name === 'Swamp').qty, 15);
  assert.equal(names.filter((x) => x === 'Dual').length, 1);
});

test('budget (v55): la carta troppo cara lascia il posto a una simile più economica', async () => {
  const cats = { 'Cara Rimozione': ['removal'], 'Rimozione Media': ['removal'], 'Rimozione Povera': ['removal'], 'Pescata Povera': ['draw'],
    'Roccia Cara': ['rocks'], 'Roccia Povera': ['rocks'] };
  const catsOf = (c) => cats[c.name] || [];
  const forest = card({ name: 'Forest', type_line: 'Basic Land — Forest', eur: '0.10' });
  const caraRim = card({ name: 'Cara Rimozione', eur: '30', cmc: 2, oracle_text: 'Destroy target artifact or enchantment.' });
  const media = card({ name: 'Rimozione Media', eur: '4', cmc: 2, oracle_text: 'Destroy target artifact or enchantment. Draw a card.' });
  const povera = card({ name: 'Rimozione Povera', eur: '0.50', cmc: 5, type_line: 'Sorcery', oracle_text: 'Exile target permanent.' });
  const pescata = card({ name: 'Pescata Povera', eur: '0.20', cmc: 2, oracle_text: 'Draw two cards.' });
  const roccia = card({ name: 'Roccia Cara', type_line: 'Artifact', eur: '50', cmc: 0, oracle_text: '{T}: Add {C}{C}.' });
  const rocciaP = card({ name: 'Roccia Povera', type_line: 'Artifact', eur: '1', cmc: 2, oracle_text: '{T}: Add {C}.' });
  const senza = card({ name: 'Senza Prezzo', eur: null, oracle_text: 'Destroy target artifact.' });
  const idx = pIdx({ lists: [{ title: 'x', cards: [caraRim, media, povera, pescata, roccia, rocciaP, senza].map((c) => ({ name: c.name, inclusion: 40, synergy: 0 })) }] });
  // la sostituta ha la stessa funzione, il testo più simile e costa meno; mai una pescata al posto di una rimozione
  assert.ok(similarity(caraRim, media, catsOf) > similarity(caraRim, povera, catsOf));
  assert.equal(similarity(caraRim, pescata, catsOf), null);
  assert.equal(similarity(caraRim, forest, catsOf), null);
  const pool = [caraRim, media, povera, pescata, roccia, rocciaP, senza, forest];
  const cards = [{ ...caraRim }, { ...roccia }, { ...forest, qty: 10 }];
  // tetto per carta: escono le carte sopra 5 €
  const a = fitBudget({ cards, pool, idx, catsOf, per: 5 });
  assert.deepEqual(a.cards.map((c) => c.name), ['Rimozione Media', 'Roccia Povera', 'Forest']);
  assert.deepEqual(a.swaps.map((x) => [x.out.name, x.in.name]), [['Roccia Cara', 'Roccia Povera'], ['Cara Rimozione', 'Rimozione Media']]);
  // tetto del mazzo: si sostituisce finché si sta nel budget, anche due volte la stessa carta (la partenza resta quella)
  const b = fitBudget({ cards, pool, idx, catsOf, total: 3 });
  assert.deepEqual(b.cards.map((c) => c.name).sort(), ['Forest', 'Rimozione Povera', 'Roccia Povera']);
  assert.ok(b.total <= 3 && b.over === 0);
  assert.equal(b.swaps.find((x) => x.in.name === 'Rimozione Povera').out.name, 'Cara Rimozione');
  // una carta tolta perché cara non torna come sostituta: con la Media nel mazzo e la Cara tolta, al posto della
  // Media va la Povera e non di nuovo la Cara
  const d = fitBudget({ cards: [{ ...media }, { ...caraRim }], pool, idx, catsOf, per: 1 });
  assert.ok(!d.cards.some((x) => x.name === 'Cara Rimozione'));
  // carte bloccate e terre base non si toccano; budget impossibile: over > 0
  const c = fitBudget({ cards, pool, idx, catsOf, total: 3, keep: new Set(['Roccia Cara']) });
  assert.ok(c.cards.some((x) => x.name === 'Roccia Cara') && c.over > 0);
  // v63: una carta con più copie cede una copia alla volta, così il numero di carte resta lo stesso
  const multi = fitBudget({ cards: [{ ...caraRim, qty: 3 }, { ...forest, qty: 10 }], pool, idx, catsOf, total: 40 });
  assert.equal(multi.cards.reduce((n, x) => n + x.qty, 0), 13);
  assert.equal(multi.cards.find((x) => x.name === 'Cara Rimozione').qty, 1);
  assert.ok(multi.total <= 40);
  // nel Nuovo mazzo su misura
  const cmd = card({ name: 'Boss', type_line: 'Legendary Creature — Elf', color_identity: ['G'] });
  const targets = { land: 10, rocks: 1, ramp: 0, draw: 0, removal: 1, wipe: 0, tutor: 0, counter: 0 };
  const r = await buildTailored({ commanders: [cmd], n: 3, targets, pool, idx, avg: [{ name: 'Forest', qty: 10 }], catsOf, size: 12, budget: { total: 0, per: 5 } });
  assert.ok(r.budget && r.deck.cards.every((x) => +x.eur <= 5 || x.eur == null), r.deck.cards.map((x) => x.name + x.eur).join());
});

test('per scendere di bracket (v48, Controlli dalla v61): le carte che il bracket non ammette', () => {
  const cmd = card({ name: 'Boss', type_line: 'Legendary Creature — Elf', color_identity: ['G'] });
  const forest = card({ name: 'Forest', type_line: 'Basic Land — Forest', color_identity: [] });
  const mine = Array.from({ length: 40 }, (_, i) => ({ ...card({ name: `Mine ${i}`, type_line: 'Creature — Elf' }), qty: 1 }));
  const terror = { ...card({ name: 'Terror', type_line: 'Creature — Dragon' }), qty: 1 };
  const p1 = { ...card({ name: 'Piece 1', type_line: 'Creature — Elf' }), qty: 1 };
  const p2 = { ...card({ name: 'Piece 2', type_line: 'Creature — Elf' }), qty: 1 };
  const ring = { ...card({ name: 'The One Ring', type_line: 'Legendary Artifact' }), qty: 1 };
  const deck = { commanders: [cmd], cards: [...mine, terror, p1, p2, ring, { ...forest, qty: 30 }], maybe: [] };
  // Terror è in 2 combo da 2 carte (con Piece 1 e con Piece 2): esce solo lui
  const combos = [{ cards: ['Terror', 'Piece 1'], results: ['Infinite damage'], count: 5 }, { cards: ['Terror', 'Piece 2'], results: ['Infinite damage'], count: 3 }];
  const o3 = bracketOut(deck, 3, combos);
  assert.deepEqual(o3.out.map((o) => o.card.name), ['Terror']);
  assert.deepEqual(o3.out[0].with, [['Piece 1'], ['Piece 2']]);
  // bracket 1: esce anche il Game Changer; bracket 4: niente
  assert.deepEqual(bracketOut(deck, 1, combos).out.map((o) => [o.card.name, o.why]), [['Terror', 'combo da 2 carte'], ['The One Ring', 'Game Changer']]);
  assert.equal(bracketOut(deck, 4, combos).out.length, 0);
  // senza combo note (non ancora arrivate) si controllano solo le carte
  assert.deepEqual(bracketOut(deck, 3, null).out, []);

  // bracket 5 → 4: esce la distruzione di terre di massa, le combo restano
  const moon = { ...card({ name: 'Blood Moon', type_line: 'Enchantment' }), qty: 1 };
  const d5 = { ...deck, cards: [...deck.cards, moon] };
  assert.deepEqual(bracketOut(d5, 4, combos).out.map((o) => [o.card.name, o.why]), [['Blood Moon', 'distruzione di terre']]);
});

test('base di mana sui colori: fetch land e terre base divise sui simboli (v56)', async () => {
  const { fetchColors, sourceColors, splitBasics } = await import('../js/rules.js');
  const { colorBasics } = await import('../js/sumisura.js');
  const land = (name, produced_mana, oracle_text = '', type_line = 'Land') => card({ name, type_line, produced_mana, oracle_text });
  const ids = ['U', 'B', 'G'];
  const delta = land('Polluted Delta', [], '{T}, Pay 1 life, Sacrifice Polluted Delta: Search your library for an Island or Swamp card, put it onto the battlefield, then shuffle.');
  const wilds = land('Evolving Wilds', [], '{T}, Sacrifice Evolving Wilds: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.');
  const fore = land('Foreboding Landscape', ['C'], '{T}: Add {C}.\n{1}, {T}, Sacrifice Foreboding Landscape: Search your library for a basic Swamp, Forest, or Island card, put it onto the battlefield tapped, then shuffle.');
  assert.deepEqual(fetchColors(delta, ids), ['U', 'B']);
  assert.deepEqual(fetchColors(wilds, ids), ['U', 'B', 'G']);
  assert.deepEqual(fetchColors(fore, ids), ['U', 'B', 'G']);
  assert.deepEqual(fetchColors(card({ name: 'Cultivate', type_line: 'Sorcery', oracle_text: 'Search your library for up to two basic land cards' }), ids), [], 'solo le terre');
  assert.deepEqual(fetchColors(land('Maze\'s End', ['C'], 'Search your library for a Gate card'), ids), []);
  assert.deepEqual(sourceColors(land('Watery Grave', ['U', 'B']), ids), { colors: ['U', 'B'], fetched: [] });
  assert.deepEqual(sourceColors(delta, ids).fetched, ['U', 'B']);

  // Stats: le fetch contano come fonti
  const cmd = card({ name: 'Teval', type_line: 'Legendary Creature', mana_cost: '{1}{B}{G}{U}', color_identity: ['B', 'G', 'U'] });
  const basic = (name, qty, c) => ({ ...land(name, [c], '', `Basic Land — ${name}`), qty });
  const spells = [
    card({ name: 'G1', mana_cost: '{G}{G}', qty: 10 }), card({ name: 'B1', mana_cost: '{B}', qty: 5 }), card({ name: 'U1', mana_cost: '{U}', qty: 1 }),
  ];
  const deck = { commanders: [cmd], cards: [...spells, delta, land('Watery Grave', ['U', 'B']), basic('Island', 4, 'U'), basic('Swamp', 4, 'B'), basic('Forest', 4, 'G')], maybe: [] };
  const mb = manaBase(deck);
  const u = mb.find((m) => m.color === 'U');
  assert.equal(u.landSources, 6); // Island 4 + Delta + Watery Grave
  assert.equal(u.landFetch, 1);

  // divisione delle 12 terre base: il verde (20 + 1 simboli) prende quasi tutto, nessun minimo per colore
  const M = splitBasics(deck);
  assert.equal(M.ids.join(''), 'UBG');
  assert.deepEqual(M.old, { U: 4, B: 4, G: 4 });
  assert.equal(M.now.U + M.now.B + M.now.G, 12);
  assert.equal(M.now.U, 0);
  assert.ok(M.now.G > M.now.B);
  assert.deepEqual(M.nonBasic, { U: 2, B: 2, G: 0 });
  assert.deepEqual(M.fetch, { U: 1, B: 1, G: 0 });
  // senza la carta della base di un colore, quel colore non ne riceve
  assert.equal(splitBasics(deck, (k) => k !== 'G').now.G, 0);

  // colorBasics: stesse quantità totali, carte e piano aggiornati, motivo 'basic'
  const plan = { add: deck.cards.map((c) => ({ card: c, qty: c.qty, why: /Basic/.test(c.type_line) ? 'basic' : 'pop' })) };
  const r = colorBasics(deck, plan, []);
  const n = (list, name) => list.filter((c) => (c.card || c).name === name).reduce((s, c) => s + c.qty, 0);
  assert.equal(n(r.deck.cards, 'Forest'), M.now.G);
  assert.equal(n(r.deck.cards, 'Island'), 0);
  assert.equal(n(r.plan.add, 'Forest'), M.now.G);
  assert.equal(r.deck.cards.reduce((s, c) => s + c.qty, 0), deck.cards.reduce((s, c) => s + c.qty, 0));
  assert.ok(r.plan.add.filter((a) => a.card.name === 'Forest').every((a) => a.why === 'basic'));
});

test('combo per chiudere: combo che vincono e proposte ammesse dal bracket (v57)', async () => {
  const { winResult, isWinCombo, closingCombos, comboKey } = await import('../js/sumisura.js');
  assert.ok(winResult('Win the game'));
  assert.ok(winResult('Target opponent loses the game'));
  assert.ok(winResult('Infinite lifeloss'));
  assert.ok(winResult('Near-infinite damage'));
  assert.ok(winResult('Infinite mill'));
  assert.ok(!winResult('Infinite self-mill'));
  assert.ok(!winResult('Near-infinite damage to creatures'));
  assert.ok(!winResult('Prevent all damage that would be dealt to you'));
  assert.ok(!winResult('Infinite colored mana'));
  assert.ok(!isWinCombo({ results: ['Infinite death triggers', 'Infinite creature ETB'] }));
  assert.equal(comboKey({ cards: ['B', 'A'] }), 'A|B');

  const cmd = card({ name: 'Sauron, the Dark Lord', type_line: 'Legendary Creature' });
  const cards = {
    'Thassa\'s Oracle': card({ name: 'Thassa\'s Oracle' }), 'Demonic Consultation': card({ name: 'Demonic Consultation' }),
    'Sheoldred, the Apocalypse': card({ name: 'Sheoldred, the Apocalypse' }), 'Peer into the Abyss': card({ name: 'Peer into the Abyss' }),
    'Blood Moon': card({ name: 'Blood Moon' }), 'Zur': card({ name: 'Zur' }), 'Mana Crypt': card({ name: 'Mana Crypt', legal: 'banned' }),
  };
  const pct = { 'Thassa\'s Oracle': 12, 'Demonic Consultation': 7, 'Sheoldred, the Apocalypse': 39, 'Peer into the Abyss': 9, 'Blood Moon': 30, 'Zur': 50, 'Mana Crypt': 60 };
  const combos = [
    { cards: ['Demonic Consultation', 'Thassa\'s Oracle'], results: ['Win the game'], count: 155680 },
    { cards: ['Sheoldred, the Apocalypse', 'Peer into the Abyss'], results: ['Target opponent loses the game'], count: 55089 },
    { cards: ['Blood Moon', 'Zur'], results: ['Infinite damage'], count: 10 },
    { cards: ['Mana Crypt', 'Zur'], results: ['Win the game'], count: 10 },
    { cards: ['Zur', 'Sauron, the Dark Lord'], results: ['Infinite colored mana'], count: 10 },
    { cards: ['Unknown Card', 'Zur'], results: ['Win the game'], count: 10 },
  ];
  const opts = { commanders: [cmd], cardOf: (n) => cards[n] || null, inc: (c) => pct[c.name] ?? 0 };
  const b4 = closingCombos(combos, { ...opts, n: 4 });
  // Blood Moon è distruzione di terre (non nel 4), Mana Crypt bandita, Unknown non trovata, mana infinito non vince
  assert.deepEqual(b4.map((c) => [c.cards[0], c.inc, c.gc]), [['Sheoldred, the Apocalypse', 9, 0], ['Demonic Consultation', 7, 2]]);
  const b5 = closingCombos(combos, { ...opts, n: 5 });
  assert.equal(b5[0].cards[0], 'Blood Moon', 'nel 5 la distruzione di terre è ammessa');
  assert.equal(closingCombos(combos, { ...opts, n: 4, max: 1 }).length, 1);
  assert.equal(closingCombos(combos, { ...opts, n: 4, minPct: 8 }).length, 1);
});

test('velocità confrontata coi mazzi del bracket (v58: comune a Controlli e su misura)', () => {
  // medie B3 15%, B4 31%, B5 42%: "in linea" nel 4 da 23% a 36,5%, nel 5 da 36,5% a 47,5%
  assert.match(speedCmp(9, 4), /più lento .* bracket 4/);
  assert.match(speedCmp(31, 4), /in linea .* bracket 4/);
  assert.match(speedCmp(36, 4), /in linea/);
  assert.match(speedCmp(40, 4), /più veloce/);
  assert.match(speedCmp(30, 5), /più lento .* bracket 5/);
  assert.match(speedCmp(47, 5), /in linea/);
  assert.match(speedCmp(60, 5), /più veloce/);
  // la velocità entra nel bracket dell'app: 25% entro il turno 6 → almeno 4
  const deck = { commanders: [], cards: [] };
  const fast = { cmdTurn: 4, comboBy: [0, 0, 0, 0, 0, 0, 0.3] };
  assert.equal(bracketReport(deck, [], fast).app, 4);
  assert.equal(bracketReport(deck, [], { ...fast, comboBy: [0, 0, 0, 0, 0, 0, 0.1] }).app, 1);
});

test('coppie partner dalla ricerca del su misura (v59)', () => {
  const c = (name, type, text, ci) => ({ name, type_line: type, oracle_text: text, color_identity: ci });
  const tymna = c('Tymna the Weaver', 'Legendary Creature — Human Cleric', 'Lifelink\nPartner (You can have two commanders if both have partner.)', ['W', 'B']);
  const pir = c('Pir, Imaginative Rascal', 'Legendary Creature — Human', 'Partner with Toothy, Imaginary Friend (When this creature enters…)', ['G']);
  const wilson = c('Wilson, Refined Grizzly', 'Legendary Creature — Bear Warrior', 'Choose a Background (You can have a Background as a second commander.)', ['G']);
  const giants = c('Raised by Giants', 'Legendary Enchantment — Background', 'Commander creatures you own have base power and toughness 10/10.', ['G']);
  const atraxa = c("Atraxa, Praetors' Voice", 'Legendary Creature — Phyrexian Angel Horror', 'Flying, vigilance, deathtouch, lifelink\nAt the beginning of your end step, proliferate.', ['W', 'U', 'B', 'G']);
  assert.equal(partnerKind(tymna).kind, 'partner');
  assert.deepEqual(partnerKind(pir), { kind: 'with', label: 'Partner with Toothy, Imaginary Friend', name: 'Toothy, Imaginary Friend' });
  assert.equal(partnerKind(wilson).kind, 'background');
  assert.equal(partnerKind(giants), null, 'i Background non si cercano da soli');
  assert.equal(partnerKind(atraxa), null);
  // ricerca coi colori: esattamente quei colori, o meno se può avere un secondo comandante
  assert.match(pairColorQuery(['W', 'U', 'B', 'R']), /^\(id=wubr or \(id<wubr \(o:partner or .*\)\)\)$/);
  assert.equal(pairColorQuery(['G']), 'id=g');
  assert.equal(pairColorQuery(['C']), 'id=c');
  assert.equal(pairColorQuery([]), '');
  const kraum = c("Kraum, Ludevic's Opus", 'Legendary Creature — Zombie Horror', 'Flying, haste\nPartner', ['U', 'R']);
  assert.ok(fitsColors([tymna, kraum], ['W', 'U', 'B', 'R']));
  assert.ok(!fitsColors([tymna], ['W', 'U', 'B', 'R']));
  assert.ok(fitsColors([tymna], []));
  assert.ok(!fitsColors([tymna], ['C']));
});

test('mana veloce scelto nel su misura (v60)', () => {
  const C = (name, extra = {}) => ({ name, type_line: 'Artifact', ...extra });
  const inc = { 'Ancient Tomb': 43, 'Mana Vault': 24, 'Chrome Mox': 16, 'Mox Diamond': 8, 'Fierce Guardianship': 45, 'Demonic Tutor': 52, 'Rhystic Study': 54, 'Sol Ring': 90 };
  const I = (c) => inc[c.name] ?? 0;
  assert.equal(fastMax(4), 3);
  assert.equal(fastMax(5), 3);
  assert.equal(fastMax(3), 0);
  const pool = [C('Sol Ring'), C('Mox Diamond'), C('Ancient Tomb', { type_line: 'Land' }), C('Mana Vault'), C('Mana Vault'), C('Chrome Mox'), C('Mana Crypt', { legal: 'banned' })];
  const list = fastList(pool, I);
  assert.deepEqual(list.map((c) => c.name), ['Ancient Tomb', 'Mana Vault', 'Chrome Mox', 'Mox Diamond']);
  // di partenza Chrome Mox: resta per prima, poi le più giocate
  const ch = fastChoice(list, new Set(['Chrome Mox']), 2);
  assert.deepEqual(ch.pick.map((c) => c.name), ['Chrome Mox', 'Ancient Tomb']);
  assert.deepEqual(ch.drop, ['Mana Vault', 'Mox Diamond']);
  assert.deepEqual(fastChoice(list, new Set(['Chrome Mox']), 0).pick, []);
  // fanno posto i Game Changer meno giocati, solo quanti servono per il limite
  const gcs = ['Fierce Guardianship', 'Demonic Tutor', 'Rhystic Study', 'Cyclonic Rift', 'Orcish Bowmasters', 'The One Ring'].map((n) => C(n));
  Object.assign(inc, { 'Cyclonic Rift': 57, 'Orcish Bowmasters': 87, 'The One Ring': 86 });
  assert.deepEqual(gcMakeRoom(gcs, 2, 4, I).map((c) => c.name), ['Fierce Guardianship', 'Demonic Tutor']);
  assert.deepEqual(gcMakeRoom(gcs.slice(0, 3), 2, 4, I), []);
  assert.deepEqual(gcMakeRoom(gcs.slice(0, 4), 2, 4, I, 1).map((c) => c.name), ['Fierce Guardianship']);
  assert.deepEqual(gcMakeRoom(gcs, 3, 5, I), []);
});

test('link Cardmarket senza i parametri di Scryfall (v64)', () => {
  assert.equal(cardmarketLink('https://www.cardmarket.com/en/Magic/Products?idProduct=703459&referrer=scryfall&utm_campaign=card_prices&utm_medium=text&utm_source=scryfall'),
    'https://www.cardmarket.com/it/Magic/Products?idProduct=703459');
  assert.equal(cardmarketLink('https://www.cardmarket.com/en/Magic/Products/Search?searchString=Sol'), 'https://www.cardmarket.com/en/Magic/Products/Search?searchString=Sol');
  assert.equal(cardmarketLink('https://example.com/?idProduct=1'), 'https://example.com/?idProduct=1');
  assert.equal(cardmarketLink(null), null);
});

test('ricerche recenti: togli una ricerca (v71)', () => {
  assert.deepEqual(dropRecent(['Sol Ring', 'dragon', 'Fatal Push'], ' Dragon '), ['Sol Ring', 'Fatal Push']);
  assert.deepEqual(dropRecent(['a'], 'b'), ['a']);
  assert.deepEqual(dropRecent(undefined, 'a'), []);
});

test('pannello Aggiungi a un mazzo: stato e ordine dei mazzi (v71)', () => {
  const red = { name: 'Goldspan Dragon', color_identity: ['R'], type_line: 'Creature — Dragon' };
  const mk = (id, ci, t, extra = {}) => ({ id, commanders: ci ? [{ name: `C${id}`, color_identity: ci }] : [], cards: [], maybe: [], updatedAt: t, ...extra });
  const decks = [
    mk('vec', ['R'], 1),
    mk('new', ['R', 'G'], 5, { maybe: [{ name: 'Goldspan Dragon' }] }),
    mk('uw', ['W', 'U'], 9),
    mk('has', ['B', 'R'], 3, { cards: [{ name: 'Goldspan Dragon', qty: 1 }] }),
    mk('vuoto', null, 2),
  ];
  const r = deckChoices(decks, red);
  assert.deepEqual(r.map((x) => x.deck.id), ['new', 'has', 'vuoto', 'vec', 'uw']);
  assert.deepEqual(r.map((x) => x.state), ['maybe', 'has', 'free', 'free', 'free']);
  assert.deepEqual(r.map((x) => x.fits), [true, true, true, true, false]);
  const bas = { name: 'Mountain', color_identity: ['R'], type_line: 'Basic Land — Mountain' };
  assert.equal(deckChoices([mk('m', ['R'], 1, { cards: [{ name: 'Mountain', qty: 8 }] })], bas)[0].state, 'more');
  assert.equal(deckChoices([mk('c', ['R'], 1)], { name: 'Cc', color_identity: ['R'] })[0].state, 'cmd');
});

test('memoria piena: svuota le cache e salva i mazzi, altrimenti avvisa (v76)', () => {
  const prev = globalThis.localStorage;
  const data = new Map();
  let quota = 6000;
  const used = () => [...data].reduce((n, [k, v]) => n + k.length + v.length, 0);
  globalThis.localStorage = {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => {
      const old = data.get(k);
      data.set(k, String(v));
      if (used() > quota) { if (old === undefined) data.delete(k); else data.set(k, old); throw new Error('QuotaExceededError'); }
    },
    removeItem: (k) => data.delete(k),
  };
  try {
    let warned = 0;
    store.setSaveFail(() => { warned += 1; });
    store.setEdhrec('pagina-grande', 'x'.repeat(4000));
    assert.ok(store.getEdhrec('pagina-grande'));
    const d = store.createDeck('Memoria');
    d.cards = [{ name: 'Sol Ring', note: 'y'.repeat(2500) }];
    assert.equal(store.touch(d), true);
    assert.equal(store.getEdhrec('pagina-grande'), null);
    assert.equal(JSON.parse(data.get('cb.decks')).find((x) => x.id === d.id).cards.length, 1);
    assert.equal(warned, 0);
    quota = 3000;
    d.cards.push({ name: 'Arcane Signet', note: 'z'.repeat(2500) });
    assert.equal(store.touch(d), false);
    assert.equal(warned, 1);
    store.deleteDeck(d.id);
  } finally {
    store.setSaveFail(() => {});
    globalThis.localStorage = prev;
  }
});

test('import ed export delle foil e di Forse (v79)', () => {
  const p = parseList('Commander\n1 Etali, Primal Conqueror (MOM) 137 *F*\n\nDeck\n1 Sol Ring (C21) 263 *F*\n1 Arcane Signet\n1x Brainstorm (sta) 13 *E* [Draw]\n\nMaybeboard\n1 Opt *F*');
  assert.equal(p.commanders[0].foil, true);
  assert.deepEqual(p.cards[0], { qty: 1, name: 'Sol Ring', foil: true, set: 'c21', cn: '263' });
  assert.equal(p.cards[1].foil, undefined);
  assert.equal(p.cards[2].foil, true);
  assert.equal(p.cards[2].name, 'Brainstorm');
  assert.equal(p.maybe[0].foil, true);
  const deck = { commanders: [], cards: [{ ...card({ name: 'Sol Ring' }), qty: 1, foil: true }], maybe: [{ ...card({ name: 'Opt' }), qty: 1 }] };
  assert.equal(parseList(exportList(deck)).cards[0].foil, true);
  assert.equal(parseList(exportList(deck)).maybe.length, 1);
  assert.equal(parseList(exportList(deck, { withMaybe: false })).maybe.length, 0);
});
