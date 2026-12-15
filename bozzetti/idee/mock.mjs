// Bozzetto della nuova scheda Idee (vista Carte, Lista). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/idee/mock.mjs
// Apre l'app vera con un mazzo di Etali (mazzo medio EDHREC meno qualche carta), fotografa la scheda Idee
// di oggi, poi sostituisce il contenuto della scheda con il nuovo aspetto (idee.css) e lo fotografa.
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const edh = JSON.parse(fs.readFileSync(dir + 'edh.json'));
const css = fs.readFileSync(dir + 'idee.css', 'utf8');
const URL0 = 'http://localhost:8123/index.html';

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto(URL0);

// Mazzo: comandante + mazzo medio senza alcune creature (così compaiono tra le idee).
const drop = ['Orcish Lumberjack', 'Squee, the Immortal', 'Treasonous Ogre', 'Dockside Extortionist'];
const id = await pg.evaluate(async ({ avg, drop }) => {
  const api = await import('/js/api.js');
  const names = ['Etali, Primal Conqueror // Etali, Primal Sickness', ...avg.filter((x) => !drop.includes(x.name)).map((x) => x.name)];
  const { found } = await api.collection(names.map((name) => ({ name: name.split(' // ')[0] })));
  const [cmd, ...rest] = found;
  const qty = Object.fromEntries(avg.map((x) => [x.name, x.qty]));
  const deck = {
    id: 'etali', name: 'Etali, Primal Conqueror', commanders: [cmd],
    cards: rest.map((c) => ({ ...c, qty: qty[c.name] || 1, foil: false })),
    maybe: [], createdAt: Date.now(), updatedAt: Date.now(), pricesAt: Date.now(),
  };
  const { found: mb } = await api.collection([{ name: 'Treasonous Ogre' }]);
  deck.maybe = mb;
  localStorage.setItem('cb.decks', JSON.stringify([deck]));
  return deck.id;
}, { avg: edh.avg, drop });

// Scheda Idee di oggi.
await pg.reload();
await pg.waitForTimeout(1500);
await pg.evaluate((id) => { location.hash = `#/deck/${id}/ideas`; }, id);
await pg.waitForSelector('.grid .grid-card', { timeout: 60000 });
await pg.waitForLoadState('networkidle');
await pg.evaluate(() => document.querySelector('[data-l="3"]')?.click());
await pg.waitForTimeout(4000);
await pg.waitForLoadState('networkidle');
const y0 = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
await pg.evaluate((y) => scrollTo(0, y), y0);
await pg.waitForTimeout(600);
await pg.screenshot({ path: dir + '0-prima.png' });

// Nuovo aspetto.
await pg.addStyleTag({ content: css });
await pg.evaluate(async ({ page }) => {
  const api = await import('/js/api.js');
  const rules = await import('/js/rules.js');
  const deck = JSON.parse(localStorage.getItem('cb.decks'))[0];
  const owned = new Set([...deck.cards, ...deck.commanders].map((c) => c.name));
  const maybe = new Set(deck.maybe.map((c) => c.name));
  const list = page.lists[3]; // Creature
  const metas = list.cards;
  const { found } = await api.collection(metas.map((m) => ({ name: m.name })));
  const byName = new Map(found.flatMap((c) => [[c.name, c], [c.name.split(' // ')[0], c]]));
  const { found: sim } = await api.collection(page.similar.map((name) => ({ name })));

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const eur = (v) => (v == null ? '—' : Number(v).toFixed(2).replace('.', ',') + ' €');
  const sym = (m) => (m || '').replace(/\{([^}]+)\}/g, (_, t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace('/', '')}.svg" alt="">`);
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const edge = (c) => { const ci = (c.color_identity || []).filter((x) => EDGE[x]); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const I = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    sliders: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    chev: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
    right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  };

  const rows = metas.map((m) => ({ m, c: byName.get(m.name) })).filter((x) => x.c && !owned.has(x.c.name));
  const row = ({ m, c }, i) => {
    const inM = maybe.has(c.name);
    const syn = m.synergy ?? 0;
    return `<div class="crow irow" style="--d:${i * 30}ms">
      ${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}
      <i class="edge" style="background:${edge(c)}"></i>
      <span class="mid">
        <span class="nm">${esc(rules.frontFace(c.name))}</span>
        <span class="ist">
          <span class="ibar"><i style="width:${m.inclusion}%"></i></span><b>${m.inclusion}%</b>
          ${syn ? `<span class="syn ${syn > 0 ? 'pos' : 'neg'}">${syn > 0 ? '+' : '−'}${Math.abs(syn)} sinergia</span>` : ''}
          ${inM ? `<span class="mtag">${I.bookmark}Forse</span>` : ''}
        </span>
      </span>
      <span class="rt"><span class="mc">${sym(rules.frontFace(c.mana_cost))}</span><span class="pr">${eur(c.eur)}</span></span>
      <button class="addb" aria-label="Aggiungi">${I.plus}</button>
    </div>`;
  };

  const tile = ({ m, c }, i) => {
    const syn = m.synergy ?? 0;
    return `<div class="icard" style="--d:${i * 30}ms">
      <button class="iimg"><img src="${esc(c.img)}" alt="">${maybe.has(c.name) ? `<span class="imb">${I.bookmark}</span>` : ''}</button>
      <div class="iinfo">
        <span class="inum"><b>${m.inclusion}%</b>${syn ? `<span class="${syn > 0 ? 'pos' : 'neg'}">${syn > 0 ? '+' : '−'}${Math.abs(syn)}</span>` : ''}</span>
        <span class="grow"></span>
        <button class="addb" aria-label="Aggiungi">${I.plus}</button>
      </div>
    </div>`;
  };

  const lists = page.lists.map((l, i) => {
    const left = i === 3 ? rows.length : l.cards.filter((x) => !owned.has(x.name)).length;
    return `<button class="ichip ${i === 3 ? 'on' : ''}">${esc(l.title)}<span>${left}</span></button>`;
  }).join('');

  document.querySelector('#tab').innerHTML = `
    <div class="iseg glass"><i class="ipill"></i>
      <button class="on">Carte</button><button>Consigli</button><button>Mazzo medio</button>
    </div>
    <div class="tools">
      <label class="field glass">${I.search}<input type="search" placeholder="Filtra i suggerimenti"></label>
      <button class="tb glass" aria-label="Vista">${I.sliders}</button>
    </div>
    <button class="ictx">Tutti i mazzi · 18.016 <i>·</i> Più giocate prima <i>·</i> Nascoste le tue</button>

    <div class="sims">
      <div class="ilab">Comandanti simili</div>
      <div class="simrow">${sim.map((c) => `<button class="sim"><span class="av"><img src="${esc(c.art)}" alt=""></span><span class="sn2">${esc(rules.frontFace(c.name).split(',')[0])}</span></button>`).join('')}</div>
    </div>


    <div class="lsec">
      <div class="sh"><span class="st">Creature</span><span class="sn">${rows.length}</span><span class="grow"></span><span class="stot">4 di 13</span></div>
      <div class="igrid">${rows.map(tile).join('')}</div>
    </div>`;

  const bar = document.createElement('div');
  bar.className = 'catbar';
  bar.innerHTML = `<button class="cb-arr" aria-label="Categoria precedente"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button>
    <button class="cb-name"><span>Creature</span><b>${rows.length}</b><svg viewBox="0 0 24 24"><path d="M7 14l5-5 5 5"/></svg></button>
    <button class="cb-arr" aria-label="Categoria successiva"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button>`;
  const cs = getComputedStyle(document.querySelector('#tab'));
  bar.style.setProperty('--c1', cs.getPropertyValue('--c1')); bar.style.setProperty('--c2', cs.getPropertyValue('--c2'));
  document.body.appendChild(bar);
  document.querySelector('#tab').style.paddingBottom = '96px';

  window.__cats = () => {
    const sheet = document.querySelector('#sheet');
    sheet.querySelector('.sheet-body').innerHTML = `
      <div class="sheet-head"><strong class="vp-title">Categorie</strong><button class="icon-btn">${I.close}</button></div>
      <div class="catlist">${page.lists.map((l, i) => {
        const left = i === 3 ? rows.length : l.cards.filter((x) => !owned.has(x.name)).length;
        return `<button class="cl-row ${i === 3 ? 'on' : ''} ${left ? '' : 'none'}"><span>${esc(l.title)}</span>
          <b>${left ? left : 'tutte nel mazzo'}</b>${i === 3 ? I.check : ''}</button>`;
      }).join('')}</div>`;
    sheet.classList.add('open');
  };

  // Pannello delle categorie che esce dalla barra (al posto della finestra dal basso).
  window.__pop = () => {
    const pop = document.createElement('div');
    pop.className = 'catpop';
    pop.style.setProperty('--c1', bar.style.getPropertyValue('--c1')); pop.style.setProperty('--c2', bar.style.getPropertyValue('--c2'));
    pop.innerHTML = page.lists.map((l, i) => {
      const left = i === 3 ? rows.length : l.cards.filter((x) => !owned.has(x.name)).length;
      return `<button class="cp ${i === 3 ? 'on' : ''} ${left ? '' : 'none'}"><span>${esc(l.title)}</span><b>${left || I.check}</b></button>`;
    }).join('');
    const dim = document.createElement('div');
    dim.className = 'catdim';
    document.body.append(dim, pop);
    bar.classList.add('open');
  };

  // Pannello Vista della scheda Idee (aperto solo per la seconda foto).
  const seg = (opts, cur) => `<div class="seg">${opts.map(([v, l]) => `<button class="${v === cur ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  window.__vista = () => {
    const sheet = document.querySelector('#sheet');
    sheet.querySelector('.sheet-body').innerHTML = `
      <div class="sheet-head"><strong class="vp-title">Vista</strong><button class="icon-btn">${I.close}</button></div>
      <div class="vp">
        <div class="vp-row"><span>Versione</span><button class="ipick">Tutti i mazzi (18.016)${I.chev}</button></div>
        <div class="vp-row"><span>Ordina</span>${seg([['inc', 'Più giocate'], ['syn', 'Sinergia'], ['price', 'Prezzo']], 'inc')}</div>
        <div class="vp-row"><span>Mostra</span>${seg([['grid', 'Immagini'], ['list', 'Lista']], 'grid')}</div>
        <div class="vp-row"><span>Nascondi quelle già nel mazzo</span><button class="switch on"><i></i></button></div>
        <p class="vp-note">Sotto ogni carta: <b>60%</b> = mazzi su EDHREC con questo comandante che la giocano; <b class="pos">+53</b> = sinergia, quanto è più giocata con lui rispetto agli altri mazzi dei suoi colori.</p>
      </div>`;
    sheet.classList.add('open');
  };
}, { page: edh.page });

await pg.waitForLoadState('networkidle');
await pg.waitForTimeout(800);
const y1 = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 130);
await pg.evaluate((y) => scrollTo(0, y), y1);
await pg.waitForTimeout(600);
await pg.evaluate(() => document.querySelector('.igrid').style.setProperty('--cols', 2));
for (const [dy, name] of [[0, '6-in-cima'], [900, '6-giu']]) {
  await pg.evaluate((y) => scrollTo(0, y), y1 + dy);
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: `${dir}${name}.png` });
}
await pg.evaluate(() => window.__pop());
await pg.waitForTimeout(700);
await pg.screenshot({ path: dir + '8-categorie-barra.png' });
await b.close();
