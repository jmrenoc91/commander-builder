// Bozzetto dei menu ⋯ (home e mazzo). Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/menu/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'menu.css', 'utf8');
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const I = {
  x: svg('<path d="M7 7l10 10M17 7L7 17"/>'),
  down: svg('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"/>'),
  up: svg('<path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"/>'),
  undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'), clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>'),
  pulse: svg('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
  hand: svg('<rect x="3.5" y="6" width="8" height="12" rx="1.5" transform="rotate(-12 7.5 12)"/><rect x="12" y="5" width="8" height="12" rx="1.5" transform="rotate(10 16 11)"/>'),
  share: svg('<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), price: svg('<path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5"/>'),
  trash: svg('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>'),
};
const home = (last, sub) => `<div class="mn"><div class="mn-head"><img src="icons/edh-lab-192.png"><span class="t"><b>EDH <em>LAB</em></b><small>Versione 78</small></span><button class="mn-x">${I.x}</button></div>
  <div class="mn-box mn-bk"><h3>Backup dei mazzi</h3><div class="mn-last"><span class="o">${I.clock}</span><span><b>${last}</b><small>${sub}</small></span></div>
  <p>I mazzi sono solo su questo telefono. Il backup li salva in un file, da tenere al sicuro o portare su un altro telefono.</p>
  <div class="mn-2"><button class="p">${I.down}Salva</button><button>${I.undo}Ripristina</button></div></div>
  <div class="mn-box"><button class="mn-r">${I.pulse}<span class="l">Misura la fluidità<small>Mostra i fotogrammi durante lo swipe</small></span><i class="mn-sw"></i></button></div></div>`;
const deck = (art, name, info) => `<div class="mn">${art ? `<div class="mn-art" style="background-image:url('${art}')"></div>` : ''}
  <div class="mn-head"><span class="t"><b>${name}</b><small>${info}</small></span><button class="mn-x">${I.x}</button></div>
  <div class="mn-3"><button>${I.hand}Mano di prova</button><button>${I.share}Condividi</button><button>${I.up}Esporta</button></div>
  <div class="mn-box"><button class="mn-r">${I.edit}<span class="l">Rinomina</span></button><button class="mn-r">${I.price}<span class="l">Aggiorna prezzi<small>Aggiornati 3 ore fa</small></span></button></div>
  <div class="mn-box"><button class="mn-r del">${I.trash}<span class="l">Elimina mazzo</span></button></div></div>`;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
pg.setDefaultTimeout(10000);
await pg.goto('http://localhost:8123/');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d.map((x) => ({ ...x, pricesAt: Date.now() })))), decks);
const open = async (hash, btn) => { await pg.goto('about:blank'); await pg.goto(`http://localhost:8123/${hash}`); await pg.click(btn); await pg.waitForTimeout(1800); };
const put = async (html, file) => { await pg.addStyleTag({ content: css }); await pg.evaluate((h) => { document.querySelector('.sheet-body').innerHTML = h; }, html); await pg.waitForTimeout(900); await pg.screenshot({ path: dir + file }); };
await open('', '#home-menu'); await pg.screenshot({ path: dir + '0-home-prima.png' });
await put(home('Ultimo backup 12 giorni fa', '6 mazzi adesso, 3 modificati da allora'), '1-home.png');
await put(home('Nessun backup ancora', '6 mazzi su questo telefono'), '2-home-senza-backup.png');
const d = decks[0];
await open(`#/deck/${d.id}/list`, '#menu'); await pg.screenshot({ path: dir + '0-mazzo-prima.png' });
const sym = (s) => `<img src="https://svgs.scryfall.io/card-symbols/${s}.svg">`;
await put(deck(d.commanders[0].art, d.name, `${sym('R')}${sym('G')}<span>100/100 · 1482,98 €</span>`), '3-mazzo.png');
await b.close();
