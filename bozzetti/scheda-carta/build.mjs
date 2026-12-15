// Bozzetto della nuova scheda carta. Uso: node build.mjs (dalla cartella del bozzetto), poi node shoot.mjs
import fs from 'fs';
const cards = JSON.parse(fs.readFileSync('cards.json'));
const by = (n) => cards.find((c) => c.name.startsWith(n));
const sym = (t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace(/[{}/]/g, '')}.svg" alt="">`;
const mana = (m) => (m || '').replace(/\{[^}]+\}/g, sym);
const eur = (v) => (v == null ? '—' : Number(v).toFixed(2).replace('.', ',') + ' €');
const setIcon = (s) => `data:image/svg+xml;base64,${fs.readFileSync(`${s}.svg`).toString('base64')}`;
const text = (t) => t.split('\n').map((l) => `<p>${mana(l).replace(/\(([^)]+)\)/g, '<i>($1)</i>').replace(/^(Dash|Strive)/, '<b>$1</b>')}</p>`).join('');

const I = {
  prev: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  prints: '<svg viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8"/><path d="M17 14v4a1 1 0 01-1 1H6a1 1 0 01-1-1V8a1 1 0 011-1h4"/></svg>',
  maybe: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path d="M4 18h16M5 15L4 7l5 4 3-6 3 6 5-4-1 8z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
};
const CATS = ['Rocce di mana', 'Altro ramp', 'Pescate', 'Rimozioni', 'Board wipe', 'Tutor', 'Counter'];

function page({ c, owned, foil, qty, nav, edh, cats, manual, lang }) {
  const set = (c.set || '').toUpperCase();
  const decks = Math.round((edh.inc / 100) * 18016).toString().replace(/\B(?=(\d{3})+$)/g, '.');
  const synW = Math.min(100, Math.abs(edh.syn));
  return `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="sheet.css"></head>
<body style="--c1:#e0603a;--c2:#3fa66b">
<div class="behind"></div>
<div class="sheet ${owned ? '' : 'with-bar'}">
  <div class="amb" style="background-image:url(${c.art})"></div>
  <div class="grip"></div>
  <div class="head">
    <div class="seg glass"><b class="${lang === 'en' ? 'on' : ''}">EN</b><b class="${lang === 'it' ? 'on' : ''}">IT</b></div>
    <div class="nav"><button class="ib">${I.prev}</button><span>${nav}</span><button class="ib">${I.next}</button></div>
    <button class="ib glass round">${I.close}</button>
  </div>
  <div class="scroll">
    <div class="stage">
      <div class="glow" style="background-image:url(${c.art})"></div>
      <div class="card3d ${foil ? 'is-foil' : ''}"><img src="${c.img}" alt=""><div class="foil"></div><div class="glare"></div></div>
      ${foil ? '<span class="foil-tag">Foil</span>' : ''}
    </div>
    <div class="under">
      <button class="pill glass">${I.prints}${owned ? 'Cambia stampa' : 'Vedi stampe'}</button>
    </div>

    <div class="title">
      <h2>${c.name}</h2><span class="cost">${mana(c.mana_cost)}</span>
    </div>
    <div class="type">${c.type_line}</div>
    <div class="setline">
      <i class="seticon r-${c.rarity}" style="--m:url(${setIcon(c.set)})"></i>
      <span>${c.set_name} · ${set} #${c.cn} · ${c.released.slice(0, 4)}</span>
    </div>
    <div class="tags">
      <span class="tag ok">${I.check}Legale in Commander</span>
      <span class="tag">${c.rarity === 'mythic' ? 'Mitica' : 'Rara'}</span>
    </div>

    <div class="glass box otext">${text(c.oracle_text)}</div>

    <div class="glass box prices">
      <div class="pt ${owned && !foil ? 'sel' : ''}"><span>Normale</span><b>${eur(c.eur)}</b>${owned && !foil ? '<em>nel mazzo</em>' : ''}</div>
      <div class="pt ${owned && foil ? 'sel' : ''}"><span>Foil</span><b>${eur(c.eur_foil)}</b>${owned && foil ? '<em>nel mazzo</em>' : ''}</div>
      <a class="cm">${I.ext}<span>Cardmarket</span></a>
    </div>

    <div class="glass box edh">
      <div class="lab">EDHREC <span>con Etali, Primal Conqueror</span></div>
      <div class="stat"><div class="sv"><b>${edh.inc}%</b><span>dei mazzi · ${decks} su 18.016</span></div><div class="bar"><i style="width:${edh.inc}%"></i></div></div>
      <div class="stat"><div class="sv"><b class="${edh.syn >= 0 ? 'pos' : 'neg'}">${edh.syn > 0 ? '+' : ''}${edh.syn}%</b><span>sinergia</span></div>
        <div class="bar mid"><i class="${edh.syn >= 0 ? 'pos' : 'neg'}" style="${edh.syn >= 0 ? `left:50%;width:${synW / 2}%` : `right:50%;width:${synW / 2}%`}"></i></div></div>
    </div>

    ${owned ? `
    <div class="glass box deckbox">
      <div class="lab">Nel mazzo</div>
      <div class="qrow">
        <div class="stepper"><button>${I.minus}</button><b>${qty}</b><button disabled>${I.plus}</button></div>
        <label class="switch"><span>Foil</span><i class="${foil ? 'on' : ''}"></i></label>
      </div>
      <div class="acts">
        <button>${I.maybe}<span>Forse</span></button>
        <button>${I.crown}<span>Comandante</span></button>
        <button class="danger">${I.trash}<span>Togli</span></button>
      </div>
    </div>
    <div class="glass box funcs">
      <div class="lab">Funzione nel mazzo <span>${manual ? 'scelta da te' : 'riconosciuta dal testo'}</span></div>
      <div class="chips">${CATS.map((k) => `<b class="${cats.includes(k) ? 'on' : ''}">${k}</b>`).join('')}</div>
      ${manual ? '<button class="link">Torna al riconoscimento automatico</button>' : ''}
    </div>` : ''}
    <div class="end"></div>
  </div>
  ${owned ? '' : `
  <div class="bar-bottom">
    <button class="add">${I.plus}Aggiungi al mazzo</button>
    <button class="sec glass">${I.maybe}Forse</button>
  </div>`}
</div>
<script>
// Nell'app la carta segue giroscopio e dito; qui un movimento automatico (fermo negli screenshot con ?still).
const card = document.querySelector('.card3d');
const still = location.search.includes('still');
let t0 = performance.now();
(function tilt(t) { const a = still ? 1.1 : (t - t0) / 1000; const rx = Math.sin(a * 1.3) * 7, ry = Math.cos(a * 0.9) * 11;
  card.style.setProperty('--rx', rx + 'deg'); card.style.setProperty('--ry', ry + 'deg');
  card.style.setProperty('--gx', 50 + ry * 3 + '%'); card.style.setProperty('--gy', 50 - rx * 3 + '%');
  if (!still) requestAnimationFrame(tilt); })(t0);
</script>
</body></html>`;
}

const rag = by('Ragavan'), twin = by('Twinflame');
fs.writeFileSync('1-nel-mazzo.html', page({ c: rag, owned: true, foil: true, qty: 1, nav: '18 / 41', edh: { inc: 48, syn: 40 }, cats: ['Altro ramp'], manual: true, lang: 'en' }));
fs.writeFileSync('2-da-idee.html', page({ c: twin, owned: false, foil: false, nav: '6 / 60', edh: { inc: 80, syn: 74 }, cats: [], lang: 'en' }));
