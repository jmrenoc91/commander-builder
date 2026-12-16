// Mazzo di prova per il bozzetto: mazzo medio EDHREC di Jace, Multiverse Architect con Hullbreaker Horror e Sol Ring
// (combo di Spellbook con un pezzo generico, "Permanent Castable for {C}"). Uso: node bozzetti/combo-generiche/deck.mjs
import fs from 'fs';
import { slim } from '../../js/api.js';
import { parseAverageDeck } from '../../js/edhrec.js';
const dir = new URL('.', import.meta.url).pathname;
const avg = parseAverageDeck(await (await fetch('https://json.edhrec.com/pages/average-decks/jace-multiverse-architect.json')).json());
let rows = avg.map((x) => ({ name: x.name, qty: x.qty }));
for (const n of ['Hullbreaker Horror', 'Sol Ring']) if (!rows.some((r) => r.name === n)) {
  const b = rows.find((r) => r.qty > 1); b.qty--; rows.push({ name: n, qty: 1 });
}
const names = ['Jace, Multiverse Architect', ...rows.map((r) => r.name)];
const got = [];
for (let i = 0; i < names.length; i += 75) {
  const r = await (await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'cb-bozzetti/1', Accept: 'application/json' }, body: JSON.stringify({ identifiers: names.slice(i, i + 75).map((name) => ({ name })) }) })).json();
  got.push(...r.data.map(slim)); await new Promise((r) => setTimeout(r, 300));
}
const find = (n) => got.find((c) => c.name === n || c.name.split(' // ')[0] === n);
const now = Date.now();
const deck = { id: 'jace', name: 'Jace, Multiverse Architect B3', commanders: [find('Jace, Multiverse Architect')], cards: rows.filter((r) => find(r.name)).map((r) => ({ ...find(r.name), qty: r.qty, foil: false })), maybe: [], createdAt: now, updatedAt: now };
fs.writeFileSync(dir + 'jace.json', JSON.stringify(deck));
console.log('carte', deck.cards.reduce((a, c) => a + c.qty, 1));
