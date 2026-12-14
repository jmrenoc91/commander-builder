// Regole Commander e statistiche del mazzo. Solo funzioni pure, senza DOM né rete.
import { CONFIG } from './config.js';

export const COLORS = ['W', 'U', 'B', 'R', 'G'];
export const COLOR_NAMES = { W: 'Bianco', U: 'Blu', B: 'Nero', R: 'Rosso', G: 'Verde', C: 'Incolore' };

// Ordine di priorità: una "Artifact Creature" conta come creatura, una "Artifact Land" come terra.
export const TYPE_ORDER = ['Land', 'Creature', 'Planeswalker', 'Battle', 'Artifact', 'Enchantment', 'Instant', 'Sorcery'];
export const TYPE_NAMES = {
  Land: 'Terre', Creature: 'Creature', Planeswalker: 'Planeswalker', Battle: 'Battaglie',
  Artifact: 'Artefatti', Enchantment: 'Incantesimi', Instant: 'Istantanei', Sorcery: 'Stregonerie', Other: 'Altro',
};

const frontType = (card) => (card.type_line || '').split(' // ')[0];

export function mainType(card) {
  const t = frontType(card);
  return TYPE_ORDER.find((k) => t.includes(k)) || 'Other';
}

export const isLand = (card) => mainType(card) === 'Land';
export const isBasic = (card) => /\bBasic\b/.test(frontType(card)) && frontType(card).includes('Land');

const WORD_NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// Copie consentite: 1, oppure illimitate (base, Relentless Rats...), oppure "up to seven" ecc.
export function maxCopies(card) {
  if (isBasic(card)) return Infinity;
  const text = card.oracle_text || '';
  if (/A deck can have any number of cards named/i.test(text)) return Infinity;
  const m = text.match(/A deck can have up to (\w+) cards named/i);
  if (m) return WORD_NUM[m[1].toLowerCase()] || parseInt(m[1], 10) || 1;
  return 1;
}

export function canBeCommander(card) {
  const t = frontType(card);
  if (t.includes('Legendary') && t.includes('Creature')) return true;
  if (/can be your commander/i.test(card.oracle_text || '')) return true;
  return false;
}

const isBackground = (card) => frontType(card).includes('Background');

function partnerInfo(card) {
  const text = card.oracle_text || '';
  return {
    plain: /(^|\n)Partner(\s*\(|\s*$|\n)/.test(text),
    withName: (text.match(/(?:^|\n)Partner with ([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1] || null,
    group: (text.match(/(?:^|\n)Partner—([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1] || null,
    friends: /(^|\n)Friends forever/.test(text),
    chooseBackground: /(^|\n)Choose a Background/.test(text),
    doctorsCompanion: /(^|\n)Doctor's companion/.test(text),
    isDoctor: /Time Lord Doctor/.test(frontType(card)),
  };
}

// Due comandanti insieme: partner, "partner with", friends forever, background, companion del Dottore.
export function pairAllowed(a, b) {
  const pa = partnerInfo(a);
  const pb = partnerInfo(b);
  if (pa.plain && pb.plain) return true;
  if (pa.withName && pa.withName === b.name && pb.withName === a.name) return true;
  if (pa.group && pa.group === pb.group) return true;
  if (pa.friends && pb.friends) return true;
  if (pa.chooseBackground && isBackground(b) && canBeCommander(a)) return true;
  if (pb.chooseBackground && isBackground(a) && canBeCommander(b)) return true;
  if (pa.doctorsCompanion && pb.isDoctor) return true;
  if (pb.doctorsCompanion && pa.isDoctor) return true;
  return false;
}

export function deckIdentity(deck) {
  const set = new Set();
  deck.commanders.forEach((c) => (c.color_identity || []).forEach((x) => set.add(x)));
  return COLORS.filter((c) => set.has(c));
}

export const deckCount = (deck) => deck.commanders.length + deck.cards.reduce((n, c) => n + c.qty, 0);

const LEGAL_LABEL = { banned: 'bandita', not_legal: 'non legale', restricted: 'ristretta' };

// Restituisce una lista di controlli: { level: 'ok' | 'warn' | 'error', msg, cards? }
export function validate(deck) {
  const out = [];
  const cmd = deck.commanders;

  if (cmd.length === 0) {
    out.push({ level: 'error', msg: 'Nessun comandante scelto.' });
  } else {
    cmd.forEach((c) => {
      if (!canBeCommander(c) && !(cmd.length === 2 && isBackground(c))) {
        out.push({ level: 'error', msg: `${c.name} non può essere un comandante.`, cards: [c.name] });
      }
    });
    if (cmd.length === 2 && !pairAllowed(cmd[0], cmd[1])) {
      out.push({ level: 'error', msg: `${cmd[0].name} e ${cmd[1].name} non possono stare insieme (servono Partner, Background o simili).` });
    }
    if (cmd.length > 2) out.push({ level: 'error', msg: 'Al massimo due comandanti.' });
  }

  const total = deckCount(deck);
  if (total === CONFIG.DECK_SIZE) out.push({ level: 'ok', msg: `${total} carte, comandante incluso.` });
  else {
    const diff = total - CONFIG.DECK_SIZE;
    out.push({ level: 'error', msg: `${total} carte su ${CONFIG.DECK_SIZE}: ${diff > 0 ? `${diff} di troppo` : `ne mancano ${-diff}`}.` });
  }

  if (cmd.length) {
    const id = new Set(deckIdentity(deck));
    const off = deck.cards.filter((c) => (c.color_identity || []).some((x) => !id.has(x)));
    if (off.length) out.push({ level: 'error', msg: `${off.length} carte fuori dall'identità di colore del comandante.`, cards: off.map((c) => c.name) });
    else out.push({ level: 'ok', msg: 'Tutte le carte rispettano l\'identità di colore.' });
  }

  const illegal = [...cmd, ...deck.cards].filter((c) => c.legal !== 'legal');
  if (illegal.length) {
    out.push({
      level: 'error',
      msg: `${illegal.length} carte non legali in Commander.`,
      cards: illegal.map((c) => `${c.name} (${LEGAL_LABEL[c.legal] || c.legal})`),
    });
  } else out.push({ level: 'ok', msg: 'Nessuna carta bandita.' });

  // Singleton: conto per nome, comandanti compresi.
  const byName = new Map();
  [...cmd.map((c) => ({ ...c, qty: 1 })), ...deck.cards].forEach((c) => {
    const e = byName.get(c.name) || { card: c, qty: 0 };
    e.qty += c.qty;
    byName.set(c.name, e);
  });
  const dupes = [...byName.values()].filter((e) => e.qty > maxCopies(e.card));
  if (dupes.length) out.push({ level: 'error', msg: 'Copie multiple non consentite.', cards: dupes.map((e) => `${e.card.name} ×${e.qty}`) });
  else out.push({ level: 'ok', msg: 'Singleton rispettato.' });

  const s = stats(deck);
  manaBase(deck).filter((m) => m.short).forEach((m) => out.push({
    level: 'warn',
    msg: `${COLOR_NAMES[m.color]}: ${Math.round(m.pipShare * 100)}% dei simboli ma solo ${m.landSources} terre che lo producono.`,
  }));
  if (s.lands < 33 && total >= 90) out.push({ level: 'warn', msg: `Solo ${s.lands} terre: di solito se ne giocano 35-38.` });
  if (s.missingPrices) out.push({ level: 'warn', msg: `${s.missingPrices} carte senza prezzo Cardmarket.` });

  return out;
}

// Conta i simboli di mana colorati nel costo: {W/U} vale per entrambi, {2/W} e {W/P} per W.
export function pips(manaCost) {
  const res = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  (manaCost || '').match(/\{[^}]+\}/g)?.forEach((tok) => {
    tok.slice(1, -1).split('/').forEach((p) => { if (p in res) res[p] += 1; });
  });
  return res;
}

export const cardPrice = (c) => parseFloat((c.foil ? c.eur_foil || c.eur : c.eur) || '0') || 0;

export function stats(deck) {
  const all = deck.cards;
  const curve = Array(8).fill(0); // 0..6, 7+
  const types = {};
  const colorPips = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  let lands = 0;
  let spells = 0;
  let mvSum = 0;
  let value = 0;
  let missingPrices = 0;

  [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...all].forEach((c) => {
    const p = cardPrice(c);
    if (!p && !isBasic(c)) missingPrices += 1;
    value += p * c.qty;
  });

  all.forEach((c) => {
    const t = mainType(c);
    types[t] = (types[t] || 0) + c.qty;
    if (t === 'Land') { lands += c.qty; return; }
    spells += c.qty;
    mvSum += c.cmc * c.qty;
    curve[Math.min(7, Math.floor(c.cmc))] += c.qty;
    const p = pips(c.mana_cost);
    Object.keys(p).forEach((k) => (colorPips[k] += p[k] * c.qty));
  });

  const expensive = [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...all]
    .map((c) => ({ name: c.name, price: cardPrice(c), qty: c.qty }))
    .filter((c) => c.price > 0)
    .sort((a, b) => b.price - a.price)
    .slice(0, 10);

  return {
    curve, types, colorPips, lands, spells, value, missingPrices, expensive,
    avgMv: spells ? mvSum / spells : 0,
    total: deckCount(deck),
  };
}

// Base di mana: per ogni colore dell'identità, quota di simboli nei costi contro terre che lo producono.
// short = le terre coprono il colore molto meno di quanto lo chiedono i costi.
export function manaBase(deck) {
  const ids = deckIdentity(deck);
  const s = stats(deck);
  const totalPips = ids.reduce((n, c) => n + s.colorPips[c], 0);
  const lands = deck.cards.filter(isLand);
  const others = deck.cards.filter((c) => !isLand(c));
  const count = (list, color) => list.reduce((n, c) => n + ((c.produced_mana || []).includes(color) ? c.qty : 0), 0);
  const known = lands.every((c) => Array.isArray(c.produced_mana));
  return ids.map((color) => {
    const pipShare = totalPips ? s.colorPips[color] / totalPips : 0;
    const landSources = count(lands, color);
    const landShare = s.lands ? landSources / s.lands : 0;
    return {
      color,
      pips: s.colorPips[color],
      pipShare,
      landSources,
      landShare,
      otherSources: count(others, color),
      short: known && s.lands >= 20 && pipShare >= 0.15 && landShare < pipShare * 0.6,
    };
  });
}

// Mano di prova: mazzo mescolato (comandanti esclusi), una voce per copia.
export function buildLibrary(deck, rnd = Math.random) {
  const lib = [];
  deck.cards.forEach((c) => { for (let i = 0; i < c.qty; i++) lib.push(c); });
  for (let i = lib.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [lib[i], lib[j]] = [lib[j], lib[i]];
  }
  return lib;
}

// Mulligan di Commander: il primo in multiplayer è gratis, poi una carta in fondo per ogni mulligan.
export const mulliganBottom = (mulligans) => Math.max(0, mulligans - 1);

// Conteggio per funzione. catsOf(carta) -> ['ramp', ...] oppure null se non ancora note.
// status: 'low' sotto il minimo consigliato, 'high' sopra il massimo, 'ok', 'none' senza obiettivo.
export function functionCounts(deck, catsOf, categories = CONFIG.CATEGORIES) {
  const res = categories.map((cat) => ({ ...cat, count: 0, cards: [] }));
  let unknown = 0;
  deck.cards.forEach((c) => {
    const cats = catsOf(c);
    if (cats == null) { unknown += 1; return; }
    res.forEach((r) => { if (cats.includes(r.key)) { r.count += c.qty; r.cards.push(c); } });
  });
  res.forEach((r) => {
    r.status = !r.range ? 'none' : r.count < r.range[0] ? 'low' : r.count > r.range[1] ? 'high' : 'ok';
  });
  return { categories: res, unknown };
}
