// Logica pura sui dati EDHREC: lettura delle pagine, temi, consigli sul mazzo.
// Niente rete qui dentro (la fa api.js), così si prova con Node.
import { CONFIG } from './config.js';
import { functionCounts, isBasic, mainType } from './rules.js';

// Indirizzo EDHREC: "Atraxa, Praetors' Voice" -> "atraxa-praetors-voice". Due comandanti: in ordine alfabetico.
export function edhrecSlug(names) {
  return names
    .map((n) => n.split(' // ')[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/['’,.!?:"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
    .sort()
    .join('-');
}

const TITLES = {
  'New Cards': 'Nuove carte', 'High Synergy Cards': 'Alta sinergia', 'Top Cards': 'Più giocate',
  'Game Changers': 'Game Changer', 'High Lift Cards': 'Carte trainanti', Creatures: 'Creature', Instants: 'Istantanei', Sorceries: 'Stregonerie',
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
