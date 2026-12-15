// Modello delle fonti di mana dal testo oracle (prototipo, da portare in rules.js).
// kind: land | rock (artefatto/incantesimo, subito) | dork (creatura, dal turno dopo) | ritual (solo quel turno)
//       | fetchland (stregoneria che mette terre) | extraLand | reducer | treasure | none
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, X: 1 };
const FIXED = { // eccezioni più giocate
  "Gaea's Cradle": { kind: 'land', n: 2 }, "Serra's Sanctum": { kind: 'land', n: 2 }, 'Ancient Tomb': { kind: 'land', n: 2 },
  'Nykthos, Shrine to Nyx': { kind: 'land', n: 1 }, 'Cabal Coffers': { kind: 'land', n: 1 }, "Urza's Saga": { kind: 'land', n: 1 },
  'Mana Vault': { kind: 'rock', n: 3, once: true }, 'Grim Monolith': { kind: 'rock', n: 3, once: true },
  "Lion's Eye Diamond": { kind: 'ritual', n: 3 }, 'Jeweled Lotus': { kind: 'ritual', n: 3 }, 'Lotus Petal': { kind: 'ritual', n: 1 },
  'Chrome Mox': { kind: 'rock', n: 1 }, 'Mox Diamond': { kind: 'rock', n: 1 }, 'Mox Opal': { kind: 'rock', n: 1 }, 'Mox Amber': { kind: 'rock', n: 1 },
  'Dockside Extortionist': { kind: 'treasure', n: 3 }, 'Smothering Tithe': { kind: 'treasure', n: 1, each: true },
  'Rite of Flame': { kind: 'ritual', n: 2 }, 'Simian Spirit Guide': { kind: 'ritual', n: 1 }, 'Elvish Spirit Guide': { kind: 'ritual', n: 1 },
  'Exploration': { kind: 'extraLand', n: 1 }, 'Azusa, Lost but Seeking': { kind: 'extraLand', n: 2 }, 'Burgeoning': { kind: 'extraLand', n: 1 },
};
const countAdd = (txt) => {
  // "Add {C}{C}" -> 2 ; "Add one mana of any color" -> 1 ; "Add two mana" -> 2 ; "Add {G} for each" -> 1 (stima)
  const m = txt.match(/\badd ((?:\{[^}]+\})+)/i);
  if (m) return m[1].match(/\{/g).length;
  const w = txt.match(/\badd (a|an|one|two|three|four|five|X) (?:additional )?mana/i);
  if (w) return NUM[w[1]] || 1;
  return /\badd\b/i.test(txt) ? 1 : 0;
};
export function manaInfo(c) {
  const name = c.name.split(' // ')[0];
  if (FIXED[name]) return FIXED[name];
  const t = c.type_line || '';
  const o = (c.oracle_text || '').split('\n—\n')[0];
  const tapped = /enters (the battlefield )?tapped(?![^.]*unless)/i.test(o);
  if (/\bLand\b/.test(t) && !/^Instant|^Sorcery/.test(t)) return { kind: 'land', n: Math.max(1, Math.min(2, countAdd(o) || 1)), tapped };
  if (/you may play (an|two) additional lands?/i.test(o)) return { kind: 'extraLand', n: /two additional/.test(o) ? 2 : 1 };
  const landSearch = o.match(/search your library for (?:up to )?(a|an|one|two|three) (?:basic )?(?:\w+ )?(?:land|Forest|Plains|Island|Swamp|Mountain)[^.]*?put (?:it|them|that card|those cards|one of (?:them|those cards)) onto the battlefield( tapped)?/i);
  if (landSearch && !/\bLand\b/.test(t)) {
    const bf = /put one of (them|those cards) onto the battlefield/i.test(o) ? 1 : NUM[landSearch[1]] || 1;
    const perm = !/Instant|Sorcery/.test(t);
    return { kind: 'fetchland', n: bf, tapped: !!landSearch[2], dork: /Creature/.test(t), repeat: perm && /\{T\}|whenever|at the beginning/i.test(o.split(/search/i)[0]) };
  }
  if (/spells? you cast costs? \{1\} less|costs? \{1\} less to cast/i.test(o) && !/Instant|Sorcery/.test(t)) return { kind: 'reducer', n: 1 };
  if (/create (a|an|one|two|three|X) Treasure/i.test(o)) {
    const n = NUM[o.match(/create (a|an|one|two|three|X) Treasure/i)[1]] || 1;
    const each = !/Instant|Sorcery/.test(t) && /whenever|at the beginning/i.test(o);
    return { kind: 'treasure', n, each };
  }
  const abil = o.split('\n').find((l) => /^[^"]*\{T\}[^:]*: [^.]*\badd\b/i.test(l) || /^[^"]*: add\b/i.test(l));
  if (/Instant|Sorcery/.test(t)) {
    if (/^add\b|\badd ((\{[^}]+\})+|\w+ mana)/i.test(o) && !/target player adds/i.test(o)) return { kind: 'ritual', n: Math.max(0, countAdd(o) - c.cmc) };
    return { kind: 'none' };
  }
  if (abil && !/sacrifice|remove/i.test(abil.split(':')[0])) {
    // costo generico dell'attivazione ({1}, {T}: Add {W}{U} delle Signet = 1 netto)
    const cost = (abil.split(':')[0].match(/\{(\d+)\}/g) || []).reduce((s, x) => s + +x.slice(1, -1), 0);
    const n = Math.max(0, countAdd(abil) - cost);
    if (!n) return { kind: 'none' };
    if (/Creature/.test(t)) return { kind: 'dork', n };
    return { kind: 'rock', n, tapped };
  }
  return { kind: 'none' };
}
