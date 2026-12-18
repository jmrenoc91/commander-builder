const { chromium } = require('playwright');
const fs = require('fs');
const decks = JSON.parse(fs.readFileSync('/home/user/commander-builder/bozzetti/home/decks.json'));
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true });
  const pg = await ctx.newPage();
  const BASE = 'http://localhost:' + process.env.PORT;
  await pg.goto(BASE + '/index.html');
  await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
  await pg.reload(); await pg.waitForTimeout(1500);
  await pg.getByText('Continua').click(); await pg.waitForTimeout(2000);
  await pg.locator('.crow').nth(3).click(); await pg.waitForTimeout(1500);
  await pg.evaluate(() => { window.__ts = []; ['touchstart','touchmove','touchend'].forEach((n) => addEventListener(n, (e) => window.__ts.push([n, Math.round(e.timeStamp), (e.touches[0] || e.changedTouches[0]).clientX]), true)); });
  const cdp = await ctx.newCDPSession(pg);
  const t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  const nav = () => pg.evaluate(() => document.querySelector('.card-nav span')?.textContent);
  console.log('prima', await nav());
  // colpo: 50 px in circa 40 ms
  const t0 = Date.now();
  t('touchStart', 300); t('touchMove', 285); t('touchMove', 270); await t('touchMove', 255);
  await t('touchEnd', 250);
  console.log('durata', Date.now() - t0, 'ms');
  await pg.waitForTimeout(1000);
  console.log('dopo colpo', await nav());
  console.log(JSON.stringify(await pg.evaluate(() => window.__ts)));
  // trascinamento lento corto (50 px in 400 ms): non deve cambiare carta
  await t('touchStart', 300); for (let x = 290; x >= 250; x -= 10) { await t('touchMove', x); await pg.waitForTimeout(80); }
  await t('touchEnd', 250); await pg.waitForTimeout(1000);
  console.log('dopo lento corto', await nav());
  await b.close();
})();
