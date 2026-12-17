// Bozzetto "Mana veloce" negli Obiettivi del Nuovo mazzo su misura (bracket 4–5), su Sauron bracket 4.
// App vera su localhost:8080; il riquadro nuovo si aggiunge sotto "Combo per chiudere" con dati veri EDHREC
// (pagina commanders/sauron-the-dark-lord/optimized: Ancient Tomb 43%, Mana Vault 24%, Chrome Mox 16%).
//   python3 -m http.server 8080 &   node bozzetti/mana-veloce/mock.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const css = readFileSync(dir + 'mock.css', 'utf8');
const art = (n) => `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(n)}&format=image&version=art_crop`;
const GC = '<span class="gcb">GC</span>';
const row = (n, sub, cls = '', pill = '') => `<div class="fmr ${cls}"><img src="${art(n)}" alt=""><span class="t"><b>${n}${GC}</b><small>${sub}</small></span>${pill ? `<span class="pill">${pill}</span>` : ''}</div>`;
const bar = (fast) => `<div class="gcount">${[0, 1, 2, 3, 4, 5].map((i) => `<i class="${i < fast ? 'f' : ''}"></i>`).join('')}</div>`;
const panel = (n) => {
  const head = `<h4>Mana veloce</h4><p class="hint">Nel bracket 4 puoi avere 6 Game Changer, di cui al massimo 3 di mana veloce. Con le carte più giocate il mazzo non ne ha: i posti vanno a tutor e carte di vantaggio, più giocate nei mazzi Sauron.</p>`;
  const goal = `<div class="goal"><span class="gl">Mana veloce<small>media dei mazzi: 1 · di partenza: 0</small></span>
    <span class="stp ${n ? 'chg' : ''}"><button>−</button><b>${n}</b><button>+</button></span>
    <span class="gbar"><span class="tg" style="left:${(n / 3) * 100}%"></span>${n !== 1 ? '<span class="mav" style="left:33.3%"></span>' : ''}</span></div>`;
  const body = n === 0
    ? `<p class="fmnext">Alzando, entra per primo <b>Ancient Tomb</b> (nel 43% dei mazzi) al posto di <b>Fierce Guardianship</b> (45%), il Game Changer meno giocato tra quelli scelti.</p>`
    : `<div class="fml"><div class="fmh">Entrano</div>
        ${row('Ancient Tomb', 'Terra · nel 43% dei mazzi')}
        ${row('Mana Vault', 'Roccia di mana · nel 24% dei mazzi')}
        <div class="fmh">Fanno posto</div>
        ${row('Fierce Guardianship', 'Disturbo · nel 45% dei mazzi', 'out')}
        ${row('Demonic Tutor', 'Tutor · nel 52% dei mazzi', 'out')}</div>`;
  return `${head}${goal}${body}${bar(n)}<p class="hint small">Game Changer: 6 su 6${n ? `, ${n} di mana veloce (in oro)` : ''}. Entrano i più giocati nei mazzi Sauron; restano nel mazzo anche rifacendolo. Il mana veloce fa arrivare prima il comandante e le combo: lo vedi nella Velocità stimata dell'anteprima.</p>`;
};
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click('[data-br="4"]'); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 90000 });
await p.locator('[data-cmd]', { hasText: 'Sauron' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.click('[data-th="-1"]'); await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 180000 });
await p.waitForSelector('.ccopt', { timeout: 120000 });
await p.waitForFunction(() => /costerebbe circa/.test(document.querySelector('.bgp')?.textContent || ''), null, { timeout: 120000 });
await p.waitForSelector('.ccal', { timeout: 60000 });
await p.waitForTimeout(3000);
await p.addStyleTag({ content: css });
for (const n of [0, 2]) {
  await p.evaluate((html) => {
    document.querySelector('.fmp')?.remove();
    const d = document.createElement('div'); d.className = 'spanel fmp'; d.innerHTML = html;
    document.querySelector('.ccp').after(d);
    const cf = document.querySelector('.cf-body').closest('.cf') || document.querySelector('.cf');
    cf.scrollTop += d.getBoundingClientRect().top - 110;
  }, panel(n));
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${dir}${n === 0 ? 1 : 2}-sauron-mana-veloce-${n}.png` });
}
await b.close();
