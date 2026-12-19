// Logica pura sui dati EDHREC: lettura delle pagine, temi, consigli sul mazzo.
// Niente rete qui dentro (la fa api.js), così si prova con Node.
import { CONFIG } from './config.js';
import { deckCount, deckIdentity, entersTapped, functionCounts, isBasic, mainType, maxCopies, sourceColors } from './rules.js';

// Indirizzo EDHREC: "Atraxa, Praetors' Voice" -> "atraxa-praetors-voice". Due comandanti: in ordine alfabetico.
export function edhrecSlug(names) {
  return names
    .map((n) => n.split(' // ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/['’,.!?:"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
    .sort()
    .join('-');
}

export const TITLES = {
  'New Cards': 'Nuove carte', 'High Synergy Cards': 'Alta sinergia', 'Top Cards': 'Più giocate',
  'Game Changers': 'Game Changer', 'High Lift Cards': 'Affini al comandante', Creatures: 'Creature', Instants: 'Istantanei', Sorceries: 'Stregonerie',
  'Utility Artifacts': 'Artefatti utili', Enchantments: 'Incantesimi', Battles: 'Battaglie',
  Planeswalkers: 'Planeswalker', 'Utility Lands': 'Terre utili', 'Mana Artifacts': 'Artefatti di mana', Lands: 'Terre',
};

// Conteggi medi per tipo che EDHREC mette in cima alla pagina del comandante.
const TYPE_KEYS = {
  land: 'Land', creature: 'Creature', instant: 'Instant', sorcery: 'Sorcery',
  artifact: 'Artifact', enchantment: 'Enchantment', planeswalker: 'Planeswalker', battle: 'Battle',
};

// Pagina del comandante (o di un suo tema) -> forma compatta che salviamo in cache:
// { lists: [{ title, cards: [{ name, inclusion, synergy }] }], themes: [{ name, slug, count }], types, numDecks, similar }
// similar = nomi dei comandanti simili secondo EDHREC.
export function parsePage(data) {
  const dict = data?.container?.json_dict || {};
  const lists = (dict.cardlists || [])
    .map((l) => ({
      title: TITLES[l.header] || l.header || 'Altre',
      cards: (l.cardviews || []).filter((c) => c?.name).map((c) => ({
        name: c.name,
        inclusion: c.potential_decks ? Math.round((c.num_decks / c.potential_decks) * 100) : null,
        synergy: c.synergy != null ? Math.round(c.synergy * 100) : null,
      })),
    }))
    .filter((l) => l.cards.length);
  const themes = (data?.panels?.taglinks || [])
    .filter((t) => t?.slug && t?.value)
    .map((t) => ({ name: t.value, slug: t.slug, count: t.count || 0 }))
    .sort((a, b) => b.count - a.count);
  let types = null;
  Object.entries(TYPE_KEYS).forEach(([k, t]) => {
    if (typeof data?.[k] === 'number') (types ||= {})[t] = data[k];
  });
  const numDecks = dict.card?.num_decks ?? data?.num_decks_avg ?? null;
  const similar = (Array.isArray(data?.similar) ? data.similar : [])
    .map((x) => (typeof x === 'string' ? x : x?.name))
    .filter((x) => typeof x === 'string' && x);
  return { lists, themes, types, numDecks, similar };
}

// Lista media di EDHREC -> [{ qty, name }].
// Formato vero: deck.cards = { Artifact: [["Sol Ring", 1], …], Land: [["Forest", 4], …], … }.
// Il comandante sta in deck.commander e non è tra le carte.
// Accetta anche righe di testo "1 Sol Ring" (formato vecchio o alternativo).
export function parseAverageDeck(data) {
  const deck = data?.deck;
  if (Array.isArray(deck)) {
    return deck
      .map((r) => String(r).trim().match(/^(\d+)x?\s+(.+)$/))
      .filter(Boolean)
      .map(([, q, name]) => ({ qty: +q, name: name.trim() }));
  }
  const groups = deck?.cards && typeof deck.cards === 'object' ? Object.values(deck.cards) : [];
  return groups.flatMap((rows) => (Array.isArray(rows) ? rows : []))
    .map((r) => (Array.isArray(r) ? { name: String(r[0] ?? '').trim(), qty: +r[1] || 1 } : null))
    .filter((r) => r?.name);
}

// Il nome di una carta bifronte su EDHREC a volte è solo il fronte.
const front = (name) => name.split(' // ')[0];

// Tutte le carte della pagina, una volta sola, con la percentuale più alta trovata.
export function pageIndex(page) {
  const idx = new Map();
  (page?.lists || []).forEach((l) => l.cards.forEach((c) => {
    const prev = idx.get(c.name);
    if (!prev || (c.inclusion ?? -1) > (prev.inclusion ?? -1)) idx.set(c.name, c);
  }));
  return idx;
}

export function lookup(idx, name) {
  return idx.get(name) || idx.get(front(name)) || null;
}

// Ordinamento delle carte suggerite. meta(c) = { inclusion, synergy } da EDHREC.
export function sortIdeas(cards, mode, meta) {
  const v = (c) => {
    const m = meta(c) || {};
    if (mode === 'synergy') return -(m.synergy ?? -999);
    if (mode === 'price') return parseFloat(c.eur || '9999');
    return -(m.inclusion ?? -1);
  };
  return [...cards].sort((a, b) => v(a) - v(b));
}

// Le carte del mazzo meno giocate con questo comandante: candidate da tagliare.
// Terre base escluse. Le carte assenti da EDHREC vengono per prime (inclusione 0).
export function cutCandidates(deck, idx, n = CONFIG.EDHREC_CUTS) {
  return deck.cards
    .filter((c) => !isBasic(c))
    .map((c) => {
      const m = lookup(idx, c.name);
      return { card: c, inclusion: m?.inclusion ?? 0, synergy: m?.synergy ?? null, missing: !m };
    })
    .sort((a, b) => a.inclusion - b.inclusion || (a.synergy ?? 0) - (b.synergy ?? 0))
    .slice(0, n);
}

// Per ogni funzione sotto la fascia consigliata, le carte EDHREC (già scaricate da Scryfall)
// che la coprono e non sono nel mazzo, dalla più giocata.
export function gapSuggestions(deck, catsOf, pool, idx, functionsOf, perCat = CONFIG.EDHREC_PER_GAP) {
  const { categories } = functionCounts(deck, catsOf);
  const have = new Set([...deck.cards, ...deck.commanders].map((c) => c.name));
  return categories
    .filter((c) => c.status === 'low')
    .map((c) => ({
      key: c.key,
      label: c.label,
      count: c.count,
      need: c.range[0] - c.count,
      range: c.range,
      cards: pool
        .filter((p) => !have.has(p.name) && functionsOf(p).includes(c.key))
        .sort((a, b) => (lookup(idx, b.name)?.inclusion ?? 0) - (lookup(idx, a.name)?.inclusion ?? 0))
        .slice(0, perCat),
    }));
}

// Tipi del mazzo contro la media EDHREC (solo i tipi dove almeno uno dei due ha carte).
export function typeComparison(deck, avgTypes) {
  if (!avgTypes) return [];
  const mine = {};
  deck.cards.forEach((c) => { const t = mainType(c); mine[t] = (mine[t] || 0) + c.qty; });
  return Object.keys(avgTypes)
    .map((t) => ({ type: t, mine: mine[t] || 0, avg: Math.round(avgTypes[t]) }))
    .filter((r) => r.mine || r.avg);
}

// Lista media contro il mazzo: carte mancanti (con quante ne servono) e carte "in più".
export function averageDiff(deck, avg) {
  const have = new Map();
  [...deck.cards, ...deck.commanders].forEach((c) => {
    new Set([c.name, front(c.name)]).forEach((n) => have.set(n, (have.get(n) || 0) + (c.qty || 1)));
  });
  const avgNames = new Set(avg.flatMap((a) => [a.name, front(a.name)]));
  const missing = avg
    .map((a) => ({ ...a, qty: a.qty - (have.get(a.name) || 0) }))
    .filter((a) => a.qty > 0);
  const extra = deck.cards.filter((c) => !isBasic(c) && !avgNames.has(c.name) && !avgNames.has(front(c.name)));
  return { missing, extra };
}

// ---------- Completamento (planFill, usato dal Nuovo mazzo su misura) ----------
// Voci del completamento: le terre più le funzioni di CONFIG.CATEGORIES.
export const FILL_KEYS = ['land', ...CONFIG.CATEGORIES.map((c) => c.key)];

// Funzioni di una carta per il completamento: le terre contano anche come "land".
export const fillCats = (c, catsOf) => {
  const cats = catsOf(c) || [];
  return mainType(c) === 'Land' ? ['land', ...cats] : cats;
};

// Quante carte per voce in una lista di carte con qty.
export function fillCounts(cards, catsOf) {
  const n = Object.fromEntries(FILL_KEYS.map((k) => [k, 0]));
  cards.forEach((c) => fillCats(c, catsOf).forEach((k) => { if (k in n) n[k] += c.qty || 1; }));
  return n;
}

// Obiettivi di partenza: i conteggi del mazzo medio EDHREC. avg = [{ name, qty }], cardOf(nome) -> carta o null.
export function averageTargets(avg, cardOf, catsOf) {
  return fillCounts(avg.map((a) => { const c = cardOf(a.name); return c && { ...c, qty: a.qty }; }).filter(Boolean), catsOf);
}

// Quante carte per voce gioca in media un mazzo, stimato dalla pagina EDHREC: somma delle percentuali delle carte
// candidate (ogni carta una volta). Serve per le funzioni fatte di tante carte poco giocate una per una (tutor, counter):
// il mazzo medio prende solo le carte più comuni e lì ne ha spesso 0 (v50: Teval Reanimator, 0 tutor e Entomb fuori).
export function pageTargets(pool, idx, catsOf) {
  const out = Object.fromEntries(FILL_KEYS.map((k) => [k, 0]));
  const seen = new Set();
  pool.forEach((c) => {
    if (seen.has(c.name)) return;
    seen.add(c.name);
    const p = (lookup(idx, c.name)?.inclusion ?? 0) / 100;
    fillCats(c, catsOf).forEach((k) => { if (k in out) out[k] += p; });
  });
  return out;
}

// Obiettivi proposti: per ogni voce il più alto tra mazzo medio e stima dalla pagina (arrotondata).
export function mergeTargets(avgT, est) {
  return Object.fromEntries(FILL_KEYS.map((k) => [k, Math.max(avgT[k] ?? 0, Math.round(est[k] ?? 0))]));
}

// Piano per completare il mazzo con gli obiettivi scelti. Non modifica il mazzo.
//  targets: { land: 36, rocks: 7, ... } (totali nel mazzo, comprese le carte che ci sono già)
//  pool: carte Scryfall candidate (pagina EDHREC + mazzo medio), idx: pageIndex della pagina
//  avg: mazzo medio [{ name, qty }], serve per le terre base e le loro quantità, per le terre non base da mettere per prime
//       e per le copie delle carte che ne ammettono più di una (v63)
//  makeRoom: toglie prima le carte meno giocate delle voci sopra l'obiettivo
// Ordine: (esuberi) -> terre (base del mazzo medio, non base del mazzo medio, poi percentuale + sinergia) -> funzioni sotto l'obiettivo (le più giocate) ->
// posti liberi (prima le sinergiche, poi le più giocate, saltando le voci già all'obiettivo).
// Restituisce { before, after, add: [{ card, qty, why }], remove: [{ card, qty, keys }], swaps, left }.
export function planFill({
  deck, targets, pool, idx, avg = [], catsOf, makeRoom = false, fresh = false,
  size = CONFIG.DECK_SIZE, synMin = CONFIG.FILL_SYNERGY_MIN, swapGap = CONFIG.FILL_SWAP_GAP,
}) {
  const meta = (c) => lookup(idx, c.name) || {};
  const inc = (c) => meta(c).inclusion ?? 0;
  const isSyn = (c) => (meta(c).synergy ?? -Infinity) >= synMin;
  const byPop = (a, b) => inc(b) - inc(a);
  const bySyn = (a, b) => (isSyn(a) !== isSyn(b) ? (isSyn(a) ? -1 : 1)
    : isSyn(a) ? meta(b).synergy - meta(a).synergy || byPop(a, b) : byPop(a, b));
  const lim = (k) => targets[k] ?? Infinity;
  const cats = (c) => fillCats(c, catsOf);
  const isLand = (c) => mainType(c) === 'Land';

  const before = fillCounts(deck.cards, catsOf);
  const now = { ...before };
  const bump = (c, d) => cats(c).forEach((k) => { if (k in now) now[k] += d; });

  // 1. esuberi: una carta esce solo se nessuna delle sue voci scende sotto l'obiettivo
  const remove = [];
  if (makeRoom) {
    [...deck.cards].filter((c) => !isBasic(c)).sort((a, b) => inc(a) - inc(b)).forEach((c) => {
      const ks = cats(c).filter((k) => k in now);
      if (!ks.some((k) => now[k] > lim(k))) return;
      if (ks.some((k) => now[k] - c.qty < lim(k))) return;
      remove.push({ card: c, qty: c.qty, keys: ks.filter((k) => before[k] > lim(k)) });
      bump(c, -c.qty);
    });
  }
  let room = size - deckCount(deck) + remove.reduce((n, r) => n + r.qty, 0);

  const used = new Set([...deck.cards, ...deck.commanders].map((c) => c.name));
  const byName = new Map();
  pool.forEach((c) => { if (!byName.has(c.name)) byName.set(c.name, c); byName.set(c.name.split(' // ')[0], c); });
  const cands = [...new Set(byName.values())]
    .filter((c) => !used.has(c.name) && !isBasic(c) && (c.legal ? c.legal === 'legal' : true));
  const add = [];
  // v63: le carte che ammettono più copie (Nazgûl, Relentless Rats…) entrano con le copie del mazzo medio,
  // senza superare il massimo della carta né i posti liberi; se il mazzo medio non le ha, una copia.
  const avgQty = new Map(avg.map((a) => [a.name, a.qty]));
  const copies = (c) => {
    const max = maxCopies(c);
    if (isBasic(c) || max <= 1) return 1;
    const q = avgQty.get(c.name) || avgQty.get(c.name.split(' // ')[0]) || 1;
    return Math.max(1, Math.min(q, max, room));
  };
  const addCard = (c, why, qty = copies(c)) => {
    const ex = add.find((a) => a.card.name === c.name);
    if (ex) ex.qty += qty; else add.push({ card: c, qty, why });
    if (!isBasic(c)) used.add(c.name);
    bump(c, qty);
    room -= qty;
  };
  const free = (c) => !used.has(c.name);

  // 2. terre: mazzo senza terre -> prima le base del mazzo medio con le loro quantità;
  //    poi le non base (vedi sotto); se mancano ancora, altre base a giro.
  //    fresh = mazzo nuovo del su misura: le base del mazzo medio anche se ci sono già terre bloccate dall'utente.
  const basics = avg.map((a) => ({ card: byName.get(a.name), qty: a.qty })).filter((b) => b.card && isBasic(b.card));
  if (before.land === 0 || fresh) {
    basics.forEach((b) => {
      const q = Math.min(b.qty, lim('land') - now.land, room);
      if (q > 0) addCard(b.card, 'basic', q);
    });
  }
  // poi le non base del mazzo medio giocate da almeno FILL_LAND_AVG_MIN% dei mazzi, dalla più giocata:
  // le terre che giocano quasi tutti (Command Tower) hanno poca sinergia e altrimenti restavano fuori dietro le sinergiche
  const candSet = new Set(cands);
  avg.map((a) => byName.get(a.name))
    .filter((c) => c && candSet.has(c) && isLand(c) && inc(c) >= CONFIG.FILL_LAND_AVG_MIN).sort(byPop).forEach((c) => {
    if (now.land < lim('land') && room > 0 && free(c)) addCard(c, 'land');
  });
  // v74: poi le altre terre non base in ordine di percentuale + sinergia EDHREC; quelle che entrano sempre tappate
  // perdono FILL_TAPPED_PENALTY punti. Al massimo FILL_COLORLESS_LANDS terre che non danno i colori del mazzo.
  // Prima (fino alla v73) solo per sinergia: nei bracket bassi passavano davanti le terre dei mazzi precostruiti
  // (molti mazzi EDHREC partono da lì) e restavano fuori fetch e battle land; la sola percentuale invece nei
  // bracket alti preferiva le terre economiche alle dual e a Mana Confluence.
  const ids = deckIdentity(deck);
  const colorless = (c) => Array.isArray(c.produced_mana) && !sourceColors(c, ids).colors.length;
  let clLeft = CONFIG.FILL_COLORLESS_LANDS - deck.cards.filter((c) => isLand(c) && !isBasic(c) && colorless(c)).length
    - add.filter((a) => isLand(a.card) && colorless(a.card)).length;
  const landScore = (c) => inc(c) + (meta(c).synergy ?? 0) - (entersTapped(c) ? CONFIG.FILL_TAPPED_PENALTY : 0);
  cands.filter(isLand).sort((a, b) => landScore(b) - landScore(a)).forEach((c) => {
    if (now.land >= lim('land') || room <= 0 || !free(c)) return;
    if (colorless(c)) { if (clLeft <= 0) return; clLeft--; }
    addCard(c, 'land');
  });
  const basicPool = basics.length ? basics.map((b) => b.card) : deck.cards.filter(isBasic);
  for (let i = 0; basicPool.length && now.land < lim('land') && room > 0; i++) addCard(basicPool[i % basicPool.length], 'basic');

  // 3. funzioni sotto l'obiettivo: le carte più giocate che le svolgono
  CONFIG.CATEGORIES.forEach(({ key }) => {
    cands.filter((c) => !isLand(c) && cats(c).includes(key)).sort(byPop).forEach((c) => {
      if (now[key] < lim(key) && room > 0 && free(c)) addCard(c, key);
    });
  });

  // 4. posti liberi: sinergiche, poi più giocate; salta le carte di voci già all'obiettivo
  cands.filter((c) => !isLand(c)).sort(bySyn).forEach((c) => {
    if (room <= 0 || !free(c)) return;
    if (cats(c).some((k) => k in now && now[k] >= lim(k))) return;
    addCard(c, isSyn(c) ? 'syn' : 'pop');
  });

  // 5. scambi suggeriti: per ogni funzione, la tua carta meno giocata contro la migliore rimasta fuori
  const removed = new Set(remove.map((r) => r.card.name));
  const swaps = [];
  CONFIG.CATEGORIES.forEach(({ key }) => {
    const worst = deck.cards.filter((c) => !isLand(c) && !removed.has(c.name) && cats(c).includes(key)).sort((a, b) => inc(a) - inc(b))[0];
    const best = cands.filter((c) => !isLand(c) && free(c) && cats(c).includes(key)).sort(byPop)[0];
    if (!worst || !best || inc(best) - inc(worst) < swapGap) return;
    if (swaps.some((s) => s.out.name === worst.name || s.in.name === best.name)) return;
    swaps.push({ key, out: worst, in: best });
  });

  return { before, after: now, add, remove, swaps, left: Math.max(0, room) };
}
