// Registra 4 swipe nella scheda carta (Etali del bozzetto della home), con un pallino dove sta il dito.
// node rec2.cjs <cartella> → <cartella>/*.webm e <cartella>/t0.txt (secondi dall'inizio al primo swipe)
const { chromium } = require('playwright');
const fs = require('fs');
const decks = JSON.parse(fs.readFileSync('/home/user/commander-builder/bozzetti/home/decks.json'));
const BASE = 'http://localhost:' + (process.env.PORT || 8080);
const dir = process.argv[2];
(async () => {
  const b = await chromium.launch();
  const t0 = Date.now();
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true,
    recordVideo: { dir, size: { width: 412, height: 900 } } });
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/index.html');
  await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
  await pg.reload();
  await pg.waitForTimeout(1500);
  await pg.getByText('Continua').click();
  await pg.waitForTimeout(2500);
  await pg.addStyleTag({ content: '#finger{position:fixed;z-index:99999;width:44px;height:44px;margin:-22px 0 0 -22px;border-radius:50%;background:rgba(255,255,255,.35);border:2px solid rgba(255,255,255,.8);pointer-events:none;display:none}' });
  await pg.evaluate(() => {
    const f = document.createElement('div'); f.id = 'finger'; document.body.append(f);
    const mv = (e) => { const t = e.touches[0]; if (!t) return; f.style.display = 'block'; f.style.left = t.clientX + 'px'; f.style.top = t.clientY + 'px'; };
    addEventListener('touchstart', mv, true); addEventListener('touchmove', mv, true);
    addEventListener('touchend', () => { f.style.display = 'none'; }, true);
  });
  await pg.locator('.crow').nth(3).click();
  await pg.waitForTimeout(2000);
  const cdp = await ctx.newCDPSession(pg);
  const t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  fs.writeFileSync(`${dir}/t0.txt`, String((Date.now() - t0) / 1000 - 0.5));
  const swipe = async (from, to, n = 10, step = 18, hold = 0) => {
    await t('touchStart', from);
    for (let k = 1; k <= n; k++) { await t('touchMove', from + ((to - from) * k) / n); await pg.waitForTimeout(step); }
    if (hold) await pg.waitForTimeout(hold);
    await t('touchEnd', to);
    await pg.waitForTimeout(1100);
  };
  await swipe(340, 120);              // swipe normale
  await swipe(340, 120);              // swipe normale
  await swipe(340, 200, 16, 45, 700); // trascinamento lento, fermo a metà, poi lascia (cambia carta)
  // colpo rapido e corto (50 px in circa 20 ms)
  t('touchStart', 300); t('touchMove', 285); t('touchMove', 270); await t('touchMove', 255);
  await t('touchEnd', 250);
  await pg.waitForTimeout(1100);
  await swipe(80, 300);               // indietro
  await ctx.close();
  await b.close();
})();
