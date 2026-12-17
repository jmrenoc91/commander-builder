// Bozzetto: via "Completa su misura". In Controlli, nel riquadro Bracket, la riga "Per scendere al bracket N"
// (carte da togliere secondo bracketOut, solo consiglio, variante con "Sposta in Forse"); il pulsante della regola
// "100 carte" diventa "Vedi i consigli"; Idee › Mazzo medio senza pulsante.
//   python3 -m http.server 8080 &   node bozzetti/via-completa/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = [JSON.parse(fs.readFileSync(dir + '../combo/etali.json')), ...JSON.parse(fs.readFileSync(dir + '../home/decks.json'))];
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
pg.on('pageerror', (e) => console.log('ERRORE', e.message));
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(800);
await pg.addStyleTag({ content: fs.readFileSync(dir + 'mock.css', 'utf8') });

const ckLoad = async (id) => {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id);
  await pg.waitForSelector('.kbr');
  // Alla prima apertura la scheda resta su "Cerco le combo…" (difetto trovato col bozzetto): si esce e si rientra.
  await pg.waitForFunction((id) => (JSON.parse(localStorage.getItem('cb.sb') || '{}'))[id], id, { timeout: 90000 });
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/list`; }, id); await pg.waitForTimeout(600);
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, id); await pg.waitForSelector('.kbr');
  await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 90000 });
  await pg.waitForTimeout(1000);
  await pg.addStyleTag({ content: fs.readFileSync(dir + 'mock.css', 'utf8') });
};
// Righe vere della lista del mazzo, per le carte che non hanno una riga in Controlli.
const rowsFrom = async (id, names) => {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/list`; }, id);
  await pg.waitForSelector('.crow'); await pg.waitForTimeout(600);
  return pg.evaluate((names) => Object.fromEntries(names.map((n) => [n, document.querySelector(`.crow[data-name="${CSS.escape(n)}"]`)?.closest('.rwrap')?.outerHTML || ''])), names);
};
// Blocco "Per scendere": rows = [{ name, sub }], html delle righe da rowsFrom o già in Controlli.
const inject = (args) => pg.evaluate(({ to, lead, rows, html, btn }) => {
  const kbr = document.querySelector('.kbr');
  document.querySelector('.kdown')?.remove();
  const box = document.createElement('div'); box.className = 'kdown';
  const rowHtml = rows.map((r) => {
    const src = html[r.name] || document.querySelector(`.kbr .crow[data-name="${CSS.escape(r.name)}"]`)?.closest('.rwrap')?.outerHTML || '';
    const t = document.createElement('div'); t.innerHTML = src;
    const sub = t.querySelector('.sub'); if (sub) sub.textContent = r.sub;
    t.querySelector('.crow')?.classList.remove('in');
    return t.innerHTML;
  }).join('');
  box.innerHTML = `<div class="krule info"><span class="kic"><svg viewBox="0 0 24 24"><path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/></svg></span>
      <div class="ktx"><b>Per scendere al bracket ${to}</b><span>${lead}</span></div></div>
    <div class="kcards">${rowHtml}</div>
    ${btn ? `<div class="kfixes"><button class="kfix"><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg><span>${rows.length === 1 ? 'Sposta in Forse' : 'Sposta tutte in Forse'}</span></button></div>` : ''}
    <div class="kdnote">Solo un consiglio: ${btn ? `puoi ${rows.length === 1 ? 'spostarla' : 'spostarle'} in Forse col pulsante o ${rows.length === 1 ? 'toglierla' : 'togliere una carta alla volta'}` : `${rows.length === 1 ? 'toglila' : 'togli una carta alla volta'}`} con lo swipe a sinistra.</div>`;
  kbr.querySelector('.bverd').after(box);
  scrollTo(0, kbr.getBoundingClientRect().top + scrollY - 110);
}, args);
const shot = async (n) => { await pg.waitForTimeout(1500); await pg.screenshot({ path: `${dir}${n}.png` }); };

// 1) Etali di Rabbit: bracket 4 per le combo da 2 carte → scendere al 3 togliendo Terror of the Peaks.
await ckLoad('etrab');
const two = await pg.evaluate(() => [...document.querySelectorAll('[data-sec="two"] [data-combo]')].map((x) => x.dataset.combo.split('|')));
console.log('Etali combo da 2:', JSON.stringify(two));
const cnt = {}; two.flat().forEach((n) => { cnt[n] = (cnt[n] || 0) + 1; });
const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
const others = two.filter((c) => c.includes(top)).map((c) => c.find((n) => n !== top));
const html1 = await rowsFrom('etrab', [top]);
await ckLoad('etrab');
const sub1 = `${others.length} combo da 2 carte: con ${others.map((n) => n.split(',')[0]).join(', ')}`;
await inject({ to: 3, lead: 'togli 1 carta: spariscono tutte le combo da 2 carte', rows: [{ name: top, sub: sub1 }], html: html1, btn: false });
await shot('1-etali-scendere');
await inject({ to: 3, lead: 'togli 1 carta: spariscono tutte le combo da 2 carte', rows: [{ name: top, sub: sub1 }], html: html1, btn: true });
await shot('2-etali-scendere-forse');

// 2) Krenko: bracket 5 per la distruzione di terre → scendere al 4.
await ckLoad('krenk');
const mld = await pg.evaluate(() => [...document.querySelectorAll('[data-rule="mld"] .crow')].map((x) => x.dataset.name));
const gcN = await pg.evaluate(() => document.querySelectorAll('[data-rule="gc"] .crow').length);
console.log('Krenko mld:', mld, 'GC:', gcN);
await inject({ to: 4, lead: `togli ${mld.length === 1 ? '1 carta' : `${mld.length} carte`}: la distruzione di terre è ammessa solo nel bracket 5`, rows: mld.map((n) => ({ name: n, sub: 'Distruzione di terre di massa' })), html: {}, btn: true });
await shot('3-krenko-scendere');

// 3) Prosper (60 carte): regola 100 carte con "Vedi i consigli" al posto di "Completa su misura".
await ckLoad('prosp');
await pg.evaluate(() => {
  const f = document.querySelector('[data-fix="fill"]');
  f.innerHTML = '<span>Vedi i consigli</span><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
  scrollTo(0, f.closest('.spanel').getBoundingClientRect().top + scrollY - 110);
});
await shot('4-prosper-controlli');

// 4) Prosper: Idee › Mazzo medio senza pulsante.
await pg.evaluate(() => { location.hash = '#/deck/prosp/ideas'; });
await pg.waitForSelector('[data-v="avg"]'); await pg.click('[data-v="avg"]');
await pg.waitForSelector('.avbox', { timeout: 90000 }); await pg.waitForTimeout(800);
await pg.evaluate(() => { document.querySelector('.avbtn')?.remove(); scrollTo(0, document.querySelector('.avbox').getBoundingClientRect().top + scrollY - 160); });
await shot('5-prosper-mazzo-medio');
await b.close();
