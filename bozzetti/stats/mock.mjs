// Bozzetto della nuova scheda Stats. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/stats/mock.mjs
// Apre l'app vera col mazzo di Etali (bozzetto della home), calcola i numeri con rules.js
// e sostituisce il contenuto della scheda Stats con il nuovo aspetto (stats.css).
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'stats.css', 'utf8');

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload(); await pg.waitForTimeout(1000);
await pg.evaluate(() => { location.hash = '#/deck/etali/stats'; });
await pg.waitForSelector('.curve', { timeout: 30000 });
await pg.addStyleTag({ content: css });

await pg.evaluate(async () => {
  const R = await import('/js/rules.js');
  const { CONFIG } = await import('/js/config.js');
  const deck = JSON.parse(localStorage.getItem('cb.decks')).find((d) => d.id === 'etali');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const eur = (v) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);
  const sym = (t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace('/', '')}.svg" alt="">`;
  const mana = (m) => (m || '').replace(/\{([^}]+)\}/g, (_, t) => sym(t));
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const HEX = { W: '#f3ead2', U: '#4f8fd6', B: '#8c7a8f', R: '#e0553f', G: '#3f9d5a', C: '#a9a9a9' };
  const edge = (c) => { const ci = (c.color_identity || []).filter((x) => EDGE[x]); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const I = {
    chev: '<svg class="ch" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
    fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  };
  const catsOf = (c) => (Array.isArray(c.catsManual) ? c.catsManual : R.functionsOf(c));
  const s = R.stats(deck);
  const { categories } = R.functionCounts(deck, catsOf);
  const state = R.deckState(deck, catsOf);
  const fmt = (n) => n.toFixed(2).replace('.', ',');

  // numeri in alto
  const priced = s.total - s.missingPrices;
  const tiles = `<div class="spanel stiles">
    <div class="stile"><b>${fmt(s.avgMv)}</b><span>Costo medio</span></div>
    <div class="stile"><b>${s.lands}</b><span>Terre</span></div>
    <div class="stile"><b>${s.types.Creature || 0}</b><span>Creature</span></div>
    <div class="stile"><b>${Math.round(s.value / priced)}<small> €</small></b><span>A carta</span></div>
  </div>`;

  // funzioni con fascia
  const open = 'draw';
  // Ogni barra ha la sua scala: la fascia sta a circa due terzi, così le funzioni piccole non spariscono accanto alle terre.
  const scale = (x) => Math.max(x.n, x.range[1] * 1.5);
  const LAB = { land: 'Terre', rocks: 'Rocce', ramp: 'Ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe' };
  const fcards = (key) => {
    const cat = categories.find((c) => c.key === key);
    return `<div class="fcards">${cat.cards.map((c) => `<button class="fcard"><img src="${esc(c.art)}" alt=""><span>${esc(R.frontFace(c.name).split(',')[0])}</span></button>`).join('')}</div>`;
  };
  const fb = (x) => {
    const lbl = x.st === 'ok' ? '' : x.st === 'low' ? `−${x.diff}` : `+${x.diff}`;
    return `<button class="fb ${x.st} ${x.key === open ? 'open' : ''}">
      <span class="l">${LAB[x.key]}</span>
      <span class="t"><span class="band" style="left:${(x.range[0] / scale(x)) * 100}%;width:${((x.range[1] - x.range[0]) / scale(x)) * 100}%"></span><span class="f" style="width:${(x.n / scale(x)) * 100}%"></span></span>
      <span class="v"><b>${x.n}</b> / ${x.range[0]}–${x.range[1]}</span>${I.chev}
    </button>${x.key === open ? fcards(x.key) : ''}`;
  };
  const extra = categories.filter((c) => !c.range).map((c) => `<button class="fb none">
      <span class="l">${esc(c.label)}</span><span class="t"><span class="f" style="width:${(c.count / Math.max(c.count, 10)) * 100}%"></span></span>
      <span class="v"><b>${c.count}</b></span>${I.chev}</button>`).join('');
  const inBand = state.filter((x) => x.st === 'ok').length;
  const low = state.filter((x) => x.st === 'low').map((x) => LAB[x.key]);
  const funcs = `<div class="spanel">
    <div class="sp-h"><span class="st">Funzioni</span><span class="r"><b>${inBand} su ${state.length}</b> nella fascia tipica</span></div>
    <div class="fbars">${state.map(fb).join('')}<div class="fsep"></div>${extra}</div>
    ${low.length ? `<button class="fmore"><span>Da rinforzare: <b>${low.join(', ')}</b></span>${I.fwd}</button>` : ''}
  </div>`;

  // curva: creature e altre magie
  const cre = Array(8).fill(0); const oth = Array(8).fill(0);
  deck.cards.forEach((c) => { const t = R.mainType(c); if (t === 'Land') return; const i = Math.min(7, Math.floor(c.cmc)); (t === 'Creature' ? cre : oth)[i] += c.qty; });
  const maxC = Math.max(...cre.map((n, i) => n + oth[i]));
  const C1 = '#338ced', C2 = '#e76624';
  const curve = `<div class="spanel">
    <div class="sp-h"><span class="st">Curva di mana</span><span class="r">media <b>${fmt(s.avgMv)}</b> · terre escluse</span></div>
    <div class="curve2">${cre.map((n, i) => {
      const tot = n + oth[i]; const h = (v) => (v / maxC) * 122;
      return `<div class="cc"><span class="n">${tot || ''}</span>${oth[i] ? `<span class="seg2" style="height:${h(oth[i])}px;background:${C2}"></span>` : ''}${n ? `<span class="seg2" style="height:${h(n)}px;background:${C1}"></span>` : ''}</div>`;
    }).join('')}</div>
    <div class="cx">${cre.map((_, i) => `<span>${i === 7 ? '7+' : i}</span>`).join('')}</div>
    <div class="legend"><span><i style="background:${C1}"></i>Creature ${cre.reduce((a, b) => a + b)}</span><span><i style="background:${C2}"></i>Altre magie ${oth.reduce((a, b) => a + b)}</span></div>
  </div>`;

  // tipi
  const types = [...R.TYPE_ORDER, 'Other'].filter((t) => s.types[t]).map((t) => [R.TYPE_NAMES[t], s.types[t]]).sort((a, b) => b[1] - a[1]);
  const maxT = types[0][1];
  const tipi = `<div class="spanel">
    <div class="sp-h"><span class="st">Tipi</span></div>
    <div class="tbars">${types.map(([l, n]) => `<div class="tb2"><span class="l">${l}</span><span class="t"><span class="f" style="width:${(n / maxT) * 100}%"></span></span><span class="v">${n}</span></div>`).join('')}</div>
  </div>`;

  // colori: simboli nei costi contro fonti
  const mb = R.manaBase(deck);
  const colori = `<div class="spanel">
    <div class="sp-h"><span class="st">Colori</span><span class="r">costi contro terre</span></div>
    ${mb.map((m) => `<div class="mcol">
      <div class="mc-h">${sym(m.color)}<b>${R.COLOR_NAMES[m.color]}</b>${m.short ? '<span class="warn">Poche terre</span>' : '<span class="ok">Coperto</span>'}</div>
      <div class="mbar"><span>Nei costi</span><span class="t"><span class="f" style="width:${m.pipShare * 100}%;background:${HEX[m.color]}"></span></span><span class="v"><b>${Math.round(m.pipShare * 100)}%</b> · ${m.pips} simb.</span></div>
      <div class="mbar"><span>Terre</span><span class="t"><span class="f light" style="width:${m.landShare * 100}%;background:${HEX[m.color]}"></span></span><span class="v"><b>${Math.round(m.landShare * 100)}%</b> · ${m.landSources} terre</span></div>
      <div class="mbar"><span>Altre fonti</span><span></span><span class="v"><b>${m.otherSources}</b> carte</span></div>
    </div>`).join('')}
    <p class="snote">Le terre che cercano altre terre (es. Evolving Wilds) non contano come fonti.</p>
  </div>`;

  // carte più care, come righe del Mazzo
  const all = [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...deck.cards];
  const top = all.filter((c) => R.cardPrice(c) > 0).sort((a, b) => R.cardPrice(b) - R.cardPrice(a)).slice(0, 10);
  const care = `<div class="spanel">
    <div class="sp-h"><span class="st">Le più care</span><span class="r">prime 10: <b>${eur(top.reduce((a, c) => a + R.cardPrice(c), 0))}</b></span></div>
    <div class="panel">${top.map((c, i) => `<div class="crow">
      ${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}<i class="edge" style="background:${edge(c)}"></i>
      <span class="rank">${i + 1}</span>
      <span class="mid"><span class="nm">${esc(R.frontFace(c.name))}</span><span class="sub">${esc(R.subtypeOf(c))}</span></span>
      <span class="rt"><span class="mc">${mana(R.frontFace(c.mana_cost))}</span><span class="pr">${eur(R.cardPrice(c))}</span></span>
    </div>`).join('')}</div>
  </div>`;

  const foot = `<p class="sfoot">${s.missingPrices} carte senza prezzo Cardmarket non sono nel valore.<br>Prezzi aggiornati ${new Date(deck.pricesAt || Date.now()).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>`;
  document.querySelector('#tab').innerHTML = tiles + funcs + curve + tipi + colori + care + foot;
});

await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900);
const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
const H = await pg.evaluate(() => document.querySelector('#tab').scrollHeight);
let n = 1;
for (let dy = 0; dy < H; dy += 700) {
  await pg.evaluate((v) => scrollTo(0, v), y + dy); await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${dir}${n++}-stats.png` });
}
await b.close();
