// Bozzetto "Completa su misura" col motore della v47 e la scelta dello stile: 4 passi come il Nuovo mazzo su misura
// (Bracket · Stile · Obiettivi · Anteprima), sull'Etali di Rabbit, bracket 3, stile Ramp. Usa lo stile vero dell'app
// (.cf, .bk-item, .thpill, .goal…) più completa2.css. Uso, dalla radice del repo:
//   python3 -m http.server 8080 &   node bozzetti/completa/dati2.mjs ramp 0   node bozzetti/completa/mock2.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + '../combo/etali.json'));
const D = JSON.parse(fs.readFileSync(dir + 'dati2.json'));
const css = fs.readFileSync(dir + 'completa2.css', 'utf8');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const front = (n) => n.split(' // ')[0];
const num = (n) => String(n ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const sym = (t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace(/[{}/]/g, '')}.svg" alt="">`;
const mana = (m) => (front(m || '').match(/\{[^}]+\}/g) || []).map(sym).join('');
const art = (n) => deck.cards.find((c) => front(c.name) === n)?.art || '';
const ICON = {
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};
const BR = [null,
  { name: 'Exhibition', it: 'Mazzi a tema, per giocare senza pensare a vincere', rules: 'Niente Game Changer, combo da 2 carte e distruzione di terre' },
  { name: 'Battlecruiser', it: 'Partite casual, come i mazzi precostruiti', rules: "Stesse regole del bracket 1, cambia l'intento" },
  { name: 'Clash', it: 'Mazzi potenziati: sinergie forti, pochi Game Changer', rules: 'Fino a 3 Game Changer, niente mana veloce né combo da 2 carte' },
  { name: 'High-Power', it: 'Mazzi potenti: combo libere, fino a 6 Game Changer', rules: 'Fino a 6 Game Changer (3 di mana veloce), niente distruzione di terre' },
  { name: 'Unlimited', it: 'Nessuna restrizione: il livello cEDH', rules: 'Tutto ammesso' }];
const LABEL = { land: 'Terre', rocks: 'Rocce di mana', ramp: 'Altro ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe', tutor: 'Tutor', counter: 'Counter' };
const KEYS = Object.keys(LABEL);
const C = D.counts;
const n = D.bracket;
const theme = D.themes.find((t) => t.slug === D.theme);
const chip = (step) => (step < 2 ? '' : `<span class="chip">Bracket ${n}${step >= 3 ? ` · ${theme.name}` : ''}</span>`);
const top = (title, step) => `<div class="cf-top"><button class="x">${ICON.x}</button><div class="t"><b>${title}</b><span>Passo ${step} di 4 · ${esc(deck.name)}</span></div>${chip(step)}</div>
  <div class="cf-dots">${[1, 2, 3, 4].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
const bar = (left, go) => `<div class="cf-bar">${left}<button class="go">${go}</button></div>`;
const back = '<button class="bk">Indietro</button>';

// ---- passo 1: bracket ----
const out = D.out[0];
const step1 = () => `${top('Scegli il bracket', 1)}
  <div class="cf-body"><div class="spanel"><h4>In che bracket lo giochi?</h4>
  <p class="hint">Aggiungo le carte più giocate nei mazzi Etali di quel bracket e tolgo dal mazzo quelle che le sue regole non ammettono (vanno in Forse).</p>
  <div class="bk-list">${[1, 2, 3, 4, 5].map((i) => `<button class="bk-item ${i === n ? 'on' : ''}"><span class="n">${i}</span>
    <b>${BR[i].name}${i === D.before.app ? '<span class="now">Il tuo mazzo oggi</span>' : ''}</b><span>${BR[i].it}</span><em>${BR[i].rules}</em>${i === n ? `<span class="mine">Nel tuo mazzo: esce <b>${esc(front(out.name))}</b> (${out.combos.length} combo da 2 carte) · Game Changer ${D.before.gc.length} su 3</span>` : ''}</button>`).join('')}</div>
  </div>${bar('', 'Avanti')}`;

// ---- passo 2: stile ----
const c0 = deck.commanders[0];
const step2 = () => {
  const max = Math.max(...D.themes.map((t) => t.count));
  return `${top('Scegli lo stile', 2)}
  <div class="cf-body">
  <div class="spanel"><div class="thero"><img src="${esc(c0.img)}" alt=""><div><b>${esc(front(c0.name))}</b>
    <span class="pips">${c0.color_identity.map((c) => sym(`{${c}}`)).join('')}</span><span>Le carte nuove vengono dai mazzi Etali di bracket ${n} su EDHREC. Gli stili sono i temi che EDHREC ha per questo comandante.</span></div></div></div>
  <div class="subh"><b>Stile del mazzo</b><small>mazzi di bracket ${n}</small></div>
  <div class="tgrid">
    <button class="thpill all"><b>Tutti gli stili</b><small>${num(D.brDecks)} mazzi · le carte più giocate con Etali</small></button>
    ${D.themes.map((t) => `<button class="thpill ${t.slug === D.theme ? 'on' : ''}"><b>${esc(t.name)}</b><small>${num(t.count)} mazzi</small><i><u style="width:${(t.count / max) * 100}%"></u></i></button>`).join('')}
  </div>
  <p class="note">Con meno di 20 mazzi di bracket ${n} per uno stile, uso tutti i mazzi di quello stile e tolgo le carte che il bracket ${n} non ammette.</p>
  </div>${bar(back, 'Avanti')}`;
};

// ---- passo 3: obiettivi ----
const goalRow = (k) => {
  const now = C.now[k], tg = C.targets[k];
  const max = Math.max(now, tg, 4) * 1.3;
  const over = now - tg;
  return `<div class="goal"><span class="gl">${LABEL[k]}${over > 0 ? `<span class="gover">+${over}</span>` : ''}<small>ne hai ${now} · media dei mazzi Ramp: ${tg}</small></span>
    <span class="stp"><button>−</button><b>${tg}</b><button>+</button></span>
    <span class="gbar"><i style="width:${(now / max) * 100}%"></i><span class="tg" style="left:${(tg / max) * 100}%"></span></span></div>`;
};
const step3 = () => `${top('Obiettivi', 3)}
  <div class="cf-body"><div class="spanel"><h4>Quante carte per funzione</h4>
  <p class="hint">Contando quelle che hai già. Si parte dalla media dei mazzi Etali Ramp di bracket ${n}: il resto lo riempio con le carte più in sinergia, poi con le più giocate.</p>
  <div class="gleg"><span><i class="l1"></i>Ne hai</span><span><i class="l2"></i>Obiettivo</span></div>
  ${KEYS.map(goalRow).join('')}
  <div class="opt"><div>Fai spazio togliendo gli esuberi<small>Se una funzione supera l'obiettivo (+N), tolgo le carte meno giocate di quella funzione e le metto in Forse. Spento: le tue carte restano tutte, tranne quelle che il bracket non ammette.</small></div><button class="switch"><i></i></button></div>
  </div></div>${bar(back, "Crea l'anteprima")}`;

// ---- passo 4: anteprima ----
const crow = (c, sub, right) => `<div class="rwrap"><button class="crow">${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}
  <i class="edge" style="background:linear-gradient(180deg,#e2583e,#2f9e5a)"></i>
  <span class="mid"><span class="nm">${esc(front(c.name))}</span><span class="sub">${sub}</span></span>
  <span class="rt"><span class="mc">${mana(c.mana_cost)}</span>${right}</span></button></div>`;
const partners = out.combos.map((p) => p.find((x) => x !== front(out.name)));
const nAdd = D.add.reduce((s, a) => s + a.qty, 0), nOut = D.out.length + D.remove.length;
const WHY = { land: 'Terre', rocks: 'Rocce di mana', ramp: 'Altro ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe', tutor: 'Tutor', counter: 'Counter', free: 'Posti liberi' };
const fd = (k) => {
  const a = C.after[k], nowK = C.now[k];
  const max = Math.max(nowK, a, C.targets[k], 4) * 1.15;
  const lo = Math.min(nowK, a);
  return `<div class="fd"><span>${LABEL[k]}</span><span class="b"><i style="width:${(lo / max) * 100}%"></i>${a > nowK ? `<u style="left:${(nowK / max) * 100}%;width:${((a - nowK) / max) * 100}%"></u>` : ''}</span>
    <span class="n">${nowK === a ? nowK : `${nowK} → <b>${a}</b>`}</span></div>`;
};
const blkWhy = (b) => (b.with ? 'combo da 2 carte' : /mana veloce/.test(b.why) ? 'mana veloce' : 'Game Changer');
const step4 = () => `${top('Anteprima', 4)}
  <div class="cf-body">
  <div class="spanel"><div class="res"><div class="big"><b>${D.after.app}</b><span>${BR[D.after.app].name}</span></div>
    <div class="rtx"><b>Rispetta il bracket ${n}</b><span>Esce ${nOut} carta, ne entra ${nAdd}: restano 100 carte. ${D.after.gc.length} Game Changer (${D.after.gc.map(esc).join(', ')}), nessuna combo da 2 carte.</span>
    <span class="ck">${ICON.check}Combo controllate su Commander Spellbook</span></div></div></div>

  <div class="sec"><span class="st">Escono per il bracket</span><span class="sn">${D.out.length}</span><span class="sx">vanno in Forse</span></div>
  <div class="panel">${crow(out, `${out.reason}, danni infiniti`, `<span class="ipct">${out.inc ?? '—'}%</span>`)}
    <div class="cmbs">${partners.map((p) => `<span class="cmb"><img src="${esc(art(p))}" alt="">con ${esc(p)}</span>`).join('')}</div></div>

  <div class="sec"><span class="st">Entrano</span><span class="sn">${nAdd}</span></div>
  ${[...new Set(D.add.map((a) => a.why))].map((w) => `<div class="why2">${WHY[w] || w}</div>
  <div class="igrid">${D.add.filter((a) => a.why === w).map((a) => `<div class="icard"><button class="iimg"><img src="${esc(a.img)}" alt=""></button>
    <div class="iinfo"><span class="inum"><b>${a.inc}%</b>${a.syn ? `<span class="${a.syn > 0 ? 'pos' : 'neg'}">${a.syn > 0 ? '+' : '−'}${Math.abs(a.syn)}</span>` : ''}</span></div></div>`).join('')}</div>`).join('')}

  <div class="spanel" style="margin-top:16px"><h4>Funzioni dopo</h4><div class="fdiff">${['land', 'rocks', 'ramp', 'draw', 'removal', 'tutor'].map(fd).join('')}</div></div>

  <div class="sec"><span class="st">Possibili scambi</span><span class="sn">${D.swaps.length}</span><span class="sx">solo suggerimenti</span></div>
  <div class="panel">${D.swaps.map((s) => `<div class="swp"><span class="k">${LABEL[s.key]}</span>
    <span class="c"><img src="${esc(s.outArt)}" alt=""><span>${esc(front(s.out))}<small>${s.outInc != null ? s.outInc + '% dei mazzi Ramp' : s.outAll != null ? s.outAll + '% di tutti i mazzi' : 'non su EDHREC'}</small></span></span>${ICON.arrow}
    <span class="c"><img src="${esc(s.inArt)}" alt=""><span>${esc(front(s.in))}<small>${s.inInc}% dei mazzi Ramp</small></span></span></div>`).join('')}</div>

  <div class="sec"><span class="st">Non sono su EDHREC</span><span class="sn">${D.noEdh.length}</span><span class="sx">solo suggerimenti</span></div>
  <div class="panel">${D.noEdh.map((c) => crow(c, 'Nessun mazzo Etali la gioca', '')).join('')}</div>
  <p class="note">Nessun mazzo Etali su EDHREC le gioca: valuta se toglierle. Non le tolgo io, restano nel mazzo.</p>

  <div class="sec"><span class="st">Non entrano per il bracket</span><span class="sn">${D.blocked.length}</span></div>
  <div class="blk">${D.blocked.map((b) => `<button class="bk1"><img src="${esc(b.img)}" alt=""><span>${b.inc}% · ${blkWhy(b)}</span></button>`).join('')}</div>
  <p class="note">Le giocano molti mazzi Etali Ramp, ma nel bracket ${n} non sono ammesse: Game Changer oltre i 3 o di mana veloce.</p>
  </div>${bar('<button class="bk">Obiettivi</button>', `Applica (+${nAdd} −${nOut})`)}`;

const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify([d])); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, deck);
await pg.reload(); await pg.waitForTimeout(600);
await pg.evaluate(() => { location.hash = '#/deck/etrab/ideas'; }); await pg.waitForTimeout(1500);
const tint = await pg.evaluate(() => document.querySelector('.deckpage').style.cssText);
async function shot(name, html, scroll = 0) {
  await pg.evaluate(({ html, css, tint, amb }) => {
    document.querySelector('.cf')?.remove();
    if (!document.querySelector('#cfcss')) { const s = document.createElement('style'); s.id = 'cfcss'; s.textContent = css; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'cf fill'; el.style.cssText = tint;
    el.innerHTML = `<div class="cf-amb" style="background-image:url('${amb}')"></div>${html}`;
    document.body.append(el); document.body.style.overflow = 'hidden';
  }, { html, css, tint, amb: deck.commanders[0].art });
  await pg.waitForTimeout(1800);
  if (scroll) await pg.evaluate((y) => { document.querySelector('.cf').scrollTo(0, y); document.querySelector('.cf-top').classList.add('solid'); }, scroll);
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${dir}v2-${name}.png` });
}
await shot('1-bracket', step1());
await shot('2-stile', step2());
await shot('3-obiettivi', step3());
await shot('3b-obiettivi-giu', step3(), 600);
await shot('4-anteprima', step4());
await shot('4b-anteprima-giu', step4(), 900);
await shot('4c-anteprima-fondo', step4(), 1700);
await b.close();
