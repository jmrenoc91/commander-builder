// Bracket di Commander (v34, dal bozzetto in bozzetti/bracket/). Logica pura, testabile con Node.
// Regole: versione beta di Wizards (bracket 1–5, "salvo accordi al tavolo").
// - 1 Exhibition e 2 Battlecruiser: niente Game Changer, 0–1 turni extra, niente combo di due carte, niente
//   distruzione di massa delle terre (1 e 2 non si distinguono con le regole: l'app dice "1–2");
// - 3 Clash: fino a 3 Game Changer, nessuno di mana veloce; 0–1 turni extra; niente combo di due carte né distruzione di terre;
// - 4 High-Power: fino a 6 Game Changer, al massimo 3 di mana veloce; niente distruzione di terre;
// - 5 Unlimited: nessuna restrizione.
// La velocità (simulazione in solitario sulle carte del mazzo, combo da EDHREC) può portare al massimo al 4.
import { CONFIG } from './config.js';

export const BRACKETS = [
  null,
  { n: 1, name: 'Exhibition', it: 'Mazzi a tema, per giocare senza pensare a vincere', rules: 'Niente Game Changer, combo da 2 carte e distruzione di terre' },
  { n: 2, name: 'Battlecruiser', it: 'Partite casual, come i mazzi precostruiti', rules: "Stesse regole del bracket 1, cambia l'intento" },
  { n: 3, name: 'Clash', it: 'Mazzi potenziati: sinergie forti, pochi Game Changer', rules: 'Fino a 3 Game Changer, niente mana veloce né combo da 2 carte' },
  { n: 4, name: 'High-Power', it: 'Mazzi potenti: combo libere, fino a 6 Game Changer', rules: 'Fino a 6 Game Changer (3 di mana veloce), niente distruzione di terre' },
  { n: 5, name: 'Unlimited', it: 'Nessuna restrizione: il livello cEDH', rules: 'Tutto ammesso' },
];

// Game Changer: lista ufficiale Wizards (uguale a is:gamechanger di Scryfall), per categoria.
export const GC_CATS = { fast: 'Mana veloce', tutor: 'Tutor', disrupt: 'Disturbo', value: 'Vantaggio di risorse', combo: 'Pezzo di combo' };
const GC_LIST = {
  disrupt: ['Aura Shards', 'Braids, Cabal Minion', 'Cyclonic Rift', 'Drannith Magistrate', 'Farewell', 'Fierce Guardianship', 'Force of Will',
    'Glacial Chasm', 'Grand Arbiter Augustin IV', 'Humility', 'Narset, Parter of Veils', 'Notion Thief', 'Opposition Agent', 'Orcish Bowmasters',
    "Teferi's Protection", 'Tergrid, God of Fright', 'The Tabernacle at Pendrell Vale'],
  tutor: ['Crop Rotation', 'Demonic Consultation', 'Demonic Tutor', 'Enlightened Tutor', 'Entomb', 'Gamble', 'Gifts Ungiven', 'Imperial Seal',
    'Intuition', 'Mystical Tutor', 'Natural Order', 'Survival of the Fittest', 'Tainted Pact', 'Vampiric Tutor', 'Worldly Tutor'],
  value: ["Bolas's Citadel", 'Field of the Dead', 'Griselbrand', "Jeska's Will", 'Mana Drain', 'Necropotence', 'Rhystic Study', 'Seedborn Muse',
    'Smothering Tithe', 'Sylvan Primordial', 'The One Ring'],
  fast: ['Ancient Tomb', 'Chrome Mox', "Gaea's Cradle", 'Gemstone Caverns', 'Grim Monolith', "Lion's Eye Diamond", 'Mana Vault',
    "Mishra's Workshop", 'Mox Amber', 'Mox Diamond', 'Mox Opal', "Serra's Sanctum"],
  combo: ['Ad Nauseam', 'Displacer Kitten', "Thassa's Oracle", 'Underworld Breach'],
};
export const GAME_CHANGERS = Object.fromEntries(Object.entries(GC_LIST).flatMap(([k, names]) => names.map((n) => [n, k])));

// Distruzione di massa delle terre: etichetta Scryfall otag:mass-land-denial (Blood Moon, Back to Basics,
// Winter Orb e simili contano, come per Wizards).
export const MASS_LAND_DENIAL = new Set(['Acid Rain', 'Ajani Vengeant', 'Apocalypse', 'Armageddon', 'Avalanche', 'Back to Basics', 'Balance',
  'Balancing Act', 'Bearer of the Heavens', 'Bend or Break', 'Blood Moon', 'Boil', 'Boiling Seas', 'Boom', 'Break the Ice', 'Burning of Xinye',
  'Burning Sands', 'Cataclysm', 'Catastrophe', 'Chaos Moon', 'Choke', 'Cleansing', 'Contamination', 'Conversion', 'Curse of Marit Lage',
  'Curse of the Cabal', 'Death Cloud', 'Decree of Annihilation', 'Desolation', 'Desolation Angel', 'Destructive Flow', 'Devastating Dreams',
  'Devastation', 'Dimensional Breach', 'Dovin Baan', 'Drought', 'Earthlink', 'Epicenter', 'Equipoise', 'Fall of the Thran', 'Flashfires',
  'Gideon, Champion of Justice', 'Gilt-Leaf Archdruid', 'Glaciers', 'Global Ruin', 'Harbinger of the Seas', 'Hokori, Dust Drinker',
  'Illusionary Terrain', 'Impending Disaster', 'Infernal Darkness', 'Jokulhaups', 'Keldon Firebombers', 'Land Equilibrium',
  'Liliana, Dreadhorde General', 'Liliana of the Veil', 'Limited Resources', 'Magus of the Balance', 'Magus of the Moon', 'Mana Breach',
  'Mana Vortex', 'Mist of Stagnation', 'Myojin of Infinite Rage', 'Naked Singularity', "Nature's Wrath", 'Number Crunch', 'Obliterate',
  'Omen of Fire', 'Once More with Feeling', 'Overburden', 'Pox Plague', 'Price of Glory', 'Quicksilver Fountain', 'Raiding Party',
  'Ravages of War', "Razia's Purification", 'Razing Snidd', 'Reality Twist', 'Realm Razer', 'Restore Balance', 'Rising Waters',
  'Ritual of Subdual', 'Ruination', 'Rumbling Crescendo', 'Shivan Harvest', 'Soulscour', 'Stasis', 'Static Orb', 'Stench of Evil',
  'Stoneshaker Shaman', 'Storm Cauldron', 'Strategy, Schmategy', 'Sunder', 'Tainted Aether', 'Tectonic Break', 'Temporal Distortion',
  "Thieves' Auction", 'Thoughts of Ruin', "Tsabo's Web", 'Tsunami', 'Upheaval', 'Volcanic Awakening', 'Wake of Destruction', 'Whims of the Fates',
  'Wildfire', 'Winter Moon', 'Winter Orb', 'Worldfire', 'Worldpurge', 'Worldslayer', 'Zhao, the Moon Slayer']);

export const front = (name) => String(name || '').split(' // ')[0];
export const gameChanger = (c) => GAME_CHANGERS[front(c.name)] || null;
export const isMassLandDenial = (c) => MASS_LAND_DENIAL.has(front(c.name));
// Turni extra dal testo, escluse le carte che li vietano (Stranglehold).
export const givesExtraTurn = (c) => /takes? an extra turn/i.test(c.oracle_text || '') && !/can't take extra turns/i.test(c.oracle_text || '');

// ---------- combo (EDHREC, /pages/combos/<slug>.json) ----------
// container.json_dict.cardlists[]: cardviews[].name = pezzi, combo.results = cosa fa, combo.count = mazzi.
export function parseCombos(json) {
  return (json?.container?.json_dict?.cardlists || [])
    .map((x) => ({ cards: (x.cardviews || []).map((v) => front(v.name)).filter(Boolean), results: x.combo?.results || [], count: x.combo?.count || 0 }))
    .filter((c) => c.cards.length >= 2);
}
// Combo da Commander Spellbook (v37, /find-my-combos attraverso il ponte): results.included = combo con tutti i pezzi
// nel mazzo; uses[].card.name = pezzi, produces[].feature.name = cosa fa (stesse frasi di EDHREC), popularity = mazzi,
// manaNeeded = mana per farla partire. Dalle più giocate.
// v40 (sezione Combo del Mazzo): anche come funziona. how = passaggi (description, in inglese), pre = cosa serve
// (easy/notablePrerequisites e requires), zones = dove deve stare ogni pezzo (B campo, H mano, G cimitero…).
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
const sbCombo = (x) => ({
  cards: (x.uses || []).map((u) => front(u.card?.name)).filter(Boolean),
  results: (x.produces || []).map((p) => p.feature?.name).filter(Boolean),
  count: x.popularity || 0, mana: x.manaNeeded || '',
  how: lines(x.description), pre: [...lines(x.easyPrerequisites), ...lines(x.notablePrerequisites), ...(x.requires || []).map((r) => r.template?.name).filter(Boolean)],
  zones: (x.uses || []).map((u) => u.zoneLocations || []),
  // immagini dei pezzi (servono per quelli che non sono nel mazzo)
  imgs: (x.uses || []).map((u) => u.card?.imageUriFrontNormal || ''), arts: (x.uses || []).map((u) => u.card?.imageUriFrontArtCrop || ''),
});
const sbList = (arr) => (arr || []).map(sbCombo).filter((c) => c.cards.length >= 2).sort((a, b) => b.count - a.count);
export function parseSpellbook(json) {
  return sbList(json?.results?.included);
}
// Combo a cui manca un pezzo, nei colori del mazzo (almostIncluded): missing = pezzi che non sono nel mazzo.
export function parseSpellbookAlmost(json, deck) {
  const names = new Set([...deck.commanders, ...deck.cards].map((c) => front(c.name)));
  return sbList(json?.results?.almostIncluded).map((c) => ({ ...c, missing: c.cards.filter((n) => !names.has(n)) }))
    .filter((c) => c.missing.length === 1);
}
// Dove deve stare un pezzo per far partire la combo.
export const ZONES = { B: 'in campo', H: 'in mano', G: 'nel cimitero', L: 'nel grimorio', E: 'in esilio', C: 'nella zona di comando' };
// Solo le combo con tutti i pezzi nel mazzo (comandanti compresi).
export function deckCombos(deck, combos) {
  const names = new Set([...deck.commanders, ...deck.cards].map((c) => front(c.name)));
  return (combos || []).filter((c) => c.cards.every((n) => names.has(n)));
}
// Cosa fa la combo, in italiano: le prime 3 voci riconosciute (in ordine di importanza), altrimenti la prima in inglese.
const RESULTS = [
  [/^Win the game|loses the game|^Each opponent loses the game/i, 'vinci la partita'],
  [/^Infinite damage|^Near-infinite damage/i, 'danni infiniti'],
  [/^Infinite lifeloss|^Infinite life loss/i, 'perdita di vita infinita'],
  [/^Infinite (combat|extra) (phases|turns)/i, 'turni o combattimenti infiniti'],
  [/^Lock$|^Soft lock|^Hard lock/i, 'blocca gli avversari'],
  [/^Infinite mill|^Mill each opponent|^Exile (each opponent's|opponents') librar/i, 'macina gli avversari'],
  [/^Infinite creature tokens with haste/i, 'pedine infinite con rapidità'],
  [/^(Near-)?infinite .*tokens?$/i, 'pedine infinite'],
  [/^Infinite card draw$|^Near-infinite card draw$/i, 'pescate infinite'],
  [/^Infinite draw triggers for all players|^Infinite looting for all players|^Infinite card draw for all players/i, 'pescate infinite per tutti'],
  [/^(Near-)?infinite (red|white|blue|black|green|colored|colorless) mana/i, (m) => `mana ${{ red: 'rosso', white: 'bianco', blue: 'blu', black: 'nero', green: 'verde', colored: 'colorato', colorless: 'incolore' }[m[2].toLowerCase()]} infinito`],
  [/^(Near-)?infinite mana$/i, 'mana infinito'],
  [/^Infinite (lifegain|life gain)$/i, 'vita infinita'],
  [/^Infinite magecraft|^Near-infinite magecraft/i, "magie copiate all'infinito"],
  [/^Tap all creatures opponents control/i, 'tappa le creature avversarie'],
  [/^Infinite untap/i, 'stappa all\'infinito'],
  [/^Infinite (\+1\/\+1 counters|power)/i, 'forza infinita'],
  // le meno interessanti per ultime
  [/^Infinite (ETB|creature ETB)/i, 'entrate in campo infinite'],
  [/^Infinite storm count|^Near-infinite storm count/i, 'tempesta infinita'],
  [/^Infinite (sacrifice|death)/i, 'sacrifici infiniti'],
];
// Tutto quello che fa la combo, in italiano dove il dizionario lo riconosce (il resto in inglese, alla fine).
export function comboResults(results) {
  const it = [], en = [];
  for (const r of results || []) {
    const hit = RESULTS.find(([re]) => re.test(r));
    const s = hit ? (typeof hit[1] === 'function' ? hit[1](r.match(hit[0])) : hit[1]) : null;
    if (s) { if (!it.includes(s)) it.push(s); } else en.push(r);
  }
  return [...it.map((s) => s[0].toUpperCase() + s.slice(1)), ...en];
}
export function comboText(results) {
  const out = [];
  for (const [re, t] of RESULTS) {
    const r = (results || []).find((x) => re.test(x));
    if (!r) continue;
    const s = typeof t === 'function' ? t(r.match(re)) : t;
    if (!out.includes(s)) out.push(s);
    if (out.length === 3) break;
  }
  const s = out.join(', ') || (results || [])[0] || '';
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

// ---------- modello del mana (dal prototipo in bozzetti/bracket/calibrazione/mana.mjs) ----------
// kind: land | rock (subito) | dork (creatura, dal turno dopo) | ritual (solo quel turno) | fetchland (magia che mette terre)
//       | extraLand | reducer | treasure | none
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, X: 1 };
const FIXED = {
  "Gaea's Cradle": { kind: 'land', n: 2 }, "Serra's Sanctum": { kind: 'land', n: 2 }, 'Ancient Tomb': { kind: 'land', n: 2 },
  'Nykthos, Shrine to Nyx': { kind: 'land', n: 1 }, 'Cabal Coffers': { kind: 'land', n: 1 }, "Urza's Saga": { kind: 'land', n: 1 },
  'Mana Vault': { kind: 'rock', n: 3, once: true }, 'Grim Monolith': { kind: 'rock', n: 3, once: true },
  "Lion's Eye Diamond": { kind: 'ritual', n: 3 }, 'Jeweled Lotus': { kind: 'ritual', n: 3 }, 'Lotus Petal': { kind: 'ritual', n: 1 },
  'Chrome Mox': { kind: 'rock', n: 1 }, 'Mox Diamond': { kind: 'rock', n: 1 }, 'Mox Opal': { kind: 'rock', n: 1 }, 'Mox Amber': { kind: 'rock', n: 1 },
  'Dockside Extortionist': { kind: 'treasure', n: 3 }, 'Smothering Tithe': { kind: 'treasure', n: 1, each: true },
  'Rite of Flame': { kind: 'ritual', n: 2 }, 'Simian Spirit Guide': { kind: 'ritual', n: 1, free: true }, 'Elvish Spirit Guide': { kind: 'ritual', n: 1, free: true },
  // v38: carte che il testo non fa riconoscere (stappa una Foresta, Aura sulla terra, sacrificio, mana per carta in mano)
  'Arbor Elf': { kind: 'dork', n: 1 }, 'Wild Growth': { kind: 'rock', n: 1 }, 'Tinder Wall': { kind: 'ritual', n: 1 },
  "Jeska's Will": { kind: 'ritual', n: 3 },
  Exploration: { kind: 'extraLand', n: 1 }, 'Azusa, Lost but Seeking': { kind: 'extraLand', n: 2 }, Burgeoning: { kind: 'extraLand', n: 1 },
};
const countAdd = (txt) => {
  const m = txt.match(/\badd ((?:\{[^}]+\})+)/i);
  if (m) return m[1].match(/\{/g).length;
  const w = txt.match(/\badd (a|an|one|two|three|four|five|X) (?:additional )?mana/i);
  if (w) return NUM[w[1]] || 1;
  return /\badd\b/i.test(txt) ? 1 : 0;
};
export function manaInfo(c) {
  const name = front(c.name);
  if (FIXED[name]) return FIXED[name];
  const t = c.type_line || '';
  const o = (c.oracle_text || '').split('\n—\n')[0];
  const tapped = /enters (the battlefield )?tapped(?![^.]*unless)/i.test(o) && !/you may (pay \d+ life|reveal)/i.test(o);
  if (/\bLand\b/.test(t) && !/^Instant|^Sorcery/.test(t)) return { kind: 'land', n: Math.max(1, Math.min(2, countAdd(o) || 1)), tapped };
  if (/you may play (an|two) additional lands?/i.test(o)) return { kind: 'extraLand', n: /two additional/.test(o) ? 2 : 1 };
  const landSearch = o.match(/search your library for (?:up to )?(a|an|one|two|three) (?:basic )?(?:\w+ )?(?:land|Forest|Plains|Island|Swamp|Mountain)[^.]*?put (?:it|them|that card|those cards|one|one of (?:them|those cards)) onto the battlefield( tapped)?/i);
  if (landSearch && !/\bLand\b/.test(t)) {
    const n = /put one (of (them|those cards) )?onto the battlefield/i.test(o) ? 1 : NUM[landSearch[1]] || 1;
    return { kind: 'fetchland', n, tapped: !!landSearch[2] };
  }
  if (/spells? you cast costs? \{1\} less|costs? \{1\} less to cast/i.test(o) && !/Instant|Sorcery/.test(t)) return { kind: 'reducer', n: 1 };
  const tr = o.match(/create (a|an|one|two|three|X) Treasure/i);
  if (tr) return { kind: 'treasure', n: NUM[tr[1]] || 1, each: !/Instant|Sorcery/.test(t) && /whenever|at the beginning/i.test(o) };
  if (/Instant|Sorcery/.test(t)) {
    if (/^add\b|\badd ((\{[^}]+\})+|\w+ mana)/i.test(o) && !/target player adds/i.test(o)) return { kind: 'ritual', n: Math.max(0, countAdd(o) - (c.cmc || 0)) };
    return { kind: 'none' };
  }
  const abil = o.split('\n').find((l) => /^[^"]*\{T\}[^:]*: [^.]*\badd\b/i.test(l) || /^[^"]*: add\b/i.test(l));
  if (abil && !/sacrifice|remove/i.test(abil.split(':')[0])) {
    // costo generico dell'attivazione ({1}, {T}: Add {W}{U} delle Signet = 1 netto)
    const cost = (abil.split(':')[0].match(/\{(\d+)\}/g) || []).reduce((s, x) => s + +x.slice(1, -1), 0);
    const n = Math.max(0, countAdd(abil) - cost);
    if (!n) return { kind: 'none' };
    return /Creature/.test(t) ? { kind: 'dork', n } : { kind: 'rock', n, tapped };
  }
  return { kind: 'none' };
}

// ---------- simulazione (dal prototipo in bozzetti/bracket/calibrazione/sim.mjs) ----------
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
export function simCard(card) {
  const o = (card.oracle_text || '').split('\n—\n')[0];
  const t = card.type_line || '';
  const m = manaInfo(card);
  const land = /\bLand\b/.test(t) && !/^(Instant|Sorcery)/.test(t); // v38: anche col retro terra (Disciple of Freyalise)
  const tutor = !land && /search your library for (a|an|any|up to (one|two|three)) (?!basic)(?![^.]*\bland\b)[^.]*card/i.test(o);
  const dm = o.match(/draws? (a|an|one|two|three|four) cards?/i);
  const permanent = !/Instant|Sorcery/.test(t);
  const drawEach = permanent && dm && /whenever|at the beginning/i.test(o) ? 1 : 0;
  return { front: front(card.name), cmc: land || m.free ? 0 : card.cmc || 0, land, m, tutor, tutorTop: tutor && /top of your library/i.test(o),
    drawEach, drawOnce: dm && !drawEach ? NUMW[dm[1].toLowerCase()] || 1 : 0, permanent };
}
// Generatore casuale con seme: stesso mazzo, stessi numeri a ogni apertura.
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const RAMP = new Set(['rock', 'dork', 'fetchland', 'reducer', 'extraLand', 'treasure']);

// Partite in solitario: mulligan, terre, ramp, tutor verso il pezzo che manca, pescate.
// → { cmdTurn: turno medio del comandante, comboBy[t]: quota di partite con una combo pronta entro il turno t }
export function simulate({ deck, combos, games = 2000, maxT = 10, seed = 1 }) {
  const rand = rng(seed);
  const library = deck.cards.flatMap((c) => Array(c.qty || 1).fill(simCard(c)));
  const commanders = deck.commanders.map(simCard);
  const pieces = combos.map((c) => c.cards);
  const cmdNames = new Set(commanders.map((c) => c.front));
  const cmdCost = Math.max(0, ...commanders.map((c) => c.cmc));
  const allPieces = new Set(pieces.flat());
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let cmdSum = 0, cmdCount = 0;
  const comboAt = Array(maxT + 1).fill(0);
  for (let g = 0; g < games; g++) {
    // mulligan di Londra: fino a 2, si tiene con 2–5 terre (o 1 terra e 2 fonti veloci)
    let lib, hand;
    for (let mull = 0; mull <= 2; mull++) {
      lib = shuffle([...library]); hand = lib.splice(0, 7);
      const L = hand.filter((c) => c.land).length;
      const fast = hand.filter((c) => !c.land && c.cmc <= 2 && RAMP.has(c.m.kind)).length;
      // v38: con un comandante da 5 o più mana la prima mano da 7 deve avere almeno 4 tra terre e ramp economico
      const ramp = hand.filter((c) => !c.land && RAMP.has(c.m.kind) && c.cmc <= 3).length;
      const okBig = cmdCost < 5 || mull > 0 || (L >= 2 && L + ramp >= 4);
      if ((((L >= 2 && L <= 5) || (L >= 1 && fast >= 2)) && okBig) || mull === 2) { hand.sort((a, b) => b.cmc - a.cmc); lib.push(...hand.splice(0, mull)); break; }
    }
    const bf = new Set(), cmdIn = new Set();
    let lands = 0, tappedLands = 0, rocks = 0, sick = 0, dorks = 0, reduce = 0, extraLand = 0, treasureEach = 0, drawEach = 0, comboT = 0, cmdT = 0;
    for (let t = 1; t <= maxT && !comboT; t++) {
      dorks += sick; sick = 0; lands += tappedLands; tappedLands = 0;
      const draw = (n) => { for (let i = 0; i < n && lib.length; i++) hand.push(lib.shift()); };
      if (t > 1 || g % 4) draw(1); // v38: in 4 giocatori si gioca per primi solo 1 volta su 4
      draw(drawEach);
      for (let k = 0; k <= extraLand; k++) {
        const li = hand.findIndex((c) => c.land);
        if (li < 0) break;
        const c = hand.splice(li, 1)[0];
        if (c.m.tapped) tappedLands++; else lands += c.m.n > 1 ? c.m.n : 1;
        bf.add(c.front);
      }
      let mana = lands + rocks + dorks + treasureEach;
      const cost = (c) => Math.max(c.cmc ? 1 : 0, c.cmc - reduce);
      const resolve = (c) => {
        const m = c.m;
        if (m.kind === 'rock') { if (m.once) { if (!m.tapped) mana += m.n; } else if (m.tapped) sick += m.n; else { rocks += m.n; mana += m.n; } }
        else if (m.kind === 'dork') sick += m.n;
        else if (m.kind === 'fetchland') { if (m.tapped) tappedLands += m.n; else { lands += m.n; mana += m.n; } }
        else if (m.kind === 'reducer') reduce += 1;
        else if (m.kind === 'extraLand') extraLand += m.n;
        else if (m.kind === 'treasure') { if (m.each) treasureEach += m.n; else mana += m.n; }
        if (c.drawEach) drawEach += c.drawEach;
        if (c.drawOnce) draw(c.drawOnce);
        if (c.permanent) bf.add(c.front);
      };
      const cast = (c) => { mana -= cost(c); hand.splice(hand.indexOf(c), 1); resolve(c); };
      // combo pronta: pezzi in campo, o in mano / nella zona di comando e lanciabili adesso (con i rituali)
      const ready = () => pieces.some((p) => {
        let need = 0;
        for (const n of p) {
          if (bf.has(n) || cmdIn.has(n)) continue;
          const cm = commanders.find((c) => c.front === n);
          if (cm) { need += cost(cm); continue; }
          const h = hand.find((c) => c.front === n);
          if (!h) return false;
          need += cost(h);
        }
        const rit = hand.filter((c) => c.m.kind === 'ritual' && !p.includes(c.front)).reduce((s, c) => s + Math.max(0, c.m.n), 0);
        return need <= mana + rit;
      });
      const missing = (p) => p.filter((n) => !bf.has(n) && !cmdIn.has(n) && !cmdNames.has(n) && !hand.some((c) => c.front === n));
      if (pieces.length && ready()) { comboT = t; break; }
      // tutor: prende il pezzo che manca alla combo più vicina
      if (pieces.length) {
        for (const c of hand.filter((x) => x.tutor).sort((a, b) => a.cmc - b.cmc)) {
          if (cost(c) > mana) continue;
          const best = pieces.map(missing).filter((m) => m.length).sort((a, b) => a.length - b.length)[0];
          if (!best) break;
          const li = lib.findIndex((x) => x.front === best[0]);
          if (li < 0) continue;
          cast(c);
          const pi = lib.findIndex((x) => x.front === best[0]); // una pescata della carta potrebbe averlo già preso
          if (pi < 0) continue;
          const piece = lib.splice(pi, 1)[0];
          if (c.tutorTop) lib.unshift(piece); else hand.push(piece);
        }
        if (ready()) { comboT = t; break; }
      }
      // ramp economica, comandante, altra ramp, pezzi di combo permanenti, pescate
      for (let c; (c = hand.filter((x) => !x.land && RAMP.has(x.m.kind) && cost(x) <= mana && cost(x) <= 2).sort((a, b) => cost(a) - cost(b))[0]);) cast(c);
      for (const cm of commanders) {
        if (cmdIn.has(cm.front)) continue;
        // v38: i rituali in mano servono anche a lanciare il comandante (prima i più grandi, solo se bastano)
        const rits = hand.filter((x) => x.m.kind === 'ritual' && x.m.n > 0).sort((a, b) => b.m.n - a.m.n);
        const use = [];
        let extra = 0, pay = 0;
        for (const r of rits) { if (cost(cm) <= mana + extra) break; if (pay + cost(r) > mana + extra) continue; use.push(r); pay += cost(r); extra += r.m.n; }
        if (cost(cm) > mana + extra) continue;
        for (const r of use) { hand.splice(hand.indexOf(r), 1); mana += r.m.n; }
        mana -= cost(cm); cmdIn.add(cm.front); bf.add(cm.front); if (!cmdT) cmdT = t;
      }
      for (const c of hand.filter((x) => !x.land && RAMP.has(x.m.kind)).sort((a, b) => cost(a) - cost(b))) if (hand.includes(c) && cost(c) <= mana) cast(c);
      for (const c of hand.filter((x) => allPieces.has(x.front) && x.permanent).sort((a, b) => cost(a) - cost(b))) if (hand.includes(c) && cost(c) <= mana) cast(c);
      for (const c of hand.filter((x) => (x.drawOnce || x.drawEach) && !x.land).sort((a, b) => cost(a) - cost(b))) if (hand.includes(c) && cost(c) <= mana) cast(c);
      if (pieces.length && ready()) { comboT = t; break; }
    }
    if (cmdT) { cmdSum += cmdT; cmdCount++; }
    if (comboT) comboAt[comboT]++;
  }
  const comboBy = [0];
  for (let t = 1, acc = 0; t <= maxT; t++) { acc += comboAt[t]; comboBy[t] = acc / games; }
  return { cmdTurn: cmdCount ? cmdSum / cmdCount : null, comboBy };
}

// ---------- resoconto per Controlli ----------
// combos: combo EDHREC del comandante (null = non ancora scaricate o non disponibili); speed: risultato di simulate (o null).
// → { gc: [{card, cat}], fast, mld, extra, two, more, speed, mins: { gc, extra, mld, two, speed }, app, appLabel }
export function bracketReport(deck, combos, speed) {
  const all = [...deck.commanders, ...deck.cards];
  const gc = all.filter(gameChanger).map((card) => ({ card, cat: gameChanger(card) }));
  const fast = gc.filter((x) => x.cat === 'fast').length;
  const mld = all.filter(isMassLandDenial);
  const extra = all.filter(givesExtraTurn);
  const inDeck = combos ? deckCombos(deck, combos) : [];
  const two = inDeck.filter((c) => c.cards.length === 2);
  const more = inDeck.filter((c) => c.cards.length > 2);
  const [T, P] = CONFIG.BRACKET_FAST;
  const mins = {
    gc: !gc.length ? 1 : gc.length <= 3 && !fast ? 3 : gc.length <= 6 && fast <= 3 ? 4 : 5,
    extra: extra.length > 1 ? 4 : 1,
    mld: mld.length ? 5 : 1,
    two: two.length ? 4 : 1,
    speed: speed && (speed.comboBy[T] || 0) >= P ? 4 : 1,
  };
  const app = Math.max(...Object.values(mins));
  return { gc, fast, mld, extra, two, more, speed, mins, app, appLabel: app <= 2 ? '1–2' : String(app) };
}
