// Bozzetto della nuova scheda Controlli. Uso, dalla radice del repo:
//   python3 -m http.server 8123 &   poi   node bozzetti/controlli/mock.mjs
// Apre l'app vera coi mazzi del bozzetto della home. Krenko viene "rovinato" apposta
// (2 carte in meno, 2 carte blu, un Lightning Bolt doppio); Atraxa è a posto.
// Le righe delle carte sono quelle vere della scheda Mazzo; il contenuto di Controlli
// viene sostituito con il nuovo aspetto (controlli.css).
import { createRequire } from 'module';
import fs from 'fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const dir = new URL('.', import.meta.url).pathname;
const decks = JSON.parse(fs.readFileSync(dir + '../home/decks.json'));
const css = fs.readFileSync(dir + 'controlli.css', 'utf8');

// Krenko con i problemi.
const k = decks.find((d) => d.id === 'krenk');
const a = decks.find((d) => d.id === 'atrax');
k.cards = k.cards.filter((c) => !['Abrade', 'Massive Raid', 'Battle Hymn', 'Thrill of Possibility'].includes(c.name));
k.cards.push({ ...a.cards.find((c) => c.name === 'Counterspell'), qty: 1 }, { ...a.cards.find((c) => c.name === 'Rhystic Study'), qty: 1 });
k.cards.find((c) => c.name === 'Lightning Bolt').qty = 2;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8123/index.html');
await pg.evaluate((d) => localStorage.setItem('cb.decks', JSON.stringify(d)), decks);
await pg.reload(); await pg.waitForTimeout(1000);

async function shot(DECK, names) {
  // Prima la scheda Mazzo, per prendere le righe vere delle carte coinvolte.
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/deck`; }, DECK);
  await pg.waitForSelector('.rwrap', { timeout: 30000 });
  await pg.waitForTimeout(800);
  const rows = await pg.evaluate(() => Object.fromEntries([...document.querySelectorAll('.rwrap')]
    .map((w) => [w.querySelector('.crow').dataset.name, w.outerHTML.replace(/--d:\d+ms/, '')])));
  await pg.evaluate((id) => { location.hash = `#/deck/${id}/checks`; }, DECK);
  await pg.waitForTimeout(900);
  await pg.addStyleTag({ content: css });

  await pg.evaluate(async ({ DECK, rows }) => {
    const R = await import('/js/rules.js');
    const deck = JSON.parse(localStorage.getItem('cb.decks')).find((d) => d.id === DECK);
    const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
    const I = {
      ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
      err: '<svg viewBox="0 0 24 24"><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>',
      warn: '<svg viewBox="0 0 24 24"><path d="M12 6.5v7M12 17.2v.3"/></svg>',
      fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
      shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
      alert: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M12 8v5M12 16.2v.3"/></svg>',
      wand: '<svg viewBox="0 0 24 24"><path d="M5 19L15 9M14 5v2M19 10h-2M17.5 6.5l-1.4 1.4"/></svg>',
      bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
      refresh: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5"/></svg>',
    };
    const catsOf = (c) => (Array.isArray(c.catsManual) ? c.catsManual : R.functionsOf(c));
    const cmd = deck.commanders;
    const total = R.deckCount(deck);
    const s = R.stats(deck);
    const id = new Set(R.deckIdentity(deck));
    const off = deck.cards.filter((c) => (c.color_identity || []).some((x) => !id.has(x)));
    const illegal = [...cmd, ...deck.cards].filter((c) => c.legal !== 'legal');
    const dupes = deck.cards.filter((c) => c.qty > 1 && !/Basic|Relentless|Persistent/.test(c.type_line + c.name));
    const row = (c) => rows[c.name] || '';
    const btn = (ic, t) => `<button class="kfix">${I[ic]}<span>${t}</span></button>`;

    // Regole del formato: una voce per regola.
    const rules = [
      { ok: cmd.length > 0, t: 'Comandante', d: cmd.map((c) => c.name).join(' e ') },
      total === 100
        ? { ok: true, t: '100 carte', d: 'comandante incluso' }
        : { ok: false, t: `${total} carte su 100`, d: total < 100 ? `ne mancano ${100 - total}` : `${total - 100} di troppo`,
          fix: btn('wand', 'Completa su misura') },
      off.length
        ? { ok: false, t: 'Identità di colore', d: `${off.length} ${off.length === 1 ? 'carta fuori' : 'carte fuori'} dai colori di ${cmd[0].name.split(',')[0]}`,
          cards: off, fix: btn('bookmark', off.length === 1 ? 'Sposta in Forse' : `Sposta tutte in Forse`) }
        : { ok: true, t: 'Identità di colore', d: 'tutte le carte nei colori del comandante' },
      illegal.length
        ? { ok: false, t: 'Carte bandite', d: `${illegal.length} non legali in Commander`, cards: illegal }
        : { ok: true, t: 'Nessuna carta bandita', d: 'tutte legali in Commander' },
      dupes.length
        ? { ok: false, t: 'Singleton', d: `${dupes.length === 1 ? 'una carta' : `${dupes.length} carte`} in più copie`, cards: dupes }
        : { ok: true, t: 'Singleton', d: 'una copia per carta, terre base a parte' },
    ];
    const errs = rules.filter((r) => !r.ok);

    // Consigli: terre, colori, funzioni.
    const LAB = { land: 'Terre', rocks: 'Rocce', ramp: 'Ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe' };
    const state = R.deckState(deck, catsOf);
    const low = state.filter((x) => x.st === 'low' && x.key !== 'land').map((x) => LAB[x.key]);
    const tips = [];
    if (s.lands < 33) tips.push({ t: `Solo ${s.lands} terre`, d: 'di solito se ne giocano 35–38' });
    R.manaBase(deck).filter((m) => m.short).forEach((m) => tips.push({ t: `${R.COLOR_NAMES[m.color]}: poche terre`, d: `${Math.round(m.pipShare * 100)}% dei simboli, ${m.landSources} terre che lo producono` }));
    const warns = tips.length + (low.length ? 1 : 0) + (s.missingPrices ? 1 : 0);

    const okN = rules.length - errs.length;
    const hero = errs.length
      ? `<div class="spanel khero bad"><span class="kbig">${I.alert}</span><div><div class="kt">${errs.length === 1 ? 'Un problema' : `${errs.length} problemi`} da sistemare</div>
          <div class="ks"><b>${okN}</b> regole rispettate${warns ? ` · <b>${warns}</b> ${warns === 1 ? 'consiglio' : 'consigli'}` : ''}</div></div></div>`
      : `<div class="spanel khero good"><span class="kbig">${I.shield}</span><div><div class="kt">Pronto da giocare</div>
          <div class="ks">Tutte le <b>${rules.length}</b> regole rispettate${warns ? ` · <b>${warns}</b> ${warns === 1 ? 'consiglio' : 'consigli'}` : ''}</div></div></div>`;

    const rule = (r) => `<div class="krule ${r.ok ? 'ok' : 'err'}">
        <span class="kic">${r.ok ? I.ok : I.err}</span>
        <div class="ktx"><b>${esc(r.t)}</b><span>${esc(r.d)}</span></div>
      </div>${r.cards ? `<div class="kcards">${r.cards.map(row).join('')}</div>` : ''}${r.fix ? `<div class="kfixes">${r.fix}</div>` : ''}`;
    const regole = `<div class="spanel">
      <div class="sp-h"><span class="st">Regole del formato</span><span class="r"><b>${okN} su ${rules.length}</b> rispettate</span></div>
      <div class="krules">${[...errs, ...rules.filter((r) => r.ok)].map(rule).join('')}</div>
    </div>`;

    const consigli = warns ? `<div class="spanel">
      <div class="sp-h"><span class="st">Consigli</span><span class="r">non obbligatori</span></div>
      <div class="krules">${tips.map((x) => `<div class="krule warn"><span class="kic">${I.warn}</span><div class="ktx"><b>${esc(x.t)}</b><span>${esc(x.d)}</span></div></div>`).join('')}
      ${s.missingPrices ? `<div class="krule warn"><span class="kic">${I.warn}</span><div class="ktx"><b>${s.missingPrices} ${s.missingPrices === 1 ? 'carta' : 'carte'} senza prezzo</b><span>Cardmarket non le ha, non contano nel valore</span></div></div>` : ''}</div>
      ${low.length ? `<button class="fmore"><span>Da rinforzare: <b>${low.join(', ')}</b></span>${I.fwd}</button>` : ''}
    </div>` : '';

    document.querySelector('#tab').innerHTML = `<div class="kchecks">${hero}${regole}${consigli}</div>`;
  }, { DECK, rows });

  await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(900);
  const y = await pg.evaluate(() => document.querySelector('#tab').getBoundingClientRect().top + scrollY - 120);
  const H = await pg.evaluate(() => document.querySelector('#tab').scrollHeight);
  let n = 1;
  for (let dy = 0; dy < H - 100; dy += 700) {
    await pg.evaluate((v) => scrollTo(0, v), y + dy); await pg.waitForTimeout(500);
    await pg.screenshot({ path: `${dir}${names}-${n++}.png` });
  }
}

await shot('krenk', '1-krenko');
await shot('atrax', '2-atraxa');
await b.close();
