// Simulazione in solitario: sviluppo del mana, turno del comandante, turno in cui una combo è pronta.
import { manaInfo } from './mana.mjs';
const R = await import('/home/user/commander-builder/js/rules.js');
const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4 };
export function prep(card) {
  const o = (card.oracle_text || '').split('\n—\n')[0];
  const t = card.type_line || '';
  const m = manaInfo(card);
  const land = /\bLand\b/.test(t) && !/^(Instant|Sorcery)/.test(t) && !/\/\/.*Land/.test(t.split(' // ')[0] ? '' : t);
  const tutor = !land && /search your library for (a|an|any|up to (one|two|three)) (?!basic)(?![^.]*\bland\b)[^.]*card/i.test(o);
  const tutorTop = tutor && /on top of your library|top of your library/i.test(o);
  const dm = o.match(/draws? (a|an|one|two|three|four) cards?/i);
  const permanent = !/Instant|Sorcery/.test(t);
  const drawEach = permanent && dm && /whenever|at the beginning/i.test(o) ? 1 : 0;
  const drawOnce = dm && !drawEach ? NUMW[dm[1].toLowerCase()] || 1 : 0;
  return { name: card.name, front: card.name.split(' // ')[0], cmc: land ? 0 : card.cmc || 0, land, m, tutor, tutorTop, drawEach, drawOnce,
    creature: /Creature/.test(t), permanent };
}
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const RAMP = new Set(['rock', 'dork', 'fetchland', 'reducer', 'extraLand', 'treasure']);

export function simulate({ library, commanders, combos, games = 2000, maxT = 10 }) {
  const res = { cmdTurn: 0, cmdCount: 0, mana4: 0, mana6: 0, combo: Array(maxT + 1).fill(0) };
  const cmdNames = new Set(commanders.map((c) => c.front));
  for (let g = 0; g < games; g++) {
    // mulligan di Londra: fino a 2, si tiene con 2–5 terre (o 1 terra e 2 fonti veloci)
    let lib, hand;
    for (let mull = 0; mull <= 2; mull++) {
      lib = shuffle([...library]); hand = lib.splice(0, 7);
      const L = hand.filter((c) => c.land).length;
      const fast = hand.filter((c) => !c.land && c.cmc <= 2 && RAMP.has(c.m.kind)).length;
      if ((L >= 2 && L <= 5) || (L >= 1 && fast >= 2) || mull === 2) {
        hand.sort((a, b) => b.cmc - a.cmc); lib.push(...hand.splice(0, mull)); break;
      }
    }
    const bf = new Set(); const cmdIn = new Set();
    let lands = 0, tappedLands = 0, rocks = 0, sick = 0, dorks = 0, reduce = 0, extraLand = 0, treasures = 0, treasureEach = 0, drawEach = 0;
    const onceUsed = new Set();
    let comboT = 0, cmdT = 0;
    for (let t = 1; t <= maxT && !comboT; t++) {
      dorks += sick; sick = 0; lands += tappedLands; tappedLands = 0;
      const draw = (n) => { for (let i = 0; i < n && lib.length; i++) hand.push(lib.shift()); }; if (t > 1) draw(1); draw(drawEach);
      for (let k = 0; k <= extraLand; k++) { const li = hand.findIndex((c) => c.land); if (li < 0) break; const c = hand.splice(li, 1)[0]; if (c.m.tapped) tappedLands++; else lands += c.m.n > 1 ? c.m.n : 1; bf.add(c.front); }
      // i Tesori si usano una volta: quelli fatti ogni turno contano come mana di quel turno
      let mana = lands + rocks + dorks + treasureEach;
      const cost = (c) => Math.max(c.cmc ? 1 : 0, c.cmc - reduce);
      const pay = (n) => { mana -= n; };
      const resolve = (c) => {
        const m = c.m;
        if (m.kind === 'rock') { if (m.once) { if (!m.tapped) mana += m.n; } else if (m.tapped) sick += m.n; else { rocks += m.n; mana += m.n; } }
        else if (m.kind === 'dork') sick += m.n;
        else if (m.kind === 'fetchland') { if (m.dork) sick += 0; if (m.tapped) tappedLands += m.n; else { lands += m.n; mana += m.n; } }
        else if (m.kind === 'reducer') reduce += 1;
        else if (m.kind === 'extraLand') extraLand += m.n;
        else if (m.kind === 'treasure') { if (m.each) treasureEach += m.n; else mana += m.n; }
        if (c.drawEach) drawEach += c.drawEach;
        if (c.drawOnce) draw(c.drawOnce);
        if (c.permanent) bf.add(c.front);
      };
      const castFromHand = (c) => { pay(cost(c)); hand.splice(hand.indexOf(c), 1); resolve(c); };
      // combo pronta? pezzi in campo, o in mano/zona di comando e lanciabili adesso (con i rituali)
      const comboReady = () => combos.some((p) => {
        let need = 0;
        for (const n of p) {
          if (bf.has(n) || cmdIn.has(n)) continue;
          const cm = commanders.find((c) => c.front === n);
          if (cm) { need += cost(cm); continue; }
          const h = hand.find((c) => c.front === n);
          if (!h) return false;
          need += cost(h);
        }
        const rit = hand.filter((c) => c.m.kind === 'ritual' && !p.includes(c.front)).reduce((s, c) => s + Math.max(0, c.m.n - (c.cmc ? 0 : 0)), 0);
        return need <= mana + rit;
      });
      const missingOf = (p) => p.filter((n) => !bf.has(n) && !cmdIn.has(n) && !cmdNames.has(n) && !hand.some((c) => c.front === n));
      if (comboReady()) { comboT = t; break; }
      // tutor: prende il pezzo che manca alla combo più vicina
      for (const c of hand.filter((x) => x.tutor).sort((a, b) => a.cmc - b.cmc)) {
        if (cost(c) > mana) continue;
        const best = combos.map(missingOf).filter((m) => m.length).sort((a, b) => a.length - b.length)[0];
        if (!best) break;
        if (!lib.some((x) => x.front === best[0])) continue;
        castFromHand(c);
        const li = lib.findIndex((x) => x.front === best[0]);
        if (li < 0) continue;
        const piece = lib.splice(li, 1)[0];
        if (c.tutorTop) lib.unshift(piece); else hand.push(piece);
      }
      if (comboReady()) { comboT = t; break; }
      // ramp economica, comandante, altra ramp, pezzi di combo permanenti, pescate
      const cheapRamp = () => hand.filter((c) => !c.land && RAMP.has(c.m.kind) && cost(c) <= mana && cost(c) <= 2).sort((a, b) => cost(a) - cost(b));
      for (let c; (c = cheapRamp()[0]);) castFromHand(c);
      for (const cm of commanders) if (!cmdIn.has(cm.front) && cost(cm) <= mana) { pay(cost(cm)); cmdIn.add(cm.front); bf.add(cm.front); if (!cmdT) cmdT = t; }
      for (const c of hand.filter((x) => !x.land && RAMP.has(x.m.kind)).sort((a, b) => cost(a) - cost(b))) if (cost(c) <= mana) castFromHand(c);
      const pieces = new Set(combos.flat());
      for (const c of hand.filter((x) => pieces.has(x.front) && x.permanent).sort((a, b) => cost(a) - cost(b))) if (cost(c) <= mana) castFromHand(c);
      for (const c of hand.filter((x) => (x.drawOnce || x.drawEach) && !x.land).sort((a, b) => cost(a) - cost(b))) if (cost(c) <= mana) castFromHand(c);
      if (comboReady()) { comboT = t; break; }
      if (t === 4) res.mana4 += lands + rocks + dorks + sick + treasureEach;
      if (t === 6) res.mana6 += lands + rocks + dorks + sick + treasureEach;
    }
    if (cmdT) { res.cmdTurn += cmdT; res.cmdCount++; }
    if (comboT) res.combo[comboT]++;
  }
  const cum = []; let acc = 0;
  for (let t = 1; t <= maxT; t++) { acc += res.combo[t]; cum[t] = acc / games; }
  return { cmdTurn: res.cmdCount ? res.cmdTurn / res.cmdCount : null, cmdRate: res.cmdCount / games, mana4: res.mana4 / games, mana6: res.mana6 / games, comboBy: cum };
}
