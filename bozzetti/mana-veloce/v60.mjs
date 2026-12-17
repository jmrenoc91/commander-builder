// Prova della v60 nell'app vera: Sauron bracket 4, mana veloce da 0 a 2, anteprima e mazzo creato.
//   python3 -m http.server 8080 &   node bozzetti/mana-veloce/v60.mjs [comandante] [bracket] [quanti] [tag]
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const [cmd = 'Sauron', br = '4', nS = '2', tag = 'sauron'] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.goto('http://localhost:8080/'); await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 90000 });
await p.locator('[data-cmd]', { hasText: cmd }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 60000 });
await p.click('[data-th="-1"]'); await p.click('[data-tw="next"]');
await p.waitForSelector('.fmp .stp', { timeout: 240000 });
const shot = async (name) => {
  await p.evaluate(() => { const s = document.querySelector('.fmp'); const cf = document.querySelector('.cf'); cf.scrollTop += s.getBoundingClientRect().top - 110; });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}v60-${tag}-${name}.png` });
};
console.log('partenza:', (await p.textContent('.fmp')).replace(/\s+/g, ' '));
await shot('0');
for (let i = 0; i < Math.abs(+nS); i++) { await p.click(+nS < 0 ? "[data-fast=\"-1\"]" : "[data-fast=\"1\"]"); await p.waitForTimeout(300); }
console.log('dopo:', (await p.textContent('.fmp')).replace(/\s+/g, ' '));
await shot(nS);
await p.click('[data-tw="next"]');
await p.waitForFunction(() => document.querySelector('.cf-body .crow') && !/Rifaccio|Preparo/.test(document.querySelector('.cf-body').textContent), null, { timeout: 240000 });
await p.waitForTimeout(4000);
const info = await p.evaluate(() => {
  const rows = [...document.querySelectorAll('.cf-body .crow')].map((r) => r.textContent.replace(/\s+/g, ' ').trim());
  return { fast: rows.filter((t) => /Mana veloce/.test(t)), gc: [...document.querySelectorAll('.cf-body .crow')].filter((r) => r.querySelector('.gcb')).map((r) => r.querySelector('.nt')?.textContent),
    bracket: document.querySelector('.cf-body .spanel')?.textContent.replace(/\s+/g, ' ').slice(0, 400) };
});
console.log(JSON.stringify(info, null, 1));
await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Mana veloce/.test(x.textContent)); if (!r) return; const s = r.closest('.lsec'); if (s?.classList.contains('closed')) s.querySelector('.sh').click(); });
await p.waitForTimeout(500);
await p.evaluate(() => { const r = [...document.querySelectorAll('.cf-body .crow')].find((x) => /Mana veloce/.test(x.textContent)); if (r) document.querySelector('.cf').scrollTop += r.getBoundingClientRect().top - 300; });
await p.waitForTimeout(1500);
await p.screenshot({ path: `${dir}v60-${tag}-righe.png` });
await p.click("[data-tw=\"next\"]");
await p.waitForTimeout(4000);
console.log("mazzo creato:", (await p.evaluate(() => { const d = JSON.parse(localStorage.getItem("cb.decks") || "[]").slice(-1)[0] || JSON.parse(localStorage.getItem("cb.decks") || "[]")[0]; return d && { name: d.name, n: d.cards.reduce((s, c) => s + c.qty, 0), fast: d.cards.filter((c) => /Mana Vault|Ancient Tomb|Chrome Mox|Gemstone|Mox /.test(c.name)).map((c) => c.name) }; })));
await b.close();
