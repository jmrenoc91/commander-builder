// Bozzetto "Coppie partner dalla ricerca" nel passo Comandante del Nuovo mazzo su misura.
// App vera su localhost:8080, patch.js aggiunto al volo in fondo ad app.js.
//   python3 -m http.server 8080 &   node bozzetti/partner-ricerca/mock.mjs tymna "Kraum" 5 tymna
// argomenti: ricerca, partner da scegliere ("" = da solo), bracket, nome delle foto, "p" = anche il passo Stile
import { createRequire } from 'module';
import { readFileSync } from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const patch = readFileSync(dir + 'patch.js', 'utf8');
const css = readFileSync(dir + 'mock.css', 'utf8');
const [q = 'tymna', partner = '', br = '5', tag = 'tymna', st = ''] = process.argv.slice(2);
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
p.on('pageerror', (e) => console.log('ERRORE', e.message));
if (!tag.startsWith('prima')) await p.route('**/js/app.js', async (route) => { const r = await route.fetch(); route.fulfill({ response: r, body: (await r.text()) + patch }); });
await p.goto('http://localhost:8080/');
await p.waitForTimeout(1500);
await p.addStyleTag({ content: css });
await p.click('#tailor'); await p.click(`[data-br="${br}"]`); await p.click('[data-tw="next"]');
await p.waitForSelector('[data-cmd]', { timeout: 30000 });
await p.fill('#tw-q', q); await p.press('#tw-q', 'Enter');
await p.waitForSelector('.subh:has-text("Risultati")', { timeout: 30000 });
await p.locator('[data-cmd]').first().click();
await p.waitForTimeout(500);
if (!tag.startsWith('prima')) {
  await p.waitForSelector('.ppopt', { timeout: 30000 });
  if (partner) await p.locator('.ppopt', { hasText: partner }).first().click();
  await p.waitForTimeout(2500);
}
await p.addStyleTag({ content: css });
await p.screenshot({ path: `${dir}1-${tag}.png` });
if (st) {
  await p.click('[data-tw="next"]');
  await p.waitForSelector('.thpill', { timeout: 30000 });
  await p.waitForTimeout(2500);
  await p.screenshot({ path: `${dir}2-${tag}-stile.png` });
}
await b.close();
