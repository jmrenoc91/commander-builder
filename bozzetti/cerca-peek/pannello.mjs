// Bozzetto del pannello "Aggiungi a un mazzo" (anteprima della ricerca globale e scheda carta).
//   python3 -m http.server 8123 &   poi   node bozzetti/cerca-peek/pannello.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'mock.css', 'utf8') + fs.readFileSync(dir + 'pannello.css', 'utf8');
const CARD = 'Goldspan Dragon';

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => {
  localStorage.setItem('cb.decks', JSON.stringify(d));
  const s = JSON.parse(localStorage.getItem('cb.settings') || '{}'); s.homeIntroDone = true;
  localStorage.setItem('cb.settings', JSON.stringify(s));
}, decks);
await pg.reload(); await pg.waitForTimeout(1200);
await pg.evaluate(() => { location.hash = '#/search'; });
await pg.waitForSelector('.gsearch #q');
await pg.fill('#q', CARD); await pg.press('#q', 'Enter');
await pg.waitForFunction(() => document.querySelector('.s-head .st')?.textContent === 'Risultati', null, { timeout: 60000 });
await pg.addStyleTag({ content: css });
await pg.waitForTimeout(2000);
const shot = async (f) => { await pg.waitForTimeout(1500); await pg.screenshot({ path: dir + f }); console.log(f); };

// Disegna il pannello nella .sheet dell'app.
await pg.evaluate(async (CARD) => {
  const R = await import('/js/rules.js');
  const decks = JSON.parse(localStorage.getItem('cb.decks'));
  const img = document.querySelector('.igrid .iimg img').src;
  const card = { name: CARD, color_identity: ['R'] };
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const edge = (ci) => { ci = ci.filter((x) => EDGE[x]); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const pips = (ci) => (ci.length ? ci : ['C']).map((c) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${c}.svg">`).join('');
  const I = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  };
  const count = (d) => d.commanders.length + d.cards.reduce((a, c) => a + (c.qty || 1), 0);
  const row = (d, out) => {
    const id = R.deckIdentity(d);
    const has = d.cards.some((c) => c.name === CARD);
    const maybe = d.id === 'krenk'; // nel bozzetto: Krenko l'ha in Forse
    const art = d.commanders[0]?.art;
    const bt = has ? `<span class="done">${I.check}Già nel mazzo</span>`
      : maybe ? `<span class="bt"><button class="m">${I.plus}Mazzo</button></span>`
        : `<span class="bt"><button class="f">${I.bookmark}Forse</button><button class="m">${I.plus}Mazzo</button></span>`;
    return `<div class="ad-row ${out ? 'out' : ''}">
      ${art ? `<span class="art" style="background-image:url('${art}')"></span>` : ''}
      <i class="edge" style="background:${edge(id)}"></i>
      <span class="in"><span class="nm">${d.name}</span>
        <span class="ft">${pips(id)}<span>${count(d)}/100</span>${out ? '' : maybe ? '<span>· in Forse</span>' : ''}</span></span>
      ${bt}</div>`;
  };
  const fits = (d) => !d.commanders.length || card.color_identity.every((x) => R.deckIdentity(d).includes(x));
  const ok = decks.filter(fits), out = decks.filter((d) => !fits(d));
  const sheet = document.querySelector('#sheet');
  sheet.querySelector('.sheet-body').innerHTML = `
    <div class="ad-head"><img src="${img}"><span class="t"><small>Aggiungi a un mazzo</small><b>${CARD}</b></span>
      <button class="icon-btn">${I.close}</button></div>
    <div class="ad-list">${ok.map((d) => row(d, false)).join('')}</div>
    ${out.length ? `<p class="ad-sub">Fuori dai colori del comandante</p><div class="ad-list">${out.map((d) => row(d, true)).join('')}</div>` : ''}`;
  sheet.classList.add('open');
}, CARD);
await shot('7-aggiungi-a-un-mazzo.png');

// Dopo "Mazzo" su Etali: pannello chiuso, messaggio con Annulla, sotto la carta "In 2 mazzi".
await pg.evaluate(() => {
  document.querySelector('#sheet').classList.remove('open');
  const s = document.querySelector('.igrid .icard .s-in');
  if (s) s.lastChild.textContent = 'In 2 mazzi';
  const t = document.querySelector('#toast'); t.className = 'toast act show'; t.innerHTML = 'Aggiunta a Etali <button>Annulla</button>';
});
await shot('8-aggiunta.png');
await b.close();
