// Bozzetto di Consigli e Mazzo medio nel nuovo stile. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/consigli/mock.mjs
// Apre l'app vera con un mazzo di Etali (mazzo medio EDHREC senza una carta su quattro, più qualche scelta
// personale), poi sostituisce il contenuto della scheda Idee con il nuovo aspetto (consigli.css) e lo fotografa.
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const edh = JSON.parse(fs.readFileSync(dir + '../idee/edh.json'));
const css = fs.readFileSync(dir + 'consigli.css', 'utf8');
const mine = ['Chaos Warp', 'Vandalblast', 'Gruul Signet', 'Rampant Growth', 'Thrill of Possibility'];

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
const id = await pg.evaluate(async ({ avg, mine }) => {
  const api = await import('/js/api.js');
  const keep = avg.filter((x, i) => i % 4 !== 1);
  const names = ['Etali, Primal Conqueror', ...keep.map((x) => x.name.split(' // ')[0]), ...mine.filter((n) => !avg.some((a) => a.name === n))];
  const { found } = await api.collection(names.map((name) => ({ name })));
  const [cmd, ...rest] = found;
  const qty = Object.fromEntries(avg.map((x) => [x.name, x.qty]));
  const deck = { id: 'etali', name: 'Etali', commanders: [cmd], cards: rest.map((c) => ({ ...c, qty: qty[c.name] || 1, foil: false })), maybe: [], createdAt: Date.now(), updatedAt: Date.now(), pricesAt: Date.now() };
  localStorage.setItem('cb.decks', JSON.stringify([deck]));
  return deck.id;
}, { avg: edh.avg, mine });
await pg.reload(); await pg.waitForTimeout(1500);
await pg.evaluate((id) => { location.hash = `#/deck/${id}/ideas`; }, id);
await pg.waitForSelector('.igrid', { timeout: 60000 });
await pg.addStyleTag({ content: css });

// Prepara i dati e le due viste (window.__smart / window.__avg).
await pg.evaluate(async ({ page, avg }) => {
  const api = await import('/js/api.js');
  const R = await import('/js/rules.js');
  const E = await import('/js/edhrec.js');
  const deck = JSON.parse(localStorage.getItem('cb.decks'))[0];
  const idx = E.pageIndex(page);
  const top = [...idx.values()].sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0)).slice(0, 150).map((c) => c.name);
  const { found: pool } = await api.collection([...new Set([...top, ...avg.map((a) => a.name)])].map((n) => ({ name: n.split(' // ')[0] })));
  const byName = new Map(pool.flatMap((c) => [[c.name, c], [R.frontFace(c.name), c]]));
  const catsOf = (c) => R.functionsOf(c);

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const sym = (m) => (m || '').replace(/\{([^}]+)\}/g, (_, t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace('/', '')}.svg" alt="">`);
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const edge = (c) => { const ci = (c.color_identity || []).filter((x) => EDGE[x]); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const I = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  };
  const seg = (i) => `<div class="iseg glass" style="--i:${i}"><i class="ipill"></i>
    ${['Carte', 'Consigli', 'Mazzo medio'].map((l, k) => `<button class="${k === i ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const card = (c, extra = '') => {
    const m = E.lookup(idx, c.name);
    const syn = m?.synergy ?? 0;
    return `<div class="icard">
      <button class="iimg"><img src="${esc(c.img)}" alt="">${extra}</button>
      <div class="iinfo">
        <span class="inum">${m?.inclusion != null ? `<b>${m.inclusion}%</b>` : ''}${syn ? `<span class="${syn > 0 ? 'pos' : 'neg'}">${syn > 0 ? '+' : '−'}${Math.abs(syn)}</span>` : ''}</span>
        <button class="addb" aria-label="Aggiungi">${I.plus}</button>
      </div></div>`;
  };
  const pctRow = (c) => {
    const m = E.lookup(idx, c.name);
    return `<div class="crow">
      ${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}
      <i class="edge" style="background:${edge(c)}"></i>
      <span class="mid"><span class="nm">${esc(R.frontFace(c.name))}</span><span class="sub">${esc(R.subtypeOf(c))}</span></span>
      <span class="rt"><span class="mc">${sym(R.frontFace(c.mana_cost))}</span>
        ${m?.inclusion != null ? `<span class="pct" style="margin-top:5px"><b>${m.inclusion}%</b></span>` : '<span class="pct none" style="margin-top:5px"><b>non su EDHREC</b></span>'}</span>
    </div>`;
  };
  const NAMES = { draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe', rock: 'Rocce di mana', ramp: 'Altro ramp', tutor: 'Tutor', counter: 'Counter' };
  const C = 2 * Math.PI * 17;

  window.__smart = () => {
    const gaps = E.gapSuggestions(deck, catsOf, pool, idx, R.functionsOf);
    const types = E.typeComparison(deck, page.types).filter((t) => t.type !== 'Battle' || t.mine);
    const max = Math.max(...types.flatMap((t) => [t.mine, t.avg]));
    const cuts = E.cutCandidates(deck, idx);
    document.querySelector('#tab').innerHTML = `${seg(1)}
      <p class="cx-note">Basato su <b>18.016</b> mazzi EDHREC con questo comandante.</p>
      <div class="sh"><span class="st">Funzioni da rinforzare</span><span class="sn">${gaps.length}</span></div>
      ${gaps.map((g) => `<div class="gbox glass">
        <div class="ghead">
          <span class="gring"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bgc"/>
            <circle cx="20" cy="20" r="17" class="fgc" stroke-dasharray="${C}" style="stroke-dashoffset:${C * (1 - Math.min(1, g.count / g.range[0]))};${g.count ? '' : 'opacity:0'}"/></svg><b>${g.count}</b></span>
          <span class="gtit"><span class="st">${NAMES[g.key] || g.label}</span>
            <span class="gsub">Fascia tipica ${g.range[0]}–${g.range[1]} · <em>ne mancano ${g.need}</em></span></span>
        </div>
        <div class="gstrip">${g.cards.map((c) => card(c)).join('')}</div>
        ${g.cards.length > 1 ? `<div class="gdots">${g.cards.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      </div>`).join('')}
      <div class="sh"><span class="st">Tipi rispetto alla media</span></div>
      <div class="panel">${types.map((t) => {
        const off = Math.abs(t.mine - t.avg) >= (t.type === 'Land' ? 3 : 5);
        return `<div class="tyrow ${off ? 'off' : ''}"><span class="tyn">${R.TYPE_NAMES[t.type] || t.type}</span>
          <span class="tybar"><i style="width:${t.mine / max * 100}%"></i><u style="left:${t.avg / max * 100}%"></u></span>
          <span class="tyv"><b>${t.mine}</b><span> / ${t.avg}</span></span></div>`;
      }).join('')}</div>
      <div class="tyleg"><span><i></i>Il tuo mazzo</span><span><u></u>Media EDHREC</span></div>
      <div class="sh"><span class="st">Possibili tagli</span><span class="sn">${cuts.length}</span></div>
      <div class="panel">${cuts.map((x) => pctRow(x.card)).join('')}</div>
      <p class="sfoot">Le carte meno giocate con questo comandante. Non per forza sono da togliere: le scelte personali sono il bello del Commander. Scorri una riga a sinistra per Forse o Togli.</p>
      <div style="height:40px"></div>`;
  };

  window.__avg = () => {
    const diff = E.averageDiff(deck, avg);
    const tot = avg.reduce((n, a) => n + a.qty, 0) + 1;
    const miss = diff.missing.reduce((n, m) => n + m.qty, 0);
    const have = tot - miss;
    const groups = {};
    diff.missing.forEach((m) => { const c = byName.get(m.name) || byName.get(R.frontFace(m.name)); if (c) (groups[R.mainType(c)] ||= []).push({ m, c }); });
    const order = R.TYPE_ORDER.filter((t) => groups[t]);
    document.querySelector('#tab').innerHTML = `${seg(2)}
      <div class="avbox glass">
        <div class="avtop"><b>${have}</b><span>delle ${tot} carte della lista media</span></div>
        <div class="avbar"><i style="width:${have / tot * 100}%"></i></div>
        <div class="avsub">La lista che EDHREC costruisce con le carte più giocate da questo comandante.</div>
        <button class="avbtn">Completa su misura</button>
      </div>
      <div class="sh"><span class="st">Ti mancano</span><span class="sn">${miss}</span></div>
      ${order.map((t) => `<div class="sh" style="padding-top:10px"><span class="st" style="font-size:14.5px">${R.TYPE_NAMES[t]}</span><span class="sn">${groups[t].reduce((n, x) => n + x.m.qty, 0)}</span></div>
        <div class="igrid">${groups[t].map(({ m, c }) => card(c, m.qty > 1 ? `<span class="avq">×${m.qty}</span>` : '')).join('')}</div>`).join('')}
      <div class="sh" style="padding-top:26px"><span class="st">Tue scelte fuori dalla lista</span><span class="sn">${diff.extra.length}</span></div>
      <div class="panel">${diff.extra.length ? diff.extra.map(pctRow).join('') : '<div class="empty-ok">Tutte le tue carte sono nella lista media.</div>'}</div>
      <div style="height:40px"></div>`;
  };
}, { page: edh.page, avg: edh.avg });

const shot = async (name) => { await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900); await pg.screenshot({ path: `${dir}${name}.png` }); };
const y0 = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
await pg.evaluate(() => window.__smart());
await pg.evaluate((y) => scrollTo(0, y), y0); await shot('1-consigli');
// la seconda striscia fatta scorrere di una carta e mezza, per far vedere lo swipe
await pg.evaluate(() => { const s = document.querySelectorAll('.gstrip')[1]; if (s) { s.scrollLeft = s.firstElementChild.offsetWidth + 18; const d = s.nextElementSibling?.children; if (d) { d[0].className = ''; d[1].className = 'on'; } } });
await pg.evaluate((y) => scrollTo(0, y + 520), y0); await shot('2-consigli-swipe');
const yT = await pg.evaluate(() => [...document.querySelectorAll('.sh')].find((e) => e.textContent.includes('Tipi')).getBoundingClientRect().top + scrollY - 130);
await pg.evaluate((y) => scrollTo(0, y), yT); await shot('3-tipi-tagli');
await pg.evaluate(() => window.__avg());
await pg.evaluate((y) => scrollTo(0, y), y0); await shot('4-mazzo-medio');
const yE = await pg.evaluate(() => document.body.scrollHeight - 900);
await pg.evaluate((y) => scrollTo(0, y), yE); await shot('5-mazzo-medio-fondo');
await b.close();
