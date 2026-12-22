// Bozzetto di finestrelle, Importa ed Esporta. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/finestre/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'finestre.css', 'utf8');
const { exportList, parseList } = await import('../../js/deckio.js');
const svg = (p) => `<svg viewBox="0 0 24 24">${p}</svg>`;
const X = svg('<path d="M7 7l10 10M17 7L7 17"/>'), OK = svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>');
const COPY = svg('<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 012-2h9"/>');
const PASTE = svg('<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h4"/>');
const FILE = svg('<path d="M13 3H7a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V8z"/><path d="M13 3v5h5"/>');
const SHARE = svg('<circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/>');
const head = (t, s) => `<div class="mn-head"><span class="t"><b>${t}</b><small>${s}</small></span><button class="mn-x">${X}</button></div>`;
const d = decks[0], list = exportList(d), p = parseList(list);
const cmd = p.commanders[0].name.split(' // ')[0];
const n = p.cards.reduce((a, c) => a + c.qty, 0);
const ph = "Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n1 Sol Ring\n1 Arcane Signet\n…";
const imp = (text) => `<div class="mn">${head('Importa un mazzo', 'Da Moxfield, Archidekt, ManaBox, MTGO')}
  <div class="fx-b s"><button>${PASTE}Incolla</button><button>${FILE}Apri file</button></div>
  <textarea class="fx-t ${text ? 'low' : ''}" placeholder="${ph}">${text}</textarea>
  ${text ? `<div class="mn-box fx-ok"><div class="c"><span class="o">${OK}</span><span><b>${cmd}</b><small>Comandante · ${n} carte nel mazzo${p.maybe.length ? ` · ${p.maybe.length} in Forse` : ''}</small></span></div>
    <label>Nome del mazzo</label><input value="${cmd}"></div>`
    : '<p class="fx-n">Una carta per riga. Il comandante va sotto una riga “Commander” o segnato con *CMDR*.</p>'}
  <div class="fx-b"><button class="p" ${text ? '' : 'disabled'}>${text ? `Importa ${n + p.commanders.length} carte` : 'Importa'}</button></div></div>`;
const exp = `<div class="mn"><div class="mn-art" style="background-image:url('${d.commanders[0].art}')"></div>${head('Esporta', d.name)}
  <div class="mn-box"><button class="mn-r"><span class="l">Stampa esatta<small>Set e numero di ogni carta</small></span><i class="fx-sw on"></i></button>
  <button class="mn-r"><span class="l">Includi Forse</span><i class="fx-sw"></i></button></div>
  <textarea class="fx-t" readonly>${list}</textarea>
  <div class="fx-b"><button class="p">${COPY}Copia</button><button>${SHARE}Condividi</button><button>${FILE}File</button></div></div>`;

const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const seed = await ctx.newPage(); await seed.goto('http://localhost:8123/');
await seed.evaluate((x) => localStorage.setItem('cb.decks', JSON.stringify(x.map((y) => ({ ...y, pricesAt: Date.now() })))), decks); await seed.close();
const shot = async (file, hash, clicks, fn, arg) => {
  const pg = await ctx.newPage(); pg.setDefaultTimeout(10000);
  await pg.goto(`http://localhost:8123/${hash}`); await pg.waitForTimeout(1500);
  for (const c of clicks) { await pg.click(c); await pg.waitForTimeout(500); }
  if (fn) { await pg.addStyleTag({ content: css }); await pg.evaluate(fn, arg); }
  await pg.waitForTimeout(700); await pg.screenshot({ path: dir + file }); await pg.close();
};
const deck = `#/deck/${d.id}/list`, sheet = (h) => { document.querySelector('.sheet-body').innerHTML = h; };
const missing = `<form><h3>3 carte non trovate</h3><p>Il resto del mazzo è stato importato: <b>97 carte su 100</b>. Controlla come sono scritti questi nomi.</p>
  <div class="dl-list"><div>Llanowar Elfs</div><div>Sol Rign</div><div>Beast Withni</div></div><div class="row end"><button class="btn primary">Ho capito</button></div></form>`;
const imb = await (async () => { const pg = await ctx.newPage(); await pg.goto('http://localhost:8123/'); await pg.waitForTimeout(800); const s = await pg.evaluate(() => { const e = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'Importa'); return '#' + e.id; }); await pg.close(); return s; })();
await Promise.all([
  shot('0-importa-prima.png', '', [imb]),
  shot('0-esporta-prima.png', deck, ['#menu', '#sheet [data-a=export]']),
  shot('1-rinomina.png', deck, ['#menu', '#sheet [data-a=rename]'], () => {}),
  shot('2-elimina.png', deck, ['#menu', '#sheet [data-a=delete]'], (x) => { const q = document.querySelector('dialog p'); q.innerHTML = `<b>${x}</b> e le sue 100 carte verranno tolti da questo telefono.`; }, d.name),
]);
await Promise.all([
  shot('3-importa.png', '', ['#home-menu'], sheet, imp('')),
  shot('4-importa-lista.png', '', ['#home-menu'], sheet, imp(list)),
  shot('5-non-trovate.png', deck, ['#menu', '#sheet [data-a=rename]'], (h) => { document.querySelector('dialog').innerHTML = h; }, missing),
  shot('6-esporta.png', deck, ['#menu'], sheet, exp),
]);
await b.close();
