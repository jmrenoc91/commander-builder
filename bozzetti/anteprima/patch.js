
// ===== bozzetto "Anteprima su cui lavorare" (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
const MK = {
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  ban: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h13M14 4.5L17.5 8 14 11.5"/><path d="M20 16H7M10 12.5L6.5 16l3.5 3.5"/></svg>',
  card: ICON.card, redo: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5"/><path d="M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5"/></svg>',
};
const mkRows = () => [...document.querySelectorAll('.cf .rwrap')].filter((w) => w.querySelector('.crow[data-sec]'));
const mkRow = (name) => mkRows().find((w) => w.querySelector('.nm').textContent.includes(name));
const mkCard = (w) => { const r = w.querySelector('.crow'); return tw.groups[+r.dataset.sec].list[+r.dataset.i]; };
function mkAlts(c) {
  const d = tw.datas.get(twDataKey()); const B = tw.build;
  const out = new Set([...B.deck.cards, ...tw.pick.cards, ...B.blocked.map((b) => b.card)].map((x) => x.name));
  const a = B.plan.add.find((x) => x.card.name === c.name) || {};
  const key = FILL_LABEL[a.why] ? a.why : null;
  const seen = new Set();
  const m = (x) => lookup(B.idx, x.name) || {};
  const list = d.pool.filter((x) => !out.has(x.name) && !seen.has(x.name) && seen.add(x.name))
    .filter((x) => (mainType(x) === 'Land') === (mainType(c) === 'Land'))
    .filter((x) => (key ? (catsOf(x) || []).includes(key) : mainType(x) === mainType(c)))
    .sort((x, y) => (m(y).inclusion ?? 0) - (m(x).inclusion ?? 0)).slice(0, 8);
  return { key, list: list.map((x) => ({ c: x, m: m(x) })) };
}
const mkInfo = ({ c, m }) => `<div class="icard"><button class="iimg"><img src="${esc(c.img)}" alt=""></button>
  <div class="iinfo"><span class="inum">${m.inclusion != null ? `<b>${m.inclusion}%</b>` : ''}${m.synergy ? `<span class="${m.synergy > 0 ? 'pos' : 'neg'}">${m.synergy > 0 ? '+' : '−'}${Math.abs(m.synergy)}</span>` : ''}${cardBadges(c)}</span>
  <button class="addb mkput" aria-label="Metti questa">${MK.swap}</button></div></div>`;
function mkSwapBox(c) {
  const { key, list } = mkAlts(c);
  const lab = key ? FILL_LABEL[key] : TYPE_NAMES[mainType(c)];
  return `<div class="mkswap"><div class="mkst"><b>Al posto di ${esc(frontFace(c.name))}</b><span>${esc(lab)} · le più giocate che non hai, adatte al bracket ${tw.n}</span></div>
    <div class="gstrip">${list.map(mkInfo).join('')}</div>
    <p class="mkhint">Tocca ${MK.swap} sotto una carta per metterla al suo posto: resterà anche se rifai il mazzo.</p></div>`;
}
const mkActs = (on = '') => `<div class="mkacts">
  <button>${MK.card}<span>Scheda</span></button>
  <button class="${on === 'swap' ? 'on' : ''}">${MK.swap}<span>Scambia</span></button>
  <button class="${on === 'lock' ? 'on' : ''}">${MK.lock}<span>Blocca</span></button>
  <button class="d">${MK.ban}<span>Escludi</span></button></div>`;
window.__mk = {
  pick(keys) { // prima carta con uno dei motivi dati
    for (const k of keys) { const w = mkRows().find((w) => tw.build.plan.add.find((x) => x.card.name === mkCard(w).name)?.why === k); if (w) return mkCard(w).name; }
    return mkCard(mkRows()[0]).name;
  },
  names(sec, n) { return mkRows().filter((w) => tw.groups[+w.querySelector('.crow').dataset.sec].k === sec).slice(0, n).map((w) => mkCard(w).name); },
  // A: tocco → riga aperta con le azioni
  open(name, swap = false) {
    const w = mkRow(name); w.classList.add('mkopen');
    w.insertAdjacentHTML('beforeend', mkActs(swap ? 'swap' : '') + (swap ? mkSwapBox(mkCard(w)) : ''));
  },
  // B: swipe a sinistra come nel Mazzo
  swipe(name) {
    const w = mkRow(name);
    w.insertAdjacentHTML('afterbegin', `<div class="acts"><button class="a-swp">${MK.swap}<span>Scambia</span></button><button class="a-lck">${MK.lock}<span>Blocca</span></button><button class="a-del">${MK.ban}<span>Escludi</span></button></div>`);
    w.style.setProperty('--x', '-210px');
  },
  swapBelow(name) { const w = mkRow(name); w.insertAdjacentHTML('beforeend', mkSwapBox(mkCard(w))); w.classList.add('mkopen'); },
  // stato dopo qualche modifica
  state({ locked = [], excluded = [], swapped = [] }) {
    locked.forEach((n) => { const w = mkRow(n); w.classList.add('mklock'); w.querySelector('.nm').insertAdjacentHTML('beforeend', `<span class="mklk">${MK.lock}</span>`); });
    swapped.forEach(([n, alt]) => {
      const w = mkRow(n); const c = mkCard(w);
      const a = mkAlts(c).list.find((x) => !alt || x.c.name === alt) || mkAlts(c).list[0];
      const nc = a.c;
      w.querySelector('.rart')?.setAttribute('src', nc.art || '');
      w.querySelector('.nm').innerHTML = gcName(nc, esc(frontFace(nc.name))) + `<span class="mklk">${MK.lock}</span>`;
      w.querySelector('.sub').textContent = subtypeOf(nc);
      w.querySelector('.whyp').textContent = `Scelta da te · al posto di ${frontFace(c.name)}`;
      w.querySelector('.mc').innerHTML = manaHtml(frontFace(nc.mana_cost));
      const ip = w.querySelector('.ipct'); if (ip) ip.textContent = (a.m.inclusion ?? 0) + '%';
      w.classList.add('mklock');
    });
    excluded.forEach((n) => { const w = mkRow(n); w.classList.add('mkout'); w.querySelector('.whyp').textContent = 'Esclusa · tocca per rimetterla'; });
    const nMod = locked.length + excluded.length + swapped.length;
    document.querySelector('.cf-bar').insertAdjacentHTML('beforebegin', `<div class="mkredo"><div><b>${nMod} modifiche</b><span>${[
      swapped.length ? `${swapped.length} scambiata` : '', locked.length ? `${locked.length} bloccate` : '', excluded.length ? `${excluded.length} esclusa` : ''].filter(Boolean).join(' · ')}</span></div>
      <button>${MK.redo}Rifai il mazzo</button></div>`);
  },
};
