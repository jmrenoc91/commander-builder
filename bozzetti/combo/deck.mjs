// Prepara il mazzo Etali di Rabbit (etali-lista.txt) con le carte ridotte da slim(), per il bozzetto. Uso:
//   node bozzetti/combo/deck.mjs   → bozzetti/combo/etali.json
import fs from 'fs';
import { slim } from '../../js/api.js';
const dir = new URL('.', import.meta.url).pathname;
const rows = fs.readFileSync(dir + 'etali-lista.txt', 'utf8').trim().split('\n').map((l) => { const m = l.match(/^(\d+) (.+)$/); return { qty: +m[1], name: m[2] }; });
const names = ['Etali, Primal Conqueror', ...rows.map((r) => r.name)];
const got = [];
for (let i = 0; i < names.length; i += 75) {
  const r = await (await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'cb-bozzetti/1', Accept: 'application/json' }, body: JSON.stringify({ identifiers: names.slice(i, i + 75).map((name) => ({ name })) }) })).json();
  got.push(...r.data.map(slim));
  await new Promise((r) => setTimeout(r, 300));
}
const find = (n) => got.find((c) => c.name === n || c.name.split(' // ')[0] === n);
const now = Date.now();
const deck = { id: 'etrab', name: 'Etali di Rabbit', commanders: [find('Etali, Primal Conqueror')], cards: rows.map((r) => ({ ...find(r.name), qty: r.qty, foil: false })), maybe: [], createdAt: now, updatedAt: now };
fs.writeFileSync(dir + 'etali.json', JSON.stringify(deck));
console.log('carte', deck.cards.reduce((a, c) => a + c.qty, 1));
