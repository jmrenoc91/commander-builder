// Screenshot del bozzetto a misura di telefono. Uso: node shoot.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const shots = [['1-nel-mazzo', 0, 'a'], ['1-nel-mazzo', 700, 'b'], ['2-da-idee', 0, 'a'], ['2-da-idee', 600, 'b']];
for (const [f, y, s] of shots) {
  await pg.goto(`file://${dir}${f}.html?still`);
  await pg.waitForLoadState('networkidle');
  await pg.evaluate((y) => { document.querySelector('.scroll').scrollTop = y; }, y);
  await pg.evaluate((y) => document.querySelector('.head').classList.toggle('solid', y > 0), y);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: `${dir}${f}-${s}.png` });
}
await b.close();
