// Bozzetto v40: tre varianti per rendere più visibile l'intestazione "Combo" (sezione chiusa).
// Le varianti sono applicate solo qui, sopra l'app vera: python3 -m http.server 8080 &  node bozzetti/combo/varianti.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + 'etali.json'));
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify([d])); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, deck);
await pg.reload(); await pg.waitForTimeout(800);
await pg.evaluate(() => { location.hash = '#/deck/etrab/deck'; });
await pg.waitForSelector('.cbsec', { timeout: 30000 });
await pg.waitForFunction(() => !/Cerco le combo/.test(document.querySelector('.cbsec')?.textContent || ''), null, { timeout: 30000 });
await pg.waitForTimeout(1500);
await pg.addStyleTag({ content: `
.cbsec .sh .sn { display: inline-grid; }
.cbfan { display: flex; padding-left: 9px; flex: none; }
.cbfan img { width: 26px; height: 26px; border-radius: 50%; object-fit: cover; margin-left: -9px; border: 1.5px solid #16181f; background: var(--surface-2); box-shadow: 0 2px 6px rgba(0,0,0,.5); }
.cbsec.v3 > .sh { margin-top: 14px; padding: 14px 14px 12px; border-radius: 18px; background: rgba(22,24,31,.6); border: 1px solid var(--gline, var(--line));
  backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px); flex-wrap: wrap; row-gap: 8px; }
.cbsum { flex-basis: 100%; display: flex; align-items: center; gap: 10px; font-size: 12.5px; color: #aab0bd; }
.cbsum b { color: #e8eaef; font-weight: 600; }
` });
const info = await pg.evaluate(() => {
  const g = {}; document.querySelectorAll('.cbgrp').forEach((x) => { g[x.querySelector('.cbgh').dataset.cbg] = +x.querySelector('.sn').textContent; });
  const arts = []; document.querySelectorAll('.cbgrp:not(:has([data-cbg="almost"])) .cbrow .pcs img').forEach((i) => { if (!arts.includes(i.src)) arts.push(i.src); });
  document.querySelector('.cbsec > .sh').dataset.orig = document.querySelector('.cbsec > .sh').innerHTML;
  return { g, arts: arts.slice(0, 4) };
});
console.log(info);
const variant = (v) => pg.evaluate(([v, { g, arts }]) => {
  const sec = document.querySelector('.cbsec'); const sh = sec.querySelector('.sh');
  sec.classList.remove('v1', 'v2', 'v3'); sec.classList.add('v' + v);
  const n = (g.two || 0) + (g.more || 0);
  const fan = `<span class="cbfan">${arts.map((a) => `<img src="${a}" alt="">`).join('')}</span>`;
  const chev = sh.querySelector('.chev').outerHTML;
  sh.innerHTML = v === 1 ? `<span class="st">Combo</span><span class="sn">${n}</span><span class="grow"></span>${chev}`
    : v === 2 ? `<span class="st">Combo</span>${fan}<span class="grow"></span>${chev}`
    : `<span class="st">Combo</span><span class="sn">${n}</span><span class="grow"></span>${chev}
       <span class="cbsum">${fan}<span>${[[g.two, 'da 2 carte'], [g.more, 'da 3 o più'], [g.almost, 'a una carta']].filter((x) => x[0]).map((x) => `<b>${x[0]}</b> ${x[1]}`).join(' · ')}</span></span>`;
}, [v, info]);
const top = async (off) => { await pg.evaluate((o) => scrollTo(0, document.querySelector('#cb-sec').getBoundingClientRect().top + scrollY - o), off); await pg.waitForTimeout(700); };
for (const v of [1, 2, 3]) { await variant(v); await top(450); await pg.screenshot({ path: `${dir}var${v}.png` }); }
await b.close();
