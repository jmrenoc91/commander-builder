// Interfaccia: lista mazzi, editor, ricerca, scheda carta.
import { CONFIG } from './config.js';
import * as api from './api.js';
import * as store from './store.js';
import {
  validate, stats, deckIdentity, deckCount, mainType, maxCopies, canBeCommander, pairAllowed,
  isBasic, cardPrice, TYPE_ORDER, TYPE_NAMES, COLORS, COLOR_NAMES,
} from './rules.js';
import { parseList, exportList } from './deckio.js';

const $ = (sel, el = document) => el.querySelector(sel);
const app = $('#app');

// ---------- helper ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtEur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const euro = (v) => (v == null || v === '' ? '—' : fmtEur.format(+v));

const sym = (tok, cls = 'sym') => `<img class="${cls}" src="${api.symbolUrl(tok)}" alt="${esc(tok)}">`;
const manaHtml = (cost) => esc(cost || '').replace(/\{[^}]+\}/g, (t) => sym(t));
const textHtml = (text) => esc(text || '').replace(/\{[^}]+\}/g, (t) => sym(t)).replace(/\n/g, '<br>');
const identityHtml = (ids) => (ids.length ? ids : ['C']).map((c) => sym(`{${c}}`)).join('');

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), CONFIG.TOAST_MS);
}

// ---------- bottom sheet (si chiude anche col tasto indietro del telefono) ----------
const sheetEl = $('#sheet');
let sheetOpen = false;

// keepScroll: ridisegna il contenuto senza tornare in cima (es. cambio quantità).
function openSheet(html, keepScroll = false) {
  const body = $('.sheet-body', sheetEl);
  const y = body.scrollTop;
  body.innerHTML = html;
  body.scrollTop = keepScroll && sheetOpen ? y : 0;
  if (!sheetOpen) {
    sheetOpen = true;
    sheetEl.classList.add('open');
    document.body.classList.add('noscroll');
    history.pushState({ sheet: true }, '');
  }
  return $('.sheet-body', sheetEl);
}

function hideSheet() {
  sheetOpen = false;
  sheetEl.classList.remove('open');
  document.body.classList.remove('noscroll');
}

function closeSheet() {
  if (!sheetOpen) return;
  hideSheet();
  history.back();
}

window.addEventListener('popstate', () => { if (sheetOpen) hideSheet(); });
sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl || e.target.closest('[data-close]')) closeSheet(); });

// ---------- finestre di dialogo ----------
const dlg = $('#dialog');

function dialog({ title, body = '', input = null, textarea = null, ok = 'OK', cancel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    dlg.innerHTML = `
      <form method="dialog">
        <h3>${esc(title)}</h3>
        ${body ? `<p>${body}</p>` : ''}
        ${input !== null ? `<input name="v" value="${esc(input)}" autocomplete="off">` : ''}
        ${textarea !== null ? `<textarea name="v" rows="10" placeholder="${esc(textarea)}"></textarea>` : ''}
        <div class="row end">
          ${cancel ? `<button type="button" data-cancel class="btn ghost">${esc(cancel)}</button>` : ''}
          <button value="ok" class="btn ${danger ? 'danger' : 'primary'}">${esc(ok)}</button>
        </div>
      </form>`;
    const field = $('[name=v]', dlg);
    const c = $('[data-cancel]', dlg);
    if (c) c.onclick = () => dlg.close('cancel');
    dlg.returnValue = '';
    dlg.onclose = () => {
      const okd = dlg.returnValue === 'ok';
      resolve(field ? (okd ? field.value : null) : okd);
    };
    dlg.showModal();
    if (field) field.focus();
  });
}

// ---------- routing ----------
const searchState = new Map();

function route() {
  if (sheetOpen) hideSheet();
  const m = location.hash.match(/^#\/deck\/([\w]+)(?:\/(\w+))?/);
  if (m) {
    const deck = store.getDeck(m[1]);
    if (!deck) { location.hash = '#/'; return; }
    renderDeck(deck, m[2] || 'list');
    return;
  }
  if (location.hash.startsWith('#/search')) { renderGlobalSearch(); return; }
  renderHome();
}
window.addEventListener('hashchange', route);

// ---------- home ----------
function renderHome() {
  const decks = store.getDecks();
  app.innerHTML = `
    <header class="top">
      <h1>Commander Builder</h1>
      <a class="icon-btn" href="#/search" aria-label="Cerca carte">🔍</a>
    </header>
    <main class="pad">
      <div class="row gap">
        <button class="btn primary grow" id="new">+ Nuovo mazzo</button>
        <button class="btn grow" id="import">Importa lista</button>
      </div>
      ${decks.length ? '' : '<p class="empty">Nessun mazzo. Creane uno o importa una lista da Moxfield/Archidekt.</p>'}
      <div class="decks">
        ${decks.map((d) => {
          const v = stats(d).value;
          const art = d.commanders[0]?.art;
          return `<a class="deck-tile" href="#/deck/${d.id}">
            <div class="art" ${art ? `style="background-image:url('${esc(art)}')"` : ''}></div>
            <div class="info">
              <strong>${esc(d.name)}</strong>
              <span class="muted">${esc(d.commanders.map((c) => c.name).join(' + ') || 'Senza comandante')}</span>
              <span class="row gap-s">${identityHtml(deckIdentity(d))}<span class="muted">${deckCount(d)}/${CONFIG.DECK_SIZE} · ${euro(v)}</span></span>
            </div>
          </a>`;
        }).join('')}
      </div>
    </main>`;

  $('#new').onclick = async () => {
    const name = await dialog({ title: 'Nuovo mazzo', input: '', ok: 'Crea' });
    if (name === null) return;
    const d = store.createDeck(name.trim());
    location.hash = `#/deck/${d.id}/search`;
  };
  $('#import').onclick = importFlow;
}

// ---------- import ----------
async function resolveEntries(entries) {
  const ids = entries.map((e) => (e.set && e.cn ? { set: e.set, collector_number: e.cn } : { name: e.name }));
  const { found } = await api.collection(ids);
  const bySetCn = new Map(found.map((c) => [`${c.set}|${c.cn}`.toLowerCase(), c]));
  const byName = new Map();
  found.forEach((c) => {
    byName.set(c.name.toLowerCase(), c);
    byName.set(c.name.split(' // ')[0].toLowerCase(), c);
  });
  const ok = [];
  const missing = [];
  for (const e of entries) {
    let card = (e.set && e.cn && bySetCn.get(`${e.set}|${e.cn}`.toLowerCase())) || byName.get(e.name.toLowerCase());
    if (!card) {
      try { card = await api.named(e.name, true); } catch { card = null; }
    }
    if (card) ok.push({ entry: e, card });
    else missing.push(e.name);
  }
  return { ok, missing };
}

async function importFlow() {
  const text = await dialog({
    title: 'Importa lista',
    body: 'Incolla la lista (es. "1 Sol Ring"). Il comandante va sotto una riga "Commander" o segnato con *CMDR*.',
    textarea: 'Commander\n1 Atraxa, Praetors\' Voice\n\nDeck\n1 Sol Ring\n...',
    ok: 'Importa',
  });
  if (!text || !text.trim()) return;
  const parsed = parseList(text);
  if (!parsed.cards.length && !parsed.commanders.length) { toast('Nessuna carta riconosciuta'); return; }
  const name = await dialog({ title: 'Nome del mazzo', input: parsed.commanders[0]?.name || 'Mazzo importato', ok: 'Avanti' });
  if (name === null) return;

  toast('Importazione in corso…');
  try {
    const cmd = await resolveEntries(parsed.commanders);
    const main = await resolveEntries(parsed.cards);
    const deck = store.createDeck(name.trim());
    deck.commanders = cmd.ok.map((r) => r.card).slice(0, 2);
    main.ok.forEach(({ entry, card }) => {
      const ex = deck.cards.find((c) => c.name === card.name);
      if (ex) ex.qty += entry.qty;
      else deck.cards.push({ ...card, qty: entry.qty, foil: false });
    });
    deck.pricesAt = Date.now();
    store.touch(deck);
    const missing = [...cmd.missing, ...main.missing];
    location.hash = `#/deck/${deck.id}/list`;
    if (missing.length) {
      dialog({ title: `${missing.length} carte non trovate`, body: esc(missing.join(', ')), cancel: null });
    } else toast(`Importate ${deckCount(deck)} carte`);
  } catch (e) {
    toast(`Errore: ${e.message}`);
  }
}

// ---------- mazzo ----------
const TABS = [
  ['list', 'Mazzo'],
  ['search', 'Cerca'],
  ['stats', 'Statistiche'],
  ['checks', 'Controlli'],
];

function renderDeck(deck, tab) {
  const errors = validate(deck).filter((c) => c.level === 'error').length;
  const s = stats(deck);
  const arts = deck.commanders.map((c) => c.art).filter(Boolean);
  app.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/" aria-label="Indietro">←</a>
      <h1 class="grow ellipsis" id="deck-name">${esc(deck.name)}</h1>
      <button class="icon-btn" id="menu" aria-label="Menu">⋯</button>
    </header>
    <section class="banner ${arts.length > 1 ? 'two' : ''}">
      ${arts.map((a) => `<div class="banner-art" style="background-image:url('${esc(a)}')"></div>`).join('')}
      <div class="banner-info">
        <div class="row gap-s">${identityHtml(deckIdentity(deck))}</div>
        <div class="big">${deckCount(deck)}<span class="muted">/${CONFIG.DECK_SIZE}</span></div>
        <div>${euro(s.value)}</div>
      </div>
    </section>
    <nav class="tabs">
      ${TABS.map(([k, label]) => `<a href="#/deck/${deck.id}/${k}" class="${k === tab ? 'active' : ''}">${label}${k === 'checks' && errors ? ` <span class="badge">${errors}</span>` : ''}</a>`).join('')}
    </nav>
    <main id="tab" class="pad"></main>`;

  $('#menu').onclick = () => deckMenu(deck);
  $('#deck-name').onclick = () => renameDeck(deck);

  const el = $('#tab');
  if (tab === 'search') renderSearch(el, deck);
  else if (tab === 'stats') renderStats(el, deck);
  else if (tab === 'checks') renderChecks(el, deck);
  else renderList(el, deck);

  maybeRefreshPrices(deck);
}

// Ridisegna il mazzo mantenendo la posizione di scorrimento.
function refreshDeck(deck) {
  const y = window.scrollY;
  const m = location.hash.match(/^#\/deck\/[\w]+\/?(\w+)?/);
  renderDeck(deck, m?.[1] || 'list');
  window.scrollTo(0, y);
}

async function renameDeck(deck) {
  const name = await dialog({ title: 'Rinomina mazzo', input: deck.name, ok: 'Salva' });
  if (name === null || !name.trim()) return;
  deck.name = name.trim();
  store.touch(deck);
  refreshDeck(deck);
}

function deckMenu(deck) {
  const body = openSheet(`
    <div class="sheet-head"><strong>${esc(deck.name)}</strong><button class="icon-btn" data-close>✕</button></div>
    <div class="menu">
      <button data-a="rename">Rinomina</button>
      <button data-a="export">Esporta lista</button>
      <button data-a="prices">Aggiorna prezzi</button>
      <button data-a="delete" class="danger-text">Elimina mazzo</button>
    </div>`);
  body.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'rename') { closeSheet(); renameDeck(deck); }
    if (a === 'export') exportSheet(deck);
    if (a === 'prices') { closeSheet(); refreshPrices(deck, true); }
    if (a === 'delete') {
      closeSheet();
      const ok = await dialog({ title: 'Eliminare il mazzo?', body: esc(deck.name), ok: 'Elimina', danger: true });
      if (ok) { store.deleteDeck(deck.id); location.hash = '#/'; }
    }
  };
}

function exportSheet(deck) {
  const body = openSheet(`
    <div class="sheet-head"><strong>Esporta lista</strong><button class="icon-btn" data-close>✕</button></div>
    <label class="check"><input type="checkbox" id="withset" checked> Includi set e numero (stampa esatta)</label>
    <textarea id="exp" rows="14" readonly></textarea>
    <button class="btn primary full" id="copy">Copia</button>`);
  const fill = () => { $('#exp', body).value = exportList(deck, { withSet: $('#withset', body).checked }); };
  fill();
  $('#withset', body).onchange = fill;
  $('#copy', body).onclick = async () => {
    try { await navigator.clipboard.writeText($('#exp', body).value); toast('Lista copiata'); } catch {
      $('#exp', body).select(); toast('Seleziona e copia a mano');
    }
  };
}

let refreshing = false;
function maybeRefreshPrices(deck) {
  const age = (Date.now() - (deck.pricesAt || 0)) / 3600000;
  if (age >= CONFIG.PRICE_REFRESH_HOURS && deckCount(deck) > 0) refreshPrices(deck, false);
}

async function refreshPrices(deck, verbose) {
  if (refreshing) return;
  refreshing = true;
  if (verbose) toast('Aggiorno i prezzi…');
  try {
    const all = [...deck.commanders, ...deck.cards];
    const { found } = await api.collection(all.map((c) => ({ id: c.id })));
    const byId = new Map(found.map((c) => [c.id, c]));
    all.forEach((c) => {
      const f = byId.get(c.id);
      if (f) Object.assign(c, { eur: f.eur, eur_foil: f.eur_foil, legal: f.legal, cardmarket: f.cardmarket });
    });
    deck.pricesAt = Date.now();
    store.touch(deck);
    if (location.hash.includes(deck.id)) refreshDeck(deck);
    if (verbose) toast('Prezzi aggiornati');
  } catch (e) {
    if (verbose) toast(`Errore: ${e.message}`);
  } finally {
    refreshing = false;
  }
}

// ---------- modifica del mazzo ----------
function addCard(deck, card) {
  if (deck.commanders.some((c) => c.name === card.name)) { toast('È già il tuo comandante'); return false; }
  const ex = deck.cards.find((c) => c.name === card.name);
  if (ex) {
    if (ex.qty >= maxCopies(card)) { toast('Già nel mazzo (singleton)'); return false; }
    ex.qty += 1;
  } else deck.cards.push({ ...card, qty: 1, foil: false });
  store.touch(deck);
  toast(`Aggiunta: ${card.name}`);
  return true;
}

function changeQty(deck, name, delta) {
  const ex = deck.cards.find((c) => c.name === name);
  if (!ex) return;
  ex.qty += delta;
  if (ex.qty > maxCopies(ex)) { ex.qty = maxCopies(ex); toast('Singleton: una sola copia'); }
  if (ex.qty <= 0) deck.cards = deck.cards.filter((c) => c !== ex);
  store.touch(deck);
}

async function setCommander(deck, card) {
  const cur = deck.commanders;
  if (cur.some((c) => c.name === card.name)) return;
  if (cur.length === 1 && pairAllowed(cur[0], card)) {
    cur.push(card);
  } else if (cur.length) {
    const ok = await dialog({
      title: 'Sostituire il comandante?',
      body: `${esc(cur.map((c) => c.name).join(' + '))} → ${esc(card.name)}`,
      ok: 'Sostituisci',
    });
    if (!ok) return;
    deck.commanders = [card];
  } else deck.commanders = [card];
  deck.cards = deck.cards.filter((c) => c.name !== card.name);
  const st = searchState.get(deck.id);
  if (st) { st.filters.cmdOnly = false; st.filters.identity = true; st.cards = []; st.ran = null; }
  store.touch(deck);
  toast(`Comandante: ${card.name}`);
}

function removeCommander(deck, name) {
  deck.commanders = deck.commanders.filter((c) => c.name !== name);
  store.touch(deck);
}

// ---------- scheda Mazzo ----------
function renderList(el, deck) {
  const view = store.getSetting('view');
  const groups = {};
  deck.cards.forEach((c) => { (groups[mainType(c)] ||= []).push(c); });
  const order = [...TYPE_ORDER.filter((t) => t !== 'Land'), 'Other', 'Land'];

  const row = (c, isCmd) => view === 'grid'
    ? `<button class="grid-card" data-name="${esc(c.name)}" data-cmd="${isCmd ? 1 : ''}">
        <img loading="lazy" src="${esc(c.img_small || c.img)}" alt="${esc(c.name)}">
        ${!isCmd && c.qty > 1 ? `<span class="qty-badge">${c.qty}</span>` : ''}
        <span class="price-tag">${euro(cardPrice(c) || null)}</span>
      </button>`
    : `<button class="card-row" data-name="${esc(c.name)}" data-cmd="${isCmd ? 1 : ''}">
        <span class="qty">${isCmd ? '★' : c.qty}</span>
        <span class="name ellipsis">${esc(c.name)}${c.foil ? ' <span class="foil">F</span>' : ''}</span>
        <span class="cost">${manaHtml(c.mana_cost)}</span>
        <span class="price">${euro(cardPrice(c) || null)}</span>
      </button>`;

  const section = (title, list, isCmd) => {
    const n = isCmd ? list.length : list.reduce((a, c) => a + c.qty, 0);
    return `<h3 class="group">${title} <span class="muted">${n}</span></h3>
      <div class="${view === 'grid' ? 'grid' : 'rows'}">${list.map((c) => row(c, isCmd)).join('')}</div>`;
  };

  el.innerHTML = `
    <div class="row space">
      <span class="muted">${deck.cards.length ? '' : 'Mazzo vuoto'}</span>
      <div class="seg">
        <button data-view="list" class="${view !== 'grid' ? 'active' : ''}">Lista</button>
        <button data-view="grid" class="${view === 'grid' ? 'active' : ''}">Immagini</button>
      </div>
    </div>
    ${deck.commanders.length ? section(deck.commanders.length > 1 ? 'Comandanti' : 'Comandante', deck.commanders, true)
      : `<p class="empty">Nessun comandante. <a href="#/deck/${deck.id}/search">Cercane uno</a>.</p>`}
    ${order.filter((t) => groups[t]).map((t) => section(TYPE_NAMES[t], groups[t].sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name)), false)).join('')}`;

  el.onclick = (e) => {
    const v = e.target.closest('[data-view]')?.dataset.view;
    if (v) { store.setSetting('view', v); refreshDeck(deck); return; }
    const b = e.target.closest('[data-name]');
    if (!b) return;
    const list = b.dataset.cmd ? deck.commanders : deck.cards;
    const card = list.find((c) => c.name === b.dataset.name);
    if (card) openCard(card, { deck });
  };
}

// ---------- ricerca ----------
function getSearchState(key, deck) {
  if (!searchState.has(key)) {
    searchState.set(key, {
      q: '', cards: [], page: 1, hasMore: false, total: 0, loading: false, error: null, ran: null,
      filters: { cmdOnly: !!deck && deck.commanders.length === 0, identity: true, legal: true },
    });
  }
  return searchState.get(key);
}

function buildQuery(st, deck) {
  const parts = [st.q.trim()];
  if (deck && st.filters.cmdOnly) parts.push('is:commander');
  if (deck && st.filters.identity && deck.commanders.length) parts.push(`id<=${deckIdentity(deck).join('').toLowerCase() || 'c'}`);
  if (st.filters.legal) parts.push('legal:commander');
  return parts.filter(Boolean).join(' ');
}

const canRun = (st, deck) => !!st.q.trim() || (deck && (st.filters.cmdOnly || deck.commanders.length > 0));

function renderSearch(el, deck) {
  const key = deck ? deck.id : 'global';
  const st = getSearchState(key, deck);
  const chips = [
    ...(deck ? [['cmdOnly', 'Solo comandanti']] : []),
    ...(deck && deck.commanders.length ? [['identity', 'Colori del comandante']] : []),
    ['legal', 'Legali in Commander'],
  ];

  el.innerHTML = `
    <div class="search-box">
      <input id="q" type="search" placeholder="Nome carta o sintassi Scryfall (es. t:dragon o:draw)" value="${esc(st.q)}" autocomplete="off" enterkeyhint="search">
    </div>
    <div class="chips">
      ${chips.map(([k, label]) => `<button class="chip ${st.filters[k] ? 'on' : ''}" data-f="${k}">${label}</button>`).join('')}
    </div>
    <div id="results"></div>`;

  const results = $('#results', el);
  const draw = () => {
    if (st.error) { results.innerHTML = `<p class="empty">${esc(st.error)}</p>`; return; }
    if (!st.cards.length) {
      results.innerHTML = st.loading ? '<p class="empty">Cerco…</p>'
        : st.ran ? '<p class="empty">Nessun risultato.</p>'
        : `<p class="empty">${deck && deck.commanders.length ? '' : 'Scrivi il nome di una carta.'}</p>`;
      return;
    }
    results.innerHTML = `
      <p class="muted small">${st.total} risultati${deck && st.q.trim() === '' ? ' · ordinati per popolarità su EDHREC' : ''}</p>
      <div class="grid">
        ${st.cards.map((c, i) => `
          <div class="grid-card">
            <button class="img-btn" data-i="${i}"><img loading="lazy" src="${esc(c.img_small || c.img)}" alt="${esc(c.name)}"></button>
            <span class="price-tag">${euro(c.eur)}</span>
            ${deck ? `<button class="add-btn" data-add="${i}" aria-label="Aggiungi">+</button>` : ''}
          </div>`).join('')}
      </div>
      ${st.hasMore ? `<button class="btn full" id="more" ${st.loading ? 'disabled' : ''}>${st.loading ? 'Carico…' : 'Carica altri'}</button>` : ''}`;
  };

  let token = 0;
  const run = async (append = false) => {
    if (!canRun(st, deck)) { st.cards = []; st.ran = null; draw(); return; }
    const query = buildQuery(st, deck);
    const my = ++token;
    st.loading = true; st.error = null;
    if (!append) { st.page = 1; st.cards = []; }
    draw();
    try {
      const r = await api.search(query, { page: st.page });
      if (my !== token) return;
      st.cards = append ? [...st.cards, ...r.cards] : r.cards;
      st.total = r.total; st.hasMore = r.hasMore; st.ran = query;
    } catch (e) {
      if (my !== token) return;
      st.error = e.message;
    }
    st.loading = false;
    draw();
  };

  const input = $('#q', el);
  let timer;
  input.oninput = () => {
    st.q = input.value;
    clearTimeout(timer);
    timer = setTimeout(() => run(), CONFIG.SEARCH_DEBOUNCE_MS);
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(timer); input.blur(); run(); } };

  el.onclick = async (e) => {
    const f = e.target.closest('[data-f]')?.dataset.f;
    if (f) {
      st.filters[f] = !st.filters[f];
      e.target.closest('[data-f]').classList.toggle('on', st.filters[f]);
      run();
      return;
    }
    if (e.target.closest('#more')) { st.page += 1; run(true); return; }
    const add = e.target.closest('[data-add]');
    if (add) {
      const card = st.cards[+add.dataset.add];
      if (deck.commanders.length === 0 && canBeCommander(card)) {
        await setCommander(deck, card);
        refreshDeck(deck);
      } else if (addCard(deck, card)) updateDeckHeader(deck);
      return;
    }
    const i = e.target.closest('[data-i]')?.dataset.i;
    if (i != null) openCard(st.cards[+i], { deck, fromSearch: true });
  };

  const query = canRun(st, deck) ? buildQuery(st, deck) : null;
  if (query && (st.ran !== query || !st.cards.length)) run();
  else draw();
}

// Aggiorna solo i numeri in alto, senza ridisegnare la ricerca.
function updateDeckHeader(deck) {
  const big = $('.banner .big');
  if (big) big.innerHTML = `${deckCount(deck)}<span class="muted">/${CONFIG.DECK_SIZE}</span>`;
  const val = $('.banner-info > div:last-child');
  if (val) val.textContent = euro(stats(deck).value);
}

function renderGlobalSearch() {
  app.innerHTML = `
    <header class="top">
      <a class="icon-btn" href="#/" aria-label="Indietro">←</a>
      <h1 class="grow">Cerca carte</h1>
    </header>
    <main id="tab" class="pad"></main>`;
  renderSearch($('#tab'), null);
}

// ---------- scheda carta ----------
function openCard(card, ctx = {}) {
  const { deck } = ctx;
  const s = { shown: card, face: 0, prints: null, it: undefined, itLoading: false };

  const inDeck = () => deck?.cards.find((c) => c.name === card.name);
  const isCmd = () => deck?.commanders.some((c) => c.name === card.name);
  const lang = () => store.getSetting('lang');

  const loadItalian = async () => {
    const cached = store.getItalian(card.oracle_id);
    if (cached !== undefined) { s.it = cached; return; }
    s.itLoading = true; render();
    try {
      const it = await api.italian(card.oracle_id);
      store.setItalian(card.oracle_id, it);
      s.it = it;
    } catch { s.it = undefined; toast('Traduzione non disponibile ora'); }
    s.itLoading = false;
  };

  let firstRender = true;
  const render = () => {
    const keep = !firstRender;
    firstRender = false;
    const sh = s.shown;
    const useIt = lang() === 'it' && s.it;
    const name = useIt ? s.it.printed_name || sh.name : sh.name;
    const type = useIt ? s.it.printed_type_line || sh.type_line : sh.type_line;
    const text = useIt ? s.it.printed_text || sh.oracle_text : sh.oracle_text;
    const img = useIt && s.it.image_ok ? (s.face && s.it.img_back) || s.it.img : (s.face && sh.img_back) || sh.img;
    const entry = inDeck();
    const legal = sh.legal === 'legal';

    let actions = '';
    if (deck) {
      if (isCmd()) {
        actions = `<button class="btn full" data-a="uncmd">Togli dai comandanti</button>`;
      } else if (entry) {
        actions = `
          <div class="row gap">
            <div class="stepper">
              <button data-a="minus">−</button><span>${entry.qty}</span><button data-a="plus" ${entry.qty >= maxCopies(entry) ? 'disabled' : ''}>+</button>
            </div>
            <label class="check grow"><input type="checkbox" data-a="foil" ${entry.foil ? 'checked' : ''}> Foil</label>
          </div>
          ${canBeCommander(sh) ? '<button class="btn full" data-a="cmd">Imposta come comandante</button>' : ''}`;
      } else {
        actions = `
          <button class="btn primary full" data-a="add">Aggiungi al mazzo</button>
          ${canBeCommander(sh) || (deck.commanders.length === 1 && pairAllowed(deck.commanders[0], sh)) ? '<button class="btn full" data-a="cmd">Imposta come comandante</button>' : ''}`;
      }
    } else if (store.getDecks().length) {
      actions = '<button class="btn primary full" data-a="pick">Aggiungi a un mazzo</button>';
    }

    const body = openSheet(`
      <div class="sheet-head">
        <div class="seg">
          <button data-a="en" class="${lang() !== 'it' ? 'active' : ''}">EN</button>
          <button data-a="it" class="${lang() === 'it' ? 'active' : ''}">IT</button>
        </div>
        <button class="icon-btn" data-close>✕</button>
      </div>
      <div class="card-img">
        <img src="${esc(img)}" alt="${esc(name)}">
        ${sh.img_back ? '<button class="flip" data-a="flip">⟲ Gira</button>' : ''}
      </div>
      ${lang() === 'it' && s.itLoading ? '<p class="muted small center">Cerco la versione italiana…</p>' : ''}
      ${lang() === 'it' && s.it === null ? '<p class="note">Questa carta non è mai stata stampata in italiano: la vedi in inglese.</p>' : ''}
      <div class="card-text">
        <div class="row space"><h2>${esc(name)}</h2><span class="cost">${manaHtml(sh.mana_cost)}</span></div>
        <div class="type">${esc(type)}</div>
        <p>${textHtml(text)}</p>
      </div>
      <div class="price-box">
        <div><span class="muted small">Cardmarket</span><strong>${euro(sh.eur)}</strong></div>
        <div><span class="muted small">Foil</span><strong>${euro(sh.eur_foil)}</strong></div>
        ${sh.cardmarket ? `<a class="btn small" href="${esc(sh.cardmarket)}" target="_blank" rel="noopener">Apri ↗</a>` : ''}
      </div>
      <p class="muted small">${esc(sh.set_name)} (${esc((sh.set || '').toUpperCase())}) #${esc(sh.cn)} · ${esc(sh.rarity || '')} ·
        <span class="${legal ? 'ok-text' : 'danger-text'}">${legal ? 'Legale in Commander' : 'Non legale in Commander'}</span></p>
      <div class="actions">${actions}</div>
      <h3 class="group">Stampe e artwork</h3>
      <div id="prints">${printsHtml()}</div>`, keep);

    body.onclick = onAction;
    body.onchange = onAction;
  };

  const printsHtml = () => {
    if (s.prints === null) return '<button class="btn full" data-a="prints">Mostra tutte le stampe</button>';
    if (s.prints === 'loading') return '<p class="muted small">Carico le stampe…</p>';
    return `<div class="grid">${s.prints.map((p, i) => `
      <button class="grid-card print ${p.id === s.shown.id ? 'sel' : ''}" data-p="${i}">
        <img loading="lazy" src="${esc(p.img_small || p.img)}" alt="">
        <span class="price-tag">${euro(p.eur)}</span>
        <span class="set-tag">${esc((p.set || '').toUpperCase())}</span>
      </button>`).join('')}</div>`;
  };

  async function onAction(e) {
    const p = e.target.closest('[data-p]');
    if (p && e.type === 'click') {
      const print = s.prints[+p.dataset.p];
      s.shown = print;
      if (deck) {
        const entry = inDeck();
        const ci = deck.commanders.findIndex((c) => c.name === card.name);
        if (entry) { Object.assign(entry, print, { qty: entry.qty, foil: entry.foil }); store.touch(deck); toast('Stampa aggiornata'); }
        else if (ci >= 0) { deck.commanders[ci] = print; store.touch(deck); toast('Stampa aggiornata'); }
      }
      render();
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'foil' && e.type !== 'change') return;
    if (a !== 'foil' && e.type !== 'click') return;

    switch (a) {
      case 'en': store.setSetting('lang', 'en'); render(); break;
      case 'it': store.setSetting('lang', 'it'); if (s.it === undefined) await loadItalian(); render(); break;
      case 'flip': s.face = s.face ? 0 : 1; render(); break;
      case 'prints':
        s.prints = 'loading'; render();
        try { s.prints = await api.prints(card.oracle_id); } catch (err) { s.prints = null; toast(`Errore: ${err.message}`); }
        render();
        break;
      case 'add': addCard(deck, s.shown); render(); afterChange(); break;
      case 'plus': changeQty(deck, card.name, 1); render(); afterChange(); break;
      case 'minus':
        changeQty(deck, card.name, -1);
        if (!inDeck()) { closeSheet(); refreshDeck(deck); return; }
        render(); afterChange(); break;
      case 'foil': inDeck().foil = e.target.checked; store.touch(deck); render(); afterChange(); break;
      case 'cmd':
        await setCommander(deck, s.shown);
        closeSheet();
        refreshDeck(deck);
        break;
      case 'uncmd': removeCommander(deck, card.name); closeSheet(); refreshDeck(deck); break;
      case 'pick': pickDeck(s.shown); break;
      default: break;
    }
  }

  // Dalla ricerca aggiorna solo l'intestazione; altrimenti ridisegna la lista sotto.
  const afterChange = () => {
    if (ctx.fromSearch) updateDeckHeader(deck);
    else {
      const y = window.scrollY;
      const m = location.hash.match(/^#\/deck\/[\w]+\/?(\w+)?/);
      const tabEl = $('#tab');
      if (m?.[1] === 'stats') renderStats(tabEl, deck);
      else if (m?.[1] === 'checks') renderChecks(tabEl, deck);
      else renderList(tabEl, deck);
      updateDeckHeader(deck);
      window.scrollTo(0, y);
    }
  };

  render();
  if (lang() === 'it') loadItalian().then(render);
}

function pickDeck(card) {
  const decks = store.getDecks();
  const body = openSheet(`
    <div class="sheet-head"><strong>Aggiungi ${esc(card.name)} a…</strong><button class="icon-btn" data-close>✕</button></div>
    <div class="menu">${decks.map((d) => `<button data-d="${d.id}">${esc(d.name)} <span class="muted">${deckCount(d)}/${CONFIG.DECK_SIZE}</span></button>`).join('')}</div>`);
  body.onclick = (e) => {
    const id = e.target.closest('[data-d]')?.dataset.d;
    if (!id) return;
    const d = store.getDeck(id);
    const off = (card.color_identity || []).some((x) => d.commanders.length && !deckIdentity(d).includes(x));
    if (addCard(d, card) && off) toast(`Aggiunta a ${d.name}, ma è fuori dai colori del comandante`);
    closeSheet();
  };
}

// ---------- statistiche ----------
const COLOR_HEX = { W: '#f3ead2', U: '#4f8fd6', B: '#8c7a8f', R: '#e0553f', G: '#3f9d5a', C: '#a9a9a9' };

function bars(items, max) {
  return items.map(([label, n, color]) => `
    <div class="hbar">
      <span class="hbar-label">${label}</span>
      <span class="hbar-track"><span class="hbar-fill" style="width:${max ? (n / max) * 100 : 0}%;${color ? `background:${color}` : ''}"></span></span>
      <span class="hbar-n">${n}</span>
    </div>`).join('');
}

function renderStats(el, deck) {
  const s = stats(deck);
  const maxCurve = Math.max(1, ...s.curve);
  const typeItems = [...TYPE_ORDER, 'Other'].filter((t) => s.types[t]).map((t) => [TYPE_NAMES[t], s.types[t]]);
  const pipItems = [...COLORS, 'C'].filter((c) => s.colorPips[c]).map((c) => [`${sym(`{${c}}`)} ${COLOR_NAMES[c]}`, s.colorPips[c], COLOR_HEX[c]]);

  el.innerHTML = `
    <div class="tiles">
      <div class="tile"><span class="muted small">Carte</span><strong>${s.total}</strong></div>
      <div class="tile"><span class="muted small">Terre</span><strong>${s.lands}</strong></div>
      <div class="tile"><span class="muted small">Valore medio di mana</span><strong>${s.avgMv.toFixed(2)}</strong></div>
      <div class="tile"><span class="muted small">Valore</span><strong>${euro(s.value)}</strong></div>
    </div>
    <h3 class="group">Curva di mana <span class="muted small">(terre escluse)</span></h3>
    <div class="curve">
      ${s.curve.map((n, i) => `
        <div class="col">
          <span class="n">${n || ''}</span>
          <span class="bar" style="height:${(n / maxCurve) * 100}%"></span>
          <span class="lbl">${i === 7 ? '7+' : i}</span>
        </div>`).join('')}
    </div>
    <h3 class="group">Tipi</h3>
    ${typeItems.length ? bars(typeItems, Math.max(...typeItems.map((x) => x[1]))) : '<p class="empty">—</p>'}
    <h3 class="group">Simboli di mana nei costi</h3>
    ${pipItems.length ? bars(pipItems, Math.max(...pipItems.map((x) => x[1]))) : '<p class="empty">—</p>'}
    <h3 class="group">Le carte più care</h3>
    <div class="rows">
      ${s.expensive.map((c) => `<div class="card-row static"><span class="name ellipsis">${esc(c.name)}</span><span class="price">${euro(c.price)}</span></div>`).join('') || '<p class="empty">—</p>'}
    </div>
    ${s.missingPrices ? `<p class="muted small">${s.missingPrices} carte senza prezzo Cardmarket non sono nel totale.</p>` : ''}
    <p class="muted small">Prezzi aggiornati: ${new Date(deck.pricesAt || Date.now()).toLocaleString('it-IT')}</p>`;
}

// ---------- controlli ----------
function renderChecks(el, deck) {
  const icon = { ok: '✓', warn: '!', error: '✕' };
  el.innerHTML = `<div class="checks">${validate(deck).map((c) => `
    <div class="check-item ${c.level}">
      <span class="ic">${icon[c.level]}</span>
      <div>
        <div>${esc(c.msg)}</div>
        ${c.cards?.length ? `<details><summary>Mostra carte (${c.cards.length})</summary><ul>${c.cards.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}
      </div>
    </div>`).join('')}</div>`;
}

// ---------- avvio ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
route();

// Esposto solo per i test automatici.
window.__cb = { store, openCard, setCommander, addCard };
