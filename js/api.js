// Accesso all'API di Scryfall, con coda per rispettare il limite di richieste.
import { CONFIG } from './config.js';

const [GAP_MS, RETRY_MS] = CONFIG.API_GAP_MS;
let queue = Promise.resolve();
let lastCall = 0;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Le richieste passano una alla volta, distanziate di GAP_MS.
function enqueue(task) {
  const run = queue.then(async () => {
    const wait = lastCall + GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
    return task();
  });
  queue = run.catch(() => {});
  return run;
}

async function request(url, options = {}, retried = false) {
  const res = await enqueue(() =>
    fetch(url, { ...options, headers: { Accept: 'application/json', ...(options.headers || {}) } })
  );
  if (res.status === 429 && !retried) {
    await sleep(RETRY_MS);
    return request(url, options, true);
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
    img_back: card.image_uris ? null : faceImg(1, 'normal') || null,
    image_ok: card.image_status ? !['missing', 'placeholder'].includes(card.image_status) : true,
    eur: card.prices?.eur ?? null,
    eur_foil: card.prices?.eur_foil ?? null,
    cardmarket: card.purchase_uris?.cardmarket || null,
    scryfall: card.scryfall_uri || null,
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

async function searchAll(query, extra = {}) {
  const params = new URLSearchParams({ q: query, ...extra });
  let url = api(`/cards/search?${params}`);
  const out = [];
  try {
    while (url) {
      const r = await request(url);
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

// La stampa italiana più recente con un'immagine vera, oppure null se non esiste.
export async function italian(oracleId) {
  const list = await searchAll(`oracleid:${oracleId} lang:it`, {
    unique: 'prints', order: 'released', dir: 'desc', include_multilingual: 'true',
  });
  return list.find((c) => c.image_ok) || list[0] || null;
}

// Nomi italiani di molte carte insieme: { oracle_id: nome italiano | null }.
// Le query sono a gruppi, così 100 carte costano poche richieste.
export async function italianNames(oracleIds, groupSize = 15) {
  const out = {};
  for (let i = 0; i < oracleIds.length; i += groupSize) {
    const group = oracleIds.slice(i, i + groupSize);
    const q = `(${group.map((id) => `oracleid:${id}`).join(' or ')}) lang:it`;
    const found = await searchAll(q, { unique: 'cards', include_multilingual: 'true' });
    group.forEach((id) => { out[id] = null; });
    found.forEach((c) => { if (c.printed_name) out[c.oracle_id] = c.printed_name; });
  }
  return out;
}

// Categorie di funzione (ramp, pescate...) per molte carte: { oracle_id: ['ramp', 'draw'] }.
// Un'etichetta sconosciuta a Scryfall dà errore: la salto, così le altre categorie funzionano lo stesso.
export async function functionTags(oracleIds, categories, groupSize = CONFIG.TAG_GROUP) {
  const out = {};
  oracleIds.forEach((id) => { out[id] = []; });
  for (let i = 0; i < oracleIds.length; i += groupSize) {
    const ids = `(${oracleIds.slice(i, i + groupSize).map((id) => `oracleid:${id}`).join(' or ')})`;
    for (const cat of categories) {
      for (const tag of cat.tags) {
        let found = [];
        try { found = await searchAll(`${ids} otag:${tag}`, { unique: 'cards' }); } catch { found = []; }
        found.forEach((c) => {
          const list = out[c.oracle_id];
          if (list && !list.includes(cat.key)) list.push(cat.key);
        });
      }
    }
  }
  return out;
}

// Indirizzo EDHREC: "Atraxa, Praetors' Voice" -> "atraxa-praetors-voice". Due comandanti: in ordine alfabetico.
export function edhrecSlug(names) {
  return names
    .map((n) => n.split(' // ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      .replace(/['’,.!?:"]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''))
    .sort()
    .join('-');
}

const EDHREC_TITLES = {
  'New Cards': 'Nuove carte', 'High Synergy Cards': 'Alta sinergia', 'Top Cards': 'Più giocate',
  'Game Changers': 'Game Changer', Creatures: 'Creature', Instants: 'Istantanei', Sorceries: 'Stregonerie',
  'Utility Artifacts': 'Artefatti utili', Enchantments: 'Incantesimi', Battles: 'Battaglie',
  Planeswalkers: 'Planeswalker', 'Utility Lands': 'Terre utili', 'Mana Artifacts': 'Artefatti di mana', Lands: 'Terre',
};

// Pagina del comandante su EDHREC, divisa in categorie: [{ title, cards: [{ name, inclusion, synergy }] }]
export async function edhrec(commanderNames) {
  let path = `/pages/commanders/${edhrecSlug(commanderNames)}.json`;
  for (let hop = 0; hop < 2; hop++) {
    const res = await fetch(CONFIG.EDHREC_BASE + path, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(res.status === 404 ? 'Comandante non trovato su EDHREC' : `Errore EDHREC ${res.status}`);
    const data = await res.json();
    if (data.redirect) { path = `/pages${data.redirect}.json`; continue; }
    const lists = data.container?.json_dict?.cardlists || [];
    return lists
      .map((l) => ({
        title: EDHREC_TITLES[l.header] || l.header,
        cards: (l.cardviews || []).map((c) => ({
          name: c.name,
          inclusion: c.potential_decks ? Math.round((c.num_decks / c.potential_decks) * 100) : null,
          synergy: c.synergy != null ? Math.round(c.synergy * 100) : null,
        })),
      }))
      .filter((l) => l.cards.length);
  }
  throw new Error('EDHREC: troppi reindirizzamenti');
}

export async function named(name, fuzzy = false) {
  const params = new URLSearchParams({ [fuzzy ? 'fuzzy' : 'exact']: name });
  return slim(await request(api(`/cards/named?${params}`)));
}

// Fino a 75 carte per richiesta: identificatori {id}, {name} o {set, collector_number}.
export async function collection(identifiers) {
  const found = [];
  const notFound = [];
  for (let i = 0; i < identifiers.length; i += CONFIG.COLLECTION_BATCH) {
    const batch = identifiers.slice(i, i + CONFIG.COLLECTION_BATCH);
    const r = await request(api('/cards/collection'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: batch }),
    });
    found.push(...r.data.map(slim));
    notFound.push(...(r.not_found || []));
  }
  return { found, notFound };
}

export function symbolUrl(token) {
  // {W/U} -> WU.svg, {2/W} -> 2W.svg, {T} -> T.svg
  return CONFIG.SYMBOL_BASE + encodeURIComponent(token.replace(/[{}/]/g, '')) + '.svg';
}
