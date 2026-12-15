# Calibrazione della velocità per i bracket

Prototipo usato per scegliere le soglie della "velocità stimata" in Controlli (non fa parte dell'app).

- `fetch.mjs`: scarica da EDHREC i mazzi medi per bracket (exhibition, core, upgraded, optimized, cedh) di 16 comandanti,
  le loro combo (`/pages/combos/<slug>.json`) e le carte da Scryfall → `cal.json` (non salvato, circa 3 MB).
- `mana.mjs`: tipo e quantità di ogni fonte di mana letti dal testo (terre, rocce, creature dal turno dopo, rituali,
  stregonerie che mettono terre, terre in più a turno, riduttori di costo, Tesori), con poche eccezioni a mano.
- `sim.mjs`: partite in solitario (mulligan, ramp, tutor verso il pezzo che manca, pescate) → turno del comandante
  e turno in cui una combo del mazzo è pronta.
- `run.mjs`: tabella per mazzo e media per bracket (`rows.json`); `mine.mjs`: i mazzi di `bozzetti/home/decks.json`.

Uso, dalla radice del repo: `node bozzetti/bracket/calibrazione/fetch.mjs`, poi `run.mjs 1500`.
