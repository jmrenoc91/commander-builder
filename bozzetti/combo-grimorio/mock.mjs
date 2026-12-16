// Bozzetto: i pezzi che la combo prende dal grimorio non contano (Conspicuous Snoop + Goblin Recruiter + Kiki-Jiki = 2 carte).
// Mazzo Krenko di bozzetti/home/decks.json. App vera servita su localhost:8080 (il ponte accetta solo quello):
//   python3 -m http.server 8080 &   node bozzetti/combo-grimorio/mock.mjs [prefisso]
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const pre = process.argv[2] || 'dopo';
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
// Mazzo senza combo complete: il Jace di bozzetti/combo-generiche senza Hullbreaker Horror e Aminatou (al loro posto due Island).
const jace = JSON.parse(fs.readFileSync(dir + '../combo-generiche/jace.json'));
jace.id = 'jace0'; jace.name = 'Jace senza combo';
jace.cards = jace.cards.filter((c) => !/^(Hullbreaker Horror|Aminatou)/.test(c.name));
const isl = jace.cards.find((c) => c.name === 'Island'); if (isl) isl.qty += 2;
decks.push(jace);
const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify(d)); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, decks);
await pg.reload(); await pg.waitForTimeout(800);
const top = async (sel, off = 120) => { await pg.evaluate(([s, o]) => scrollTo(0, document.querySelector(s).getBoundingClientRect().top + scrollY - o), [sel, off]); await pg.waitForTimeout(700); };
const shot = (n) => pg.screenshot({ path: `${dir}${pre}-${n}.png` });
await pg.evaluate(() => { location.hash = '#/deck/krenk/deck'; });
await pg.waitForSelector('.cbsec', { timeout: 30000 });
await pg.waitForFunction(() => !/Cerco le combo/.test(document.querySelector('.cbsec')?.textContent || ''), null, { timeout: 30000 });
await pg.waitForTimeout(1500);
await top('#cb-sec', 500); await shot('0-chiusa');
await pg.click('[data-toggle="combo:open"]'); await pg.waitForTimeout(400);
const g = await pg.evaluate(() => [...document.querySelectorAll('.cbgrp')].find((x) => /Conspicuous Snoop/.test(x.textContent))?.querySelector('[data-cbg]').dataset.cbg);
await pg.click(`[data-cbg="${g}"]`); await pg.waitForTimeout(400);
await top('#cb-sec', 150); await shot('1-sezione');
const k = await pg.evaluate(() => [...document.querySelectorAll('[data-cbt]')].map((x) => x.dataset.cbt).find((x) => /Conspicuous Snoop/.test(x) && /Goblin Recruiter/.test(x)));
await pg.click(`[data-cbt="${k}"]`); await pg.waitForTimeout(1500);
await top('.cbit.open', 130); await shot('2-combo');
await pg.evaluate(() => { location.hash = '#/deck/krenk/checks'; });
await pg.waitForSelector('.kbr'); await pg.waitForTimeout(500);
await pg.waitForFunction(() => !/cerco le combo|calcolo…|aggiorno/i.test(document.querySelector('.kbr')?.textContent || ''), null, { timeout: 60000 });
await pg.waitForTimeout(800);
await top('.kbr', 110);
for (const t of ['two']) { const e = await pg.$(`.kbr [data-tog="${t}"]`); if (e) { await e.click(); await pg.waitForTimeout(300); } }
await shot('3-bracket');
// Mazzo senza combo complete: intestazione chiusa e aperta
await pg.evaluate(() => { location.hash = '#/deck/jace0/deck'; });
await pg.waitForSelector('.cbsec', { timeout: 30000 });
await pg.waitForFunction(() => !/Cerco le combo/.test(document.querySelector('.cbsec')?.textContent || ''), null, { timeout: 30000 });
await pg.waitForTimeout(1500);
// l'apertura della sezione è un'impostazione comune a tutti i mazzi: prima si chiude, poi si riapre
const isOpen = () => pg.evaluate(() => !document.querySelector('.cbsec').classList.contains('closed'));
if (await isOpen()) { await pg.click('[data-toggle="combo:open"]'); await pg.waitForTimeout(400); }
await top('#cb-sec', 500); await shot('4-senza-combo-chiusa');
await pg.click('[data-toggle="combo:open"]'); await pg.waitForTimeout(400);
await pg.click('[data-cbg="almost"]'); await pg.waitForTimeout(400);
await top('#cb-sec', 150); await shot('5-senza-combo-aperta');
await b.close();
