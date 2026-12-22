// Bozzetto di icona e nome. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/icona/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
import { flaskFoil, flaskCard, monogram } from './icons.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const uri = (svg) => `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

const ICONS = {
  a1: { n: 'A1 · Ampolla foil', svg: flaskFoil(), mono: flaskFoil({ mono: true }) },
  a2: { n: 'A2 · Ampolla con carta', svg: flaskCard(), mono: flaskCard({ mono: true }) },
  cl: { n: 'B · Monogramma CL', svg: monogram('CL'), mono: monogram('CL', { mono: true }) },
  edh: { n: 'B · Monogramma EDH', svg: monogram('EDH', { sub: 'LAB' }), mono: monogram('EDH', { sub: 'LAB', mono: true }) },
};

const FONT = `@font-face{font-family:Cinzel;font-weight:600 700;src:url(/fonts/cinzel-latin.woff2)}
@font-face{font-family:Inter;font-weight:400 600;src:url(/fonts/inter-latin.woff2)}
*{box-sizing:border-box}body{margin:0;font-family:Inter,sans-serif;color:#fff}`;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');

// Le SVG col testo Cinzel devono vedere il font: le disegno in un <img> solo dopo averlo caricato,
// quindi le trasformo in PNG da una pagina che ha il font.
async function png(svg, size = 512) {
  return pg.evaluate(async ({ svg, size }) => {
    await document.fonts.load('700 100px Cinzel');
    const f = await fetch('/fonts/cinzel-latin.woff2').then((r) => r.arrayBuffer());
    const b64 = btoa(String.fromCharCode(...new Uint8Array(f)));
    const withFont = svg.replace('<defs>', `<defs><style>@font-face{font-family:Cinzel;font-weight:700;src:url(data:font/woff2;base64,${b64})}</style>`);
    const img = new Image();
    img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(withFont)));
    await img.decode(); await new Promise((r) => setTimeout(r, 150));
    const c = document.createElement('canvas'); c.width = c.height = size;
    c.getContext('2d').drawImage(img, 0, 0, size, size);
    return c.toDataURL('image/png');
  }, { svg, size });
}
for (const k in ICONS) { ICONS[k].png = await png(ICONS[k].svg); ICONS[k].monoPng = await png(ICONS[k].mono); }
fs.mkdirSync(dir + 'png', { recursive: true });
for (const k in ICONS) fs.writeFileSync(`${dir}png/${k}.png`, Buffer.from(ICONS[k].png.split(',')[1], 'base64'));

async function shot(html, file, full = false) {
  await pg.goto('http://localhost:8123/bozzetti/icona/');
  await pg.setContent(html, { waitUntil: 'load' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: dir + file, fullPage: full });
}

// 1. Le icone grandi, con la versione tinta dal tema di Android 13+.
await shot(`<html><head><base href="http://localhost:8123/"><style>${FONT}
body{background:#0e1014;padding:22px 18px}
h2{font:700 19px Cinzel;margin:0 0 4px}p{margin:0 0 18px;color:#aab;font-size:12.5px}
.g{display:grid;grid-template-columns:1fr 1fr;gap:22px 14px}
.i{display:flex;flex-direction:column;align-items:center;gap:8px}
.big{width:150px;height:150px;border-radius:34px;box-shadow:0 10px 30px rgba(0,0,0,.6)}
.row{display:flex;gap:10px;align-items:center}
.th{width:44px;height:44px;border-radius:50%;background:#d7e3ff;display:grid;place-items:center;overflow:hidden}
.th i{width:100%;height:100%;background:#22355c;-webkit-mask-size:100%}
.sm{width:44px;height:44px;border-radius:50%}
small{font-size:11.5px;color:#cfd3db;text-align:center}
</style></head><body>
<h2>Icone</h2><p>Grande, piccola come sul telefono e "a tema" (Android 13+, si tinge coi colori dello sfondo).</p>
<div class="g">${Object.values(ICONS).map((x) => `<div class="i"><img class="big" src="${x.png}">
<div class="row"><img class="sm" src="${x.png}"><span class="th"><i style="-webkit-mask-image:url(${x.monoPng})"></i></span></div>
<small>${x.n}</small></div>`).join('')}</div></body></html>`, '1-icone.png', true);

// 2–3. Schermata home di Android con l'icona tra altre app (generiche), tonda e squadrata.
const other = [['#34a853', 'M7 4h4l1 5-2.5 1.5a11 11 0 005 5L16 13l5 1v4a2 2 0 01-2 2A16 16 0 015 6a2 2 0 012-2z'],
  ['#4285f4', 'M4 7h16v12H4zM8 7l1.5-3h5L16 7M12 10a3 3 0 110 6 3 3 0 010-6'],
  ['#ea4335', 'M5 5h14v14H5zM5 9h14M9 3v4M15 3v4'], ['#fbbc04', 'M12 3a9 9 0 110 18 9 9 0 010-18M12 7v5l3 2'],
  ['#7e57c2', 'M4 6h16v12H4zM4 7l8 6 8-6'], ['#00897b', 'M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z'],
  ['#5f6368', 'M12 8a4 4 0 110 8 4 4 0 010-8M12 2v3M12 19v3M2 12h3M19 12h3'], ['#e91e63', 'M9 18V6l11-2v12M9 18a3 3 0 11-3-3 3 3 0 013 3M20 16a3 3 0 11-3-3 3 3 0 013 3']];
const names = ['Telefono', 'Fotocamera', 'Calendario', 'Orologio', 'Posta', 'Sicurezza', 'Impostazioni', 'Musica'];
const gen = (i) => `<div class="ap"><span class="ic" style="background:${other[i][0]}"><svg viewBox="0 0 24 24"><path d="${other[i][1]}"/></svg></span><b>${names[i]}</b></div>`;
for (const [file, label, keys] of [['2-telefono-commander-lab.png', 'Commander Lab', ['a1', 'a2', 'cl']], ['3-telefono-edh-lab.png', 'EDH Lab', ['a1', 'a2', 'edh']]]) {
  const mine = (k, shape) => `<div class="ap"><img class="ic ${shape}" src="${ICONS[k].png}"><b>${label}</b></div>`;
  const block = (shape, t) => `<div class="lbl">${t}</div><div class="grid">
    ${gen(0)}${mine(keys[0], shape)}${gen(1)}${gen(2)}
    ${gen(3)}${gen(4)}${mine(keys[1], shape)}${gen(5)}
    ${mine(keys[2], shape)}${gen(6)}${gen(7)}${gen(4)}</div>`;
  await shot(`<html><head><style>${FONT}
body{height:900px;background:radial-gradient(120% 70% at 20% 10%,#3a4f7a,transparent 60%),radial-gradient(90% 60% at 90% 80%,#6b3d5e,transparent 60%),linear-gradient(#1b2236,#120f1a);padding:40px 10px 0;font-family:Roboto,Inter,sans-serif}
.clock{font:300 64px/1 Inter;text-align:center;margin:4px 0 2px}.date{text-align:center;font-size:14px;opacity:.85;margin-bottom:22px}
.lbl{font-size:11px;letter-spacing:1px;text-transform:uppercase;opacity:.6;margin:18px 12px 10px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px}
.ap{display:flex;flex-direction:column;align-items:center;gap:7px;min-width:0}
.ic{width:58px;height:58px;border-radius:50%;display:grid;place-items:center;box-shadow:0 3px 8px rgba(0,0,0,.35)}
.ic.sq{border-radius:17px}.ic svg{width:28px;height:28px;fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.ap b{font-weight:400;font-size:12.5px;max-width:92px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 3px rgba(0,0,0,.6)}
</style></head><body><div class="clock">18:42</div><div class="date">martedì 22 dicembre</div>
${block('', 'Icone tonde')}${block('sq', 'Icone squadrate')}</body></html>`, file);
}

// 4–5. Home dell'app col nuovo nome (app vera, mazzi del bozzetto della home).
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => { localStorage.setItem('cb.decks', JSON.stringify(d)); }, decks);
for (const [file, html] of [
  ['4-home-commander-lab.png', '<span class="nm">Commander <em>Lab</em></span>'],
  ['5-home-edh-lab.png', '<span class="nm">EDH <em>Lab</em></span>'],
]) {
  await pg.goto('http://localhost:8123/index.html');
  await pg.waitForTimeout(1800);
  await pg.addStyleTag({ content: `.h-top h1 .nm{display:flex;align-items:baseline;gap:7px}
    .h-top h1 em{font-style:normal;font-size:.78em;letter-spacing:2.5px;background:linear-gradient(135deg,#ffffff,#b9c0cc);-webkit-background-clip:text;color:transparent;text-shadow:none;filter:drop-shadow(0 2px 6px rgba(0,0,0,.8))}
    .h-top .logo{width:34px;height:34px;border-radius:10px;flex:none;box-shadow:0 4px 14px rgba(0,0,0,.5)}` });
  await pg.evaluate(({ html, logo }) => {
    const h1 = document.querySelector('.h-top h1');
    h1.firstChild.replaceWith(document.createRange().createContextualFragment(html));
    h1.insertAdjacentHTML('beforebegin', `<img class="logo" src="${logo}">`);
  }, { html, logo: file.includes('edh') ? ICONS.edh.png : ICONS.a1.png });
  await pg.waitForTimeout(600);
  await pg.screenshot({ path: dir + file, clip: { x: 0, y: 0, width: 412, height: 520 } });
}

// 6. Schermata d'avvio (Android la compone da icona, nome e colore di fondo del manifest).
await shot(`<html><head><style>${FONT}
body{display:flex;gap:0;height:900px}.s{flex:1;background:#14161b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;border-right:1px solid #222}
.s img{width:120px;height:120px;border-radius:50%}.s b{font:400 17px Roboto,Inter,sans-serif;opacity:.9}</style></head><body>
<div class="s"><img src="${ICONS.a1.png}"><b>Commander Lab</b></div><div class="s"><img src="${ICONS.edh.png}"><b>EDH Lab</b></div></body></html>`, '6-avvio.png');

await b.close();
console.log('fatto');
