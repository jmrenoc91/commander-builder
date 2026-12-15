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
const DECK = process.env.DECK || 'etali'; // es. DECK=krenk per un altro mazzo
const SFX = DECK === 'etali' ? '' : '-' + DECK;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload(); await pg.waitForTimeout(1000);
await pg.evaluate((id) => { location.hash = `#/deck/${id}/stats`; }, DECK);
await pg.waitForSelector('.curve', { timeout: 30000 });
await pg.addStyleTag({ content: css });

await pg.evaluate(async (DECK) => {
  const R = await import('/js/rules.js');
  const { CONFIG } = await import('/js/config.js');
  const deck = JSON.parse(localStorage.getItem('cb.decks')).find((d) => d.id === DECK);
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
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/></svg>',
  };
  const catsOf = (c) => (Array.isArray(c.catsManual) ? c.catsManual : R.functionsOf(c));
  const s = R.stats(deck);
  const { categories } = R.functionCounts(deck, catsOf);
  const state = R.deckState(deck, catsOf);
  const fmt = (n) => n.toFixed(2).replace('.', ',');

  // numeri in alto
  const priced = s.total - s.missingPrices;
  const tiles = `<div class="spanel stiles">
    <div class="stile"><b>${fmt(s.avgMv)}</b><span>Costo medio</span><em>terre escluse</em></div>
    <div class="stile"><b>${s.lands}</b><span>Terre</span><em class="${state[0].st}">fascia ${CONFIG.LANDS_RANGE.join('–')}</em></div>
    <div class="stile"><b>${s.types.Creature || 0}</b><span>Creature</span><em>${Math.round(((s.types.Creature || 0) / s.total) * 100)}% del mazzo</em></div>
    <div class="stile"><b>${Math.round(s.value / priced)}<small> €</small></b><span>A carta</span><em>in media</em></div>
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
      <span class="v"><b>${x.n}</b> / ${x.range[0]}–${x.range[1]}</span><span class="sg">${lbl || I.ok}</span>${I.chev}
    </button>${x.key === open ? fcards(x.key) : ''}`;
  };
  const extra = categories.filter((c) => !c.range).map((c) => `<button class="fb none">
      <span class="l">${esc(c.label)}</span><span class="t"><span class="f" style="width:${(c.count / Math.max(c.count, 10)) * 100}%"></span></span>
      <span class="v"><b>${c.count}</b></span><span></span>${I.chev}</button>`).join('');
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
  // Linee della griglia ogni 5 carte e lineetta della media (costo medio) sulla scala delle colonne.
  const step = 5; const top = Math.ceil(maxC / step) * step;
  const grid = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const avgX = ((s.avgMv + 0.5) / 8) * 100;
  const curve = `<div class="spanel">
    <div class="sp-h"><span class="st">Curva di mana</span><span class="r">terre escluse</span></div>
    <div class="cwrap">
      ${grid.map((g) => `<i class="gl" style="bottom:${(g / top) * 130}px"><span>${g || ''}</span></i>`).join('')}
      <i class="avg" style="left:${avgX}%"><span>media ${fmt(s.avgMv)}</span></i>
      <div class="curve2">${cre.map((n, i) => {
        const tot = n + oth[i]; const h = (v) => (v / top) * 130;
        return `<div class="cc"><span class="n">${tot || ''}</span>${oth[i] ? `<span class="seg2 o" style="height:${h(oth[i])}px"></span>` : ''}${n ? `<span class="seg2 c" style="height:${h(n)}px"></span>` : ''}</div>`;
      }).join('')}</div>
    </div>
    <div class="cx">${cre.map((_, i) => `<span>${i === 7 ? '7+' : i}</span>`).join('')}</div>
    <div class="legend"><span><i class="c"></i>Creature <b>${cre.reduce((a, b) => a + b)}</b></span><span><i class="o"></i>Altre magie <b>${oth.reduce((a, b) => a + b)}</b></span></div>
  </div>`;

  // tipi
  const types = [...R.TYPE_ORDER, 'Other'].filter((t) => s.types[t]).map((t) => [R.TYPE_NAMES[t], s.types[t]]).sort((a, b) => b[1] - a[1]);
  const maxT = types[0][1];
  // Tipi contro il mazzo medio EDHREC (lineetta bianca = media, etichetta = quante ne mancano o avanzano).
  const api = await import('/js/api.js');
  const E = await import('/js/edhrec.js');
  let cmp = [];
  try { cmp = E.typeComparison(deck, (await api.edhrecPage(deck.commanders.map((c) => c.name))).types); } catch { cmp = []; }
  const rows = cmp.length ? cmp.filter((r) => R.TYPE_NAMES[r.type]).sort((a, b) => b.mine - a.mine)
    : types.map(([l, n]) => ({ label: l, mine: n }));
  const maxT2 = Math.max(...rows.flatMap((r) => [r.mine, r.avg || 0]), 1);
  const tchip = (r) => { if (r.avg == null) return ''; const d = r.mine - r.avg; return Math.abs(d) <= 1 ? I.ok : d < 0 ? `−${-d}` : `+${d}`; };
  const tipi = `<div class="spanel">
    <div class="sp-h"><span class="st">Tipi</span><span class="r">${cmp.length ? 'contro la media EDHREC' : `su ${s.total} carte`}</span></div>
    <div class="tbars">${rows.map((r) => `<div class="tb2 ${r.avg != null ? 'avg' : ''}"><span class="l">${r.label || R.TYPE_NAMES[r.type]}</span>
      <span class="t"><span class="f" style="width:${(r.mine / maxT2) * 100}%"></span>${r.avg != null ? `<i class="tk" style="left:${(r.avg / maxT2) * 100}%"></i>` : ''}</span>
      <span class="v">${r.mine}${r.avg != null ? `<small>/ ${r.avg}</small>` : ''}</span>${r.avg != null ? `<span class="sg">${tchip(r)}</span>` : ''}</div>`).join('')}</div>
    ${cmp.length ? '<p class="snote">La lineetta bianca è la media dei mazzi EDHREC con questo comandante.</p>' : ''}
  </div>`;

  // colori: simboli nei costi contro fonti
  const mb = R.manaBase(deck);
  const colori = `<div class="spanel">
    <div class="sp-h"><span class="st">Colori</span><span class="r">costi contro terre</span></div>
    ${mb.map((m) => `<div class="mcol">
      <div class="mc-h" style="--mc:${HEX[m.color]}"><span class="halo">${sym(m.color)}</span><b>${R.COLOR_NAMES[m.color]}</b>${m.short ? `<span class="warn">${I.warn}Poche terre</span>` : `<span class="ok">${I.ok}Coperto</span>`}</div>
      <div class="mbar"><span>Nei costi</span><span class="t"><span class="f" style="width:${m.pipShare * 100}%;--mc:${HEX[m.color]}"></span></span><span class="v"><b>${Math.round(m.pipShare * 100)}%</b> · ${m.pips} simb.</span></div>
      <div class="mbar"><span>Terre</span><span class="t"><span class="f light" style="width:${m.landShare * 100}%;--mc:${HEX[m.color]}"></span></span><span class="v"><b>${Math.round(m.landShare * 100)}%</b> · ${m.landSources} terre</span></div>
      <div class="mbar"><span>Altre fonti</span><span></span><span class="v"><b>${m.otherSources}</b> carte</span></div>
    </div>`).join('')}
    <p class="snote">Le terre che cercano altre terre (es. Evolving Wilds) non contano come fonti.</p>
  </div>`;

  const foot = `<p class="sfoot">${s.missingPrices} carte senza prezzo Cardmarket non sono nel valore.<br>Prezzi aggiornati ${new Date(deck.pricesAt || Date.now()).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>`;
  document.querySelector('#tab').innerHTML = tiles + funcs + curve + tipi + colori + foot;
}, DECK);

await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900);
const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
const H = await pg.evaluate(() => document.querySelector('#tab').scrollHeight);
let n = 1;
for (const [v, name] of [['fc', '7-argento'], ['fd', '8-verde-acqua']]) {
  await pg.evaluate((v) => { document.querySelector('#tab').classList.remove('fa', 'fb3', 'fc', 'fd'); document.querySelector('#tab').classList.add(v); }, v);
  await pg.evaluate((v) => scrollTo(0, v), y); await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${dir}${name}${SFX}.png` });
  const yt = await pg.evaluate(() => [...document.querySelectorAll('.spanel')].find((p) => p.textContent.includes('Tipi')).getBoundingClientRect().top + scrollY - 140);
  await pg.evaluate((v) => scrollTo(0, v), yt); await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${dir}${name}-tipi${SFX}.png` });
}
for (let dy = 0; dy < H; dy += 700) {
  await pg.evaluate((v) => scrollTo(0, v), y + dy); await pg.waitForTimeout(500);
  if (DECK === 'etali') await pg.screenshot({ path: `${dir}${n++}-stats.png` });
}
await b.close();
