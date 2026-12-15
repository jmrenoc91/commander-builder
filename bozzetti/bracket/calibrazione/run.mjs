import fs from 'fs';
import { prep, simulate } from './sim.mjs';
const d = JSON.parse(fs.readFileSync(new URL('cal.json', import.meta.url)));
const card = (n) => d.cards[n] || d.cards[n.split(' // ')[0]];
const BR = { exhibition: 1, core: 2, upgraded: 3, optimized: 4, cedh: 5 };
const rows = [];
for (const deck of d.decks) {
  const commanders = deck.cmd.map((n) => prep(card(n)));
  const library = deck.list.flatMap((x) => { const c = card(x.name); return c ? Array(x.qty).fill(prep(c)) : []; });
  while (library.length < 100 - commanders.length) library.push(prep({ name: 'Wastes', type_line: 'Basic Land', oracle_text: '{T}: Add {C}.' }));
  const names = new Set([...library.map((c) => c.front), ...commanders.map((c) => c.front)]);
  const combos = d.combos[deck.slug].map((c) => c.cards.map((n) => n.split(' // ')[0])).filter((p) => p.every((n) => names.has(n)));
  const r = simulate({ library, commanders, combos, games: +process.argv[2] || 1500 });
  const gc = deck.list.filter((x) => card(x.name)?.gc).length;
  const two = combos.filter((p) => p.length === 2).length;
  rows.push({ slug: deck.slug.slice(0, 22), b: BR[deck.bracket], gc, combos: combos.length, two, ...r });
}
fs.writeFileSync(new URL('rows.json', import.meta.url), JSON.stringify(rows));
const f = (x, d = 1) => (x == null ? '-' : x.toFixed(d));
const p = (x) => `${Math.round(x * 100)}%`.padStart(4);
console.log('mazzo                  B GC cb 2c cmdT  m4   m6  combo≤4 ≤5 ≤6 ≤7 ≤8');
for (const r of rows) console.log(`${r.slug.padEnd(22)} ${r.b} ${String(r.gc).padStart(2)} ${String(r.combos).padStart(2)} ${String(r.two).padStart(2)} ${f(r.cmdTurn)} ${f(r.mana4).padStart(4)} ${f(r.mana6).padStart(4)}  ${p(r.comboBy[4])} ${p(r.comboBy[5])} ${p(r.comboBy[6])} ${p(r.comboBy[7])} ${p(r.comboBy[8])}`);
// medie per bracket
console.log('\nmedia per bracket');
for (let b = 1; b <= 5; b++) {
  const g = rows.filter((r) => r.b === b); const avg = (k) => g.reduce((s, r) => s + (typeof k === 'function' ? k(r) : r[k]), 0) / g.length;
  console.log(b, 'GC', f(avg('gc')), 'cmdT', f(avg('cmdTurn')), 'm4', f(avg('mana4')), 'm6', f(avg('mana6')), 'combo≤6', p(avg((r) => r.comboBy[6])), '≤7', p(avg((r) => r.comboBy[7])), '≤8', p(avg((r) => r.comboBy[8])));
}
