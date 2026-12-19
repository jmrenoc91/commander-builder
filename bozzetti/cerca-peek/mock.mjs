// Bozzetto: pressione lunga in Cerca e ricerche recenti con swipe. Dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/cerca-peek/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'mock.css', 'utf8');
const RECENT = ['Sol Ring', 'dragon', 't:goblin o:haste', 'Fatal Push', 'Anello Unico', 'o:treasure'];

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate(([d, r]) => {
  localStorage.setItem('cb.decks', JSON.stringify(d));
  const s = JSON.parse(localStorage.getItem('cb.settings') || '{}');
  s.homeIntroDone = true; s.recentSearches = r;
  localStorage.setItem('cb.settings', JSON.stringify(s));
}, [decks, RECENT]);
await pg.reload(); await pg.waitForTimeout(1200);

const I = {
  card: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="11" height="15" rx="2"/><path d="M9 8h4M9 11h4"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
};
// Anteprima: stessa struttura e stessi stili di showPeek.
const peek = (i, sub, acts) => pg.evaluate(({ i, sub, acts }) => {
  document.querySelector('.peek')?.remove();
  const img = document.querySelectorAll('.igrid .iimg img')[i];
  const name = img.alt;
  const page = document.querySelector('.deckpage, .gsearch');
  const pk = document.createElement('div');
  pk.className = 'peek on';
  pk.style.cssText = page.style.cssText;
  pk.innerHTML = `<div class="pk-card"><img src="${img.src.replace('/small/', '/normal/')}"></div>
    <div class="pk-info"><div class="pk-n">${name.split(' // ')[0]}</div><div class="pk-s">${sub}</div></div>
    <div class="pk-acts">${acts.map(([cls, ic, l]) => `<button class="${cls}">${ic}${l}</button>`).join('')}</div>`;
  document.body.append(pk);
  return name;
}, { i, sub, acts });
const shot = async (f) => { await pg.waitForTimeout(1500); await pg.screenshot({ path: dir + f }); console.log(f); };

// 1–2: Cerca nel mazzo di Etali.
await pg.evaluate(() => { location.hash = '#/deck/etali/search'; });
await pg.waitForSelector('.igrid .icard', { timeout: 60000 });
await pg.addStyleTag({ content: css });
await pg.waitForTimeout(2500);
const info = await pg.evaluate(() => [...document.querySelectorAll('.igrid .icard')].map((c) => ({
  n: c.querySelector('img').alt, own: !!c.querySelector('.addb.done'), p: c.querySelector('.s-price').textContent })));
const free = info.findIndex((c) => !c.own);
const own = info.findIndex((c) => c.own);
let n = await peek(free, info[free].p.replace(/[A-Z]+$/, ''),
  [['', I.card, 'Scheda'], ['', I.layers, 'Stampe'], ['', I.bookmark, 'Forse'], ['', I.plus, 'Aggiungi']]);
await shot('1-mazzo-peek.png');
n = await peek(own, `Già nel mazzo · ${info[own].p.replace(/[A-Z]+$/, '')}`,
  [['', I.card, 'Scheda'], ['', I.layers, 'Stampe'], ['off', I.check, 'Nel mazzo']]);
await shot('2-mazzo-peek-tua.png');
await pg.evaluate(() => document.querySelector('.peek')?.remove());

// 3: ricerca globale con una ricerca, anteprima con Scheda e Stampe.
await pg.evaluate(() => { location.hash = '#/search'; });
await pg.waitForSelector('.gsearch #q');
await pg.fill('#q', 'Sol Ring'); await pg.press('#q', 'Enter');
await pg.waitForFunction(() => document.querySelector('.s-head .st')?.textContent === 'Risultati', null, { timeout: 60000 });
await pg.waitForTimeout(2000);
const g = await pg.evaluate(() => { const c = document.querySelector('.igrid .icard'); return { p: c.querySelector('.s-price').textContent, inn: c.querySelector('.s-in')?.textContent || '' }; });
await peek(0, `${g.p.replace(/[A-Z]+$/, '')}${g.inn ? ' · ' + g.inn : ''}`, [['', I.card, 'Scheda'], ['', I.layers, 'Stampe']]);
await shot('3-globale-peek.png');
await pg.evaluate(() => document.querySelector('.peek')?.remove());

// 4–5: ricerche recenti come righe, una aperta con lo swipe, poi tolta con Annulla.
await pg.evaluate((r) => { window.__r = r; }, RECENT);
await pg.click('[data-a="clear"]');
await pg.waitForSelector('.recent'); await pg.waitForTimeout(3000);
const rows = (list, openI) => pg.evaluate(({ list, openI, I }) => {
  document.querySelector('.hint')?.remove(); const rec = document.querySelector('.recent, .recent2');
  rec.previousElementSibling.innerHTML = '<span class="st">Ricerche recenti</span><span class="grow"></span><button class="clr">Cancella tutte</button>';
  rec.outerHTML = `<div class="rlist recent2">${list.map((x, i) => `<div class="rwrap" style="--x:${i === openI ? '-76px' : '0px'}">
      <div class="rrow">${I.clock}<span>${x}</span>${I.back.replace('<svg', '<svg class="go"')}</div>
      <div class="acts"><button class="d">${I.trash}Togli</button></div></div>`).join('')}</div>
    ${openI >= 0 ? '<p class="hint">Swipe a sinistra su una ricerca per toglierla</p>' : ''}`;
}, { list, openI, I });
await rows(RECENT, 2);
await shot('4-recenti-swipe.png');
await rows(RECENT.filter((x, i) => i !== 2), -1);
await pg.evaluate(() => { const t = document.querySelector('#toast'); t.className = 'toast act show'; t.innerHTML = 'Ricerca tolta <button>Annulla</button>'; });
await shot('5-recenti-tolta.png');
// 6: dopo Cancella tutte.
await pg.evaluate(() => {
  document.querySelector('.recent2').remove();
  document.querySelector('.clr').closest('.s-head').remove();
  const t = document.querySelector('#toast'); t.className = 'toast act show'; t.innerHTML = 'Ricerche recenti cancellate <button>Annulla</button>';
});
await pg.evaluate(() => scrollTo(0, 0));
await shot('6-cancella-tutte.png');
await b.close();
