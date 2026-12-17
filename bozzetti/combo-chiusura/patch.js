
// ===== bozzetto "Combo per chiudere" (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
// Solo bracket 4–5. Candidate = combo EDHREC del comandante che vincono la partita (vittoria, danni, perdita di vita,
// macina gli avversari), con tutti i pezzi ammessi dal bracket; ordinate da quanto è giocato il pezzo meno giocato
// nei mazzi del comandante di quel bracket + stile (pagina EDHREC). La combo scelta entra bloccata (come Blocca della v54).
const CC_WIN0 = /loses? the game|^Win the game|damage|lifeloss|^Infinite mill$|^Each opponent/i;
const CC_WIN = { test: (x) => CC_WIN0.test(x) && !/creatures?$|planeswalkers?$|to you$/i.test(x) };
const ccInc = (d, n) => lookup(d.idx, n)?.inclusion ?? 0;
async function ccCandidates() {
  const d = tw.datas.get(twDataKey());
  const { isMassLandDenial } = await import('./bracket.js');
  const cmd = new Set(tw.pick.cards.map((c) => front(c.name)));
  const all = await api.edhrecCombos(tw.pick.cards.map((c) => c.name));
  const wins = all.filter((c) => c.results.some((x) => CC_WIN.test(x)));
  const need = [...new Set(wins.flatMap((c) => c.cards).filter((n) => !cmd.has(n)))];
  const byName = new Map();
  d.pool.forEach((c) => byName.set(front(c.name), c));
  const miss = need.filter((n) => !byName.has(n));
  if (miss.length) (await api.collection(miss.map((name) => ({ name })))).found.forEach((c) => byName.set(front(c.name), c));
  const L = BRACKET_LIMITS[tw.n];
  return wins.map((c) => {
    const pieces = c.cards.filter((n) => !cmd.has(n)).map((n) => byName.get(n));
    if (pieces.some((p) => !p || p.legal === 'banned')) return null;
    const gc = pieces.filter(gameChanger);
    if (gc.length > L.gc || gc.filter((p) => gameChanger(p) === 'fast').length > L.fast) return null;
    if (!L.mld && pieces.some(isMassLandDenial)) return null;
    const inc = Math.min(...c.cards.filter((n) => !cmd.has(n)).map((n) => ccInc(d, n)));
    return { ...c, pieces, inc, gc: gc.length };
  }).filter((c) => c && c.inc >= 1).sort((a, b) => b.inc - a.inc || b.count - a.count).slice(0, 4);
}
const ccDots = (c) => `<span class="pcs">${c.cards.map((n) => { const p = c.pieces.find((x) => front(x.name) === n) || tw.pick.cards.find((x) => front(x.name) === n); return `<img src="${esc(p?.art || '')}" alt="">`; }).join('')}</span>`;
const ccName = (c) => c.cards.map((n) => { const p = c.pieces.find((x) => front(x.name) === n); return p && gameChanger(p) ? `${esc(n)}<span class="gcb">GC</span>` : esc(n); }).join(' + ');
window.__cc = {
  // passo 4: riquadro sotto il budget. sel = indice della combo scelta (-1 = nessuna); est = combo già nel mazzo "normale".
  async step4(sel) {
    const d = tw.datas.get(twDataKey());
    const list = await ccCandidates();
    window.__ccList = list;
    const b = await buildTailored({ commanders: tw.pick.cards, n: tw.n, targets: { ...d.targets }, pool: d.pool, idx: d.idx, avg: d.avg, catsOf, findCombos: null });
    const have = new Set([...b.deck.cards, ...tw.pick.cards].map((c) => front(c.name)));
    const all = await api.edhrecCombos(tw.pick.cards.map((c) => c.name));
    const already = all.filter((c) => c.results.some((x) => CC_WIN.test(x)) && c.cards.every((n) => have.has(n)));
    const who = `${twShort()}${tw.theme.slug ? ` ${tw.theme.name}` : ''}`;
    const opt = (i, body) => `<button class="ccopt ${i === sel ? 'on' : ''}"><span class="rad"></span>${body}</button>`;
    const html = `<div class="spanel ccp"><h4>Combo per chiudere</h4>
      <p class="hint">Nel bracket ${tw.n} le combo sono ammesse. Posso mettere nel mazzo i pezzi di una combo che vince la partita, tra le più giocate nei mazzi ${esc(who)}.</p>
      ${already.length ? `<p class="ccal">${ICON.check}<span>Con le carte più giocate il mazzo ne ha già ${already.length === 1 ? 'una' : already.length}: <b>${esc(already[0].cards.join(' + '))}</b>${already.length > 1 ? ` e altre ${already.length - 1}` : ''}.</span></p>`
        : `<p class="ccal no">Con le carte più giocate il mazzo non ha combo che vincono la partita.</p>`}
      ${opt(-1, '<span class="cct"><b>Nessuna</b><span>Decidono le carte più giocate</span></span>')}
      ${list.map((c, i) => opt(i, `${ccDots(c)}<span class="cct"><b>${ccName(c)}</b><span>${esc(comboText(c.results))}</span><small>${c.cards.every((n) => have.has(n)) ? '<i class="ccin">C\'è già</i>' : ''}${comboSize(c)} carte · nel ${c.inc}% dei mazzi${c.gc ? ` · ${c.gc} Game Changer` : ''}</small></span>`)).join('')}
      <p class="hint small">La percentuale è quella del pezzo meno giocato. I pezzi della combo restano nel mazzo anche rifacendolo, e contano nei Game Changer del bracket.</p></div>`;
    document.querySelector('.cf-body .bgp').insertAdjacentHTML('afterend', html);
    return { list: list.map((c) => `${c.inc}% ${c.cards.join(' + ')} | ${c.results.filter((x) => CC_WIN.test(x)).join('; ')}`), already: already.map((c) => c.cards.join(' + ')) };
  },
  // passo 5: la combo scelta entra bloccata; riquadro sotto il bracket
  async step5(sel) {
    const c = window.__ccList[sel];
    const e = twEd();
    c.pieces.forEach((p) => {
      const others = c.cards.filter((n) => n !== front(p.name));
      e.locked.set(p.name, { card: p, why: `Combo per chiudere · con ${others.map((n) => n.split(',')[0]).join(', ')}`, p: false });
    });
    e.v++;
    tw.build = null;
    renderTailor();
    await new Promise((r) => { const t = setInterval(() => { if (tw.build && !tw.building) { clearInterval(t); r(); } }, 300); });
    renderTailor();
    await new Promise((r) => setTimeout(r, 300));
    const img = (n) => (c.pieces.find((x) => front(x.name) === n) || tw.pick.cards.find((x) => front(x.name) === n))?.img || '';
    const res = comboResults(c.results);
    const html = `<div class="spanel ccres"><div class="sp-h"><span class="st">Combo per chiudere</span><span class="r">${comboSize(c)} carte</span></div>
      <div class="cccards">${c.cards.map((n) => `<div class="ccc"><img src="${esc(img(n))}" alt=""><span>${tw.pick.cards.some((x) => front(x.name) === n) ? 'Comandante' : 'Nel mazzo'}</span></div>`).join('')}</div>
      <div class="cbh">Cosa fa</div><ul class="cbres">${res.slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
      <p class="snote">La giocano molti mazzi ${esc(twShort())} di bracket ${tw.n} (il pezzo meno giocato è nel ${c.inc}%). Nella lista i pezzi hanno «Combo per chiudere»: restano anche se rifai il mazzo. Come si fa passo per passo lo trovi nella sezione Combo del mazzo creato.</p></div>`;
    document.querySelector('.cf-body .spanel:has(.res)').insertAdjacentHTML('afterend', html);
    return { gc: tw.build.report.gc.map((x) => x.card.name), two: tw.build.report.two.length };
  },
};
