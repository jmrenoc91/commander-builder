// Parametri regolabili: tutti i tempi sono in millisecondi o ore.
export const CONFIG = {
  // Numero di versione mostrato nel menu ⋯ della home: serve a capire se il telefono ha l'ultima.
  APP_VERSION: '5',

  API_BASE: 'https://api.scryfall.com',
  SYMBOL_BASE: 'https://svgs.scryfall.io/card-symbols/',
  EDHREC_BASE: 'https://json.edhrec.com',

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
  // Quante carte per categoria mostrare nei suggerimenti EDHREC (Scryfall ne dà 75 per richiesta)
  EDHREC_PER_LIST: 60,
  // Categorie di funzione: etichette Tagger di Scryfall (otag:) e quante ne servono di solito in un mazzo Commander.
  // range = [minimo, massimo] consigliato, null = nessun obiettivo. Più etichette = basta una delle due.
  CATEGORIES: [
    { key: 'ramp', label: 'Ramp', tags: ['ramp'], range: [10, 12] },
    { key: 'draw', label: 'Pescate', tags: ['draw', 'card-advantage'], range: [10, 12] },
    { key: 'removal', label: 'Rimozioni', tags: ['removal'], range: [8, 10] },
    { key: 'wipe', label: 'Board wipe', tags: ['boardwipe', 'sweeper'], range: [2, 4] },
    { key: 'tutor', label: 'Tutor', tags: ['tutor'], range: null },
    { key: 'counter', label: 'Counter', tags: ['counterspell'], range: null },
  ],
  // Quante carte per richiesta quando chiedo le etichette (query più lunghe = meno richieste)
  TAG_GROUP: 40,

  // Mano iniziale della mano di prova
  HAND_SIZE: 7,
};
