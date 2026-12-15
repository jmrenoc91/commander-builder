// Bozzetto della nuova scheda Cerca. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/cerca/mock.mjs
// Apre l'app vera con i mazzi del bozzetto della home (Etali in testa), cerca su Scryfall come l'app,
// poi sostituisce il contenuto della scheda con il nuovo aspetto (cerca.css).
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'cerca.css', 'utf8');

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => { localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.homeIntroDone', '1'); }, decks);
await pg.reload(); await pg.waitForTimeout(1200);
await pg.evaluate(() => { location.hash = '#/deck/etali/search'; });
await pg.waitForSelector('.grid .grid-card', { timeout: 60000 });
await pg.addStyleTag({ content: css });

// Funzioni di disegno dentro la pagina.
await pg.evaluate(async () => {
  const api = await import('/js/api.js');
  const R = await import('/js/rules.js');
  const decks = JSON.parse(localStorage.getItem('cb.decks'));
  const deck = decks.find((d) => d.id === 'etali');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const eur = (v) => (v == null ? '—' : Number(v).toFixed(2).replace('.', ',') + ' €');
  const sym = (m) => (m || '').replace(/\{([^}]+)\}/g, (_, t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace('/', '')}.svg" alt="">`);
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const edge = (c) => { const ci = (c.color_identity || []).filter((x) => EDGE[x]); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const sub = (c) => { const t = R.frontFace(c.type_line); return t.includes('—') ? t.split('—')[1].trim() : t; };
  const I = {
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    sliders: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  };
  const owned = new Map(deck.cards.map((c) => [c.name, c.qty]));
  owned.set(deck.commanders[0].name, 1);
  const maybe = new Set(['Goldspan Dragon', 'Reliquary Tower']);
  const TYPES = ['Tutte', 'Creature', 'Istantanei', 'Stregonerie', 'Artefatti', 'Incantesimi', 'Planeswalker', 'Terre'];

  const tile = (c, i, { global } = {}) => {
    const q = owned.get(c.name);
    const inDecks = decks.filter((d) => d.cards.some((x) => x.name === c.name) || d.commanders.some((x) => x.name === c.name));
    const right = global
      ? (inDecks.length ? `<span class="s-in"><i style="background:${edge({ color_identity: R.deckIdentity(inDecks[0]) })}"></i>${inDecks.length > 1 ? `In ${inDecks.length} mazzi` : esc(inDecks[0].name.split(',')[0])}</span>` : '')
      : q ? '' : `<button class="addb">${I.plus}</button>`;
    return `<div class="icard ${!global && q ? 'own' : ''}">
      <button class="iimg"><img src="${esc(c.img)}" alt="">
        ${!global && q ? `<span class="s-own">${I.check}Nel mazzo</span>` : ''}
        ${!global && maybe.has(c.name) ? `<span class="imb">${I.bookmark}</span>` : ''}</button>
      <div class="iinfo"><span class="s-price">${eur(c.eur)}</span>${right}</div>
    </div>`;
  };
  const row = (c) => {
    const q = owned.get(c.name);
    return `<div class="crow srow">
      ${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}
      <i class="edge" style="background:${edge(c)}"></i>
      <span class="mid"><span class="nm">${esc(R.frontFace(c.name))}</span><span class="sub">${esc(sub(c))}${q ? '<span class="q2">nel mazzo</span>' : ''}</span></span>
      <span class="rt"><span class="mc">${sym(R.frontFace(c.mana_cost))}</span><span class="pr">${eur(c.eur)}</span></span>
      ${q ? `<span class="ownb">${I.check}</span>` : `<button class="addb">${I.plus}</button>`}
    </div>`;
  };
  const tools = (q, ctx, typeOn = 0) => `
    <div class="s-tools">
      <div class="tools">
        <label class="field glass">${I.search}<input type="search" placeholder="Cerca una carta, anche in italiano" value="${esc(q)}">${q ? `<button class="clear">${I.close}</button>` : ''}</label>
        <button class="tb glass" aria-label="Filtri e vista">${I.sliders}</button>
      </div>
      <button class="ictx">${ctx}</button>
      <div class="tpills">${TYPES.map((t, i) => `<button class="tpill ${i === typeOn ? 'on' : ''}">${t}</button>`).join('')}</div>
    </div>`;

  window.__data = async (query) => (await api.search(query)).cards;
  window.__deckTab = (cards, { q = '', mode = 'c2', title, total, ctx, typeOn = 0 }) => {
    const body = mode === 'rows' ? `<div class="panel">${cards.map(row).join('')}</div>`
      : `<div class="igrid ${mode === 'c3' ? 'c3' : ''}">${cards.map((c, i) => tile(c, i)).join('')}</div>`;
    document.querySelector('#tab').innerHTML = `${tools(q, ctx, typeOn)}
      <div class="s-head"><span class="st">${title}</span><span class="grow"></span><span class="stot">${total}</span></div>
      ${body}`;
  };
  const seg = (opts, cur, wide) => `<div class="seg ${wide ? 'wide' : ''}">${opts.map(([v, l]) => `<button class="${v === cur ? 'active' : ''}">${l}</button>`).join('')}</div>`;
  const sw = (on) => `<button class="switch ${on ? 'on' : ''}"><i></i></button>`;
  window.__panel = () => {
    const sheet = document.querySelector('#sheet');
    sheet.querySelector('.sheet-body').innerHTML = `
      <div class="sheet-head"><strong class="vp-title">Filtri e vista</strong><button class="icon-btn">${I.close}</button></div>
      <div class="vp">
        <div class="vp-row"><span>Mostra</span>${seg([['c2', 'Carte'], ['rows', 'Lista']], 'c2')}</div>
        <div class="vp-row col"><span>Ordina</span>${seg([['edh', 'Popolarità'], ['name', 'Nome'], ['cmc', 'Costo'], ['eur', 'Prezzo']], 'edh', true)}</div>
        <p class="vp-h">Filtri</p>
        <div class="vp-row"><span class="vlab">Colori del comandante<small>Solo carte giocabili con Etali</small></span>${sw(true)}</div>
        <div class="vp-row"><span class="vlab">Legali in Commander</span>${sw(true)}</div>
        <div class="vp-row"><span class="vlab">Solo comandanti</span>${sw(false)}</div>
        <div class="vp-row"><span class="vlab">Nascondi quelle già nel mazzo</span>${sw(false)}</div>
        <p class="vp-note">Oltre al nome (inglese o italiano) puoi usare la sintassi di Scryfall: <code>t:dragon</code> tipo, <code>o:draw</code> testo, <code>mv&lt;=3</code> costo.</p>
      </div>`;
    sheet.classList.add('open');
  };
  window.__global = (cards, q, popular = []) => {
    const app = document.querySelector('#app');
    app.innerHTML = `<div class="gtop"><a class="ic">${I.back}</a><span class="ttl">Cerca</span></div>
      <main class="gpage">
        ${tools(q, q ? `${cards.length ? '277 carte' : ''} <i>·</i> Legali in Commander <i>·</i> Più giocate prima` : 'Tutte le carte di Scryfall')}
        ${q ? `<div class="s-head"><span class="st">Risultati</span><span class="grow"></span><span class="stot">277</span></div>
        <div class="igrid">${cards.map((c, i) => tile(c, i, { global: true })).join('')}</div>`
        : `<div class="s-head"><span class="st">Ricerche recenti</span></div>
        <div class="recent">${['Sol Ring', 'dragon', 't:goblin o:haste', 'Fatal Push', 'Anello Unico', 'o:treasure'].map((r) => `<button class="glass">${I.clock}${esc(r)}</button>`).join('')}</div>
        <div class="s-head"><span class="st">Più giocate in Commander</span></div>
        <div class="igrid">${popular.map((c, i) => tile(c, i, { global: true })).join('')}</div>`}
      </main>`;
    app.style.cssText = '--c1:#8f96a6;--c2:#5b6170;--glass:rgba(28,31,40,.6);--gline:rgba(255,255,255,.08)';
  };
});

const ctxDeck = '<b style="font-weight:600;color:#e3e6ec">12.855</b> carte <i>·</i> Colori di Etali <i>·</i> Legali <i>·</i> Più giocate prima';
const pop = await pg.evaluate(() => window.__data('id<=r legal:commander'));
const shot = async (name, top = true) => {
  await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900);
  if (top) {
    const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
    await pg.evaluate((y) => scrollTo(0, y), y); await pg.waitForTimeout(500);
  }
  await pg.screenshot({ path: dir + name + '.png' });
};
const opts = { title: 'Più giocate nei tuoi colori', total: '', ctx: ctxDeck };
await pg.evaluate(([c, o]) => window.__deckTab(c.slice(0, 12), { ...o, mode: 'c2' }), [pop, opts]); await shot('1-carte-2col');
await pg.evaluate(([c, o]) => window.__deckTab(c.slice(0, 24), { ...o, mode: 'c3' }), [pop, opts]); await shot('2-carte-3col');
await pg.evaluate(([c, o]) => window.__deckTab(c.slice(0, 20), { ...o, mode: 'rows' }), [pop, opts]); await shot('3-lista');

const dr = await pg.evaluate(() => window.__data('dragon id<=r legal:commander t:creature'));
await pg.evaluate((c) => window.__deckTab(c.slice(0, 10), { q: 'dragon', mode: 'c2', title: 'Risultati', total: `${c.length}`,
  ctx: `<b style="font-weight:600;color:#e3e6ec">${c.length}</b> carte <i>·</i> Colori di Etali <i>·</i> Legali <i>·</i> Più giocate prima`, typeOn: 1 }), dr);
await shot('4-ricerca');
await pg.evaluate(() => window.__panel()); await pg.waitForTimeout(600);
await pg.screenshot({ path: dir + '5-filtri.png' });

await pg.evaluate(() => { document.querySelector('#sheet').classList.remove('open'); document.body.classList.remove('noscroll'); scrollTo(0, 0); });
const gd = await pg.evaluate(() => window.__data('dragon legal:commander'));
await pg.evaluate((c) => window.__global(c.slice(0, 10), 'dragon'), gd); await pg.evaluate(() => scrollTo(0, 0)); await shot('6-globale', false);
const gp = await pg.evaluate(() => window.__data('legal:commander'));
await pg.evaluate((c) => window.__global([], '', c.slice(0, 6)), gp); await pg.evaluate(() => scrollTo(0, 0)); await shot('7-globale-vuota', false);
await b.close();
