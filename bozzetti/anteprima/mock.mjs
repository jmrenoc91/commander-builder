// Bozzetto "Anteprima su cui lavorare" (Scambia / Blocca / Escludi, poi Rifai il mazzo) nel Nuovo mazzo su misura.
// App vera su localhost:8080, Teval · bracket 3 · Reanimator; patch.js aggiunto in fondo ad app.js al volo, il codice dell'app non cambia.
//   python3 -m http.server 8080 &   node bozzetti/anteprima/mock.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await p.route('**/js/app.js', async (route) => {
  const r = await route.fetch();
  route.fulfill({ response: r, body: (await r.text()) + patch });
});
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click('[data-br="3"]'); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
await p.locator('[data-cmd]', { hasText: 'Teval' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.locator('.thpill', { hasText: 'Reanimator' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 60000 }); await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
await p.addStyleTag({ content: css });
for (const k of ['Instant', 'Sorcery']) await p.evaluate((k) => { const s = document.querySelector(`[data-sec-t="${k}"]`); if (s && s.getAttribute('aria-expanded') === 'false') s.click(); }, k);
await p.waitForTimeout(2000);
const toTop = (name, off = 130) => p.evaluate(([name, off]) => {
  const el = [...document.querySelectorAll('.cf .crow .nm')].find((x) => x.textContent.includes(name)).closest('.rwrap');
  const sc = document.querySelector('.cf');
  sc.scrollTop += el.getBoundingClientRect().top - off;
}, [name, off]);
const shot = async (f) => { await p.waitForTimeout(1500); await p.screenshot({ path: dir + f }); console.log(f); };
const reset = () => p.evaluate(() => { document.querySelectorAll('.mkacts,.mkswap,.mkredo,.rwrap>.acts').forEach((x) => x.remove()); document.querySelectorAll('.rwrap').forEach((w) => { w.classList.remove('mkopen'); w.style.removeProperty('--x'); }); });

const tut = await p.evaluate(() => __mk.pick(['removal', 'draw', 'tutor']));
const cre = await p.evaluate(() => __mk.names('Creature', 6));
console.log('carta:', tut, 'creature:', cre.join(', '));

await shot('0-prima.png');
// A1: tocco → azioni
await p.evaluate((n) => __mk.open(n), tut); await toTop(tut, 260); await shot('A1-azioni.png');
// A2: Scambia → alternative
await reset(); await p.evaluate((n) => __mk.open(n, true), tut); await toTop(tut, 110); await shot('A2-scambia.png');
// B1: swipe come nel Mazzo
await reset(); await p.evaluate((n) => __mk.swipe(n), tut); await toTop(tut, 260); await shot('B1-swipe.png');
// 3: dopo qualche modifica
await reset();
await p.evaluate(([tut, cre]) => __mk.state({ locked: [cre[1], cre[3]], excluded: [cre[4]], swapped: [[cre[2]]] }), [tut, cre]);
await toTop(cre[0], 150); await shot('3-modifiche.png');
await b.close();
