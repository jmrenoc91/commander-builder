// Bozzetto 2: EDH Lab con l'ampolla foil. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/icona/mock2.mjs
import { createRequire } from 'module';
import fs from 'fs';
import { flaskFoil } from './icons.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const uri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const icon = uri(flaskFoil()), mono = uri(flaskFoil({ mono: true }));

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const U = 'http://localhost:8123/index.html';
await pg.goto(U);
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);

// Testata della home: con e senza icona accanto al titolo.
for (const [file, logo] of [['v2-2-home-con-icona.png', true], ['v2-3-home-solo-titolo.png', false]]) {
  await pg.goto('about:blank'); await pg.goto(U);
  await pg.waitForSelector('.h-top h1'); await pg.waitForTimeout(3000);
  await pg.addStyleTag({ content: `.h-top h1 .nm{display:flex;align-items:baseline;gap:8px}
    .h-top h1 em{font-style:normal;font-size:.78em;letter-spacing:2.5px;color:#d3d8e1}
    .h-top .logo{width:38px;height:38px;border-radius:11px;flex:none;box-shadow:0 4px 14px rgba(0,0,0,.5)}` });
  await pg.evaluate(({ logo, icon }) => {
    const h1 = document.querySelector('.h-top h1');
    h1.firstChild.replaceWith(document.createRange().createContextualFragment('<span class="nm">EDH <em>Lab</em></span>'));
    if (logo) h1.insertAdjacentHTML('beforebegin', `<img class="logo" src="${icon}">`);
  }, { logo, icon });
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: dir + file });
}

const G = [['Telefono', '#34a853', 'M7 4h4l1 5-2.5 1.5a11 11 0 005 5L16 13l5 1v4a2 2 0 01-2 2A16 16 0 015 6a2 2 0 012-2z'],
  ['Fotocamera', '#4285f4', 'M4 7h16v12H4zM8 7l1.5-3h5L16 7M12 10a3 3 0 110 6 3 3 0 010-6'],
  ['Calendario', '#ea4335', 'M5 5h14v14H5zM5 9h14M9 3v4M15 3v4'], ['Orologio', '#c98a00', 'M12 3a9 9 0 110 18 9 9 0 010-18M12 7v5l3 2'],
  ['Posta', '#7e57c2', 'M4 6h16v12H4zM4 7l8 6 8-6'], ['Sicurezza', '#00897b', 'M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z'],
  ['Musica', '#e91e63', 'M9 18V6l11-2v12M9 18a3 3 0 11-6 0 3 3 0 016 0M20 16a3 3 0 11-6 0 3 3 0 016 0']];
const row = (t, cls) => `<h4>${t}</h4><div class="g ${cls}">${G.map(([n, c, p], i) => `${i === 1 ? `<div><i>${cls.includes('th') ? `<u style="-webkit-mask:url(${mono}) center/100%"></u>` : `<img src="${icon}">`}</i><b>EDH Lab</b></div>` : ''}<div><i style="--c:${c}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></i><b>${n}</b></div>`).join('')}</div>`;
const page = async (css, body, file) => {
  await pg.goto(U); // stessa origine, per i caratteri
  await pg.setContent(`<style>@font-face{font-family:Inter;font-weight:400 600;src:url(http://localhost:8123/fonts/inter-latin.woff2)}*{box-sizing:border-box}body{margin:0;height:900px;color:#fff;font-family:Inter;${css}</style>${body}`);
  await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(300);
  await pg.screenshot({ path: dir + file });
};
await page(`background:radial-gradient(120% 70% at 20% 10%,#3a4f7a,transparent 60%),radial-gradient(90% 60% at 90% 80%,#6b3d5e,transparent 60%),#15131f;padding:30px 10px}
h4{font:500 13px Inter;opacity:.75;margin:26px 12px 14px}.g{display:grid;grid-template-columns:repeat(4,1fr);row-gap:18px}
.g div{display:flex;flex-direction:column;align-items:center;gap:7px}i{width:60px;height:60px;border-radius:50%;background:var(--c);display:grid;place-items:center;overflow:hidden}
.sq i{border-radius:18px}.th i{background:#d7e3ff}.th svg{stroke:#22355c}u{width:100%;height:100%;background:#22355c}img{width:100%}
svg{width:28px;fill:none;stroke:#fff;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}b{font:400 12.5px Inter}`,
  row('Icone tonde', '') + row('Icone squadrate', 'sq') + row('Icone a tema (Android 13+)', 'th'), 'v2-1-telefono.png');
await page(`background:#14161b;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px}img{width:150px;border-radius:50%}b{font:400 19px Inter}`,
  `<img src="${icon}"><b>EDH Lab</b>`, 'v2-4-avvio.png');
await b.close();
