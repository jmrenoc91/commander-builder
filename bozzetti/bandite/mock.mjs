// Bozzetto sigla "Bandita": app vera su localhost:8080 con la modifica nel codice, mazzo Kenrith importato con 5 carte bandite.
//   python3 -m http.server 8080 &   node bozzetti/bandite/mock.mjs
import { createRequire } from 'module'; const { chromium } = createRequire(import.meta.url)('playwright');
const out = '/home/user/commander-builder/bozzetti/bandite/';
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERR', e.message));
await p.goto('http://localhost:8080/'); await p.waitForTimeout(1500);
await p.click('#import');
await p.fill('dialog textarea', `Commander\n1 Kenrith, the Returned King\n\nDeck\n1 Mana Crypt\n1 Jeweled Lotus\n1 Dockside Extortionist\n1 Nadu, Winged Wisdom\n1 Rhystic Study\n1 Demonic Tutor\n1 Smothering Tithe\n1 Sol Ring\n1 Arcane Signet\n1 Swords to Plowshares\n1 Counterspell\n1 Flash\n1 Biorhythm\n1 Command Tower\n1 Hullbreaker Horror\n1 Esper Sentinel\n1 Cultivate\n1 Teferi's Protection\n1 Craterhoof Behemoth`);
await p.click('dialog button[value="ok"]'); await p.waitForTimeout(500);
await p.click('dialog button[value="ok"]');
await p.waitForURL(/#\/deck\//, { timeout: 30000 }); await p.waitForTimeout(6000);
await p.evaluate(() => document.querySelector('dialog button[value="ok"]')?.click());
const id = p.url().match(/#\/deck\/([^/]+)/)[1];
await p.goto(`http://localhost:8080/#/deck/${id}/deck`); await p.waitForTimeout(3000);
const toTop = (sel, dy = 160) => p.evaluate(([sel, dy]) => { const el = document.querySelector(sel); if (!el) return false; window.scrollBy(0, el.getBoundingClientRect().top - dy); return true; }, [sel, dy]);
console.log('righe bandite:', await p.locator('.crow .banb').count());
await toTop('.lsec'); await p.waitForTimeout(1200); await p.screenshot({ path: out + 'mazzo.png' });
await toTop('.crow:has(.banb)', 300); await p.waitForTimeout(1000); await p.screenshot({ path: out + 'mazzo-2.png' });
await p.goto(`http://localhost:8080/#/deck/${id}/checks`); await p.waitForTimeout(4000);
await toTop('.kcards .crow:has(.banb)', 330); await p.waitForTimeout(1000); await p.screenshot({ path: out + 'controlli.png' });
await p.goto(`http://localhost:8080/#/deck/${id}/deck`); await p.waitForTimeout(2000);
await p.locator('.crow:has(.banb)', { hasText: 'Mana Crypt' }).first().click(); await p.waitForTimeout(2500);
await p.evaluate(() => { const t = document.querySelector('.sc-tags'); const sc = t.closest('.sheet') || document.scrollingElement; t.scrollIntoView({ block: 'center' }); }); await p.waitForTimeout(800);
await p.screenshot({ path: out + 'scheda.png' });
await b.close();
