// Bozzetto del riquadro Bracket in Controlli. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/bracket/mock.mjs
// Apre l'app vera coi mazzi del bozzetto della home (Krenko con bracket scelto 3, Etali senza bracket scelto).
// I dati (Game Changer, distruzione di terre, combo EDHREC, simulazione) stanno in dati.json, fatto con
// calibrazione/sim.mjs e le liste Scryfall is:gamechanger e otag:mass-land-denial.
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const data = JSON.parse(fs.readFileSync(dir + 'dati.json'));
const css = fs.readFileSync(dir + '../controlli/controlli.css', 'utf8') + fs.readFileSync(dir + 'bracket.css', 'utf8');
decks.find((d) => d.id === 'krenk').bracket = 3;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload(); await pg.waitForTimeout(1000);

async function rowsOf(DECK) {
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/deck`; }, DECK);
  await pg.waitForSelector('.rwrap', { timeout: 30000 });
  await pg.waitForTimeout(800);
  return pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.rwrap')]
    .map((w) => [w.querySelector('.crow').dataset.name, w.outerHTML.replace(/--d:\d+ms/, '')])));
}

async function shot(DECK, name) {
  const rows = await rowsOf(DECK);
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, DECK);
  await pg.waitForTimeout(900);
  await pg.addStyleTag({ content: css });
  await pg.evaluate(({ DECK, rows, D }) => {
    const deck = JSON.parse(localStorage.getItem('cb.decks')).find((d) => d.id === DECK);
    const all = [...deck.commanders, ...deck.cards];
    const byFront = (n) => all.find((c) => c.name.split(' // ')[0] === n);
    const I = {
      ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
      err: '<svg viewBox="0 0 24 24"><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>',
      info: '<svg viewBox="0 0 24 24"><path d="M12 10.5v6.5M12 7.2v.3"/></svg>',
      fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
      alert: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M12 8v5M12 16.2v.3"/></svg>',
      shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
    };
    const NAMES = ['', 'Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited'];
    const IT = ['', 'Mazzi a tema, per giocare senza pensare a vincere', 'Partite casual, come i mazzi precostruiti',
      'Mazzi potenziati: sinergie forti, pochi Game Changer', 'Mazzi potenti: combo libere, fino a 6 Game Changer', 'Nessuna restrizione: il livello cEDH'];
    // Categoria dei Game Changer (lista ufficiale, qui solo quelle dei mazzi del bozzetto)
    const GCCAT = { 'Chrome Mox': 'Mana veloce', 'Grim Monolith': 'Mana veloce', 'Mana Vault': 'Mana veloce', 'Mox Diamond': 'Mana veloce',
      'Ancient Tomb': 'Mana veloce', 'Gemstone Caverns': 'Mana veloce', 'Underworld Breach': 'Pezzo di combo', 'Worldly Tutor': 'Tutor',
      Gamble: 'Tutor', "Jeska's Will": 'Vantaggio di risorse' };
    const RES = [[/^Win the game|loses the game/, 'vinci la partita'], [/^Infinite damage/, 'danni infiniti'], [/^Lock$/, 'blocca gli avversari'],
      [/^Infinite creature tokens with haste/, 'pedine infinite con rapidità'], [/^Infinite creature tokens$/, 'pedine infinite'],
      [/^Infinite card draw$/, 'pescate infinite'], [/^Infinite red mana/, 'mana rosso infinito'], [/^Infinite colored mana that can only be spent to cast creature/, 'mana infinito per le creature'],
      [/^Infinite green mana/, 'mana verde infinito'], [/^Infinite colorless mana/, 'mana incolore infinito'], [/^Tap all creatures opponents control/, 'tappa le creature avversarie'],
      [/^Infinite draw triggers for all players|^Infinite looting for all players/, 'pescate infinite per tutti'], [/^Infinite magecraft/, 'magie copiate all\'infinito']];
    const resIt = (res) => {
      const out = [];
      for (const [re, t] of RES) if (res.some((r) => re.test(r)) && !out.includes(t)) out.push(t);
      const s = out.slice(0, 3).join(', ');
      return s ? s[0].toUpperCase() + s.slice(1) : res[0];
    };
    const d = D[DECK];
    const two = d.combos.filter((c) => c.cards.length === 2);
    const more = d.combos.filter((c) => c.cards.length > 2);
    const fast = d.gc.filter((n) => GCCAT[n] === 'Mana veloce');
    const pct = (x) => Math.round(x * 100);
    const t6 = pct(d.comboBy[6]);
    // bracket minimo per criterio
    const gcMin = !d.gc.length ? 1 : d.gc.length <= 3 && !fast.length ? 3 : d.gc.length <= 6 && fast.length <= 3 ? 4 : 5;
    const mins = { gc: gcMin, extra: d.extra.length > 1 ? 4 : 1, mld: d.mld.length ? 5 : 1, two: two.length ? 4 : 1, speed: t6 >= 25 ? 4 : 1 };
    const app = Math.max(...Object.values(mins));
    const mine = deck.bracket || 0;
    const allowed = (k) => !mine || mins[k] <= mine;

    // scala
    const cell = (n) => {
      const isApp = n === app || (app <= 2 && n <= 2);
      const cls = [isApp ? 'app' : '', n === mine ? 'mine' : ''].join(' ');
      const tags = (n === mine ? `<span class="bt">Scelto</span>` : '') + (isApp && n === app ? `<span class="bt${n === mine ? ' b2' : ''}">App</span>` : '');
      return `<div class="bcell ${cls}">${tags}<span class="bn">${n}</span><span class="bl">${NAMES[n]}</span></div>`;
    };
    const why = [];
    if (mins.mld === 5) why.push(`<b>${d.mld.join(', ')}</b> è distruzione di terre di massa, vietata fino al bracket 4`);
    if (mins.gc === 5) why.push(`<b>${d.gc.length} Game Changer</b>, ${fast.length} di mana veloce: nel 4 ne sono ammessi fino a 6, al massimo 3 di mana veloce`);
    const whySpeed = mins.speed === 4 ? `Anche <b>troppo veloce</b> per il bracket 3: combo pronta entro il turno 6 nel ${t6}% delle partite.` : '';
    const verdict = `<div class="bverd"><div class="bv1">Secondo l'app: <b>${app} · ${NAMES[app]}</b></div>
      <div class="bv2">${why.length ? `Per le regole: ${why.join('; ')}.` : 'Per le regole.'} ${whySpeed}</div>
      <div class="bv2">${IT[app]}.</div></div>`;
    const nBad = mine ? Object.keys(mins).filter((k) => !allowed(k)).length : 0;
    const mineRow = mine
      ? `<button class="bmine"><span class="ktx"><b>Bracket scelto: ${mine} · ${NAMES[mine]}</b><span>${nBad ? `${nBad === 1 ? 'una cosa' : `${nBad} cose`} da sistemare per restare nel ${mine}` : 'il mazzo lo rispetta'}</span></span>${I.fwd}</button>`
      : `<button class="bmine none"><span class="ktx"><b>Scegli il bracket del mazzo</b><span>quello in cui vuoi giocarlo: l'app ti dice cosa sistemare</span></span>${I.fwd}</button>`;

    const row = (n, sub) => {
      const r = rows[byFront(n)?.name] || '';
      return sub ? r.replace(/<span class="sub">[^<]*<\/span>/, `<span class="sub">${sub}</span>`) : r;
    };
    const pill = (k) => mins[k] > 1 ? `<span class="bmin">${mins[k] === 5 ? 'Bracket 5' : `Bracket ${mins[k]}+`}</span>` : '';
    const st = (k) => (mine ? (allowed(k) ? 'ok' : 'err') : mins[k] > 1 ? 'info' : 'ok');
    const ic = (s) => (s === 'ok' ? I.ok : s === 'err' ? I.err : I.info);
    const crit = (k, title, detail, extra = '') => { const s = st(k); return { s, html: `<div class="krule ${s}"><span class="kic">${ic(s)}</span>
      <div class="ktx"><b>${title}</b><span>${detail}</span></div>${pill(k)}</div>${extra}` }; };
    const combo = (c) => `<div class="bcombo ${c.cards.length === 2 ? 'two' : ''}"><span class="pcs">${c.cards.map((n) => `<img src="${byFront(n)?.art || ''}" alt="">`).join('')}</span>
      <span class="ctx"><b>${c.cards.join(' + ')}</b><span>${resIt(c.res)}</span></span></div>`;
    const lim = (n) => (n === 3 ? 'fino a 3, niente mana veloce' : n === 4 ? 'fino a 6' : n === 5 ? 'senza limiti' : 'nessuno');
    const list = [
      crit('mld', 'Distruzione di terre', d.mld.length ? `${d.mld.join(', ')} · vietata fino al bracket 4` : 'nessuna carta',
        d.mld.length ? `<div class="kcards">${d.mld.map((n) => row(n)).join('')}</div>` : ''),
      crit('two', 'Combo da 2 carte', two.length ? `${two.length === 1 ? 'una combo' : `${two.length} combo`} · vietate fino al bracket 3` : 'nessuna',
        two.length ? `<div class="bcombos">${two.slice(0, 3).map(combo).join('')}</div>${two.length > 3 ? `<div class="bmore">Altre ${two.length - 3} combo</div>` : ''}` : ''),
      crit('gc', 'Game Changer', d.gc.length ? `${d.gc.length}, di cui ${fast.length} di mana veloce${mine ? ` · nel ${mine}: ${lim(mine)}` : ''}` : `nessuno${mine ? ` · nel ${mine}: ${lim(mine)}` : ''}`,
        d.gc.length ? `<div class="kcards">${[...d.gc].sort((a, x) => GCCAT[a].localeCompare(GCCAT[x])).map((n) => row(n, `${GCCAT[n]} · Game Changer`)).join('')}</div>` : ''),
      crit('extra', 'Turni extra', d.extra.length ? d.extra.join(', ') : 'nessuna carta'),
    ];
    const ord = { err: 0, info: 1, ok: 2 };
    list.sort((a, x) => ord[a.s] - ord[x.s]);
    const info = `<div class="krule info"><span class="kic">${I.info}</span><div class="ktx"><b>Combo da 3 o più carte</b><span>${more.length ? `${more.length} nel mazzo · solo informazione, non cambiano il bracket` : 'nessuna'}</span></div></div>
      ${more.length ? `<div class="bcombos">${more.slice(0, 3).map(combo).join('')}</div>${more.length > 3 ? `<div class="bmore">Altre ${more.length - 3} combo</div>` : ''}` : ''}`;
    const sp = st('speed');
    const max = Math.max(...d.comboBy.slice(1), 0.5);
    const speed = `<div class="krule ${sp === 'ok' ? 'info' : sp}"><span class="kic">${sp === 'err' ? I.err : I.info}</span><div class="ktx"><b>Velocità stimata</b><span>combo pronta entro il turno indicato, su 4000 partite in solitario</span></div>${pill('speed')}</div>
      <div class="bspeed"><div class="bchart">${d.comboBy.slice(1).map((x, i) => `<i class="${i === 5 ? 'hl' : ''}" style="--h:${(x / max) * 100}%"></i>`).join('')}
        <span class="thr" style="--t:${(0.25 / max) * 78}px"><span>25%</span></span></div>
        <div class="bturns">${d.comboBy.slice(1).map((_, i) => `<span class="${i === 5 ? 'hl' : ''}">T${i + 1}</span>`).join('')}</div>
        <div class="bnote">Entro il turno 6 nel <b>${t6}%</b> delle partite${t6 >= 25 ? ': oltre il 25%, <b>troppo veloce per il bracket 3</b>' : ': sotto il 25%, va bene anche per il bracket 3'}.<br>
        Comandante in campo in media al <b>turno ${Math.round(d.cmdTurn)}</b>. Senza interazione degli avversari: stima un po' ottimista.</div></div>`;

    const panel = `<div class="spanel kbr">
      <div class="sp-h"><span class="st">Bracket</span><span class="r">regole Wizards, salvo accordi al tavolo</span></div>
      <div class="bscale">${[1, 2, 3, 4, 5].map(cell).join('')}</div>
      ${verdict}${mineRow}
      <div class="krules">${list.map((x) => x.html).join('')}${info}${speed}</div>
    </div>`;
    const hero = document.querySelector('.khero');
    if (nBad) {
      hero.classList.add('bad');
      hero.querySelector('.kbig').innerHTML = I.alert;
      hero.querySelector('.kt').textContent = `${nBad === 1 ? 'Un problema' : `${nBad} problemi`} da sistemare`;
      hero.querySelector('.ks').innerHTML = `Regole del formato rispettate · <b>${nBad}</b> fuori dal bracket ${mine}`;
    } else {
      hero.querySelector('.ks').innerHTML += ` · secondo l'app <b>bracket ${app}</b>`;
    }
    hero.insertAdjacentHTML('afterend', panel);
  }, { DECK, rows, D: data });

  await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900);
  const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
  const H = await pg.evaluate(() => document.querySelector('.kbr').getBoundingClientRect().bottom - document.querySelector('#tab').getBoundingClientRect().top);
  let n = 1;
  for (let dy = 0; dy < H - 150; dy += 700) {
    await pg.evaluate((v) => scrollTo(0, v), y + dy); await pg.waitForTimeout(500);
    await pg.screenshot({ path: `${dir}${name}-${n++}.png` });
  }
}

// Finestra per scegliere il bracket del mazzo.
async function picker(DECK, name) {
  await pg.evaluate((mine) => {
    const NAMES = ['', 'Exhibition', 'Battlecruiser', 'Clash', 'High-Power', 'Unlimited'];
    const IT = ['', 'Mazzi a tema, per giocare senza pensare a vincere', 'Partite casual, come i mazzi precostruiti',
      'Mazzi potenziati: sinergie forti, pochi Game Changer', 'Mazzi potenti: combo libere, fino a 6 Game Changer', 'Nessuna restrizione: il livello cEDH'];
    const RUL = ['', 'Niente Game Changer, combo da 2 carte e distruzione di terre', 'Stesse regole del bracket 1, cambia l\'intento',
      'Fino a 3 Game Changer, niente mana veloce né combo da 2 carte', 'Fino a 6 Game Changer (3 di mana veloce), niente distruzione di terre', 'Tutto ammesso'];
    const TURN = ['', 'si vince verso il turno 9', 'verso il turno 8', 'verso il turno 7', 'verso il turno 5', 'qualsiasi turno'];
    const app = 5;
    const sh = document.querySelector('#sheet');
    sh.querySelector('.sheet-body').innerHTML = `<div class="sheet-head"><strong class="vp-title">Bracket del mazzo</strong><button class="icon-btn" data-close aria-label="Chiudi"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p class="vp-note" style="margin-top:0">Quello in cui vuoi giocare il mazzo. Quello che lo supera diventa un problema da sistemare.</p>
      <div class="bpick">${[1, 2, 3, 4, 5].map((n) => `<button class="bopt ${n === mine ? 'sel' : ''}"><span class="bn">${n}</span>
        <span class="ktx"><b>${NAMES[n]}</b><span>${IT[n]}</span><em>${RUL[n]}</em></span>${n === app ? '<span class="tag">App</span>' : ''}</button>`).join('')}
        <button class="bopt"><span class="ktx"><b>Nessuno</b><span>solo il bracket secondo l'app, senza problemi da sistemare</span></span></button></div>`;
    const dp = getComputedStyle(document.querySelector('.deckpage'));
    sh.style.setProperty('--c1', dp.getPropertyValue('--c1')); sh.style.setProperty('--c2', dp.getPropertyValue('--c2'));
    sh.classList.add('open'); document.body.classList.add('noscroll');
  }, 3);
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: `${dir}${name}.png` });
  await pg.evaluate(() => { document.querySelector('#sheet').classList.remove('open'); document.body.classList.remove('noscroll'); });
}

// Scheda della carta con l'etichetta Game Changer.
async function cardSheet(DECK, card, cat, name) {
  await rowsOf(DECK);
  await pg.click(`.crow[data-name="${card}"]`);
  await pg.waitForSelector('.sc-tags', { timeout: 20000 });
  await pg.addStyleTag({ content: css });
  await pg.evaluate((cat) => {
    document.querySelector('.sc-tags').insertAdjacentHTML('beforeend',
      `<span class="sc-tag gc"><svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/></svg>Game Changer · ${cat}</span>`);
  }, cat);
  await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(1200);
  await pg.evaluate(() => { const el = document.querySelector('.sc-tags'); el.closest('.sheet-body').scrollTop = el.offsetTop - 330; });
  await pg.waitForTimeout(500);
  await pg.screenshot({ path: `${dir}${name}.png` });
}

await shot('krenk', '1-krenko');
await picker('krenk', '2-scelta');
await shot('etali', '3-etali');
await cardSheet('etali', 'Mana Vault', 'Mana veloce', '4-scheda');
await b.close();
