// Bozzetto 2 della home: parte alta più ricca, in due varianti (A copertina, B carosello). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/home/mock2.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + 'decks.json'));
const css = fs.readFileSync(dir + 'home.css', 'utf8') + fs.readFileSync(dir + 'home2.css', 'utf8');

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload();
await pg.waitForTimeout(1500);
await pg.addStyleTag({ content: css });

const draw = (list, variant, heroName) => pg.evaluate(async ({ list, variant, heroName }) => {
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
    sort: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
    fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  };
  const sorted = [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  const hero = sorted.find((d) => d.name === heroName) || sorted[0];
  const rest = sorted.filter((d) => d !== hero);
  const RC = 2 * Math.PI * 17;
  const rings = (d) => {
    const s = R.stats(d);
    const { categories } = R.functionCounts(d, R.functionsOf);
    const by = Object.fromEntries(categories.map((c) => [c.key, c]));
    return [['land', 'Terre', [36]], ['ramp', 'Ramp'], ['draw', 'Pescate'], ['removal', 'Rimozioni'], ['wipe', 'Wipe']].map(([k, l, r]) => {
      const n = k === 'land' ? s.lands : k === 'ramp' ? (by.ramp?.count || 0) + (by.rocks?.count || 0) : by[k]?.count || 0;
      const min = (r || (k === 'ramp' ? [9] : by[k]?.range) || [1])[0];
      return `<span class="ring ${n < min ? 'low' : ''}"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bgc"/><circle cx="20" cy="20" r="17" class="fgc" stroke-dasharray="${RC}" style="--p:${RC * (1 - Math.min(1, n / min))}"/></svg><b>${n}</b><span>${l}</span></span>`;
    }).join('');
  };
  const tile = (d) => {
    const n = count(d);
    const v = R.stats(d).value;
    const arts = d.commanders.slice(0, 2).map((c) => `<i style="background-image:url('${esc(c.art)}')"></i>`).join('');
    return `<a class="dtile glass" style="${tint(d)}">
      <span class="arts ${arts ? '' : 'none'}">${arts}</span>
      <i class="edge" style="background:${edge(d)}"></i>
      <span class="when">${ago(d.updatedAt)}</span>
      <span class="in"><span class="nm">${esc(d.name)}</span>
        <span class="cm">${esc(d.commanders.map((c) => R.frontFace(c.name)).join(' + ') || 'Senza comandante')}</span>
        <span class="ft"><span class="pips">${pips(d)}</span><span class="tag ${n < 100 ? 'warn' : ''}">${n}/100</span>${v ? `<span class="tag">${euro(v)}</span>` : ''}</span></span>
      ${n < 100 && n > 0 ? `<span class="bar"><i style="width:${n}%"></i></span>` : ''}
    </a>`;
  };
  const top = `<header class="h-top"><h1>Commander Builder<small>${list.length} mazzi · ${euro(list.reduce((a, d) => a + R.stats(d).value, 0))}</small></h1>
        <button class="rbtn glass" aria-label="Menu">${I.more}</button></header>`;
  const cover = (d) => {
    const cm = d.commanders.slice(0, 2);
    return `<section class="cover" style="${tint(d)}">
      <div class="art" style="background-image:url('${esc(cm[0].art)}')"></div>
      ${top}
      <div class="body">
        <div class="txt">
          <span class="lab">Aperto ${ago(d.updatedAt)}</span>
          <span class="pips">${pips(d)}</span>
          <h2>${esc(d.name)}</h2>
          <span class="kp"><b>${count(d)}</b>/100 carte · <b>${euro(R.stats(d).value)}</b></span>
          <span class="go">Continua${I.fwd}</span>
        </div>
        <div class="cw ${cm.length > 1 ? 'two' : ''}">${cm.map((c, i) => `<span class="c3 ${i ? 'second' : ''}"><img src="${esc(c.img)}" alt=""></span>`).reverse().join('')}</div>
      </div>
      <div class="rings glass">${rings(d)}</div>
    </section>`;
  };
  const caro = () => {
    const withCmd = sorted.filter((d) => d.commanders.length);
    const i = withCmd.indexOf(hero);
    const pos = { [-2]: 'l2', [-1]: 'l1', 0: 'mid', 1: 'r1', 2: 'r2' };
    return `<section class="caro" style="${tint(hero)}">
      <div class="art" style="background-image:url('${esc(hero.commanders[0].art)}')"></div>
      ${top}
      <div class="stage">${withCmd.map((d, k) => pos[k - i] ? `<span class="cc ${pos[k - i]}"><img src="${esc(d.commanders[0].img)}" alt=""></span>` : '').join('')}</div>
      <div class="info"><span class="pips">${pips(hero)}</span><h2>${esc(hero.name)}</h2>
        <span class="kp"><b>${count(hero)}</b>/100 carte · <b>${euro(R.stats(hero).value)}</b></span>
        <span class="dots">${withCmd.map((d, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span></div>
    </section>`;
  };
  document.querySelector('#app').innerHTML = `
    <div class="home2 v2">
      ${variant === 'A' ? cover(hero) : caro()}
      <button class="h-search glass">${I.search}Cerca una carta</button>
      <div class="h-sh"><span class="st">${variant === 'A' ? 'Altri mazzi' : 'I tuoi mazzi'}</span><span class="sn">${variant === 'A' ? rest.length : list.length}</span><span class="grow"></span><span class="sort">Recenti${I.sort}</span></div>
      <div class="h-list">${(variant === 'A' ? rest : sorted).map(tile).join('')}</div>
      <div class="h-bar glass"><button class="main">${I.plus}Nuovo mazzo</button><button class="sec">${I.imp}Importa lista</button></div>
    </div>`;
  if (variant === 'B') document.querySelector('.caro .h-top').style.position = 'absolute', Object.assign(document.querySelector('.caro .h-top').style, { left: '14px', right: '14px', top: '0', zIndex: 4 });
  if (variant === 'B') document.querySelector('.caro .stage').style.top = '96px', document.querySelector('.caro').style.height = '480px', document.querySelector('.caro .info').style.top = '370px';
  const amb = document.createElement('div');
  amb.className = 'ambient';
  amb.style.backgroundImage = `url('${hero.commanders[0].art}')`;
  document.querySelector('.home2').prepend(amb);
  scrollTo(0, 0);
}, { list, variant, heroName });

const shot = async (name) => { await pg.waitForTimeout(3500); await pg.screenshot({ path: dir + name }); };
await draw(decks, 'A'); await shot('4-copertina.png');
await draw(decks, 'A', 'Tymna & Thrasios'); await shot('5-copertina-partner.png');
await draw(decks, 'B', 'Atraxa Superfriends'); await shot('6-carosello.png');
await b.close();
