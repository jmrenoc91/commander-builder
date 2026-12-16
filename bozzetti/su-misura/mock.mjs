// Bozzetto "Nuovo mazzo su misura" dalla home: bracket → comandante (classifica EDHREC) → tema → obiettivi → anteprima.
// Dati veri da dati.mjs. Uso, dalla radice del repo:
//   python3 -m http.server 8080 &   node bozzetti/su-misura/dati.mjs   node bozzetti/su-misura/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const etali = JSON.parse(fs.readFileSync(dir + '../combo/etali.json'));
const D = JSON.parse(fs.readFileSync(dir + 'dati.json'));
const css = fs.readFileSync(dir + '../completa/completa.css', 'utf8') + fs.readFileSync(dir + 'su-misura.css', 'utf8');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const front = (n) => n.split(' // ')[0];
const sym = (t) => `https://svgs.scryfall.io/card-symbols/${t}.svg`;
const mana = (m) => (front(m || '').match(/\{[^}]+\}/g) || []).map((t) => `<img class="sym" src="${sym(t.replace(/[{}/]/g, ''))}" alt="">`).join('');
const pips = (ci) => `<span class="pips">${(ci.length ? 'WUBRG'.split('').filter((c) => ci.includes(c)) : ['C']).map((c) => `<img class="sym" src="${sym(c)}" alt="">`).join('')}</span>`;
const num = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const ICON = {
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  wand: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9M14 4v3M19 9h-3M17.5 5.5l-2 2M10 4.5v1.5M19.5 13H18"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
};
const NAMES = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' };
const BR = [null,
  ['Mazzi a tema, per giocare senza pensare a vincere', 'Niente Game Changer, combo da 2 carte, distruzione di terre'],
  ['Partite casual, come i mazzi precostruiti', 'Stesse regole del bracket 1, cambia l\'intento'],
  ['Mazzi potenziati: sinergie forti, pochi Game Changer', 'Fino a 3 Game Changer, niente mana veloce né combo da 2 carte'],
  ['Mazzi potenti: combo libere', 'Fino a 6 Game Changer (3 di mana veloce), niente distruzione di terre'],
  ['Nessuna restrizione: il livello cEDH', 'Tutto ammesso']];
const STEPS = 5;
const top = (title, sub, step, chip = '') => `<div class="cf-top"><button class="x">${ICON.x}</button><div class="t"><b>${title}</b><span>${sub}</span></div>${chip}</div>
  <div class="cf-dots">${Array.from({ length: STEPS }, (_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('')}</div>`;
const bar = (left, go, off = false) => `<div class="cf-bar">${left}<button class="go ${off ? 'off' : ''}">${go}</button></div>`;
const back = '<button class="bk">Indietro</button>';
const cmdName = 'Teval, the Balanced Scale';

// ---- 1. bracket ----
const step1 = (pick) => `${top('Nuovo mazzo su misura', 'Passo 1 di 5 · Bracket', 1)}
  <div class="cf-body"><div class="spanel"><h4>Che mazzo vuoi?</h4>
  <p class="hint">Scegli il bracket: ti mostro i comandanti più giocati in quel bracket, poi creo il mazzo con le carte più giocate nei mazzi di quel bracket, rispettando le sue regole.</p>
  <div class="bk-list">${[1, 2, 3, 4, 5].map((n) => `<button class="bk-item ${n === pick ? 'on' : ''}"><span class="n">${n}</span><b>${NAMES[n]}<small>${num(D.bc?.[n] ?? 0)} mazzi</small></b><span>${BR[n][0]}</span><em>${BR[n][1]}</em></button>`).join('')}</div>
  </div></div>${bar('', pick ? 'Avanti' : 'Scegli un bracket', !pick)}`;

// ---- 2. comandante ----
const cmdRow = (c, on) => `<button class="cmd ${on ? 'on' : ''}"><span class="ca">${c.art.map((a) => `<img src="${esc(a)}" alt="">`).join('')}</span>
  <span class="rk">${c.rank}</span><span class="mid"><span class="nm">${esc(c.name.replace(' // ', ' + '))}</span><span class="sb">${pips(c.ci)}<span>${num(c.decks)} mazzi</span></span></span>
  ${on ? `<span class="ck">${ICON.check}</span>` : ''}</button>`;
const PER = [['2y', '2 anni'], ['month', 'Ultimo mese'], ['week', 'Ultima settimana']];
const step2 = (pick, per = '2y') => `${top('Scegli il comandante', 'Passo 2 di 5', 2, '<span class="chip">Bracket 3</span>')}
  <div class="cf-body">
  <div class="cfield">${ICON.search}Cerca un comandante, anche in italiano</div>
  <div class="cpills">${'WUBRGC'.split('').map((c) => `<button class="gem"><img class="sym" src="${sym(c)}" alt=""></button>`).join('')}<span class="cpl">Tutti i colori</span></div>
  <div class="subh"><b>Più giocati nel bracket 3</b><small>EDHREC</small></div>
  <div class="iseg glass" style="--i:${PER.findIndex(([k]) => k === per)}"><i class="ipill"></i>${PER.map(([k, l]) => `<button class="${k === per ? 'on' : ''}">${l}</button>`).join('')}</div>
  ${(per === 'month' ? D.rankingMonth : D.ranking).slice(0, 12).map((c) => cmdRow(c, pick && c.name === cmdName)).join('')}
  </div>${bar(back, pick ? 'Avanti' : 'Scegli un comandante', !pick)}`;

// ---- 3. tema ----
const maxT = D.themes[0].decks;
const step3 = (pick) => `${top('Scegli lo stile', 'Passo 3 di 5', 3, '<span class="chip">Bracket 3</span>')}
  <div class="cf-body">
  <div class="spanel"><div class="thero"><img src="${esc(D.commander.img)}" alt=""><div><b>${esc(D.commander.name)}</b>
    ${pips(D.commander.ci)}<span>${num(D.all3)} mazzi di bracket 3 su EDHREC. Gli stili sono i temi che EDHREC ha per questo comandante.</span></div></div></div>
  <div class="subh"><b>Stile del mazzo</b><small>mazzi di bracket 3</small></div>
  <div class="tgrid">
    <div class="thpill all ${pick === 'all' ? 'on' : ''}"><b>Tutti gli stili</b><small>${num(D.all3)} mazzi · le carte più giocate con Teval</small></div>
    ${D.themes.map((t) => `<div class="thpill ${pick === t.slug ? 'on' : ''}"><b>${esc(t.name)}</b><small>${num(t.decks)} mazzi</small><i><u style="width:${(t.decks / maxT) * 100}%"></u></i></div>`).join('')}
  </div>
  <p class="note">Con meno di 20 mazzi di bracket 3 per uno stile, uso tutti i mazzi di quello stile e tolgo le carte che il bracket 3 non ammette.</p>
  </div>${bar(back, pick ? 'Avanti' : 'Scegli uno stile', !pick)}`;

// ---- 4. obiettivi ----
const LABEL = { land: 'Terre', rocks: 'Rocce di mana', ramp: 'Altro ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe', tutor: 'Tutor', counter: 'Counter' };
const goalRow = (k) => {
  const tg = D.targets[k], max = Math.max(tg, 4) * 1.4;
  return `<div class="goal"><span class="gl">${LABEL[k]}<small>media dei mazzi Reanimator: ${tg}</small></span>
    <span class="stp"><button>−</button><b>${tg}</b><button>+</button></span>
    <span class="gbar"><span class="tg" style="left:${(tg / max) * 100}%"></span></span></div>`;
};
const step4 = () => `${top('Obiettivi', 'Passo 4 di 5', 4, '<span class="chip">Bracket 3 · Reanimator</span>')}
  <div class="cf-body"><div class="spanel"><h4>Quante carte per funzione</h4>
  <p class="hint">Si parte dalla media dei mazzi Teval Reanimator di bracket 3. Puoi cambiarle: il resto lo riempio con le carte più in sinergia, poi con le più giocate.</p>
  ${Object.keys(LABEL).map(goalRow).join('')}</div></div>${bar(back, 'Crea l\'anteprima')}`;

// ---- 5. anteprima ----
const TYPES = [['Creature', 'Creature'], ['Instant', 'Istantanei'], ['Sorcery', 'Stregonerie'], ['Artifact', 'Artefatti'], ['Enchantment', 'Incantesimi'], ['Planeswalker', 'Planeswalker'], ['Land', 'Terre']];
const mainType = (t) => (t.includes('Land') && !t.includes('//') ? 'Land' : TYPES.find(([k]) => front(t).includes(k))?.[0] || 'Land');
const edge = (ci) => { const C = { W: '#e9e3c9', U: '#3f8fd6', B: '#7a6f86', R: '#e2583e', G: '#2f9e5a' }; const l = ci.map((c) => C[c]); return l.length ? `linear-gradient(180deg,${(l.length > 1 ? l : [l[0], l[0]]).join(',')})` : '#9aa1ad'; };
const WHY = { land: 'terre', target: 'funzione', synergy: 'sinergia', popular: 'più giocate' };
const row = (c) => `<div class="rwrap"><button class="crow">${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}<i class="edge" style="background:${edge(c.ci)}"></i>
  <span class="mid"><span class="nm">${c.qty > 1 ? `<span class="q">${c.qty}×</span>` : ''}${esc(front(c.name))}</span><span class="sub">${esc((front(c.type_line).split('—')[1] || front(c.type_line)).trim())}</span></span>
  <span class="rt"><span class="mc">${mana(c.mana_cost)}</span><span class="ipct">${c.inc}%</span></span></button></div>`;
const groups = TYPES.map(([k, it]) => ({ k, it, list: D.cards.filter((c) => mainType(c.type_line) === k).sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name)) })).filter((g) => g.list.length);
const sec = (g, open) => {
  const n = g.list.reduce((s, c) => s + c.qty, 0), tot = g.list.reduce((s, c) => s + (+c.eur || 0) * c.qty, 0);
  const topc = [...g.list].sort((a, b) => (+b.eur || 0) - (+a.eur || 0)).slice(0, 3);
  return `<div class="lsec2 ${open ? '' : 'closed'}"><button class="sh"><span class="st">${g.it}</span><span class="sn">${n}</span><span class="grow"></span>
    <span class="fan">${topc.reverse().map((c) => `<img src="${esc(c.img)}" alt="">`).join('')}</span><span class="stot">€${Math.round(tot)}</span><span class="chev">${ICON.chev}</span></button>
    ${open ? `<div class="panel">${g.list.slice(0, 7).map(row).join('')}</div>` : ''}</div>`;
};
const gcs = D.bracket.gc;
const step5 = () => `${top('Anteprima', 'Passo 5 di 5', 5, '<span class="chip">Bracket 3 · Reanimator</span>')}
  <div class="cf-body">
  <div class="phero"><div class="bgart" style="background-image:url('${esc(D.commander.art)}')"></div><img class="card" src="${esc(D.commander.img)}" alt="">
    <div class="ph"><b>Teval Reanimator</b><span class="ed">${ICON.edit}Tocca per cambiare il nome</span>
    <div class="kv"><span><b>100</b>carte</span><span><b>€${D.price}</b>valore</span><span><b>${num(D.themes[0].decks)}</b>mazzi simili</span></div></div></div>
  <div class="spanel"><div class="res"><div class="big"><b>3</b><span>Clash</span></div>
    <div class="rtx"><b>Rispetta il bracket 3</b><span>${gcs.length} Game Changer (${gcs.join(', ')}), nessuna combo da 2 carte, niente distruzione di terre né turni extra.</span>
    <span class="ck">${ICON.check}Combo controllate su Commander Spellbook</span></div></div></div>
  ${groups.map((g, i) => sec(g, i === 0)).join('')}
  <div class="sec"><span class="st">Non entrano per il bracket</span><span class="sn">${D.blocked.length}</span></div>
  <div class="blk">${D.blocked.map((b) => `<div class="bk1"><img src="${esc(b.img)}" alt=""><span>${b.inc}% · ${b.check ? 'combo da 2 carte' : b.why.startsWith('Game Changer') ? 'Game Changer' : esc(b.why)}</span></div>`).join('')}</div>
  <p class="note">Le giocano molti mazzi Teval Reanimator, ma nel bracket 3 non sono ammesse: Tortured Existence e Dakmor Salvage farebbero combo da 2 carte (con Kheru Goldkeeper e The Gitrog Monster), le altre sono Game Changer oltre i 3.</p>
  </div>${bar('<button class="bk">Obiettivi</button>', 'Crea il mazzo')}`;

// ---- foto ----
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
const pg = await ctx.newPage();
const teval = { id: 'tev', name: 'Teval', commanders: [{ ...D.commander, color_identity: D.commander.ci }], cards: D.cards.map((c) => ({ ...c, color_identity: c.ci })), maybe: [], createdAt: 1, updatedAt: 1 };
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify([d])); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, teval);
await pg.reload(); await pg.waitForTimeout(500);
await pg.evaluate(() => { location.hash = '#/deck/tev/list'; }); await pg.waitForTimeout(1200);
const tint = await pg.evaluate(() => document.querySelector('.deckpage').style.cssText);
// home vera con l'Etali di Rabbit e la barra nuova
await pg.evaluate((d) => { localStorage.setItem('cb.decks', JSON.stringify([d])); location.hash = ''; }, { ...etali, openedAt: Date.now() - 3600e3 });
await pg.reload(); await pg.waitForTimeout(2500);
await pg.evaluate(({ ic, css }) => {
  const st = document.createElement('style'); st.id = 'cfcss'; st.textContent = css; document.head.append(st);
  const h = document.querySelector('.h-bar'); h.classList.add('three');
  h.innerHTML = `<button class="sec">${ic.plus}Vuoto</button><button class="main silver">${ic.wand}Su misura</button><button class="sec">${ic.down}Importa</button>`;
}, { ic: ICON, css });
await pg.waitForTimeout(300);
await pg.screenshot({ path: `${dir}0-home.png` });
async function shot(name, html, scroll = 0) {
  await pg.evaluate(({ html, css, tint, amb }) => {
    document.querySelector('.cf')?.remove();
    if (!document.querySelector('#cfcss')) { const s = document.createElement('style'); s.id = 'cfcss'; s.textContent = css; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'cf'; el.style.cssText = tint;
    el.innerHTML = (amb ? `<div class="cf-amb" style="background-image:url('${amb}')"></div>` : '') + html;
    document.body.append(el); document.body.style.overflow = 'hidden';
  }, { html, css, tint, amb: name.match(/^[3-6]/) ? D.commander.art : '' });
  await pg.waitForTimeout(1600);
  if (scroll) await pg.evaluate((y) => { document.querySelector('.cf').scrollTo(0, y); document.querySelector('.cf-top').classList.add('solid'); }, scroll);
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${dir}${name}.png` });
}
await shot('1-bracket', step1(0));
await shot('2-comandante', step2(true));
await shot('2b-comandante-mese', step2(true, 'month'));
await shot('3-stile', step3('reanimator'));
await shot('4-obiettivi', step4());
await shot('5-anteprima', step5());
await shot('6-anteprima-giu', step5(), 900);
await b.close();
