// Salvataggio locale (localStorage) di mazzi, impostazioni e traduzioni italiane.
import { CONFIG } from './config.js';

const KEYS = { decks: 'cb.decks', settings: 'cb.settings', it: 'cb.it', itn: 'cb.itn', edh: 'cb.edh2', tok: 'cb.tok', sb: 'cb.sb' };

function load(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// I mazzi salvati con la versione precedente non hanno la lista "forse".
const normalize = (d) => ({ maybe: [], ...d });
let decks = load(KEYS.decks, []).map(normalize);
let settings = { lang: 'en', view: 'list', ...load(KEYS.settings, {}) };
let itCache = load(KEYS.it, {});
let itNames = load(KEYS.itn, {});
let edh = load(KEYS.edh, {});
let toks = load(KEYS.tok, {});
let sb = load(KEYS.sb, {});

export const getDecks = () => decks;
export const getDeck = (id) => decks.find((d) => d.id === id) || null;

// Memoria piena (v76): localStorage ha circa 5 milioni di caratteri per tutta l'app. Se i mazzi non ci stanno
// più, si svuotano le memorie che si possono riscaricare (EDHREC, traduzioni, pedine, combo) e si riprova.
// Se non basta ancora, onSaveFail avvisa (l'interfaccia mostra il messaggio): prima il salvataggio
// falliva in silenzio e le modifiche si perdevano chiudendo l'app.
let onSaveFail = () => {};
export function setSaveFail(fn) { onSaveFail = fn; }
export function dropCaches() {
  itCache = {}; itNames = {}; edh = {}; toks = {}; sb = {};
  for (const k of [KEYS.it, KEYS.itn, KEYS.edh, KEYS.tok, KEYS.sb]) {
    try { localStorage.removeItem(k); } catch { /* niente */ }
  }
}
export function saveDecks() {
  if (save(KEYS.decks, decks)) return true;
  dropCaches();
  if (save(KEYS.decks, decks)) return true;
  onSaveFail();
  return false;
}

export function createDeck(name) {
  const deck = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name || 'Nuovo mazzo',
    commanders: [],
    cards: [],
    maybe: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    pricesAt: Date.now(),
  };
  decks.unshift(deck);
  saveDecks();
  return deck;
}

export function touch(deck) {
  deck.updatedAt = Date.now();
  return saveDecks();
}

export function deleteDeck(id) {
  decks = decks.filter((d) => d.id !== id);
  saveDecks();
  if (sb[id]) { delete sb[id]; save(KEYS.sb, sb); }
}

export const getSetting = (k) => settings[k];
export function setSetting(k, v) {
  settings[k] = v;
  save(KEYS.settings, settings);
}

// undefined = mai cercata, null = nessuna stampa italiana, oggetto = carta italiana
export const getItalian = (oracleId) => itCache[oracleId];
export function setItalian(oracleId, card) {
  itCache[oracleId] = card ? { ...card, t: Date.now() } : null;
  const keys = Object.keys(itCache);
  if (keys.length > CONFIG.IT_CACHE_MAX) {
    keys
      .sort((a, b) => (itCache[a]?.t || 0) - (itCache[b]?.t || 0))
      .slice(0, keys.length - CONFIG.IT_CACHE_MAX)
      .forEach((k) => delete itCache[k]);
  }
  save(KEYS.it, itCache);
}

// Nomi italiani per la lista del mazzo: undefined = mai cercato, null = non esiste.
export const getItalianName = (oracleId) => itNames[oracleId];
export function setItalianNames(map) {
  Object.assign(itNames, map);
  const keys = Object.keys(itNames);
  if (keys.length > CONFIG.IT_CACHE_MAX * 4) keys.slice(0, keys.length - CONFIG.IT_CACHE_MAX * 4).forEach((k) => delete itNames[k]);
  save(KEYS.itn, itNames);
}

// ---------- backup ----------
export function backupJson() {
  return JSON.stringify({ app: 'commander-builder', version: 1, exportedAt: new Date().toISOString(), decks }, null, 1);
}

// Contenuto del mazzo in un numero: cambia con carte, quantità, stampe, foil e nome, non con i prezzi aggiornati da soli.
export function deckSig(d) {
  const line = (c) => [c.id, c.qty || 1, c.foil ? 1 : 0, (c.catsManual || ['-']).join('+')].join(':');
  const txt = [d.name, ...[d.commanders, d.cards, d.maybe || []].map((l) => l.map(line).sort().join('|'))].join('\n');
  let h = 0;
  for (let i = 0; i < txt.length; i++) h = (Math.imul(h, 31) + txt.charCodeAt(i)) | 0;
  return h;
}

// Ultimo backup salvato da questo telefono (v78): data e contenuto dei mazzi in quel momento.
export const markBackup = () => setSetting('backup', { t: Date.now(), sigs: Object.fromEntries(decks.map((d) => [d.id, deckSig(d)])) });
export function backupState() {
  const b = getSetting('backup');
  return b ? { t: b.t, changed: decks.filter((d) => b.sigs[d.id] !== deckSig(d)).length } : null;
}

// Unisce un backup: mazzi nuovi aggiunti, mazzi già presenti sostituiti solo se il backup è più recente.
export function restoreBackup(text) {
  const data = JSON.parse(text);
  if (data?.app !== 'commander-builder' || !Array.isArray(data.decks)) throw new Error('Non è un backup di EDH Lab');
  let added = 0;
  let updated = 0;
  data.decks.forEach((raw) => {
    if (!raw?.id || !Array.isArray(raw.cards) || !Array.isArray(raw.commanders)) return;
    const d = normalize(raw);
    const i = decks.findIndex((x) => x.id === d.id);
    if (i < 0) { decks.push(d); added += 1; }
    else if ((d.updatedAt || 0) > (decks[i].updatedAt || 0)) { decks[i] = d; updated += 1; }
  });
  decks.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  saveDecks();
  return { added, updated };
}

// Pagine EDHREC già scaricate (comandante, temi, lista media): si riusano per EDH_CACHE_DAYS giorni.
// La chiave è il percorso, es. "atraxa-praetors-voice/budget". La vecchia cache (cb.edh) aveva un altro formato.
try { localStorage.removeItem('cb.edh'); } catch { /* niente */ }
export function getEdhrec(key) {
  const e = edh[key];
  return e && Date.now() - e.t < CONFIG.EDH_CACHE_DAYS * 86400000 ? e.page : null;
}
export function setEdhrec(key, page) {
  edh[key] = { t: Date.now(), page };
  const keys = Object.keys(edh).sort((a, b) => edh[a].t - edh[b].t);
  keys.slice(0, Math.max(0, keys.length - CONFIG.EDH_CACHE_MAX)).forEach((k) => delete edh[k]);
  if (!save(KEYS.edh, edh)) { edh = { [key]: edh[key] }; save(KEYS.edh, edh); }
}

// Pedine e segnalini (sezione Token): id Scryfall → carta ridotta. Le più vecchie escono oltre TOKEN_CACHE_MAX.
export const getToken = (id) => toks[id] || null;
export function setTokens(list) {
  list.forEach((t) => { delete toks[t.id]; toks[t.id] = t; });
  const keys = Object.keys(toks);
  if (keys.length > CONFIG.TOKEN_CACHE_MAX) keys.slice(0, keys.length - CONFIG.TOKEN_CACHE_MAX).forEach((k) => delete toks[k]);
  save(KEYS.tok, toks);
}

// Combo da Commander Spellbook salvate per mazzo (v37): id del mazzo → { sig: carte del mazzo, t, list }.
export const getSpellbook = (id) => sb[id] || null;
export function setSpellbook(id, v) {
  sb[id] = { ...v, t: Date.now() };
  if (!save(KEYS.sb, sb)) { sb = { [id]: sb[id] }; save(KEYS.sb, sb); }
}
