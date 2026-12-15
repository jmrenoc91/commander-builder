// Scarica mazzi medi EDHREC per bracket, combo del comandante e carte Scryfall.
import fs from 'fs';
const E = await import('/home/user/commander-builder/js/edhrec.js');
const { slim } = await import('/home/user/commander-builder/js/api.js');
const CMDS = [["Krenko, Mob Boss"], ["Atraxa, Praetors' Voice"], ["Etali, Primal Conqueror"], ["Kinnan, Bonder Prodigy"],
  ["Yuriko, the Tiger's Shadow"], ["Edgar Markov"], ["The Ur-Dragon"], ["Korvold, Fae-Cursed King"], ["Prosper, Tome-Bound"],
  ["Lathril, Blade of the Elves"], ["Sythis, Harvest's Hand"], ["Kenrith, the Returned King"], ["Tymna the Weaver", "Thrasios, Triton Hero"],
  ["Miirym, Sentinel Wyrm"], ["Winota, Joiner of Forces"], ["Meren of Clan Nel Toth"]];
const BR = ['exhibition', 'core', 'upgraded', 'optimized', 'cedh'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const get = async (u) => { await sleep(250); const r = await fetch(u, { headers: { 'User-Agent': 'commander-builder-dev' } }); return r.ok ? r.json() : null; };
const out = { decks: [], combos: {} };
const names = new Set();
for (const cmd of CMDS) {
  const slug = E.edhrecSlug(cmd);
  const cj = await get(`https://json.edhrec.com/pages/combos/${slug}.json`);
  out.combos[slug] = (cj?.container?.json_dict?.cardlists || []).map((x) => ({ cards: x.cardviews.map((v) => v.name), res: x.combo?.results || [], n: x.combo?.count }));
  for (const b of BR) {
    const j = await get(`https://json.edhrec.com/pages/average-decks/${slug}/${b}.json`);
    const list = j ? E.parseAverageDeck(j) : [];
    const n = j?.num_decks_avg ?? j?.container?.json_dict?.card?.num_decks ?? null;
    console.log(slug, b, list.reduce((s, x) => s + x.qty, 0), n);
    if (!list.length) continue;
    out.decks.push({ slug, cmd, bracket: b, list });
    list.forEach((x) => names.add(x.name));
  }
  cmd.forEach((n) => names.add(n));
}
Object.values(out.combos).flat().forEach((c) => c.cards.forEach((n) => names.add(n)));
const cards = {};
const arr = [...names];
for (let i = 0; i < arr.length; i += 75) {
  await sleep(120);
  const r = await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'Content-Type': 'application/json', 'User-Agent': 'commander-builder-dev' },
    body: JSON.stringify({ identifiers: arr.slice(i, i + 75).map((name) => ({ name: name.split(' // ')[0] })) }) });
  const j = await r.json();
  j.data.forEach((c) => { const s = slim(c); s.gc = !!c.game_changer; cards[c.name] = s; cards[c.name.split(' // ')[0]] = s; });
  if (j.not_found?.length) console.log('non trovate', j.not_found.map((x) => x.name).slice(0, 5));
}
out.cards = cards;
fs.writeFileSync(new URL('cal.json', import.meta.url), JSON.stringify(out));
console.log('carte', Object.keys(cards).length);
