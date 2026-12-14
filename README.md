# commander-builder

Web app (PWA) per costruire mazzi **Commander** di Magic, in stile ManaBox. I dati delle carte, gli artwork e i prezzi Cardmarket arrivano da [Scryfall](https://scryfall.com/docs/api).

## Funzioni

- **Mazzi** salvati sul dispositivo (localStorage), con import ed export di liste in formato testo (Moxfield, Archidekt, MTGO).
- **Ricerca** con la sintassi di Scryfall (`t:dragon`, `o:"draw a card"`, `cmc<=2`…). I filtri rapidi sono "Solo comandanti", "Colori del comandante" e "Legali in Commander", con i risultati ordinati per popolarità su EDHREC.
- **Scheda carta** con immagine (anche il retro delle carte bifronte) e testo. Il tasto **EN/IT** mostra la stampa italiana, se esiste; la scelta resta salvata.
- **Prezzi** Cardmarket in EUR, normali e foil, con il valore totale del mazzo. Si aggiornano da soli ogni 24 ore o a mano dal menu.
- **Stampe e artwork**: tutte le stampe di una carta, per scegliere quella da usare nel mazzo.
- **Statistiche**: curva di mana, tipi, simboli di mana, valore medio di mana e le carte più care.
- **Idee da EDHREC**, in tre viste:
  - *Carte*: le carte più giocate con il tuo comandante, per categoria, con percentuale di mazzi e sinergia; versione budget, senza limiti di spesa o per tema (Landfall, Token…); ordinabili per popolarità, sinergia o prezzo.
  - *Consigli*: per le funzioni sotto la fascia tipica (ramp, pescate, rimozioni, wipe) propone le carte EDHREC che le coprono; confronta i tipi del mazzo con la media EDHREC; elenca le carte meno giocate come possibili tagli.
  - *Mazzo medio*: la lista media EDHREC contro la tua, con le carte mancanti e il tasto per completare il mazzo fino a 100.
  Se EDHREC non risponde, la scheda manda alla ricerca per popolarità. La scheda carta mostra la percentuale EDHREC e la sinergia con il comandante.
- **Mano di prova**: pesca 7 carte, mulligan (il primo è gratis) e pescate successive.
- **Lista "forse"**: carte da valutare che non contano nelle 100. Viene inclusa anche in import ed export come `Maybeboard`.
- **Funzioni**: ramp, pescate, rimozioni, board wipe, tutor e counter, riconosciute dal testo della carta direttamente sul telefono (`functionsOf` in `js/rules.js`) e correggibili a mano. In Stats sono confrontate con i valori tipici, e la lista si può raggruppare per funzione.
- **Base di mana**: confronta i simboli di ogni colore nei costi con le terre che producono quel colore, e avvisa quando un colore è scoperto.
- **Italiano**: nomi italiani anche nella lista del mazzo e ricerca per nome italiano (es. "Fulmine").
- **Backup** dei mazzi in un file .json da ripristinare, e condivisione della lista dal menu del telefono.
- **Controlli Commander**: 100 carte, singleton (terre base e carte tipo Relentless Rats escluse), identità di colore, carte bandite e coppie di comandanti (Partner, Partner with, Friends forever, Background, Doctor's companion).

## Struttura

```
index.html            pagina unica
css/style.css         stile (tema scuro, pensato per il telefono)
js/config.js          parametri regolabili (tempi, limiti)
js/api.js             chiamate a Scryfall con coda anti-limite
js/rules.js           regole Commander e statistiche (funzioni pure)
js/deckio.js          import/export liste
js/store.js           salvataggio locale
js/app.js             interfaccia
sw.js                 service worker (offline e cache delle immagini)
tests/                test della logica
```

## Provarla

Serve un server statico: i moduli ES non funzionano aprendo il file direttamente.

```
python3 -m http.server 8000
# poi apri http://localhost:8000
```

Test della logica: `npm test` (serve Node 18 o più recente).

## Pubblicarla con GitHub Pages

In *Settings → Pages* del repository scegli *Deploy from a branch*, branch `main` e cartella `/ (root)`. L'app sarà su `https://<utente>.github.io/commander-builder/`. Dal telefono, apri il link in Chrome e usa *Aggiungi a schermata Home* per installarla.

A ogni rilascio aumenta `VERSION` in `sw.js`, così i telefoni scaricano i file nuovi.
