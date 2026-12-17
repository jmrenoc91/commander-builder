
// ===== bozzetto "Velocità nel Nuovo mazzo su misura" (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
// Simulazione del bracket (la stessa di Controlli) sul mazzo dell'anteprima: riga nel riquadro del bracket e, se il
// mazzo ha combo, riquadro "Velocità stimata" col grafico T1–T10 (soglia del 25% nei bracket 1–3, media del bracket nel 4–5).
window.__vs = {
  async run() {
    const B = tw.build;
    const combos = deckCombos(B.deck, B.combos || []);
    const sp = simulate({ deck: { ...B.deck, commanders: tw.pick.cards }, combos, games: CONFIG.BRACKET_GAMES });
    const [T, P] = CONFIG.BRACKET_FAST;
    const A = CONFIG.BRACKET_SPEED_AVG;
    const pct = (x) => Math.round(x * 100);
    const t = pct(sp.comboBy[T]);
    const hiB = tw.n >= 4;
    const nb = Math.min(tw.n, 5);
    const cmdT = `Comandante in campo in media al <b>turno ${Math.round(sp.cmdTurn)}</b>.`;
    let fact;
    let verdict = '';
    if (!combos.length) fact = 'velocità: nessuna combo nel mazzo, non alza il bracket';
    else if (!hiB) fact = t >= pct(P) ? `velocità: combo entro il turno ${T} nel ${t}%, da bracket 4` : `velocità: combo entro il turno ${T} nel ${t}%, sotto il ${pct(P)}%`;
    else {
      const lo = (A[nb - 1] + A[nb]) / 2;
      const hi = A[nb + 1] ? (A[nb] + A[nb + 1]) / 2 : A[nb] + (A[nb] - lo);
      verdict = t < pct(lo) ? `più lento della media dei mazzi bracket ${nb}` : t <= pct(hi) ? `in linea coi mazzi bracket ${nb}` : `più veloce della media dei mazzi bracket ${nb}`;
      fact = `velocità: ${verdict}`;
    }
    const facts = document.querySelector('.cf-body .res .rtx > span:not(.ck)');
    facts.textContent = facts.textContent.replace(/\.$/, `, ${fact}.`);
    if (!combos.length) return { t, cmd: sp.cmdTurn, combos: 0 };
    const by = sp.comboBy.slice(1);
    const line = hiB ? A[nb] : P;
    const max = Math.max(...by, line * 1.6, P * 2);
    const html = `<div class="spanel vsp"><div class="sp-h"><span class="st">Velocità stimata</span><span class="r">${CONFIG.BRACKET_GAMES} partite</span></div>
      <div class="bchart">${by.map((x, i) => `<i class="${i === T - 1 ? 'hl' : ''}" style="--h:${(x / max) * 100}%"></i>`).join('')}
        <span class="thr" style="--t:${(line / max) * 100}%"><span>${hiB ? `media B${nb} · ${pct(line)}%` : `${pct(P)}%`}</span></span></div>
      <div class="bturns">${by.map((_, i) => `<span class="${i === T - 1 ? 'hl' : ''}">T${i + 1}</span>`).join('')}</div>
      <div class="bnote">Combo pronta entro il turno ${T} nel <b>${t}%</b> delle partite${hiB ? `: <b>${verdict}</b> (media ${pct(A[nb])}%).` : t >= pct(P) ? `: dal ${pct(P)}% in su, <b>da bracket 4</b>.` : `: sotto il ${pct(P)}%, non alza il bracket.`}<br>
      ${cmdT} Stessa stima di Controlli: partite in solitario, senza interazione degli avversari.</div></div>`;
    const after = document.querySelector('.cf-body .ccres') || document.querySelector('.cf-body .spanel:has(.res)');
    after.insertAdjacentHTML('afterend', html);
    return { t, cmd: sp.cmdTurn, combos: combos.length };
  },
};
