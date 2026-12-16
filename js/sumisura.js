// Nuovo mazzo su misura (v47, dal bozzetto in bozzetti/su-misura/). Logica pura, testabile con Node.
// Percorso: bracket → comandante (classifica EDHREC del bracket) → stile (tema EDHREC) → obiettivi → anteprima.
// Il mazzo si crea con planFill (come Completa su misura) su un mazzo vuoto col comandante, dopo aver tolto
// dalle candidate le carte che il bracket non ammette; poi si controllano le combo da 2 carte e si rifà il piano.
import { CONFIG } from './config.js';
import { gameChanger, isMassLandDenial, givesExtraTurn, deckCombos, isTwoCard, bracketReport, front } from './bracket.js';
import { planFill, lookup, FILL_KEYS } from './edhrec.js';

// Nomi dei bracket negli indirizzi EDHREC (commanders/<nome>.json, commanders/<slug>/<nome>.json …).
export const BRACKET_SUBS = [null, 'exhibition', 'core', 'upgraded', 'optimized', 'cedh'];
// Periodi della classifica: '' = ultimi 2 anni (la pagina senza periodo); "1 anno" EDHREC non ce l'ha.
export const PERIODS = [['', '2 anni'], ['month', 'Ultimo mese'], ['week', 'Ultima settimana']];

// Combinazioni di colori → pagina EDHREC (da related_info della classifica). Chiave: colori in ordine WUBRG, '' = incolore.
const COLOR_SLUGS = {
  '': 'colorless', W: 'mono-white', U: 'mono-blue', B: 'mono-black', R: 'mono-red', G: 'mono-green',
  WU: 'azorius', UB: 'dimir', BR: 'rakdos', RG: 'gruul', WG: 'selesnya', WB: 'orzhov', UR: 'izzet', BG: 'golgari', WR: 'boros', UG: 'simic',
  WUB: 'esper', UBR: 'grixis', BRG: 'jund', WRG: 'naya', WUG: 'bant', WBG: 'abzan', WUR: 'jeskai', UBG: 'sultai', WBR: 'mardu', URG: 'temur',
  WUBR: 'yore-tiller', UBRG: 'glint-eye', WBRG: 'dune-brood', WURG: 'ink-treader', WUBG: 'witch-maw', WUBRG: 'five-color',
};
const MONO_IT = { colorless: 'Incolore', 'mono-white': 'Solo bianco', 'mono-blue': 'Solo blu', 'mono-black': 'Solo nero', 'mono-red': 'Solo rosso', 'mono-green': 'Solo verde', 'five-color': 'Cinque colori' };
const colorKey = (colors) => 'WUBRG'.split('').filter((c) => colors.includes(c)).join('');

// Pagina EDHREC dei colori scelti con le gemme (['C'] = incolore); nessun colore = null (tutti i colori).
export function colorSlug(colors) {
  const list = [...(colors || [])];
  if (!list.length) return null;
  return COLOR_SLUGS[list.includes('C') ? '' : colorKey(list)] || null;
}
// Nome da mostrare per i colori scelti: "Sultai", "Solo bianco"…
export function colorLabel(colors) {
  const s = colorSlug(colors);
  if (!s) return 'Tutti i colori';
  return MONO_IT[s] || s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join('-');
}
// Query Scryfall per i colori scelti (ricerca dei comandanti): identità esatta.
export const colorQuery = (colors) => (colors?.length ? `id=${colors.includes('C') ? 'c' : colorKey([...colors]).toLowerCase()}` : '');

// Indirizzo della classifica: commanders/[<colori>/]<bracket>[/<periodo>].
export function rankingPath(n, period = '', colors = []) {
  const c = colorSlug(colors);
  return `commanders/${c ? `${c}/` : ''}${BRACKET_SUBS[n]}${period ? `/${period}` : ''}`;
}

// Classifica dei comandanti → { list: [{ name, slug, decks }], counts: { 1: mazzi, … } }.
// Le coppie (partner, background) sono una voce sola: "Frodo… // Sam…".
export function parseRanking(json) {
  const views = json?.container?.json_dict?.cardlists?.[0]?.cardviews || [];
  return {
    list: views.filter((v) => v?.name).map((v) => ({ name: v.name, slug: v.sanitized || v.slug || '', decks: v.num_decks || 0 })),
    counts: json?.bracket_counts || null,
  };
}

// Carte del comandante di una voce della classifica: prima il nome intero (carte bifronti, "A // B" è una carta sola),
// altrimenti le due carte della coppia. cardOf(nome) → carta Scryfall o null.
export function rankingCards(name, cardOf) {
  const one = cardOf(name);
  if (one) return [one];
  return name.split(' // ').map(cardOf).filter(Boolean);
}

// Regole del bracket per le carte (come in bracketReport): Game Changer, di cui di mana veloce, turni extra,
// distruzione di massa delle terre, combo da 2 carte.
export const BRACKET_LIMITS = {
  1: { gc: 0, fast: 0, extra: 1, mld: false, two: false },
  2: { gc: 0, fast: 0, extra: 1, mld: false, two: false },
  3: { gc: 3, fast: 0, extra: 1, mld: false, two: false },
  4: { gc: 6, fast: 3, extra: Infinity, mld: false, two: true },
  5: { gc: Infinity, fast: Infinity, extra: Infinity, mld: true, two: true },
};

// Toglie dalle candidate le carte che il bracket n non ammette. Tra i Game Changer e i turni extra restano i più giocati
// fino al limite (contando quelli del comandante). inc(carta) = percentuale EDHREC.
// → { ok: carte ammesse, blocked: [{ card, why }] }
export function bracketPool(pool, n, inc, commanders = []) {
  const L = BRACKET_LIMITS[n];
  const cmdGc = commanders.filter(gameChanger);
  let gcLeft = L.gc - cmdGc.length;
  let fastLeft = L.fast - cmdGc.filter((c) => gameChanger(c) === 'fast').length;
  let extraLeft = L.extra - commanders.filter(givesExtraTurn).length;
  const blocked = [];
  const okGc = new Set();
  const okExtra = new Set();
  const byInc = (a, b) => inc(b) - inc(a);
  pool.filter(gameChanger).sort(byInc).forEach((c) => {
    const fast = gameChanger(c) === 'fast';
    if (gcLeft > 0 && (!fast || fastLeft > 0)) { okGc.add(c.name); gcLeft--; if (fast) fastLeft--; }
  });
  pool.filter(givesExtraTurn).sort(byInc).forEach((c) => { if (extraLeft > 0) { okExtra.add(c.name); extraLeft--; } });
  const why = (c) => {
    if (!L.mld && isMassLandDenial(c)) return 'distruzione di terre';
    const g = gameChanger(c);
    if (g && !okGc.has(c.name)) {
      if (!L.gc) return 'Game Changer';
      if (g === 'fast' && !L.fast) return 'Game Changer di mana veloce';
      if (g === 'fast') return `mana veloce oltre i ${L.fast}`;
      return `Game Changer oltre i ${L.gc}`;
    }
    if (givesExtraTurn(c) && !okExtra.has(c.name)) return L.extra === 1 ? 'turni extra oltre 1' : 'turni extra';
    return null;
  };
  const ok = [];
  pool.forEach((c) => { const w = why(c); if (w) blocked.push({ card: c, why: w }); else ok.push(c); });
  return { ok, blocked };
}

// Obiettivi di riserva se EDHREC non ha il mazzo medio: metà delle fasce consigliate.
export function defaultTargets() {
  const mid = (r) => (r ? Math.round((r[0] + r[1]) / 2) : 1);
  return Object.fromEntries(FILL_KEYS.map((k) => [k, k === 'land' ? CONFIG.LANDS_RANGE[0] + 1 : mid(CONFIG.CATEGORIES.find((c) => c.key === k)?.range)]));
}

// Nome proposto per il mazzo: "Teval Reanimator", "Frodo & Sam" (prima parola del nome, fino alla virgola).
export function tailoredName(commanders, theme = '') {
  const short = (c) => front(c.name).split(',')[0].trim().split(' ')[0];
  return [commanders.map(short).join(' & '), theme].filter(Boolean).join(' ');
}

// Crea il mazzo. findCombos(mazzo) → combo nel formato di parseSpellbook (null = non controllare).
// Se il bracket non ammette combo da 2 carte, a ogni giro si scarta la carta nuova meno giocata di una combo da 2
// e si rifà il piano (al massimo `rounds` giri). Se findCombos fallisce, il mazzo resta com'è (checked: false).
// → { plan, deck, blocked: [{ card, why, with? }], combos, checked, report }
export async function buildTailored({
  commanders, n, targets, pool, idx, avg = [], catsOf, findCombos = null, rounds = CONFIG.TAILOR_COMBO_ROUNDS,
}) {
  const inc = (c) => lookup(idx, c.name)?.inclusion ?? 0;
  const { ok, blocked } = bracketPool(pool, n, inc, commanders);
  const base = { commanders, cards: [], maybe: [] };
  const cmd = new Set(commanders.map((c) => front(c.name)));
  const banned = new Set();
  let plan;
  let deck;
  let combos = null;
  let checked = false;
  for (let r = 0; ; r++) {
    plan = planFill({ deck: base, targets, pool: ok.filter((c) => !banned.has(c.name)), idx, avg, catsOf });
    deck = { ...base, cards: plan.add.map((a) => ({ ...a.card, qty: a.qty, foil: false })) };
    if (!findCombos) break;
    try { combos = await findCombos(deck); checked = true; } catch { combos = null; checked = false; break; }
    if (BRACKET_LIMITS[n].two || r >= rounds) break;
    const two = deckCombos(deck, combos).filter(isTwoCard);
    const bad = new Set(two.flatMap((c) => c.cards.filter((x) => !cmd.has(x))));
    const worst = plan.add.filter((a) => bad.has(front(a.card.name))).sort((x, y) => inc(x.card) - inc(y.card))[0];
    if (!worst) break;
    banned.add(worst.card.name);
    const combo = two.find((c) => c.cards.includes(front(worst.card.name)));
    blocked.push({ card: worst.card, why: 'combo da 2 carte', with: combo.cards.filter((x) => x !== front(worst.card.name)) });
  }
  return { plan, deck, blocked, combos, checked, report: bracketReport(deck, combos, null) };
}
