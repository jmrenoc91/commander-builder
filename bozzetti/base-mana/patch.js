
// ===== bozzetto "Base di mana sui colori" (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
// Le terre base si dividono secondo i simboli nei costi delle carte scelte, contando le fonti che danno già le terre
// non base (le fetch land contano per i colori che cercano). Almeno una base per colore; poi a ogni base il colore
// con meno fonti rispetto ai simboli (simboli / (fonti + 1) più alto).
const BM_TYPE = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
const bmIsLand = (c) => /Land/.test((c.type_line || '').split(' // ')[0]);
function bmFetch(c, ids) {
  const t = (c.oracle_text || '').match(/search your library for ([^.]*)/i);
  if (!t) return [];
  const got = ids.filter((k) => new RegExp(`\\b${BM_TYPE[k]}\\b`).test(t[1]));
  return got.length ? got : /basic land|land card/i.test(t[1]) ? ids : [];
}
function bmSources(c, ids) {
  const pm = (c.produced_mana || []).filter((k) => ids.includes(k));
  return [...new Set([...pm, ...(bmIsLand(c) ? bmFetch(c, ids) : [])])];
}
function bmPlan(deck) {
  const ids = ['W', 'U', 'B', 'R', 'G'].filter((k) => deck.commanders.some((c) => c.color_identity.includes(k)));
  const P = Object.fromEntries(ids.map((k) => [k, 0]));
  [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...deck.cards].filter((c) => !bmIsLand(c))
    .forEach((c) => { const x = pips(c.mana_cost); ids.forEach((k) => { P[k] += x[k] * (c.qty || 1); }); });
  const S = Object.fromEntries(ids.map((k) => [k, 0]));
  const O = Object.fromEntries(ids.map((k) => [k, 0]));
  deck.cards.forEach((c) => bmSources(c, ids).forEach((k) => { if (!bmIsLand(c)) O[k] += c.qty; else if (!isBasic(c)) S[k] += c.qty; }));
  const old = Object.fromEntries(ids.map((k) => [k, deck.cards.find((c) => c.name === BM_TYPE[k])?.qty || 0]));
  let n = deck.cards.filter((c) => isBasic(c) && ids.some((k) => c.name === BM_TYPE[k])).reduce((s, c) => s + c.qty, 0);
  const now = Object.fromEntries(ids.map((k) => [k, 0]));
  ids.filter((k) => P[k] > 0).forEach((k) => { if (n > 0) { now[k]++; n--; } });
  for (; n > 0; n--) {
    const k = ids.reduce((a, b) => (P[b] / (S[b] + now[b] + 1) > P[a] / (S[a] + now[a] + 1) ? b : a));
    now[k]++;
  }
  const tot = ids.reduce((s, k) => s + P[k], 0);
  const lands = deck.cards.filter(bmIsLand).reduce((s, c) => s + c.qty, 0);
  return { ids, pips: P, share: Object.fromEntries(ids.map((k) => [k, tot ? P[k] / tot : 0])), nb: S, other: O, old, now, lands };
}
function bmApply(B, M) {
  const d = tw.datas.get(twDataKey());
  ids: for (const k of M.ids) {
    const name = BM_TYPE[k];
    let c = B.deck.cards.find((x) => x.name === name);
    if (!c && M.now[k]) { const src = d.pool.find((x) => x.name === name); if (!src) continue ids; c = { ...src, qty: 0, foil: false }; B.deck.cards.push(c); B.plan.add.push({ card: src, qty: 0, why: 'basic' }); }
    if (!c) continue;
    c.qty = M.now[k];
    const a = B.plan.add.find((x) => x.card.name === name); if (a) a.qty = M.now[k];
  }
  B.deck.cards = B.deck.cards.filter((c) => c.qty > 0);
}
const bmPct = (x) => Math.round(x * 100);
function bmHtml(M, mode) {
  const lead = M.ids.slice().sort((a, b) => M.pips[b] - M.pips[a])[0];
  const ch = M.ids.filter((k) => M.now[k] !== M.old[k]);
  return `<div class="spanel bmp"><div class="sp-h"><span class="st">Base di mana</span><span class="r">${M.lands} terre</span></div>
    ${M.ids.map((k) => { const src = M.nb[k] + M.now[k]; const d = M.now[k] - M.old[k]; return `<div class="mcol" style="--mc:${COLOR_HEX[k]}">
      <div class="mc-h"><span class="halo">${sym(`{${k}}`)}</span><b>${COLOR_NAMES[k]}</b><span class="bmb">${M.now[k]} ${BM_TYPE[k]}${d ? `<i>${d > 0 ? '+' : '−'}${Math.abs(d)}</i>` : ''}</span></div>
      <div class="mbar"><span>Nei costi</span><span class="t"><span class="f" style="width:${bmPct(M.share[k])}%"></span></span><span class="v"><b>${bmPct(M.share[k])}%</b> · ${M.pips[k]} simb.</span></div>
      <div class="mbar"><span>Terre</span><span class="t"><span class="f light" style="width:${bmPct(src / M.lands)}%"></span></span><span class="v"><b>${src}</b> fonti</span></div>
    </div>`; }).join('')}
    <p class="snote">${ch.length ? `Terre base divise secondo i simboli nei costi delle carte scelte, contando quello che danno già le altre terre: ${esc(COLOR_NAMES[lead].toLowerCase())} è il colore più chiesto (${bmPct(M.share[lead])}% dei simboli). Il mazzo medio avrebbe ${M.ids.map((k) => `${M.old[k]} ${BM_TYPE[k]}`).join(', ')}.` : 'Le terre base del mazzo medio vanno già bene per i colori delle carte scelte.'}</p>
  </div>`;
}
window.__bm = {
  run() {
    const B = tw.build;
    const M = bmPlan(B.deck);
    bmApply(B, M);
    window.__bmM = M;
    const why0 = twWhy;
    twWhy = (c) => { const k = M.ids.find((x) => BM_TYPE[x] === c.name); return k ? `Terra base · ${COLOR_NAMES[k].toLowerCase()} ${bmPct(M.share[k])}% dei costi` : why0(c); };
    renderTailor();
    document.querySelector('.cf-body .spanel:has(.res)').insertAdjacentHTML('afterend', bmHtml(M));
    return M;
  },
};
function pips(manaCost) { const res = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; (manaCost || '').match(/\{[^}]+\}/g)?.forEach((tok) => tok.slice(1, -1).split('/').forEach((x) => { if (x in res) res[x] += 1; })); return res; }
