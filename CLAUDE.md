# Commander Builder: note per Claude

Deck builder per Magic Commander (EDH) in stile ManaBox, fatto per Rabbit. È una PWA in JavaScript vanilla, senza build, pubblicata con GitHub Pages da `main` (cartella root):
https://jmrenoc91.github.io/commander-builder/ — Rabbit la usa installata sul telefono Android.

## Come lavorare

- **Lingua:** parlare in italiano. Commenti e testi dell'interfaccia in italiano; le carte restano in inglese, con il tasto IT per la traduzione.
- **Spiegazioni:** spiegare ogni modifica al codice. Rabbit prova tutto dal telefono e nota subito le regressioni.
- **Rilascio:** commit e push diretti su `main` (`git -c push.negotiate=true push`). A ogni rilascio:
  - aumentare `VERSION` in `sw.js`;
  - aumentare `APP_VERSION` in `js/config.js`, il numero che compare nel menu ⋯ della home;
  - far girare `npm test` (`node --test`, test in `tests/logic.test.mjs`).
- **Sandbox:** dal workspace api.scryfall.com e json.edhrec.com di solito non sono raggiungibili. L'interfaccia si prova con Playwright e risposte simulate. La logica pura sta in `js/rules.js` e `js/deckio.js`, testabili con Node.
- **GitHub:** le impostazioni del repo, comprese Pages, le cambia Rabbit.
- **Parametri:** tempi e limiti regolabili stanno in cima a `js/config.js`. Rabbit preferisce i tempi come coppie, es. `API_GAP_MS: [100, 1000]`.
- **Fine di ogni lavoro:** aggiornare questo file (stato e storico) e la memoria del progetto, così Rabbit può fare clear della chat.

## Struttura

| File | Cosa fa |
| --- | --- |
| `index.html`, `css/style.css` | Pagina unica, tema scuro pensato per il telefono |
| `sw.js` | Service worker: app shell network-first senza cache HTTP, immagini Scryfall cache-first (max 400), ricarica quando arriva una nuova versione |
| `js/config.js` | Parametri: coda API, debounce, ore prezzi, categorie di funzione con fasce consigliate, cache EDHREC, mano iniziale |
| `js/api.js` | Scryfall con coda a due corsie (alta: ricerca, idee, import; bassa: prezzi, nomi IT); le richieste partono distanziate senza aspettare la precedente. `slim()` riduce le carte. EDHREC: `edhrecPage(nomi, sub)` (sub = '', 'budget', 'expensive' o slug di un tema), `edhrecAverage()` |
| `js/edhrec.js` | Logica pura EDHREC: `edhrecSlug`, `parsePage` (liste, temi, tipi medi, numero mazzi), `parseAverageDeck`, `pageIndex`/`lookup`, `sortIdeas`, `cutCandidates`, `gapSuggestions`, `typeComparison`, `averageDiff` |
| `js/rules.js` | Regole Commander (comandanti, partner/background, singleton, identità, bandite), statistiche, base di mana, mano di prova, `functionsOf()` (ramp/pescate/rimozioni/wipe/tutor/counter riconosciuti da regex sul testo oracle) |
| `js/deckio.js` | Import/export liste: Moxfield, Archidekt, MTGO, ManaBox (sezioni `[COMMANDER]`, `[CREATURE]`, `[MAYBEBOARD]`…) |
| `js/store.js` | localStorage: mazzi (`cb.decks`), impostazioni, cache italiano (`cb.it`, `cb.itn`), cache EDHREC (`cb.edh2`: pagine già lette, chiave = slug, slug/tema o `avg:slug`), backup/ripristino JSON |
| `js/app.js` | Interfaccia: home, schede del mazzo (Mazzo, Cerca, Idee, Stats, Controlli), scheda carta, mano di prova, menu |

### Modello dati del mazzo

`{ id, name, commanders: [carta], cards: [carta + qty, foil, catsManual?], maybe: [carta], createdAt, updatedAt, pricesAt }`

La carta è l'oggetto prodotto da `slim()`. `catsManual`, se presente, sostituisce le funzioni riconosciute in automatico. I mazzi salvati con versioni vecchie vanno sempre resi compatibili: `normalize()` in `store.js` aggiunge `maybe: []`.

## Funzioni presenti

- **Home:** mazzi, nuovo mazzo, import lista, ricerca globale, menu ⋯ con backup/ripristino e numero di versione.
- **Mazzo:**
  - lista o immagini, nomi EN/IT, raggruppamento per tipo o per funzione, sezione "Forse", mano di prova;
  - Cerca: filtri solo comandanti / colori del comandante / legali, ordinamento per popolarità EDHREC, ricerca anche col nome italiano;
  - Idee (EDHREC), tre viste:
    - Carte: liste per categoria con inclusione e sinergia, versione budget/costosa/per tema, ordinamento per popolarità/sinergia/prezzo;
    - Consigli: carte EDHREC per le funzioni scarse, tipi contro la media EDHREC, possibili tagli (carte meno giocate);
    - Mazzo medio: lista media EDHREC contro il mazzo, con "Completa fino a 100";
  - Stats: funzioni con fasce tipiche (con link ai Consigli se qualcuna è scarsa), curva, tipi, simboli, base di mana, carte più care;
  - Controlli.
- **Scheda carta:** EN/IT (stampa italiana), percentuale e sinergia EDHREC col comandante (se la pagina è in cache), prezzo Cardmarket normale e foil, stampe e artwork, quantità, foil, comandante, forse, funzioni correggibili a mano.
- **Menu del mazzo:** mano di prova, rinomina, condividi (`navigator.share`), esporta, aggiorna prezzi, elimina.

## Storico

- **v1:** PWA base: ricerca Scryfall, mazzi, scheda carta EN/IT, stampe, prezzi, statistiche, controlli, import/export.
- **v2:** Idee da EDHREC, mano di prova, lista forse, base di mana, italiano nella lista e in ricerca, backup e condivisione.
- **v3:** categorie di funzione.
- **v4–v5:**
  - fix dell'import ManaBox: le sezioni tra parentesi quadre diventavano carte senza nome e Scryfall rifiutava tutta la richiesta;
  - import con ripiego carta per carta;
  - service worker che aggira la cache HTTP.
- **v6:**
  - funzioni riconosciute in locale: le query `otag:` di Scryfall fallivano ed erano lente;
  - coda Scryfall più veloce e con priorità;
  - cache EDHREC di 3 giorni.

- **v7:** EDHREC più integrato:
  - temi, versione budget e costosa, sinergia e ordinamenti nella scheda Idee;
  - vista Consigli (funzioni scarse + carte EDHREC che le coprono, tipi contro la media, possibili tagli);
  - vista Mazzo medio con completamento fino a 100;
  - percentuale EDHREC nella scheda carta;
  - cache EDHREC con nuovo formato (`cb.edh2`, la vecchia `cb.edh` viene cancellata).
  - Formato JSON di EDHREC non verificabile dalla sandbox: i campi `panels.taglinks`, i conteggi per tipo in cima alla pagina e `deck` della lista media sono letti in modo difensivo (se mancano, la sezione non compare).

## Idee non ancora fatte

- Collezione/binder: carte possedute e mancanti per ogni mazzo.
- Combo da EDHREC (`/pages/combos/<slug>.json`) e comandanti simili.
