// Bozzetto "Budget" nel Nuovo mazzo su misura: riquadro nel passo Obiettivi, anteprima con budget e "Troppo care".
// App vera su localhost:8080, Teval · bracket 3 · Reanimator, 100 € per le 99 carte; patch.js aggiunto al volo in fondo ad app.js.
//   python3 -m http.server 8080 &   node bozzetti/budget/mock.mjs
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');
const TOTAL = +(process.argv[2] || 100);
const PER = +(process.argv[3] || 0);

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + patch }); });
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.click('#tailor'); await p.click('[data-br="3"]'); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
await p.locator('[data-cmd]', { hasText: 'Teval' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.thpill', { timeout: 30000 });
await p.locator('.thpill', { hasText: 'Reanimator' }).first().click(); await p.click('[data-tw="next"]');
await p.waitForSelector('.goal', { timeout: 60000 });
await p.addStyleTag({ content: css });
await p.evaluate(([t, per]) => __bg.step4(t, per), [TOTAL, PER]);
await p.waitForTimeout(1200);
await p.screenshot({ path: `${dir}1-obiettivi.png` });
await p.click('[data-tw="next"]');
await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
const r = await p.evaluate(([t, per]) => __bg.step5(t, per), [TOTAL, PER]);
console.log(JSON.stringify(r, null, 1));
await p.addStyleTag({ content: css });
await p.waitForTimeout(2500);
await p.screenshot({ path: `${dir}2-anteprima.png` });
await p.evaluate(() => { const s = [...document.querySelectorAll('.cf-body .sec')].find((x) => x.textContent.includes('Troppo care')); document.querySelector('.cf').scrollTop += s.getBoundingClientRect().top - 120; });
await p.waitForTimeout(2000);
await p.screenshot({ path: `${dir}3-troppo-care.png` });
await b.close();
