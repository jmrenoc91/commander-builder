// Salvataggio locale (localStorage) di mazzi, impostazioni e traduzioni italiane.
import { CONFIG } from './config.js';

const KEYS = { decks: 'cb.decks', settings: 'cb.settings', it: 'cb.it' };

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

let decks = load(KEYS.decks, []);
let settings = { lang: 'en', view: 'list', ...load(KEYS.settings, {}) };
let itCache = load(KEYS.it, {});

export const getDecks = () => decks;
export const getDeck = (id) => decks.find((d) => d.id === id) || null;

export function saveDecks() {
  return save(KEYS.decks, decks);
}

export function createDeck(name) {
  const deck = {
    id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: name || 'Nuovo mazzo',
    commanders: [],
    cards: [],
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
