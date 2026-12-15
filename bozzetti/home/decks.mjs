// Prepara i mazzi del bozzetto della home (decks.json): mazzi medi EDHREC con le carte vere di Scryfall.
// Uso, dalla radice del repo:  python3 -m http.server 8123 &   poi   node bozzetti/home/decks.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const b = await chromium.launch();
const pg = await b.newPage();
await pg.goto('http://localhost:8123/index.html');
const decks = await pg.evaluate(async () => {
  const api = await import('/js/api.js');
  const H = 3600e3;
  const plan = [
    { name: 'Etali, Primal Conqueror', cmd: ['Etali, Primal Conqueror'], ago: 2 * H },
    { name: 'Atraxa Superfriends', cmd: ["Atraxa, Praetors' Voice"], ago: 26 * H },
    { name: 'Tymna & Thrasios', cmd: ['Tymna the Weaver', 'Thrasios, Triton Hero'], ago: 4 * 24 * H },
    { name: 'Prosper, esilio e tesori', cmd: ['Prosper, Tome-Bound'], ago: 9 * 24 * H, keep: 43 },
    { name: 'Krenko goblin', cmd: ['Krenko, Mob Boss'], ago: 20 * 24 * H, keep: 71 },
  ];
  const out = [];
  for (const p of plan) {
    const avg = await api.edhrecAverage(p.cmd);
    const rest = avg.filter((x) => !p.cmd.includes(x.name)).slice(0, p.keep ?? 999);
    const { found: cmds } = await api.collection(p.cmd.map((name) => ({ name })));
    const { found } = await api.collection(rest.map((x) => ({ name: x.name.split(' // ')[0] })));
    const qty = Object.fromEntries(rest.map((x) => [x.name.split(' // ')[0], x.qty]));
    out.push({ id: p.cmd[0].slice(0, 5).toLowerCase().replace(/\W/g, ''), name: p.name, commanders: cmds,
      cards: found.map((c) => ({ ...c, qty: qty[c.name.split(' // ')[0]] || qty[c.name] || 1, foil: false })),
      maybe: [], createdAt: Date.now() - p.ago - 1e6, updatedAt: Date.now() - p.ago, pricesAt: Date.now() });
  }
  out.push({ id: 'vuoto', name: 'Mazzo nuovo', commanders: [], cards: [], maybe: [], createdAt: Date.now() - 30 * 24 * H, updatedAt: Date.now() - 30 * 24 * H, pricesAt: Date.now() });
  return out;
});
fs.writeFileSync(dir + 'decks.json', JSON.stringify(decks));
console.log(decks.map((d) => `${d.name}: ${d.cards.reduce((a, c) => a + c.qty, 0) + d.commanders.length}`).join('\n'));
await b.close();
