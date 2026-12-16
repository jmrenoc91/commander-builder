# Commander Builder: note per Claude

Deck builder per Magic Commander (EDH) in stile ManaBox, fatto per Rabbit. È una PWA in JavaScript vanilla, senza build, pubblicata con GitHub Pages da `main` (cartella root):
https://jmrenoc91.github.io/commander-builder/ — Rabbit la usa installata sul telefono Android.

## Come lavorare

- **Lingua:** parlare in italiano. Commenti e testi dell'interfaccia in italiano; le carte restano in inglese, con il tasto IT per la traduzione.
- **Spiegazioni:** spiegare ogni modifica al codice. Rabbit prova tutto dal telefono e nota subito le regressioni.
- **Prima si discute, poi si modifica:** prima di qualsiasi modifica al codice, proporre a Rabbit idee e suggerimenti, con pro e contro, e aspettare il via. Vale anche per i bug trovati durante il lavoro: si segnalano e si propone la correzione, senza farla di propria iniziativa.
- **Modifiche grafiche:** prima di farle, preparare un bozzetto che mostri il risultato finito. Di solito è uno screenshot a misura di telefono (Playwright, viewport circa 412×900, deviceScaleFactor 2) della pagina con la modifica applicata su dati realistici, inviato a Rabbit. Si procede solo dopo la sua approvazione.
- **Rilascio:** commit e push diretti su `main` (`git -c push.negotiate=true push`). A ogni rilascio:
  - aumentare `VERSION` in `sw.js`;
  - aumentare `APP_VERSION` in `js/config.js`, il numero che compare nel menu ⋯ della home;
  - far girare `npm test` (`node --test`, test in `tests/logic.test.mjs`).
- **Sandbox:** nell'ambiente cloud "commander-builder" api.scryfall.com e json.edhrec.com sono raggiungibili, quindi si può provare l'interfaccia con Playwright sui dati veri. Dalla v14 sono raggiungibili anche le immagini (cards.scryfall.io, svgs.scryfall.io), utili per i bozzetti. In altri ambienti si usano risposte simulate. La logica pura sta in `js/rules.js` e `js/deckio.js`, testabili con Node.
- **GitHub:** le impostazioni del repo, comprese Pages, le cambia Rabbit.
- **Parametri:** tempi e limiti regolabili stanno in cima a `js/config.js`. Rabbit preferisce i tempi come coppie, es. `API_GAP_MS: [100, 1000]`.
- **Fine di ogni lavoro:** aggiornare questo file (stato e storico) e la memoria del progetto, così Rabbit può fare clear della chat.

## Struttura

| File | Cosa fa |
| --- | --- |
| `index.html`, `css/style.css` | Pagina unica, tema scuro pensato per il telefono |
| `sw.js` | Service worker: app shell network-first senza cache HTTP, immagini Scryfall cache-first (max 400), ricarica quando arriva una nuova versione |
| `js/config.js` | Parametri: coda API, debounce, ore prezzi, categorie di funzione con fasce consigliate, cache EDHREC, mano iniziale |
| `js/api.js` | Scryfall con coda a due corsie (alta: ricerca, idee, import; bassa: prezzi, nomi IT); le richieste partono distanziate senza aspettare la precedente. `slim()` riduce le carte (dalla v23 anche `tok`, id delle pedine e dei segnalini collegati, e `pt`); `isTokenPart`. EDHREC: `edhrecPage(nomi, sub)` (sub = '', 'budget', 'expensive' o slug di un tema), `edhrecAverage()`, `edhrecCombos()`. Spellbook (v37): `spellbookCombos(mazzo)` → POST `/find-my-combos/` attraverso il ponte (`SPELLBOOK_BASE`) |
| `js/edhrec.js` | Logica pura EDHREC: `TITLES` (nomi italiani delle liste), `edhrecSlug`, `parsePage` (liste, temi, tipi medi, numero mazzi), `parseAverageDeck` (formato vero: `deck.cards = { Tipo: [[nome, qta]] }`), `pageIndex`/`lookup`, `sortIdeas`, `cutCandidates`, `gapSuggestions`, `typeComparison`, `averageDiff`; Completa su misura: `FILL_KEYS`, `fillCounts`, `averageTargets`, `planFill` |
| `js/rules.js` | Regole Commander (comandanti, partner/background, singleton, identità, bandite), statistiche (`typeCurve`: curva creature/altre magie, v32), base di mana, mano di prova, sezione Token (`tokenGroups`, `tokenName`, `tokenImg`, `tokenSub`), `functionsOf()` (rocce di mana/altro ramp/pescate/rimozioni/wipe/tutor/counter riconosciuti da regex sul testo oracle; rocce = artefatti non creatura che producono mana), scheda Cerca (`searchQuery`, `SEARCH_TYPES`, `SEARCH_SORTS`, `pushRecent`, `decksWith`) |
| `js/bracket.js` | Bracket (v34), logica pura: `BRACKETS` (nomi e testi), `GAME_CHANGERS` (59, nome → categoria, `GC_CATS`), `MASS_LAND_DENIAL` (110, da `otag:mass-land-denial`), `givesExtraTurn`, combo EDHREC (`parseCombos`) e Spellbook (`parseSpellbook`, v37: `results.included`, stesso formato `{ cards, results, count }` + `mana`), `deckCombos`, `comboText` = cosa fa in italiano, modello del mana (`manaInfo`), simulazione con seme (`simulate`), `bracketReport` |
| `js/deckio.js` | Import/export liste: Moxfield, Archidekt, MTGO, ManaBox (sezioni `[COMMANDER]`, `[CREATURE]`, `[MAYBEBOARD]`…) |
| `js/store.js` | localStorage: mazzi (`cb.decks`), impostazioni, cache italiano (`cb.it`, `cb.itn`), cache EDHREC (`cb.edh2`: pagine già lette, chiave = slug, slug/tema o `avg:slug`), cache delle pedine (`cb.tok`: id Scryfall → carta ridotta, max `TOKEN_CACHE_MAX`), combo Spellbook per mazzo (`cb.sb`: id del mazzo → `{ sig, t, list }`, v37, cancellate con il mazzo, non nel backup), backup/ripristino JSON |
| `js/app.js` | Interfaccia: home, testata del mazzo (`deckHeadHtml`, `dashHtml`), schede del mazzo (Mazzo, Cerca, Idee, Stats, Controlli), pannello Vista, scheda carta, mano di prova, menu |
| `ponte/worker.js` | Ponte Cloudflare Worker verso Commander Spellbook (v37): non fa parte dell'app, Rabbit lo incolla nell'editor di Cloudflare |
| `fonts/` | Inter (testo) e Cinzel (titoli), solo caratteri latini, con le licenze OFL; in cache nel service worker |

### Modello dati del mazzo

`{ id, name, commanders: [carta], cards: [carta + qty, foil, catsManual?], maybe: [carta], createdAt, updatedAt, openedAt?, pricesAt }` (`openedAt` dalla v30)

La carta ha `tok` (id delle pedine) dalla v23: le carte salvate prima non ce l'hanno e `ensureTokens` lo scarica una volta sola.

La carta è l'oggetto prodotto da `slim()`. `catsManual`, se presente, sostituisce le funzioni riconosciute in automatico. I mazzi salvati con versioni vecchie vanno sempre resi compatibili: `normalize()` in `store.js` aggiunge `maybe: []`.

## Funzioni presenti

- **Home** (v30, dal bozzetto in `bozzetti/home/`: `decks.mjs` prepara i mazzi, `mock3.mjs` + `home*.css` → screenshot):
  - copertina col mazzo usato per ultimo (`deckActivity` = max di `openedAt` e `updatedAt`; `openedAt` si salva in `renderDeck` all'apertura, senza toccare `updatedAt`): arte del comandante a tutta larghezza dietro al titolo, etichetta "Aperto/Modificato N fa" (`timeAgo`), pips, nome in Cinzel, carte e valore, pulsante "Continua" nei colori del mazzo, carta del comandante in 3D (`.cardwrap`/`.card3d` della testata, quindi giroscopio, dito e riflesso; partner a ventaglio); la stessa arte sfocata dietro la pagina;
  - pannello "Stato del mazzo" (`deckState` in `rules.js`): anelli Terre/Rocce/Ramp/Pescate/Rimozioni/Wipe, anello pieno = massimo della fascia, parte chiara del bordo = fascia, tutti in argento dalla v32 (prima verde/giallo/azzurro): lo stato lo dice l'etichetta spunta/−N/+N; "N su 6 nella fascia tipica"; riga "Da rinforzare: …" → Idee › Consigli del mazzo (`nextIdeasView`); toccando un anello si apre la lista per funzione su quella sezione (come la testata). Il pannello non c'è se il mazzo non ha carte;
  - barra "Cerca una carta" (ricerca globale), "Altri mazzi" con ordinamento Recenti/Nome/Valore (impostazione `homeSort`, menu `.h-pop`, `sortDecks`); righe di vetro con arte del comandante che sfuma (due arti con taglio diagonale per i partner), linea dei colori, nome, comandante, pips, "N/100" (giallo e barra di avanzamento se incompleto), prezzo, "N fa";
  - barra fissa in basso con Nuovo mazzo e Importa lista; senza mazzi: tre carte a ventaglio e "Il tuo primo mazzo";
  - entrata animata (testo, carta, anelli che si riempiono, righe in cascata) solo alla prima apertura dell'app (`homeIntroDone`), niente con `prefers-reduced-motion`;
  - menu ⋯ con backup/ripristino e numero di versione (finestra ancora nello stile vecchio).
- **Testata del mazzo** (v19, su tutte le schede): arte del comandante con parallasse e la stessa arte sfocata dietro tutta la pagina (`.ambient`); barra in alto trasparente che scorrendo diventa scura con nome e "100/100 · prezzo"; pips, nome del mazzo in Cinzel (toccandolo si rinomina), carte e valore con conteggio animato; carta del comandante in 3D (giroscopio e dito, riflesso foil, alone che respira; due carte con i partner; toccandola si apre la scheda). Riquadro di vetro con curva di mana a barre impilate creature (argento chiaro) / altre magie (grafite) (`typeCurve(deck, 6)`, dalla v32; prima per colore con `colorCurve`, rimasta in `rules.js`; altezza delle colonne in px, `--h`) e anelli Terre/Rocce/Ramp/Pescate/Rimozioni/Wipe in argento pieni fino al minimo della fascia (terre: `LANDS_RANGE`); toccando un anello si apre la lista per funzione su quella sezione. Colori del mazzo in `--c1`/`--c2` (`deckTint`). Schede a pillola ferme in alto con indicatore che scivola. Entrata animata solo all'apertura del mazzo (classi `intro`/`in`), niente animazioni con `prefers-reduced-motion`. Il riquadro non c'è se il mazzo non ha carte.
- **Mazzo:**
  - barra con "Filtra nel mazzo" (nomi EN e IT, `matchWords`, nasconde righe e sezioni senza ridisegnare), mano di prova e pannello Vista (Lingua, Lista/Immagini, Per tipo/Per funzione, Ordina Costo/Nome/Prezzo = impostazione `sort`, interruttore Sezione Forse = `showMaybe`);
  - sezioni (v20) con titolo in Cinzel, conteggio, ventaglio delle 3 carte più care, totale € (`sectionSummary`) e freccia per richiudere; le sezioni chiuse restano chiuse (impostazione `closed`, chiavi `type:Creature`, `func:draw`, `type:maybe`…), con il filtro attivo si riaprono; toccando un anello la sezione si apre;
  - righe (v20, `.crow`): art crop a destra che sfuma, linea del colore dell'identità a sinistra (`edgeColor`), nome (faccia davanti, `frontFace`) con "N×" se più copie, sottotipo (`subtypeOf`, il tipo se non c'è), costo di mana e prezzo in etichetta con "F" se foil; Forse più trasparente;
  - vista Immagini (v20, `.grid3`): 3 colonne, immagine `normal`, angoli veri della carta, bollino quantità nei colori del mazzo, prezzo sotto;
  - gesti (v21, `listGestures`): swipe a sinistra su una riga (`.rwrap` con `.acts` dietro, la riga scorre con `--x` e le azioni si scoprono con `clip-path`; soglie `ROW_SWIPE_PX`) → Copia (solo se si possono avere altre copie), Forse, Togli (o "−1" se più copie); nelle carte di Forse: Mazzo, Togli; il comandante non ha azioni (`rowActions` in `rules.js`). Una riga aperta si richiude al tocco successivo, che non apre la scheda. Pressione lunga (`LONG_PRESS_MS`) su righe e carte della griglia → anteprima (`peekCard`, sul body): sfondo sfocato, carta grande, set e prezzo, Scheda / Stampe (apre la scheda già sulle stampe, `openCard(..., { page: 'prints' })`) / Forse / Togli; si chiude toccando fuori o col tasto indietro (un passo nella cronologia). Dopo Forse/Togli/Mazzo messaggio con "Annulla" (`toast(msg, { label, fn })`, `UNDO_MS`), che rimette mazzo e Forse com'erano (`quickAction`);
  - nomi EN/IT, raggruppamento per tipo o per funzione, sezione "Forse", mano di prova;
  - Cerca (v31, dal bozzetto in `bozzetti/cerca/`: `mock.mjs` + `cerca.css`, `prima.mjs` = foto di prima):
    - barra ferma in alto (`.s-tools`): casella "Cerca una carta, anche in italiano" con la ✕, pulsante del pannello Filtri e vista, riga di riepilogo (`ctxHtml`: "12.855 carte · Colori di Etali · Legali · Più giocate prima") che apre il pannello, pillole per tipo da scorrere (`SEARCH_TYPES` in `rules.js` → `t:creature`…);
    - query in `searchQuery` (`rules.js`); con la casella vuota si vedono le più giocate (titolo "Più giocate nei tuoi colori", "Comandanti più giocati" o "Più giocate in Commander"), cercando "Risultati" col numero;
    - carte intere in 2 colonne come Idee (`.igrid`/`.icard`), sotto prezzo e "+" nei colori del mazzo; carte già nel mazzo con la spunta al posto del "+" (resta il "+" se se ne possono avere altre copie, es. terre base), segnalibro se in Forse; "+" → messaggio con Annulla; senza comandante il "+" su un possibile comandante lo imposta come prima;
    - pannello Filtri e vista: Ordina Popolarità/Nome/Costo/Prezzo (`SEARCH_SORTS`, impostazione `searchSort`, comune a mazzo e ricerca globale; prezzo = dalle più care), interruttori Colori del comandante, Legali, Solo comandanti, "Nascondi quelle già nel mazzo" (impostazione `searchHideOwned`; filtro in locale perché escludere i nomi nella query Scryfall non funziona; sotto `SEARCH_MIN_SHOWN` carte visibili si scarica subito la pagina dopo), aiuto sulla sintassi;
    - alla query si aggiunge sempre `prefer:default`: ordinando per prezzo Scryfall mostrerebbe la stampa più cara (giapponese, promo);
    - ricerca globale (`#/search`, `.gsearch`): titolo "Cerca" in Cinzel, stessa barra, sotto le carte prezzo e in quali tuoi mazzi c'è (`decksWith`: nome del mazzo o "In N mazzi" con il pallino del colore), niente "+"; casella vuota → ricerche recenti (impostazione `recentSearches`, `pushRecent`, max `RECENT_SEARCHES`; si salvano con Invio, aprendo una carta dei risultati o aggiungendola) e più giocate in Commander;
  - Idee (EDHREC), tre viste (Carte · Consigli · Mazzo medio, pillole più discrete delle schede principali, `.iseg`):
    - Carte (v26, dal bozzetto in `bozzetti/idee/`): barra "Filtra i suggerimenti" (nomi EN e IT, ridisegna solo `#ig`) + pannello Vista della scheda Idee (`ideasView`: Versione = tutti/budget/senza limiti/temi, Ordina popolarità/sinergia/prezzo, interruttore "Nascondi quelle già nel mazzo", spiegazione dei numeri); riga di riepilogo (`ctxText`) che apre il pannello; comandanti simili a tondini (`.simrow`, swipe tra loro); una categoria alla volta, titolo in Cinzel con "N di 13"; carte intere in 2 colonne (`.igrid`, immagine `normal`), sotto solo percentuale, sinergia (verde/grigia) e "+" nei colori del mazzo, segnalibro se in Forse, niente prezzo (scelta di Rabbit); "+" → messaggio con Annulla, la carta sparisce se le tue sono nascoste;
    - categorie dalla barra fissa in basso (`.catbar`: ‹ nome N ›, frecce = categoria precedente/successiva) o con lo swipe orizzontale sulle carte (dalla v28 anche nello spazio vuoto sotto la griglia: vale tutta la scheda dal titolo della categoria in giù, tranne barra e pannello delle categorie) (soglie `SWIPE_MIN_PX`/`SWIPE_RATIO`, la griglia segue il dito, ai bordi resiste); toccando il nome si apre il pannello delle categorie che esce dalla barra (`openCats`, `.catpop`: pillole su 2 colonne con le carte non ancora nel mazzo, spunta se le hai tutte; si chiude toccando fuori o col tasto indietro). Cambiando categoria si torna al titolo; il numero nella barra coincide col titolo (`catLeft`). Il messaggio sale sopra la barra (`body:has(.catbar) .toast`);
    - Consigli (v27, dal bozzetto in `bozzetti/consigli/`): un riquadro di vetro per ogni funzione scarsa (anello argento col conteggio, "Fascia tipica 10–12 · ne mancano 3") con le carte EDHREC intere in una striscia da scorrere a destra e sinistra (`.gstrip`, una carta e mezza visibile, puntini che seguono lo scorrimento; dopo un ridisegno la striscia resta dov'era, chiave `data-g`); tipi contro la media EDHREC a barre (barra argento del mazzo, lineetta bianca della media, etichetta spunta se entro 1, altrimenti −N/+N, dalla v32); possibili tagli come righe del Mazzo (`deckRow`) con la percentuale EDHREC al posto del prezzo ("non su EDHREC" in grigio);
    - Mazzo medio (v27): riquadro "N delle 100 carte della lista media" con barra e pulsante "Completa su misura" (vedi sotto); Ti mancano: carte intere in 2 colonne raggruppate per tipo, bollino "×3" per le copie; Tue scelte fuori dalla lista: righe come i tagli;
    - gesti (v27): righe di tagli e scelte fuori dalla lista con lo swipe a sinistra (Forse/Togli, `quickAction`) e la pressione lunga del Mazzo; pressione lunga sulle carte di Idee in tutte le viste → anteprima con Scheda / Forse / Aggiungi (`showPeek`, la parte comune con `peekCard`; `listGestures` accetta un `peek` diverso). Swipe nella scheda: le carte di una funzione dei Consigli scorrono tra loro (come i comandanti simili);
  - Stats (v32, dal bozzetto in `bozzetti/stats/`: `mock.mjs` + `stats.css`, variante `fc` argento), riquadri di vetro `.spanel` con titolo in Cinzel, tutto in argento (`--ag1`/`--ag2`):
    - numeri in alto: costo medio, terre (fascia), creature (% del mazzo), € a carta;
    - Funzioni: barre con la fascia tratteggiata (ogni barra con la sua scala, fascia a circa due terzi), "N / min–max" ed etichetta spunta/−N/+N, poi Tutor e Counter; toccando una riga si aprono i tondini delle carte (una funzione alla volta, `statsOpen`; per le terre le terre del mazzo), toccando un tondino si apre la scheda con lo swipe tra quelle carte; "Da rinforzare: …" → Idee › Consigli;
    - Curva di mana 0..7+ creature (argento chiaro) / altre magie (grafite) (`typeCurve`), linee guida ogni 5 e lineetta della media;
    - Tipi contro la media EDHREC (lineetta bianca, etichetta spunta se entro 1): la pagina del comandante si scarica da sola all'apertura di Stats (`loadStatsTypes` → `edhPage`, cache), poi si ridisegna solo `#st-types`; senza pagina solo i conteggi;
    - Colori: per ogni colore simbolo con alone, "Coperto"/"Poche terre", barre Nei costi / Terre (a righe) / Altre fonti; se le carte non sanno che mana producono si aggiornano da Scryfall;
    - tolte "Le più care" (scelta di Rabbit); le barre crescono da zero solo alla prima apertura della scheda (`.stats.grow`), niente con `prefers-reduced-motion`;
  - Controlli (v33, dal bozzetto in `bozzetti/controlli/`: `mock.mjs` + `controlli.css`), dati da `checkReport(deck, catsOf)` in `rules.js` (`validate` resta per il bollino degli errori sulla scheda):
    - esito in alto: "Pronto da giocare" (scudo argento) o "N problemi da sistemare" (alone rosso tenue), con regole rispettate e consigli;
    - Regole del formato (comandante, 100 carte, identità di colore, carte bandite, singleton), prima i problemi; spunta argento per quelle rispettate, croce rossa tenue (`--err`) per i problemi; sotto ogni problema le carte coinvolte come righe del Mazzo (`checkRow`: swipe Forse/Togli, pressione lunga, tocco → scheda con lo swipe tra le carte dello stesso problema; per le bandite "Bandita · sottotipo");
    - pulsanti nei colori del mazzo: "Completa su misura" se mancano carte (porta a Idee › Mazzo medio e apre la finestra da sola, `nextIdeasFill`/`st.autoFill`), "Sposta tutte in Forse" per le carte fuori identità (con Annulla);
    - Consigli (non obbligatori): poche terre, colori con poche terre, carte senza prezzo, riga "Da rinforzare" → Idee › Consigli;
    - riquadro Bracket (v34, deciso dall'app dalla v36; sotto l'esito, solo con un comandante; `bracketHtml`): scala 1–5 col bracket secondo l'app in argento (etichetta "App"; per 1–2 le caselle 1 e 2), verdetto col motivo e la riga in italiano; se il mazzo non ha 100 carte il bracket è provvisorio (casella tratteggiata, pillola "provvisorio", riga "Mancano N carte: il bracket può cambiare…", "bracket N provvisorio" nell'esito). Criteri neutri ("i" e pillola del bracket minimo) se alzano il bracket, spunta se no, prima quelli che lo alzano: Distruzione di terre, Combo da 2 carte, Game Changer (righe del Mazzo con "Categoria · Game Changer"), Turni extra; poi Combo da 3 o più carte (solo informazione) e Velocità stimata (barre T1–T10, soglia `BRACKET_FAST`, turno medio del comandante). Le sezioni delle combo partono chiuse (`brOpen`, solo in memoria); toccando una combo si apre la scheda del primo pezzo con lo swipe tra i pezzi. L'esito in alto mostra "bracket N". Combo da Commander Spellbook dalla v37 (`api.spellbookCombos` attraverso il ponte, tutte le combo complete nel mazzo), salvate per mazzo in `cb.sb` e richieste di nuovo solo se cambiano le carte (`cardsSig`) o dopo `SPELLBOOK_CACHE_DAYS`; mentre aggiorna restano le vecchie ("aggiorno…"); se Spellbook non risponde si tengono quelle salvate ("ora non risponde") o, senza niente di salvato, le combo EDHREC come prima (`api.edhrecCombos`, cache `combos:slug` in `cb.edh2`). Riga in fondo al riquadro con la fonte (`.bsrc`: "Combo da Commander Spellbook · controllate N fa" o "Spellbook non risponde: … EDHREC"). Simulazione dopo il disegno (`loadBracket`, `brData` per mazzo, rifatta se cambiano carte o combo), poi si ridisegna la scheda. Il bollino rosso conta solo le regole del formato. Niente bracket scelto dall'utente (scelta di Rabbit, v36): il campo `bracket` salvato dalla v34/v35 viene ignorato;
- **Completa su misura** (`planFill`, finestra `fillWizard` in `app.js`):
  - passo 1: obiettivo per voce (terre + funzioni), totale nel mazzo; si parte dai conteggi del mazzo medio EDHREC; voci sopra l'obiettivo segnalate; opzione "Fai spazio togliendo gli esuberi" (le carte tolte vanno in Forse);
  - ordine di riempimento: esuberi (esce una carta solo se nessuna sua voce scende sotto l'obiettivo, dalla meno giocata) → terre (mazzo senza terre: prima le base del mazzo medio con le loro quantità; poi non base sinergiche, poi più giocate; poi altre base a giro) → funzioni sotto l'obiettivo (più giocate) → posti liberi (sinergia ≥ `FILL_SYNERGY_MIN`, poi più giocate, saltando le carte di voci già all'obiettivo);
  - passo 2: anteprima con tabella Ora/Agg./Dopo/Obiettivo, Escono, Possibili scambi (tua carta meno giocata contro una della stessa funzione con almeno `FILL_SWAP_GAP` punti in più, solo suggerimento), Entrano per motivo;
  - candidate: le prime `FILL_POOL` carte della pagina EDHREC più il mazzo medio; obiettivi tenuti finché la scheda Idee è aperta.
- **Scheda carta** (v22, dal bozzetto in `bozzetti/scheda-carta/`): quasi a tutto schermo (classe `cardmode` sulla `.sheet`, tolta da `openSheet` per le altre finestre), arte della carta sfocata dietro (`.sheet-amb`), colori del mazzo o della carta fuori dal mazzo (`setSheetTint`). Barra in alto (EN/IT, ‹ 3/99 ›, chiusura) ferma, scura quando si scorre (`sc-solid`). Carta in 3D che si inclina con giroscopio e dito (`heroTilt`, stessa della testata), riflesso arcobaleno ed etichetta se foil; sotto "Cambia stampa" (carte tue) o "Vedi stampe" (Cerca/Idee: scegliendo una stampa la si vede, e con Aggiungi entra quella), "Gira" per le carte a due facce. Poi nome in Cinzel e costo, tipo, simbolo del set colorato per rarità (`loadSetIcons`: svgs.scryfall.io/sets, per i promo si prova senza la "p", se manca si nasconde), etichette Legale/Rarità; riquadri di vetro: prezzi (Normale/Foil: con la carta nel mazzo si tocca quello della copia che si ha, al posto della vecchia casella Foil), testo (testo di richiamo in corsivo), EDHREC (`edhBox`: barra della percentuale con "N su totale mazzi" e barra della sinergia centrata sullo zero), funzioni. Etichetta "Game Changer · categoria" dopo la rarità (v34). Barra fissa in fondo (`.sc-bar`, sticky): carta nel mazzo → quantità, Forse, Comandante (se può esserlo), Togli (tutte le copie, con "Annulla"); in Forse → Sposta nel mazzo, Togli; fuori dal mazzo → Aggiungi al mazzo, Forse, Comandante; comandante → Togli dai comandanti; senza mazzo → Aggiungi a un mazzo.
- **Contenuto della scheda carta:** EN/IT (immagine sempre della stampa del prezzo: italiana se quella stampa esiste in IT nitida, altrimenti inglese con nota; etichetta IT nelle stampe; nome, tipo e testo italiani sotto, presi da un'altra stampa IT se mancano; se nessuna stampa ha il testo italiano, oracle inglese con nota e nuovo tentativo ogni `IT_RETRY_DAYS`, v25), percentuale e sinergia EDHREC col comandante (se la pagina è in cache), prezzo Cardmarket normale e foil, stampe e artwork (vedi sotto), quantità, foil, comandante, forse, funzioni correggibili a mano.
- **Cambia stampa** (v17, pagina dalla v18): per le carte del mazzo, di Forse e i comandanti, pulsante "🎨 Cambia stampa" sotto l'immagine che apre la pagina delle stampe dentro la scheda (`s.page = 'prints'`, `renderPrints`): "← Torna alla carta", ✕, filtro e griglia; il tasto indietro del telefono torna alla carta (un passo in `sheetBacks`, vedi v24; la ✕ chiude tutto), swipe tra le carte spento. Toccare una stampa la salva e si torna subito alla carta. La sezione "Stampe e artwork" in fondo alla scheda non c'è più (scelta di Rabbit): le carte di Cerca/Idee non mostrano le altre stampe. Toccare una stampa la salva nella carta del mazzo: immagine, set, prezzo normale e foil, link Cardmarket (restano quantità, foil e funzioni a mano); il prezzo è sempre quello della stampa scelta (molte Secret Lair/promo non hanno prezzo su Scryfall: "—"). Griglia con nome del set, codice, numero, anno, etichetta "✓ La tua"; filtro per testo (`filterPrints` in `rules.js`, tutte le parole richieste); vista "Per artwork" (`artGroups`, raggruppa per `illus` = `illustration_id` salvato da `slim()`): un riquadro per disegno con "N stampe · da €", toccandolo si scelgono le stampe di quel disegno. Il filtro ridisegna solo `#print-grid`, così la tastiera resta aperta.
- **Swipe tra le carte** (lista del mazzo, Cerca anche globale, tutte le viste di Idee): swipe orizzontale su tutta la scheda o frecce ‹ › con contatore "3 / 99"; segue l'ordine di quello che si vede (con i doppioni della vista per funzione; i comandanti simili di Idee scorrono tra loro; nella vista Carte di Idee si resta nella categoria aperta, scelta confermata da Rabbit), si ferma alla prima/ultima. `openCard(carta, { nav: { items, i, get, total?, more? } })`: `get(item)` ritrova la carta (null = tolta, si salta), `more` scarica la pagina successiva di Cerca quando si arriva in fondo. Se togli una carta che sparisce dalla lista (mazzo, tagli) si passa alla successiva; in Cerca/Idee la carta resta aperta. Soglie in `config.js` (`SWIPE_MIN_PX`, `SWIPE_RATIO`). `cardSeq` evita che un caricamento finito dopo lo swipe (o dopo la chiusura) ridisegni la carta vecchia.
- **Sezione Token** (v23, dal bozzetto in `bozzetti/pedine/`), in fondo alla scheda Mazzo dopo Forse:
  - pedine create dalle carte del mazzo e dai comandanti (non da Forse), prese da `all_parts` di Scryfall (component `token`), raggruppate per `oracle_id`, dalla più creata; nomi sempre in inglese;
  - sottogruppo "Segnalini di gioco": i `combo_piece` di tipo Card/Emblem/Dungeon (Monarca, Iniziativa, ogni dungeon separato, emblemi, Giorno/Notte, Benedizione della città, L'Anello, Energia, Velocità);
  - stile diverso dalle carte: riquadri tratteggiati, carta intera inclinata a sinistra, nome in Cinzel, tipo e F/C, tondini con l'arte delle carte che la creano ("da Prosper, Ragavan +8"), etichetta "N carte" se più di una; nella vista Immagini griglia di pedine con ventaglio e "N carte";
  - non conta nelle 100 né nel valore; si chiude come le altre sezioni (chiave `tokens` in `closed`); il filtro cerca anche nel nome della pedina e delle carte che la creano;
  - toccando una pedina: scheda solo da guardare (`openToken`), con "Gira" per quelle a due facce, swipe tra le pedine e riquadro "Creato da" (toccando una carta si apre la sua scheda, con swipe tra le carte che la creano; col tasto indietro si torna alla pedina, v24);
  - dati: `ensureTokens` scarica in sottofondo (corsia bassa) `tok` per le carte salvate prima della v23 e le pedine che mancano in `cb.tok`, poi ridisegna solo `#tok-sec`; Aggiorna prezzi aggiorna anche `tok`; Cambia stampa tiene le pedine di prima se la nuova stampa non le ha (alcune promo/Secret Lair).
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
- **v8:** formato EDHREC verificato sui dati veri:
  - fix del mazzo medio: `deck` è un oggetto diviso per tipo, non una lista di righe. Prima l'app diceva sempre "EDHREC non ha un mazzo medio". Le liste vuote in cache vengono ignorate e non si salvano più;
  - comandanti simili (`similar` della pagina del comandante) in cima alla vista Carte; le pagine in cache senza `similar` vengono riscaricate;
  - nuova lista EDHREC "High Lift Cards", tradotta "Carte trainanti";
  - fix della scheda Idee vuota quando il mazzo viene ridisegnato durante il caricamento (es. aggiornamento prezzi): si disegna sempre nella scheda attuale (`st.el`).
  - Verificati sui dati veri anche temi (`panels.taglinks`), conteggi per tipo e `container.json_dict.card.num_decks`.

- **v9:** Completa su misura (obiettivi per funzione, esuberi, scambi suggeriti, anteprima); "Ramp" diviso in "Rocce di mana" (4-6) e "Altro ramp" (5-7) in tutta l'app. Le correzioni a mano salvate prima (`catsManual` con `ramp`) restano come sono.

- **v10:**
  - fix della scheda Idee bloccata su "Carico…" quando si cambia vista durante un caricamento: a fine caricamento `ensure()` ricontrolla la vista attuale (`missingData()`);
  - le terre che cercano terre (fetch land, Evolving Wilds) non contano più come ramp.

- **v11:** immagini italiane leggibili:
  - su Scryfall le stampe non inglesi sono quasi tutte scansioni a bassa risoluzione (`highres_image: false`), sfocate anche se la dimensione chiesta è la stessa;
  - `slim()` salva `hires`; `italian()` sceglie prima la stampa IT nitida più recente, poi una qualsiasi con immagine;
  - nella scheda carta, se la stampa IT scelta è sfocata, si mostra l'immagine inglese con la nota "Immagine in inglese: la scansione italiana è sfocata."; nome, tipo e testo restano in italiano;
  - le voci di `cb.it` salvate prima (senza `hires`) vengono riscaricate quando si apre la carta.

- **v12:** tipo in italiano sempre presente:
  - Scryfall spesso non ha `printed_type_line` sulle stampe IT recenti (quelle nitide scelte dalla v11, es. Sol Ring TRC mostrava "Artifact");
  - `pickItalian()` in `api.js` (pura, testata): immagine dalla stampa scelta, tipo dalla stampa IT più recente che lo ha (un tipo uguale a quello inglese conta come mancante); nessuna richiesta in più;
  - le voci di `cb.it` hanno `itv` (= `ITALIAN_V`, ora 2): quelle con un'altra versione vengono riscaricate quando si apre la carta.

- **v13:** testo in italiano preso da un'altra stampa IT quando manca o è in inglese:
  - su Scryfall alcune stampe IT hanno il testo vuoto (es. 7ED) o in inglese (EOC, EOE);
  - `pickItalian()` riconosce l'inglese se il testo è uguale all'oracle o contiene almeno 2 parole di `EN_WORDS` (provata su 1000 testi IT veri: nessun falso allarme; "creature" esclusa perché è anche italiana);
  - `ITALIAN_V` = 3: le traduzioni in cache vengono riscaricate;
  - se nessuna stampa IT ha il testo italiano (es. set nuovissimi come EOE), resta l'inglese.

- **v14:** l'immagine è sempre della stampa di cui si vede il prezzo (regola voluta da Rabbit: niente immagini di una stampa col prezzo di un'altra):
  - i prezzi Scryfall sono per stampa (set + numero) e uguali per tutte le lingue; gli oggetti IT non hanno prezzo;
  - `pickItalian()` salva anche `itHi` (stampe IT nitide: `[set, numero, img, img_back]`) e `itLow` (`"set:numero"` sfocate); `ITALIAN_V` = 4;
  - in modalità IT l'immagine è quella italiana solo se la stessa stampa esiste in italiano nitida; altrimenti quella inglese della stessa stampa, con la nota del motivo (sfocata / non uscita in italiano) e il rimando alle stampe con IT;
  - in "Stampe e artwork" etichetta verde **IT** sulle stampe con scansione italiana nitida;
  - corregge la v11, che mostrava l'immagine della stampa IT nitida più recente anche con il prezzo di un'altra stampa;
  - scartata l'idea di disegnare il testo italiano sopra l'immagine inglese: mostrava carte inesistenti con il prezzo di un'altra stampa.

- **v15:** swipe avanti/indietro nella scheda carta aperta dalla lista del mazzo, frecce e contatore nell'intestazione; togliendo una carta si passa alla successiva invece di chiudere. Corretto anche un difetto: in IT, chiudendo la scheda prima che arrivasse la traduzione, la scheda si riapriva.

- **v16:** swipe anche in Cerca (in fondo ai risultati caricati scarica la pagina successiva; il contatore usa il totale Scryfall) e in Idee (Carte, Consigli, Mazzo medio, comandanti simili).

- **v17:** Cambia stampa: pulsante nella scheda carta, didascalie della griglia, filtro, vista per artwork; scegliendo una stampa la lista del mazzo dietro si aggiorna subito.

- **v18:** Cambia stampa apre una pagina delle stampe invece di scorrere in fondo alla scheda; scelta una stampa si torna alla carta; tolta la sezione "Stampe e artwork" in fondo alla scheda.

- **v19:** nuova testata del mazzo (primo passo del nuovo aspetto, dal bozzetto 4):
  - testata, riquadro con curva per colore e anelli, schede a pillola, sfondo sfocato, barra Filtra + pannello Vista (vedi "Funzioni presenti");
  - caratteri Inter (tutta l'app) e Cinzel (nome del mazzo, barra in alto) salvati in `fonts/`;
  - decisioni di Rabbit: rilascio in due passi, Cinzel solo nei titoli, vista Pile rimandata, effetti pieni (nessun interruttore "effetti ridotti");
  - `.deckpage` ha `overflow-x: clip`: l'alone della carta sporgeva di 3px a destra e sul telefono la pagina si allargava (pannello Vista tagliato);
  - le righe della lista sono ancora quelle vecchie: cambiano nella v20.

- **v21:** gesti sulla lista: swipe a sinistra sulle righe (Copia, Forse, Togli), pressione lunga con anteprima, "Annulla" dopo togli e sposta (vedi "Funzioni presenti"). Trovati e corretti durante le prove, prima del rilascio:
  - il click che il browser genera quando si alza il dito dopo la pressione lunga chiudeva subito l'anteprima: ora l'anteprima accetta tocchi solo dopo che quel dito è stato alzato;
  - due tocchi rapidi sullo sfondo dell'anteprima tornavano indietro due volte e uscivano dall'app: la chiusura parte una volta sola;
  - l'entrata animata delle righe usa `translate` invece di `transform`, che serve allo swipe.

- **v22:** nuova scheda carta (vedi "Funzioni presenti"), dal bozzetto approvato in `bozzetti/scheda-carta/` (`build.mjs` + `sheet.css` → HTML, `shoot.mjs` → screenshot). Scelte di Rabbit: quasi a tutto schermo, barra fissa in fondo anche per le carte del mazzo, prezzi prima del testo, carta 3D e riflesso foil anche qui, foil scelto toccando i prezzi. Aggiunto "Vedi stampe" per le carte di Cerca/Idee; la nota sull'immagine inglese ora rimanda a "Cambia stampa"/"Vedi stampe" (prima citava la sezione "Stampe e artwork", tolta nella v18).

- **v20:** nuove sezioni, righe e vista Immagini della scheda Mazzo (dal bozzetto 4): vedi "Funzioni presenti". Righe e carte arrivano in cascata nell'entrata. Il bozzetto 1 della griglia non era salvato: fatta dalla descrizione. I sottotipi restano in inglese anche in modalità IT. Le art crop delle righe passano dalla cache immagini del service worker (max 400).

- **v23:** sezione Token in fondo alla scheda Mazzo (vedi "Funzioni presenti"). Scelte di Rabbit: Monarca, Iniziativa e dungeon inclusi (dungeon separati), niente pedine delle carte in Forse, nomi in inglese, titolo "Token", stile diverso dalle righe del mazzo con la carta intera. Il sottogruppo approvato come "Monarca, Iniziativa e dungeon" si chiama "Segnalini di gioco" perché contiene anche emblemi e gli altri segnalini (confermato da Rabbit).

- **v24:** tasto indietro a passi nella scheda: `sheetBack` (un solo passo) diventa la pila `sheetBacks` con `pushSheetStep(fn)`, che aggiunge anche la voce nella cronologia. Pedina → carta da "Creato da" → Cambia stampa: indietro torna alle stampe → carta → pedina → chiude. La ✕ chiude tutto (`history.go(-(1 + passi))`). Tornando alla pedina la si ritrova nel mazzo com'è adesso (per `oracle_id`): se togli la carta che la creava e la pedina non c'è più, la scheda si chiude.

- **v26:** nuova vista Carte della scheda Idee (vedi "Funzioni presenti"), dal bozzetto in `bozzetti/idee/` (`mock.mjs` + `idee.css`: app vera con un mazzo di Etali, poi il contenuto della scheda sostituito). Scelte di Rabbit: carte intere e non righe come nel Mazzo, 2 colonne, niente prezzo sotto le carte, categorie dal basso (barra + swipe) per l'uso a una mano, pannello che esce dalla barra (scartata la finestra dal basso: "distaccata e poco pratica"). "High Lift Cards" ora si chiama "Affini al comandante" (prima "Carte trainanti"; "Sinergiche" scartato perché simile ad "Alta sinergia"); le pagine in cache col vecchio nome vengono corrette in `edhPage`. "Battaglie" resta. Consigli e Mazzo medio hanno ancora l'aspetto vecchio.

- **v27:** Consigli e Mazzo medio di Idee nel nuovo stile (vedi "Funzioni presenti"), dal bozzetto in `bozzetti/consigli/` (`mock.mjs` + `consigli.css`). Scelta di Rabbit: le carte delle funzioni da rinforzare in una striscia da scorrere a destra e sinistra, non in verticale. Aggiunte la pressione lunga sulle carte di Idee e lo swipe sulle righe dei tagli. "Board wipe" ora si chiama "Wipe" ovunque (config), come nella testata. Tolti gli stili vecchi non più usati (`.strip`, `.gap-box`, `.syn-tag`, `.avg-qty`).

- **v28:** fix: con una categoria di Idee vuota ("Hai già tutte queste carte.") o con poche carte lo swipe per cambiare categoria non partiva, perché valeva solo sulla griglia, alta quanto il contenuto. Ora vale da qualsiasi punto sotto il titolo della categoria (esclusi `.catbar` e `.catpop`; i comandanti simili stanno sopra e restano fuori).

- **v29:** fix delle rimozioni riconosciute dal testo: Tinder Wall era tra le rimozioni per "deals 2 damage to target creature it's blocking". `RE.combatOnly` toglie dal testo i bersagli legati al combattimento della carta stessa ("target creature it's blocking / that's blocking it / blocking it / blocking or blocked by") prima dei controlli di rimozione. Su Scryfall cambiano 11 carte Commander (Tinder Wall, Flowstone Salamander, Godo's Irregulars, Goblin Javelineer, Goblin Snowman, Arc Spitter, Cromat, Urborg Panther, Sisters of Stone Death, Steadfast Armasaur). Scelta di Rabbit: le magie "target creature that blocked this turn" (Sizzling Barrage, You Cannot Pass!, Time to Reflect) restano rimozioni.

- **v30:** nuova home (vedi "Funzioni presenti"), dal bozzetto in `bozzetti/home/`. Scelte di Rabbit: variante "copertina" (scartato il carosello dei comandanti), in copertina il mazzo aperto per ultimo, ordinamento degli altri mazzi, pannello "Stato del mazzo" ad anelli con fascia e colori di stato (scartate le barre, da tenere in mente per Stats). Tolte le emoji della barra in alto della home. Ordine dei rifacimenti grafici deciso con Rabbit: home → Cerca (fatta nella v31) → Stats → Controlli → Completa su misura → finestre minori (mano di prova, menu, import). Gli anelli della testata del mazzo restano quelli di prima (verdi/gialli): portare lì i colori di stato è un'idea da proporre.

- **v31:** nuova scheda Cerca (vedi "Funzioni presenti"), dal bozzetto in `bozzetti/cerca/`. Scelte di Rabbit: 2 colonne (scartate 3 colonne e righe), spunta al posto del "+" per le carte già nel mazzo, tutte le novità proposte (pillole per tipo, ordinamento, nascondi le tue, ricerche recenti, "In N mazzi"). Tolta la scelta Carte/Lista dal pannello. Tolti gli stili vecchi `.search-box`, `.chips`/`.chip`, `.add-btn`, `.scroll-x`. Trovato durante le prove: con l'ordine per prezzo comparivano stampe giapponesi o promo (corretto con `prefer:default`). La ricerca globale si apre sempre in cima.

- **v32:** nuova scheda Stats (vedi "Funzioni presenti") e argento in tutta l'app. Scelte di Rabbit: argento per tutte le statistiche (scartati oro, "fa molto intelligenza artificiale", tre colori di stato e verde acqua); colori diversi solo tra creature e non creature; pagina EDHREC scaricata subito; anelli di home, testata e Consigli in argento; pillole in argento scuro dappertutto (`--pill-bg`/`--pill-sh`, blocco in fondo a `style.css`: schede, viste, filtri, categorie, interruttori, etichette a pillola); scritte e barre colorate in argento (sinergia positiva argento, negativa grigia; "Bandita" si riconosce dal grassetto). Restano nei colori del mazzo i pulsanti d'azione (Continua, "+", Aggiungi, Rivedi su misura, Nuovo mazzo); resta rosso il bollino degli errori su Controlli. Corretti anche: colonne alte della curva della testata schiacciate alla stessa altezza; numerino (posizione nella lista) sotto le carte di Idee › Carte dalla v26 (`shown.map(card2)` passava l'indice come etichetta).

- **v33:** nuova scheda Controlli (vedi "Funzioni presenti"), dal bozzetto approvato. Le carte senza prezzo stanno in Consigli e non in un riquadro "Dati" a parte (un riquadro con una riga sola sembrava vuoto). Corretto anche "1 carte" → "1 carta" nei messaggi di `validate`. Tolti gli stili vecchi `.checks`/`.check-item`.

- **v34:** bracket in Controlli (vedi "Funzioni presenti" e "Bracket: decisioni prese"), dal bozzetto approvato in `bozzetti/bracket/` (`mock.mjs` + `bracket.css`, dati in `dati.json`). Scelta di Rabbit: sezioni delle combo chiuse all'inizio. Nuovo file `js/bracket.js` (in cache nel service worker). La simulazione usa un generatore con seme: stesso mazzo, stessi numeri. Le frasi italiane delle combo vengono da un piccolo dizionario (`RESULTS` in `bracket.js`): quello che non riconosce resta in inglese.

- **v35:** il bollino rosso di Controlli conta anche i problemi del bracket scelto (richiesta di Rabbit). Può salire di qualche secondo dopo l'apertura del mazzo, quando arrivano le combo da EDHREC e la velocità.

- **v36:** il bracket lo decide l'app (scelta di Rabbit, bozzetto in `bozzetti/bracket-auto/`): tolti bracket scelto, finestra di scelta, criteri in rosso e problemi di bracket nell'esito e nel bollino (che torna come prima della v35); bracket sempre visibile, "provvisorio" se il mazzo non ha 100 carte. Il campo `bracket` dei mazzi salvato con v34/v35 resta ma viene ignorato.

- **v37:** combo del bracket da Commander Spellbook attraverso il ponte Cloudflare (`ponte/worker.js`, creato da Rabbit), salvate per mazzo, con ripiego su EDHREC (vedi "Funzioni presenti"), dal bozzetto approvato in `bozzetti/spellbook/` (`mock.mjs`: app vera servita su `localhost:8080`, l'unico indirizzo locale accettato dal ponte). Sui 5 mazzi di prova Spellbook trova le stesse combo di EDHREC; trova in più le combo non tipiche del comandante (es. Basalt Monolith + Rings of Brighthearth in Krenko). Scelte di Rabbit: A (combo da Spellbook) + D (salvate per mazzo); scartato per ora C (bracket stimato da Spellbook come secondo parere); B ("ti manca una carta", da `almostIncluded`) da fare come lavoro separato con bozzetto.
- **v38:** simulazione del bracket corretta (segnalazione di Rabbit: col suo Etali cala il comandante al turno 3-4, l'app diceva "in media al turno 6"). Sul suo mazzo Etali (lista in chat, 99 carte) il turno medio passa da 6,25 a 4,6 (entro T3 19%, T4 53%, T5 78%, T6 91%); sul mazzo medio EDHREC del bozzetto da 6,6 a 4,5. Correzioni in `js/bracket.js`: 1) i rituali in mano servono anche a lanciare il comandante (prima solo per le combo); 2) Spirit Guide gratis (`free` in `FIXED`, costo 0); 3) Cultivate/Kodama's Reach riconosciute ("put one onto the battlefield"); 4) a mano in `FIXED`: Arbor Elf (creatura di mana), Wild Growth (roccia +1), Tinder Wall (rituale +1), Jeska's Will (rituale +3); 5) terre con "you may pay N life" o "you may reveal" (shockland, Game Trail) stappate; 6) carte a due facce con una terra sul retro (Disciple of Freyalise) contano come terre; 7) mulligan: con un comandante da 5+ mana la prima mano da 7 deve avere almeno 4 tra terre e ramp fino a 3 mana (cambia poco); 8) chi gioca per primo non pesca al turno 1 solo in 1 partita su 4 (4 giocatori). **Soglie della velocità invariate** (`BRACKET_FAST: [6, 0.25]`, scelta di Rabbit: "un bracket 3 deve chiudere dal turno 7 in poi, combo entro il turno 6 nel 25% basta per salire"), anche se erano state tarate con la simulazione vecchia: con la nuova i mazzi risultano più veloci e qualcuno può salire al bracket 4. Test nuovo "correzioni della simulazione (v38)" (fallisce col codice v37). Da fare se Rabbit vuole: mostrare "entro il turno 4 nel X%" invece della media; Selvala, The One Ring (pescate), Eldritch Evolution non ancora modellati; Rite of Flame in `FIXED` ha `n: 2` ma gli altri rituali sono netti (Rite = +1), da sistemare. Verifica fatta dopo (dall'ambiente commander-builder, con Spellbook): sull'Etali di Rabbit Spellbook trova 3 combo da 2 carte (Terror of the Peaks + Orthion / Rionya / Devastating Onslaught, danni infiniti), Game Changer The One Ring e Jeska's Will; comandante in media al turno 4,5; combo entro il turno 6 nel 20% (sotto la soglia del 25%); bracket 4 per le regole (combo da 2 carte), non per la velocità.

- **v39:** fix dei comandanti (segnalazione di Rabbit: Hearthhull, the Worldseed risultava "non può essere un comandante"). `canBeCommander` in `rules.js` accetta anche i Veicoli e le Astronavi leggendari con forza e costituzione sulla faccia davanti (regola Commander attuale, uguale a `is:commander` di Scryfall; `pt` di `slim()`, le carte salvate prima della v23 senza `pt` valgono) e Grist, the Hunger Tide (creatura fuori dal campo, riconosciuto dal testo "isn't on the battlefield, it's a … creature"). Confronto con `is:commander`: prima 53 Veicoli/Astronavi e Grist rifiutati a torto, ora solo i Background (gestiti a parte, valgono in coppia con "Choose a Background"). Restano rifiutati i Veicoli/Astronavi leggendari senza forza e costituzione (Deep Space 9, The Eternity Elevator…). Test nuovo.

- **v25:** testo delle carte senza traduzione su Scryfall:
  - verificato su tutte le stampe IT dal 2024: solo Edge of Eternities (EOE, 300 su 316) e EOE Commander (EOC, 162 su 167) hanno su Scryfall il testo italiano in inglese, e spesso niente tipo italiano. Per le ristampe basta il ripiego della v13; le carte nuove di quei set non hanno nessun testo italiano. Gatherer e MTGJSON non sono usabili dall'app; scartata la traduzione automatica;
  - `pickItalian` mette `printed_text: null` e `textEn: true` quando nessuna stampa ha il testo italiano: la scheda mostra l'oracle inglese (aggiornato, con il trattino giusto) e la nota "Testo in inglese: Scryfall non ha ancora la traduzione…" in fondo al riquadro del testo (`.sc-tnote`, bozzetto approvato);
  - le voci di `cb.it` con `textEn` si riscaricano all'apertura della carta se hanno più di `IT_RETRY_DAYS` giorni (campo `t`), così quando Scryfall aggiunge le traduzioni l'app le trova; senza rete resta la voce vecchia; `ITALIAN_V` = 5;
  - il tipo resta in inglese se Scryfall non ce l'ha (scartato il dizionario locale dei tipi).

## Nuovo aspetto della scheda Mazzo (v19–v21, completato)

Bozzetto approvato in `bozzetti/v19-mazzo/` (`v4.html`, screenshot, `mock3.css` + `mock4.css`, `build4.mjs`); la cartella non fa parte dell'app. Regole di stile chieste da Rabbit, da rispettare anche nei lavori futuri: **niente emoji né cose "stile IA"**, solo icone SVG a linea sottile (`ICON` in `app.js`) e simboli di mana veri; immagini curate come ManaBox ma più belle ("effetto wow"). Cinzel solo per i titoli (nome del mazzo, barra in alto, titoli delle sezioni, nome nell'anteprima). Le altre parti dell'app (finestra di Completa su misura e finestre minori; la home è rifatta dalla v30, Cerca dalla v31, Stats dalla v32, Controlli dalla v33, bracket dalla v34) hanno ancora l'aspetto vecchio, a parte i caratteri: rifarle è un possibile lavoro futuro, con bozzetto.

Le prove dei gesti con Playwright si fanno con tocchi veri via CDP (`Input.dispatchTouchEvent`: touchStart, touchMove, touchEnd).

## Bracket: decisioni prese (fatto nella v34)

**Regole** (versione beta di Wizards del 14 dicembre, foto mandate da Rabbit; "salvo accordi al tavolo"):
- bracket 1 Exhibition e 2 Battlecruiser: niente Game Changer, 0–1 turni extra intenzionali, niente combo di due carte (loop, lock o vittoria), niente distruzione di massa delle terre. 1 e 2 non si distinguono con le regole (differenza = intento): l'app dice "1–2" o 2;
- 3 Clash: 0–3 Game Changer, nessuna di mana veloce; 0–1 turni extra; niente combo di due carte; niente distruzione di terre;
- 4 High-Power: 0–6 Game Changer, al massimo 3 di mana veloce; niente distruzione di terre (combo e turni extra liberi);
- 5 Unlimited: nessuna restrizione (riquadro cEDH).
- Turni attesi (solo aspettativa): circa 9, 8, 7, 5, qualsiasi.

**Game Changer** (59, lista ufficiale Wizards, uguale a `is:gamechanger` di Scryfall, verificato), da scrivere nell'app con la categoria, nomi in italiano:
- Disturbo (17): Aura Shards, Braids Cabal Minion, Cyclonic Rift, Drannith Magistrate, Farewell, Fierce Guardianship, Force of Will, Glacial Chasm, Grand Arbiter Augustin IV, Humility, Narset Parter of Veils, Notion Thief, Opposition Agent, Orcish Bowmasters, Teferi's Protection, Tergrid God of Fright, The Tabernacle at Pendrell Vale;
- Tutor (15): Crop Rotation, Demonic Consultation, Demonic Tutor, Enlightened Tutor, Entomb, Gamble, Gifts Ungiven, Imperial Seal, Intuition, Mystical Tutor, Natural Order, Survival of the Fittest, Tainted Pact, Vampiric Tutor, Worldly Tutor;
- Vantaggio di risorse (11): Bolas's Citadel, Field of the Dead, Griselbrand, Jeska's Will, Mana Drain, Necropotence, Rhystic Study, Seedborn Muse, Smothering Tithe, Sylvan Primordial, The One Ring;
- Mana veloce (12, "Permanent Fast Mana", l'unica che conta nelle regole): Ancient Tomb, Chrome Mox, Gaea's Cradle, Gemstone Caverns, Grim Monolith, Lion's Eye Diamond, Mana Vault, Mishra's Workshop, Mox Amber, Mox Diamond, Mox Opal, Serra's Sanctum;
- Pezzo di combo (4): Ad Nauseam, Displacer Kitten, Thassa's Oracle, Underworld Breach.

**Come si riconosce il resto:**
- turni extra: dal testo ("take an extra turn"), escluse le carte che li vietano (Stranglehold);
- distruzione di massa delle terre: lista di circa 104 carte dall'etichetta Scryfall `otag:mass-land-denial` (da copiare nell'app); **Blood Moon, Back to Basics, Winter Orb e simili contano** (scelta di Rabbit, come Wizards);
- combo: pagina EDHREC `json.edhrec.com/pages/combos/<slug>.json` (verificata: `container.json_dict.cardlists[]`, `cardviews[].name` = pezzi, `combo.results` = cosa fa, `combo.count`; le 100 combo più giocate col comandante, anche senza il comandante tra i pezzi). Contano solo quelle con tutti i pezzi nel mazzo. Da 2 carte = restrizione; da 3+ (anche col comandante) = mostrate come informazione (scelta di Rabbit);
- Commander Spellbook (`backend.commanderspellbook.com`, aggiunto all'ambiente cloud): dati migliori (`/estimate-bracket` e `/find-my-combos`, POST JSON `{commanders:[{card,quantity}], main:[...]}`: combo con `definitelyTwoCard`, `speed`, `lock`, carte con `gameChanger`/`massLandDenial`/`extraTurn`), ma CORS solo per commanderspellbook.com: **dal telefono non funziona** senza un intermediario (es. worker Cloudflare che dovrebbe creare Rabbit). Per ora solo per prove dalla sandbox.
- **Ponte Cloudflare Worker** (fatto): codice in `ponte/worker.js`, creato da Rabbit su `https://cb-spellbook.j-minotti.workers.dev` (aggiunto all'ambiente cloud). Gira le richieste a Spellbook e aggiunge il permesso CORS solo per `https://jmrenoc91.github.io` (e `http://localhost:8080` per le prove); accetta solo `/find-my-combos`, `/estimate-bracket`, `/variants`, `/cards`. Se si cambia il codice, Rabbit lo reincolla nell'editor di Cloudflare. Usato dalla v37 per le combo del bracket. Le combo da 2 carte si contano dal numero di pezzi, anche quelle che per Spellbook vogliono qualcosa in più (Dualcaster Mage + Twinflame: `arguablyTwoCard`), come con EDHREC.

**Bracket secondo l'app** = il più alto tra regole e velocità:
- velocità stimata con una simulazione in solitario **sulle carte del mazzo** (EDHREC serve solo per sapere quali combo esistono): mulligan, terre, ramp dettagliato (scelta di Rabbit: rocce col mana giusto, creature dal turno dopo, entrate tappate, rituali solo per quel turno, stregonerie che mettono terre, terre in più a turno, riduttori di costo, Tesori), tutor verso il pezzo che manca, pescate → turno del comandante e turno in cui una combo è pronta;
- (v38: simulazione corretta, soglie lasciate come sono per scelta di Rabbit) regola calibrata su 80 mazzi medi EDHREC (16 comandanti × 5 bracket, `average-decks/<slug>/<exhibition|core|upgraded|optimized|cedh>.json`): combo pronta entro il turno 6 in almeno il 25% delle partite → almeno bracket 4 ("potrebbe essere troppo veloce per il bracket 3"); parametro proposto `BRACKET_FAST: [6, 0.25]`. Medie combo entro T6: B1 6%, B2 6%, B3 13%, B4 27%, B5 38%. La velocità non porta mai a 5;
- prototipo e dati in `bozzetti/bracket/calibrazione/` (LEGGIMI, `mana.mjs` = modello del mana, `sim.mjs` = simulazione, da portare in `rules.js`); mazzi del bozzetto: Krenko 20% entro T6, Etali 30%, Tymna/Thrasios 66%;
- limiti: vede solo combo (non i mazzi che vincono attaccando: per quelli solo il turno del comandante come informazione), solo combo note a EDHREC per quel comandante, niente interazione: numeri un po' ottimisti; oggi `functionsOf` non riconosce Goblin Matron/Recruiter come tutor (la simulazione usa una regex sua).

**Da mettere nel bozzetto** (approvato da Rabbit, consigli A+B+C+D):
- A. riquadro Bracket in Controlli sotto l'esito: scala 1–5, bracket secondo l'app con il motivo ("per le regole" o "troppo veloce"), nomi dei bracket in inglese con una riga in italiano;
- B. voci Game Changer (con la categoria nella riga della carta, es. "Tutor · Game Changer"), Turni extra, Distruzione di terre, Combo (prima da 2 carte, poi le altre, con cosa fanno), Velocità stimata ("combo pronta entro il turno 6 nel N% delle partite", "comandante in campo in media al turno N");
- C. bracket scelto per il mazzo (nuovo campo, compatibile coi mazzi vecchi): quello che lo supera diventa problema in rosso;
- D. etichetta della categoria Game Changer nella scheda della carta.
- Rimandati: E pillola "B3" in home/testata; F carta "concordata al tavolo" che non conta.
- Bozzetto su Krenko (regole → 5 per Blood Moon + Howlsquad Heavy/Staff of Domination; bracket scelto 3 per mostrare i problemi) ed Etali (troppo veloce).
- Collegamento possibile: EDHREC ha le pagine dei comandanti per bracket (`commanders/<slug>/<exhibition|core|upgraded|optimized|cedh>.json`), Idee potrebbe suggerire le carte del bracket scelto.

## Idee non ancora fatte

- Spellbook (v37 fatto A+D): B "ti manca una carta" (combo `almostIncluded` di `/find-my-combos`: vista o sezione di Idee con la carta mancante e il "+", serve bozzetto); C bracket stimato da Spellbook (`/estimate-bracket`) come riga piccola, scartato per ora; mana per far partire la combo (`mana`, già salvato) non mostrato.

- Bracket, rimandati: E pillola "B3" in home/testata; F carta "concordata al tavolo" che non conta; Idee con le carte del bracket scelto (pagine EDHREC per bracket); `functionsOf` non riconosce Goblin Matron/Recruiter come tutor.
- Rifacimenti grafici nello stile nuovo, in quest'ordine: finestra di Completa su misura (ancora colori vecchi), poi finestre minori (mano di prova, menu ⋯ e del mazzo, import).
- Possibile difetto da verificare: `renderList` chiama `listGestures` a ogni ridisegno nella stessa `#tab` (es. dopo una modifica dalla scheda carta), quindi i gesti si registrano più volte (la pressione lunga potrebbe aprire l'anteprima due volte). In Controlli è evitato con `data-gest`.
- Cerca: pressione lunga sulle carte con l'anteprima (come Idee); togliere una ricerca recente.
- Home: pressione lunga su un mazzo con Rinomina/Duplica/Elimina (proposta, non scelta per ora).

- Vista "Pile" della lista (carte impilate per tipo, 2 colonne): rimandata da Rabbit, prima serve un bozzetto.

- Contare come ramp le carte che creano Tesori (es. Ragavan, Ancient Copper Dragon): oggi `functionsOf` non le riconosce. Notato durante il bozzetto v22, da discutere. Dalla v23 `tok` dice già quali carte creano Treasure.
- Token: testo della sola faccia mostrata per le pedine a due facce (oggi tutte e due, es. Undercity + Iniziativa).
- Rendere toccabili (con scheda carta e swipe) le carte di mano di prova e anteprima di Completa su misura.
- Stampa diversa per ogni copia (es. terre base con art diverse): richiede di cambiare il modello dati.
- "Applica le mie stampe da una lista" (export ManaBox del mazzo vero → solo stampe e foil delle carte già nel mazzo); l'import oggi toglie `*F*` e non tiene il foil.
- Collezione/binder: carte possedute e mancanti per ogni mazzo.
- Mazzo medio raggruppato per tipo, con "ne hai X su Y" per tipo.
- Se EDHREC non ha il mazzo medio (comandanti nuovissimi): costruirne uno dalle carte più giocate rispettando i conteggi medi per tipo.
- Completa su misura: salvare gli obiettivi per mazzo o come preset personale; toccare una carta in "Restano fuori"/scambi per scambiarla.
