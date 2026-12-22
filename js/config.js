// Parametri regolabili: tutti i tempi sono in millisecondi o ore.
export const CONFIG = {
  // Numero di versione mostrato nel menu ⋯ della home: serve a capire se il telefono ha l'ultima.
  APP_VERSION: '79',

  API_BASE: 'https://api.scryfall.com',
  SYMBOL_BASE: 'https://svgs.scryfall.io/card-symbols/',
  EDHREC_BASE: 'https://json.edhrec.com',

  // Scryfall chiede al massimo ~10 richieste al secondo: (pausa tra l'avvio di due richieste, attesa dopo un 429)
  API_GAP_MS: [100, 1000],
  // Attesa dopo l'ultima lettera digitata prima di cercare
  SEARCH_DEBOUNCE_MS: 400,
  // Cerca: quante ricerche recenti ricordare, e sotto quante carte visibili (con le tue nascoste)
  // scaricare subito la pagina successiva dei risultati
  RECENT_SEARCHES: 8,
  SEARCH_MIN_SHOWN: 12,
  // Dopo quante ore i prezzi del mazzo vengono aggiornati da soli all'apertura
  PRICE_REFRESH_HOURS: 24,
  // Swipe nella scheda carta: spostamento minimo del dito in pixel, e quante volte deve essere
  // più orizzontale che verticale (più alto = meno cambi di carta per sbaglio mentre si scorre)
  SWIPE_MIN_PX: 60,
  SWIPE_RATIO: 1.5,
  // Dopo uno swipe la carta nuova aspetta al massimo questo tempo che la sua immagine sia pronta,
  // così non compare il riquadro vuoto (con la rete lenta si cambia carta comunque)
  CARD_IMG_WAIT_MS: 250,
  // Swipe tra le carte: durata in ms dell'uscita della carta vecchia e dell'entrata della nuova
  CARD_SLIDE_MS: [140, 220],
  // Swipe agganciato (v67): durata in ms dell'arrivo dopo che si alza il dito (minima, massima: più veloce il dito, più breve;
  // dalla v68 l'arrivo parte alla velocità del dito e frena piano)
  CARD_SWIPE_MS: [180, 420],
  // Carosello della scheda carta (v68): dopo quanti ms di riposo si preparano la carta prima e quella dopo
  CAROUSEL_IDLE_MS: 120,
  // Frecce ‹ › della scheda carta: velocità di partenza dell'arrivo, come un dito (px/ms)
  ARROW_SPEED: 3,
  // Colpo rapido: velocità minima del dito (px/ms) e spostamento minimo (px) per cambiare carta anche con un gesto corto
  FLICK: [0.5, 25],
  // Effetto 3D dello swipe a carta tutta di lato: gradi di rotazione, quanto si rimpicciolisce, quanto sfuma
  SWIPE_3D: [28, 0.12, 0.5],
  // Durata dei messaggi a comparsa (toast)
  TOAST_MS: 2200,

  // Scryfall accetta al massimo 75 carte per richiesta /cards/collection
  COLLECTION_BATCH: 75,
  // Quante traduzioni italiane tenere in cache sul dispositivo
  IT_CACHE_MAX: 600,
  // Ogni quanti giorni riprovare a scaricare la traduzione delle carte che su Scryfall non hanno il testo
  // italiano (es. Edge of Eternities): quando Scryfall lo aggiunge, l'app lo trova da sola
  IT_RETRY_DAYS: 7,
  // Quante pedine e segnalini (sezione Token) tenere in cache sul dispositivo
  TOKEN_CACHE_MAX: 400,

  DECK_SIZE: 100,
  // Quante carte per categoria mostrare nei suggerimenti EDHREC (Scryfall ne dà 75 per richiesta)
  EDHREC_PER_LIST: 60,
  // Categorie di funzione, riconosciute dal testo delle carte (js/rules.js, functionsOf).
  // range = [minimo, massimo] consigliato, null = nessun obiettivo.
  CATEGORIES: [
    { key: 'rocks', label: 'Rocce di mana', range: [4, 6] },
    { key: 'ramp', label: 'Altro ramp', range: [5, 7] },
    { key: 'draw', label: 'Pescate', range: [10, 12] },
    { key: 'removal', label: 'Rimozioni', range: [8, 10] },
    { key: 'wipe', label: 'Wipe', range: [2, 4] },
    { key: 'tutor', label: 'Tutor', range: null },
    { key: 'counter', label: 'Counter', range: null },
  ],
  // Per quanti giorni riusare i suggerimenti EDHREC già scaricati, e quante pagine tenere (comandanti + temi)
  EDH_CACHE_DAYS: 3,
  EDH_CACHE_MAX: 25,
  // Consigli: quante carte EDHREC (le più giocate) scaricare da Scryfall per cercare ramp, pescate...
  EDHREC_SMART_POOL: 150,
  // Consigli: carte proposte per ogni funzione scarsa, e quante possibili carte da tagliare mostrare
  EDHREC_PER_GAP: 8,
  EDHREC_CUTS: 12,
  // Su misura (planFill): quante carte EDHREC (le più giocate) scaricare come candidate,
  // sinergia minima (%) per considerare una carta "sinergica" col comandante,
  // e di quanti punti di inclusione una carta deve superare la tua per proporre lo scambio.
  FILL_POOL: 300,
  FILL_SYNERGY_MIN: 10,
  // Nuovo mazzo su misura: le terre non base del mazzo medio giocate almeno da questa percentuale di mazzi entrano per prime
  FILL_LAND_AVG_MIN: 60,
  // v74: terre non base in ordine di percentuale + sinergia EDHREC; quelle che entrano sempre tappate perdono
  // FILL_TAPPED_PENALTY punti; al massimo FILL_COLORLESS_LANDS terre che non danno i colori del mazzo.
  FILL_TAPPED_PENALTY: 15,
  FILL_COLORLESS_LANDS: 3,
  FILL_SWAP_GAP: 20,
  // Nuovo mazzo su misura (v47): quanti comandanti mostrare nella classifica EDHREC del bracket (EDHREC ne dà 100);
  // sotto quanti mazzi del bracket per uno stile si usano tutti i mazzi di quello stile (togliendo le carte che il
  // bracket non ammette); quante volte al massimo rifare il mazzo per togliere le combo da 2 carte trovate da Spellbook.
  TAILOR_RANKING: 40,
  TAILOR_MIN_DECKS: 20,
  TAILOR_COMBO_ROUNDS: 8,
  // carte proposte da "Scambia" nell'anteprima del Nuovo mazzo su misura (v54)
  TAILOR_SWAP_ALTS: 8,
  // Combo per chiudere (v57, bracket 4–5): quante combo proporre e percentuale minima del pezzo meno giocato
  TAILOR_CLOSE_COMBOS: 4,
  TAILOR_CLOSE_MIN_PCT: 1,
  // Coppie partner proposte dalla ricerca del comandante prima di "Mostra le altre" (v59)
  TAILOR_PAIRS: 5,
  // Budget del Nuovo mazzo su misura (v55): scelte in € per le 99 carte e per carta; quante sostituzioni al massimo;
  // quante carte per ricerca quando si cercano le stampe più economiche su Scryfall (la ricerca non può superare circa 1000 caratteri)
  BUDGET_TOTALS: [100, 250, 500],
  BUDGET_PER_CARD: [2, 5, 10, 20],
  BUDGET_ROUNDS: 150,
  CHEAP_GROUP: 18,

  // Bracket (v34): combo pronta entro il turno T in almeno questa quota di partite = troppo veloce per il bracket 3
  // (calibrato su 80 mazzi medi EDHREC, bozzetti/bracket/calibrazione/), e quante partite simulare.
  BRACKET_FAST: [6, 0.25],
  // Quota media di partite con una combo pronta entro il turno T nei mazzi medi EDHREC per bracket (simulazione v38),
  // per confrontare la velocità dei mazzi che sono già 4 o 5 per le regole.
  BRACKET_SPEED_AVG: { 3: 0.15, 4: 0.31, 5: 0.42 },
  BRACKET_GAMES: 2000,
  // Combo da Commander Spellbook (v37) attraverso il ponte Cloudflare (ponte/worker.js): si richiedono quando cambiano
  // le carte del mazzo o dopo SPELLBOOK_CACHE_DAYS giorni; se il ponte non risponde entro SPELLBOOK_TIMEOUT_MS si usa EDHREC.
  SPELLBOOK_BASE: 'https://cb-spellbook.j-minotti.workers.dev',
  SPELLBOOK_CACHE_DAYS: 7,
  SPELLBOOK_TIMEOUT_MS: 15000,

  // Mano iniziale della mano di prova
  HAND_SIZE: 7,

  // Testata del mazzo (v19)
  // Terre consigliate [minimo, massimo]: l'anello "Terre" si riempie fino al minimo.
  LANDS_RANGE: [35, 38],
  // Dopo quanti pixel di scorrimento la barra in alto diventa scura e mostra nome e prezzo
  HERO_SCROLLED_PX: 260,
  // Inclinazione massima della carta del comandante in gradi: (avanti/indietro, destra/sinistra)
  TILT_MAX_DEG: [10, 14],
  // Gesti sulla lista (v21): (pixel di swipe per aprire le azioni, larghezza di ogni azione)
  ROW_SWIPE_PX: [60, 70],
  // Quanto tenere premuto per l'anteprima della carta
  LONG_PRESS_MS: 450,
  // Durata del messaggio con "Annulla" dopo aver tolto o spostato una carta
  UNDO_MS: 5000,
  STORAGE_WARN_MS: 12000, // avviso "Memoria piena" quando i mazzi non si possono salvare (v76)
  // Durata dell'entrata animata all'apertura del mazzo: (conteggio dei numeri, cascata di barre e anelli)
  INTRO_MS: [900, 1100],
};
