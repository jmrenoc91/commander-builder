// Rifinita coi colori di Magic nel liquido sfumato. Uso: node bozzetti/icona/mock4.mjs
import { createRequire } from 'module';
import { flask2, WUBRG_VIOLA, WUBRG_NERO } from './icons2.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const uri = (s) => `data:image/svg+xml;base64,${Buffer.from(s).toString('base64')}`;
const V = [['Rifinita foil', flask2()], ['A · Magic, nero viola', flask2({ foil: WUBRG_VIOLA })], ['B · Magic, nero scuro', flask2({ foil: WUBRG_NERO })]].map(([n, s]) => [n, uri(s)]);
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.setContent(`<style>*{box-sizing:border-box}body{margin:0;height:900px;background:#15171d;color:#fff;font:14px sans-serif}
.r{display:flex;align-items:center;gap:20px;padding:18px 22px 0}.r img.b{width:176px;border-radius:42px}.r b{display:block;font-size:17px;margin-bottom:14px}.r img.s{width:60px;border-radius:50%;margin-right:12px}.r img.q{width:60px;border-radius:17px}
.w{margin:22px 22px 0;padding:18px;border-radius:20px;display:flex;justify-content:space-around}.w img{width:60px;border-radius:50%}</style>
${V.map(([n, u]) => `<div class="r"><img class="b" src="${u}"><div><b>${n}</b><img class="s" src="${u}"><img class="q" src="${u}"></div></div>`).join('')}
${['linear-gradient(120deg,#07080b,#181a22)', 'linear-gradient(120deg,#bfe0f5,#f5dfc8)'].map((g) => `<div class="w" style="background:${g}">${V.map(([, u]) => `<img src="${u}">`).join('')}</div>`).join('')}`);
await pg.waitForTimeout(400);
await pg.screenshot({ path: dir + 'v4-colori-magic.png' });
await b.close();
