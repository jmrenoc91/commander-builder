// Bozzetto 3 della home: copertina (variante A) con il pannello Stato del mazzo, ad anelli o a barre. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/home/mock2.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + 'decks.json'));
const css = fs.readFileSync(dir + 'home.css', 'utf8') + fs.readFileSync(dir + 'home2.css', 'utf8') + fs.readFileSync(dir + 'home3.css', 'utf8');

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload();
await pg.waitForTimeout(1500);
await pg.addStyleTag({ content: css });

const draw = (list, variant, heroName, rs) => pg.evaluate(async ({ list, variant, heroName, rs }) => {
  const { CONFIG } = await import('/js/config.js');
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

  const state = (d) => {
    const s = R.stats(d);
    const { categories } = R.functionCounts(d, R.functionsOf);
    const items = [{ key: 'land', l: 'Terre', n: s.lands, r: CONFIG.LANDS_RANGE }, ...categories.filter((c) => c.range).map((c) => ({ key: c.key, l: { rocks: 'Rocce', ramp: 'Ramp' }[c.key] || c.label, n: c.count, r: c.range }))];
    items.forEach((x) => { x.st = x.n < x.r[0] ? 'low' : x.n > x.r[1] ? 'high' : 'ok'; });
    const good = items.filter((x) => x.st !== 'low').length;
    const lows = items.filter((x) => x.st === 'low');
    const chk = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    const ring = (x, i) => {
      const r = 21, C = 2 * Math.PI * r, full = x.r[1];
      const p = Math.min(1, x.n / full);
      const b0 = x.r[0] / full;
      const gid = `g${i}`;
      const [a, b] = { low: ['#f3c04f', '#e0803a'], ok: ['#6fe3a8', '#2fa38a'], high: ['#9ec5ff', '#4a7fd9'] }[x.st];
      return `<span class="r2 ${x.st}">
        <svg viewBox="0 0 54 54"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
          <circle cx="27" cy="27" r="${r}" class="tr" fill="none"/>
          <circle cx="27" cy="27" r="${r}" class="band" fill="none" stroke-dasharray="${C * (1 - b0) - 2} ${C}" stroke-dashoffset="${-C * b0}"/>
          ${x.n ? `<circle cx="27" cy="27" r="${r}" class="fg" fill="none" stroke="url(#${gid})" stroke-dasharray="${C * p} ${C}"/>` : ''}</svg>
        <span class="n">${x.n}</span><span class="l">${x.l}</span>
        <span class="d ${x.st}">${x.st === 'ok' ? chk : x.st === 'low' ? `−${x.r[0] - x.n}` : `+${x.n - x.r[1]}`}</span></span>`;
    };
    const bar = (x) => {
      const max = Math.max(x.r[1] * 1.3, x.n);
      return `<div class="b2 ${x.st}"><span class="l">${x.l}</span>
        <span class="t"><span class="band" style="left:${x.r[0] / max * 100}%;width:${(x.r[1] - x.r[0]) / max * 100}%"></span><span class="f" style="width:${x.n / max * 100}%"></span></span>
        <span class="v"><b>${x.n}</b> / ${x.r[0]}–${x.r[1]}</span></div>`;
    };
    const fwd = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>';
    return `<div class="state glass">
      <div class="sh"><b>Stato del mazzo</b><span><em>${good} su ${items.length}</em> nella fascia tipica</span></div>
      ${rs === 'bars' ? `<div class="bars2">${items.map(bar).join('')}</div>` : `<div class="rr">${items.map(ring).join('')}</div>`}
      ${lows.length ? `<div class="fix"><span>Da rinforzare: <b>${lows.map((x) => x.l).join(', ')}</b></span>${fwd}</div>`
        : `<div class="fix good"><span><b>Tutto nella fascia tipica</b></span></div>`}
    </div>`;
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
      ${state(d)}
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
}, { list, variant, heroName, rs });

const shot = async (name) => { await pg.waitForTimeout(3500); await pg.screenshot({ path: dir + name }); };
await draw(decks, 'A', null, 'rings'); await shot('7-anelli.png');
await draw(decks, 'A', 'Krenko goblin', 'rings'); await shot('8-anelli-krenko.png');
await draw(decks, 'A', null, 'bars'); await shot('9-barre.png');
await b.close();
