// Parametri regolabili: tutti i tempi sono in millisecondi o ore.
export const CONFIG = {
  API_BASE: 'https://api.scryfall.com',
  SYMBOL_BASE: 'https://svgs.scryfall.io/card-symbols/',

  // Scryfall chiede al massimo ~10 richieste al secondo: (pausa tra richieste, attesa dopo un 429)
  API_GAP_MS: [110, 1000],
  // Attesa dopo l'ultima lettera digitata prima di cercare
  SEARCH_DEBOUNCE_MS: 400,
  // Dopo quante ore i prezzi del mazzo vengono aggiornati da soli all'apertura
  PRICE_REFRESH_HOURS: 24,
  // Durata dei messaggi a comparsa (toast)
  TOAST_MS: 2200,

  // Scryfall accetta al massimo 75 carte per richiesta /cards/collection
  COLLECTION_BATCH: 75,
  // Quante traduzioni italiane tenere in cache sul dispositivo
  IT_CACHE_MAX: 600,

  DECK_SIZE: 100,
};
