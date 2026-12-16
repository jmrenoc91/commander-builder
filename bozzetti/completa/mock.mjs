// Bozzetto "Completa su misura" nel nuovo stile, col bracket scelto dall'utente (Etali di Rabbit, bracket 3).
// Dati veri da dati.mjs (EDHREC bracket 3, Scryfall, Spellbook). Uso, dalla radice del repo:
//   python3 -m http.server 8080 &   node bozzetti/completa/dati.mjs   node bozzetti/completa/mock.mjs
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const deck = JSON.parse(fs.readFileSync(dir + '../combo/etali.json'));
const D = JSON.parse(fs.readFileSync(dir + 'dati.json'));
const css = fs.readFileSync(dir + 'completa.css', 'utf8');
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const front = (n) => n.split(' // ')[0];
const art = (n) => deck.cards.find((c) => front(c.name) === n)?.art || '';
const mana = (m) => (front(m || '').match(/\{[^}]+\}/g) || []).map((t) => `<img class="sym" src="https://svgs.scryfall.io/card-symbols/${t.replace(/[{}/]/g, '')}.svg" alt="">`).join('');
const ICON = {
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/></svg>',
  dot: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/></svg>',
};
const NAMES = { 1: 'Exhibition', 2: 'Battlecruiser', 3: 'Clash', 4: 'High-Power', 5: 'Unlimited' };
const LABEL = { land: 'Terre', rocks: 'Rocce di mana', ramp: 'Altro ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe', tutor: 'Tutor', counter: 'Counter' };
const KEYS = Object.keys(LABEL);
const C = D.counts;
const top = (title, sub, step) => `<div class="cf-top"><button class="x">${ICON.x}</button><div class="t"><b>${title}</b><span>${sub}</span></div><span class="cf-step">${step}</span></div>`;

// ---- passo 1 ----
const scale = (pick) => `<div class="bscale">${[1, 2, 3, 4, 5].map((n) => `<div class="bcell pick ${n === pick ? 'app' : ''} ${pick ? '' : 'none'}">${n === pick ? '<span class="bt">Scelto</span>' : ''}<span class="bn">${n}</span><span class="bl">${NAMES[n]}</span></div>`).join('')}</div>`;
const limits = [
  'Fino a <b>3 Game Changer</b>, nessuno di mana veloce',
  'Nessuna <b>combo da 2 carte</b>, controllate su Commander Spellbook',
  'Nessuna <b>distruzione di terre</b> di massa',
  'Al massimo <b>una carta</b> con turni extra',
];
const bracketPanel = (pick) => `<div class="spanel"><h4>Bracket da rispettare</h4>
  <p class="hint">${pick ? 'Le carte nuove vengono dai mazzi Etali di bracket 3 su EDHREC, e il mazzo finito rispetta le regole del bracket 3.' : 'Scegli il bracket: costruisco il mazzo più forte che rispetta le sue regole, con le carte che giocano i mazzi Etali di quel bracket.'}</p>
  ${scale(pick)}
  ${pick ? `<div class="blim">${limits.map((l) => `<div>${ICON.check}<span>${l}</span></div>`).join('')}</div>
  <div class="bwarn"><b>1 carta del mazzo</b> non rispetta il bracket 3: Terror of the Peaks è in 3 combo da 2 carte. Nell'anteprima la sposto in Forse.</div>
  <div class="bsrcl">EDHREC · mazzi Etali di bracket 3</div>` : ''}
</div>`;
const goalRow = (k) => {
  const now = C.now[k], tg = C.targets[k], avgv = C.targets[k];
  const max = Math.max(now, tg, avgv, 4) * 1.25;
  const over = now - tg;
  return `<div class="goal"><span class="gl">${LABEL[k]}${over > 0 ? `<span class="gover">+${over}</span>` : ''}<small>ne hai ${now} · media EDHREC ${avgv}</small></span>
    <span class="stp"><button>−</button><b>${tg}</b><button>+</button></span>
    <span class="gbar"><i style="width:${(now / max) * 100}%"></i><span class="tg" style="left:${(tg / max) * 100}%"></span></span></div>`;
};
const goalsPanel = () => `<div class="spanel"><h4>Obiettivi <small>100/100 carte</small></h4>
  <p class="hint">Quante carte vuoi per ogni funzione, contando quelle che hai. Si parte dalla media dei mazzi Etali di bracket 3.</p>
  <div class="gleg"><span><i class="l1"></i>Ora</span><span><i class="l2"></i>Obiettivo</span></div>
  ${KEYS.map(goalRow).join('')}
  <div class="opt"><div>Fai spazio togliendo gli esuberi<small>Se una funzione supera l'obiettivo, tolgo le carte meno giocate di quella funzione e le metto in Forse.</small></div><button class="switch"><i></i></button></div>
  <p class="note">I posti che avanzano li riempio con le carte più in sinergia col comandante, poi con le più giocate.</p>
</div>`;
const step1 = (pick) => `${top('Completa su misura', esc(deck.name) + ' · 100/100', '1 di 2')}
  <div class="cf-body">${bracketPanel(pick)}${pick ? goalsPanel() : ''}</div>
  <div class="cf-bar"><button class="lnk">Ripristina media</button><button class="go ${pick ? '' : 'off'}">${pick ? 'Anteprima' : 'Scegli un bracket'}</button></div>`;

// ---- passo 2 ----
const crow = (c, sub, right) => `<div class="rwrap"><button class="crow">${c.art ? `<img class="rart" src="${esc(c.art)}" alt="">` : ''}
  <i class="edge" style="background:linear-gradient(180deg,#e2583e,#2f9e5a)"></i>
  <span class="mid"><span class="nm">${esc(front(c.name))}</span><span class="sub">${sub}</span></span>
  <span class="rt"><span class="mc">${mana(c.mana_cost)}</span>${right}</span></button></div>`;
const out = D.out[0];
const partners = out.combos.map((p) => p.find((n) => n !== front(out.name)));
const added = D.add;
const nAdd = added.reduce((n, a) => n + a.qty, 0), nOut = D.out.length + D.remove.length;
const fd = (k) => {
  const b = C.before[k] + (k === 'land' ? 0 : 0), a = C.after[k];
  const nowK = C.now[k];
  const max = Math.max(nowK, a, C.targets[k], 4) * 1.15;
  const lo = Math.min(nowK, a);
  return `<div class="fd"><span>${LABEL[k]}</span><span class="b"><i style="width:${(lo / max) * 100}%"></i>${a > nowK ? `<u style="left:${(nowK / max) * 100}%;width:${((a - nowK) / max) * 100}%"></u>` : ''}</span>
    <span class="n">${nowK === a ? nowK : `${nowK} → <b>${a}</b>`}</span></div>`;
};
const step2 = () => `${top('Anteprima', esc(deck.name) + ' · bracket 3', '2 di 2')}
  <div class="cf-body">
  <div class="spanel"><div class="res"><div class="big"><b>${D.after.app}</b><span>${NAMES[D.after.app]}</span></div>
    <div class="rtx"><b>Il mazzo rispetta il bracket 3</b><span>Esce ${nOut} carta, ne entra ${nAdd}: restano 100 carte. Oggi l'app lo dà bracket ${D.before.app} per le combo da 2 carte.</span>
    <span class="ck">${ICON.check}Combo controllate su Commander Spellbook</span></div></div></div>

  <div class="sec"><span class="st">Escono per il bracket</span><span class="sn">${D.out.length}</span><span class="sx">vanno in Forse</span></div>
  <div class="panel">${crow(out, `In <b>3 combo da 2 carte</b>, danni infiniti`, `<span class="ipct">${out.inc ?? '—'}%</span>`)}
    <div class="cmbs">${partners.map((p) => `<span class="cmb"><img src="${esc(art(p))}" alt="">con ${esc(p)}</span>`).join('')}</div></div>

  <div class="sec"><span class="st">Entrano</span><span class="sn">${nAdd}</span><span class="sx">Terre</span></div>
  <div class="igrid">${added.map((a) => `<div class="icard"><button class="iimg"><img src="${esc(a.img)}" alt=""></button>
    <div class="iinfo"><span class="inum"><b>${a.inc}%</b>${a.syn ? `<span class="${a.syn > 0 ? 'pos' : 'neg'}">${a.syn > 0 ? '+' : '−'}${Math.abs(a.syn)}</span>` : ''}</span></div></div>`).join('')}</div>

  <div class="spanel" style="margin-top:16px"><h4>Funzioni dopo</h4>${['land', 'rocks', 'ramp', 'draw', 'removal', 'tutor'].map(fd).join('')}</div>

  <div class="sec"><span class="st">Non entrano per il bracket</span><span class="sn">${D.blocked.length}</span></div>
  <div class="blk">${D.blocked.map((b) => `<div class="bk1"><img src="${esc(b.img)}" alt=""><span>${b.inc}% · mana veloce</span></div>`).join('')}</div>
  <p class="note">Le giocano molti mazzi Etali di bracket 3, ma sono Game Changer di mana veloce.</p>

  <div class="sec"><span class="st">Possibili scambi</span><span class="sn">${D.swaps.length}</span><span class="sx">solo suggerimenti</span></div>
  <div class="panel">${D.swaps.map((s) => `<div class="swp"><span class="k">${LABEL[s.key]}</span>
    <span class="c"><img src="${esc(s.outArt)}" alt=""><span>${esc(front(s.out))}<small>${s.outInc == null ? 'non su EDHREC' : s.outInc + '% dei mazzi'}</small></span></span>${ICON.arrow}
    <span class="c"><img src="${esc(s.inArt)}" alt=""><span>${esc(front(s.in))}<small>${s.inInc}% dei mazzi</small></span></span></div>`).join('')}</div>
  </div>
  <div class="cf-bar"><button class="bk">Obiettivi</button><button class="go">Applica (+${nAdd} −${nOut})</button></div>`;

const b = await chromium.launch();
const pg = await (await b.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 })).newPage();
await pg.goto('http://localhost:8080/index.html');
await pg.evaluate((d) => { localStorage.clear(); localStorage.setItem('cb.decks', JSON.stringify([d])); localStorage.setItem('cb.settings', JSON.stringify({ homeIntroDone: true })); }, deck);
await pg.reload(); await pg.waitForTimeout(600);
await pg.evaluate(() => { location.hash = '#/deck/etrab/list'; }); await pg.waitForTimeout(1500);
const tint = await pg.evaluate(() => document.querySelector('.deckpage').style.cssText);
async function shot(name, html, scroll = 0) {
  await pg.evaluate(({ html, css, tint, amb }) => {
    document.querySelector('.cf')?.remove();
    if (!document.querySelector('#cfcss')) { const s = document.createElement('style'); s.id = 'cfcss'; s.textContent = css; document.head.append(s); }
    const el = document.createElement('div'); el.className = 'cf'; el.style.cssText = tint;
    el.innerHTML = `<div class="cf-amb" style="background-image:url('${amb}')"></div>${html}`;
    document.body.append(el); document.body.style.overflow = 'hidden';
  }, { html, css, tint, amb: deck.commanders[0].art });
  await pg.waitForTimeout(1500);
  if (scroll) await pg.evaluate((y) => { document.querySelector('.cf').scrollTo(0, y); document.querySelector('.cf-top').classList.add('solid'); }, scroll);
  await pg.waitForTimeout(400);
  await pg.screenshot({ path: `${dir}${name}.png` });
}
await shot('0-scegli', step1(0));
await shot('1-obiettivi', step1(3));
await shot('2-obiettivi-giu', step1(3), 560);
await shot('3-anteprima', step2());
await shot('4-anteprima-giu', step2(), 760);
await b.close();
