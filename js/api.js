// Accesso all'API di Scryfall, con coda per rispettare il limite di richieste.
import { CONFIG } from './config.js';
import { edhrecSlug, parsePage, parseAverageDeck } from './edhrec.js';
import { parseCombos, parseSpellbook, parseSpellbookAlmost } from './bracket.js';

const [GAP_MS, RETRY_MS] = CONFIG.API_GAP_MS;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Coda a due corsie: le richieste che stai aspettando tu (ricerca, idee, import) passano prima
// di quelle in sottofondo (prezzi, nomi italiani). Le richieste partono distanziate di GAP_MS,
// ma senza aspettare la risposta della precedente.
const lanes = { high: [], low: [] };
let pumping = false;
let lastStart = 0;

async function pump() {
  if (pumping) return;
  pumping = true;
  while (lanes.high.length || lanes.low.length) {
    const wait = lastStart + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    const job = lanes.high.shift() || lanes.low.shift();
    lastStart = Date.now();
    job.task().then(job.resolve, job.reject);
  }
  pumping = false;
}

function enqueue(task, low = false) {
  return new Promise((resolve, reject) => {
    lanes[low ? 'low' : 'high'].push({ task, resolve, reject });
    pump();
  });
}

async function request(url, options = {}, low = false, retried = false) {
  const { headers, ...rest } = options;
  const res = await enqueue(() => fetch(url, { ...rest, headers: { Accept: 'application/json', ...(headers || {}) } }), low);
  if (res.status === 429 && !retried) {
    await sleep(RETRY_MS);
    return request(url, options, low, true);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(body?.details || `Errore Scryfall ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return body;
}

const api = (path) => (path.startsWith('http') ? path : CONFIG.API_BASE + path);

// Versione ridotta della carta: solo ciò che serve, così il salvataggio locale resta leggero.
// Parti collegate che finiscono nella sezione Token: le pedine (component "token") e i segnalini di gioco
// che Scryfall collega come "combo_piece" con tipo Card, Emblem o Dungeon (Monarca, Iniziativa, dungeon,
// emblemi, Giorno/Notte, Benedizione della città, L'Anello, Energia, Velocità).
export const isTokenPart = (p) => p.component === 'token'
  || (p.component === 'combo_piece' && /^(Card|Emblem|Dungeon)\b/.test(p.type_line || ''));

export function slim(card) {
  const faces = card.card_faces || [];
  const faceImg = (i, size) => faces[i]?.image_uris?.[size];
  const img = (size) => card.image_uris?.[size] || faceImg(0, size) || null;
  return {
    id: card.id,
    oracle_id: card.oracle_id || faces[0]?.oracle_id,
    name: card.name,
    lang: card.lang,
    printed_name: card.printed_name || (faces.length ? faces.map((f) => f.printed_name || f.name).join(' // ') : null),
    mana_cost: card.mana_cost ?? faces.map((f) => f.mana_cost).filter(Boolean).join(' // '),
    cmc: card.cmc ?? 0,
    type_line: card.type_line || faces.map((f) => f.type_line).join(' // '),
    printed_type_line: card.printed_type_line || (faces.length ? faces.map((f) => f.printed_type_line || f.type_line).join(' // ') : null),
    oracle_text: card.oracle_text ?? faces.map((f) => f.oracle_text).join('\n—\n'),
    printed_text: card.printed_text || (faces.some((f) => f.printed_text) ? faces.map((f) => f.printed_text || '').join('\n—\n') : null),
    colors: card.colors || faces[0]?.colors || [],
    color_identity: card.color_identity || [],
    keywords: card.keywords || [],
    produced_mana: card.produced_mana || [],
    legal: card.legalities?.commander || 'not_legal',
    set: card.set,
    set_name: card.set_name,
    cn: card.collector_number,
    rarity: card.rarity,
    released: card.released_at,
    img: img('normal'),
    img_small: img('small'),
    art: card.image_uris?.art_crop || faceImg(0, 'art_crop') || null,
    illus: card.illustration_id || faces[0]?.illustration_id || null, // stesso disegno = stesso id
    img_back: card.image_uris ? null : faceImg(1, 'normal') || null,
    hires: !!card.highres_image,
    image_ok: card.image_status ? !['missing', 'placeholder'].includes(card.image_status) : true,
    eur: card.prices?.eur ?? null,
    eur_foil: card.prices?.eur_foil ?? null,
    cardmarket: card.purchase_uris?.cardmarket || null,
    scryfall: card.scryfall_uri || null,
    // id Scryfall delle pedine e dei segnalini che la carta crea (sezione Token)
    tok: [...new Set((card.all_parts || []).filter((p) => p.id !== card.id && isTokenPart(p)).map((p) => p.id))],
    pt: card.power != null ? `${card.power}/${card.toughness}` : faces[0]?.power != null ? `${faces[0].power}/${faces[0].toughness}` : null,
  };
}

// Ricerca con la sintassi di Scryfall. Nessun risultato = lista vuota (Scryfall risponde 404).
// multilingual: cerca anche tra le stampe in altre lingue (serve per i nomi italiani).
export async function search(query, { page = 1, order = 'edhrec', multilingual = false } = {}) {
  const params = new URLSearchParams({ q: query, page, order, unique: 'cards' });
  if (multilingual) params.set('include_multilingual', 'true');
  try {
    const r = await request(api(`/cards/search?${params}`));
    return { cards: r.data.map(slim), total: r.total_cards, hasMore: r.has_more };
  } catch (e) {
    if (e.status === 404) return { cards: [], total: 0, hasMore: false };
    throw e;
  }
}

async function searchAll(query, extra = {}, low = false) {
  const params = new URLSearchParams({ q: query, ...extra });
  let url = api(`/cards/search?${params}`);
  const out = [];
  try {
    while (url) {
      const r = await request(url, {}, low);
      out.push(...r.data.map(slim));
      url = r.has_more ? r.next_page : null;
    }
  } catch (e) {
    if (e.status !== 404) throw e;
  }
  return out;
}

// Tutte le stampe (e quindi tutti gli artwork) di una carta, dalla più recente.
export function prints(oracleId) {
  return searchAll(`oracleid:${oracleId}`, { unique: 'prints', order: 'released', dir: 'desc' });
}

// Versione della scelta della stampa italiana: le voci in cache con un'altra versione si riscaricano.
export const ITALIAN_V = 5;

// Parole inglesi frequenti nel testo delle regole e assenti in italiano: servono a riconoscere
// le stampe italiane che su Scryfall hanno il testo in inglese (es. EOC). Niente "creature": è anche italiano.
const EN_WORDS = /\b(the|you|your|target|add|each|this|with|and|from|may|when|whenever|card|cards|player)\b/gi;
const looksEnglish = (text, oracle) => text === oracle || (text.match(EN_WORDS) || []).length >= 2;

// Tra le stampe italiane (già ridotte con slim, dalla più recente): nome, tipo e testo italiani dalla più
// recente nitida, poi da una con un'immagine qualsiasi. Se a quella manca il tipo in italiano (Scryfall spesso non lo ha sulle stampe
// nuove) o il testo italiano (vuoto o in inglese), li prende dalla stampa italiana più recente che li ha.
// Se nessuna stampa ha il testo italiano (es. le carte nuove di EOE/EOC su Scryfall), printed_text è null
// (la scheda mostra il testo oracle inglese, aggiornato e con i simboli) e textEn = true: la voce in cache
// si riscarica ogni IT_RETRY_DAYS, così quando Scryfall aggiunge la traduzione l'app la trova.
// null se la lista è vuota.
export function pickItalian(list) {
  const best = list.find((c) => c.hires) || list.find((c) => c.image_ok) || list[0];
  if (!best) return null;
  const hasType = (c) => c.printed_type_line && c.printed_type_line !== c.type_line;
  const typed = hasType(best) ? best : list.find(hasType);
  // Stesso ripiego per il testo, quando manca o è in inglese.
  const hasText = (c) => c.printed_text && !looksEnglish(c.printed_text, c.oracle_text);
  const texted = hasText(best) ? best : list.find(hasText);
  return {
    ...best,
    printed_type_line: typed ? typed.printed_type_line : best.printed_type_line,
    printed_text: texted ? texted.printed_text : null,
    textEn: !texted && !!best.oracle_text,
    // Stampe italiane per set e numero, per mostrare l'immagine IT solo della stampa di cui si vede il prezzo:
    // itHi = nitide [set, numero, immagine, retro], itLow = "set:numero" con scansione sfocata.
    itHi: list.filter((c) => c.image_ok && c.hires).map((c) => [c.set, c.cn, c.img, c.img_back]),
    itLow: list.filter((c) => c.image_ok && !c.hires).map((c) => `${c.set}:${c.cn}`),
    itv: ITALIAN_V,
  };
}

// La stampa italiana da mostrare (vedi pickItalian), oppure null se la carta non esiste in italiano.
export async function italian(oracleId) {
  const list = await searchAll(`oracleid:${oracleId} lang:it`, {
    unique: 'prints', order: 'released', dir: 'desc', include_multilingual: 'true',
  });
  return pickItalian(list);
}

// Nomi italiani di molte carte insieme: { oracle_id: nome italiano | null }.
// Le query sono a gruppi, così 100 carte costano poche richieste.
export async function italianNames(oracleIds, groupSize = 15) {
  const out = {};
  for (let i = 0; i < oracleIds.length; i += groupSize) {
    const group = oracleIds.slice(i, i + groupSize);
    const q = `(${group.map((id) => `oracleid:${id}`).join(' or ')}) lang:it`;
    const found = await searchAll(q, { unique: 'cards', include_multilingual: 'true' }, true);
    group.forEach((id) => { out[id] = null; });
    found.forEach((c) => { if (c.printed_name) out[c.oracle_id] = c.printed_name; });
  }
  return out;
}

// Stampa più economica (prezzo Cardmarket normale) di ogni carta, per il budget del Nuovo mazzo su misura (v55).
// Scryfall sceglie con prefer:eur-low tra le stampe di carta; a gruppi di CHEAP_GROUP carte per ricerca.
// → Map oracle_id → carta ridotta (solo le carte che hanno una stampa con prezzo)
export async function cheapestPrints(oracleIds, groupSize = CONFIG.CHEAP_GROUP) {
  const out = new Map();
  for (let i = 0; i < oracleIds.length; i += groupSize) {
    const group = oracleIds.slice(i, i + groupSize);
    const q = `(${group.map((id) => `oracleid:${id}`).join(' or ')}) prefer:eur-low -is:digital`;
    (await searchAll(q, { unique: 'cards' })).forEach((c) => { if (c.eur) out.set(c.oracle_id, c); });
  }
  return out;
}

// ---------- EDHREC ----------
export { edhrecSlug } from './edhrec.js';

// Scarica un JSON di EDHREC seguendo i reindirizzamenti (nomi vecchi del comandante).
async function edhrecJson(path) {
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(CONFIG.EDHREC_BASE + path, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status === 404 ? 'Pagina non trovata su EDHREC' : `Errore EDHREC ${res.status}`);
    const data = await res.json();
    if (data?.redirect) { path = `/pages${data.redirect}.json`; continue; }
    return data;
  }
  throw new Error('EDHREC: troppi reindirizzamenti');
}

// Pagina qualsiasi di EDHREC (v47, Nuovo mazzo su misura): path = "commanders/upgraded", "average-decks/<slug>/core"…
export const edhrecGet = (path) => edhrecJson(`/pages/${path}.json`);

// Pagina del comandante; sub = '' (tutti i mazzi), 'budget', 'expensive' o lo slug di un tema.
export async function edhrecPage(commanderNames, sub = '') {
  const slug = edhrecSlug(commanderNames);
  return parsePage(await edhrecJson(`/pages/commanders/${slug}${sub ? `/${sub}` : ''}.json`));
}

// Lista media dei mazzi con questo comandante: [{ qty, name }].
export async function edhrecAverage(commanderNames) {
  return parseAverageDeck(await edhrecJson(`/pages/average-decks/${edhrecSlug(commanderNames)}.json`));
}

// Combo più giocate col comandante (v34, bracket): [{ cards, results, count }]. Senza pagina = nessuna combo.
export async function edhrecCombos(commanderNames) {
  try {
    return parseCombos(await edhrecJson(`/pages/combos/${edhrecSlug(commanderNames)}.json`));
  } catch (e) {
    if (/non trovata/.test(e.message)) return [];
    throw e;
  }
}

// Combo del mazzo da Commander Spellbook (v37), attraverso il ponte Cloudflare: { list: combo complete, almost: combo a cui
// manca una carta (v40) }, ognuna { cards, results, count, mana, how, pre, zones, missing? }.
export async function spellbookCombos(deck) {
  const row = (c) => ({ card: c.name, quantity: c.qty || 1 });
  const res = await fetch(`${CONFIG.SPELLBOOK_BASE}/find-my-combos/`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ commanders: deck.commanders.map(row), main: deck.cards.map(row) }),
    signal: AbortSignal.timeout(CONFIG.SPELLBOOK_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Errore Spellbook ${res.status}`);
  const json = await res.json();
  return { list: parseSpellbook(json), almost: parseSpellbookAlmost(json, deck) };
}

export async function named(name, fuzzy = false) {
  const params = new URLSearchParams({ [fuzzy ? 'fuzzy' : 'exact']: name });
  return slim(await request(api(`/cards/named?${params}`)));
}

// Fino a 75 carte per richiesta: identificatori {id}, {name} o {set, collector_number}.
// low = in sottofondo (es. aggiornamento prezzi), non deve rallentare quello che stai facendo.
export async function collection(identifiers, { low = false } = {}) {
  const found = [];
  const notFound = [];
  for (let i = 0; i < identifiers.length; i += CONFIG.COLLECTION_BATCH) {
    const batch = identifiers.slice(i, i + CONFIG.COLLECTION_BATCH);
    const r = await request(api('/cards/collection'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: batch }),
    }, low);
    found.push(...r.data.map(slim));
    notFound.push(...(r.not_found || []));
  }
  return { found, notFound };
}

export function symbolUrl(token) {
  // {W/U} -> WU.svg, {2/W} -> 2W.svg, {T} -> T.svg
  return CONFIG.SYMBOL_BASE + encodeURIComponent(token.replace(/[{}/]/g, '')) + '.svg';
}
