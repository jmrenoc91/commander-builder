import fs from 'fs';
import { prep, simulate } from './sim.mjs';
const E = await import('/home/user/commander-builder/js/edhrec.js');
const d = JSON.parse(fs.readFileSync(new URL('cal.json', import.meta.url)));
const decks = JSON.parse(fs.readFileSync('/home/user/commander-builder/bozzetti/home/decks.json'));
for (const deck of decks.filter((x) => x.cards.length)) {
  const slug = E.edhrecSlug(deck.commanders.map((c) => c.name));
  const all = d.combos[slug]; if (!all) { console.log(deck.name, 'combo non scaricate'); continue; }
  const commanders = deck.commanders.map(prep);
  const library = deck.cards.flatMap((c) => Array(c.qty).fill(prep(c)));
  const names = new Set([...library.map((c) => c.front), ...commanders.map((c) => c.front)]);
  const combos = all.map((c) => c.cards.map((n) => n.split(' // ')[0])).filter((p) => p.every((n) => names.has(n)));
  const r = simulate({ library, commanders, combos, games: 3000 });
  const p = (x) => Math.round(x * 100) + '%';
  console.log(deck.name.padEnd(26), deck.cards.reduce((s, c) => s + c.qty, 0) + 1, 'carte · combo', combos.length, '(2 carte:', combos.filter((x) => x.length === 2).length + ') · comandante T' + r.cmdTurn.toFixed(1), '· combo pronta ≤T4', p(r.comboBy[4]), '≤T6', p(r.comboBy[6]), '≤T8', p(r.comboBy[8]));
}
