
// ===== bozzetto "Budget" del Nuovo mazzo su misura (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
// Motore di prova: tetto per carta = quelle più care non entrano; tetto del mazzo = a ogni giro esce la carta che costa
// di più rispetto a quanto è giocata (prezzo / (percentuale + 10)) e si rifà il piano, finché le 99 stanno nel budget.
const bgPrice = (c) => cardPrice(c);
const bgSum = (cards) => cards.reduce((s, c) => s + bgPrice(c) * (c.qty || 1), 0);
async function bgRun(total, per) {
  const d = tw.datas.get(twDataKey());
  const inc = (c) => lookup(d.idx, c.name)?.inclusion ?? 0;
  const ban = new Set();
  const out = [];
  const seen = new Set();
  d.pool.forEach((c) => { if (per && !isBasic(c) && bgPrice(c) > per && !seen.has(c.name) && seen.add(c.name)) { ban.add(c.name); out.push({ card: c, why: 'per' }); } });
  let b;
  let free;
  for (let r = 0; r < 300; r++) {
    b = await buildTailored({ commanders: tw.pick.cards, n: tw.n, targets: { ...d.targets }, pool: d.pool, idx: d.idx, avg: d.avg, catsOf, findCombos: null, excluded: [...ban] });
    free = bgSum(b.deck.cards);
    if (!total || free <= total) break;
    const worst = b.deck.cards.filter((c) => !isBasic(c)).sort((x, y) => bgPrice(y) / (inc(y) + 10) - bgPrice(x) / (inc(x) + 10))[0];
    ban.add(worst.name); out.push({ card: worst, why: 'tot' });
  }
  return { b, out, total: free, inc };
}
window.__bg = {
  async full() { // mazzo senza budget: quanto costerebbe
    const d = tw.datas.get(twDataKey());
    const b = await buildTailored({ commanders: tw.pick.cards, n: tw.n, targets: { ...d.targets }, pool: d.pool, idx: d.idx, avg: d.avg, catsOf, findCombos: null });
    return bgSum(b.deck.cards);
  },
  // passo 4: riquadro Budget sopra gli obiettivi
  async step4(sel, per) {
    const full = await this.full();
    const pills = (list, on, attr) => list.map(([v, t]) => `<button class="${v === on ? 'on' : ''}">${t}</button>`).join('');
    const html = `<div class="spanel bgp"><h4>Budget</h4>
      <p class="hint">Quanto vuoi spendere per le 99 carte (il comandante non conta). Con le carte più giocate il mazzo costerebbe circa <b>${euro(Math.round(full)).replace(',00', '')}</b>.</p>
      <div class="bgl">Tutto il mazzo</div>
      <div class="bgpills">${pills([[0, 'Nessun limite'], [100, '100 €'], [250, '250 €'], [500, '500 €'], [-1, 'Altro…']], sel)}</div>
      <div class="bgl">Al massimo per carta</div>
      <div class="bgpills">${pills([[0, 'Nessuno'], [2, '2 €'], [5, '5 €'], [10, '10 €'], [20, '20 €']], per)}</div>
      <p class="hint small">Se una carta costa troppo ne prendo un'altra della stessa funzione. Prezzi Cardmarket da Scryfall, della stampa più comune: a volte si trova a meno.</p></div>`;
    document.querySelector('.cf-body .spanel').insertAdjacentHTML('beforebegin', html);
    document.querySelector('.cf-top .thpill, .cf-top .pill')?.insertAdjacentText('beforeend', '');
  },
  // passo 5: mazzo col budget, riquadro e sezione "Troppo care"
  async step5(total, per) {
    const { b, out, total: spent, inc } = await bgRun(total, per);
    const d = tw.datas.get(twDataKey());
    tw.build = { ...b, key: twBuildKey(), src: 'sb', idx: d.idx, numDecks: d.numDecks, inBracket: d.inBracket };
    renderTailor();
    await new Promise((r) => setTimeout(r, 300));
    const noPrice = b.deck.cards.filter((c) => !isBasic(c) && !c.eur).length;
    const lim = total || 0;
    const pct = lim ? Math.min(100, (spent / lim) * 100) : 0;
    const shown = out.filter((o) => inc(o.card) >= 3).sort((x, y) => inc(y.card) - inc(x.card)).slice(0, 12);
    const panel = `<div class="spanel bgres"><div class="bgtop"><span><b>${euro(Math.round(spent)).replace(',00', '')}</b> su ${euro(lim).replace(',00', '')} di budget</span><small>le 99 carte</small></div>
      <div class="bgbar"><i style="width:${pct}%"></i></div>
      <p>${out.length} carte troppo care sostituite con altre della stessa funzione${per ? `, nessuna sopra ${euro(per).replace(',00', '')}` : ''}.${noPrice ? ` ${noPrice === 1 ? '1 carta senza prezzo su Scryfall non conta' : `${noPrice} carte senza prezzo su Scryfall non contano`}.` : ''}</p></div>`;
    document.querySelector('.cf-body .spanel:has(.res)').insertAdjacentHTML('afterend', panel);
    const sec = `<div class="sec"><span class="st">Troppo care</span><span class="sn">${out.length}</span></div>
      <div class="blk">${shown.map((o) => `<button class="bk1"><img src="${esc(o.card.img)}" alt="" loading="lazy"><span>${inc(o.card)}% · <b>${euro(bgPrice(o.card))}</b></span></button>`).join('')}</div>
      <p class="note">Le giocano molti mazzi ${esc(twShort())}${tw.theme.slug ? ' ' + esc(tw.theme.name) : ''}, ma con ${euro(lim).replace(',00', '')} non ci stanno. Le più giocate sono qui; tolgo prima quelle che costano tanto rispetto a quanto sono giocate.</p>`;
    const blk = document.querySelector('.cf-body .sec');
    if (blk) blk.insertAdjacentHTML('beforebegin', sec); else document.querySelector('.cf-body').insertAdjacentHTML('beforeend', sec);
        return { spent, out: out.length, top: shown.map((o) => `${o.card.name} ${bgPrice(o.card)}`) };
  },
};
