// Nuovo mazzo su misura (v47, dal bozzetto in bozzetti/su-misura/). Logica pura, testabile con Node.
// Percorso: bracket → comandante (classifica EDHREC del bracket) → stile (tema EDHREC) → obiettivi → anteprima.
// Il mazzo si crea con planFill (come Completa su misura) su un mazzo vuoto col comandante, dopo aver tolto
// dalle candidate le carte che il bracket non ammette; poi si controllano le combo da 2 carte e si rifà il piano.
import { CONFIG } from './config.js';
import { gameChanger, isMassLandDenial, givesExtraTurn, deckCombos, isTwoCard, bracketReport, front } from './bracket.js';
import { planFill, lookup, FILL_KEYS, fillCats } from './edhrec.js';
import { cardPrice, isBasic, mainType, splitBasics, BASIC_OF } from './rules.js';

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
// Ricerca del comandante coi colori (v59): esattamente quei colori, oppure meno colori se può avere un secondo
// comandante (Partner, Background, Friends forever, compagno del Dottore) che porta agli altri.
const PAIR_TEXT = '(o:partner or o:"choose a background" or o:"friends forever" or o:"doctor\'s companion" or t:"time lord")';
export function pairColorQuery(colors) {
  const q = colorQuery(colors);
  if (!q || colors.includes('C')) return q;
  const k = colorKey([...colors]).toLowerCase();
  return k.length > 1 ? `(id=${k} or (id<${k} ${PAIR_TEXT}))` : q;
}
// I comandanti hanno esattamente i colori scelti? (nessun colore scelto = sempre; incolore = nessun colore)
export function fitsColors(cards, colors) {
  if (!colors?.length) return true;
  const ids = new Set(cards.flatMap((c) => c.color_identity || []));
  if (colors.includes('C')) return !ids.size;
  return ids.size === colors.length && colors.every((c) => ids.has(c));
}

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
// Ogni carta conta una volta sola anche se arriva più volte (v49: una carta nelle più giocate e nel mazzo medio
// occupava due posti tra i Game Changer, e nel bracket 4 ne entravano 3 invece di 6).
// → { ok: carte ammesse, blocked: [{ card, why }] }
export function bracketPool(pool, n, inc, commanders = []) {
  const L = BRACKET_LIMITS[n];
  const seen = new Set();
  pool = pool.filter((c) => !seen.has(c.name) && seen.add(c.name));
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
// budget = { total, per } in € (0 = nessun limite; v55): dopo il piano le carte troppo care si sostituiscono (fitBudget).
// locked = carte che restano comunque (bloccate o scambiate nell'anteprima, v54), excluded = nomi che non entrano.
// v56: dopo piano e budget le terre base si dividono sui colori (splitBasics), mana = risultato o null.
// → { plan, deck, blocked: [{ card, why, with? }], combos, checked, budget (risultato di fitBudget o null), mana, report }
export async function buildTailored({
  commanders, n, targets, pool, idx, avg = [], catsOf, findCombos = null, rounds = CONFIG.TAILOR_COMBO_ROUNDS,
  locked = [], excluded = [], budget = null,
}) {
  const inc = (c) => lookup(idx, c.name)?.inclusion ?? 0;
  // v54: carte bloccate dall'utente (restano, contano nei limiti del bracket) ed escluse (non entrano)
  const keep = locked.map((c) => ({ ...c, qty: c.qty || 1, foil: false }));
  const skip = new Set([...excluded, ...keep.map((c) => c.name)]);
  const { ok, blocked } = bracketPool(pool.filter((c) => !skip.has(c.name)), n, inc,
    [...commanders, ...keep.filter((c) => gameChanger(c) || givesExtraTurn(c))]);
  const base = { commanders, cards: keep, maybe: [] };
  const cmd = new Set(commanders.map((c) => front(c.name)));
  const banned = new Set();
  let plan;
  let deck;
  let combos = null;
  let checked = false;
  let fit = null;
  let mana = null;
  for (let r = 0; ; r++) {
    plan = planFill({ deck: base, targets, pool: ok.filter((c) => !banned.has(c.name)), idx, avg, catsOf, fresh: true });
    deck = { ...base, cards: [...keep, ...plan.add.map((a) => ({ ...a.card, qty: a.qty, foil: false }))] };
    // v55: budget, le carte troppo care si sostituiscono con altre simili più economiche
    if (budget && (budget.total || budget.per)) {
      fit = fitBudget({ cards: deck.cards, pool: ok.filter((c) => !banned.has(c.name)), idx, catsOf, total: budget.total, per: budget.per,
        keep: new Set(keep.map((c) => c.name)) });
      deck = { ...deck, cards: fit.cards };
    }
    ({ deck, plan, mana } = colorBasics(deck, plan, pool));
    if (fit) {
      const t = deck.cards.reduce((s, c) => s + cardPrice(c) * (c.qty || 1), 0);
      fit = { ...fit, cards: deck.cards, total: t, over: budget.total ? Math.max(0, t - budget.total) : 0 };
    }
    if (!findCombos) break;
    try { combos = await findCombos(deck); checked = true; } catch { combos = null; checked = false; break; }
    if (BRACKET_LIMITS[n].two || r >= rounds) break;
    // esce sempre il pezzo scelto dall'app, mai una carta bloccata
    const two = deckCombos(deck, combos).filter(isTwoCard);
    const bad = new Set(two.flatMap((c) => c.cards.filter((x) => !cmd.has(x))));
    const kept = new Set(keep.map((c) => c.name));
    const worst = deck.cards.filter((c) => !kept.has(c.name) && bad.has(front(c.name))).sort((x, y) => inc(x) - inc(y))[0];
    if (!worst) break;
    banned.add(worst.name);
    const combo = two.find((c) => c.cards.includes(front(worst.name)));
    blocked.push({ card: worst, why: 'combo da 2 carte', with: combo.cards.filter((x) => x !== front(worst.name)) });
  }
  return { plan, deck, blocked, combos, checked, budget: fit, mana, report: bracketReport(deck, combos, null) };
}

// Terre base del mazzo creato divise sui colori (v56): stesse quantità totali, nuove per colore.
// Le carte delle basi vengono dal mazzo o dalle candidate; un colore senza la sua base tra le candidate non ne riceve.
export function colorBasics(deck, plan, pool) {
  const cardOf = (k) => deck.cards.find((c) => c.name === BASIC_OF[k]) || pool.find((c) => c.name === BASIC_OF[k]);
  const mana = splitBasics(deck, (k) => !!cardOf(k));
  if (!mana) return { deck, plan, mana: null };
  const add = mana.ids.filter((k) => mana.now[k] > 0).map((k) => ({ card: cardOf(k), qty: mana.now[k], why: 'basic' }));
  const other = (c) => !mana.ids.some((k) => BASIC_OF[k] === c.name);
  return {
    deck: { ...deck, cards: [...deck.cards.filter(other), ...add.map((a) => ({ ...a.card, qty: a.qty, foil: false }))] },
    plan: { ...plan, add: [...plan.add.filter((a) => other(a.card)), ...add] },
    mana,
  };
}

// ---------- Combo per chiudere (v57, bracket 4–5, bozzetto in bozzetti/combo-chiusura/) ----------
// Una combo "chiude" se vince la partita: vittoria, avversari che perdono, danni o perdita di vita infiniti, macina gli
// avversari. Non contano danni a creature o planeswalker, né quello che riguarda solo te.
const WIN_RE = /loses? the game|^Win the game|damage|lifeloss|^Infinite mill$|^Each opponent/i;
export const winResult = (r) => WIN_RE.test(r) && !/creatures?$|planeswalkers?$|to you$/i.test(r);
export const isWinCombo = (c) => (c.results || []).some(winResult);
export const comboKey = (c) => [...c.cards].sort().join('|');

// Combo da proporre: quelle che vincono, con tutti i pezzi (comandanti esclusi) trovati, non banditi e ammessi dal
// bracket n (Game Changer, mana veloce, distruzione di terre); ordinate dal pezzo meno giocato col comandante (inc).
// cardOf(nome) → carta o null. → [{ cards, results, count, pieces: [carta], inc, gc }]
export function closingCombos(combos, { commanders, cardOf, inc, n, max = CONFIG.TAILOR_CLOSE_COMBOS, minPct = CONFIG.TAILOR_CLOSE_MIN_PCT }) {
  const L = BRACKET_LIMITS[n];
  const cmd = new Set(commanders.map((c) => front(c.name)));
  return combos.filter(isWinCombo).map((c) => {
    const names = c.cards.filter((x) => !cmd.has(x));
    const pieces = names.map(cardOf);
    if (!names.length || pieces.some((p) => !p || p.legal === 'banned')) return null;
    const gc = pieces.filter((p) => gameChanger(p));
    if (gc.length > L.gc || gc.filter((p) => gameChanger(p) === 'fast').length > L.fast) return null;
    if (!L.mld && pieces.some(isMassLandDenial)) return null;
    return { ...c, pieces, inc: Math.min(...pieces.map(inc)), gc: gc.length };
  }).filter((c) => c && c.inc >= minPct).sort((a, b) => b.inc - a.inc || b.count - a.count).slice(0, max);
}

// ---------- Mana veloce (v60, Nuovo mazzo su misura, bracket 4–5) ----------
// Massimo che si può scegliere: il limite del bracket, mai più di 3 (anche nel 5, scelta di Rabbit).
export const fastMax = (n) => Math.min(BRACKET_LIMITS[n].fast, 3);
// Mana veloce tra le candidate (non bandito, una carta per nome), dal più giocato. inc(carta) = percentuale EDHREC.
export function fastList(pool, inc) {
  const seen = new Set();
  return pool.filter((c) => gameChanger(c) === 'fast' && c.legal !== 'banned' && !seen.has(c.name) && seen.add(c.name))
    .sort((a, b) => inc(b) - inc(a));
}
// Scelta dell'utente: want carte di mana veloce. base = nomi di quelle che il mazzo ha già con le carte più giocate
// (restano per prime), poi le più giocate. → { pick: [carta] (entrano bloccate), drop: [nome] (escluse) }
export function fastChoice(list, base, want) {
  const order = [...list.filter((c) => base.has(c.name)), ...list.filter((c) => !base.has(c.name))];
  const pick = order.slice(0, Math.max(0, want));
  const p = new Set(pick.map((c) => c.name));
  return { pick, drop: list.filter((c) => !p.has(c.name)).map((c) => c.name) };
}
// Game Changer che fanno posto: le altre carte Game Changer del mazzo (have, senza mana veloce), dalle meno giocate,
// quante ne servono per stare nel limite del bracket con add carte in più. others = Game Changer che restano comunque
// (comandanti, mana veloce rimasto).
export function gcMakeRoom(have, add, n, inc, others = 0) {
  const L = BRACKET_LIMITS[n].gc;
  const over = Math.max(0, have.length + add + others - L);
  return [...have].sort((a, b) => inc(a) - inc(b)).slice(0, Math.min(over, have.length));
}

// ---------- Budget (v55, Nuovo mazzo su misura) ----------
// Parole del testo che non dicono cosa fa la carta (per la somiglianza tra due carte).
const STOP = new Set(('that this with your from each when whenever into onto have then until card cards creature creatures target '
  + 'player players opponent opponents control controls turn turns where there their they those other another under '
  + 'battlefield instead also only more than less same this\'s could would were been does dont doesn\'t').split(' '));
const words = (c) => new Set(((c.oracle_text || '').toLowerCase().replace(/\([^)]*\)/g, '').match(/[a-z']{4,}/g) || []).filter((w) => !STOP.has(w)));
const jaccard = (a, b) => { if (!a.size || !b.size) return 0; let n = 0; a.forEach((w) => { if (b.has(w)) n++; }); return n / (a.size + b.size - n); };

// Quanto la carta r può prendere il posto di c: stesse funzioni (rocce, rimozioni…), stesso tipo, costo vicino,
// testo simile; a parità, più giocata e più sinergica. null = non adatta (nessuna funzione in comune, terra con non terra).
export function similarity(c, r, catsOf, meta = () => ({})) {
  if ((mainType(c) === 'Land') !== (mainType(r) === 'Land')) return null;
  const kc = fillCats(c, catsOf).filter((k) => FILL_KEYS.includes(k));
  const kr = new Set(fillCats(r, catsOf));
  const shared = kc.filter((k) => kr.has(k)).length;
  if (kc.length && !shared) return null;
  const m = meta(r);
  return 3 * shared - 2 * (kc.length - shared) + (mainType(c) === mainType(r) ? 2 : 0) - 0.5 * Math.abs((c.cmc || 0) - (r.cmc || 0))
    + 4 * jaccard(words(c), words(r)) + (m.inclusion ?? 0) / 25 + Math.max(0, m.synergy ?? 0) / 50;
}

// Fa stare le carte nel budget. per = tetto per carta, total = tetto delle carte (comandante escluso), in €.
// Ogni carta troppo cara (prima quelle sopra il tetto per carta, poi quelle che costano di più rispetto a quanto sono
// giocate) si sostituisce con la candidata più simile (similarity) che costa meno; le carte senza prezzo non si scelgono
// come sostitute. keep = nomi che non si toccano (bloccate). Le terre base restano.
// → { cards, swaps: [{ out: carta di partenza, in: carta messa al suo posto }], total, over (€ oltre il budget), noPrice }
export function fitBudget({ cards, pool, idx, catsOf, total = 0, per = 0, keep = new Set(), rounds = CONFIG.BUDGET_ROUNDS }) {
  const price = cardPrice;
  const meta = (c) => lookup(idx, c.name) || {};
  const inc = (c) => meta(c).inclusion ?? 0;
  cards = cards.map((c) => ({ ...c }));
  const inDeck = new Set(cards.map((c) => c.name));
  const seen = new Set();
  const cands = pool.filter((c) => !isBasic(c) && c.eur && !seen.has(c.name) && seen.add(c.name));
  const origin = new Map();
  const gone = new Set(); // carte già tolte perché troppo care: non tornano come sostitute di un'altra
  const fixed = (c) => keep.has(c.name) || isBasic(c);
  const best = (c, cap) => {
    let top = null;
    let topS = -Infinity;
    cands.forEach((r) => {
      if (inDeck.has(r.name) || gone.has(r.name) || price(r) >= price(c) || (cap && price(r) > cap)) return;
      const sc = similarity(c, r, catsOf, meta);
      if (sc != null && sc > topS) { top = r; topS = sc; }
    });
    return top;
  };
  const swap = (c, r) => {
    const i = cards.indexOf(c);
    cards[i] = { ...r, qty: 1, foil: false };
    inDeck.delete(c.name);
    gone.add(c.name);
    inDeck.add(r.name);
    origin.set(r.name, origin.get(c.name) || c);
    origin.delete(c.name);
  };
  const sum = () => cards.reduce((s, c) => s + price(c) * (c.qty || 1), 0);
  if (per) {
    [...cards].filter((c) => !fixed(c) && price(c) > per).sort((a, b) => price(b) - price(a)).forEach((c) => {
      const r = best(c, per);
      if (r) swap(c, r);
    });
  }
  for (let n = 0; total && n < rounds && sum() > total; n++) {
    const order = cards.filter((c) => !fixed(c) && price(c) > 0).sort((a, b) => price(b) / (inc(b) + 10) - price(a) / (inc(a) + 10));
    let done = false;
    for (const c of order) {
      const r = best(c, per);
      if (r) { swap(c, r); done = true; break; }
    }
    if (!done) break;
  }
  const t = sum();
  return {
    cards,
    swaps: [...origin].map(([name, out]) => ({ out, in: cards.find((c) => c.name === name) })),
    total: t,
    over: total ? Math.max(0, t - total) : 0,
    noPrice: cards.filter((c) => !isBasic(c) && !c.eur).length,
  };
}

// ---------- Completa su misura (v48, dal bozzetto in bozzetti/completa/) ----------
// Completa un mazzo esistente per il bracket n scelto dall'utente: toglie le carte che il bracket non ammette
// (vanno in Forse), poi planFill con le candidate ammesse e giri di controllo delle combo da 2 carte come buildTailored.
// findCombos(mazzo) → combo nel formato di parseSpellbook (null = non controllare); combos = combo del mazzo di adesso.
// allIdx = pagina EDHREC di tutti i mazzi del comandante, per le carte che la pagina dello stile non ha.
// → { out: [{ card, why, with? }], plan, deck, blocked, combos, checked, report, noEdh }
export async function buildCompletion({
  deck, n, targets, pool, idx, allIdx = null, avg = [], catsOf, combos = null, findCombos = null, makeRoom = false,
  rounds = CONFIG.TAILOR_COMBO_ROUNDS,
}) {
  const L = BRACKET_LIMITS[n];
  const pctOf = (c) => lookup(idx, c.name)?.inclusion ?? (allIdx && lookup(allIdx, c.name)?.inclusion) ?? 0;
  const { out, kept } = bracketOut(deck, n, combos, pctOf);
  // candidate ammesse, contando i Game Changer e i turni extra che restano nel mazzo
  const owned = new Set([...deck.commanders, ...kept].map((c) => c.name));
  const cand = pool.filter((c) => !owned.has(c.name) && !out.some((o) => o.card.name === c.name));
  const { ok, blocked } = bracketPool(cand, n, pctOf, [...deck.commanders, ...kept.filter((c) => gameChanger(c) || givesExtraTurn(c))]);
  const base = { ...deck, cards: kept };
  const banned = new Set();
  let plan;
  let res;
  let found = null;
  let checked = false;
  for (let r = 0; ; r++) {
    plan = planFill({ deck: base, targets, pool: ok.filter((c) => !banned.has(c.name)), idx, avg, catsOf, makeRoom });
    const rm = new Set(plan.remove.map((x) => x.card.name));
    const added = plan.add.map((a) => {
      const ex = kept.find((c) => c.name === a.card.name);
      return ex ? null : { ...a.card, qty: a.qty, foil: false };
    }).filter(Boolean);
    const cards = kept.filter((c) => !rm.has(c.name)).map((c) => {
      const more = plan.add.find((a) => a.card.name === c.name);
      return more ? { ...c, qty: c.qty + more.qty } : c;
    });
    res = { ...deck, cards: [...cards, ...added] };
    if (!findCombos) break;
    try { found = await findCombos(res); checked = true; } catch { found = null; checked = false; break; }
    if (L.two || r >= rounds) break;
    const two = deckCombos(res, found).filter(isTwoCard);
    const news = new Set(added.map((c) => front(c.name)));
    const bad = new Set(two.flatMap((c) => c.cards.filter((x) => news.has(x))));
    const worst = plan.add.filter((a) => bad.has(front(a.card.name))).sort((x, y) => pctOf(x.card) - pctOf(y.card))[0];
    if (!worst) break;
    banned.add(worst.card.name);
    const combo = two.find((c) => c.cards.includes(front(worst.card.name)));
    blocked.push({ card: worst.card, why: 'combo da 2 carte', with: combo.cards.filter((x) => x !== front(worst.card.name)) });
  }
  return { out, plan, deck: res, blocked, combos: found, checked, report: bracketReport(res, found, null), noEdh: notOnEdhrec(res.cards, allIdx || idx, plan.swaps) };
}

// Carte del mazzo che il bracket n non ammette (vanno in Forse). combos = combo del mazzo (null = non controllate).
// Combo da 2 carte: esce il pezzo che sta in più combo (a pari merito il meno giocato, pctOf = percentuale EDHREC),
// finché non ne resta nessuna; i comandanti non escono. Poi Game Changer, distruzione di terre e turni extra oltre
// il limite (restano i più giocati). → { out: [{ card, why, with? }], kept: carte che restano }
export function bracketOut(deck, n, combos, pctOf = () => 0) {
  const L = BRACKET_LIMITS[n];
  const cmd = new Set(deck.commanders.map((c) => front(c.name)));
  const out = [];
  const card = (x) => deck.cards.find((c) => front(c.name) === x);
  if (!L.two && combos) {
    let left = deckCombos(deck, combos).filter(isTwoCard);
    while (left.length) {
      const cnt = new Map();
      left.forEach((c) => c.cards.forEach((x) => { if (!cmd.has(x) && card(x)) cnt.set(x, (cnt.get(x) || 0) + 1); }));
      if (!cnt.size) break; // combo fatte solo dai comandanti: non si può togliere niente
      const [name] = [...cnt].sort((a, b) => b[1] - a[1] || pctOf(card(a[0])) - pctOf(card(b[0])))[0];
      const why = left.filter((c) => c.cards.includes(name));
      out.push({ card: card(name), why: 'combo da 2 carte', with: why.map((c) => c.cards.filter((x) => x !== name)) });
      left = left.filter((c) => !c.cards.includes(name));
    }
  }
  const kept0 = deck.cards.filter((c) => !out.some((o) => o.card === c));
  const own = bracketPool(kept0, n, pctOf, deck.commanders);
  own.blocked.forEach((b) => out.push({ card: b.card, why: b.why }));
  return { out, kept: kept0.filter((c) => !own.blocked.some((b) => b.card === c)) };
}

// Carte del mazzo che nessun mazzo del comandante gioca su EDHREC (terre base escluse), tranne quelle già negli scambi:
// solo un consiglio, non si tolgono da sole (scelta di Rabbit).
export function notOnEdhrec(cards, idx, swaps = []) {
  const inSwaps = new Set(swaps.map((s) => s.out.name));
  return cards.filter((c) => !/\bBasic\b/.test(c.type_line || '') && !inSwaps.has(c.name) && !lookup(idx, c.name));
}
