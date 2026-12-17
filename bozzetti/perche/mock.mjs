// Bozzetto "Perché questa carta" nell'anteprima del Nuovo mazzo su misura.
// App vera su localhost:8080, Teval · bracket 3 · Reanimator; twRow sostituita al volo (variante A o B), il codice dell'app non cambia.
//   python3 -m http.server 8080 &   node bozzetti/perche/mock.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;

// motivo della carta, dal `why` di planFill + percentuale e sinergia EDHREC
const WHY = `
function twWhy(c) {
  const m = lookup(tw.build.idx, c.name) || {};
  const a = tw.build.plan.add.find((x) => x.card.name === c.name) || {};
  const syn = m.synergy != null && m.synergy >= CONFIG.FILL_SYNERGY_MIN ? m.synergy : null;
  const inAvg = (tw.datas.get(twDataKey())?.avg || []).some((x) => x.name === c.name);
  const synTxt = syn != null ? 'sinergia +' + syn : '';
  let lab;
  if (a.why === 'basic') lab = 'Terra base · come il mazzo medio';
  else if (a.why === 'land') lab = 'Terra' + (syn != null ? ' · ' + synTxt : inAvg ? ' · nel mazzo medio' : '');
  else if (a.why === 'syn') lab = 'Alta ' + synTxt;
  else if (a.why === 'pop') lab = inAvg ? 'Nel mazzo medio' : 'Tra le più giocate';
  else if (FILL_LABEL[a.why]) lab = FILL_LABEL[a.why] + (syn != null ? ' · ' + synTxt : '');
  else lab = '';
  return { lab, key: a.why };
}`;
const ROW = {
  // A: il motivo al posto del sottotipo
  A: `function twRow(c, i, sec) {
  const m = lookup(tw.build.idx, c.name);
  const w = twWhy(c);
  return \`<div class="rwrap"><button class="crow" data-sec="\${sec}" data-i="\${i}">
    \${c.art ? \`<img class="rart" loading="lazy" src="\${esc(c.art)}" alt="">\` : ''}<i class="edge" style="background:\${edgeColor(c)}"></i>
    <span class="mid"><span class="nm">\${c.qty > 1 ? \`<span class="q">\${c.qty}×</span>\` : ''}\${esc(frontFace(displayName(c)))}</span><span class="sub why">\${esc(w.lab)}</span></span>
    <span class="rt"><span class="mc">\${manaHtml(frontFace(c.mana_cost))}</span>\${m?.inclusion != null ? \`<span class="ipct">\${m.inclusion}%</span>\` : ''}</span></button></div>\`;
}`,
  // B: sottotipo come prima + riga del motivo a pillola
  B: `function twRow(c, i, sec) {
  const m = lookup(tw.build.idx, c.name);
  const w = twWhy(c);
  return \`<div class="rwrap"><button class="crow tall" data-sec="\${sec}" data-i="\${i}">
    \${c.art ? \`<img class="rart" loading="lazy" src="\${esc(c.art)}" alt="">\` : ''}<i class="edge" style="background:\${edgeColor(c)}"></i>
    <span class="mid"><span class="nm">\${c.qty > 1 ? \`<span class="q">\${c.qty}×</span>\` : ''}\${esc(frontFace(displayName(c)))}\${gameChanger(c) ? '<span class="gcb">GC</span>' : ''}</span><span class="sub">\${esc(subtypeOf(c))}</span>\${w.lab ? \`<span class="whyp">\${esc(w.lab)}</span>\` : ''}</span>
    <span class="rt"><span class="mc">\${manaHtml(frontFace(c.mana_cost))}</span>\${m?.inclusion != null ? \`<span class="ipct">\${m.inclusion}%</span>\` : ''}</span></button></div>\`;
}`,
};
const GC = {
  ambra: '.cf .crow .gcb { color: #1a1206; background: linear-gradient(135deg, #ffd27a, #e09a2e); box-shadow: 0 0 10px rgba(240,170,60,.45); }',
  viola: '.cf .crow .gcb { color: #fff; background: linear-gradient(135deg, #b99bff, #7a52e0); box-shadow: 0 0 10px rgba(150,110,255,.5); }',
};
const CSS0 = `
.cf .crow .nm { display: flex; align-items: center; gap: 7px; }
.cf .crow .gcb { flex: none; font-size: 10.5px; font-weight: 800; letter-spacing: .06em; line-height: 1; padding: 3px 6px 3px; border-radius: 5px; }`;
const CSS = `
.cf .crow .sub.why { color: #d6dbe4; }
.cf .crow.tall { min-height: 66px; }
.cf .crow .whyp { align-self: flex-start; margin-top: 4px; font-size: 11.5px; line-height: 1; padding: 4px 8px; border-radius: 999px; color: #e8ebf0;
  background: linear-gradient(135deg, rgba(243,245,249,.16), rgba(163,171,185,.08)); box-shadow: inset 0 0 0 1px rgba(232,235,240,.22); white-space: nowrap; }`;

async function shoot(variant, gc = 'ambra') {
  const css = CSS + CSS0 + GC[gc];
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
  if (variant !== 'prima') {
    await p.route('**/js/app.js', async (route) => {
      const r = await route.fetch();
      let s = await r.text();
      const start = s.indexOf('function twRow(c, i, sec) {');
      const end = s.indexOf('\n}\n', start) + 3;
      s = s.slice(0, start) + WHY + '\n' + ROW[variant] + '\n' + s.slice(end);
      route.fulfill({ response: r, body: s });
    });
  }
  await p.goto('http://localhost:8080/');
  await p.addStyleTag({ content: css });
  await p.waitForTimeout(1500);
  await p.click('#tailor'); await p.click('[data-br="3"]'); await p.click('[data-tw="next"]');
  await p.waitForSelector('[data-cmd]', { timeout: 30000 });
  await p.locator('[data-cmd]', { hasText: 'Teval' }).first().click(); await p.click('[data-tw="next"]');
  await p.waitForSelector('.thpill', { timeout: 30000 });
  await p.locator('.thpill', { hasText: 'Reanimator' }).first().click(); await p.click('[data-tw="next"]');
  await p.waitForSelector('.goal', { timeout: 60000 }); await p.click('[data-tw="next"]');
  await p.waitForSelector('.cf-body .crow', { timeout: 120000 });
  await p.addStyleTag({ content: css });
  await p.waitForTimeout(2500);
  // porta un elemento a 130px dal bordo alto, qualunque sia il contenitore che scorre
  const toTop = (sel, text) => p.evaluate(([sel, text]) => {
    const el = [...document.querySelectorAll(sel)].find((x) => !text || x.textContent.includes(text));
    let sc = el.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    sc = sc || document.scrollingElement;
    sc.scrollTop += el.getBoundingClientRect().top - 130;
  }, [sel, text]);
  await toTop('[data-sec-t="Creature"]');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}${variant}${variant === 'B' ? '-' + gc : ''}-creature.png` });
  // Istantanei e Stregonerie: tutor, rimozioni, pescate
  for (const k of ['Instant', 'Sorcery']) await p.evaluate((k) => { const s = document.querySelector(`[data-sec-t="${k}"]`); if (s && s.getAttribute('aria-expanded') === 'false') s.click(); }, k);
  await p.waitForTimeout(800);
  await toTop('[data-sec-t="Instant"]');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}${variant}${variant === 'B' ? '-' + gc : ''}-magie.png` });
  await toTop('[data-sec-t="Sorcery"]');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}${variant}${variant === 'B' ? '-' + gc : ''}-stregonerie.png` });
  await p.evaluate(() => { const s = document.querySelector('[data-sec-t="Land"]'); if (s && s.getAttribute('aria-expanded') === 'false') s.click(); });
  await p.waitForTimeout(800);
  await toTop('[data-sec-t="Land"]');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${dir}${variant}${variant === 'B' ? '-' + gc : ''}-terre.png` });
  console.log(variant, gc, 'ok');
  await b.close();
}
const only = process.argv[2];
if (only === 'gc') { await shoot('B', 'ambra'); await shoot('B', 'viola'); }
else for (const v of ['prima', 'A', 'B']) await shoot(v);
