// Bozzetto della home nel nuovo stile. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/home/decks.mjs (una volta)   e   node bozzetti/home/mock.mjs
// Apre l'app vera con i mazzi di decks.json, fotografa la home di oggi, poi la sostituisce col nuovo aspetto (home.css).
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + 'decks.json'));
const css = fs.readFileSync(dir + 'home.css', 'utf8');

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload();
await pg.waitForTimeout(2500);
await pg.screenshot({ path: dir + '0-prima.png' });
await pg.addStyleTag({ content: css });

const draw = async (list) => pg.evaluate(async (list) => {
  const R = await import('/js/rules.js');
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const sym = (t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t}.svg" alt="">`;
  const pips = (d) => { const id = R.deckIdentity(d); return (id.length ? id : ['C']).map(sym).join(''); };
  const euro = (v) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(v);
  const count = (d) => d.cards.reduce((a, c) => a + c.qty, 0) + d.commanders.length;
  const ago = (t) => { const h = (Date.now() - t) / 36e5; return h < 1 ? 'adesso' : h < 24 ? `${Math.round(h)} ore fa` : h < 48 ? 'ieri' : `${Math.round(h / 24)} giorni fa`; };
  const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
  const edge = (d) => { const ci = R.deckIdentity(d); return !ci.length ? '#8f96a6' : ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`; };
  const tint = (d) => { const [a, b] = R.deckTint(R.deckIdentity(d)); return `--c1:${a};--c2:${b}`; };
  const I = {
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" class="f"/><circle cx="12" cy="12" r="1.6" class="f"/><circle cx="19" cy="12" r="1.6" class="f"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    imp: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"/></svg>',
    card: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="11" height="15" rx="2"/><path d="M9 8h4M9 11h4"/></svg>',
    sort: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
  };
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  const [hero, ...rest] = sorted;
  const tile = (d) => {
    const n = count(d);
    const v = R.stats(d).value;
    const arts = d.commanders.slice(0, 2).map((c) => `<i style="background-image:url('${esc(c.art)}')"></i>`).join('');
    return `<a class="dtile glass" style="${tint(d)}">
      <span class="arts ${arts ? '' : 'none'}">${arts}</span>
      <i class="edge" style="background:${edge(d)}"></i>
      <span class="when">${ago(d.updatedAt)}</span>
      <span class="in">
        <span class="nm">${esc(d.name)}</span>
        <span class="cm">${esc(d.commanders.map((c) => R.frontFace(c.name)).join(' + ') || 'Senza comandante')}</span>
        <span class="ft"><span class="pips">${pips(d)}</span>
          <span class="tag ${n < 100 ? 'warn' : ''}">${n}/100</span>${v ? `<span class="tag">${euro(v)}</span>` : ''}</span>
      </span>
      ${n < 100 && n > 0 ? `<span class="bar"><i style="width:${n}%"></i></span>` : ''}
    </a>`;
  };
  const heroHtml = (d) => {
    const cm = d.commanders.slice(0, 2);
    return `<a class="h-hero" style="${tint(d)}">
      <span class="bg" style="background-image:url('${esc(cm[0].art)}')"></span>
      ${cm.map((c, i) => `<span class="cardimg ${cm.length > 1 && !i ? 'two' : ''}"><img src="${esc(c.img)}" alt=""></span>`).join('')}
      <span class="hc">
        <span class="lab">Ultimo modificato · ${ago(d.updatedAt)}</span>
        <span class="pips">${pips(d)}</span>
        <h2>${esc(d.name)}</h2>
        <span class="kp"><b>${count(d)}</b>/100 carte · <b>${euro(R.stats(d).value)}</b></span>
      </span>
    </a>`;
  };
  document.querySelector('.ambient')?.remove();
  const amb = document.createElement('div');
  amb.className = 'ambient';
  if (hero?.commanders[0]) amb.style.backgroundImage = `url('${hero.commanders[0].art}')`;
  document.querySelector('#app').innerHTML = `
    <div class="home2">
      <header class="h-top"><h1>Commander Builder<small>${list.length ? `${list.length} mazzi · ${euro(list.reduce((a, d) => a + R.stats(d).value, 0))}` : 'Nessun mazzo'}</small></h1>
        <button class="rbtn glass" aria-label="Menu">${I.more}</button></header>
      <button class="h-search glass">${I.search}Cerca una carta</button>
      ${hero ? heroHtml(hero) : `
        <div class="h-empty glass">
          <div class="fan">${['Sol Ring', 'Command Tower', 'Arcane Signet'].map((n, i) => `<img src="https://api.scryfall.com/cards/named?exact=${encodeURIComponent(n)}&format=image&version=normal" style="transform:translateX(-50%) rotate(${(i - 1) * 12}deg)" alt="">`).join('')}</div>
          <h2>Il tuo primo mazzo</h2>
          <p>Crea un mazzo partendo dal comandante, oppure importa una lista da Moxfield, Archidekt o ManaBox.</p>
        </div>`}
      ${rest.length ? `<div class="h-sh"><span class="st">Altri mazzi</span><span class="sn">${rest.length}</span><span class="grow"></span><span class="sort">Recenti${I.sort}</span></div>
      <div class="h-list">${rest.map(tile).join('')}</div>` : ''}
      <div class="h-bar glass"><button class="main">${I.plus}Nuovo mazzo</button><button class="sec">${I.imp}Importa lista</button></div>
    </div>`;
  document.querySelector('.home2').prepend(amb);
  scrollTo(0, 0);
}, list);

await draw(decks);
await pg.waitForTimeout(3500);
await pg.screenshot({ path: dir + '1-home.png' });
await pg.evaluate(() => scrollTo(0, document.body.scrollHeight));
await pg.waitForTimeout(800);
await pg.screenshot({ path: dir + '2-home-giu.png' });
await draw([]);
await pg.waitForTimeout(3000);
await pg.screenshot({ path: dir + '3-vuota.png' });
await b.close();
