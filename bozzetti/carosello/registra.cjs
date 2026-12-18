// Registra gli swipe della scheda carta con la CPU rallentata (RATE, di solito 4 = telefono di fascia media).
// PORT = server dell'app, METER=1 accende il misuratore. node rec.cjs <cartella>
// → <cartella>/*.webm, <cartella>/t0.txt (secondi dall'inizio del video al primo swipe), stdout = misure esterne.
const { chromium } = require('playwright');
const fs = require('fs');
const decks = JSON.parse(fs.readFileSync('/home/user/commander-builder/bozzetti/home/decks.json'));
const dir = process.argv[2];
const BASE = 'http://localhost:' + (process.env.PORT || 8080);
(async () => {
  const b = await chromium.launch();
  const t0 = Date.now();
  const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, hasTouch: true, isMobile: true,
    recordVideo: { dir, size: { width: 412, height: 900 } } });
  const pg = await ctx.newPage();
  await pg.goto(BASE + '/index.html');
  await pg.evaluate(([d, m]) => {
    localStorage.setItem('cb.decks', JSON.stringify(d));
    if (m) { const s = JSON.parse(localStorage.getItem('cb.settings') || '{}'); s.swipeMeter = true; localStorage.setItem('cb.settings', JSON.stringify(s)); }
  }, [decks, !!process.env.METER]);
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
    // misura esterna: fotogrammi lunghi mentre qualcosa si muove (dal tocco a 600 ms dopo il rilascio)
    window.__f = []; window.__busy = 0;
    const loop = (t) => { window.__f.push([t, performance.now() < window.__busy]); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  });
  await pg.locator('.crow').nth(3).click();
  await pg.waitForTimeout(2000);
  const cdp = await ctx.newCDPSession(pg);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +(process.env.RATE || 4) });
  const t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 420 }] });
  const busy = () => pg.evaluate(() => { window.__busy = performance.now() + 600; });
  fs.writeFileSync(`${dir}/t0.txt`, String((Date.now() - t0) / 1000 - 0.5));
  const swipe = async (from, to, n = 12, step = 16, hold = 0, after = 1100) => {
    await busy();
    await t('touchStart', from);
    for (let k = 1; k <= n; k++) { await t('touchMove', from + ((to - from) * k) / n); await pg.waitForTimeout(step); }
    if (hold) await pg.waitForTimeout(hold);
    await busy();
    await t('touchEnd', to);
    await pg.waitForTimeout(after);
  };
  await swipe(340, 110);                    // swipe normale
  await swipe(340, 110);                    // swipe normale
  await swipe(340, 200, 16, 40, 600);       // trascinamento lento, fermo a metà, poi lascia
  await swipe(340, 110, 8, 14, 0, 120);     // tre swipe rapidi di fila
  await swipe(340, 110, 8, 14, 0, 120);
  await swipe(340, 110, 8, 14, 0, 1100);
  await swipe(80, 310);                     // indietro
  const r = await pg.evaluate(() => {
    const f = window.__f; let n = 0, lost = 0, worst = 0;
    for (let i = 1; i < f.length; i++) if (f[i - 1][1]) { const d = f[i][0] - f[i - 1][0]; n++; worst = Math.max(worst, d); lost += Math.max(0, Math.round(d / 16.7) - 1); }
    return { n, lost, worst: Math.round(worst), card: document.querySelector('.card-nav span')?.textContent };
  });
  console.log(JSON.stringify(r));
  await ctx.close();
  await b.close();
})();
