// Interfaccia: lista mazzi, editor, ricerca, scheda carta.
import { CONFIG } from './config.js';
import * as api from './api.js';
import * as store from './store.js';
import {
  validate, stats, deckIdentity, deckCount, mainType, maxCopies, canBeCommander, pairAllowed, partnerKind,
  isBasic, cardPrice, TYPE_ORDER, TYPE_NAMES, COLORS, COLOR_NAMES, manaBase, buildLibrary, mulliganBottom, functionCounts, functionsOf,
  filterPrints, artGroups, typeCurve, deckTint, matchWords, frontFace, subtypeOf, sectionSummary, rowActions,
  tokenGroups, tokenName, tokenImg, tokenSub, deckActivity, sortDecks, deckState, timeAgo,
  SEARCH_TYPES, SEARCH_SORTS, searchQuery, pushRecent, dropRecent, deckChoices, decksWith, checkReport, BASIC_OF, cardmarketLink,
} from './rules.js';
import { parseList, exportList } from './deckio.js';
import { BRACKETS, GC_CATS, gameChanger, bracketReport, deckCombos, comboText, comboResults, comboSize, isTwoCard, fromLibrary, ZONES, simulate, front, speedCmp } from './bracket.js';
import {
  pageIndex, lookup, sortIdeas, cutCandidates, gapSuggestions, typeComparison, averageDiff,
  FILL_KEYS, fillCounts, averageTargets, pageTargets, mergeTargets, TITLES, parsePage, parseAverageDeck,
} from './edhrec.js';
import {
  BRACKET_SUBS, PERIODS, colorLabel, colorQuery, pairColorQuery, fitsColors, rankingPath, parseRanking, rankingCards, defaultTargets, tailoredName, buildTailored,
  BRACKET_LIMITS, bracketOut, closingCombos, isWinCombo, comboKey, fastMax, fastList, fastChoice, gcMakeRoom,
} from './sumisura.js';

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
// action = { label, fn }: pulsante nel messaggio (es. Annulla), che resta più a lungo.
function toast(msg, action = null, ms = 0) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('act', !!action);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { el.classList.remove('show'); action.fn(); };
    el.append(b);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), ms || (action ? CONFIG.UNDO_MS : CONFIG.TOAST_MS));
}

// Memoria piena anche dopo aver svuotato le cache (v76): le modifiche restano solo finché l'app è aperta.
store.setSaveFail(() => toast('Memoria piena: le ultime modifiche non sono salvate. Fai un backup dal menu ⋯ della home.',
  { label: 'Backup', fn: () => homeMenu() }, CONFIG.STORAGE_WARN_MS));

// ---------- bottom sheet (si chiude anche col tasto indietro del telefono) ----------
const sheetEl = $('#sheet');
let sheetOpen = false;

// keepScroll: ridisegna il contenuto senza tornare in cima (es. cambio quantità).
function openSheet(html, keepScroll = false) {
  const body = $('.sheet-body', sheetEl);
  sheetSwipe = null; // chi vuole lo swipe (la scheda carta) lo reimposta dopo
  sheetEl.classList.remove('cardmode', 'sc-solid', 'menumode'); // la scheda carta rimette il suo aspetto dopo
  body.style.transform = '';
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

// Passi in più nella cronologia dentro la scheda (pagina delle stampe, carta aperta da una pedina):
// col tasto indietro si chiama l'ultimo passo invece di chiudere la scheda. Ogni passo ha la sua voce
// nella cronologia (pushSheetStep), così indietro torna di un passo alla volta.
let sheetBacks = [];
function pushSheetStep(back) {
  history.pushState({ sheet: true, step: sheetBacks.length + 1 }, '');
  sheetBacks.push(back);
}

function hideSheet() {
  sheetOpen = false;
  delete $('.sheet-amb', sheetEl).dataset.lock; // la prossima scheda sceglie di nuovo lo sfondo (v73)
  sheetBacks = [];
  sheetEl.classList.remove('open');
  document.body.classList.remove('noscroll');
}

function closeSheet() {
  if (!sheetOpen) return;
  const steps = 1 + sheetBacks.length; // la ✕ chiude tutto: si tolgono anche i passi in più
  hideSheet();
  history.go(-steps);
}

window.addEventListener('popstate', () => {
  if (!sheetOpen) return;
  if (sheetBacks.length) { sheetBacks.pop()(); return; }
  hideSheet();
});

// Parte della scheda che scorre con lo swipe (v67): solo il contenuto in mezzo (.sc-slide), le barre in alto
// e in basso restano ferme. Senza .sc-slide scorre tutta la scheda.
const slideEl = () => $('.sheet-body .sc-cur', sheetEl) || $('.sheet-body .sc-slide', sheetEl) || $('.sheet-body', sheetEl);
// Uscita della carta vecchia: continua verso il lato del dito (dir +1 = carta dopo, esce a sinistra) e sfuma.
function slideOut(dir) {
  const el = slideEl();
  const ms = CONFIG.CARD_SLIDE_MS[0];
  el.style.transition = `transform ${ms}ms ease-in, opacity ${ms}ms ease-in`;
  el.style.transform = `translateX(${-dir * 45}%)`;
  el.style.opacity = '0';
  return new Promise((r) => setTimeout(r, ms));
}
// Entrata della carta nuova dal lato opposto.
function slideIn(dir) {
  const el = slideEl();
  const ms = CONFIG.CARD_SLIDE_MS[1];
  el.style.transition = 'none';
  el.style.transform = `translateX(${dir * 30}%)`;
  el.style.opacity = '0';
  el.offsetWidth; // forza il ricalcolo prima dell'animazione
  el.style.transition = `transform ${ms}ms cubic-bezier(.2,.7,.3,1), opacity ${ms}ms ease-out`;
  el.style.transform = '';
  el.style.opacity = '';
}

// Swipe orizzontale nella scheda: sheetSwipe.go(+1) carta dopo, go(-1) carta prima.
// Lo scorrimento verticale resta al browser; il contenuto segue il dito finché il gesto è orizzontale.
// v67 (bozzetto in bozzetti/swipe/): la carta segue il dito 1:1 con la vicina agganciata di lato, effetto 3D
// (swipePose), colpo rapido (FLICK). Senza carta di lato pronta: copia leggera con immagine e nome della vicina
// (.sc-ghost, sheetSwipe.peek), poi la carta vera si disegna dove era la copia (go(dir, null, hand)).
// v68 (bozzetto in bozzetti/carosello/): carosello vero nella scheda carta. Le carte prima e dopo sono già
// costruite ai lati (.sc-side, fillSides in openCard): lo swipe le sposta soltanto e alla fine la vicina diventa
// quella al centro senza ricostruirla (go(dir, null, null, reuse)); l'arrivo continua la velocità del dito e
// frena piano (swipeEase); uno swipe nuovo durante l'arrivo chiude subito il precedente e parte da lì.
let sheetSwipe = null;
let carouselGo = () => false;
const SIDE_GAP = 24;
const sheetW = () => $('.sheet-body', sheetEl).clientWidth;
// Posa di una carta spostata di x px in una scheda larga w: ruota verso il centro, si rimpicciolisce e sfuma.
// Mentre la carta si muove la scheda ha la classe sw-moving, che nasconde l'alone sfocato (v70): sfocare
// di nuovo a ogni fotogramma carte che si muovono bloccava lo swipe sul telefono (prova della v69).
let swStillT = 0;
function swMoving() {
  clearTimeout(swStillT);
  sheetEl.classList.add('sw-moving');
}
function swStill(after = 0) {
  clearTimeout(swStillT);
  swStillT = setTimeout(() => sheetEl.classList.remove('sw-moving'), after);
}
function swipePose(x, w) {
  const q = Math.max(-1, Math.min(1, x / w));
  const [deg, shrink, fade] = CONFIG.SWIPE_3D;
  return {
    transform: `perspective(1100px) translateX(${x}px) rotateY(${-q * deg}deg) scale(${1 - shrink * Math.abs(q)})`,
    opacity: String(1 - fade * Math.abs(q)),
  };
}
function applyPose(el, x, ms = 0, ease = 'ease-out') {
  const p = swipePose(x, sheetW());
  el.style.transition = ms ? `transform ${ms}ms ${ease}, opacity ${ms}ms ${ease}` : 'none';
  el.style.transform = p.transform;
  el.style.opacity = p.opacity;
}
// Carta di lato del carosello, ferma fuori dallo schermo (d = +1 a destra, -1 a sinistra).
function sidePose(el, d) { applyPose(el, d * (sheetW() + SIDE_GAP)); }
// Arrivo che parte alla velocità del dito (v0 in px/ms) e frena piano fino a fermarsi (v68): durata e curva.
function swipeEase(dist, v0) {
  const [msMin, msMax] = CONFIG.CARD_SWIPE_MS;
  const ms = Math.round(Math.max(msMin, Math.min(msMax, v0 > 0 ? (2 * dist) / v0 : msMax)));
  const slope = dist > 0 ? (v0 * ms) / dist : 0;
  const y1 = Math.min(1, 0.3 * slope);
  return { ms, ease: `cubic-bezier(.3,${y1.toFixed(3)},.35,1)` };
}

{
  const body = $('.sheet-body', sheetEl);
  let t0 = null;
  let horiz = null;
  let ghost = null; // copia leggera della carta vicina, se non c'è quella del carosello
  let gDir = 0;
  let track = []; // ultime posizioni del dito, per la velocità
  let anim = null; // arrivo in corso: { finish() } lo chiude subito
  const W = () => body.clientWidth;
  const cur = () => slideEl();
  const side = (d) => $(`.sheet-body .sc-side[data-side="${d}"]`, sheetEl);
  const dropGhost = () => { ghost?.remove(); ghost = null; gDir = 0; };
  // Copia del contenuto con immagine e nome della carta vicina: si vedono solo carta e nome.
  const makeGhost = (dir) => {
    dropGhost();
    const info = sheetSwipe.peek?.(dir);
    const slide = cur();
    if (!info || !slide || slide === body) return;
    const g = slide.cloneNode(true);
    g.classList.remove('sc-cur');
    g.classList.add('sc-ghost');
    g.removeAttribute('style');
    g.querySelectorAll('.sc-glow, .sc-foiltag').forEach((x) => x.remove());
    const im = $('.sc-card img', g);
    if (im) im.src = info.img || '';
    $('.sc-card', g)?.classList.remove('is-foil');
    const h = $('.sc-title h2', g);
    if (h) h.textContent = info.name;
    const c = $('.sc-title .cost', g);
    if (c) c.innerHTML = info.cost || '';
    g.style.top = `${slide.offsetTop}px`;
    g.style.width = `${slide.offsetWidth}px`;
    body.append(g);
    ghost = g;
    gDir = dir;
  };
  // I movimenti del dito si seguono sull'elemento toccato (v68): se la scheda si ridisegna sotto il dito
  // (swipe partito mentre la carta di prima arrivava), quell'elemento li riceve ancora, la scheda no.
  let tgt = null;
  const unhook = () => {
    if (!tgt) return;
    tgt.removeEventListener('touchmove', move);
    tgt.removeEventListener('touchend', end);
    tgt.removeEventListener('touchcancel', end);
    tgt = null;
  };
  body.addEventListener('touchstart', (e) => {
    unhook();
    const ok = e.touches.length === 1 && !e.target.closest('input, textarea, select');
    // Uno swipe nuovo mentre la carta di prima sta ancora arrivando: quella si ferma subito al suo posto.
    if (anim && ok) anim.finish();
    t0 = sheetSwipe && ok ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    horiz = null;
    track = t0 ? [{ x: t0.x, t: e.timeStamp }] : [];
    if (t0) {
      tgt = e.target;
      tgt.addEventListener('touchmove', move, { passive: true });
      tgt.addEventListener('touchend', end);
      tgt.addEventListener('touchcancel', end);
    }
  }, { passive: true });
  function move(e) {
    if (!t0) return;
    const dx = e.touches[0].clientX - t0.x;
    const dy = e.touches[0].clientY - t0.y;
    if (horiz === null && Math.hypot(dx, dy) > 10) {
      horiz = Math.abs(dx) > Math.abs(dy) * CONFIG.SWIPE_RATIO;
      if (horiz) swMoving();
    }
    if (!horiz) return;
    track.push({ x: e.touches[0].clientX, t: e.timeStamp });
    if (track.length > 6) track.shift();
    const dir = dx < 0 ? 1 : -1;
    const el = cur();
    // Ai bordi della lista il contenuto si sposta poco, per far capire che non c'è altro.
    if (!sheetSwipe.can(dir)) {
      dropGhost();
      el.style.transition = 'none';
      el.style.transform = `translateX(${dx * 0.15}px)`;
      el.style.opacity = '';
      return;
    }
    applyPose(el, dx);
    let sd = side(dir);
    if (!sd && gDir !== dir && $('.sheet-body .sc-track', sheetEl)) { sheetSwipe.fill?.(); sd = side(dir); }
    if (sd) { dropGhost(); applyPose(sd, dx + dir * (W() + SIDE_GAP)); return; }
    if (gDir !== dir) makeGhost(dir);
    if (ghost) applyPose(ghost, dx + dir * (W() + SIDE_GAP));
  }
  // Carosello: le due carte finiscono il movimento insieme, poi la vicina diventa quella al centro.
  const slide = (dir, dx, v0) => {
    const el = cur();
    const sd = side(dir);
    const full = W() + SIDE_GAP;
    const { ms, ease } = swipeEase(full - Math.abs(dx), v0);
    applyPose(el, -dir * full, ms, ease);
    applyPose(sd, 0, ms, ease);
    if (body.scrollTop > 0) body.scrollTo({ top: 0, behavior: 'smooth' });
    const sw = sheetSwipe;
    let done = false;
    let timer = 0;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      anim = null;
      side(-dir)?.remove(); // la carta dall'altro lato non serve più: dopo lo swipe ne serve una nuova
      sw.go(dir, null, null, { cur: sd, old: el });
      swStill(60);
    };
    timer = setTimeout(finish, ms + 20);
    anim = { finish };
  };
  // Frecce ‹ ›: stesso movimento del carosello, se la carta di lato è pronta.
  carouselGo = (dir) => {
    if (anim) anim.finish();
    if (!sheetSwipe?.can(dir) || !side(dir)) return false;
    swMoving();
    slide(dir, 0, CONFIG.ARROW_SPEED);
    return true;
  };
  function end(e) {
    unhook();
    if (!t0) return;
    const x1 = e.changedTouches[0]?.clientX ?? t0.x;
    const dx = x1 - t0.x;
    const dir = dx < 0 ? 1 : -1;
    // Velocità del dito negli ultimi movimenti (px/ms): un colpo rapido vale anche se corto.
    const first = track[0];
    const v = first && e.timeStamp > first.t ? (x1 - first.x) / (e.timeStamp - first.t) : 0;
    const [flickV, flickPx] = CONFIG.FLICK;
    const flick = Math.abs(v) >= flickV && Math.abs(dx) >= flickPx && Math.sign(v) === Math.sign(dx);
    const go = horiz && e.type === 'touchend' && (Math.abs(dx) >= CONFIG.SWIPE_MIN_PX || flick) && sheetSwipe?.can(dir);
    t0 = null;
    if (!horiz) return;
    const el = cur();
    const full = W() + SIDE_GAP;
    const sd = side(dir);
    if (go && sd) {
      slide(dir, dx, Math.max(0, -dir * v));
    } else if (go && ghost) {
      // Copia leggera: la carta vera si disegna subito dove era la copia e finisce lei il movimento.
      const { ms, ease } = swipeEase(full - Math.abs(dx), Math.max(0, -dir * v));
      const fromX = dx + dir * full;
      const g = ghost;
      ghost = null; gDir = 0;
      setTimeout(() => g.remove(), 1500);
      const hand = {
        before() {
          const slide = cur();
          if (!slide || slide === body) return;
          const rb = body.getBoundingClientRect();
          const rp = body.parentElement.getBoundingClientRect();
          const c = slide.cloneNode(true);
          c.classList.remove('sc-cur');
          c.classList.add('sc-leave');
          c.style.top = `${rb.top - rp.top + slide.offsetTop - body.scrollTop}px`;
          c.style.left = `${rb.left - rp.left + slide.offsetLeft}px`;
          c.style.width = `${slide.offsetWidth}px`;
          body.before(c);
          applyPose(c, dx);
          c.offsetWidth;
          applyPose(c, -dir * full, ms, ease);
          setTimeout(() => c.remove(), ms + 50);
        },
        after() {
          const n = cur();
          applyPose(n, fromX);
          n.offsetWidth;
          applyPose(n, 0, ms, ease);
          setTimeout(() => { if (n.isConnected) { n.style.transition = ''; n.style.transform = ''; n.style.opacity = ''; } }, ms + 30);
          swStill(ms + 60);
        },
      };
      sheetSwipe.go(dir, null, hand);
    } else if (go) {
      sheetSwipe.go(dir, slideOut(dir));
      swStill(CONFIG.CARD_SLIDE_MS[0] + CONFIG.CARD_SLIDE_MS[1] + 60);
    } else {
      // Non basta: tutto torna al suo posto, con la stessa curva morbida.
      const { ms, ease } = swipeEase(Math.abs(dx), Math.max(0, Math.sign(dx) * -v));
      applyPose(el, 0, ms, ease);
      if (sd) applyPose(sd, dir * full, ms, ease);
      if (ghost) { const g = ghost; applyPose(g, gDir * full, ms, ease); setTimeout(() => g.remove(), ms + 20); ghost = null; gDir = 0; }
      setTimeout(() => { if (el.isConnected && !t0) { el.style.transition = ''; el.style.transform = ''; el.style.opacity = ''; } }, ms + 30);
      swStill(ms + 60);
    }
  }
}
sheetEl.addEventListener('click', (e) => { if (e.target === sheetEl || e.target.closest('[data-close]')) closeSheet(); });
// Scheda carta: scorrendo, la barra in alto diventa scura e il contenuto non ci passa sotto.
$('.sheet-body', sheetEl).addEventListener('scroll', (e) => {
  sheetEl.classList.toggle('sc-solid', sheetEl.classList.contains('cardmode') && e.target.scrollTop > 8);
}, { passive: true });

// ---------- finestre di dialogo ----------
const dlg = $('#dialog');

// Finestrella di conferma o di testo (stile nuovo dalla v79). list = righe da elencare sotto il testo.
function dialog({ title, body = '', input = null, list = null, ok = 'OK', cancel = 'Annulla', danger = false }) {
  return new Promise((resolve) => {
    dlg.innerHTML = `
      <form method="dialog">
        <h3>${esc(title)}</h3>
        ${body ? `<p>${body}</p>` : ''}
        ${list ? `<div class="dl-list">${list.map((x) => `<div>${esc(x)}</div>`).join('')}</div>` : ''}
        ${input !== null ? `<input name="v" value="${esc(input)}" autocomplete="off">` : ''}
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
  // Completa su misura tolta nella v61: un indirizzo vecchio (#/fill/<id>/…) torna al mazzo.
  const fm = location.hash.match(/^#\/fill\/(\w+)/);
  if (fm) { location.replace(store.getDeck(fm[1]) ? `#/deck/${fm[1]}/list` : '#/'); return; }
  const nw = location.hash.match(/^#\/new(?:\/(\d))?/);
  if (nw) {
    // Nuovo mazzo su misura: senza lo stato in memoria (pagina ricaricata) si torna alla home.
    const step = +(nw[1] || 1);
    if (!tw || step > tw.max) { location.replace('#/'); return; }
    tw.step = step;
    renderTailor();
    return;
  }
  // Dopo "Crea il mazzo" si torna alla home e da lì si apre il mazzo nuovo.
  if (twAfter) { const id = twAfter; twAfter = null; location.hash = `#/deck/${id}/list`; return; }
  renderHome();
}
window.addEventListener('hashchange', route);
// Niente menu del browser tenendo premuto (Copia, Apri link in Chrome, Salva immagine), tranne nelle caselle di testo (v72).
document.addEventListener('contextmenu', (e) => {
  if (!e.target.closest('input, textarea, [contenteditable]')) e.preventDefault();
});

// ---------- home ----------
// v30: copertina con il mazzo usato per ultimo (arte, carta 3D, Stato del mazzo), poi gli altri mazzi.
const HOME_SORTS = [['recent', 'Recenti'], ['name', 'Nome'], ['value', 'Valore']];
const EMPTY_FAN = [
  'https://cards.scryfall.io/normal/front/f/c/fc817e07-c1f3-469f-9cf7-0945dea7400f.jpg',
  'https://cards.scryfall.io/normal/front/a/7/a73297d2-580c-4174-a427-265f6916d09f.jpg',
  'https://cards.scryfall.io/normal/front/7/9/795df2ee-fbfc-4961-852c-e3ec50cc52da.jpg',
];
let homeIntroDone = false; // l'entrata animata si vede solo la prima volta che si apre l'app
const tintStyle = (d) => { const [a, b] = deckTint(deckIdentity(d)); return `--c1:${a};--c2:${b}`; };
const cssUrl = (u) => `url('${esc(u).replace(/'/g, '%27')}')`;

// Anello dello Stato del mazzo: pieno = massimo della fascia, la parte chiara del bordo è la fascia.
// v32: tutti in argento, lo stato lo dice l'etichetta sotto (spunta, −N, +N).
const STATE_GRAD = ['#f2f4f8', '#7d8697'];
function stateRing(x, i) {
  const r = 21;
  const C = 2 * Math.PI * r;
  const full = x.range[1];
  const b0 = x.range[0] / full;
  const [a, b] = STATE_GRAD;
  return `<button class="sring ${x.st}" data-ring="${x.key}" style="--d:${250 + i * 80}ms" aria-label="${x.label}: ${x.n}">
    <svg viewBox="0 0 54 54"><defs><linearGradient id="sg${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
      <circle cx="27" cy="27" r="${r}" class="tr"/>
      <circle cx="27" cy="27" r="${r}" class="band" stroke-dasharray="${C * (1 - b0) - 2} ${C}" stroke-dashoffset="${-C * b0}"/>
      ${x.n ? `<circle cx="27" cy="27" r="${r}" class="fg" stroke="url(#sg${i})" stroke-dasharray="${C} ${C}" style="--p:${C * (1 - Math.min(1, x.n / full))};--c:${C}"/>` : ''}</svg>
    <b>${x.n}</b><span class="l">${x.label}</span>
    <span class="d">${x.st === 'ok' ? ICON.check : x.st === 'low' ? `−${x.diff}` : `+${x.diff}`}</span>
  </button>`;
}

function homeCover(d, top) {
  const cm = d.commanders.slice(0, 2);
  const art = cm[0]?.art;
  const v = stats(d).value;
  const items = d.cards.length ? deckState(d, catsOf) : [];
  const good = items.filter((x) => x.st !== 'low').length;
  const lows = items.filter((x) => x.st === 'low');
  const when = d.openedAt && d.openedAt >= (d.updatedAt || 0) ? `Aperto ${timeAgo(d.openedAt)}` : `Modificato ${timeAgo(d.updatedAt)}`;
  return `
    <section class="cover ${art ? '' : 'noart'}" style="${tintStyle(d)}">
      ${art ? `<div class="cv-art" style="background-image:${cssUrl(art)}"></div>` : ''}
      ${top}
      <div class="cv-body">
        <a class="cv-txt" href="#/deck/${d.id}/list">
          <span class="lab">${when}</span>
          <span class="pips">${identityHtml(deckIdentity(d))}</span>
          <h2>${esc(d.name)}</h2>
          <span class="kp"><b>${deckCount(d)}</b>/${CONFIG.DECK_SIZE} carte${v ? ` · <b>${euro(v)}</b>` : ''}</span>
          <span class="go">Continua${ICON.fwd}</span>
        </a>
        ${cm.length ? `
        <a class="cardwrap ${cm.length > 1 ? 'two' : ''}" href="#/deck/${d.id}/list" aria-label="${esc(d.name)}">
          ${cm.map((c, i) => `<span class="card3d ${i ? 'second' : ''}"><img src="${esc(c.img)}" alt=""><span class="c-foil"></span><span class="glare"></span></span>`).reverse().join('')}
        </a>` : ''}
      </div>
      ${items.length ? `
      <div class="state glass" data-deck="${d.id}">
        <div class="sh"><b>Stato del mazzo</b><span><em>${good} su ${items.length}</em> nella fascia tipica</span></div>
        <div class="rr">${items.map(stateRing).join('')}</div>
        ${lows.length ? `<button class="fix" data-a="fix"><span>Da rinforzare: <b>${lows.map((x) => x.label).join(', ')}</b></span>${ICON.fwd}</button>`
          : '<div class="fix good"><span><b>Tutto nella fascia tipica</b></span></div>'}
      </div>` : ''}
    </section>`;
}

function homeTile(d, i) {
  const n = deckCount(d);
  const v = stats(d).value;
  const arts = d.commanders.slice(0, 2).map((c) => `<i style="background-image:${cssUrl(c.art)}"></i>`).join('');
  return `<a class="dtile glass" href="#/deck/${d.id}/list" style="${tintStyle(d)};--d:${i * 60}ms">
    <span class="arts ${arts ? '' : 'none'}">${arts}</span>
    <i class="edge" style="background:${edgeColor({ color_identity: deckIdentity(d) })}"></i>
    <span class="when">${timeAgo(deckActivity(d))}</span>
    <span class="in">
      <span class="nm">${esc(d.name)}</span>
      <span class="cm">${esc(d.commanders.map((c) => frontFace(c.name)).join(' + ') || 'Senza comandante')}</span>
      <span class="ft"><span class="pips">${identityHtml(deckIdentity(d))}</span>
        <span class="tag ${n < CONFIG.DECK_SIZE ? 'warn' : ''}">${n}/${CONFIG.DECK_SIZE}</span>${v ? `<span class="tag">${euro(v)}</span>` : ''}</span>
    </span>
    ${n > 0 && n < CONFIG.DECK_SIZE ? `<span class="bar"><i style="width:${(n / CONFIG.DECK_SIZE) * 100}%"></i></span>` : ''}
  </a>`;
}

function renderHome() {
  const decks = store.getDecks();
  const sort = store.getSetting('homeSort') || 'recent';
  // In copertina il mazzo usato per ultimo; sotto gli altri, nell'ordine scelto.
  const hero = sortDecks(decks, 'recent')[0];
  const rest = sortDecks(decks.filter((d) => d !== hero), sort);
  const total = decks.reduce((a, d) => a + stats(d).value, 0);
  const top = `
    <header class="h-top">
      <h1>EDH <em>Lab</em><small>${decks.length ? `${decks.length === 1 ? '1 mazzo' : `${decks.length} mazzi`}${total ? ` · ${euro(total)}` : ''}` : 'Nessun mazzo'}</small></h1>
      <button class="rbtn glass" id="home-menu" aria-label="Menu">${ICON.more}</button>
    </header>`;
  const intro = !homeIntroDone && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  homeIntroDone = true;
  app.innerHTML = `
    <div class="home ${intro ? 'intro' : ''}">
      ${hero?.commanders[0]?.art ? `<div class="ambient" style="background-image:${cssUrl(hero.commanders[0].art)}"></div>` : ''}
      ${hero ? homeCover(hero, top) : `${top}
        <div class="h-empty glass">
          <div class="fan">${EMPTY_FAN.map((u, i) => `<img src="${u}" style="--r:${(i - 1) * 12}deg" alt="">`).join('')}</div>
          <h2>Il tuo primo mazzo</h2>
          <p>Crea un mazzo nuovo partendo dal comandante, fatti guidare scegliendo il bracket, oppure importa una lista da Moxfield, Archidekt o ManaBox.</p>
        </div>`}
      <a class="h-search glass" href="#/search">${ICON.search}Cerca una carta</a>
      ${rest.length ? `
        <div class="h-sh"><span class="st">Altri mazzi</span><span class="sn">${rest.length}</span><span class="grow"></span>
          <button class="sort" id="home-sort">${HOME_SORTS.find(([k]) => k === sort)[1]}${ICON.chev}</button></div>
        <div class="h-list">${rest.map(homeTile).join('')}</div>` : ''}
      <div class="h-bar glass three"><button class="sec" id="new">${ICON.plus}Nuovo</button><button class="main silver" id="tailor">${ICON.wand}Guidato</button><button class="sec" id="import">${ICON.download}Importa</button></div>
    </div>`;

  if (intro) {
    const page = $('.home');
    page.getBoundingClientRect();
    requestAnimationFrame(() => page.classList.add('in'));
    setTimeout(() => { if (page.isConnected) page.classList.remove('intro', 'in'); }, CONFIG.INTRO_MS[1] + 1200);
  }

  $('.home').onclick = (e) => {
    const ring = e.target.closest('[data-ring]')?.dataset.ring;
    if (ring && hero) {
      // Come gli anelli della testata: lista per funzione, aperta su quella sezione.
      store.setSetting('group', 'func');
      listScrollTo = ring;
      location.hash = `#/deck/${hero.id}/list`;
      return;
    }
    if (e.target.closest('[data-a="fix"]') && hero) {
      nextIdeasView = 'smart';
      location.hash = `#/deck/${hero.id}/ideas`;
    }
  };
  $('#new').onclick = async () => {
    const name = await dialog({ title: 'Nuovo mazzo', input: '', ok: 'Crea' });
    if (name === null) return;
    const d = store.createDeck(name.trim());
    location.hash = `#/deck/${d.id}/search`;
  };
  $('#tailor').onclick = startTailor;
  $('#import').onclick = importFlow;
  $('#home-menu').onclick = homeMenu;
  const sb = $('#home-sort');
  if (sb) sb.onclick = () => homeSortMenu(sb);
}

// Scelta dell'ordine degli altri mazzi: piccolo menu sotto il pulsante, si chiude toccando fuori.
function homeSortMenu(btn) {
  if ($('.h-pop')) return;
  const cur = store.getSetting('homeSort') || 'recent';
  const pop = document.createElement('div');
  pop.className = 'h-pop glass';
  pop.innerHTML = HOME_SORTS.map(([k, l]) => `<button data-s="${k}" class="${k === cur ? 'on' : ''}">${l}${k === cur ? ICON.check : ''}</button>`).join('');
  const r = btn.getBoundingClientRect();
  pop.style.top = `${r.bottom + window.scrollY + 6}px`;
  pop.style.right = `${document.documentElement.clientWidth - r.right}px`;
  $('.home').appendChild(pop);
  const close = (e) => {
    if (e && pop.contains(e.target) && !e.target.closest('[data-s]')) return;
    document.removeEventListener('click', close, true);
    const k = e?.target.closest?.('[data-s]')?.dataset.s;
    pop.remove();
    if (k && k !== cur) {
      e.stopPropagation();
      store.setSetting('homeSort', k);
      const y = window.scrollY;
      renderHome();
      window.scrollTo(0, y);
    }
  };
  setTimeout(() => document.addEventListener('click', close, true));
}

// ---------- menu ⋯ della home (v78): backup dei mazzi ----------
// Riga con l'ultimo backup salvato da qui e quanti mazzi sono nuovi o cambiati da allora.
function backupLine() {
  const b = store.backupState();
  const n = store.getDecks().length;
  const mazzi = n === 1 ? '1 mazzo' : `${n} mazzi`;
  if (!b) return `<b>Nessun backup ancora</b><small>${mazzi} su questo telefono</small>`;
  const ago = timeAgo(b.t);
  const ch = b.changed === 0 ? 'nessuna modifica da allora' : b.changed === 1 ? '1 nuovo o modificato da allora' : `${b.changed} nuovi o modificati da allora`;
  return `<b>${ago === 'adesso' ? 'Backup appena salvato' : `Ultimo backup ${ago}`}</b><small>${mazzi}, ${ch}</small>`;
}

// Salva un testo in un file nei Download.
function saveFile(name, text, type) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

function homeMenu() {
  const body = openSheet(`<div class="mn">
    <div class="mn-head"><img src="icons/edh-lab-192.png" alt=""><span class="t"><b>EDH <em>Lab</em></b><small>Versione ${CONFIG.APP_VERSION}</small></span>
      <button class="mn-x" data-close aria-label="Chiudi">${ICON.close}</button></div>
    <div class="mn-box mn-bk"><h3>Backup dei mazzi</h3>
      <div class="mn-last"><span class="o">${ICON.clock}</span><span id="bk-line">${backupLine()}</span></div>
      <p>I mazzi sono solo su questo telefono. Il backup li salva in un file, da tenere al sicuro o portare su un altro telefono.</p>
      <div class="mn-2"><button class="p" data-a="save">${ICON.download}Salva</button><button data-a="restore">${ICON.undo}Ripristina</button></div></div>
    <input type="file" id="restore-file" accept=".json,application/json" hidden></div>`);
  sheetEl.classList.add('menumode');
  const file = $('#restore-file', body);
  body.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'save') {
      saveFile(`commander-builder-backup-${new Date().toLocaleDateString('sv-SE')}.json`, store.backupJson(), 'application/json');
      store.markBackup();
      $('#bk-line', body).innerHTML = backupLine();
      const n = store.getDecks().length;
      toast(`Backup di ${n === 1 ? '1 mazzo' : `${n} mazzi`} salvato`);
    }
    if (a === 'restore') file.click();
  };
  file.onchange = async () => {
    const f = file.files[0];
    if (!f) return;
    try {
      const { added, updated } = store.restoreBackup(await f.text());
      closeSheet();
      renderHome();
      toast(`Ripristinati: ${added} nuovi, ${updated} aggiornati`);
    } catch (err) {
      toast(`Errore: ${err.message}`);
    }
  };
}

// ---------- import ----------
// ---------- Nuovo mazzo su misura (v47) ----------
// Pagina a tutto schermo in 5 passi (bozzetto in bozzetti/su-misura/): bracket → comandante → stile → obiettivi → anteprima.
// Ogni passo è un indirizzo (#/new/1 … #/new/5): il tasto indietro del telefono torna al passo prima, la ✕ torna alla home.
// Lo stato resta in memoria (tw); ricaricando la pagina su un passo si torna alla home.
let tw = null;
let twAfter = null; // mazzo da aprire dopo "Crea il mazzo", appena si è tornati alla home
const twMem = new Map(); // pagine EDHREC lette in questa sessione: indirizzo → promessa del JSON
const twNum = (n) => String(n ?? 0).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); // 6.211 (Intl in italiano non mette il punto sotto 10.000)

function twGet(path) {
  if (!twMem.has(path)) {
    const p = api.edhrecGet(path);
    twMem.set(path, p);
    p.catch(() => twMem.delete(path));
  }
  return twMem.get(path);
}

function startTailor() {
  tw = { step: 1, max: 1, n: 0, period: '', colors: [], q: '', ranks: new Map(), search: null, shown: [], pick: null,
    cmdPages: new Map(), theme: null, datas: new Map(), build: null, building: '', name: '', open: new Set(['Creature']),
    edits: new Map(), swapOpen: '', redo: false, budget: { total: 0, per: 0 }, close: new Map(), fast: new Map(), pp: new Map(), ppBase: null };
  location.hash = '#/new/1';
}
const twGo = (step) => { tw.max = step; location.hash = `#/new/${step}`; };
// Chiude tornando alla home (un passo indietro nella cronologia per ogni passo aperto).
const twClose = () => { const k = tw.step; history.go(-k); };

const twChip = () => {
  if (tw.step < 2) return '';
  const th = tw.step >= 4 && tw.theme?.slug ? ` · ${esc(tw.theme.name)}` : '';
  return `<span class="chip">Bracket ${tw.n}${th}</span>`;
};
const twTop = (title, sub) => `<div class="cf-top"><button class="x" data-tw="close" aria-label="Chiudi">${ICON.close}</button>
  <div class="t"><b>${title}</b><span>${sub}</span></div>${twChip()}</div>
  <div class="cf-dots">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= tw.step ? 'on' : ''}"></i>`).join('')}</div>`;
const twBar = (left, go, off = false) => `<div class="cf-bar">${left}<button class="go ${off ? 'off' : ''}" data-tw="next" ${off ? 'disabled' : ''}>${go}</button></div>`;
const twBack = '<button class="bk" data-tw="back">Indietro</button>';
const twShort = () => tailoredName(tw.pick.cards);
// Identità di colore di una o due carte, in ordine WUBRG.
const twIdentity = (cards) => 'WUBRG'.split('').filter((c) => cards.some((x) => (x.color_identity || []).includes(c)));

// ----- passo 1: bracket -----
function twStep1() {
  const c = tw.counts;
  return `${twTop('Nuovo mazzo guidato', 'Passo 1 di 5 · Bracket')}
  <div class="cf-body"><div class="spanel"><h4>Che mazzo vuoi?</h4>
  <p class="hint">Scegli il bracket: ti mostro i comandanti più giocati in quel bracket, poi creo il mazzo con le carte più giocate nei mazzi di quel bracket, rispettando le sue regole.</p>
  <div class="bk-list">${[1, 2, 3, 4, 5].map((n) => `<button class="bk-item ${n === tw.n ? 'on' : ''}" data-br="${n}"><span class="n">${n}</span>
    <b>${BRACKETS[n].name}${c?.[n] ? `<small>${twNum(c[n])} mazzi</small>` : ''}</b><span>${esc(BRACKETS[n].it)}</span><em>${esc(BRACKETS[n].rules)}</em></button>`).join('')}</div>
  </div></div>${twBar('', tw.n ? 'Avanti' : 'Scegli un bracket', !tw.n)}`;
}
async function twLoadCounts() {
  if (tw.counts !== undefined) return;
  tw.counts = null;
  try { tw.counts = parseRanking(await twGet(rankingPath(3))).counts; } catch { return; }
  if (tw?.step === 1) renderTailor();
}

// ----- passo 2: comandante -----
const twRankKey = () => rankingPath(tw.n, tw.period, tw.colors);
async function twLoadRanking() {
  const key = twRankKey();
  if (tw.ranks.has(key)) return;
  const r = { loading: true, list: [], error: null };
  tw.ranks.set(key, r);
  try {
    const top = parseRanking(await twGet(key)).list.slice(0, CONFIG.TAILOR_RANKING);
    await edhFetchCards(top.flatMap((e) => [e.name, ...e.name.split(' // ')]));
    r.list = top.map((e, i) => ({ ...e, rank: i + 1, cards: rankingCards(e.name, (x) => edhCards.get(x) || null) })).filter((e) => e.cards.length);
  } catch (e) {
    r.error = edhError(e);
    tw.ranks.delete(key); // si riprova ridisegnando
    tw.rankErr = { key, msg: r.error };
  }
  r.loading = false;
  if (tw?.step === 2) twDrawList();
}
let twSearchTimer = null;
let twSearchSeq = 0;
async function twRunSearch() {
  const q = tw.q.trim();
  if (!q) { tw.search = null; twDrawList(); return; }
  const my = ++twSearchSeq;
  tw.search = { q, loading: true, list: [] };
  twDrawList();
  const query = ['is:commander legal:commander', pairColorQuery(tw.colors), q].filter(Boolean).join(' ');
  try {
    let r = await api.search(`${query} prefer:default`);
    // Niente in inglese: riprovo col nome italiano, poi prendo le versioni inglesi (come in Cerca).
    if (!r.cards.length) {
      const it = await api.search(`${query} lang:it`, { multilingual: true });
      if (it.cards.length) {
        const { found } = await api.collection([...new Set(it.cards.map((c) => c.oracle_id))].slice(0, 20).map((id) => ({ oracle_id: id })));
        r = { cards: found };
      }
    }
    if (my !== twSearchSeq || !tw) return;
    // v59: coi colori scelti, quelli con meno colori restano solo se possono avere un secondo comandante
    tw.search.list = r.cards.filter((c) => fitsColors([c], tw.colors) || partnerKind(c)).slice(0, 20).map((c) => ({ name: c.name, slug: api.edhrecSlug([c.name]), decks: null, rank: '', cards: [c] }));
  } catch (e) {
    if (my !== twSearchSeq || !tw) return;
    tw.search.error = e.message;
  }
  tw.search.loading = false;
  if (tw.step === 2) twDrawList();
}
const twCmdRow = (e, i) => {
  const on = tw.pick?.name === e.name;
  const ci = twIdentity(e.cards);
  return `<button class="cmd ${on ? 'on' : ''}" data-cmd="${i}"><span class="ca">${e.cards.map((c) => (c.art ? `<img src="${esc(c.art)}" alt="" loading="lazy">` : '')).join('')}</span>
    <span class="rk">${e.rank}</span><span class="mid"><span class="nm">${esc(e.cards.map((c) => frontFace(c.name)).join(' + '))}</span>
    <span class="sb"><span class="pips">${identityHtml(ci)}</span>${e.decks != null ? `<span>${twNum(e.decks)} mazzi</span>`
      : tw.search && !fitsColors(e.cards, tw.colors) ? '<span>con un secondo comandante</span>' : ''}</span></span>
    ${on ? `<span class="ck">${ICON.check}</span>` : ''}</button>`;
};

// ----- coppie dalla ricerca (v59, bozzetto in bozzetti/partner-ricerca/) -----
// Scegliendo dalla ricerca un comandante che può averne un secondo, sotto la riga "Con chi lo giochi?": da solo
// (di partenza, scelta di Rabbit) o con le coppie più giocate su EDHREC (pages/partners/<slug>, tutti i bracket).
const PP_TEXT = {
  with: (k) => `ha <b>Partner with ${esc(k.name)}</b>: può stare da solo o con ${esc(frontFace(k.name))}.`,
  partner: () => 'ha <b>Partner</b>: puoi giocarlo da solo o con un altro comandante con Partner.',
  group: (k) => `ha <b>Partner—${esc(k.name)}</b>: puoi giocarlo da solo o con un altro del gruppo.`,
  friends: () => 'ha <b>Friends forever</b>: puoi giocarlo da solo o con un altro Friends forever.',
  background: () => 'ha <b>Choose a Background</b>: puoi aggiungere un Background come secondo comandante.',
  companion: () => "ha <b>Doctor's companion</b>: puoi giocarlo da solo o con un Dottore.",
  doctor: () => "è un <b>Dottore</b>: puoi giocarlo da solo o con un compagno (Doctor's companion).",
};
const twSoloEntry = (c, decks = null) => ({ name: c.name, slug: api.edhrecSlug([c.name]), decks, rank: '', cards: [c] });
async function twLoadPairs(card) {
  const slug = api.edhrecSlug([card.name]);
  if (tw.pp.has(slug)) return;
  const r = { loading: true, list: [], solo: null, more: false };
  tw.pp.set(slug, r);
  const k = partnerKind(card);
  try {
    let views = [];
    // "Partner with" non ha la pagina delle coppie (403): resta il compagno col nome
    try { views = (await twGet(`partners/${slug}`))?.container?.json_dict?.cardlists?.[0]?.cardviews || []; } catch { /* niente pagina */ }
    if (k?.kind === 'with' && !views.some((v) => v.name === k.name)) views = [{ name: k.name, num_decks: null }, ...views];
    await edhFetchCards(views.map((v) => v.name));
    r.list = views.map((v) => ({ decks: v.num_decks ?? null, slug: v.url ? v.url.replace('/commanders/', '') : api.edhrecSlug([card.name, v.name]), card: edhCards.get(v.name) }))
      .filter((x) => x.card && pairAllowed(card, x.card));
  } catch (e) { r.error = edhError(e); }
  try { r.solo = parsePage(await twGet(`commanders/${slug}`)).numDecks || null; } catch { r.solo = null; }
  r.loading = false;
  if (tw?.step === 2) twDrawList();
}
// Coppie che si vedono: ammesse e, coi colori scelti, esattamente in quei colori.
const twPairs = (base, r) => r.list.filter((x) => fitsColors([base, x.card], tw.colors));
function twPairHtml(base) {
  const k = partnerKind(base);
  const slug = api.edhrecSlug([base.name]);
  const r = tw.pp.get(slug);
  if (!k) return '';
  if (!r) { twLoadPairs(base); return '<div class="spanel ppan"><p class="empty">Carico le coppie da EDHREC…</p></div>'; }
  const short = frontFace(base.name).split(',')[0];
  const two = tw.pick?.cards.length === 2;
  const solo = fitsColors([base], tw.colors);
  const pairs = twPairs(base, r);
  const opt = (on, key, art, name, ci, decks) => `<button class="ccopt ppopt ${on ? 'on' : ''}" data-pp="${key}"><span class="rad"></span>
    <span class="ppa">${art ? `<img src="${esc(art)}" alt="">` : ''}</span>
    <span class="ppm"><b>${name}</b><span class="sb"><span class="pips">${identityHtml(ci)}</span>${decks != null ? `<span>${twNum(decks)} mazzi${key === 'solo' ? '' : ' insieme'}</span>` : ''}</span></span></button>`;
  const max = r.more ? pairs.length : CONFIG.TAILOR_PAIRS;
  const intro = solo ? `${esc(short)} ${PP_TEXT[k.kind](k)}` : `Nei colori scelti ${esc(short)} ha bisogno di un secondo comandante (${esc(k.label)}).`;
  const body = r.loading ? '<p class="empty">Carico le coppie da EDHREC…</p>'
    : `${solo ? opt(!two, 'solo', base.art, `Solo ${esc(short)}`, twIdentity([base]), r.solo) : ''}
    ${pairs.slice(0, max).map((x) => opt(two && tw.pick.cards[1].name === x.card.name, r.list.indexOf(x), x.card.art, `+ ${esc(frontFace(x.card.name))}`, twIdentity([base, x.card]), x.decks)).join('')}
    ${pairs.length > max ? `<button class="ppmore" data-pp="more">Mostra le altre ${pairs.length - max}</button>` : ''}
    ${!pairs.length ? `<p class="empty">${r.error ? esc(r.error) : 'EDHREC non ha coppie per questo comandante in questi colori.'}</p>` : ''}
    ${pairs.length && pairs.some((x) => x.decks != null) ? `<p class="ppnote">Numero di mazzi di tutti i bracket: EDHREC non divide le coppie per bracket. Lo stile del passo dopo invece è del bracket ${tw.n}.</p>` : ''}`;
  return `<div class="spanel ppan"><div class="sp-h"><span class="st">Con chi lo giochi?</span><span class="r">${esc(k.label)}</span></div>
    <p class="ccal no">${intro}${pairs.length > 1 ? ' Le coppie più giocate su EDHREC:' : ''}</p>${body}</div>`;
}
// Riga del comandante scelto dalla ricerca: con la coppia mostra le due arti e i due nomi.
function twBaseRow(e, i) {
  const cards = tw.pick ? tw.pick.cards : e.cards;
  const ci = twIdentity(cards);
  return `<button class="cmd ${tw.pick ? 'on' : ''}" data-cmd="${i}"><span class="ca">${cards.map((c) => (c.art ? `<img src="${esc(c.art)}" alt="" loading="lazy">` : '')).join('')}</span>
    <span class="rk"></span><span class="mid"><span class="nm">${esc(cards.map((c) => frontFace(c.name)).join(' + '))}</span>
    <span class="sb"><span class="pips">${identityHtml(ci)}</span>${tw.pick?.decks ? `<span>${twNum(tw.pick.decks)} mazzi</span>` : !tw.pick ? '<span>scegli con chi giocarlo</span>' : ''}</span></span>
    ${tw.pick ? `<span class="ck">${ICON.check}</span>` : ''}</button>${twPairHtml(e.cards[0])}`;
}
function twListHtml() {
  if (tw.search) {
    const s = tw.search;
    tw.shown = s.list;
    if (s.loading) return '<p class="empty">Cerco…</p>';
    if (s.error) return `<p class="empty">${esc(s.error)}</p>`;
    if (!s.list.length) return '<p class="empty">Nessun comandante trovato.</p>';
    const base = tw.ppBase;
    return `<div class="subh"><b>Risultati</b><small>${s.list.length}</small></div>${s.list.map((e, i) => (base && e.cards[0].name === base.name ? twBaseRow(e, i) : twCmdRow(e, i))).join('')}`;
  }
  const key = twRankKey();
  const r = tw.ranks.get(key);
  tw.shown = r?.list || [];
  const per = Math.max(0, PERIODS.findIndex(([k]) => k === tw.period));
  const head = `<div class="subh"><b>Più giocati nel bracket ${tw.n}</b><small>EDHREC</small></div>
    <div class="iseg glass" style="--i:${per}"><i class="ipill"></i>${PERIODS.map(([k, l]) => `<button class="${k === tw.period ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div>`;
  if (!r) {
    const err = tw.rankErr?.key === key ? tw.rankErr.msg : null;
    if (err) { tw.rankErr = null; return `${head}<p class="empty">${esc(err)}</p><p class="empty"><button class="btn ghost" data-tw="retry">Riprova</button></p>`; }
    twLoadRanking();
    return `${head}<p class="empty">Carico la classifica…</p>`;
  }
  if (r.loading) return `${head}<p class="empty">Carico la classifica…</p>`;
  if (!r.list.length) return `${head}<p class="empty">EDHREC non ha comandanti per questi colori in questo bracket.</p>`;
  return head + r.list.map(twCmdRow).join('');
}
function twDrawList() {
  const el = $('#tw-list');
  if (el) el.innerHTML = twListHtml();
}
function twStep2() {
  const gems = 'WUBRGC'.split('');
  return `${twTop('Scegli il comandante', 'Passo 2 di 5')}
  <div class="cf-body">
  <label class="cfield">${ICON.search}<input id="tw-q" type="search" placeholder="Cerca un comandante, anche in italiano" value="${esc(tw.q)}" autocomplete="off" enterkeyhint="search">
    <button class="clear" data-tw="clearq" aria-label="Cancella" ${tw.q ? '' : 'hidden'}>${ICON.close}</button></label>
  <div class="cpills ${tw.colors.length ? 'some' : ''}">${gems.map((c) => `<button class="gem ${tw.colors.includes(c) ? 'on' : ''}" data-gem="${c}" aria-label="${c}">${sym(`{${c}}`)}</button>`).join('')}
    ${tw.colors.length ? `<button class="cpl on" data-tw="allcolors">${esc(colorLabel(tw.colors))}${ICON.close}</button>` : '<span class="cpl">Tutti i colori</span>'}</div>
  <div id="tw-list">${twListHtml()}</div>
  </div>${twBar(twBack, tw.pick ? 'Avanti' : 'Scegli un comandante', !tw.pick)}`;
}

// ----- passo 3: stile -----
const twCmdKey = () => `${tw.pick.slug}|${tw.n}`;
async function twLoadCmdPage() {
  const key = twCmdKey();
  if (tw.cmdPages.has(key)) return;
  const r = { loading: true };
  tw.cmdPages.set(key, r);
  try { Object.assign(r, await cmdBracketPage(tw.pick.slug, tw.n)); } catch (e) { r.error = edhError(e); }
  r.loading = false;
  if (tw?.step === 3) renderTailor();
}
// Pagina EDHREC del comandante nel bracket n (temi e numero di mazzi). Se EDHREC non ha mazzi di quel bracket col
// comandante, si usano tutti i suoi mazzi (fallback). Usato dal Nuovo mazzo su misura.
async function cmdBracketPage(slug, n) {
  try {
    const p = parsePage(await twGet(`commanders/${slug}/${BRACKET_SUBS[n]}`));
    if (!p.numDecks) throw new Error('vuota');
    return { ...p, fallback: false };
  } catch {
    return { ...parsePage(await twGet(`commanders/${slug}`)), fallback: true };
  }
}
function twStep3() {
  const p = tw.cmdPages.get(twCmdKey());
  if (!p) twLoadCmdPage();
  const c0 = tw.pick.cards[0];
  const ci = twIdentity(tw.pick.cards);
  const min = CONFIG.TAILOR_MIN_DECKS;
  let body;
  if (!p || p.loading) body = '<p class="empty">Carico gli stili da EDHREC…</p>';
  else if (p.error) body = `<p class="empty">${esc(p.error)}</p><p class="empty"><button class="btn ghost" data-tw="retry3">Riprova</button></p>`;
  else {
    const themes = (p.themes || []).slice(0, 12);
    const max = Math.max(1, ...themes.map((t) => t.count));
    const all = p.numDecks || 0;
    tw.themesShown = themes;
    body = `<div class="subh"><b>Stile del mazzo</b><small>${p.fallback ? 'tutti i mazzi' : `mazzi di bracket ${tw.n}`}</small></div>
    <div class="tgrid">
      <button class="thpill all ${tw.theme && !tw.theme.slug ? 'on' : ''}" data-th="-1"><b>Tutti gli stili</b><small>${twNum(all)} mazzi · le carte più giocate con ${esc(twShort())}</small></button>
      ${themes.map((t, i) => `<button class="thpill ${tw.theme?.slug === t.slug ? 'on' : ''}" data-th="${i}"><b>${esc(t.name)}</b><small>${twNum(t.count)} mazzi</small><i><u style="width:${(t.count / max) * 100}%"></u></i></button>`).join('')}
    </div>
    ${p.fallback ? '' : `<p class="note">Con meno di ${min} mazzi di bracket ${tw.n} per uno stile, uso tutti i mazzi di quello stile e tolgo le carte che il bracket ${tw.n} non ammette.</p>`}`;
  }
  const txt = !p || p.loading || p.error ? ''
    : p.fallback ? `EDHREC non ha mazzi di bracket ${tw.n} con questo comandante: uso tutti i suoi mazzi e tolgo le carte che il bracket ${tw.n} non ammette.`
      : p.numDecks < min ? `Solo ${twNum(p.numDecks)} mazzi di bracket ${tw.n} su EDHREC: uso tutti i mazzi di questo comandante e tolgo le carte che il bracket ${tw.n} non ammette.`
        : `${twNum(p.numDecks)} mazzi di bracket ${tw.n} su EDHREC. Gli stili sono i temi che EDHREC ha per questo comandante.`;
  return `${twTop('Scegli lo stile', 'Passo 3 di 5')}
  <div class="cf-body">
  <div class="spanel"><div class="thero"><img src="${esc(c0.img)}" alt=""><div><b>${esc(tw.pick.cards.map((c) => frontFace(c.name)).join(' + '))}</b>
    <span class="pips">${identityHtml(ci)}</span><span>${txt}</span></div></div></div>
  ${body}
  </div>${twBar(twBack, tw.theme ? 'Avanti' : 'Scegli uno stile', !tw.theme)}`;
}

// ----- passo 4: obiettivi -----
const twDataKey = () => `${twCmdKey()}|${tw.theme.slug}`;
async function twLoadData() {
  const key = twDataKey();
  if (tw.datas.has(key)) return;
  const d = { loading: true };
  tw.datas.set(key, d);
  try {
    Object.assign(d, await tailorData({ slug: tw.pick.slug, n: tw.n, theme: tw.theme, fallback: tw.cmdPages.get(twCmdKey()).fallback, ci: twIdentity(tw.pick.cards) }));
  } catch (e) {
    d.error = edhError(e);
  }
  d.loading = false;
  if (!d.error) d.targets = { ...(d.avgTargets || defaultTargets()) };
  if (tw?.step === 4) renderTailor();
}
// Carte candidate e mazzo medio per bracket n + stile (theme = { slug, decks }), dalle pagine EDHREC.
// Pochi mazzi di questo bracket per lo stile (o fallback): si usano tutti i mazzi dello stile (le regole del bracket valgono comunque).
// ci = identità di colore, per le terre base quando EDHREC non ha il mazzo medio.
// → { inBracket, page, numDecks, idx, avg, pool, avgTargets (null senza mazzo medio) }
async function tailorData({ slug, n, theme, fallback, ci }) {
  const d = {};
  const tail = theme.slug ? `/${theme.slug}` : '';
  d.inBracket = !fallback && theme.decks >= CONFIG.TAILOR_MIN_DECKS;
  const where = (base) => (d.inBracket ? `${base}/${slug}/${BRACKET_SUBS[n]}${tail}` : `${base}/${slug}${tail}`);
  let json;
  try { json = await twGet(where('commanders')); } catch (e) {
    if (!d.inBracket) throw e;
    d.inBracket = false;
    json = await twGet(where('commanders'));
  }
  d.page = parsePage(json);
  d.numDecks = d.page.numDecks || theme.decks;
  d.idx = pageIndex(d.page);
  try { d.avg = parseAverageDeck(await twGet(where('average-decks'))); } catch { d.avg = []; }
  const names = [...d.idx.values()].sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0)).slice(0, CONFIG.FILL_POOL).map((c) => c.name);
  // Senza mazzo medio: le terre base dei colori del comandante, per completare le terre a giro.
  const basics = ci.length ? ci.map((c) => ({ W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }[c])) : ['Wastes'];
  // senza doppioni: le carte del mazzo medio sono quasi tutte anche tra le più giocate (v49)
  const seen = new Set();
  d.pool = (await edhFetchCards([...names, ...d.avg.map((a) => a.name), ...(d.avg.length ? [] : basics)]))
    .filter((c) => !seen.has(c.name) && seen.add(c.name));
  if (!d.avg.length) d.avg = basics.map((name) => ({ name, qty: 0 }));
  // obiettivi = il più alto tra mazzo medio e stima dalla pagina (v50: il mazzo medio ha spesso 0 tutor)
  d.avgTargets = d.avg.some((a) => a.qty) ? mergeTargets(averageTargets(d.avg, (x) => edhCards.get(x), catsOf), pageTargets(d.pool, d.idx, catsOf)) : null;
  return d;
}
function twStep4() {
  const d = tw.datas.get(twDataKey());
  if (!d) twLoadData();
  const ready = d && !d.loading && !d.error && d.targets;
  let body;
  if (!d || d.loading) body = '<div class="spanel"><p class="empty">Preparo le carte da EDHREC…</p></div>';
  else if (d.error) body = `<div class="spanel"><p class="empty">${esc(d.error)}</p><p class="empty"><button class="btn ghost" data-tw="retry4">Riprova</button></p></div>`;
  else {
    const th = tw.theme.slug ? ` ${tw.theme.name}` : '';
    const who = `${twShort()}${th}`;
    const avg = d.avgTargets;
    const hint = avg
      ? `Si parte dalla media dei mazzi ${esc(who)} ${d.inBracket ? `di bracket ${tw.n}` : 'di tutti i bracket'}. Puoi cambiarle: il resto lo riempio con le carte più in sinergia, poi con le più giocate.`
      : 'EDHREC non ha un mazzo medio per questa scelta: si parte dalle fasce consigliate. Il resto lo riempio con le carte più in sinergia, poi con le più giocate.';
    body = `${twBudgetHtml(d)}${tw.n >= 4 ? twCloseHtml(d) : ''}${tw.n === 4 ? twFastHtml(d) : ''}<div class="spanel"><h4>Quante carte per funzione</h4><p class="hint">${hint}</p>
      ${FILL_KEYS.map((k) => {
        const tg = d.targets[k];
        const ref = avg ? avg[k] : tg;
        const max = Math.max(ref, tg, 4) * 1.4;
        return `<div class="goal"><span class="gl">${esc(FILL_LABEL[k])}<small>${avg ? `media dei mazzi${esc(th)}: ${avg[k]}` : 'fascia consigliata'}</small></span>
          <span class="stp ${avg && tg !== avg[k] ? 'chg' : ''}"><button data-goal="${k}" data-d="-1" aria-label="Meno">−</button><b>${tg}</b><button data-goal="${k}" data-d="1" aria-label="Più">+</button></span>
          <span class="gbar"><span class="tg" style="left:${Math.min(100, (tg / max) * 100)}%"></span>${avg && tg !== avg[k] ? `<span class="av" style="left:${(avg[k] / max) * 100}%"></span>` : ''}</span></div>`;
      }).join('')}
      ${avg && FILL_KEYS.some((k) => d.targets[k] !== avg[k]) ? '<button class="btn link reset" data-tw="reset">Ripristina la media</button>' : ''}</div>`;
  }
  return `${twTop('Obiettivi', 'Passo 4 di 5')}<div class="cf-body">${body}</div>${twBar(twBack, 'Crea l\'anteprima', !ready)}`;
}

// ----- passo 5: anteprima -----
const TW_TYPES = ['Creature', 'Instant', 'Sorcery', 'Artifact', 'Enchantment', 'Planeswalker', 'Battle', 'Land', 'Other'];
let twSbDown = false; // Spellbook non ha risposto: per questa creazione si usano le combo EDHREC
const twBuildKey = () => `${twDataKey()}|${JSON.stringify(tw.datas.get(twDataKey()).targets)}|${twEd().v}|${tw.budget.total}|${tw.budget.per}|${tw.close.get(twDataKey()) || ''}|${tw.fast.get(twDataKey()) ?? ''}`;
// ----- budget (v55, bozzetto in bozzetti/budget/) -----
const twBudgetOn = () => !!(tw.budget.total || tw.budget.per);
const eur0 = (v) => euro(Math.round(v)).replace(',00', '');
// Stampe più economiche delle candidate (una volta per bracket + comandante + stile): d.cheapPool = candidate con
// quelle stampe. Se Scryfall non risponde restano le stampe di sempre (d.cheapFail).
function twCheap(d) {
  d.cheapP ||= (async () => {
    try {
      const ids = [...new Set(d.pool.filter((c) => !isBasic(c) && c.oracle_id).map((c) => c.oracle_id))];
      const cheap = await api.cheapestPrints(ids);
      d.cheapPool = d.pool.map((c) => { const x = cheap.get(c.oracle_id); return x && x.name === c.name ? x : c; });
    } catch { d.cheapPool = d.pool; d.cheapFail = true; }
  })();
  return d.cheapP;
}
const twPool = (d) => (twBudgetOn() && d.cheapPool) || d.pool;
// Quanto costerebbero le 99 carte senza budget (stampe più economiche, combo non controllate), per il passo 4.
// v60: restituisce la promessa del calcolo in corso, così twBuild può aspettarlo (serve al mana veloce).
function twEstimate(d) {
  const key = JSON.stringify(d.targets);
  if (d.est?.key === key) return Promise.resolve();
  if (d.estKey === key) return d.estP;
  d.estKey = key;
  d.estP = (async () => {
    await twCheap(d);
    const b = await buildTailored({ commanders: tw.pick.cards, n: tw.n, targets: { ...d.targets }, pool: d.cheapPool, idx: d.idx, avg: d.avg, catsOf });
    if (!tw || d.estKey !== key) return;
    d.est = { key, value: b.deck.cards.reduce((s, c) => s + cardPrice(c) * c.qty, 0), have: new Set([...tw.pick.cards, ...b.deck.cards].map((c) => front(c.name))) };
    if (tw.step === 4 && tw.datas.get(twDataKey()) === d) renderTailor();
  })();
  return d.estP;
}
function twBudgetHtml(d) {
  const B = tw.budget;
  const est = d.est?.key === JSON.stringify(d.targets) ? d.est.value : null;
  if (est == null) twEstimate(d);
  const pill = (attr, v, label, on) => `<button class="${on ? 'on' : ''}" data-${attr}="${v}">${label}</button>`;
  const other = B.total && !CONFIG.BUDGET_TOTALS.includes(B.total);
  return `<div class="spanel bgp"><h4>Budget</h4>
    <p class="hint">Quanto vuoi spendere per le 99 carte (il comandante non conta). ${est != null ? `Con le carte più giocate il mazzo costerebbe circa <b>${eur0(est)}</b>.` : 'Calcolo quanto costerebbe con le carte più giocate…'}</p>
    <div class="bgl">Tutto il mazzo</div>
    <div class="bgpills">${pill('bt', 0, 'Nessun limite', !B.total)}${CONFIG.BUDGET_TOTALS.map((v) => pill('bt', v, `${v} €`, B.total === v)).join('')}${pill('bt', -1, other ? `Altro: ${B.total} €` : 'Altro…', other)}</div>
    <div class="bgl">Al massimo per carta</div>
    <div class="bgpills">${pill('bp', 0, 'Nessuno', !B.per)}${CONFIG.BUDGET_PER_CARD.map((v) => pill('bp', v, `${v} €`, B.per === v)).join('')}</div>
    <p class="hint small">Se una carta costa troppo la sostituisco con una più economica che fa cose simili (stessa funzione, testo e costo vicini). Prezzi Cardmarket da Scryfall, della stampa più economica${d.cheapFail ? ' (ora Scryfall non risponde: uso la stampa più comune)' : ''}.</p></div>`;
}
// ----- combo per chiudere (v57, bracket 4–5, bozzetto in bozzetti/combo-chiusura/) -----
// Combo EDHREC del comandante che vincono, con i pezzi ammessi dal bracket (closingCombos); d.close = proposte,
// d.closeWins = tutte quelle che vincono (per dire se il mazzo ne ha già). Scelta in tw.close (chiave = bracket +
// comandante + stile → comboKey), parte da "Nessuna" (scelta di Rabbit).
function twCloseData(d) {
  d.closeP ||= (async () => {
    try {
      const combos = await api.edhrecCombos(tw.pick.cards.map((c) => c.name));
      const wins = combos.filter(isWinCombo);
      const byName = new Map();
      d.pool.forEach((c) => { if (!byName.has(front(c.name))) byName.set(front(c.name), c); });
      const need = [...new Set(wins.flatMap((c) => c.cards))].filter((n) => !byName.has(n) && !tw.pick.cards.some((x) => front(x.name) === n));
      if (need.length) (await api.collection(need.map((name) => ({ name })))).found.forEach((c) => byName.set(front(c.name), c));
      d.closeWins = wins;
      d.close = closingCombos(wins, { commanders: tw.pick.cards, cardOf: (n) => byName.get(n) || null, inc: (c) => lookup(d.idx, c.name)?.inclusion ?? 0, n: tw.n });
    } catch { d.close = []; d.closeWins = []; d.closeFail = true; }
    if (tw?.step === 4 && tw.datas.get(twDataKey()) === d) renderTailor();
  })();
  return d.closeP;
}
const twCloseSel = (d = tw.datas.get(twDataKey())) => (d?.close || []).find((c) => comboKey(c) === tw.close.get(twDataKey())) || null;
const twCloseDots = (c) => `<span class="pcs">${c.cards.map((n) => `<img src="${esc((c.pieces.find((x) => front(x.name) === n) || tw.pick.cards.find((x) => front(x.name) === n))?.art || '')}" alt="" loading="lazy">`).join('')}</span>`;
const twCloseName = (c) => c.cards.map((n) => { const p = c.pieces.find((x) => front(x.name) === n); return p ? gcName(p, esc(n)) : esc(n); }).join(' + ');
function twCloseHtml(d) {
  if (!d.close) twCloseData(d);
  const who = `${twShort()}${tw.theme.slug ? ` ${tw.theme.name}` : ''}`;
  const have = d.est?.key === JSON.stringify(d.targets) ? d.est.have : null;
  const already = have && d.closeWins ? d.closeWins.filter((c) => c.cards.every((n) => have.has(n))) : null;
  const sel = tw.close.get(twDataKey()) || '';
  const opt = (k, body) => `<button class="ccopt ${k === sel ? 'on' : ''}" data-cc="${esc(k)}"><span class="rad"></span>${body}</button>`;
  const body = !d.close ? '<p class="hint">Cerco le combo su EDHREC…</p>'
    : d.closeFail ? '<p class="hint">EDHREC ora non risponde: niente combo da proporre.</p>'
      : `${already == null ? '' : already.length
        ? `<p class="ccal">${ICON.check}<span>Con le carte più giocate il mazzo ne ha già ${already.length === 1 ? 'una' : already.length}: <b>${esc(already[0].cards.join(' + '))}</b>${already.length > 1 ? ` e ${already.length === 2 ? 'un\'altra' : `altre ${already.length - 1}`}` : ''}.</span></p>`
        : '<p class="ccal no">Con le carte più giocate il mazzo non ha combo che vincono la partita.</p>'}
      ${opt('', '<span class="cct"><b>Nessuna</b><span>Decidono le carte più giocate</span></span>')}
      ${d.close.map((c) => opt(comboKey(c), `${twCloseDots(c)}<span class="cct"><b>${twCloseName(c)}</b><span>${esc(comboText(c.results))}</span><small>${have && c.cards.every((n) => have.has(n)) ? '<i class="ccin">C\'è già</i>' : ''}${comboSize(c)} carte · nel ${c.inc}% dei mazzi${c.gc ? ` · ${c.gc} Game Changer` : ''}</small></span>`)).join('')}
      ${d.close.length ? '<p class="hint small">La percentuale è quella del pezzo meno giocato. I pezzi della combo restano nel mazzo anche rifacendolo, e contano nei Game Changer del bracket.</p>'
        : '<p class="hint small">Tra le combo EDHREC del comandante nessuna che vince la partita ha tutti i pezzi ammessi dal bracket.</p>'}`;
  return `<div class="spanel ccp"><h4>Combo per chiudere</h4>
    <p class="hint">Nel bracket ${tw.n} le combo sono ammesse. Posso mettere nel mazzo i pezzi di una combo che vince la partita, tra le più giocate nei mazzi ${esc(who)}.</p>${body}</div>`;
}
// ----- mana veloce (v60, solo bracket 4, l'unico che lo limita; bozzetto in bozzetti/mana-veloce/) -----
// Nel bracket 5 niente riquadro (scelta di Rabbit): non c'è limite e i mazzi cEDH ne giocano già 9 o più.
// Di partenza il mazzo ha il mana veloce che entra con le carte più giocate (d.est, la stima del Budget); con − / + si
// sceglie quanto metterne (tw.fast, chiave = bracket + comandante + stile; senza voce = come di partenza). Le carte
// scelte entrano bloccate e fanno posto ai Game Changer meno giocati; le altre di mana veloce restano fuori.
function twFastInfo(d) {
  if (d.est?.key !== JSON.stringify(d.targets)) return null;
  const inc = (c) => lookup(d.idx, c.name)?.inclusion ?? 0;
  const pool = twPool(d);
  const list = fastList(pool, inc);
  const max = Math.min(fastMax(tw.n), list.length);
  const base = new Set(list.filter((c) => d.est.have.has(front(c.name))).map((c) => c.name));
  const auto = Math.min(base.size, max);
  const want = Math.min(tw.fast.get(twDataKey()) ?? auto, max);
  const { pick, drop } = fastChoice(list, base, want);
  const cmd = new Set(tw.pick.cards.map((c) => front(c.name)));
  const byName = new Map();
  pool.forEach((c) => { if (!byName.has(front(c.name))) byName.set(front(c.name), c); });
  const gcHave = [...d.est.have].filter((n) => !cmd.has(n) && gameChanger({ name: n }) && gameChanger({ name: n }) !== 'fast').map((n) => byName.get(n) || { name: n });
  const cmdGc = tw.pick.cards.filter(gameChanger).length;
  const room = gcMakeRoom(gcHave, pick.length, tw.n, inc, cmdGc);
  const avgN = (d.avg || []).filter((a) => a.qty && gameChanger({ name: a.name }) === 'fast').length;
  return { inc, list, max, base, auto, want, pick, drop, room, gcHave, cmdGc, avgN,
    add: pick.filter((c) => !base.has(c.name)), out: list.filter((c) => base.has(c.name) && !pick.some((p) => p.name === c.name)) };
}
const twFastPiece = (c) => !!tw.build?.fast?.has(c.name);
function twFastSub(c) {
  if (mainType(c) === 'Land') return 'Terra';
  if ((catsOf(c) || []).includes('rocks')) return 'Roccia di mana';
  return TYPE_NAMES[mainType(c)]?.replace(/i$/, 'o') || 'Artefatto';
}
function twFastHtml(d) {
  const who = `${twShort()}${tw.theme.slug ? ` ${tw.theme.name}` : ''}`;
  const L = BRACKET_LIMITS[tw.n];
  const rule = `Nel bracket ${tw.n} puoi avere ${L.gc} Game Changer, di cui al massimo ${L.fast} di mana veloce.`;
  const f = twFastInfo(d);
  if (!f) return `<div class="spanel fmp"><h4>Mana veloce</h4><p class="hint">${rule} Calcolo quanto ne ha il mazzo con le carte più giocate…</p></div>`;
  if (!f.list.length) return `<div class="spanel fmp"><h4>Mana veloce</h4><p class="hint">${rule} Nei mazzi ${esc(who)} su EDHREC nessuno gioca carte di mana veloce.</p></div>`;
  const full = f.gcHave.length + f.cmdGc >= L.gc;
  const names = (a) => a.map((c) => `<b>${esc(frontFace(c.name))}</b>`).join(', ');
  const baseCards = f.list.filter((c) => f.base.has(c.name));
  const now = !baseCards.length
    ? `Con le carte più giocate il mazzo non ne ha${full ? `: i posti vanno a tutor e carte di vantaggio, più giocate nei mazzi ${esc(who)}` : ''}.`
    : `Con le carte più giocate il mazzo ne ha ${baseCards.length === 1 ? 'una' : baseCards.length}: ${names(baseCards)}.`;
  const pct = (c) => `nel ${f.inc(c)}% dei mazzi`;
  const row = (c, sub, cls = '') => `<div class="fmr ${cls}">${c.art ? `<img src="${esc(c.art)}" alt="" loading="lazy">` : '<i class="noart"></i>'}<span class="t"><b>${gcName(c, esc(frontFace(c.name)))}</b><small>${esc(sub)}</small></span></div>`;
  const chg = f.want !== f.auto;
  const max = Math.max(3, f.max);
  let body = '';
  if (!chg) {
    const next = f.want < f.max ? f.list.find((c) => !f.base.has(c.name)) : null;
    const room = next ? gcMakeRoom(f.gcHave, f.want + 1, tw.n, f.inc, f.cmdGc)[0] : null;
    if (next) body = `<p class="fmnext">Alzando, entra per primo <b>${esc(frontFace(next.name))}</b> (${pct(next)})${room ? ` al posto di <b>${esc(frontFace(room.name))}</b> (${f.inc(room)}%), il Game Changer meno giocato tra quelli scelti` : ''}.</p>`;
  } else {
    body = `<div class="fml">${f.add.length ? `<div class="fmh">Entrano</div>${f.add.map((c) => row(c, `${twFastSub(c)} · ${pct(c)}`)).join('')}` : ''}
      ${f.out.length ? `<div class="fmh">Escono</div>${f.out.map((c) => row(c, `${twFastSub(c)} · ${pct(c)}`, 'out')).join('')}` : ''}
      ${f.room.length ? `<div class="fmh">Fanno posto</div>${f.room.map((c) => row(c, `${GC_CATS[gameChanger(c)] || 'Game Changer'} · ${pct(c)}`, 'out')).join('')}` : ''}</div>`;
  }
  const gcTot = f.gcHave.length - f.room.length + f.pick.length + f.cmdGc;
  const bar = `<div class="gcount">${Array.from({ length: L.gc }, (_, i) => `<i class="${i < f.pick.length ? 'f' : i < gcTot ? '' : 'e'}"></i>`).join('')}</div>`;
  const tot = `Game Changer: ${gcTot} su ${L.gc}`;
  return `<div class="spanel fmp"><h4>Mana veloce</h4><p class="hint">${rule} ${now}</p>
    <div class="goal"><span class="gl">Mana veloce<small>media dei mazzi: ${f.avgN} · di partenza: ${f.auto}</small></span>
      <span class="stp ${chg ? 'chg' : ''}"><button data-fast="-1" aria-label="Meno">−</button><b>${f.want}</b><button data-fast="1" aria-label="Più">+</button></span>
      <span class="gbar"><span class="tg" style="left:${(f.want / max) * 100}%"></span>${f.avgN !== f.want ? `<span class="mav" style="left:${(Math.min(f.avgN, max) / max) * 100}%"></span>` : ''}</span></div>
    ${body}${bar}<p class="hint small">${tot}${f.pick.length ? `, ${f.pick.length} di mana veloce (in oro)` : ''}. Entrano i più giocati nei mazzi ${esc(who)}; restano nel mazzo anche rifacendolo. Il mana veloce fa arrivare prima il comandante e le combo: lo vedi nella Velocità stimata dell'anteprima.</p></div>`;
}
// Riquadro dell'anteprima: carte intere dei pezzi e cosa fa.
function twCloseRes(c) {
  const img = (n) => (c.pieces.find((x) => front(x.name) === n) || tw.pick.cards.find((x) => front(x.name) === n))?.img || '';
  const isCmd = (n) => tw.pick.cards.some((x) => front(x.name) === n);
  tw.closeShown = c.cards.map((n) => c.pieces.find((x) => front(x.name) === n) || tw.pick.cards.find((x) => front(x.name) === n)).filter(Boolean);
  return `<div class="spanel ccres"><div class="sp-h"><span class="st">Combo per chiudere</span><span class="r">${comboSize(c)} carte</span></div>
    <div class="cccards">${c.cards.map((n, i) => `<button class="ccc" data-ccard="${i}"><img src="${esc(img(n))}" alt="${esc(n)}" loading="lazy"><span>${isCmd(n) ? 'Comandante' : 'Nel mazzo'}</span></button>`).join('')}</div>
    <div class="cbh">Cosa fa</div><ul class="cbres">${comboResults(c.results).slice(0, 3).map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
    <p class="snote">La giocano molti mazzi ${esc(twShort())} di bracket ${tw.n} (il pezzo meno giocato è nel ${c.inc}%). Nella lista i pezzi hanno «Combo per chiudere» e il lucchetto: restano anche se rifai il mazzo. Come si fa passo per passo lo trovi nella sezione Combo del mazzo creato.</p></div>`;
}
const twClosePiece = (c) => tw.build?.close?.pieces.some((p) => p.name === c.name);

// v54, anteprima su cui lavorare (bozzetto in bozzetti/anteprima/): modifiche dell'utente per bracket + comandante + stile.
// locked: nome → { card, why, p, swap? } (bloccate e scambiate: restano rifacendo il mazzo);
// excl: nome → { card, p } (escluse: con p ancora nel mazzo, barrate, finché non si rifà; poi in "Escluse da te");
// back: nomi rimessi da "Escluse da te"; p = modifica non ancora applicata; v cresce a ogni "Rifai il mazzo".
function twEd() {
  const k = twDataKey();
  if (!tw.edits.has(k)) tw.edits.set(k, { locked: new Map(), excl: new Map(), back: new Set(), v: 0 });
  return tw.edits.get(k);
}
function twPending() {
  const e = twEd();
  const L = [...e.locked.values()].filter((x) => x.p);
  return { swap: L.filter((x) => x.swap).length, lock: L.filter((x) => !x.swap).length,
    excl: [...e.excl.values()].filter((x) => x.p).length, back: e.back.size };
}
const twPendingN = (p = twPending()) => p.swap + p.lock + p.excl + p.back;
// Alternative per "Scambia": carte EDHREC non nel mazzo della stessa funzione (o dello stesso tipo), terre con terre,
// ammesse dal bracket (né tra quelle fuori per il bracket, né Game Changer oltre il limite), dalle più giocate.
function twAlts(c) {
  const B = tw.build;
  const e = twEd();
  const out = new Set([...B.deck.cards, ...tw.pick.cards, ...B.blocked.map((b) => b.card), ...[...e.excl.values()].map((x) => x.card)].map((x) => x.name));
  const a = B.plan.add.find((x) => x.card.name === c.name);
  const key = FILL_LABEL[a?.why] ? a.why : (catsOf(c) || []).find((k) => FILL_LABEL[k]) || null;
  const gcLeft = BRACKET_LIMITS[tw.n].gc - [...tw.pick.cards, ...B.deck.cards].filter((x) => x.name !== c.name && gameChanger(x)).length;
  const isLand = (x) => mainType(x) === 'Land';
  const inc = (x) => lookup(B.idx, x.name)?.inclusion ?? 0;
  const seen = new Set();
  const list = twPool(tw.datas.get(twDataKey()))
    .filter((x) => !out.has(x.name) && !seen.has(x.name) && seen.add(x.name) && !isBasic(x) && isLand(x) === isLand(c))
    .filter((x) => !tw.budget.per || cardPrice(x) <= tw.budget.per)
    .filter((x) => (key ? (catsOf(x) || []).includes(key) : mainType(x) === mainType(c)))
    .filter((x) => !gameChanger(x) || gcLeft > 0)
    .sort((x, y) => inc(y) - inc(x)).slice(0, CONFIG.TAILOR_SWAP_ALTS);
  return { key, list };
}
async function twBuild() {
  const d = tw.datas.get(twDataKey());
  const key = twBuildKey();
  if (tw.building === key) return;
  tw.building = key;
  tw.name ||= tailoredName(tw.pick.cards, tw.theme.slug ? tw.theme.name : '');
  twSbDown = false;
  let src = 'sb';
  let edh = null;
  const names = tw.pick.cards.map((c) => c.name);
  const findCombos = async (deck) => {
    if (!twSbDown) {
      try { return (await api.spellbookCombos(deck)).list; } catch { twSbDown = true; }
    }
    src = 'edh';
    edh ||= await api.edhrecCombos(names);
    return edh;
  };
  const e = twEd();
  if (twBudgetOn()) await twCheap(d);
  // v57: i pezzi della combo per chiudere entrano bloccati (con la stampa più economica se c'è un budget)
  const close = tw.n >= 4 ? twCloseSel(d) : null;
  const pool = twPool(d);
  const pieces = close ? close.pieces.filter((p) => !e.locked.has(p.name)).map((p) => pool.find((x) => x.name === p.name) || p) : [];
  const pn = new Set(pieces.map((p) => p.name));
  // v60: mana veloce scelto negli Obiettivi: entra bloccato, il resto del mana veloce resta fuori
  let fast = null;
  if (tw.n === 4 && tw.fast.has(twDataKey())) {
    await twEstimate(d);
    if (!tw || tw.building !== key) return;
    const f = twFastInfo(d);
    if (f) fast = { pick: f.pick.filter((c) => !e.locked.has(c.name) && !pn.has(c.name)), drop: f.drop.filter((n) => !pn.has(n) && !e.locked.has(n)) };
  }
  const fn = new Set((fast?.pick || []).map((c) => c.name));
  const b = await buildTailored({ commanders: tw.pick.cards, n: tw.n, targets: { ...d.targets }, pool, idx: d.idx, avg: d.avg, catsOf, findCombos,
    locked: [...[...e.locked.values()].map((x) => x.card), ...pieces, ...(fast?.pick || [])],
    excluded: [...e.excl.keys()].filter((n) => !pn.has(n) && !fn.has(n)).concat(fast?.drop || []), budget: twBudgetOn() ? { ...tw.budget } : null });
  if (!tw || tw.building !== key) return;
  tw.building = '';
  tw.redo = false;
  tw.swapOpen = '';
  e.locked.forEach((x) => { x.p = false; });
  e.excl.forEach((x) => { x.p = false; });
  e.back.clear();
  // v58: velocità stimata come in Controlli (stessa simulazione); con le combo controllate entra nel bracket dell'app.
  await new Promise((r) => setTimeout(r, 30));
  if (!tw || tw.building) return;
  const known = Array.isArray(b.combos);
  const speed = simulate({ deck: { ...b.deck, commanders: tw.pick.cards }, combos: known ? deckCombos(b.deck, b.combos) : [], games: CONFIG.BRACKET_GAMES });
  if (known) b.report = bracketReport(b.deck, b.combos, speed);
  tw.build = { ...b, key, src: b.checked ? src : null, idx: d.idx, numDecks: d.numDecks, inBracket: d.inBracket, close, fast: fn, speed, speedKnown: known };
  if (tw.step === 5) renderTailor();
}
// Nome nelle righe con la sigla GC dorata se la carta è un Game Changer (v51: anteprime del su misura e Controlli).
// v53: anche la sigla rossa "Bandita" per le carte bandite in Commander.
const cardBadges = (c) => `${c.legal === 'banned' ? '<span class="banb">Bandita</span>' : ''}${gameChanger(c) ? '<span class="gcb">GC</span>' : ''}`;
const gcName = (c, html) => { const b = cardBadges(c); return b ? `<span class="nt">${html}</span>${b}` : html; };
// Perché la carta è nel mazzo creato (v51, bozzetto in bozzetti/perche/): motivo di planFill + sinergia EDHREC.
function twWhy(c) {
  if (twClosePiece(c)) {
    const others = tw.build.close.cards.filter((n) => n !== front(c.name)).map((n) => n.split(',')[0]);
    return `Combo per chiudere · con ${others.join(', ')}`;
  }
  if (twFastPiece(c)) return 'Mana veloce · scelto da te';
  const L = twEd().locked.get(c.name);
  if (L?.why) return L.why;
  const bs = tw.build.budget?.swaps.find((x) => x.in.name === c.name);
  if (bs) return `Più economica · al posto di ${frontFace(bs.out.name)}`;
  const m = lookup(tw.build.idx, c.name) || {};
  const a = tw.build.plan.add.find((x) => x.card.name === c.name) || {};
  const syn = m.synergy != null && m.synergy >= CONFIG.FILL_SYNERGY_MIN ? `sinergia +${m.synergy}` : '';
  const inAvg = (tw.datas.get(twDataKey())?.avg || []).some((x) => x.name === c.name);
  if (a.why === 'basic') {
    // v56: terre base divise sui colori
    const M = tw.build.mana;
    const k = M?.ids.find((x) => BASIC_OF[x] === c.name);
    return k ? `Terra base · ${COLOR_NAMES[k].toLowerCase()} ${Math.round(M.share[k] * 100)}% dei costi` : 'Terra base · come il mazzo medio';
  }
  if (a.why === 'land') return `Terra${m.inclusion != null ? ` · nel ${m.inclusion}% dei mazzi${syn ? `, ${syn}` : ''}` : inAvg ? ' · nel mazzo medio' : ''}`;
  if (a.why === 'syn') return `Alta ${syn}`;
  if (a.why === 'pop') return inAvg ? 'Nel mazzo medio' : 'Tra le più giocate';
  if (FILL_LABEL[a.why]) return `${FILL_LABEL[a.why]}${syn ? ` · ${syn}` : ''}`;
  return '';
}
// Azioni dello swipe nell'anteprima (v54): [azione, icona, testo, classe].
const TW_ACTS = {
  swap: ['swap', 'swap', 'Scambia', 'a-swp'], lock: ['lock', 'lock', 'Blocca', 'a-lck'], unlock: ['unlock', 'unlock', 'Sblocca', 'a-lck'],
  excl: ['excl', 'ban', 'Escludi', 'a-del'], back: ['back', 'undo', 'Rimetti', 'a-copy'],
};
const twActs = (c, acts) => `<div class="acts">${acts.map((a) => { const [k, ic, t, cl] = TW_ACTS[a]; return `<button class="${cl}" data-ta="${k}" data-n="${esc(c.name)}">${ICON[ic]}${t}</button>`; }).join('')}</div>`;
function twRow(c, i, sec) {
  const m = lookup(tw.build.idx, c.name);
  const e = twEd();
  const out = e.excl.get(c.name)?.p;
  const piece = twClosePiece(c) || twFastPiece(c);
  const lock = piece || e.locked.has(c.name);
  const why = out ? 'Esclusa · tocca per rimetterla' : twWhy(c);
  // le terre base non si bloccano né si scambiano: le loro quantità seguono il mazzo medio
  // v57: i pezzi della combo per chiudere nemmeno (si cambiano dagli Obiettivi)
  const acts = isBasic(c) || piece ? [] : out ? ['back'] : ['swap', lock ? 'unlock' : 'lock', 'excl'];
  return `<div class="rwrap ${lock ? 'tlock' : ''} ${out ? 'tout' : ''}">${acts.length ? twActs(c, acts) : ''}<button class="crow tall" data-sec="${sec}" data-i="${i}">
    ${c.art ? `<img class="rart" loading="lazy" src="${esc(c.art)}" alt="">` : ''}<i class="edge" style="background:${edgeColor(c)}"></i>
    <span class="mid"><span class="nm">${c.qty > 1 ? `<span class="q">${c.qty}×</span>` : ''}${gcName(c, esc(frontFace(displayName(c))))}${lock ? `<span class="tlk">${ICON.lock}</span>` : ''}</span><span class="sub">${esc(subtypeOf(c))}</span>${why ? `<span class="whyp">${esc(why)}</span>` : ''}</span>
    <span class="rt"><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span>${m?.inclusion != null ? `<span class="ipct">${m.inclusion}%</span>` : ''}</span></button></div>
    ${tw.swapOpen === c.name ? twSwapHtml(c) : ''}`;
}
// Striscia "Al posto di …" sotto la riga: carte intere con percentuale e sinergia, il pulsante le mette al posto della carta.
function twSwapHtml(c) {
  const { key, list } = twAlts(c);
  tw.altsShown = list;
  const lab = key ? FILL_LABEL[key] : TYPE_NAMES[mainType(c)];
  const card = (x, i) => {
    const m = lookup(tw.build.idx, x.name) || {};
    return `<div class="icard"><button class="iimg" data-alt="${i}"><img loading="lazy" src="${esc(x.img || x.img_small)}" alt="${esc(x.name)}"></button>
      <div class="iinfo"><span class="inum">${m.inclusion != null ? `<b>${m.inclusion}%</b>` : ''}${m.synergy ? `<span class="${m.synergy > 0 ? 'pos' : 'neg'}">${m.synergy > 0 ? '+' : '−'}${Math.abs(m.synergy)}</span>` : ''}${cardBadges(x)}</span>
      <button class="addb" data-tsw="${i}" aria-label="Metti al posto di ${esc(frontFace(c.name))}">${ICON.swap}</button></div></div>`;
  };
  return `<div class="tswap"><div class="tsh"><span><b>Al posto di ${esc(frontFace(c.name))}</b><small>${esc(lab)} · le più giocate che non hai, adatte al bracket ${tw.n}${tw.budget.per ? ` e sotto ${tw.budget.per} €` : ''}</small></span>
    <button class="tsx" data-tw="swapclose" aria-label="Chiudi">${ICON.close}</button></div>
    ${list.length ? `<div class="gstrip">${list.map(card).join('')}</div>
    <p class="note">Tocca ${ICON.swap} sotto una carta per metterla al suo posto: resterà anche se rifai il mazzo.</p>` : '<p class="note">Tra le carte EDHREC non ce ne sono altre adatte.</p>'}</div>`;
}
// Riga di una carta esclusa (sezione "Escluse da te"): swipe → Rimetti.
function twOutRow(c, i) {
  const m = lookup(tw.build.idx, c.name);
  return `<div class="rwrap">${twActs(c, ['back'])}<button class="crow tall" data-xo="${i}">
    ${c.art ? `<img class="rart" loading="lazy" src="${esc(c.art)}" alt="">` : ''}<i class="edge" style="background:${edgeColor(c)}"></i>
    <span class="mid"><span class="nm">${gcName(c, esc(frontFace(displayName(c))))}</span><span class="sub">${esc(subtypeOf(c))}</span><span class="whyp">${esc(twEd().excl.get(c.name)?.swap ? `Scambiata con ${frontFace(twEd().excl.get(c.name).swap)}` : 'Esclusa da te')}</span></span>
    <span class="rt"><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span>${m?.inclusion != null ? `<span class="ipct">${m.inclusion}%</span>` : ''}</span></button></div>`;
}
const twGroups = () => TW_TYPES.map((k) => ({ k, list: tw.build.deck.cards.filter((c) => mainType(c) === k).sort((a, b) => a.cmc - b.cmc || a.name.localeCompare(b.name)) }))
  .filter((g) => g.list.length);
// Carte rimaste fuori per il bracket: quelle che molti mazzi giocano (almeno 5%) e quelle tolte per le combo.
const twBlocked = () => {
  const inc = (c) => lookup(tw.build.idx, c.name)?.inclusion ?? 0;
  return tw.build.blocked.filter((b) => b.with || inc(b.card) >= 5).sort((a, b) => inc(b.card) - inc(a.card)).slice(0, 10).map((b) => ({ ...b, inc: inc(b.card) }));
};
// Velocità stimata nell'anteprima (v58, bozzetto in bozzetti/velocita-sumisura/): riga nel riquadro del bracket e
// riquadro col grafico T1–T10, sempre nei bracket 4–5 (media del bracket), nei bracket 1–3 solo se il mazzo ha combo (soglia).
function twSpeed(B) {
  const sp = B.speed;
  if (!sp) return null;
  const [T, P] = CONFIG.BRACKET_FAST;
  const A = CONFIG.BRACKET_SPEED_AVG;
  const pct = (x) => Math.round(x * 100);
  const n = B.speedKnown ? deckCombos(B.deck, B.combos).length : 0;
  const t = pct(sp.comboBy[T] || 0);
  const hiB = tw.n >= 4;
  const nb = Math.min(tw.n, 5);
  const verdict = hiB ? speedCmp(t, nb) : '';
  const fact = !B.speedKnown ? 'velocità senza combo (non controllate)'
    : !n ? `velocità: nessuna combo nel mazzo${hiB ? '' : ', non alza il bracket'}`
      : hiB ? `velocità: ${verdict}`
        : t >= pct(P) ? `velocità: combo entro il turno ${T} nel ${t}%, da bracket 4` : `velocità: combo entro il turno ${T} nel ${t}%, sotto il ${pct(P)}%`;
  if (!hiB && !n) return { fact, html: '' };
  const cmdT = sp.cmdTurn ? `Comandante in campo in media al <b>turno ${Math.round(sp.cmdTurn)}</b>.` : '';
  const tail = 'Stessa stima di Controlli: partite in solitario, senza interazione degli avversari.';
  const head = `<div class="sp-h"><span class="st">Velocità stimata</span><span class="r">${CONFIG.BRACKET_GAMES} partite</span></div>`;
  if (!n) return { fact, html: `<div class="spanel vsp">${head}<div class="bnote">${B.speedKnown ? 'Nessuna combo nota con queste carte: la velocità si stima solo dalle combo.' : 'Combo non controllate: Spellbook ed EDHREC non rispondono.'}<br>${cmdT} ${tail}</div></div>` };
  const by = sp.comboBy.slice(1);
  const line = hiB ? A[nb] : P;
  const max = Math.max(...by, line * 1.6, P * 2);
  const html = `<div class="spanel vsp">${head}
    <div class="bchart">${by.map((x, i) => `<i class="${i === T - 1 ? 'hl' : ''}" style="--h:${(x / max) * 100}%"></i>`).join('')}
      <span class="thr" style="--t:${(line / max) * 100}%"><span>${hiB ? `media B${nb} · ${pct(line)}%` : `${pct(P)}%`}</span></span></div>
    <div class="bturns">${by.map((_, i) => `<span class="${i === T - 1 ? 'hl' : ''}">T${i + 1}</span>`).join('')}</div>
    <div class="bnote">Combo pronta entro il turno ${T} nel <b>${t}%</b> delle partite${hiB ? `: <b>${verdict}</b> (media ${pct(A[nb])}%).` : t >= pct(P) ? `: dal ${pct(P)}% in su, <b>da bracket 4</b>.` : `: sotto il ${pct(P)}%, non alza il bracket.`}<br>
    ${cmdT} ${tail}</div></div>`;
  return { fact, html };
}
function twStep5() {
  const B = tw.build?.key === twBuildKey() || (tw.redo && tw.build) ? tw.build : null;
  if (!B) {
    twBuild();
    return `${twTop('Anteprima', 'Passo 5 di 5')}<div class="cf-body"><div class="spanel"><p class="empty">Creo il mazzo e controllo le combo su Commander Spellbook…</p></div></div>
      ${twBar('<button class="bk" data-tw="back">Obiettivi</button>', 'Crea il mazzo', true)}`;
  }
  const r = B.report;
  const all = [...tw.pick.cards, ...B.deck.cards];
  const value = all.reduce((s, c) => s + cardPrice(c) * (c.qty || 1), 0);
  const count = tw.pick.cards.length + B.deck.cards.reduce((s, c) => s + c.qty, 0);
  const ok = tw.n <= 2 ? r.app <= 2 : r.app <= tw.n;
  const gcs = r.gc.map((x) => frontFace(x.card.name));
  const facts = [
    !gcs.length ? 'nessun Game Changer' : gcs.length <= 6 ? `${gcs.length} Game Changer (${gcs.join(', ')})`
      : `${gcs.length} Game Changer (${gcs.slice(0, 5).join(', ')} e altri ${gcs.length - 5})`,
    r.two.length ? `${r.two.length} combo da 2 carte` : 'nessuna combo da 2 carte',
    r.mld.length ? `${r.mld.length} ${r.mld.length === 1 ? 'carta' : 'carte'} di distruzione di terre` : 'niente distruzione di terre',
    r.extra.length ? `${r.extra.length} ${r.extra.length === 1 ? 'carta' : 'carte'} con turni extra` : 'niente turni extra',
  ];
  const spd = twSpeed(B);
  if (spd) facts.push(spd.fact);
  const check = B.src === 'sb' ? 'Combo controllate su Commander Spellbook'
    : B.src === 'edh' ? 'Spellbook non risponde: combo controllate con EDHREC' : 'Combo non controllate: Spellbook ed EDHREC non rispondono';
  const blk = twBlocked();
  tw.blkShown = blk;
  const combos = blk.filter((b) => b.with);
  const others = [...new Set(blk.filter((b) => !b.with).map((b) => b.why))];
  const noteParts = [
    combos.length ? `${combos.map((b) => frontFace(b.card.name)).join(' e ')} ${combos.length > 1 ? 'farebbero' : 'farebbe'} combo da 2 carte (con ${[...new Set(combos.flatMap((b) => b.with))].join(', ')})` : '',
    others.length ? `${combos.length ? 'le altre: ' : ''}${others.join(', ')}` : '',
  ].filter(Boolean);
  const who = `${twShort()}${tw.theme.slug ? ` ${tw.theme.name}` : ''}`;
  const groups = twGroups();
  tw.groups = groups;
  const ed = twEd();
  const outs = [...ed.excl.values()].filter((x) => !x.p).map((x) => x.card);
  tw.outShown = outs;
  const P = twPending();
  const pn = twPendingN(P);
  const pTxt = [P.swap && `${P.swap} ${P.swap === 1 ? 'scambiata' : 'scambiate'}`, P.lock && `${P.lock} ${P.lock === 1 ? 'bloccata' : 'bloccate'}`,
    P.excl && `${P.excl} ${P.excl === 1 ? 'esclusa' : 'escluse'}`, P.back && `${P.back} ${P.back === 1 ? 'rimessa' : 'rimesse'}`].filter(Boolean).join(' · ');
  const closedSec = (k) => !tw.open.has(k);
  return `${twTop('Anteprima', 'Passo 5 di 5')}
  <div class="cf-body">
  <div class="phero"><div class="bgart" style="background-image:${cssUrl(tw.pick.cards[0].art || '')}"></div>
    <button class="pcard" data-tw="cmdcard"><img class="card" src="${esc(tw.pick.cards[0].img)}" alt=""></button>
    <div class="ph"><button class="pname" data-tw="rename"><b>${esc(tw.name)}</b><span class="ed">${ICON.edit}Tocca per cambiare il nome</span></button>
    <div class="kv"><span><b>${count}</b>carte</span><span><b>${euro(Math.round(value)).replace(',00', '')}</b>valore</span><span><b>${twNum(B.numDecks)}</b>mazzi simili</span></div></div></div>
  <div class="spanel"><div class="res"><div class="big"><b>${tw.n}</b><span>${BRACKETS[tw.n].name}</span></div>
    <div class="rtx"><b>${ok ? `Rispetta il bracket ${tw.n}` : `Per l'app è bracket ${r.appLabel}`}</b><span>${esc(facts.join(', '))}.</span>
    <span class="ck">${B.src ? ICON.check : ''}${check}</span></div></div></div>
  ${B.close ? twCloseRes(B.close) : ''}
  ${spd?.html || ''}
  ${B.budget ? twBudgetRes(B) : ''}
  ${B.mana ? twManaHtml(B.mana) : ''}
  ${B.plan.left ? `<p class="note">Restano ${B.plan.left} posti liberi: tra le carte EDHREC non ce ne sono altre adatte al bracket e agli obiettivi.</p>` : ''}
  ${groups.map((g, gi) => {
    const sum = sectionSummary(g.list);
    return `<div class="lsec ${closedSec(g.k) ? 'closed' : ''}"><button class="sh" data-sec-t="${g.k}" aria-expanded="${!closedSec(g.k)}">
      <span class="st">${TYPE_NAMES[g.k]}</span><span class="sn">${sum.count}</span><span class="grow"></span>
      ${sum.top.length ? `<span class="fan">${[...sum.top].reverse().map((c) => `<img src="${esc(c.img_small || c.img)}" alt="">`).join('')}</span>` : ''}
      <span class="stot">${euro(sum.total)}</span><span class="chev">${ICON.chev}</span></button>
      <div class="panel">${g.list.map((c, i) => twRow(c, i, gi)).join('')}</div></div>`;
  }).join('')}
  ${B.budget?.swaps.length ? twDearHtml(B, who) : ''}
  ${blk.length ? `<div class="sec"><span class="st">Non entrano per il bracket</span><span class="sn">${blk.length}</span></div>
  <div class="blk">${blk.map((b, i) => `<button class="bk1" data-blk="${i}"><img src="${esc(b.card.img)}" alt="" loading="lazy"><span>${b.inc}% · ${b.with ? 'combo da 2 carte' : /^Game Changer/.test(b.why) ? 'Game Changer' : esc(b.why)}</span></button>`).join('')}</div>
  <p class="note">Le giocano molti mazzi ${esc(who)}, ma nel bracket ${tw.n} non sono ammesse${noteParts.length ? `: ${esc(noteParts.join('; '))}` : ''}.</p>` : ''}
  ${outs.length ? `<div class="sec"><span class="st">Escluse da te</span><span class="sn">${outs.length}</span></div>
  <div class="lsec"><div class="panel">${outs.map(twOutRow).join('')}</div></div><p class="note">Fai swipe a sinistra per rimetterle: rifacendo il mazzo potranno tornare.</p>` : ''}
  </div>${pn || tw.redo ? `<div class="tredo"><span><b>${tw.redo ? 'Rifaccio il mazzo…' : `${pn} ${pn === 1 ? 'modifica' : 'modifiche'}`}</b><small>${tw.redo ? 'Controllo anche le combo' : esc(pTxt)}</small></span>
    <button data-tw="redo" ${tw.redo ? 'disabled' : ''}>${ICON.flip}Rifai il mazzo</button></div>` : ''}
  ${twBar('<button class="bk" data-tw="back">Obiettivi</button>', 'Crea il mazzo', !!(pn || tw.redo))}`;
}

// Riquadro del budget nell'anteprima: spesa delle 99 carte contro il budget, sostituzioni fatte.
function twBudgetRes(B) {
  const R = B.budget;
  const lim = tw.budget.total;
  const n = R.swaps.length;
  const txt = [
    n ? `${n} ${n === 1 ? 'carta troppo cara sostituita' : 'carte troppo care sostituite'} con altre più economiche che fanno cose simili${tw.budget.per ? `, nessuna sopra ${tw.budget.per} €` : ''}.` : 'Nessuna carta da sostituire: il mazzo ci sta già.',
    R.over ? `Non ci sta del tutto: tra le carte EDHREC non ci sono altre sostitute più economiche (${eur0(R.over)} oltre).` : '',
    R.noPrice ? `${R.noPrice === 1 ? '1 carta senza prezzo su Scryfall non conta' : `${R.noPrice} carte senza prezzo su Scryfall non contano`}.` : '',
  ].filter(Boolean).join(' ');
  return `<div class="spanel bgres"><div class="bgtop"><span><b>${eur0(R.total)}</b>${lim ? ` su ${eur0(lim)} di budget` : ` · al massimo ${tw.budget.per} € a carta`}</span><small>le 99 carte</small></div>
    ${lim ? `<div class="bgbar ${R.over ? 'over' : ''}"><i style="width:${Math.min(100, (R.total / lim) * 100)}%"></i></div>` : ''}<p>${esc(txt)}</p></div>`;
}
// Riquadro "Base di mana" dell'anteprima (v56, bozzetto in bozzetti/base-mana/): per colore terre base (con la
// differenza dal mazzo medio), quota dei simboli nei costi e fonti tra le terre (fetch comprese).
function twManaHtml(M) {
  const pct = (x) => Math.round(x * 100);
  const lead = [...M.ids].sort((a, b) => M.pips[b] - M.pips[a])[0];
  const moved = M.ids.some((k) => M.now[k] !== M.old[k]);
  const hasAvg = (tw.datas.get(twDataKey())?.avg || []).length > 0;
  const was = M.ids.filter((k) => M.old[k]).map((k) => `${M.old[k]} ${BASIC_OF[k]}`).join(', ');
  const txt = !moved ? 'Le terre base vanno già bene per i colori delle carte scelte.'
    : `Terre base divise secondo i simboli nei costi delle carte scelte (comandante compreso), contando quello che danno già le altre terre: ${COLOR_NAMES[lead].toLowerCase()} è il colore più chiesto (${pct(M.share[lead])}% dei simboli).${hasAvg && was ? ` Il mazzo medio avrebbe ${was}.` : ''}`;
  return `<div class="spanel bmp"><div class="sp-h"><span class="st">Base di mana</span><span class="r">${M.lands} terre</span></div>
    ${M.ids.map((k) => {
      const d = M.now[k] - M.old[k];
      const src = M.nonBasic[k] + M.now[k];
      return `<div class="mcol" style="--mc:${COLOR_HEX[k]}">
      <div class="mc-h"><span class="halo">${sym(`{${k}}`)}</span><b>${COLOR_NAMES[k]}</b><span class="bmb">${M.now[k]} ${BASIC_OF[k]}${d ? `<i>${d > 0 ? '+' : '−'}${Math.abs(d)}</i>` : ''}</span></div>
      <div class="mbar"><span>Nei costi</span><span class="t"><span class="f" style="width:${pct(M.share[k])}%"></span></span><span class="v"><b>${pct(M.share[k])}%</b> · ${M.pips[k]} simb.</span></div>
      <div class="mbar"><span>Terre</span><span class="t"><span class="f light" style="width:${M.lands ? pct(src / M.lands) : 0}%"></span></span><span class="v"><b>${src}</b> fonti${M.fetch[k] ? `<small>${M.fetch[k]} fetch</small>` : ''}</span></div>
    </div>`;
    }).join('')}
    <p class="snote">${esc(txt)}</p></div>`;
}
// Le carte rimaste fuori per il budget, dalle più giocate: tocco → scheda con swipe.
function twDearHtml(B, who) {
  const inc = (c) => lookup(B.idx, c.name)?.inclusion ?? 0;
  const list = B.budget.swaps.map((x) => x.out).sort((a, b) => inc(b) - inc(a)).slice(0, 12);
  tw.dearShown = list;
  const lim = tw.budget.total ? eur0(tw.budget.total) : `${tw.budget.per} € a carta`;
  return `<div class="sec"><span class="st">Troppo care</span><span class="sn">${B.budget.swaps.length}</span></div>
  <div class="blk">${list.map((c, i) => `<button class="bk1" data-dear="${i}"><img src="${esc(c.img)}" alt="" loading="lazy"><span>${inc(c)}% · <b>${euro(cardPrice(c))}</b></span></button>`).join('')}</div>
  <p class="note">Le giocano molti mazzi ${esc(who)}, ma con ${lim} non ci stanno: al loro posto ho messo carte più economiche che fanno cose simili (nel mazzo hanno «Più economica · al posto di…»).</p>`;
}

function twCreate() {
  const B = tw.build;
  const d = store.createDeck(tw.name);
  d.commanders = tw.pick.cards.map((c) => ({ ...c }));
  d.cards = B.deck.cards.map((c) => ({ ...c }));
  store.touch(d);
  twAfter = d.id;
  toast(`Mazzo creato: ${d.name}`);
  twClose();
  tw = null;
}

function renderTailor() {
  const prev = $('.cf');
  const keep = prev && prev.dataset.step === String(tw.step);
  const y = keep ? prev.scrollTop : 0;
  const html = [null, twStep1, twStep2, twStep3, twStep4, twStep5][tw.step]();
  const art = tw.step >= 3 ? tw.pick?.cards[0]?.art : null;
  app.innerHTML = `<div class="cf" data-step="${tw.step}">${art ? `<div class="cf-amb" style="background-image:${cssUrl(art)}"></div>` : ''}${html}</div>`;
  const cf = $('.cf');
  cf.scrollTop = y;
  const top = $('.cf-top', cf);
  const solid = () => top.classList.toggle('solid', cf.scrollTop > 8);
  solid();
  cf.addEventListener('scroll', solid, { passive: true });
  if (tw.step === 1) twLoadCounts();
  const q = $('#tw-q', cf);
  if (q) {
    q.oninput = () => {
      tw.q = q.value;
      $('[data-tw="clearq"]', cf).hidden = !q.value;
      clearTimeout(twSearchTimer);
      twSearchTimer = setTimeout(twRunSearch, CONFIG.SEARCH_DEBOUNCE_MS);
    };
    q.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(twSearchTimer); twRunSearch(); q.blur(); } };
  }
  cf.onclick = twClick;
  // v54: swipe a sinistra sulle righe dell'anteprima (Scambia, Blocca, Escludi), come nel Mazzo; niente anteprima grande.
  if (tw.step === 5 && tw.build) listGestures(cf, null, null, () => {});
}

// Azioni dello swipe e della striscia "Al posto di" (v54).
function twAct(act, name) {
  const e = twEd();
  const B = tw.build;
  const c = B.deck.cards.find((x) => x.name === name) || e.excl.get(name)?.card;
  if (!c) return;
  if (act === 'swap') { tw.swapOpen = tw.swapOpen === name ? '' : name; }
  else if (act === 'lock') e.locked.set(name, { card: c, why: twWhy(c), p: true });
  else if (act === 'unlock') { e.locked.delete(name); }
  else if (act === 'excl') { e.locked.delete(name); e.excl.set(name, { card: c, p: true }); if (tw.swapOpen === name) tw.swapOpen = ''; }
  else if (act === 'back') {
    const x = e.excl.get(name);
    e.excl.delete(name);
    if (x && !x.p) e.back.add(name);
  }
  renderTailor();
}
function twSwap(oldName, alt) {
  const e = twEd();
  const B = tw.build;
  const i = B.deck.cards.findIndex((x) => x.name === oldName);
  if (i < 0) return;
  const old = B.deck.cards[i];
  B.deck.cards[i] = { ...alt, qty: 1, foil: false };
  e.locked.delete(oldName);
  // se si scambia una carta già scambiata, la "vecchia" resta quella di partenza
  const prev = [...e.excl.values()].find((x) => x.swap === oldName);
  if (prev) prev.swap = alt.name;
  else e.excl.set(oldName, { card: old, p: false, swap: alt.name });
  e.back.delete(alt.name);
  e.locked.set(alt.name, { card: alt, why: `Scelta da te · al posto di ${frontFace((prev?.card || old).name)}`, p: true, swap: true });
  tw.swapOpen = '';
  toast(`${frontFace(alt.name)} al posto di ${frontFace(old.name)}`);
  renderTailor();
}

async function twClick(e) {
  const ta = e.target.closest('[data-ta]');
  if (ta) { twAct(ta.dataset.ta, ta.dataset.n); return; }
  const bt = e.target.closest('[data-bt]');
  if (bt) {
    let v = +bt.dataset.bt;
    if (v < 0) {
      const t = await dialog({ title: 'Budget per le 99 carte', body: 'Quanti euro, comandante escluso.', input: tw.budget.total ? String(tw.budget.total) : '', ok: 'Usa' });
      if (t === null || !tw) return;
      v = Math.round(parseFloat(t.replace(',', '.').replace(/[^\d.]/g, '')) || 0);
    }
    tw.budget.total = Math.max(0, v);
    renderTailor();
    return;
  }
  const bp = e.target.closest('[data-bp]');
  if (bp) { tw.budget.per = +bp.dataset.bp; renderTailor(); return; }
  const fst = e.target.closest('[data-fast]');
  if (fst) {
    const f = twFastInfo(tw.datas.get(twDataKey()));
    if (!f) return;
    const w = Math.max(0, Math.min(f.max, f.want + +fst.dataset.fast));
    if (w === f.auto) tw.fast.delete(twDataKey()); else tw.fast.set(twDataKey(), w);
    renderTailor();
    return;
  }
  const cc = e.target.closest('[data-cc]');
  if (cc) { if (cc.dataset.cc) tw.close.set(twDataKey(), cc.dataset.cc); else tw.close.delete(twDataKey()); renderTailor(); return; }
  const ccard = e.target.closest('[data-ccard]');
  if (ccard) { openCard(tw.closeShown[+ccard.dataset.ccard], { nav: { items: tw.closeShown, i: +ccard.dataset.ccard, get: (x) => x } }); return; }
  const dear = e.target.closest('[data-dear]');
  if (dear) { openCard(tw.dearShown[+dear.dataset.dear], { nav: { items: tw.dearShown, i: +dear.dataset.dear, get: (x) => x } }); return; }
  const tsw = e.target.closest('[data-tsw]');
  if (tsw) { const alt = tw.altsShown[+tsw.dataset.tsw]; if (alt) twSwap(tw.swapOpen, alt); return; }
  const al = e.target.closest('[data-alt]');
  if (al) { openCard(tw.altsShown[+al.dataset.alt], { nav: { items: tw.altsShown, i: +al.dataset.alt, get: (x) => x } }); return; }
  const xo = e.target.closest('[data-xo]');
  if (xo) { openCard(tw.outShown[+xo.dataset.xo], { nav: { items: tw.outShown, i: +xo.dataset.xo, get: (x) => x } }); return; }
  const a = e.target.closest('[data-tw]')?.dataset.tw;
  if (a === 'swapclose') { tw.swapOpen = ''; renderTailor(); return; }
  if (a === 'redo') {
    if (tw.redo) return;
    twEd().v++;
    tw.redo = true;
    renderTailor();
    twBuild();
    return;
  }
  if (a === 'close') { twClose(); return; }
  if (a === 'back') { history.back(); return; }
  if (a === 'next') { if (tw.step < 5) twGo(tw.step + 1); else twCreate(); return; }
  if (a === 'retry') { twDrawList(); return; }
  if (a === 'retry3') { tw.cmdPages.delete(twCmdKey()); renderTailor(); return; }
  if (a === 'retry4') { tw.datas.delete(twDataKey()); renderTailor(); return; }
  if (a === 'clearq') { tw.q = ''; tw.search = null; ++twSearchSeq; renderTailor(); return; }
  if (a === 'allcolors') { tw.colors = []; renderTailor(); if (tw.q.trim()) twRunSearch(); return; }
  if (a === 'reset') { const d = tw.datas.get(twDataKey()); d.targets = { ...d.avgTargets }; renderTailor(); return; }
  if (a === 'rename') {
    const v = await dialog({ title: 'Nome del mazzo', input: tw.name, ok: 'Salva' });
    if (v !== null && v.trim() && tw) { tw.name = v.trim(); renderTailor(); }
    return;
  }
  if (a === 'cmdcard') { openCard(tw.pick.cards[0], tw.pick.cards.length > 1 ? { nav: { items: tw.pick.cards, i: 0, get: (x) => x } } : {}); return; }
  const br = e.target.closest('[data-br]');
  if (br) {
    const n = +br.dataset.br;
    if (n !== tw.n) { tw.n = n; tw.pick = null; tw.theme = null; tw.search = null; }
    renderTailor();
    return;
  }
  const per = e.target.closest('[data-per]');
  if (per) { tw.period = per.dataset.per; twDrawList(); return; }
  const gem = e.target.closest('[data-gem]');
  if (gem) {
    const c = gem.dataset.gem;
    if (c === 'C') tw.colors = tw.colors.includes('C') ? [] : ['C'];
    else tw.colors = tw.colors.includes(c) ? tw.colors.filter((x) => x !== c) : [...tw.colors.filter((x) => x !== 'C'), c];
    // v59: una scelta dalla ricerca che non ha più i colori scelti si toglie
    if (tw.ppBase && tw.pick && !fitsColors(tw.pick.cards, tw.colors)) tw.pick = null;
    renderTailor();
    if (tw.q.trim()) twRunSearch();
    return;
  }
  const cmd = e.target.closest('[data-cmd]');
  if (cmd) {
    const entry = tw.shown[+cmd.dataset.cmd];
    if (!entry) return;
    // v59: dalla ricerca, un comandante che può averne un secondo apre "Con chi lo giochi?" (di partenza da solo,
    // se ha i colori scelti; altrimenti niente scelta finché non si sceglie la coppia)
    const kind = tw.search && entry.cards.length === 1 ? partnerKind(entry.cards[0]) : null;
    if (kind) {
      if (tw.ppBase?.name === entry.cards[0].name) return;
      tw.ppBase = entry.cards[0];
      tw.pick = fitsColors(entry.cards, tw.colors) ? entry : null;
      tw.theme = null; tw.name = '';
      renderTailor();
      return;
    }
    tw.ppBase = null;
    if (tw.pick?.name !== entry.name) { tw.pick = entry; tw.theme = null; tw.name = ''; }
    renderTailor();
    return;
  }
  const pp = e.target.closest('[data-pp]');
  if (pp && tw.ppBase) {
    const base = tw.ppBase;
    const r = tw.pp.get(api.edhrecSlug([base.name]));
    const k = pp.dataset.pp;
    if (k === 'more') { r.more = true; twDrawList(); return; }
    const x = k === 'solo' ? null : r.list[+k];
    const next = x ? { name: `${base.name} // ${x.card.name}`, slug: x.slug, decks: x.decks, rank: '', cards: [base, x.card] } : twSoloEntry(base, r.solo);
    if (tw.pick?.name !== next.name) { tw.pick = next; tw.theme = null; tw.name = ''; }
    renderTailor();
    return;
  }
  const th = e.target.closest('[data-th]');
  if (th) {
    const i = +th.dataset.th;
    const p = tw.cmdPages.get(twCmdKey());
    const t = i < 0 ? { slug: '', name: '', decks: p.numDecks || 0 } : { slug: tw.themesShown[i].slug, name: tw.themesShown[i].name, decks: tw.themesShown[i].count };
    if (tw.theme?.slug !== t.slug) tw.name = '';
    tw.theme = t;
    renderTailor();
    return;
  }
  const step = e.target.closest('[data-goal]');
  if (step) {
    const k = step.dataset.goal;
    const T = tw.datas.get(twDataKey()).targets;
    T[k] = Math.max(0, Math.min(CONFIG.DECK_SIZE - 1, T[k] + +step.dataset.d));
    renderTailor();
    return;
  }
  const sec = e.target.closest('[data-sec-t]');
  if (sec) {
    const k = sec.dataset.secT;
    if (tw.open.has(k)) tw.open.delete(k); else tw.open.add(k);
    sec.closest('.lsec').classList.toggle('closed', !tw.open.has(k));
    sec.setAttribute('aria-expanded', tw.open.has(k));
    return;
  }
  const row = e.target.closest('.crow[data-sec]');
  if (row) {
    const list = tw.groups[+row.dataset.sec].list;
    const c = list[+row.dataset.i];
    if (twEd().excl.get(c?.name)?.p) { twAct('back', c.name); return; }
    openCard(list[+row.dataset.i], { nav: { items: list, i: +row.dataset.i, get: (x) => x } });
    return;
  }
  const bk = e.target.closest('[data-blk]');
  if (bk) {
    const list = tw.blkShown.map((b) => b.card);
    openCard(list[+bk.dataset.blk], { nav: { items: list, i: +bk.dataset.blk, get: (x) => x } });
  }
}

async function resolveEntries(entries) {
  entries = entries.filter((e) => e.name && e.name.trim());
  if (!entries.length) return { ok: [], missing: [] };
  const ids = entries.map((e) => (e.set && e.cn ? { set: e.set, collector_number: e.cn } : { name: e.name.trim() }));
  // Se Scryfall rifiuta la richiesta in blocco, cerco le carte una alla volta: più lento, ma una riga strana non blocca tutto.
  let found = [];
  try {
    ({ found } = await api.collection(ids));
  } catch (err) {
    toast('Import lento: cerco le carte una per una…');
  }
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

// Importa (v79): pannello dal basso; mentre si scrive o si incolla mostra che cosa ha riconosciuto.
// La lista resta nel pannello finché l'importazione non è riuscita; chiudendolo prima, si annulla.
function importFlow() {
  const body = openSheet(`<div class="mn">
    <div class="mn-head"><span class="t"><b>Importa un mazzo</b><small>Da Moxfield, Archidekt, ManaBox, MTGO</small></span>
      <button class="mn-x" data-close aria-label="Chiudi">${ICON.close}</button></div>
    <div class="fx-b s"><button data-a="paste">${ICON.paste}Incolla</button><button data-a="file">${ICON.file}Apri file</button></div>
    <textarea class="fx-t" id="imp-t" spellcheck="false" autocomplete="off" aria-label="Lista delle carte" placeholder="Commander\n1 Atraxa, Praetors' Voice\n\nDeck\n1 Sol Ring\n1 Arcane Signet\n…"></textarea>
    <p class="fx-n" id="imp-help">Una carta per riga. Il comandante va sotto una riga “Commander” o segnato con *CMDR*.</p>
    <div class="mn-box fx-ok" id="imp-ok" hidden><div class="c"><span class="o" id="imp-ic"></span><span id="imp-who"></span></div>
      <label for="imp-name">Nome del mazzo</label><input id="imp-name" autocomplete="off"></div>
    <div class="fx-b"><button class="p" data-a="go" id="imp-go" disabled>Importa</button></div>
    <input type="file" id="imp-file" accept=".txt,text/plain" hidden></div>`);
  sheetEl.classList.add('menumode');
  const ta = $('#imp-t', body);
  const nameEl = $('#imp-name', body);
  const go = $('#imp-go', body);
  const file = $('#imp-file', body);
  let parsed = null;
  let named = false; // nome scritto a mano: non si cambia più da solo
  let busy = false;
  const defName = () => (parsed?.commanders.length ? parsed.commanders.slice(0, 2).map((c) => frontFace(c.name)).join(' + ') : 'Mazzo importato');
  const update = () => {
    parsed = parseList(ta.value);
    const main = parsed.cards.reduce((a, c) => a + c.qty, 0);
    const cmds = parsed.commanders.slice(0, 2);
    const some = main + cmds.length > 0;
    const maybe = parsed.maybe.length ? ` · ${parsed.maybe.length} in Forse` : '';
    const carte = (n) => (n === 1 ? '1 carta' : `${n} carte`);
    $('#imp-help', body).hidden = some;
    $('#imp-ok', body).hidden = !some;
    ta.classList.toggle('low', some);
    $('#imp-ic', body).innerHTML = cmds.length ? ICON.check : ICON.crown;
    $('#imp-who', body).innerHTML = cmds.length
      ? `<b>${esc(cmds.map((c) => frontFace(c.name)).join(' + '))}</b><small>${cmds.length > 1 ? 'Comandanti' : 'Comandante'} · ${carte(main)} nel mazzo${maybe}</small>`
      : `<b>Nessun comandante nella lista</b><small>${carte(main)} nel mazzo${maybe} · puoi sceglierlo dopo</small>`;
    if (!named) nameEl.value = defName();
    go.disabled = !some;
    go.textContent = some ? `Importa ${carte(main + cmds.length)}` : 'Importa';
  };
  const setText = (t) => { ta.value = t; ta.scrollTop = 0; update(); };
  ta.oninput = update;
  nameEl.oninput = () => { named = nameEl.value.trim() !== ''; };
  file.onchange = async () => { const f = file.files[0]; file.value = ''; if (f) setText(await f.text()); };
  body.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a || busy) return;
    if (a === 'file') file.click();
    if (a === 'paste') {
      try {
        const t = await navigator.clipboard.readText();
        if (t.trim()) setText(t); else toast('Gli appunti sono vuoti');
      } catch { ta.focus(); toast('Tieni premuto nella casella e scegli Incolla'); }
    }
    if (a !== 'go') return;
    busy = true;
    ta.readOnly = true;
    go.disabled = true;
    go.textContent = 'Cerco le carte…';
    const alive = () => sheetOpen && ta.isConnected;
    try {
      await importDeck(parsed, nameEl.value.trim() || defName(), alive);
    } catch (err) {
      if (alive()) dialog({ title: 'Importazione non riuscita', body: `${esc(err.message)}<br><br>Versione ${CONFIG.APP_VERSION}`, cancel: null });
    }
    busy = false;
    ta.readOnly = false;
    if (alive()) update();
  };
}

async function importDeck(parsed, name, alive) {
  const cmd = await resolveEntries(parsed.commanders);
  const main = await resolveEntries(parsed.cards);
  const maybe = await resolveEntries(parsed.maybe);
  if (!alive()) return; // pannello chiuso intanto: importazione annullata
  if (!cmd.ok.length && !main.ok.length) throw new Error('Nessuna carta trovata su Scryfall. Controlla la lista e la connessione.');
  const deck = store.createDeck(name);
  deck.commanders = cmd.ok.map(({ entry, card }) => (entry.foil ? { ...card, foil: true } : card)).slice(0, 2);
  main.ok.forEach(({ entry, card }) => {
    const ex = deck.cards.find((c) => c.name === card.name);
    if (ex) ex.qty += entry.qty;
    else deck.cards.push({ ...card, qty: entry.qty, foil: !!entry.foil });
  });
  deck.maybe = maybe.ok.filter(({ card }) => !deck.cards.some((c) => c.name === card.name))
    .map(({ entry, card }) => ({ ...card, qty: 1, foil: !!entry.foil }));
  deck.pricesAt = Date.now();
  store.touch(deck);
  // La chiusura del pannello torna indietro di un passo: il mazzo si apre solo quando è finita.
  await new Promise((done) => { window.addEventListener('popstate', done, { once: true }); setTimeout(done, 500); closeSheet(); });
  location.hash = `#/deck/${deck.id}/list`;
  const missing = [...cmd.missing, ...main.missing, ...maybe.missing];
  const n = deckCount(deck);
  if (missing.length) {
    dialog({ title: missing.length === 1 ? '1 carta non trovata' : `${missing.length} carte non trovate`, list: missing, ok: 'Ho capito', cancel: null,
      body: `Il resto del mazzo è stato importato: <b>${n === 1 ? '1 carta' : `${n} carte`}</b>. Controlla come ${missing.length === 1 ? 'è scritto questo nome' : 'sono scritti questi nomi'}.` });
  } else toast(n === 1 ? 'Importata 1 carta' : `Importate ${n} carte`);
}

// ---------- mazzo ----------
const TABS = [
  ['list', 'Mazzo'],
  ['search', 'Cerca'],
  ['ideas', 'Idee'],
  ['stats', 'Stats'],
  ['checks', 'Controlli'],
];

// Icone a linea sottile (niente emoji): stroke = currentColor, classe f = piena.
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" class="f"/><circle cx="12" cy="12" r="1.6" class="f"/><circle cx="19" cy="12" r="1.6" class="f"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  sliders: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="8" height="12" rx="1.5" transform="rotate(-12 7.5 12)"/><rect x="12" y="5" width="8" height="12" rx="1.5" transform="rotate(10 16 11)"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  bookmark: '<svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  intoDeck: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="16" rx="2"/><path d="M12 9v6M9 12h6"/></svg>',
  card: '<svg viewBox="0 0 24 24"><rect x="5" y="4" width="11" height="15" rx="2"/><path d="M9 8h4M9 11h4"/></svg>',
  lib: '<svg viewBox="0 0 24 24"><rect x="8" y="7" width="11" height="14" rx="1.5"/><path d="M5 17V5.5A1.5 1.5 0 0 1 6.5 4H15"/></svg>',
  layers: '<svg viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/></svg>',
  fwd: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M7 14l5-5 5 5"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/></svg>',
  crown: '<svg viewBox="0 0 24 24"><path d="M4 18h16M5 15L4 7l5 4 3-6 3 6 5-4-1 8z"/></svg>',
  ext: '<svg viewBox="0 0 24 24"><path d="M14 5h5v5M19 5l-8 8"/><path d="M17 14v4a1 1 0 01-1 1H6a1 1 0 01-1-1V8a1 1 0 011-1h4"/></svg>',
  download: '<svg viewBox="0 0 24 24"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"/></svg>',
  wand: '<svg viewBox="0 0 24 24"><path d="M4 20L15 9M14 4v3M19 9h-3M17.5 5.5l-2 2M10 4.5v1.5M19.5 13H18"/></svg>',
  edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  swap: '<svg viewBox="0 0 24 24"><path d="M4 8h13M14 4.5L17.5 8 14 11.5"/><path d="M20 16H7M10 12.5L6.5 16l3.5 3.5"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>',
  unlock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 017.6-1.7"/></svg>',
  ban: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M6.5 6.5l11 11"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="12" rx="2"/><path d="M5 16V6a2 2 0 012-2h9"/></svg>',
  paste: '<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M9 11h6M9 15h4"/></svg>',
  file: '<svg viewBox="0 0 24 24"><path d="M13 3H7a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V8z"/><path d="M13 3v5h5"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5"/><path d="M5 15v3a2 2 0 002 2h10a2 2 0 002-2v-3"/></svg>',
  share: '<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="2.5"/><circle cx="17" cy="6" r="2.5"/><circle cx="17" cy="18" r="2.5"/><path d="M8.2 10.8l6.6-3.6M8.2 13.2l6.6 3.6"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
  flip: '<svg viewBox="0 0 24 24"><path d="M4 12a8 8 0 0114-5.3L20 9M20 4v5h-5M20 12a8 8 0 01-14 5.3L4 15M4 20v-5h5"/></svg>',
};

// L'entrata animata parte solo quando si apre un mazzo, non quando si ridisegna (quantità, schede...).
let shownDeck = null;
let shownTab = null;
// Funzione da mostrare dopo aver toccato un anello (la lista scorre fino a quella sezione).
let listScrollTo = null;

function renderDeck(deck, tab) {
  const errors = validate(deck).filter((c) => c.level === 'error').length;
  const first = shownDeck !== deck.id;
  const prevTab = first ? tab : shownTab;
  const prevY = window.scrollY;
  shownDeck = deck.id;
  shownTab = tab;
  // Ultima apertura: la home mette in copertina il mazzo usato per ultimo (senza toccare updatedAt).
  if (first) { deck.openedAt = Date.now(); store.saveDecks(); }
  const [c1, c2] = deckTint(deckIdentity(deck));
  const art = deck.commanders[0]?.art;
  const ti = Math.max(0, TABS.findIndex(([k]) => k === tab));
  const pi = Math.max(0, TABS.findIndex(([k]) => k === prevTab));
  app.innerHTML = `
    <div class="deckpage ${first ? 'intro' : ''}" style="--c1:${c1};--c2:${c2}">
      ${art ? `<div class="ambient" style="background-image:url('${esc(art)}')"></div>` : ''}
      <header class="dtop">
        <a class="ic" href="#/" aria-label="Indietro">${ICON.back}</a>
        <div class="tt"><div class="t1 ellipsis">${esc(deck.name)}</div><div class="t2" id="top-sub"></div></div>
        <button class="ic" id="menu" aria-label="Menu">${ICON.more}</button>
      </header>
      <div id="deck-head">${deckHeadHtml(deck)}</div>
      <i id="tabs-mark"></i>
      <nav class="ptabs">
        <b class="pill" style="--i:${pi}"></b>
        ${TABS.map(([k, label]) => `<a href="#/deck/${deck.id}/${k}" class="${k === tab ? 'on' : ''}">${label}${k === 'checks' && errors ? `<span class="badge">${errors}</span>` : ''}</a>`).join('')}
      </nav>
      <main id="tab" class="pad"></main>
    </div>`;
  updateTopSub(deck);

  $('#menu').onclick = () => deckMenu(deck);
  $('#deck-head').onclick = (e) => {
    if (e.target.closest('#deck-name')) { renameDeck(deck); return; }
    const cmd = e.target.closest('[data-cmd]');
    if (cmd) { const c = deck.commanders[+cmd.dataset.cmd]; if (c) openCard(c, { deck }); return; }
    const ring = e.target.closest('[data-ring]')?.dataset.ring;
    if (ring) {
      // Anello toccato: lista per funzione, aperta su quella sezione.
      store.setSetting('group', 'func');
      listScrollTo = ring;
      if (tab === 'list') refreshDeck(deck);
      else location.hash = `#/deck/${deck.id}/list`;
    }
  };

  const el = $('#tab');
  if (tab === 'search') renderSearch(el, deck);
  else if (tab === 'ideas') renderIdeas(el, deck);
  else if (tab === 'stats') renderStats(el, deck);
  else if (tab === 'checks') renderChecks(el, deck);
  else renderList(el, deck);

  // Posizione: in cima se il mazzo è appena aperto; cambiando scheda con le schede già
  // ferme in alto, la nuova scheda parte dall'inizio (subito sotto le schede).
  if (first) window.scrollTo(0, 0);
  else if (prevTab !== tab) window.scrollTo(0, Math.min(prevY, tabsStickY()));
  onDeckScroll();

  // Indicatore della scheda: parte dalla scheda di prima e scivola sulla nuova.
  if (pi !== ti) {
    const pill = $('.ptabs .pill');
    pill.getBoundingClientRect();
    requestAnimationFrame(() => pill.style.setProperty('--i', ti));
  }
  if (first) playIntro();

  maybeRefreshPrices(deck);
}

// Ridisegna il mazzo mantenendo la posizione di scorrimento.
function refreshDeck(deck) {
  const y = window.scrollY;
  const m = location.hash.match(/^#\/deck\/[\w]+\/?(\w+)?/);
  renderDeck(deck, m?.[1] || 'list');
  window.scrollTo(0, y);
  onDeckScroll();
}

// Scorrimento a cui le schede (Mazzo, Cerca...) si fermano sotto la barra in alto.
function tabsStickY() {
  const mark = $('#tabs-mark');
  const bar = $('.dtop');
  if (!mark || !bar) return 0;
  return Math.max(0, mark.getBoundingClientRect().top + window.scrollY - bar.offsetHeight);
}

const euroInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
// 806,30 € -> intero (si anima) e resto ",30 €"
function euroParts(v) {
  const cents = Math.round(v * 100);
  return [Math.floor(cents / 100), `,${String(cents % 100).padStart(2, '0')} €`];
}

const RINGS = [['land', 'Terre'], ['rocks', 'Rocce'], ['ramp', 'Ramp'], ['draw', 'Pescate'], ['removal', 'Rimozioni'], ['wipe', 'Wipe']];
const RING_C = 2 * Math.PI * 17;

// Testata: arte del comandante, nome, carte e valore, carta in 3D; sotto il riquadro con curva e funzioni.
function deckHeadHtml(deck) {
  const s = stats(deck);
  const cmds = deck.commanders.slice(0, 2);
  const art = cmds[0]?.art;
  const [ei, ed] = euroParts(s.value);
  return `
    <section class="hero ${art ? '' : 'noart'}">
      ${art ? `<div class="hero-bg" style="background-image:url('${esc(art)}')"></div>` : ''}
      <div class="hin">
        <div class="hl">
          <div class="pips">${identityHtml(deckIdentity(deck))}</div>
          <h1 id="deck-name">${esc(deck.name)}</h1>
          <div class="kpi">
            <div><b data-count="${deckCount(deck)}">${deckCount(deck)}</b><span>/${CONFIG.DECK_SIZE} carte</span></div>
            <i class="sep"></i>
            <div><b data-count="${ei}">${euroInt.format(ei)}</b><span>${ed}</span></div>
          </div>
        </div>
        ${cmds.length ? `
        <div class="cardwrap ${cmds.length > 1 ? 'two' : ''}">
          ${cmds.map((c, i) => `
            <button class="card3d ${i ? 'second' : ''}" data-cmd="${i}" aria-label="${esc(c.name)}">
              <img src="${esc(c.img)}" alt="">
              <span class="c-foil"></span><span class="glare"></span>
            </button>`).reverse().join('')}
        </div>` : ''}
      </div>
    </section>
    ${deck.cards.length ? dashHtml(deck, s) : ''}`;
}

function dashHtml(deck, s) {
  // v32: curva divisa solo tra creature (argento chiaro) e altre magie (grafite).
  const { cre, oth } = typeCurve(deck, 6);
  const max = Math.max(1, ...cre.map((n, i) => n + oth[i]));
  const { categories } = functionCounts(deck, catsOf);
  const byKey = Object.fromEntries(categories.map((c) => [c.key, c]));
  const ring = ([key, label], i) => {
    const n = key === 'land' ? s.lands : byKey[key]?.count || 0;
    const min = (key === 'land' ? CONFIG.LANDS_RANGE : byKey[key]?.range || [1])[0];
    const p = Math.min(1, n / min);
    return `
      <button class="ring ${n < min ? 'low' : ''} ${n ? '' : 'zero'}" data-ring="${key}" style="--d:${300 + i * 90}ms">
        <svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bgc"/>
          <circle cx="20" cy="20" r="17" class="fgc" stroke-dasharray="${RING_C}" style="--p:${RING_C * (1 - p)}"/></svg>
        <b>${n}</b><span>${label}</span>
      </button>`;
  };
  return `
    <div class="glass dash">
      <div class="dlab">Curva di mana <span>media ${s.avgMv.toFixed(1).replace('.', ',')}</span></div>
      <div class="curve2">
        ${cre.map((n, i) => `
          <div class="cb">
            <em>${n + oth[i]}</em>
            <div class="stack" style="--h:${Math.max(3, ((n + oth[i]) / max) * 56)}px;--d:${i * 70}ms">
              ${oth[i] ? `<i class="ko" style="flex:${oth[i]}"></i>` : ''}${n ? `<i class="kc" style="flex:${n}"></i>` : ''}
            </div>
            <span>${i === 6 ? '6+' : i}</span>
          </div>`).join('')}
      </div>
      <div class="legend"><span><i class="kc"></i>Creature</span><span><i class="ko"></i>Altre magie</span></div>
      <div class="rings">${RINGS.map(ring).join('')}</div>
    </div>`;
}

function updateTopSub(deck) {
  const sub = $('#top-sub');
  if (sub) sub.textContent = `${deckCount(deck)}/${CONFIG.DECK_SIZE} · ${euro(stats(deck).value)}`;
}

// Entrata: numeri che contano, poi barre, anelli e righe in cascata (vedi .intro nel CSS).
function playIntro() {
  const page = $('.deckpage');
  if (!page) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    const t0 = performance.now();
    const nums = [...page.querySelectorAll('[data-count]')];
    const step = (t) => {
      const k = Math.min(1, (t - t0) / CONFIG.INTRO_MS[0]);
      const e = 1 - (1 - k) ** 3;
      nums.forEach((el) => { if (el.isConnected) el.textContent = euroInt.format(Math.round(+el.dataset.count * e)); });
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  page.getBoundingClientRect();
  requestAnimationFrame(() => page.classList.add('in'));
  // Finita l'entrata si toglie la classe: i ridisegni successivi non ripartono da zero.
  setTimeout(() => { if (page.isConnected) page.classList.remove('intro', 'in'); }, CONFIG.INTRO_MS[1] + 1200);
}

// Scorrimento: parallasse dell'arte, barra in alto che diventa scura, carta che sale più piano.
function onDeckScroll() {
  const page = $('.deckpage');
  if (!page) return;
  const y = window.scrollY;
  page.classList.toggle('scrolled', y > CONFIG.HERO_SCROLLED_PX);
  if (y > 700) return;
  const bg = $('.hero-bg', page);
  if (bg) bg.style.transform = `translateY(${y * 0.45}px) scale(${1 + y / 1500})`;
  page.style.setProperty('--sy', Math.min(y, 300));
}
window.addEventListener('scroll', onDeckScroll, { passive: true });

// Carta del comandante inclinata: segue il dito sopra la carta. Dalla v75 niente giroscopio (scelta di Rabbit:
// la carta che si muoveva muovendo il telefono era scomoda); senza dito resta ferma e dritta.
(() => {
  let finger = false;
  const set = (rx, ry) => {
    const [mx, my] = CONFIG.TILT_MAX_DEG;
    rx = Math.max(-mx, Math.min(mx, rx));
    ry = Math.max(-my, Math.min(my, ry));
    document.querySelectorAll('.card3d').forEach((c) => {
      c.style.setProperty('--rx', `${rx}deg`);
      c.style.setProperty('--ry', `${ry}deg`);
      c.style.setProperty('--gx', `${50 + ry * 3}%`);
      c.style.setProperty('--gy', `${50 - rx * 3}%`);
    });
  };
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fromTouch = (e) => {
    const card = e.target.closest?.('.cardwrap, .sc-card');
    if (!card || reduce()) return;
    const r = card.getBoundingClientRect();
    const t = e.touches[0];
    finger = true;
    set(-((t.clientY - r.top) / r.height - 0.5) * 2 * CONFIG.TILT_MAX_DEG[0], ((t.clientX - r.left) / r.width - 0.5) * 2 * CONFIG.TILT_MAX_DEG[1]);
  };
  document.addEventListener('touchstart', fromTouch, { passive: true });
  document.addEventListener('touchmove', fromTouch, { passive: true });
  document.addEventListener('touchend', () => { if (finger) { finger = false; set(0, 0); } });
})();

async function renameDeck(deck) {
  const name = await dialog({ title: 'Rinomina mazzo', input: deck.name, ok: 'Salva' });
  if (name === null || !name.trim()) return;
  deck.name = name.trim();
  store.touch(deck);
  refreshDeck(deck);
}

// Menu ⋯ del mazzo (v78): arte del comandante che sfuma, azioni più usate a pulsanti, Elimina da solo in fondo.
function deckMenu(deck) {
  const art = deck.commanders[0]?.art;
  const row = (a, icon, label, sub = '', cls = '') => `<button class="mn-r ${cls}" data-a="${a}">${icon}<span class="l">${label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
  const body = openSheet(`<div class="mn">
    ${art ? `<div class="mn-art" style="background-image:${cssUrl(art)}"></div>` : ''}
    <div class="mn-head"><span class="t"><b>${esc(deck.name)}</b>
      <small>${deck.commanders.length ? identityHtml(deckIdentity(deck)) : ''}<span>${deckCount(deck)}/${CONFIG.DECK_SIZE} · ${euro(stats(deck).value)}</span></small></span>
      <button class="mn-x" data-close aria-label="Chiudi">${ICON.close}</button></div>
    <div class="mn-3"><button data-a="test">${ICON.hand}Mano di prova</button><button data-a="share">${ICON.share}Condividi</button><button data-a="export">${ICON.upload}Esporta</button></div>
    <div class="mn-box">${row('rename', ICON.edit, 'Rinomina')}${row('prices', ICON.flip, 'Aggiorna prezzi', deck.pricesAt ? `Aggiornati ${timeAgo(deck.pricesAt)}` : '')}</div>
    <div class="mn-box">${row('delete', ICON.trash, 'Elimina mazzo', '', 'del')}</div></div>`);
  sheetEl.classList.add('menumode');
  body.onclick = async (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (a === 'rename') { closeSheet(); renameDeck(deck); }
    if (a === 'test') playtest(deck);
    if (a === 'share') shareDeck(deck);
    if (a === 'export') exportSheet(deck);
    if (a === 'prices') { closeSheet(); refreshPrices(deck, true); }
    if (a === 'delete') {
      closeSheet();
      const ok = await dialog({ title: 'Eliminare il mazzo?', body: `<b>${esc(deck.name)}</b>${deckCount(deck) ? ` e le sue carte (${deckCount(deck)}) verranno tolti` : ' verrà tolto'} da questo telefono.`, ok: 'Elimina', danger: true });
      if (ok) { store.deleteDeck(deck.id); location.hash = '#/'; }
    }
  };
}

// Condivisione col menu del telefono (WhatsApp, Telegram...), altrimenti copia negli appunti.
async function shareText(title, text) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return true; } catch (e) { if (e.name === 'AbortError') return true; }
  }
  try { await navigator.clipboard.writeText(text); toast('Lista copiata negli appunti'); return true; } catch { return false; }
}
async function shareDeck(deck) {
  if (!await shareText(deck.name, exportList(deck, { withSet: false }))) exportSheet(deck);
}

// Esporta (v79): interruttori Stampa esatta e Includi Forse, poi Copia, Condividi o File .txt.
function exportSheet(deck) {
  const art = deck.commanders[0]?.art;
  const opt = { withSet: true, withMaybe: true };
  const sw = (k, label, sub = '') => `<button class="mn-r" data-sw="${k}" role="switch" aria-checked="true"><span class="l">${label}${sub ? `<small>${sub}</small>` : ''}</span><i class="fx-sw on"></i></button>`;
  const body = openSheet(`<div class="mn">
    ${art ? `<div class="mn-art" style="background-image:${cssUrl(art)}"></div>` : ''}
    <div class="mn-head"><span class="t"><b>Esporta</b><small>${esc(deck.name)}</small></span><button class="mn-x" data-close aria-label="Chiudi">${ICON.close}</button></div>
    <div class="mn-box">${sw('withSet', 'Stampa esatta', 'Set e numero di ogni carta')}${deck.maybe?.length ? sw('withMaybe', 'Includi Forse') : ''}</div>
    <textarea class="fx-t" id="exp" readonly aria-label="Lista esportata"></textarea>
    <div class="fx-b"><button class="p" data-a="copy">${ICON.copy}Copia</button><button data-a="share">${ICON.share}Condividi</button><button data-a="file">${ICON.file}File</button></div></div>`);
  sheetEl.classList.add('menumode');
  const out = $('#exp', body);
  const fill = () => { out.value = exportList(deck, opt); };
  fill();
  body.onclick = async (e) => {
    const s = e.target.closest('[data-sw]');
    if (s) {
      const on = opt[s.dataset.sw] = !opt[s.dataset.sw];
      s.setAttribute('aria-checked', on);
      $('.fx-sw', s).classList.toggle('on', on);
      fill();
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    const byHand = () => { out.select(); toast('Seleziona e copia a mano'); };
    if (a === 'copy') try { await navigator.clipboard.writeText(out.value); toast('Lista copiata'); } catch { byHand(); }
    if (a === 'share' && !await shareText(deck.name, out.value)) byHand();
    if (a === 'file') { saveFile(`${deck.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'mazzo'}.txt`, out.value, 'text/plain'); toast('Lista salvata'); }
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
    const all = [...deck.commanders, ...deck.cards, ...deck.maybe];
    const { found } = await api.collection(all.map((c) => ({ id: c.id })), { low: !verbose });
    const byId = new Map(found.map((c) => [c.id, c]));
    all.forEach((c) => {
      const f = byId.get(c.id);
      if (f) Object.assign(c, { eur: f.eur, eur_foil: f.eur_foil, legal: f.legal, cardmarket: f.cardmarket, produced_mana: f.produced_mana, tok: f.tok });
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
  deck.maybe = deck.maybe.filter((c) => c.name !== card.name);
  const ex = deck.cards.find((c) => c.name === card.name);
  if (ex) {
    if (ex.qty >= maxCopies(card)) { toast('Già nel mazzo (singleton)'); return false; }
    ex.qty += 1;
  } else deck.cards.push({ ...card, qty: 1, foil: false });
  store.touch(deck);
  toast(`Aggiunta: ${card.name}`);
  return true;
}

// Lista "forse": carte da valutare, fuori dalle 100.
function addMaybe(deck, card) {
  if (deck.maybe.some((c) => c.name === card.name)) { toast('Già nella lista forse'); return false; }
  deck.cards = deck.cards.filter((c) => c.name !== card.name);
  deck.maybe.push({ ...card, qty: 1, foil: card.foil || false });
  store.touch(deck);
  toast(`In forse: ${card.name}`);
  return true;
}

function removeMaybe(deck, name) {
  deck.maybe = deck.maybe.filter((c) => c.name !== name);
  store.touch(deck);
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
  deck.maybe = deck.maybe.filter((c) => c.name !== card.name);
  const st = searchState.get(deck.id);
  ideasState.delete(deck.id);
  if (st) { st.filters.cmdOnly = false; st.filters.identity = true; st.cards = []; st.ran = null; }
  store.touch(deck);
  toast(`Comandante: ${card.name}`);
}

function removeCommander(deck, name) {
  deck.commanders = deck.commanders.filter((c) => c.name !== name);
  store.touch(deck);
}

// ---------- scheda Mazzo ----------
// Nome da mostrare: italiano se scelto e disponibile.
const displayName = (c) => (store.getSetting('lang') === 'it' && store.getItalianName(c.oracle_id)) || c.name;

let itLoading = false;
// Scarica in blocco i nomi italiani che mancano, poi ridisegna.
async function ensureItalianNames(deck) {
  if (itLoading || store.getSetting('lang') !== 'it') return;
  const ids = [...new Set([...deck.commanders, ...deck.cards, ...deck.maybe].map((c) => c.oracle_id))]
    .filter((id) => id && store.getItalianName(id) === undefined);
  if (!ids.length) return;
  itLoading = true;
  try {
    store.setItalianNames(await api.italianNames(ids));
    if (location.hash.includes(deck.id)) refreshDeck(deck);
  } catch (e) {
    toast('Nomi italiani non disponibili ora');
  } finally {
    itLoading = false;
  }
}

// Categorie di una carta: quelle scelte a mano, altrimenti quelle riconosciute dal testo.
const catsOf = (c) => (Array.isArray(c.catsManual) ? c.catsManual : functionsOf(c));
const CAT_LABEL = Object.fromEntries(CONFIG.CATEGORIES.map((c) => [c.key, c.label]));

// Linea a sinistra della riga: colore dell'identità della carta, sfumato se ne ha più di uno.
const EDGE = { W: '#e9e0c2', U: '#4a90d9', B: '#8a7a8f', R: '#e0603a', G: '#3fa66b' };
function edgeColor(c) {
  const ci = (c.color_identity || []).filter((x) => EDGE[x]);
  if (!ci.length) return '#8f96a6';
  return ci.length === 1 ? EDGE[ci[0]] : `linear-gradient(${ci.map((x) => EDGE[x]).join(',')})`;
}

// Testo del filtro della lista, per mazzo: resta quando la lista si ridisegna.
const listFilter = new Map();
const SORTS_LIST = [['cost', 'Costo'], ['name', 'Nome'], ['price', 'Prezzo']];

function renderList(el, deck) {
  const view = store.getSetting('view');
  const lang = store.getSetting('lang');
  const byFunc = store.getSetting('group') === 'func';
  const sort = store.getSetting('sort') || 'cost';
  const showMaybe = store.getSetting('showMaybe') !== false;
  // Raggruppamento per tipo (Creature, Artefatti...) o per funzione (Ramp, Pescate...).
  const groups = {};
  let order;
  let titles;
  if (byFunc) {
    deck.cards.forEach((c) => {
      const cats = catsOf(c) || [];
      if (cats.length) cats.forEach((k) => (groups[k] ||= []).push(c));
      else (groups[mainType(c) === 'Land' ? 'land' : 'other'] ||= []).push(c);
    });
    order = [...CONFIG.CATEGORIES.map((c) => c.key), 'other', 'land'];
    titles = { ...CAT_LABEL, other: 'Altre', land: 'Terre' };
  } else {
    deck.cards.forEach((c) => { (groups[mainType(c)] ||= []).push(c); });
    order = [...TYPE_ORDER.filter((t) => t !== 'Land'), 'Other', 'Land'];
    titles = TYPE_NAMES;
  }
  const byName = (a, b) => displayName(a).localeCompare(displayName(b));
  const cmp = {
    cost: (a, b) => a.cmc - b.cmc || byName(a, b),
    name: byName,
    price: (a, b) => cardPrice(b) - cardPrice(a) || byName(a, b),
  }[sort] || ((a, b) => a.cmc - b.cmc || byName(a, b));

  // data-q: nomi inglese e italiano, per il filtro.
  const q = (c) => esc([c.name, store.getItalianName(c.oracle_id)].filter(Boolean).join(' ').toLowerCase());
  const attrs = (c, kind, i) => `data-name="${esc(c.name)}" data-kind="${kind}" data-q="${q(c)}" style="--d:${Math.min(i, 12) * 40}ms"`;
  const price = (c) => `${c.foil ? '<span class="foil">F</span>' : ''}${euro(cardPrice(c) || null)}`;
  const row = (c, kind, i) => view === 'grid'
    ? `<button class="gcard ${kind === 'maybe' ? 'dim' : ''}" ${attrs(c, kind, i)}>
        <span class="gimg"><img loading="lazy" src="${esc(c.img || c.img_small)}" alt="${esc(displayName(c))}">
          ${kind === 'card' && c.qty > 1 ? `<span class="gqty">${c.qty}</span>` : ''}</span>
        <span class="gpr">${price(c)}${cardBadges(c)}</span>
      </button>`
    : `<div class="rwrap">${actsHtml(c, kind)}<button class="crow ${kind === 'maybe' ? 'dim' : ''}" ${attrs(c, kind, i)}>
        ${c.art ? `<img class="rart" loading="lazy" src="${esc(c.art)}" alt="">` : ''}
        <i class="edge" style="background:${edgeColor(c)}"></i>
        <span class="mid">
          <span class="nm">${kind === 'card' && c.qty > 1 ? `<span class="q">${c.qty}×</span>` : ''}${gcName(c, esc(frontFace(displayName(c))))}</span>
          <span class="sub">${esc(subtypeOf(c))}</span>
        </span>
        <span class="rt"><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span><span class="pr">${price(c)}</span></span>
      </button></div>`;

  // Sezioni richiudibili: quelle chiuse restano chiuse (impostazione "closed", chiave raggruppamento:sezione).
  const closed = new Set(store.getSetting('closed') || []);
  const section = (title, list, kind, { key = '', note = '', summary = true } = {}) => {
    const sum = sectionSummary(list);
    const skey = `${byFunc ? 'func' : 'type'}:${key || kind}`;
    return `<div class="lsec ${closed.has(skey) ? 'closed' : ''}" ${key ? `id="g-${key}"` : ''}>
      <button class="sh" data-toggle="${esc(skey)}" aria-expanded="${!closed.has(skey)}">
        <span class="st">${title}</span><span class="sn">${kind === 'card' ? sum.count : list.length}</span>${note}
        <span class="grow"></span>
        ${summary && sum.top.length ? `<span class="fan">${[...sum.top].reverse().map((c) => `<img src="${esc(c.img_small || c.img)}" alt="">`).join('')}</span>` : ''}
        ${summary ? `<span class="stot">${euro(sum.total)}</span>` : ''}
        <span class="chev">${ICON.chev}</span>
      </button>
      <div class="${view === 'grid' ? 'grid3' : 'panel'}">${list.map((c, i) => row(c, kind, i)).join('')}</div>
    </div>`;
  };

  const filter = listFilter.get(deck.id) || '';
  el.innerHTML = `
    <div class="tools">
      <label class="field glass">
        ${ICON.search}
        <input id="lf" type="search" placeholder="Filtra nel mazzo" value="${esc(filter)}" autocomplete="off" enterkeyhint="search">
        <button class="clear" data-a="clear" aria-label="Cancella" ${filter ? '' : 'hidden'}>${ICON.close}</button>
      </label>
      <button class="tb glass" data-a="test" aria-label="Mano di prova" ${deck.cards.length ? '' : 'disabled'}>${ICON.hand}</button>
      <button class="tb glass" data-a="view" aria-label="Vista">${ICON.sliders}</button>
    </div>
    ${byFunc ? '<p class="muted small">Una carta può stare in più gruppi. Le funzioni sono riconosciute dal testo della carta: correggile dalla sua scheda se serve.</p>' : ''}
    ${deck.commanders.length ? section(deck.commanders.length > 1 ? 'Comandanti' : 'Comandante', deck.commanders, 'cmd', { summary: false })
      : `<p class="empty">Nessun comandante. <a href="#/deck/${deck.id}/search">Cercane uno</a>.</p>`}
    ${order.filter((t) => groups[t]).map((t) => section(titles[t], groups[t].sort(cmp), 'card', { key: t })).join('')}
    ${showMaybe && deck.maybe.length ? section('Forse', [...deck.maybe].sort(cmp), 'maybe', { note: '<span class="snote">fuori dalle 100</span>' }) : ''}
    <div id="cb-sec">${comboSectionHtml(deck, closed)}</div>
    <div id="tok-sec">${tokenSectionHtml(deck, view, closed)}</div>
    <p class="empty" id="lf-none" hidden>Nessuna carta con questo nome.</p>`;

  // Filtro: nasconde righe e sezioni senza ridisegnare, così la tastiera resta aperta.
  const input = $('#lf', el);
  const applyFilter = () => {
    const v = input.value;
    listFilter.set(deck.id, v);
    $('[data-a="clear"]', el).hidden = !v;
    el.classList.toggle('filtering', !!v.trim());
    let any = false;
    el.querySelectorAll('.lsec').forEach((sec) => {
      let n = 0;
      sec.querySelectorAll('[data-q]').forEach((b) => {
        const box = b.closest('.rwrap') || b;
        box.hidden = !matchWords([b.dataset.q], v);
        if (!box.hidden) n += 1;
      });
      sec.hidden = !n;
      if (n) any = true;
    });
    // Token: il sottogruppo dei segnalini sparisce se il filtro ne nasconde tutte le righe.
    el.querySelectorAll('.tkgrp').forEach((g) => { g.hidden = ![...g.querySelectorAll('[data-q]')].some((b) => !b.hidden); });
    $('#lf-none', el).hidden = any || !el.querySelector('.lsec');
  };
  input.oninput = applyFilter;
  if (filter) applyFilter();

  el.onclick = (e) => {
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (a === 'clear') { e.preventDefault(); input.value = ''; applyFilter(); return; }
    if (a === 'test') { playtest(deck); return; }
    if (a === 'view') { viewPanel(deck); return; }
    if (e.target.closest('.cbsec .cbbody')) { comboClick(el, deck, e); return; }
    const t = e.target.closest('[data-toggle]');
    if (t) {
      // Apre/chiude la sezione senza ridisegnare.
      const sec = t.closest('.lsec');
      const isClosed = sec.classList.toggle('closed');
      t.setAttribute('aria-expanded', !isClosed);
      const set = new Set(store.getSetting('closed') || []);
      // data-inv: sezione chiusa all'inizio (Combo), si salva quando è aperta.
      if (isClosed !== !!t.dataset.inv) set.add(t.dataset.toggle); else set.delete(t.dataset.toggle);
      store.setSetting('closed', [...set]);
      return;
    }
    const tk = e.target.closest('[data-tok]');
    if (tk) { openTokenFromList(el, deck, tk); return; }
    const act = e.target.closest('[data-act]');
    if (act) {
      const row = act.closest('.rwrap').querySelector('[data-name]');
      quickAction(deck, row.dataset.kind, row.dataset.name, act.dataset.act);
      return;
    }
    const b = e.target.closest('[data-name]');
    if (b) openFromList(b);
  };

  // Apre la scheda della carta toccata (page: 'prints' = direttamente sulle stampe).
  const openFromList = (b, page) => {
    const list = { cmd: deck.commanders, card: deck.cards, maybe: deck.maybe }[b.dataset.kind];
    const card = list.find((c) => c.name === b.dataset.name);
    // Le carte nell'ordine in cui si vedono (con i doppioni della vista per funzione, senza quelle
    // nascoste dal filtro): servono allo swipe.
    const filtering = el.classList.contains('filtering');
    const btns = [...el.querySelectorAll('[data-name]')].filter((x) => {
      const sec = x.closest('.lsec');
      return !(x.closest('.rwrap') || x).hidden && !sec?.hidden && (filtering || !sec?.classList.contains('closed'));
    });
    // Si ritrovano per nome nel mazzo: quelle tolte nel frattempo si saltano.
    const get = (n) => deck.commanders.find((c) => c.name === n) || deck.cards.find((c) => c.name === n)
      || deck.maybe.find((c) => c.name === n);
    if (card) openCard(card, { deck, page, nav: { items: btns.map((x) => x.dataset.name), i: Math.max(0, btns.indexOf(b)), get } });
  };
  // I gesti si attaccano una volta sola: dalla scheda carta la lista si ridisegna nella stessa #tab e
  // prima si aggiungeva ogni volta un'altra copia (v44). A ogni disegno si aggiorna solo la funzione che apre la carta.
  el._openFromList = openFromList;
  if (!el.dataset.gest) { el.dataset.gest = '1'; listGestures(el, deck, (...a) => el._openFromList(...a)); }

  // Arrivati da un anello della testata: si scorre fino a quella funzione, appena sotto le schede.
  if (listScrollTo) {
    const sec = $(`#g-${listScrollTo}`, el);
    listScrollTo = null;
    if (sec?.classList.contains('closed')) $('[data-toggle]', sec).click();
    if (sec) requestAnimationFrame(() => window.scrollTo({ top: sec.getBoundingClientRect().top + window.scrollY - stickyBottom() - 14, behavior: 'smooth' }));
  }

  ensureItalianNames(deck);
  // Combo da Spellbook: arrivate quelle nuove si ridisegna solo la sezione Combo.
  if (deck.commanders.length) loadCombos(deck).then((changed) => { if (changed && shownDeck === deck.id) redrawCombos(el, deck); });
  ensureTokens(deck).then((changed) => {
    // Arrivate le pedine: si ridisegna solo la sezione Token, se la lista di questo mazzo è ancora aperta.
    const box = $('#tok-sec', el);
    if (!changed || !box || !box.isConnected || shownDeck !== deck.id) return;
    box.innerHTML = tokenSectionHtml(deck, store.getSetting('view'), new Set(store.getSetting('closed') || []));
    if (input.value.trim()) applyFilter();
  });
}

// ---------- sezione Combo (v40, dal bozzetto in bozzetti/combo/) ----------
// Combo complete nel mazzo (da 2 carte, da 3 o più) e combo a cui manca una carta, da Commander Spellbook
// (loadCombos, le stesse del bracket). Gruppi e combo si aprono toccandoli (solo in memoria, chiusi all'inizio).
const cbOpen = new Set();
// Pezzi generici di Spellbook (v42, es. "Permanent Castable for {C}"): uno per copia richiesta, tondino tratteggiato
// e nome in inglese sottolineato; contano come carte (comboSize).
const genReq = (c) => (c.req || []).flatMap((r) => Array(r.n).fill(r));
const genName = (r) => manaHtml(r.name).replace(/ (?=<)/g, '&nbsp;'); // il simbolo resta attaccato alla parola prima
const genDots = (c) => genReq(c).map(() => `<span class="gen">${ICON.card}</span>`).join('');
const genNames = (c) => genReq(c).map((r) => ` + <u class="gen" lang="en">${genName(r)}</u>`).join('');
// Pezzi presi dal grimorio dalla combo stessa (v43): tondino più tenue col segno del grimorio, nome in grigio,
// riga che spiega perché la combo conta meno carte.
const libNote = (c) => {
  const lib = c.cards.filter((_, i) => fromLibrary(c, i));
  if (!lib.length) return '';
  const n = comboSize(c);
  return `<span class="libn">${esc(lib.map(frontFace).map((x) => x.split(',')[0]).join(', '))} ${lib.length === 1 ? 'parte' : 'partono'} dal grimorio: ${n <= 1 ? 'basta 1 carta' : `bastano ${n} carte`}</span>`;
};
const pieceDot = (c, i, src, cls = '') => fromLibrary(c, i)
  ? `<span class="libd"><img class="${cls}" src="${esc(src)}" alt="" loading="lazy">${ICON.lib}</span>`
  : `<img class="${cls}" src="${esc(src)}" alt="" loading="lazy">`;
const pieceName = (c, i, html) => (fromLibrary(c, i) ? `<span class="libnm">${html}</span>` : html);
function comboSectionHtml(deck, closed) {
  if (!deck.commanders.length) return '';
  const d = comboData(deck);
  const saved = store.getSpellbook(deck.id);
  const all = Array.isArray(d.combos) ? deckCombos(deck, d.combos) : [];
  const names = new Set([...deck.commanders, ...deck.cards].map((c) => front(c.name)));
  const almost = (d.almost || []).map((c) => ({ ...c, missing: c.cards.filter((n) => !names.has(n)) })).filter((c) => c.missing.length === 1);
  const two = all.filter(isTwoCard);
  const more = all.filter((c) => comboSize(c) > 2);
  const loading = d.combos === null && !saved && d.loading;
  if (!loading && !all.length && !almost.length) return '';
  const byFront = (n) => deck.commanders.find((c) => front(c.name) === n) || deck.cards.find((c) => front(c.name) === n);
  const key = (c) => [...c.cards].sort().join('|');
  const item = (c) => {
    const k = key(c);
    const miss = new Set(c.missing || []);
    const art = (n, i) => byFront(n)?.art || c.arts?.[i] || '';
    const img = (n, i) => byFront(n)?.img || c.imgs?.[i] || '';
    const res = comboResults(c.results);
    const zone = (i) => (c.zones?.[i] || []).map((z) => ZONES[z]).filter(Boolean).join(' o ');
    return `<div class="cbit ${cbOpen.has(k) ? 'open' : ''}" data-q="${esc(c.cards.join(' ').toLowerCase())}">
      <button class="cbrow" data-cbt="${esc(k)}">
        <span class="pcs">${c.cards.map((n, i) => pieceDot(c, i, art(n, i), miss.has(n) ? 'miss' : '')).join('')}${genDots(c)}</span>
        <span class="ctx"><b>${c.cards.map((n, i) => pieceName(c, i, miss.has(n) ? `<u>${esc(n)}</u>` : esc(n))).join(' + ')}${genNames(c)}</b><span>${esc(res.slice(0, 2).join(', ') || '')}</span>${libNote(c)}</span>
        <span class="bchev">${ICON.chev}</span>
      </button>
      <div class="cbdet">
        <div class="cbcards">${c.cards.map((n, i) => `<button class="cbcard ${miss.has(n) ? 'miss' : ''}" data-cbcard="${esc(n)}">
          <img src="${esc(img(n, i))}" alt="${esc(n)}" loading="lazy">${miss.has(n) ? '<span class="cbtag">Ti manca</span>' : zone(i) ? `<span class="cbz">${esc(zone(i))}</span>` : ''}</button>`).join('')}
          ${genReq(c).map((r) => `<div class="cbcard gen"><span class="genc">${ICON.card}<span>Una carta a scelta</span><b lang="en">${genName(r)}</b></span></div>`).join('')}</div>
        ${miss.size ? `<button class="cbadd" data-cbadd="${esc(c.missing[0])}">${ICON.plus}Aggiungi ${esc(c.missing[0])}</button>` : ''}
        ${res.length ? `<div class="cbh">Cosa fa</div><ul class="cbres">${res.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
        ${c.mana || c.pre?.length ? `<div class="cbh">Ti serve</div><ul class="cbpre">${c.mana ? `<li>Mana per farla partire: <span class="mc">${manaHtml(c.mana)}</span></li>` : ''}${(c.pre || []).map((p) => `<li lang="en">${manaHtml(p)}</li>`).join('')}</ul>` : ''}
        ${c.how?.length ? `<div class="cbh">Come funziona <span class="cben">testo di Spellbook, in inglese</span></div><ol class="cbsteps" lang="en">${c.how.map((s) => `<li>${manaHtml(s)}</li>`).join('')}</ol>` : ''}
      </div>
    </div>`;
  };
  const ALMOST_SHOWN = 8;
  const grp = (g, title, list, note = '') => {
    if (!list.length) return '';
    const shown = g === 'almost' && !cbOpen.has('almost:all') ? list.slice(0, ALMOST_SHOWN) : list;
    return `<div class="cbgrp ${cbOpen.has(`g:${g}`) ? 'open' : ''}">
      <button class="cbgh" data-cbg="${g}"><span class="cbgt">${title}</span><span class="sn">${list.length}</span>${note ? `<span class="cbgn">${note}</span>` : ''}<span class="grow"></span><span class="bchev">${ICON.chev}</span></button>
      <div class="cbgl">${shown.map(item).join('')}
        ${shown.length < list.length ? `<button class="cbmore" data-cbg="almost:all">Mostra le altre ${list.length - shown.length}</button>` : ''}</div>
    </div>`;
  };
  const at = d.at || saved?.t;
  const src = d.src === 'edh' ? 'Spellbook non risponde: combo più giocate col comandante secondo EDHREC.'
    : `Combo da Commander Spellbook · controllate ${timeAgo(at)}${d.loading ? ' · aggiorno…' : d.failed ? ' · ora non risponde' : ''}`;
  // Riepilogo sotto il titolo (variante 3 del bozzetto): tondini dei pezzi e quante combo per gruppo.
  const arts = [];
  for (const c of all) c.cards.forEach((n, i) => { const a = byFront(n)?.art || c.arts?.[i]; if (a && !arts.includes(a)) arts.push(a); });
  const fan = arts.length ? `<span class="cbfan">${arts.slice(0, 4).map((a) => `<img src="${esc(a)}" alt="" loading="lazy">`).join('')}</span>` : '';
  // v43: nell'intestazione solo le combo complete; quelle a una carta stanno nel loro gruppo.
  const summary = [[two.length, 'da 2 carte'], [more.length, 'da 3 o più']]
    .filter((x) => x[0]).map((x) => `<b>${x[0]}</b> ${x[1]}`).join(' · ') || 'Nessuna combo completa';
  // Chiusa all'inizio: in "closed" si salva "combo:open" quando è aperta.
  const open = closed.has('combo:open');
  return `<div class="lsec cbsec ${open ? '' : 'closed'}">
      <button class="sh" data-toggle="combo:open" data-inv="1" aria-expanded="${open}">
        <span class="st">Combo</span>${loading || !all.length ? '' : `<span class="sn">${all.length}</span>`}
        <span class="grow"></span><span class="chev">${ICON.chev}</span>
        <span class="cbsum">${fan}<span>${loading ? 'Cerco le combo su Commander Spellbook…' : summary}</span></span>
      </button>
      <div class="cbbody">
        ${grp('two', 'Da 2 carte', two)}
        ${grp('more', 'Da 3 o più carte', more)}
        ${grp('almost', 'Ti manca una carta', almost, 'dalle più giocate')}
        ${loading ? '<div class="bsrc">Cerco le combo su Commander Spellbook…</div>' : `<div class="bsrc">${src}</div>`}
      </div>
    </div>`;
}
function redrawCombos(el, deck) {
  const box = $('#cb-sec', el);
  if (box?.isConnected) box.innerHTML = comboSectionHtml(deck, new Set(store.getSetting('closed') || []));
}
async function comboClick(el, deck, e) {
  const g = e.target.closest('[data-cbg]');
  const t = e.target.closest('[data-cbt]');
  if (g || t) {
    const k = g ? `g:${g.dataset.cbg}` : t.dataset.cbt;
    if (g?.dataset.cbg === 'almost:all') { cbOpen.add('almost:all'); redrawCombos(el, deck); return; }
    if (cbOpen.has(k)) cbOpen.delete(k); else cbOpen.add(k);
    (g ? g.closest('.cbgrp') : t.closest('.cbit')).classList.toggle('open', cbOpen.has(k));
    return;
  }
  const add = e.target.closest('[data-cbadd]');
  const cc = e.target.closest('[data-cbcard]');
  if (!add && !cc) return;
  const name = (add || cc).dataset.cbadd || cc.dataset.cbcard;
  const mine = deck.commanders.find((c) => front(c.name) === name) || deck.cards.find((c) => front(c.name) === name);
  if (cc && mine) {
    // Swipe tra i pezzi della combo che sono nel mazzo.
    const pieces = [...cc.closest('.cbcards').querySelectorAll('[data-cbcard]:not(.miss)')].map((x) => x.dataset.cbcard);
    const get = (n) => deck.commanders.find((c) => front(c.name) === n) || deck.cards.find((c) => front(c.name) === n) || null;
    openCard(mine, { deck, nav: { items: pieces, i: Math.max(0, pieces.indexOf(name)), get } });
    return;
  }
  let card;
  try { card = await api.named(name); } catch { toast('Scryfall non risponde'); return; }
  if (cc) { openCard(card, { deck }); return; }
  const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
  if (!addCard(deck, card)) return;
  updateDeckHeader(deck);
  refreshDeck(deck);
  toast(`Aggiunta: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
    const old = JSON.parse(snap);
    deck.cards = old.cards;
    deck.maybe = old.maybe;
    store.touch(deck);
    refreshDeck(deck);
  } });
}

// ---------- sezione Token ----------
// Le carte salvate prima della v23 non hanno l'elenco delle pedine (tok): si scarica una volta sola,
// in sottofondo, poi si scaricano le pedine che non sono ancora in cache. true = è cambiato qualcosa.
const tokenLoads = new Map();
function ensureTokens(deck) {
  if (tokenLoads.has(deck.id)) return tokenLoads.get(deck.id);
  const run = (async () => {
    let changed = false;
    const { unknown } = tokenGroups(deck, store.getToken);
    if (unknown.length) {
      const { found } = await api.collection(unknown.map((c) => ({ id: c.id })), { low: true });
      const byId = new Map(found.map((c) => [c.id, c]));
      // Le carte che Scryfall non trova restano senza pedine (lista vuota): non si richiedono di nuovo.
      unknown.forEach((c) => { c.tok = byId.get(c.id)?.tok || []; });
      store.saveDecks();
      changed = true;
    }
    const { missing } = tokenGroups(deck, store.getToken);
    if (missing.length) {
      const { found } = await api.collection(missing.map((id) => ({ id })), { low: true });
      store.setTokens(found);
      changed = true;
    }
    return changed;
  })().catch(() => false).finally(() => tokenLoads.delete(deck.id));
  tokenLoads.set(deck.id, run);
  return run;
}

// Sezione Token in fondo alla lista: pedine create dalle carte del mazzo, poi i segnalini di gioco.
// Stile diverso dalle carte: riquadri tratteggiati con la carta intera accanto al nome.
function tokenSectionHtml(deck, view, closed) {
  const { tokens, game } = tokenGroups(deck, store.getToken);
  if (!tokens.length && !game.length) return '';
  const skey = 'tokens';
  const q = (g) => esc([tokenName(g.t), ...g.by.map((c) => c.name)].join(' ').toLowerCase());
  const n = (g) => `${g.by.length} ${g.by.length > 1 ? 'carte' : 'carta'}`;
  const from = (g) => `da ${esc(g.by.slice(0, 2).map((c) => frontFace(c.name).split(',')[0]).join(', '))}${g.by.length > 2 ? ` +${g.by.length - 2}` : ''}`;
  const item = (g, i) => (view === 'grid'
    ? `<button class="tkcell" data-tok="${esc(g.t.id)}" data-q="${q(g)}" style="--d:${Math.min(i, 12) * 40}ms">
        <span class="gimg"><img loading="lazy" src="${esc(tokenImg(g.t))}" alt="${esc(tokenName(g.t))}"></span>
        <span class="tkfoot"><span class="fan">${g.by.slice(0, 3).reverse().map((c) => `<img src="${esc(c.img_small || c.img)}" alt="">`).join('')}</span><span class="gpr">${n(g)}</span></span>
      </button>`
    : `<button class="tkrow" data-tok="${esc(g.t.id)}" data-q="${q(g)}" style="--d:${Math.min(i, 12) * 40}ms">
        <span class="tkcard"><img loading="lazy" src="${esc(tokenImg(g.t))}" alt=""></span>
        <span class="tkinfo">
          <span class="tknm">${esc(tokenName(g.t))}</span>
          <span class="tkty">${esc(tokenSub(g.t))}</span>
          <span class="tkfrom"><span class="tkfan">${g.by.slice(0, 4).map((c) => `<img loading="lazy" src="${esc(c.art || c.img_small)}" alt="">`).join('')}</span><span class="tkfl">${from(g)}</span></span>
        </span>
        ${g.by.length > 1 ? `<span class="tkn">${n(g)}</span>` : ''}
      </button>`);
  const list = (gs) => `<div class="${view === 'grid' ? 'grid3' : 'tklist'}">${gs.map(item).join('')}</div>`;
  return `<div class="lsec tksec ${closed.has(skey) ? 'closed' : ''}">
      <button class="sh" data-toggle="${skey}" aria-expanded="${!closed.has(skey)}">
        <span class="st">Token</span><span class="sn">${tokens.length + game.length}</span><span class="snote">fuori dalle 100</span>
        <span class="grow"></span><span class="chev">${ICON.chev}</span>
      </button>
      <div class="tkbody">
        ${tokens.length ? list(tokens) : ''}
        ${game.length ? `<div class="tkgrp"><div class="tksub">Segnalini di gioco</div>${list(game)}</div>` : ''}
      </div>
    </div>`;
}

// Apre la pedina toccata; lo swipe scorre tra le pedine visibili, nell'ordine della sezione.
function openTokenFromList(el, deck, b) {
  const { tokens, game } = tokenGroups(deck, store.getToken);
  const all = [...tokens, ...game];
  const ids = [...el.querySelectorAll('[data-tok]')].filter((x) => !x.hidden && !x.closest('[hidden]')).map((x) => x.dataset.tok);
  const items = ids.map((id) => all.find((g) => g.t.id === id)).filter(Boolean);
  const i = items.findIndex((g) => g.t.id === b.dataset.tok);
  if (i >= 0) openToken(deck, items, i);
}

// Scheda della pedina: solo da guardare (niente prezzo né azioni), con le carte del mazzo che la creano.
function openToken(deck, items, i, slide = 0, hand = null) {
  ++cardSeq; // un caricamento ancora in corso di una scheda carta non deve ridisegnare sopra la pedina
  const g = items[i];
  const t = g.t;
  const s = { face: /The Initiative/.test(t.name) && t.img_back ? 1 : 0 };
  const render = (keep) => {
    const img = (s.face && t.img_back) || t.img;
    const body = openSheet(`
      <div class="sheet-head sc-head">
        <span></span>
        ${items.length > 1 ? `<div class="card-nav">
          <button class="icon-btn" data-a="prev" ${i > 0 ? '' : 'disabled'} aria-label="Precedente">${ICON.back}</button>
          <span class="muted small">${i + 1} / ${items.length}</span>
          <button class="icon-btn" data-a="next" ${i < items.length - 1 ? '' : 'disabled'} aria-label="Successiva">${ICON.fwd}</button>
        </div>` : ''}
        <button class="icon-btn sc-x" data-close aria-label="Chiudi">${ICON.close}</button>
      </div>
      <div class="sc-slide">
      <div class="sc-stage">
        ${t.art ? `<div class="sc-glow" style="background-image:url('${esc(t.art)}')"></div>` : ''}
        <div class="card3d sc-card"><img src="${esc(img)}" alt="${esc(tokenName(t))}"><span class="c-foil"></span><span class="glare"></span></div>
      </div>
      ${t.img_back ? `<div class="sc-under"><button class="sc-pill" data-a="flip">${ICON.flip}Gira</button></div>` : ''}
      <div class="sc-title"><h2>${esc(tokenName(t))}</h2></div>
      <div class="sc-type">${esc(tokenSub(t))}</div>
      <div class="sc-tags"><span class="sc-tag">Token · fuori dalle 100</span></div>
      ${t.oracle_text ? `<div class="sc-box sc-text">${textHtml(t.oracle_text).replace(/\(([^()]*)\)/g, '<i>($1)</i>')}</div>` : ''}
      <div class="sc-box">
        <div class="sc-lab">Creato da <span>${g.by.length === 1 ? 'una carta del mazzo' : `${g.by.length} carte del mazzo`}</span></div>
        <div class="tkby">${g.by.map((c) => `<button class="tkbyrow" data-by="${esc(c.name)}">
          ${c.art ? `<img src="${esc(c.art)}" alt="">` : '<i></i>'}<span>${esc(frontFace(c.name))}</span><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span>
        </button>`).join('')}</div>
      </div>
      </div>`, keep);
    sheetEl.classList.add('cardmode');
    setSheetTint(deck, t);
    const go = async (d, out, hand) => {
      await (out || (hand ? null : slideOut(d)));
      if (!sheetOpen) return;
      hand?.before();
      openToken(deck, items, i + d, d, hand);
    };
    const peek = (d) => { const x = items[i + d]?.t; return x && { img: x.img, name: tokenName(x) }; };
    sheetSwipe = { can: (d) => i + d >= 0 && i + d < items.length, go, peek };
    if (!keep && slide) { if (hand) hand.after(); else slideIn(slide); }
    body.onchange = null;
    body.oninput = null;
    body.onclick = (e) => {
      const by = e.target.closest('[data-by]')?.dataset.by;
      if (by) {
        // Apre la carta che crea la pedina; lo swipe scorre tra le carte che la creano.
        const names = g.by.map((c) => c.name);
        const get = (n) => deck.commanders.find((c) => c.name === n) || deck.cards.find((c) => c.name === n);
        const card = get(by);
        if (!card) return;
        // Col tasto indietro si torna alla pedina, ritrovata nel mazzo com'è adesso (se nel frattempo
        // hai tolto la carta, la pedina può non esserci più: allora si chiude la scheda).
        pushSheetStep(() => {
          const { tokens, game } = tokenGroups(deck, store.getToken);
          const fresh = [...tokens, ...game];
          const key = (x) => x.t.oracle_id || x.t.name; // stessa pedina anche se ora viene da un'altra stampa
          const now = items.map((x) => fresh.find((f) => key(f) === key(x))).filter(Boolean);
          const j = now.findIndex((x) => key(x) === key(g));
          if (j >= 0) openToken(deck, now, j); else closeSheet();
        });
        openCard(card, { deck, nav: { items: names, i: names.indexOf(by), get } });
        return;
      }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'flip') { s.face = s.face ? 0 : 1; render(true); }
      else if (a === 'prev' && i > 0) go(-1);
      else if (a === 'next' && i < items.length - 1) go(1);
    };
  };
  render(false);
}

// Fondo delle schede ferme in alto (barra + schede): il contenuto va sotto questo punto.
function stickyBottom() {
  const tabs = $('.ptabs');
  const bar = $('.dtop');
  return (bar?.offsetHeight || 0) + (tabs?.offsetHeight || 0);
}

// ---------- v21: gesti sulla lista ----------
const ACTS = {
  copy: ['plus', 'Copia', 'a-copy'],
  minus: ['minus', '−1', 'a-del'],
  remove: ['trash', 'Togli', 'a-del'],
  maybe: ['bookmark', 'Forse', 'a-maybe'],
  deck: ['intoDeck', 'Mazzo', 'a-copy'],
};
// Azioni nascoste a destra della riga, rivelate dallo swipe a sinistra.
function actsHtml(c, kind) {
  const acts = rowActions(c, kind);
  if (!acts.length) return '';
  return `<div class="acts">${acts.map((a) => `<button class="${ACTS[a][2]}" data-act="${a}">${ICON[ACTS[a][0]]}${ACTS[a][1]}</button>`).join('')}</div>`;
}

// Azione rapida (swipe o anteprima): copia, sposta in forse/mazzo, togli. Togli e sposta si possono annullare.
function quickAction(deck, kind, name, act) {
  const list = kind === 'maybe' ? deck.maybe : deck.cards;
  const card = list.find((c) => c.name === name);
  if (!card) return;
  const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
  const nm = frontFace(displayName(card));
  let msg;
  if (act === 'copy') { changeQty(deck, name, 1); toast(`${nm}: ${card.qty} copie`); }
  else if (act === 'maybe') { addMaybe(deck, card); msg = `In forse: ${nm}`; }
  else if (act === 'deck') { if (addCard(deck, card)) msg = `Nel mazzo: ${nm}`; }
  else if (act === 'minus') { changeQty(deck, name, -1); msg = `Tolta una copia: ${nm} (${card.qty})`; }
  else if (act === 'remove') {
    if (kind === 'maybe') removeMaybe(deck, name); else changeQty(deck, name, -1);
    msg = `Tolta: ${nm}`;
  }
  if (msg) {
    toast(msg, { label: 'Annulla', fn: () => {
      const old = JSON.parse(snap);
      deck.cards = old.cards;
      deck.maybe = old.maybe;
      store.touch(deck);
      if (location.hash.includes(deck.id)) refreshDeck(deck);
    } });
  }
  refreshDeck(deck);
}

// Swipe a sinistra sulle righe (azioni) e pressione lunga su righe e carte della griglia (anteprima).
// Il tocco normale resta all'onclick della lista; dopo un gesto il click che segue viene ignorato.
// peek(item): anteprima diversa da quella del Mazzo (es. carte di Idee).
function listGestures(el, deck, openFromList, peek = (item) => peekCard(deck, item, openFromList)) {
  let g = null;
  let openWrap = null;
  let swallowUntil = 0;
  const width = (wrap) => wrap.querySelectorAll('.acts button').length * CONFIG.ROW_SWIPE_PX[1];
  const setX = (wrap, x, anim) => { wrap.classList.toggle('anim', anim); wrap.style.setProperty('--x', `${x}px`); };
  const closeOpen = () => { if (openWrap) { setX(openWrap, 0, true); openWrap = null; } };

  el.addEventListener('touchstart', (e) => {
    g = null;
    if (e.touches.length > 1 || e.target.closest('.acts')) return;
    // La riga aperta può non esserci più (ridisegnata dopo un'azione): allora non c'è niente da richiudere.
    if (openWrap && !openWrap.isConnected) openWrap = null;
    // Con una riga aperta, il primo tocco altrove (o sulla riga stessa) la richiude e basta.
    if (openWrap && !openWrap.contains(e.target)) { closeOpen(); g = { swallow: true }; return; }
    const item = e.target.closest('.crow, .gcard, .icard, .rrow');
    if (!item) return;
    const t = e.touches[0];
    const wrap = item.closest('.rwrap');
    g = { item, wrap, x0: t.clientX, y0: t.clientY, dx: 0, dir: null, base: wrap && wrap === openWrap ? -width(wrap) : 0 };
    // Le righe delle ricerche recenti (v71) hanno solo lo swipe.
    if (!item.matches('.rrow')) g.timer = setTimeout(() => {
      if (!g || g.dir) return;
      g.long = true;
      navigator.vibrate?.(15);
      peek(item);
    }, CONFIG.LONG_PRESS_MS);
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (!g?.item) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x0;
    const dy = t.clientY - g.y0;
    g.dx = dx;
    if (Math.hypot(dx, dy) > 8) clearTimeout(g.timer);
    if (!g.dir && Math.hypot(dx, dy) > 10) g.dir = Math.abs(dx) > Math.abs(dy) * CONFIG.SWIPE_RATIO ? 'h' : 'v';
    if (g.dir !== 'h' || !g.wrap || g.long) return;
    const w = width(g.wrap);
    if (!w) return;
    let x = g.base + dx;
    // Oltre i bordi la riga si sposta poco (elastico).
    if (x > 0) x *= 0.2;
    if (x < -w) x = -w + (x + w) * 0.2;
    setX(g.wrap, x, false);
  }, { passive: true });

  const end = () => {
    if (!g) return;
    clearTimeout(g.timer);
    if (g.swallow || g.long || g.dir === 'h') swallowUntil = Date.now() + 500;
    if (g.dir === 'h' && g.wrap && !g.long && width(g.wrap)) {
      const x = g.base + g.dx;
      if (x < -CONFIG.ROW_SWIPE_PX[0]) {
        if (openWrap && openWrap !== g.wrap) closeOpen();
        setX(g.wrap, -width(g.wrap), true);
        openWrap = g.wrap;
      } else {
        setX(g.wrap, 0, true);
        if (openWrap === g.wrap) openWrap = null;
      }
    } else if (!g.dir && !g.long && openWrap && openWrap.contains(g.item)) {
      // Tocco sulla riga aperta: si richiude.
      closeOpen();
      swallowUntil = Date.now() + 500;
    }
    g = null;
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
  // Il click dopo uno swipe, una pressione lunga o una chiusura non apre la scheda.
  el.addEventListener('click', (e) => {
    if (Date.now() < swallowUntil && !e.target.closest('.acts')) { e.stopPropagation(); e.preventDefault(); swallowUntil = 0; }
  }, true);
  // Niente menu del browser (salva immagine...) tenendo premuto su righe e carte.
  el.addEventListener('contextmenu', (e) => { if (e.target.closest('.crow, .gcard, .icard')) e.preventDefault(); });
}

// Anteprima con la pressione lunga sulle carte del mazzo: Scheda, Stampe e le azioni rapide.
function peekCard(deck, item, openFromList) {
  const kind = item.dataset.kind;
  const list = { cmd: deck.commanders, card: deck.cards, maybe: deck.maybe }[kind];
  const card = list?.find((c) => c.name === item.dataset.name);
  if (!card) return;
  const acts = [['card', 'card', 'Scheda'], ['prints', 'layers', 'Stampe']];
  if (kind === 'card') acts.push(['maybe', 'bookmark', 'Forse'], [card.qty > 1 ? 'minus' : 'remove', 'trash', card.qty > 1 ? 'Togli 1' : 'Togli']);
  if (kind === 'maybe') acts.push(['deck', 'intoDeck', 'Mazzo'], ['remove', 'trash', 'Togli']);
  const sub = `${card.set_name || ''}${card.set_name ? ' · ' : ''}${card.foil ? 'foil · ' : ''}${euro(cardPrice(card) || null)}`;
  showPeek(card, sub, acts, (a) => {
    if (a === 'card') openFromList(item);
    else if (a === 'prints') openFromList(item, 'prints');
    else quickAction(deck, kind, card.name, a);
  });
}

// Anteprima: sfondo sfocato, carta grande, riga sotto il nome (sub), pulsanti [azione, icona, testo].
// Si chiude toccando fuori o col tasto indietro (ha un passo nella cronologia); onAct(azione) parte dopo la chiusura.
function showPeek(card, sub, acts, onAct) {
  const page = $('.deckpage, .gsearch');
  if (!page || $('.peek')) return;
  const pk = document.createElement('div');
  pk.className = 'peek';
  pk.innerHTML = `
    <div class="pk-card"><img src="${esc(card.img || card.img_small)}" alt="${esc(card.name)}"></div>
    <div class="pk-info">
      <div class="pk-n">${esc(frontFace(displayName(card)))}</div>
      <div class="pk-s">${esc(sub)}</div>
    </div>
    <div class="pk-acts">${acts.map(([a, ic, label]) => `<button data-pk="${a}" class="${a === 'remove' || a === 'minus' ? 'd' : a === 'own' ? 'off' : label.length > 10 ? 'wide' : ''}">${ICON[ic]}${label}</button>`).join('')}</div>`;
  // Sul body (non dentro la pagina) perché lo sfondo sfocato veda la lista dietro; i colori del mazzo si copiano.
  pk.style.cssText = page.style.cssText;
  document.body.append(pk);
  document.body.classList.add('noscroll');
  pk.getBoundingClientRect();
  requestAnimationFrame(() => pk.classList.add('on'));
  history.pushState({ peek: true }, '');

  let then = null;
  const onPop = () => {
    window.removeEventListener('popstate', onPop);
    pk.classList.remove('on');
    document.body.classList.remove('noscroll');
    setTimeout(() => pk.remove(), 300);
    if (then) then();
  };
  window.addEventListener('popstate', onPop);
  // Si chiude sempre tornando indietro nella cronologia; l'azione scelta parte dopo.
  // Una volta sola: un secondo tocco durante la chiusura tornerebbe indietro di un altro passo (fuori dall'app).
  let closing = false;
  const close = (fn = null) => { if (closing) return; closing = true; then = fn; history.back(); };
  // Il click che il browser genera quando si alza il dito della pressione lunga non deve chiudere
  // l'anteprima: i tocchi valgono solo dopo che quel dito è stato alzato.
  let armed = false;
  const arm = () => { document.removeEventListener('touchend', arm); setTimeout(() => { armed = true; }, 350); };
  document.addEventListener('touchend', arm);
  setTimeout(() => { armed = true; }, 2500);
  pk.onclick = (e) => {
    if (!armed) return;
    const a = e.target.closest('[data-pk]')?.dataset.pk;
    if (!a) { if (!e.target.closest('.pk-card')) close(); return; }
    close(() => onAct(a));
  };
  pk.oncontextmenu = (e) => e.preventDefault();
}

// Pannello Vista: lingua, lista/immagini, raggruppamento, ordine, sezione Forse.
// Ogni scelta si applica subito alla lista dietro; il pannello resta aperto.
function viewPanel(deck) {
  const seg = (key, opts, cur) => `
    <div class="seg">${opts.map(([v, label]) => `<button data-k="${key}" data-v="${v}" class="${v === cur ? 'active' : ''}">${label}</button>`).join('')}</div>`;
  const render = (keep) => {
    const showMaybe = store.getSetting('showMaybe') !== false;
    const body = openSheet(`
      <div class="sheet-head"><strong class="vp-title">Vista</strong><button class="icon-btn" data-close aria-label="Chiudi">${ICON.close}</button></div>
      <div class="vp">
        <div class="vp-row"><span>Lingua</span>${seg('lang', [['en', 'Inglese'], ['it', 'Italiano']], store.getSetting('lang') === 'it' ? 'it' : 'en')}</div>
        <div class="vp-row"><span>Mostra</span>${seg('view', [['list', 'Lista'], ['grid', 'Immagini']], store.getSetting('view') === 'grid' ? 'grid' : 'list')}</div>
        <div class="vp-row"><span>Raggruppa</span>${seg('group', [['type', 'Per tipo'], ['func', 'Per funzione']], store.getSetting('group') === 'func' ? 'func' : 'type')}</div>
        <div class="vp-row"><span>Ordina</span>${seg('sort', SORTS_LIST, store.getSetting('sort') || 'cost')}</div>
        <div class="vp-row"><span>Sezione Forse</span>
          <button class="switch ${showMaybe ? 'on' : ''}" data-k="showMaybe" role="switch" aria-checked="${showMaybe}" aria-label="Sezione Forse"><i></i></button></div>
      </div>`, keep);
    body.onclick = (e) => {
      const b = e.target.closest('[data-k]');
      if (!b) return;
      const k = b.dataset.k;
      store.setSetting(k, k === 'showMaybe' ? !showMaybe : b.dataset.v);
      refreshDeck(deck);
      render(true);
    };
  };
  render(false);
}

// ---------- ricerca ----------
// v31: nuovo aspetto (bozzetto in bozzetti/cerca/): barra ferma con casella, filtri e pillole per tipo,
// riepilogo che apre il pannello Filtri e vista, carte intere in 2 colonne come in Idee.
function getSearchState(key, deck) {
  if (!searchState.has(key)) {
    searchState.set(key, {
      q: '', type: '', cards: [], page: 1, hasMore: false, total: 0, loading: false, error: null, ran: null,
      filters: { cmdOnly: !!deck && deck.commanders.length === 0, identity: true, legal: true },
    });
  }
  return searchState.get(key);
}

const searchSort = () => store.getSetting('searchSort') || 'edhrec';
const searchHideOwned = () => !!store.getSetting('searchHideOwned');
// Nel mazzo senza comandante e senza filtri non si cerca nulla; la ricerca globale mostra sempre qualcosa.
const canRun = (st, deck) => !deck || !!searchQuery(st, deck);
const rememberSearch = (q) => {
  const list = store.getSetting('recentSearches') || [];
  const next = pushRecent(list, q, CONFIG.RECENT_SEARCHES);
  if (next.join('\n') !== list.join('\n')) store.setSetting('recentSearches', next);
};
const fmtInt = new Intl.NumberFormat('it-IT');

function renderSearch(el, deck) {
  const key = deck ? deck.id : 'global';
  const st = getSearchState(key, deck);
  // Carte del mazzo: spunta al posto del "+" (resta il "+" per quelle di cui si possono avere altre copie).
  const isCmd = (c) => !!deck?.commanders.some((x) => x.name === c.name);
  const entry = (c) => deck?.cards.find((x) => x.name === c.name);
  const owned = (c) => isCmd(c) || !!entry(c);
  const canAdd = (c) => !isCmd(c) && (!entry(c) || entry(c).qty < maxCopies(c));
  const shown = (c) => !(deck && searchHideOwned() && owned(c));
  const cmdShort = () => (deck.commanders.length > 1 ? 'i comandanti' : frontFace(deck.commanders[0].name).split(',')[0]);
  let vis = []; // carte visibili, nell'ordine della griglia (data-i)

  el.innerHTML = `
    <div class="s-tools">
      <div class="tools">
        <label class="field glass">
          ${ICON.search}
          <input id="q" type="search" placeholder="Cerca una carta, anche in italiano" value="${esc(st.q)}" autocomplete="off" enterkeyhint="search">
          <button class="clear" data-a="clear" aria-label="Cancella" ${st.q ? '' : 'hidden'}>${ICON.close}</button>
        </label>
        <button class="tb glass" data-a="panel" aria-label="Filtri e vista">${ICON.sliders}</button>
      </div>
      <button class="ictx" data-a="panel" id="s-ctx"></button>
      <div class="tpills">${SEARCH_TYPES.map(([v, l]) => `<button class="tpill ${st.type === v ? 'on' : ''}" data-t="${v}">${l}</button>`).join('')}</div>
    </div>
    <div id="results"></div>`;

  const results = $('#results', el);
  // Numero di carte: con le tue nascoste si tolgono quelle nascoste tra le già scaricate (esatto quando sono tutte).
  const shownTotal = () => st.total - (st.cards.length - vis.length);
  const ctxHtml = () => {
    const parts = [];
    if (st.ran && st.cards.length) {
      const n = Math.max(shownTotal(), vis.length);
      parts.push(`<b>${fmtInt.format(n)}</b> ${n === 1 ? 'carta' : 'carte'}`);
    }
    if (deck && st.filters.identity && deck.commanders.length) parts.push(esc(`Colori di ${cmdShort()}`));
    if (deck && st.filters.cmdOnly) parts.push('Solo comandanti');
    if (st.filters.legal) parts.push('Legali');
    if (deck && searchHideOwned()) parts.push('Nascoste le tue');
    parts.push(SEARCH_SORTS.find(([v]) => v === searchSort())[2]);
    if (st.itMatch) parts.push('trovate col nome italiano');
    return parts.join(' <i>·</i> ');
  };
  const tile = (c, i) => {
    let right = '';
    if (deck) {
      right = canAdd(c) ? `<button class="addb" data-add="${i}" aria-label="Aggiungi">${ICON.plus}</button>`
        : `<span class="addb done" aria-label="Già nel mazzo">${ICON.check}</span>`;
    } else {
      const ds = decksWith(store.getDecks(), c.name);
      if (ds.length) {
        right = `<span class="s-in"><i style="background:${edgeColor({ color_identity: deckIdentity(ds[0]) })}"></i>${ds.length > 1 ? `In ${ds.length} mazzi` : esc(ds[0].name.split(',')[0])}</span>`;
      }
    }
    return `<div class="icard">
      <button class="iimg" data-i="${i}"><img loading="lazy" src="${esc(c.img || c.img_small)}" alt="${esc(c.name)}">
        ${deck?.maybe.some((x) => x.name === c.name) ? `<span class="imb" title="In Forse">${ICON.bookmark}</span>` : ''}</button>
      <div class="iinfo"><span class="s-price">${euro(c.eur)}${cardBadges(c)}</span>${right}</div>
    </div>`;
  };
  const recentHtml = () => {
    const list = store.getSetting('recentSearches') || [];
    if (deck || st.q.trim() || !list.length) return '';
    // v71: righe con lo swipe a sinistra → Togli; la frase sotto sparisce dopo il primo swipe che toglie una ricerca.
    return `<div class="s-head"><span class="st">Ricerche recenti</span><span class="grow"></span><button class="clr" data-a="clear-recent">Cancella tutte</button></div>
      <div class="rlist">${list.map((x) => `<div class="rwrap">
        <button class="rrow" data-r="${esc(x)}">${ICON.clock}<span>${esc(x)}</span>${ICON.fwd}</button>
        <div class="acts"><button class="a-del" data-rdel="${esc(x)}">${ICON.trash}Togli</button></div></div>`).join('')}</div>
      ${store.getSetting('recentSwiped') ? '' : '<p class="rhint">Swipe a sinistra su una ricerca per toglierla</p>'}`;
  };
  const draw = () => {
    vis = st.cards.filter(shown);
    $('#s-ctx', el).innerHTML = ctxHtml();
    if (st.error) { results.innerHTML = `<p class="empty">${esc(st.error)}</p>`; return; }
    const recent = recentHtml();
    if (!vis.length) {
      results.innerHTML = recent + `<p class="empty">${st.loading ? 'Cerco…'
        : st.ran ? (st.cards.length ? 'Hai già tutte queste carte.' : 'Nessun risultato.')
          : 'Scrivi il nome di una carta.'}</p>`;
      if (!st.loading && st.hasMore) { st.page += 1; run(true); }
      return;
    }
    const browsing = !st.q.trim() && searchSort() === 'edhrec';
    const title = !browsing ? 'Risultati'
      : deck && st.filters.cmdOnly ? 'Comandanti più giocati'
        : deck && st.filters.identity && deck.commanders.length ? 'Più giocate nei tuoi colori' : 'Più giocate in Commander';
    results.innerHTML = `${recent}
      <div class="s-head"><span class="st">${title}</span><span class="grow"></span>${browsing ? '' : `<span class="stot">${fmtInt.format(Math.max(shownTotal(), vis.length))}</span>`}</div>
      <div class="igrid">${vis.map(tile).join('')}</div>
      ${st.hasMore ? `<button class="more-btn glass" id="more" ${st.loading ? 'disabled' : ''}>${st.loading ? 'Carico…' : 'Carica altri'}</button>` : ''}`;
    // Con le tue nascoste possono restarne poche: si scarica subito la pagina successiva.
    if (vis.length < CONFIG.SEARCH_MIN_SHOWN && st.hasMore && !st.loading) { st.page += 1; run(true); }
  };

  el._draw = draw; // il pannello "Aggiungi a un mazzo" ridisegna dopo la scelta

  let token = 0;
  const run = async (append = false) => {
    if (!canRun(st, deck)) { st.cards = []; st.ran = null; st.total = 0; st.hasMore = false; draw(); return; }
    const query = searchQuery(st, deck);
    const order = searchSort();
    const my = ++token;
    st.loading = true; st.error = null;
    if (!append) { st.page = 1; st.cards = []; st.hasMore = false; }
    draw();
    try {
      // prefer:default: ordinando per prezzo Scryfall mostrerebbe la stampa più cara (es. giapponese o promo).
      let r = await api.search(`${query} prefer:default`, { page: st.page, order });
      st.itMatch = false;
      // Niente in inglese: riprovo col nome italiano, poi prendo le versioni inglesi (con i prezzi).
      if (!append && !r.cards.length && st.q.trim()) {
        const it = await api.search(`${query} lang:it`, { multilingual: true, order });
        if (it.cards.length) {
          const { found } = await api.collection([...new Set(it.cards.map((c) => c.oracle_id))].slice(0, 75).map((id) => ({ oracle_id: id })));
          r = { cards: found, total: found.length, hasMore: false };
          st.itMatch = true;
        }
      }
      if (my !== token) return;
      st.cards = append ? [...st.cards, ...r.cards] : r.cards;
      st.total = r.total; st.hasMore = r.hasMore; st.ran = `${query}|${order}`;
    } catch (e) {
      if (my !== token) return;
      st.error = e.message;
    }
    st.loading = false;
    draw();
  };

  // Pannello Filtri e vista: ordine, filtri, aiuto sulla sintassi. Resta aperto mentre si sceglie.
  const panel = () => {
    const sw = (k, on, label, sub = '') => `<div class="vp-row"><span class="vlab">${label}${sub ? `<small>${esc(sub)}</small>` : ''}</span>
      <button class="switch ${on ? 'on' : ''}" data-k="${k}" role="switch" aria-checked="${on}" aria-label="${label}"><i></i></button></div>`;
    const render = (keep) => {
      const body = openSheet(`
        <div class="sheet-head"><strong class="vp-title">Filtri e vista</strong><button class="icon-btn" data-close aria-label="Chiudi">${ICON.close}</button></div>
        <div class="vp">
          <div class="vp-row col"><span>Ordina</span>
            <div class="seg wide">${SEARCH_SORTS.map(([v, l]) => `<button data-k="sort" data-v="${v}" class="${v === searchSort() ? 'active' : ''}">${l}</button>`).join('')}</div></div>
          <p class="vp-h">Filtri</p>
          ${deck && deck.commanders.length ? sw('identity', st.filters.identity, 'Colori del comandante', `Solo carte giocabili con ${cmdShort()}`) : ''}
          ${sw('legal', st.filters.legal, 'Legali in Commander')}
          ${deck ? sw('cmdOnly', st.filters.cmdOnly, 'Solo comandanti') : ''}
          ${deck ? sw('hideOwned', searchHideOwned(), 'Nascondi quelle già nel mazzo') : ''}
          <p class="vp-note">Oltre al nome (inglese o italiano) puoi usare la sintassi di Scryfall: <code>t:dragon</code> tipo, <code>o:draw</code> testo, <code>mv&lt;=3</code> costo.</p>
        </div>`, keep);
      body.onclick = (e) => {
        const b = e.target.closest('[data-k]');
        if (!b) return;
        const k = b.dataset.k;
        if (k === 'sort') store.setSetting('searchSort', b.dataset.v);
        else if (k === 'hideOwned') store.setSetting('searchHideOwned', !searchHideOwned());
        else st.filters[k] = !st.filters[k];
        if (k === 'hideOwned') draw(); else run();
        render(true);
      };
    };
    render(false);
  };

  const input = $('#q', el);
  const clearBtn = $('[data-a="clear"]', el);
  let timer;
  input.oninput = () => {
    st.q = input.value;
    clearBtn.hidden = !st.q;
    clearTimeout(timer);
    timer = setTimeout(() => run(), CONFIG.SEARCH_DEBOUNCE_MS);
  };
  input.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(timer); input.blur(); rememberSearch(st.q); run(); } };

  el.onclick = async (e) => {
    if (e.target.closest('[data-a="clear"]')) {
      e.preventDefault();
      st.q = ''; input.value = ''; clearBtn.hidden = true;
      clearTimeout(timer); run(); input.focus();
      return;
    }
    if (e.target.closest('[data-a="panel"]')) { panel(); return; }
    // Ricerche recenti: Togli (dallo swipe) e Cancella tutte, sempre con Annulla.
    const rdel = e.target.closest('[data-rdel]')?.dataset.rdel;
    if (rdel != null || e.target.closest('[data-a="clear-recent"]')) {
      const old = store.getSetting('recentSearches') || [];
      store.setSetting('recentSearches', rdel != null ? dropRecent(old, rdel) : []);
      if (rdel != null) store.setSetting('recentSwiped', true);
      draw();
      toast(rdel != null ? 'Ricerca tolta' : 'Ricerche recenti cancellate', { label: 'Annulla', fn: () => {
        store.setSetting('recentSearches', old);
        draw();
      } });
      return;
    }
    const t = e.target.closest('[data-t]');
    if (t) {
      if (st.type === t.dataset.t) return;
      st.type = t.dataset.t;
      el.querySelectorAll('.tpill').forEach((b) => b.classList.toggle('on', b === t));
      run();
      return;
    }
    const r = e.target.closest('[data-r]');
    if (r) {
      st.q = r.dataset.r; input.value = st.q; clearBtn.hidden = false;
      rememberSearch(st.q); run();
      return;
    }
    if (e.target.closest('#more')) { st.page += 1; run(true); return; }
    const add = e.target.closest('[data-add]');
    if (add) {
      const card = vis[+add.dataset.add];
      rememberSearch(st.q);
      if (deck.commanders.length === 0 && canBeCommander(card)) {
        await setCommander(deck, card);
        refreshDeck(deck);
        return;
      }
      const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
      if (!addCard(deck, card)) return;
      updateDeckHeader(deck);
      draw();
      toast(`Aggiunta: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
        const old = JSON.parse(snap);
        deck.cards = old.cards;
        deck.maybe = old.maybe;
        store.touch(deck);
        updateDeckHeader(deck);
        draw();
      } });
      return;
    }
    const i = e.target.closest('[data-i]')?.dataset.i;
    if (i == null) return;
    openAt(+i);
  };

  // Apre la carta i della griglia (page: 'prints' = direttamente sulle stampe).
  const openAt = (i, page) => {
    rememberSearch(st.q);
    // Swipe sulle carte visibili; in fondo a quelle caricate si scarica la pagina successiva di Scryfall.
    let items = vis.slice();
    const more = {
      can: () => st.hasMore && !st.loading,
      load: async () => {
        const n = st.cards.length;
        st.page += 1;
        await run(true);
        if (st.error) throw new Error(st.error);
        items = [...items, ...st.cards.slice(n).filter(shown)];
        return items;
      },
    };
    openCard(vis[i], { deck, page, fromSearch: true, nav: { items, i, get: (c) => c, total: Math.max(shownTotal(), vis.length), more } });
  };

  // v71 (bozzetto in bozzetti/cerca-peek/): pressione lunga su una carta → anteprima. Nel mazzo Scheda, Stampe,
  // Forse e Aggiungi ("Nel mazzo" se non se ne possono aggiungere altre); nella ricerca globale Scheda, Stampe
  // e Aggiungi a un mazzo. Lo swipe a sinistra vale sulle ricerche recenti.
  el._peek = (item) => {
    if (!item.matches('.icard')) return;
    const i = +item.querySelector('[data-i]')?.dataset.i;
    const card = vis[i];
    if (!card) return;
    const acts = [['card', 'card', 'Scheda'], ['prints', 'layers', 'Stampe']];
    let sub = euro(card.eur);
    if (deck) {
      if (!owned(card) && !deck.maybe.some((x) => x.name === card.name)) acts.push(['maybe', 'bookmark', 'Forse']);
      acts.push(canAdd(card) ? ['add', 'plus', 'Aggiungi'] : ['own', 'check', 'Nel mazzo']);
    } else {
      const ds = decksWith(store.getDecks(), card.name);
      if (ds.length) sub += ` · ${ds.length > 1 ? `In ${ds.length} mazzi` : `In ${ds[0].name.split(',')[0]}`}`;
      if (store.getDecks().length) acts.push(['pick', 'plus', 'Aggiungi a un mazzo']);
    }
    showPeek(card, `${card.set_name ? `${card.set_name} · ` : ''}${sub}`, acts, (a) => {
      if (a === 'card' || a === 'prints') openAt(i, a === 'prints' ? 'prints' : undefined);
      else if (a === 'add') $(`[data-add="${i}"]`, el)?.click();
      else if (a === 'pick') { rememberSearch(st.q); pickDeck(card); }
      else if (a === 'maybe') {
        rememberSearch(st.q);
        const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
        if (!addMaybe(deck, card)) return;
        updateDeckHeader(deck);
        draw();
        toast(`In forse: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
          const old = JSON.parse(snap);
          deck.cards = old.cards;
          deck.maybe = old.maybe;
          store.touch(deck);
          updateDeckHeader(deck);
          draw();
        } });
      }
    });
  };
  // I gesti si attaccano una volta sola (vedi v44); a ogni disegno si aggiorna solo el._peek.
  if (!el.dataset.sgest) { el.dataset.sgest = '1'; listGestures(el, deck, null, (item) => el._peek?.(item)); }

  const k = canRun(st, deck) ? `${searchQuery(st, deck)}|${searchSort()}` : null;
  if (k && (st.ran !== k || !st.cards.length)) run();
  else draw();
}

// Aggiorna solo la testata (numeri, curva, anelli, comandante), senza ridisegnare la scheda aperta.
function updateDeckHeader(deck) {
  const head = $('#deck-head');
  if (!head) return;
  head.innerHTML = deckHeadHtml(deck);
  updateTopSub(deck);
  // Il comandante può essere cambiato: colori e sfondo seguono.
  const page = $('.deckpage');
  const [c1, c2] = deckTint(deckIdentity(deck));
  page.style.setProperty('--c1', c1);
  page.style.setProperty('--c2', c2);
  const art = deck.commanders[0]?.art;
  let amb = $('.ambient', page);
  if (art && !amb) { amb = document.createElement('div'); amb.className = 'ambient'; page.prepend(amb); }
  if (amb) { if (art) amb.style.backgroundImage = `url('${art.replace(/'/g, '%27')}')`; else amb.remove(); }
  onDeckScroll();
}

function renderGlobalSearch() {
  app.innerHTML = `<div class="gsearch">
    <header class="gtop"><a class="ic" href="#/" aria-label="Indietro">${ICON.back}</a><h1 class="ttl">Cerca</h1></header>
    <main id="tab" class="pad"></main></div>`;
  scrollTo(0, 0); // si arriva dalla home, che può essere scorsa in giù
  renderSearch($('#tab'), null);
}

// ---------- scheda carta ----------
// Ogni apertura ha un numero: i caricamenti finiti dopo uno swipe o dopo la chiusura non ridisegnano più.
let cardSeq = 0;

// Immagini caricate in anticipo (v66): le carte vicine nella scheda, così lo swipe non mostra il riquadro vuoto.
// Si tengono gli oggetti Image (non solo le promesse) perché il browser non butti l'immagine già decodificata.
const imgReady = new Map();
function preloadImg(url) {
  if (!url) return Promise.resolve();
  let e = imgReady.get(url);
  if (!e) {
    const im = new Image();
    im.decoding = 'async';
    im.src = url;
    e = { im, p: im.decode().catch(() => {}) };
    imgReady.set(url, e);
    if (imgReady.size > 40) imgReady.delete(imgReady.keys().next().value);
  }
  return e.p;
}

// Immagine che la scheda mostrerà per una carta (faccia davanti): la stampa italiana nitida se la lingua è IT
// e la traduzione è già salvata, altrimenti quella inglese. Stessa regola di render() in openCard.
function sheetImgOf(c) {
  if (!c) return '';
  const it = store.getSetting('lang') === 'it' ? store.getItalian(c.oracle_id) : null;
  const hi = it?.itv === api.ITALIAN_V && (it.itHi || []).find((p) => p[0] === c.set && p[1] === c.cn);
  return hi ? hi[2] : c.img;
}

// ctx.dry (v68): restituisce solo l'HTML del contenuto della carta (.sc-slide), senza aprire niente:
// serve al carosello per preparare la carta prima e quella dopo.
function openCard(card, ctx = {}) {
  const { deck, nav } = ctx;
  const seq = ctx.dry ? -1 : ++cardSeq;
  // pq: filtro delle stampe; pmode: 'all' (tutte) o 'art' (un riquadro per artwork); pArt: artwork aperto.
  // page: 'card' (scheda) o 'prints' (pagina delle stampe); top: al prossimo disegno si torna in cima.
  const s = { shown: card, face: 0, prints: null, it: undefined, itLoading: false, pq: '', pmode: 'all', pArt: null, page: 'card', top: false };

  const inDeck = () => deck?.cards.find((c) => c.name === card.name);
  const inMaybe = () => deck?.maybe.find((c) => c.name === card.name);
  const isCmd = () => deck?.commanders.some((c) => c.name === card.name);
  // La carta è "tua" (nel mazzo, in forse o comandante): scegliere una stampa la salva.
  const owned = () => !!(inDeck() || inMaybe() || isCmd());
  const lang = () => store.getSetting('lang');

  // Traduzione già salvata e valida: la usa subito e restituisce true (niente richiesta, niente secondo disegno).
  const cachedItalian = () => {
    const cached = store.getItalian(card.oracle_id);
    // Le voci salvate da versioni precedenti (senza immagine nitida o tipo italiano recuperato) si riscaricano.
    // Quelle senza testo italiano si riprovano ogni IT_RETRY_DAYS: Scryfall può aggiungerlo più avanti.
    const retry = cached?.textEn && Date.now() - (cached.t || 0) > CONFIG.IT_RETRY_DAYS * 864e5;
    if (cached !== undefined && (cached === null || cached.itv === api.ITALIAN_V) && !retry) { s.it = cached; return true; }
    return false;
  };
  const loadItalian = async () => {
    if (cachedItalian()) return;
    const cached = store.getItalian(card.oracle_id);
    s.itLoading = true; render();
    try {
      const it = await api.italian(card.oracle_id);
      store.setItalian(card.oracle_id, it);
      s.it = it;
    } catch {
      // Senza rete si tiene la traduzione vecchia, se è della versione giusta.
      s.it = cached?.itv === api.ITALIAN_V ? cached : undefined;
      if (!s.it) toast('Traduzione non disponibile ora');
    }
    s.itLoading = false;
  };

  // Swipe tra le carte della lista da cui si è aperta la scheda.
  // nav = { items, i, get(item) → carta o null (null = tolta nel frattempo, si salta), total?, more?() }
  // more: carica altri elementi quando si arriva in fondo (risultati di Cerca), e restituisce la lista allungata.
  const target = (dir) => {
    if (!nav) return -1;
    for (let j = nav.i + dir; j >= 0 && j < nav.items.length; j += dir) if (nav.get(nav.items[j])) return j;
    return -1;
  };
  const canGo = (dir) => target(dir) >= 0 || (dir > 0 && !!nav?.more?.can());
  let moving = false;
  let pending = 0;
  // Carta vicina per la copia agganciata dello swipe: immagine e nome come li mostrerà la scheda.
  const peek = (dir) => {
    if (!nav) return null;
    const j = target(dir);
    const c = j >= 0 && nav.get(nav.items[j]);
    if (!c) return null;
    const it = lang() === 'it' ? store.getItalian(c.oracle_id) : null;
    return { img: sheetImgOf(c), name: (it?.itv === api.ITALIAN_V && it.printed_name) || c.name, cost: manaHtml(c.mana_cost) };
  };
  // out: animazione di uscita già partita (swipe); con le frecce parte qui.
  // hand: swipe agganciato (vedi sheetSwipe), la carta nuova arriva da dove era la copia.
  // reuse: carosello, la carta vicina è già al centro (vedi render).
  const goTo = async (dir, out, hand, reuse) => {
    // Uno swipe mentre si sta ancora cambiando carta non si perde: parte appena la carta nuova è pronta.
    if (moving) { pending = dir; return; }
    if (reuse) {
      const j = target(dir);
      // La carta di lato deve essere proprio quella che segue (la lista può essere cambiata nel frattempo).
      if (j >= 0 && reuse.cur.dataset.name === nav.get(nav.items[j]).name) { openCard(nav.get(nav.items[j]), { ...ctx, nav: { ...nav, i: j }, slide: dir, hand: null, reuse }); return; }
    }
    let j = target(dir);
    if (j < 0 && dir > 0 && nav?.more?.can()) {
      moving = true;
      toast('Carico altri risultati…');
      const items = await nav.more.load().catch(() => null);
      moving = false;
      if (seq !== cardSeq || !sheetOpen) return;
      if (!items) { toast('Non riesco a caricare altri risultati'); render(); return; }
      nav.items = items;
      j = target(dir);
    }
    if (j < 0) { render(); return; }
    // Mentre la carta vecchia esce si aspetta (poco) che l'immagine della nuova sia pronta:
    // di solito lo è già, caricata in anticipo.
    const next = nav.get(nav.items[j]);
    moving = true;
    await Promise.all([out || (hand ? null : slideOut(dir)),
      Promise.race([preloadImg(sheetImgOf(next)), new Promise((r) => setTimeout(r, CONFIG.CARD_IMG_WAIT_MS))])]);
    moving = false;
    if (seq !== cardSeq || !sheetOpen) return;
    hand?.before();
    const again = pending;
    pending = 0;
    openCard(next, { ...ctx, nav: { ...nav, i: j }, slide: dir, hand, pending: again });
  };
  // Carica in anticipo immagine e arte (sfondo sfocato) della carta prima e di quella dopo.
  const preloadNear = () => {
    if (!nav) return;
    for (const d of [1, -1]) {
      const j = target(d);
      const c = j >= 0 && nav.get(nav.items[j]);
      if (c) { preloadImg(sheetImgOf(c)); preloadImg(c.art); if (c.set) setIcon(c.set); }
    }
  };
  // Dopo aver tolto la carta: se è sparita dalla lista (mazzo, tagli) si passa alla successiva,
  // o alla precedente se era l'ultima; se c'è ancora (Cerca, Idee) resta aperta; altrimenti si chiude.
  const leave = () => {
    refreshDeck(deck);
    if (nav) {
      if (nav.get(nav.items[nav.i])) { render(); return; }
      const before = nav.items.slice(0, nav.i).filter((x) => !nav.get(x)).length;
      const items = nav.items.filter((x) => nav.get(x));
      let i = nav.i - before; // ora punta alla carta che seguiva quella tolta
      let dir = 1;
      if (i >= items.length) { i = items.length - 1; dir = -1; }
      if (i >= 0) { openCard(nav.get(items[i]), { ...ctx, nav: { ...nav, items, i }, slide: dir, hand: null }); return; }
    }
    closeSheet();
  };

  let firstRender = true;
  // Le tre parti della scheda: barra in alto, contenuto che scorre, barra in fondo.
  const view = () => {
    const sh = s.shown;
    const useIt = lang() === 'it' && s.it;
    const name = useIt ? s.it.printed_name || sh.name : sh.name;
    const type = useIt ? s.it.printed_type_line || sh.type_line : sh.type_line;
    const text = useIt ? s.it.printed_text || sh.oracle_text : sh.oracle_text;
    // L'immagine è sempre della stampa di cui si vede il prezzo (stesso set e numero): italiana solo se
    // quella stampa esiste in italiano con una scansione nitida, altrimenti inglese.
    const itHi = useIt && (s.it.itHi || []).find((p) => p[0] === sh.set && p[1] === sh.cn);
    const itLow = useIt && !itHi && (s.it.itLow || []).includes(`${sh.set}:${sh.cn}`);
    const img = itHi ? (s.face && itHi[3]) || itHi[2] : (s.face && sh.img_back) || sh.img;
    const otherIt = useIt && !itHi && (s.it.itHi || []).length > 0;
    const imgNote = !useIt || itHi ? ''
      : `Immagine in inglese: ${itLow ? 'la scansione italiana di questa stampa è sfocata' : 'questa stampa non è uscita in italiano'}.${otherIt ? ` Le stampe con l'etichetta IT (in "${owned() ? 'Cambia stampa' : 'Vedi stampe'}") hanno l'immagine italiana.` : ''}`;
    // Testo rimasto in inglese perché Scryfall non ha la traduzione (es. Edge of Eternities): lo si dice.
    const textNote = useIt && s.it.textEn
      ? '<p class="sc-tnote">Testo in inglese: Scryfall non ha ancora la traduzione italiana di questa carta. L\'app riprova da sola ogni tanto.</p>' : '';
    const entry = inDeck();
    const maybe = !entry && inMaybe();
    const cmd = isCmd();
    const canCmd = deck && !cmd && (canBeCommander(sh) || (deck.commanders.length === 1 && pairAllowed(deck.commanders[0], sh)));
    const year = (sh.released || '').slice(0, 4);
    const legalTag = sh.legal === 'legal' ? `<span class="sc-tag ok">${ICON.check}Legale in Commander</span>`
      : `<span class="sc-tag bad">${sh.legal === 'banned' ? 'Bandita' : 'Non legale'} in Commander</span>`;

    // Barra fissa in fondo: le azioni restano sempre sotto il pollice.
    const ia = (a, ic, label, cls = '') => `<button class="sc-ia ${cls}" data-a="${a}">${ICON[ic]}<span>${label}</span></button>`;
    let bar = '';
    if (deck) {
      if (cmd) {
        bar = `<button class="sc-main danger" data-a="uncmd">${ICON.trash}Togli dai comandanti</button>`;
      } else if (entry) {
        bar = `
          <div class="sc-step">
            <button data-a="minus" aria-label="Una copia in meno">${ICON.minus}</button><b>${entry.qty}</b>
            <button data-a="plus" aria-label="Una copia in più" ${entry.qty >= maxCopies(entry) ? 'disabled' : ''}>${ICON.plus}</button>
          </div>
          ${ia('maybe', 'bookmark', 'Forse')}
          ${canCmd ? ia('cmd', 'crown', 'Comandante') : ''}
          ${ia('remove', 'trash', 'Togli', 'danger')}`;
      } else if (maybe) {
        bar = `<button class="sc-main" data-a="add">${ICON.intoDeck}Sposta nel mazzo</button>${ia('unmaybe', 'trash', 'Togli', 'danger')}`;
      } else {
        bar = `<button class="sc-main" data-a="add">${ICON.plus}Aggiungi al mazzo</button>
          ${ia('maybe', 'bookmark', 'Forse')}${canCmd ? ia('cmd', 'crown', 'Comandante') : ''}`;
      }
    } else if (store.getDecks().length) {
      bar = `<button class="sc-main" data-a="pick">${ICON.plus}Aggiungi a un mazzo</button>`;
    }

    // Prezzi: con la carta nel mazzo, toccando Normale o Foil si sceglie quale copia si ha (conta nel valore del mazzo).
    const ptile = (f, label, v) => {
      const sel = entry && !!entry.foil === !!f;
      return `<${entry ? `button data-a="pfoil" data-f="${f}"` : 'div'} class="sc-pt ${sel ? 'sel' : ''}">
        <span>${label}</span><b>${euro(v)}</b>${sel ? '<em>nel mazzo</em>' : ''}</${entry ? 'button' : 'div'}>`;
    };

    const head = () => `
      <div class="sheet-head sc-head">
        <div class="seg">
          <button data-a="en" class="${lang() !== 'it' ? 'active' : ''}">EN</button>
          <button data-a="it" class="${lang() === 'it' ? 'active' : ''}">IT</button>
        </div>
        ${nav && Math.max(nav.items.length, nav.total || 0) > 1 ? `<div class="card-nav">
          <button class="icon-btn" data-a="prev" ${canGo(-1) ? '' : 'disabled'} aria-label="Carta precedente">${ICON.back}</button>
          <span class="muted small">${nav.i + 1} / ${Math.max(nav.items.length, nav.total || 0)}</span>
          <button class="icon-btn" data-a="next" ${canGo(1) ? '' : 'disabled'} aria-label="Carta successiva">${ICON.fwd}</button>
        </div>` : ''}
        <button class="icon-btn sc-x" data-close aria-label="Chiudi">${ICON.close}</button>
      </div>`;
    const slide = `
      <div class="sc-stage">
        ${sh.art ? `<div class="sc-glow" style="background-image:url('${esc(sh.art)}')"></div>` : ''}
        <div class="card3d sc-card ${entry?.foil ? 'is-foil' : ''}">
          <img src="${esc(img)}" alt="${esc(name)}">
          <span class="c-foil"></span><span class="glare"></span>
        </div>
        ${entry?.foil ? '<span class="sc-foiltag">Foil</span>' : ''}
      </div>
      <div class="sc-under">
        <button class="sc-pill" data-a="restyle">${ICON.layers}${owned() ? 'Cambia stampa' : 'Vedi stampe'}</button>
        ${sh.img_back ? `<button class="sc-pill" data-a="flip">${ICON.flip}Gira</button>` : ''}
      </div>
      ${lang() === 'it' && s.itLoading ? '<p class="muted small center">Cerco la versione italiana…</p>' : ''}
      ${imgNote ? `<p class="muted small center">${esc(imgNote)}</p>` : ''}
      ${lang() === 'it' && s.it === null ? '<p class="note">Questa carta non è mai stata stampata in italiano: la vedi in inglese.</p>' : ''}
      <div class="sc-title"><h2>${esc(name)}</h2><span class="cost">${manaHtml(sh.mana_cost)}</span></div>
      <div class="sc-type">${esc(type)}</div>
      <div class="sc-set">${sh.set ? `<i class="seticon r-${esc(sh.rarity || 'common')}" data-set="${esc(sh.set)}"></i>` : ''}
        <span>${esc(sh.set_name || '')} · ${esc((sh.set || '').toUpperCase())} #${esc(sh.cn || '')}${year ? ` · ${year}` : ''}</span></div>
      <div class="sc-tags">${legalTag}${RARITY[sh.rarity] ? `<span class="sc-tag">${RARITY[sh.rarity]}</span>` : ''}${gameChanger(sh) ? `<span class="sc-tag gc">${CK.star}Game Changer · ${GC_CATS[gameChanger(sh)]}</span>` : ''}</div>
      <div class="sc-box sc-prices">
        ${ptile(0, 'Normale', sh.eur)}${ptile(1, 'Foil', sh.eur_foil)}
        ${sh.cardmarket ? `<a class="sc-cm" href="${esc(cardmarketLink(sh.cardmarket))}" target="_blank" rel="noopener">${ICON.ext}<span>Cardmarket</span></a>` : ''}
      </div>
      ${entry ? '<p class="sc-hint">Tocca Normale o Foil per scegliere quale hai</p>' : ''}
      ${text ? `<div class="sc-box sc-text">${textHtml(text).replace(/\(([^()]*)\)/g, '<i>($1)</i>')}${textNote}</div>` : ''}
      ${edhBox(deck, sh)}
      ${catsHtml()}`;
    return { sh, head, slide, bar: bar ? `<div class="sc-bar">${bar}</div>` : '' };
  };

  const render = () => {
    if (seq !== cardSeq || (!firstRender && !sheetOpen)) return;
    const keep = !firstRender && !s.top;
    firstRender = false;
    s.top = false;
    if (s.page === 'prints') { renderPrints(keep); return; }
    const v = view();
    const sh = v.sh;
    // Carosello (v68): con ctx.reuse la carta arriva già pronta (era quella di lato) e quella di prima resta
    // dall'altro lato; il contenuto non si ricostruisce, si rifanno solo le due barre.
    const reuse = !keep && ctx.reuse && $('.sheet-body .sc-track', sheetEl)?.contains(ctx.reuse.cur) ? ctx.reuse : null;
    ctx.reuse = null;
    let body;
    if (reuse) {
      // Le carte sono già nel carosello: cambiano solo i ruoli, e si rifanno le due barre (niente openSheet,
      // che ricalcolerebbe tutto l'aspetto della scheda).
      body = $('.sheet-body', sheetEl);
      reuse.cur.classList.replace('sc-side', 'sc-cur');
      delete reuse.cur.dataset.side;
      reuse.cur.removeAttribute('style');
      reuse.old.classList.replace('sc-cur', 'sc-side');
      reuse.old.dataset.side = String(-ctx.slide);
      sidePose(reuse.old, -ctx.slide);
      $('.sc-head', body).outerHTML = v.head();
      $('.sc-bar', body)?.remove();
      if (v.bar) body.insertAdjacentHTML('beforeend', v.bar);
    } else {
      body = openSheet(`${v.head()}<div class="sc-track"><div class="sc-slide sc-cur">${v.slide}</div></div>${v.bar}`, keep);
    }
    sheetEl.classList.add('cardmode');
    setSheetTint(deck, sh);
    if (!reuse) loadSetIcons(body);

    body.onclick = onAction;
    body.onchange = onAction;
    body.oninput = null;
    if (nav) sheetSwipe = { can: canGo, go: goTo, peek, fill: () => fillSides(true) };
    // Dopo uno swipe la carta nuova entra dal lato giusto (o è già al suo posto, se era agganciata o nel carosello).
    if (!keep && ctx.slide && !reuse) { if (ctx.hand) ctx.hand.after(); else slideIn(ctx.slide); }
    if (nav) fillSides();
    if (!keep && ctx.pending) { const d = ctx.pending; ctx.pending = 0; setTimeout(() => { if (seq === cardSeq && sheetOpen && !carouselGo(d)) goTo(d); }); }
  };

  // Carosello (v68): a riposo si preparano la carta prima e quella dopo, complete, ai lati della scheda.
  let sideTimer = 0;
  // now: subito (uno swipe è partito prima che le carte di lato fossero pronte).
  const fillSides = (now = false) => {
    clearTimeout(sideTimer);
    const fill = () => {
      if (seq !== cardSeq || !sheetOpen || s.page !== 'card') return;
      const track = $('.sheet-body .sc-track', sheetEl);
      if (!track) return;
      for (const d of [1, -1]) {
        if ($(`.sc-side[data-side="${d}"]`, track)) continue;
        const j = target(d);
        const c = j >= 0 && nav.get(nav.items[j]);
        if (!c) continue;
        const pane = document.createElement('div');
        pane.className = 'sc-slide sc-side';
        pane.dataset.side = String(d);
        pane.dataset.name = c.name;
        pane.innerHTML = openCard(c, { ...ctx, nav: { ...nav, i: j }, dry: true, reuse: null, slide: 0 });
        sidePose(pane, d);
        track.append(pane);
        loadSetIcons(pane);
      }
    };
    if (now) fill(); else sideTimer = setTimeout(fill, CONFIG.CAROUSEL_IDLE_MS);
  };

  // Pagina delle stampe (da "Cambia stampa"): sostituisce la scheda finché non si sceglie o si torna indietro.
  // Niente swipe qui: openSheet lo spegne e non viene reimpostato.
  const renderPrints = (keep) => {
    const body = openSheet(`
      <div class="sheet-head">
        <button class="btn small" data-a="prints-back">← Torna alla carta</button>
        <button class="icon-btn" data-close>✕</button>
      </div>
      <h2 class="prints-title">${esc(card.name)}</h2>
      <p class="muted small">${owned() ? 'Tocca la stampa che hai: immagine e prezzo nel mazzo diventano quelli della stampa scelta.'
        : 'Tocca una stampa per vederla: se poi la aggiungi, entra con quella stampa.'}</p>
      <div id="prints">${printsHtml()}</div>`, keep);
    sheetEl.classList.add('cardmode');
    body.onclick = onAction;
    body.onchange = onAction;
    // Il filtro ridisegna solo la griglia, così la tastiera resta aperta.
    body.oninput = (e) => {
      if (!e.target.matches('[data-pq]')) return;
      s.pq = e.target.value;
      s.pArt = null;
      $('#print-grid', body).innerHTML = gridHtml();
    };
  };
  const openPrints = () => {
    s.page = 'prints'; s.top = true;
    pushSheetStep(() => { s.page = 'card'; s.top = true; render(); });
    if (s.prints === null) loadPrints(); else render();
  };

  // Categorie della carta nel mazzo: tocco per aggiungere/togliere, da quel momento valgono le mie.
  const catsHtml = () => {
    const entry = inDeck() || inMaybe();
    if (!entry) return '';
    const cats = catsOf(entry);
    const manual = Array.isArray(entry.catsManual);
    return `
      <div class="sc-box">
        <div class="sc-lab">Funzione nel mazzo <span>${manual ? 'scelta da te' : 'riconosciuta dal testo'}</span></div>
        <div class="sc-chips">
          ${CONFIG.CATEGORIES.map((c) => `<button class="${(cats || []).includes(c.key) ? 'on' : ''}" data-cat="${c.key}">${esc(c.label)}</button>`).join('')}
        </div>
        ${manual ? '<button class="sc-link" data-a="cats-auto">Torna al riconoscimento automatico</button>' : ''}
      </div>`;
  };

  const printsHtml = () => {
    if (s.prints === null) return '<button class="btn full" data-a="prints">Mostra tutte le stampe</button>';
    if (s.prints === 'loading') return '<p class="muted small">Carico le stampe…</p>';
    const arts = artGroups(s.prints).length;
    return `
      <input class="input print-filter" type="search" data-pq placeholder="Filtra: set, codice, numero, anno" value="${esc(s.pq)}">
      <div class="seg print-mode">
        <button data-a="pmode-all" class="${s.pmode === 'all' ? 'active' : ''}">Tutte (${s.prints.length})</button>
        <button data-a="pmode-art" class="${s.pmode === 'art' ? 'active' : ''}">Per artwork (${arts})</button>
      </div>
      <div id="print-grid">${gridHtml()}</div>`;
  };

  const printTile = (p) => {
    const sel = p.id === s.shown.id;
    return `
      <button class="grid-card print ${sel ? 'sel' : ''}" data-p="${s.prints.indexOf(p)}">
        <span class="pimg">
          <img loading="lazy" src="${esc(p.img_small || p.img)}" alt="">
          <span class="price-tag">${euro(p.eur)}</span>
          ${(s.it?.itHi || []).some((x) => x[0] === p.set && x[1] === p.cn) ? '<span class="it-tag">IT</span>' : ''}
          ${sel ? `<span class="mine-tag">✓ ${owned() ? 'La tua' : 'Questa'}</span>` : ''}
        </span>
        <span class="print-cap"><b>${esc(p.set_name || '')}</b>${esc((p.set || '').toUpperCase())} #${esc(p.cn || '')} · ${esc((p.released || '').slice(0, 4))}</span>
      </button>`;
  };

  // Griglia: tutte le stampe, gli artwork (un riquadro per disegno) o le stampe di un artwork aperto.
  const gridHtml = () => {
    const list = filterPrints(s.prints, s.pq);
    if (!list.length) return '<p class="muted small">Nessuna stampa corrisponde al filtro.</p>';
    if (s.pmode === 'art') {
      const groups = artGroups(list, s.shown.id);
      const open = groups.find((g) => g.key === s.pArt);
      if (open) {
        return `
          <button class="btn small" data-a="art-back">← Tutti gli artwork</button>
          <p class="muted small">${open.prints.length === 1 ? 'Una stampa' : `${open.prints.length} stampe`} con questo artwork: scegli quella che hai, il prezzo è della stampa.</p>
          <div class="grid">${open.prints.map(printTile).join('')}</div>`;
      }
      return `<div class="grid">${groups.map((g) => {
        const sel = g.prints.some((p) => p.id === s.shown.id);
        return `
          <button class="grid-card print ${sel ? 'sel' : ''}" data-art="${esc(g.key)}">
            <span class="pimg">
              <img loading="lazy" src="${esc(g.cover.img_small || g.cover.img)}" alt="">
              ${sel ? `<span class="mine-tag">✓ ${owned() ? 'La tua' : 'Questa'}</span>` : ''}
            </span>
            <span class="print-cap"><b>${g.prints.length === 1 ? `${esc((g.cover.set || '').toUpperCase())} #${esc(g.cover.cn || '')}` : `${g.prints.length} stampe`}</b>${g.minEur === null ? 'prezzo n.d.' : `${g.prints.length > 1 ? 'da ' : ''}${euro(g.minEur)}`}</span>
          </button>`;
      }).join('')}</div>`;
    }
    return `<div class="grid">${list.map(printTile).join('')}</div>`;
  };

  const loadPrints = async () => {
    s.prints = 'loading'; render();
    try { s.prints = await api.prints(card.oracle_id); } catch (err) { s.prints = null; toast(`Errore: ${err.message}`); }
    render();
  };

  async function onAction(e) {
    const p = e.target.closest('[data-p]');
    if (p && e.type === 'click') {
      const print = s.prints[+p.dataset.p];
      s.shown = print;
      s.face = 0;
      if (deck) {
        const entry = inDeck() || inMaybe();
        const ci = deck.commanders.findIndex((c) => c.name === card.name);
        // Prende tutto dalla stampa (immagine, set, prezzo normale e foil, link Cardmarket); restano quantità, foil e funzioni scelte a mano.
        const done = `Stampa aggiornata: ${(print.set || '').toUpperCase()} #${print.cn} · ${euro(print.eur)}`;
        // Alcune stampe (promo, Secret Lair) non hanno le pedine collegate su Scryfall: si tengono quelle di prima.
        const tok = print.tok?.length ? print.tok : (entry || deck.commanders[ci])?.tok;
        if (entry) { Object.assign(entry, print, { qty: entry.qty, foil: entry.foil, tok }); store.touch(deck); toast(done); afterChange(); }
        else if (ci >= 0) { deck.commanders[ci] = { ...print, tok }; store.touch(deck); toast(done); afterChange(); }
      }
      // Scelta fatta: si torna alla carta (il tasto indietro della cronologia chiama l'ultimo passo di sheetBacks).
      if (s.page === 'prints') history.back(); else render();
      return;
    }
    const art = e.target.closest('[data-art]')?.dataset.art;
    if (art && e.type === 'click') {
      s.pArt = art;
      $('#print-grid', sheetEl).innerHTML = gridHtml();
      return;
    }
    const cat = e.target.closest('[data-cat]')?.dataset.cat;
    if (cat && e.type === 'click') {
      const entry = inDeck() || inMaybe();
      const cur = new Set(catsOf(entry) || []);
      if (cur.has(cat)) cur.delete(cat); else cur.add(cat);
      entry.catsManual = CONFIG.CATEGORIES.map((c) => c.key).filter((k) => cur.has(k));
      store.touch(deck);
      render(); afterChange();
      return;
    }
    const a = e.target.closest('[data-a]')?.dataset.a;
    if (!a) return;
    if (e.type !== 'click') return;

    switch (a) {
      case 'prev': if (!carouselGo(-1)) goTo(-1); break;
      case 'next': if (!carouselGo(1)) goTo(1); break;
      case 'en': store.setSetting('lang', 'en'); render(); break;
      case 'it': store.setSetting('lang', 'it'); if (s.it === undefined) await loadItalian(); render(); break;
      case 'flip': s.face = s.face ? 0 : 1; render(); break;
      case 'prints': await loadPrints(); break;
      case 'restyle': openPrints(); break;
      case 'prints-back': history.back(); break;
      case 'pmode-all': case 'pmode-art':
        s.pmode = a === 'pmode-art' ? 'art' : 'all'; s.pArt = null; render(); break;
      case 'art-back': s.pArt = null; $('#print-grid', sheetEl).innerHTML = gridHtml(); break;
      case 'add': addCard(deck, s.shown); render(); afterChange(); break;
      case 'plus': changeQty(deck, card.name, 1); render(); afterChange(); break;
      case 'minus':
        changeQty(deck, card.name, -1);
        if (!inDeck()) { leave(); return; }
        render(); afterChange(); break;
      case 'pfoil': {
        const en = inDeck();
        const f = e.target.closest('[data-f]').dataset.f === '1';
        if (!en || !!en.foil === f) break;
        en.foil = f; store.touch(deck); render(); afterChange(); break;
      }
      case 'remove': {
        // Toglie tutte le copie; "Annulla" le rimette com'erano.
        const snap = JSON.stringify(deck.cards);
        deck.cards = deck.cards.filter((c) => c.name !== card.name);
        store.touch(deck);
        toast(`Tolta: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
          deck.cards = JSON.parse(snap);
          store.touch(deck);
          if (location.hash.includes(deck.id)) refreshDeck(deck);
          if (sheetOpen && seq === cardSeq) render();
        } });
        leave(); return;
      }
      case 'cmd':
        await setCommander(deck, s.shown);
        closeSheet();
        refreshDeck(deck);
        break;
      case 'uncmd': removeCommander(deck, card.name); closeSheet(); refreshDeck(deck); break;
      case 'pick':
        // Un passo nella cronologia: indietro (o la scelta di un mazzo) torna alla carta.
        pushSheetStep(() => openCard(card, { deck, nav, fromSearch: ctx.fromSearch }));
        pickDeck(s.shown, () => history.back());
        break;
      case 'cats-auto': delete (inDeck() || inMaybe()).catsManual; store.touch(deck); render(); afterChange(); break;
      case 'maybe': addMaybe(deck, inDeck() || s.shown); render(); afterChange(); break;
      case 'unmaybe': removeMaybe(deck, card.name); leave(); break;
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

  if (ctx.dry) { if (lang() === 'it') cachedItalian(); return view().slide; }
  // In italiano con la traduzione già salvata si disegna una volta sola (prima della v66 sempre due).
  const itReady = lang() === 'it' && cachedItalian();
  render();
  // Anche per le carte non tue (anteprima di Cerca, v71): si apre "Vedi stampe".
  if (ctx.page === 'prints') openPrints();
  if (lang() === 'it' && !itReady) loadItalian().then(render);
  preloadNear();
}

// Pannello "Aggiungi a un mazzo" (v71, dal bozzetto in bozzetti/cerca-peek/): i tuoi mazzi come riquadri
// con arte del comandante, pips e N/100, e due pulsanti Forse / Mazzo. Prima i mazzi nei colori della carta,
// poi gli altri (più trasparenti, ma si possono scegliere). Dopo la scelta done() (chiude il pannello o,
// dalla scheda carta, torna alla carta) e messaggio con Annulla.
function pickDeck(card, done = closeSheet) {
  const rows = deckChoices(store.getDecks(), card);
  const STATE = { cmd: 'È il comandante', has: 'Già nel mazzo' };
  const row = ({ deck: d, fits, state }) => {
    const id = deckIdentity(d);
    const art = d.commanders[0]?.art;
    const btns = STATE[state] ? `<span class="done">${ICON.check}${STATE[state]}</span>`
      : `<span class="bt">${state === 'free' ? `<button class="f" data-pd="maybe" data-d="${d.id}">${ICON.bookmark}Forse</button>` : ''}
        <button class="m" data-pd="deck" data-d="${d.id}">${ICON.plus}Mazzo</button></span>`;
    return `<div class="ad-row ${fits ? '' : 'out'}">
      ${art ? `<span class="art" style="background-image:${cssUrl(art)}"></span>` : ''}
      <i class="edge" style="background:${edgeColor({ color_identity: id })}"></i>
      <span class="in"><span class="nm">${esc(d.name)}</span>
        <span class="ft"><span class="pips">${identityHtml(id)}</span><span>${deckCount(d)}/${CONFIG.DECK_SIZE}</span>${
  state === 'maybe' ? '<span>· in Forse</span>' : state === 'more' ? '<span>· già nel mazzo</span>' : ''}</span></span>
      ${btns}</div>`;
  };
  const ok = rows.filter((r) => r.fits);
  const out = rows.filter((r) => !r.fits);
  const body = openSheet(`
    <div class="ad-head"><img src="${esc(card.img_small || card.img)}" alt=""><span class="t"><small>Aggiungi a un mazzo</small>
      <b>${esc(frontFace(displayName(card)))}</b></span><button class="icon-btn" data-close aria-label="Chiudi">${ICON.close}</button></div>
    ${ok.length ? `<div class="ad-list">${ok.map(row).join('')}</div>` : ''}
    ${out.length ? `<p class="ad-sub">Fuori dai colori del comandante</p><div class="ad-list">${out.map(row).join('')}</div>` : ''}`);
  body.onclick = (e) => {
    const b = e.target.closest('[data-pd]');
    if (!b) return;
    const d = store.getDeck(b.dataset.d);
    if (!d) return;
    const toMaybe = b.dataset.pd === 'maybe';
    const snap = JSON.stringify({ cards: d.cards, maybe: d.maybe });
    if (!(toMaybe ? addMaybe(d, card) : addCard(d, card))) return;
    // La ricerca dietro (sotto le carte "In N mazzi") si aggiorna subito.
    const redraw = () => $('#tab')?._draw?.();
    done();
    redraw();
    const short = d.name.split(',')[0];
    toast(toMaybe ? `In Forse in ${short}` : `Aggiunta a ${short}`, { label: 'Annulla', fn: () => {
      const old = JSON.parse(snap);
      d.cards = old.cards;
      d.maybe = old.maybe;
      store.touch(d);
      redraw();
    } });
  };
}

// ---------- statistiche (v32, dal bozzetto in bozzetti/stats/) ----------
// Tutte le barre in argento; la curva distingue solo creature e altre magie.
const COLOR_HEX = { W: '#f3ead2', U: '#4f8fd6', B: '#8c7a8f', R: '#e0553f', G: '#3f9d5a', C: '#a9a9a9' };
const STAT_LABEL = { land: 'Terre', rocks: 'Rocce', ramp: 'Ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe' };
let statsOpen = null; // funzione con le carte aperte (una alla volta)
const statsTypes = new Map(); // id del mazzo → tipi medi EDHREC (null = non disponibili)
const fmt2 = (n) => n.toFixed(2).replace('.', ',');
// Etichetta di stato: −N sotto, +N sopra, spunta se dentro.
const chip = (d) => (d === 0 ? ICON.check : d < 0 ? `−${-d}` : `+${d}`);

function renderStats(el, deck) {
  if (!deck.cards.length) { el.innerHTML = '<p class="empty">Aggiungi delle carte per vedere le statistiche.</p>'; return; }
  const s = stats(deck);
  const state = deckState(deck, catsOf);
  const priced = s.total - s.missingPrices;
  const cre = s.types.Creature || 0;
  const first = !el.querySelector('.stats');

  const tiles = `<div class="spanel stiles">
    <div class="stile"><b>${fmt2(s.avgMv)}</b><span>Costo medio</span><em>terre escluse</em></div>
    <div class="stile"><b>${s.lands}</b><span>Terre</span><em>fascia ${CONFIG.LANDS_RANGE.join('–')}</em></div>
    <div class="stile"><b>${cre}</b><span>Creature</span><em>${s.total ? Math.round((cre / s.total) * 100) : 0}% del mazzo</em></div>
    <div class="stile"><b>${priced ? Math.round(s.value / priced) : 0}<small> €</small></b><span>A carta</span><em>in media</em></div>
  </div>`;

  const { cre: cc, oth } = typeCurve(deck);
  const maxC = Math.max(1, ...cc.map((n, i) => n + oth[i]));
  const top = Math.ceil(maxC / 5) * 5;
  const h = (v) => (v / top) * 130;
  const curve = `<div class="spanel">
    <div class="sp-h"><span class="st">Curva di mana</span><span class="r">terre escluse</span></div>
    <div class="cwrap">
      ${Array.from({ length: top / 5 + 1 }, (_, i) => `<i class="gl" style="bottom:${h(i * 5)}px"></i>`).join('')}
      <i class="avg" style="left:${((s.avgMv + 0.5) / 8) * 100}%"><span>media ${fmt2(s.avgMv)}</span></i>
      <div class="scurve">${cc.map((n, i) => `<div class="cc" style="--d:${i * 60}ms"><span class="n">${n + oth[i] || ''}</span>${oth[i] ? `<span class="cs o" style="height:${h(oth[i])}px"></span>` : ''}${n ? `<span class="cs c" style="height:${h(n)}px"></span>` : ''}</div>`).join('')}</div>
    </div>
    <div class="cx">${cc.map((_, i) => `<span>${i === 7 ? '7+' : i}</span>`).join('')}</div>
    <div class="slegend"><span><i class="c"></i>Creature <b>${cc.reduce((x, y) => x + y)}</b></span><span><i class="o"></i>Altre magie <b>${oth.reduce((x, y) => x + y)}</b></span></div>
  </div>`;

  el.innerHTML = `<div class="stats${first ? ' grow' : ''}">${tiles}${statsFuncsHtml(deck, state)}${curve}<div id="st-types">${statsTypesHtml(deck, s)}</div>${statsColorsHtml(deck)}
    <p class="stfoot">${s.missingPrices ? `${s.missingPrices} carte senza prezzo Cardmarket non sono nel valore.<br>` : ''}Prezzi aggiornati ${new Date(deck.pricesAt || Date.now()).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p></div>`;
  // Entrata: le barre crescono da zero la prima volta che si apre la scheda.
  if (first) requestAnimationFrame(() => requestAnimationFrame(() => el.querySelector('.stats')?.classList.remove('grow')));
  loadStatsTypes(el, deck);

  el.onclick = (e) => {
    const fb = e.target.closest('.fb[data-k]');
    if (fb) { statsOpen = statsOpen === fb.dataset.k ? null : fb.dataset.k; renderStats(el, deck); return; }
    const fc = e.target.closest('.fcard');
    if (fc) {
      const names = [...fc.parentElement.querySelectorAll('.fcard')].map((x) => x.dataset.name);
      const get = (n) => deck.commanders.find((c) => c.name === n) || deck.cards.find((c) => c.name === n);
      openCard(get(fc.dataset.name), { deck, nav: { items: names, i: names.indexOf(fc.dataset.name), get } });
      return;
    }
    if (e.target.closest('.fmore')) { nextIdeasView = 'smart'; location.hash = `#/deck/${deck.id}/ideas`; }
  };
}

function statsFuncsHtml(deck, state) {
  const { categories } = functionCounts(deck, catsOf);
  const byKey = Object.fromEntries(categories.map((c) => [c.key, c]));
  // Ogni barra ha la sua scala: la fascia sta a circa due terzi, così le funzioni piccole non spariscono accanto alle terre.
  const scale = (x) => Math.max(x.n, x.range[1] * 1.5);
  const cards = (key) => {
    const list = key === 'land' ? deck.cards.filter((c) => mainType(c) === 'Land') : byKey[key]?.cards || [];
    return `<div class="fcards">${list.length ? list.map((c) => `<button class="fcard" data-name="${esc(c.name)}"><img src="${esc(c.art || c.img)}" alt="" loading="lazy"><span>${esc(displayName(c).split(',')[0])}</span></button>`).join('') : '<p class="snote">Nessuna carta.</p>'}</div>`;
  };
  const row = (key, label, bar, v, sg, cls) => `<button class="fb ${cls} ${statsOpen === key ? 'open' : ''}" data-k="${key}">
      <span class="l">${esc(label)}</span><span class="t">${bar}</span><span class="v">${v}</span><span class="sg">${sg}</span>${ICON.chev}
    </button>${statsOpen === key ? cards(key) : ''}`;
  const main = state.map((x) => row(x.key, STAT_LABEL[x.key],
    `<span class="band" style="left:${(x.range[0] / scale(x)) * 100}%;width:${((x.range[1] - x.range[0]) / scale(x)) * 100}%"></span><span class="f" style="width:${(x.n / scale(x)) * 100}%"></span>`,
    `<b>${x.n}</b> / ${x.range[0]}–${x.range[1]}`, chip(x.st === 'low' ? -x.diff : x.st === 'high' ? x.diff : 0), x.st)).join('');
  const extra = categories.filter((c) => !c.range).map((c) => row(c.key, c.label,
    `<span class="f" style="width:${(c.count / Math.max(c.count, 10)) * 100}%"></span>`, `<b>${c.count}</b>`, '', 'none')).join('');
  const inBand = state.filter((x) => x.st === 'ok').length;
  const low = state.filter((x) => x.st === 'low').map((x) => STAT_LABEL[x.key]);
  return `<div class="spanel">
    <div class="sp-h"><span class="st">Funzioni</span><span class="r"><b>${inBand} su ${state.length}</b> nella fascia tipica</span></div>
    <div class="fbars">${main}${extra ? `<div class="fsep"></div>${extra}` : ''}</div>
    ${low.length && deck.commanders.length ? `<button class="fmore"><span>Da rinforzare: <b>${low.join(', ')}</b></span>${ICON.fwd}</button>` : ''}
  </div>`;
}

// Tipi: contro il mazzo medio EDHREC se la pagina del comandante c'è, altrimenti solo i conteggi.
function statsTypesHtml(deck, s) {
  const avg = statsTypes.get(deck.id);
  const cmp = avg ? typeComparison(deck, avg).filter((r) => TYPE_NAMES[r.type] && (r.mine || r.avg)) : [];
  const rows = cmp.length ? cmp.sort((a, b) => b.mine - a.mine || b.avg - a.avg).map((r) => ({ label: TYPE_NAMES[r.type], mine: r.mine, avg: r.avg }))
    : [...TYPE_ORDER, 'Other'].filter((t) => s.types[t]).map((t) => ({ label: TYPE_NAMES[t], mine: s.types[t] })).sort((a, b) => b.mine - a.mine);
  if (!rows.length) return '';
  const max = Math.max(1, ...rows.flatMap((r) => [r.mine, r.avg || 0]));
  const sg = (r) => { const d = r.mine - r.avg; return chip(Math.abs(d) <= 1 ? 0 : d); };
  return `<div class="spanel">
    <div class="sp-h"><span class="st">Tipi</span><span class="r">${cmp.length ? 'contro la media EDHREC' : `su ${s.total} carte`}</span></div>
    <div class="tbars">${rows.map((r) => `<div class="tb2 ${r.avg != null ? 'avg' : ''}"><span class="l">${r.label}</span>
      <span class="t"><span class="f" style="width:${(r.mine / max) * 100}%"></span>${r.avg != null ? `<i class="tk" style="left:${(r.avg / max) * 100}%"></i>` : ''}</span>
      <span class="v">${r.mine}${r.avg != null ? `<small>/ ${r.avg}</small>` : ''}</span>${r.avg != null ? `<span class="sg">${sg(r)}</span>` : ''}</div>`).join('')}</div>
    ${cmp.length ? '<p class="snote">La lineetta bianca è la media dei mazzi EDHREC con questo comandante.</p>' : ''}
  </div>`;
}

// Scarica (o prende dalla cache) la pagina EDHREC del comandante e ridisegna solo il riquadro dei Tipi.
async function loadStatsTypes(el, deck) {
  if (!deck.commanders.length || statsTypes.has(deck.id)) return;
  statsTypes.set(deck.id, null);
  try {
    const page = await edhPage(deck);
    if (!page.types) return;
    statsTypes.set(deck.id, page.types);
  } catch { statsTypes.delete(deck.id); return; }
  const box = el.querySelector('#st-types');
  if (box && el.isConnected) box.innerHTML = statsTypesHtml(store.getDeck(deck.id) || deck, stats(store.getDeck(deck.id) || deck));
}

function statsColorsHtml(deck) {
  const mb = manaBase(deck);
  if (!mb.length) return '';
  const head = '<div class="sp-h"><span class="st">Colori</span><span class="r">costi contro terre</span></div>';
  // Le carte salvate con la prima versione non sanno che mana producono: le aggiorno da Scryfall.
  if (deck.cards.some((c) => !Array.isArray(c.produced_mana))) {
    refreshPrices(deck, false);
    return `<div class="spanel">${head}<p class="snote">Calcolo le fonti di mana…</p></div>`;
  }
  const pct = (x) => Math.round(x * 100);
  return `<div class="spanel">${head}
    ${mb.map((m) => `<div class="mcol" style="--mc:${COLOR_HEX[m.color]}">
      <div class="mc-h"><span class="halo">${sym(`{${m.color}}`)}</span><b>${COLOR_NAMES[m.color]}</b>${m.short ? `<span class="warn">Poche terre</span>` : `<span class="ok">${ICON.check}Coperto</span>`}</div>
      <div class="mbar"><span>Nei costi</span><span class="t"><span class="f" style="width:${pct(m.pipShare)}%"></span></span><span class="v"><b>${pct(m.pipShare)}%</b> · ${m.pips} simb.</span></div>
      <div class="mbar"><span>Terre</span><span class="t"><span class="f light" style="width:${pct(m.landShare)}%"></span></span><span class="v"><b>${pct(m.landShare)}%</b> · ${m.landSources} terre${m.landFetch ? `<small>${m.landFetch} fetch</small>` : ''}</span></div>
      <div class="mbar"><span>Altre fonti</span><span></span><span class="v"><b>${m.otherSources}</b> carte</span></div>
    </div>`).join('')}
    <p class="snote">Le terre che cercano altre terre (fetch, es. Polluted Delta) contano per i colori che possono prendere.</p>
  </div>`;
}

// ---------- idee da EDHREC ----------
const ideasState = new Map();
// Vista da aprire alla prossima visita della scheda Idee (es. dal link in Stats).
let nextIdeasView = null;
// Carte Scryfall già scaricate per i nomi che arrivano da EDHREC (nome completo e fronte).
const edhCards = new Map();

const cmdNames = (deck) => deck.commanders.map((c) => c.name);

// Pagina EDHREC del comandante (sub = '' / 'budget' / 'expensive' / tema), dalla cache se fresca.
async function edhPage(deck, sub = '') {
  const key = api.edhrecSlug(cmdNames(deck)) + (sub ? `/${sub}` : '');
  let page = store.getEdhrec(key);
  // Le pagine salvate prima della v8 non hanno i comandanti simili: le riscarico.
  if (!page || (!sub && !Array.isArray(page.similar))) {
    page = await api.edhrecPage(cmdNames(deck), sub);
    store.setEdhrec(key, page);
  }
  // Le pagine in cache salvate prima della v26 hanno ancora il vecchio nome di "High Lift Cards".
  page.lists.forEach((l) => { if (l.title === 'Carte trainanti') l.title = TITLES['High Lift Cards']; });
  return page;
}

async function edhAverage(deck) {
  const key = `avg:${api.edhrecSlug(cmdNames(deck))}`;
  let list = store.getEdhrec(key);
  // Una lista vuota in cache viene dalla lettura sbagliata della v7: non la considero.
  if (!list?.length) {
    list = await api.edhrecAverage(cmdNames(deck));
    if (list.length) store.setEdhrec(key, list);
  }
  return list;
}

// Carte Scryfall per una lista di nomi EDHREC, scaricando solo quelle che mancano.
async function edhFetchCards(names) {
  const missing = [...new Set(names)].filter((n) => !edhCards.has(n));
  if (missing.length) {
    const { found } = await api.collection(missing.map((name) => ({ name })));
    found.forEach((c) => { edhCards.set(c.name, c); edhCards.set(c.name.split(' // ')[0], c); });
  }
  return names.map((n) => edhCards.get(n)).filter(Boolean);
}

const edhError = (e) => (e.message === 'Failed to fetch' ? 'EDHREC non è raggiungibile ora.' : e.message);

// Riga "EDHREC" della scheda carta: solo se la pagina del comandante è già in cache.
// Riquadro EDHREC della scheda carta: percentuale dei mazzi e sinergia col comandante (se la pagina è in cache).
function edhBox(deck, card) {
  if (!deck?.commanders.length || deck.commanders.some((c) => c.name === card.name)) return '';
  const page = store.getEdhrec(api.edhrecSlug(cmdNames(deck)));
  if (!page) return '';
  const who = esc(cmdNames(deck).map(frontFace).join(' + '));
  const m = lookup(pageIndex(page), card.name);
  const lab = `<div class="sc-lab">EDHREC <span>con ${who}</span></div>`;
  if (!m) return `<div class="sc-box">${lab}<p class="muted small">Non è tra le carte consigliate per questo comandante.</p></div>`;
  const inc = m.inclusion ?? 0;
  const many = page.numDecks ? ` · ${euroInt.format(Math.round((inc / 100) * page.numDecks))} su ${euroInt.format(page.numDecks)}` : '';
  const syn = m.synergy;
  const w = syn == null ? 0 : Math.min(100, Math.abs(syn)) / 2;
  return `
    <div class="sc-box">
      ${lab}
      <div class="sc-sv"><b>${inc}%</b><span>dei mazzi${many}</span></div>
      <div class="sc-bar1"><i style="width:${Math.min(100, inc)}%"></i></div>
      ${syn != null ? `
      <div class="sc-sv"><b class="${syn >= 0 ? 'pos' : 'neg'}">${syn > 0 ? '+' : ''}${syn}%</b><span>sinergia</span></div>
      <div class="sc-bar1 mid"><i class="${syn >= 0 ? 'pos' : 'neg'}" style="${syn >= 0 ? 'left' : 'right'}:50%;width:${w}%"></i></div>` : ''}
    </div>`;
}

const RARITY = { common: 'Comune', uncommon: 'Non comune', rare: 'Rara', mythic: 'Mitica', special: 'Speciale', bonus: 'Bonus' };

// Colori della scheda carta: quelli del mazzo, o quelli della carta se aperta fuori da un mazzo.
// Sfondo sfocato fermo durante lo swipe (v73, scelta di Rabbit): nel mazzo l'arte del comandante,
// come nella pagina del mazzo; senza comandante (ricerca globale) l'arte della prima carta aperta,
// che resta finché la scheda non si chiude (hideSheet toglie il blocco).
function setSheetTint(deck, card) {
  const panel = $('.sheet-panel', sheetEl);
  const [c1, c2] = deckTint(deck ? deckIdentity(deck) : card.color_identity || []);
  panel.style.setProperty('--c1', c1);
  panel.style.setProperty('--c2', c2);
  const amb = $('.sheet-amb', sheetEl);
  const cmdArt = deck?.commanders?.find((c) => c.art)?.art;
  if (!cmdArt && amb.dataset.lock) return;
  const art = cmdArt || card.art || '';
  amb.dataset.lock = '1';
  if (amb.dataset.art === art) return;
  amb.dataset.art = art;
  amb.style.backgroundImage = art ? `url('${art}')` : '';
}

// Simbolo del set (Scryfall): molti set promo non hanno un file col loro codice, si prova senza la "p" iniziale;
// se non c'è si nasconde. Il risultato resta in memoria.
// setIcon si usa anche per caricarlo in anticipo per le carte vicine nella scheda (v67).
const setIconUrl = new Map(); // codice → indirizzo trovato (null = nessuno)
const setIconWait = new Map(); // codice → promessa ancora in corso
function setIcon(code) {
  code = code.toLowerCase();
  if (setIconUrl.has(code)) return Promise.resolve(setIconUrl.get(code));
  if (!setIconWait.has(code)) {
    setIconWait.set(code, new Promise((resolve) => {
      const tries = [code, ...(code.length > 3 && code[0] === 'p' ? [code.slice(1)] : [])].map((c) => `https://svgs.scryfall.io/sets/${c}.svg`);
      const next = () => {
        const url = tries.shift();
        if (!url) { setIconUrl.set(code, null); resolve(null); return; }
        const im = new Image();
        im.onload = () => { setIconUrl.set(code, url); resolve(url); };
        im.onerror = next;
        im.src = url;
      };
      next();
    }));
  }
  return setIconWait.get(code);
}
function loadSetIcons(root) {
  root.querySelectorAll('[data-set]').forEach((el) => {
    const code = el.dataset.set.toLowerCase();
    const apply = (url) => { if (url) el.style.setProperty('--m', `url('${url}')`); else el.remove(); };
    if (setIconUrl.has(code)) { apply(setIconUrl.get(code)); return; }
    el.style.visibility = 'hidden';
    setIcon(code).then((url) => { el.style.visibility = ''; apply(url); });
  });
}

const SORTS = [['inclusion', 'Più giocate'], ['synergy', 'Sinergia'], ['price', 'Prezzo']];
const VIEWS = [['cards', 'Carte'], ['smart', 'Consigli'], ['avg', 'Mazzo medio']];

function renderIdeas(el, deck) {
  if (!deck.commanders.length) {
    el.innerHTML = `<p class="empty">Scegli prima un comandante: i suggerimenti arrivano da EDHREC in base a lui. <a href="#/deck/${deck.id}/search">Cerca</a></p>`;
    return;
  }
  let st = ideasState.get(deck.id);
  if (!st) {
    st = {
      view: 'cards', sub: '', pages: {}, active: 0, sort: 'inclusion', hideOwned: true,
      cards: {}, loading: false, error: null, pool: null, avg: null, similar: null,
    };
    ideasState.set(deck.id, st);
  }
  if (nextIdeasView) { st.view = nextIdeasView; nextIdeasView = null; }
  // Il mazzo può essere ridisegnato mentre EDHREC risponde (es. aggiornamento prezzi):
  // si disegna sempre nella scheda attuale, non in quella che c'era all'inizio del caricamento.
  st.el = el;
  const owned = (name) => deck.cards.some((c) => c.name === name) || deck.commanders.some((c) => c.name === name);
  const maybeHas = (name) => deck.maybe.some((c) => c.name === name);
  const isHere = () => location.hash === `#/deck/${deck.id}/ideas`;
  const main = () => st.pages[''];

  const head = () => `
    <div class="iseg glass" style="--i:${VIEWS.findIndex(([k]) => k === st.view)}"><i class="ipill"></i>
      ${VIEWS.map(([k, l]) => `<button data-v="${k}" class="${st.view === k ? 'on' : ''}">${l}</button>`).join('')}
    </div>`;

  // Comandanti simili secondo EDHREC: tondini con l'arte e il nome, tocca per aprire la scheda.
  const drawSimilar = () => {
    if (!st.similar?.length) return '';
    return `<div class="sims"><div class="ilab">Comandanti simili</div>
      <div class="simrow">${st.similar.map((c) => `<button class="sim" data-n="${esc(c.name)}">
        <span class="av">${c.art ? `<img loading="lazy" src="${esc(c.art)}" alt="">` : ''}</span>
        <span class="sim-n">${esc(frontFace(c.name).split(',')[0])}</span></button>`).join('')}</div></div>`;
  };

  // ----- vista "Carte": una categoria EDHREC alla volta, carte intere in 2 colonne -----
  // Si cambia categoria dalla barra in basso (frecce, pannello) o con lo swipe sulle carte.
  const listNames = (l) => l.cards.slice(0, CONFIG.EDHREC_PER_LIST);
  // Carte della categoria da mostrare: senza quelle del mazzo (se richiesto) e col filtro per nome.
  // Numero accanto al nome: le carte già scaricate se ci sono (così coincide col titolo), altrimenti i nomi EDHREC.
  const catLeft = (l) => {
    const i = st.pages[st.sub]?.lists.indexOf(l);
    const cards = st.cards[`${st.sub}|${i}`];
    return (cards || listNames(l)).filter((x) => !(st.hideOwned && owned(x.name))).length;
  };
  const shownCards = () => {
    const page = st.pages[st.sub];
    const list = page.lists[st.active] || page.lists[0];
    const cards = st.cards[`${st.sub}|${st.active}`];
    if (!cards) return null;
    const listIdx = new Map(list.cards.map((x) => [x.name, x]));
    const meta = (c) => lookup(listIdx, c.name);
    const q = st.filter || '';
    const vis = cards.filter((c) => !(st.hideOwned && owned(c.name))
      && matchWords([c.name, store.getItalianName(c.oracle_id)], q));
    return sortIdeas(vis, st.sort, meta).map((c) => ({ c, m: meta(c) }));
  };
  const card2 = ({ c, m }, extra = '') => {
    const has = owned(c.name);
    const syn = m?.synergy ?? 0;
    return `<div class="icard ${has ? 'dim' : ''}">
      <button class="iimg" data-n="${esc(c.name)}"><img loading="lazy" src="${esc(c.img || c.img_small)}" alt="${esc(c.name)}">${extra}
        ${maybeHas(c.name) ? `<span class="imb" title="In Forse">${ICON.bookmark}</span>` : ''}</button>
      <div class="iinfo">
        <span class="inum">${m?.inclusion != null ? `<b>${m.inclusion}%</b>` : ''}${syn ? `<span class="${syn > 0 ? 'pos' : 'neg'}">${syn > 0 ? '+' : '−'}${Math.abs(syn)}</span>` : ''}${cardBadges(c)}</span>
        ${has ? `<span class="addb done">${ICON.check}</span>` : `<button class="addb" data-add="${esc(c.name)}" aria-label="Aggiungi">${ICON.plus}</button>`}
      </div>
    </div>`;
  };
  const gridHtml = () => {
    const shown = shownCards();
    if (!shown) return '<p class="empty">Carico le carte…</p>';
    if (!shown.length) return `<p class="empty">${st.filter ? 'Nessuna carta con questo nome.' : 'Hai già tutte queste carte.'}</p>`;
    return `<div class="igrid">${shown.map((x) => card2(x)).join('')}</div>`;
  };
  const ctxText = () => {
    const page = main();
    const themes = page?.themes || [];
    const ver = st.sub === '' ? `Tutti i mazzi${page?.numDecks ? ` · ${euroInt.format(page.numDecks)}` : ''}`
      : st.sub === 'budget' ? 'Versione budget' : st.sub === 'expensive' ? 'Senza limiti di spesa'
        : `Tema: ${themes.find((t) => t.slug === st.sub)?.name || st.sub}`;
    const ord = { inclusion: 'Più giocate prima', synergy: 'Per sinergia', price: 'Per prezzo' }[st.sort];
    return [ver, ord, st.hideOwned ? 'Nascoste le tue' : 'Anche le tue'].map(esc).join(' <i>·</i> ');
  };
  const drawCards = () => {
    const page = st.pages[st.sub];
    if (!page) return '<p class="empty">Carico i suggerimenti da EDHREC…</p>';
    const list = page.lists[st.active] || page.lists[0];
    const shown = shownCards();
    return `
      <div class="tools">
        <label class="field glass">
          ${ICON.search}
          <input id="if" type="search" placeholder="Filtra i suggerimenti" value="${esc(st.filter || '')}" autocomplete="off" enterkeyhint="search">
          <button class="clear" data-a="clear" aria-label="Cancella" ${st.filter ? '' : 'hidden'}>${ICON.close}</button>
        </label>
        <button class="tb glass" data-a="iview" aria-label="Vista">${ICON.sliders}</button>
      </div>
      <button class="ictx" data-a="iview">${ctxText()}</button>
      ${drawSimilar()}
      <div class="sh ihead"><span class="st">${esc(list.title)}</span><span class="sn" id="ig-n">${shown ? shown.length : '…'}</span>
        <span class="grow"></span><span class="stot">${st.active + 1} di ${page.lists.length}</span></div>
      <div id="ig" class="${st.slide ? `slide-${st.slide}` : ''}">${gridHtml()}</div>
      <div class="catbar">
        <button class="cb-arr" data-cat="-1" aria-label="Categoria precedente" ${st.active > 0 ? '' : 'disabled'}>${ICON.back}</button>
        <button class="cb-name" data-a="cats"><span>${esc(list.title)}</span><b>${catLeft(list)}</b>${ICON.up}</button>
        <button class="cb-arr" data-cat="1" aria-label="Categoria successiva" ${st.active < page.lists.length - 1 ? '' : 'disabled'}>${ICON.fwd}</button>
      </div>`;
  };

  // Cambio di categoria (frecce, pannello, swipe). dir = da che lato entrano le carte nuove.
  const goCat = (i, dir = 0) => {
    const page = st.pages[st.sub];
    if (!page || i < 0 || i >= page.lists.length || i === st.active) return;
    st.active = i;
    st.slide = dir > 0 ? 'r' : dir < 0 ? 'l' : '';
    st.toHead = true;
    ensure();
  };

  // Pannello delle categorie: esce dalla barra in basso, si chiude toccando fuori o col tasto indietro.
  const openCats = () => {
    const page = st.pages[st.sub];
    if (!page || document.querySelector('.catpop')) return;
    const pop = document.createElement('div');
    pop.className = 'catpop';
    pop.innerHTML = page.lists.map((l, i) => {
      const left = catLeft(l);
      return `<button class="cp ${i === st.active ? 'on' : ''} ${left ? '' : 'none'}" data-ci="${i}"><span>${esc(l.title)}</span><b>${left || ICON.check}</b></button>`;
    }).join('');
    const dim = document.createElement('div');
    dim.className = 'catdim';
    const host = st.el.closest('.deckpage') || document.body;
    host.append(dim, pop);
    st.el.querySelector('.catbar')?.classList.add('open');
    requestAnimationFrame(() => { dim.classList.add('on'); pop.classList.add('on'); });
    history.pushState({ catpop: true }, '');
    let then = null;
    const onPop = () => {
      window.removeEventListener('popstate', onPop);
      dim.classList.remove('on'); pop.classList.remove('on');
      st.el.querySelector('.catbar')?.classList.remove('open');
      setTimeout(() => { dim.remove(); pop.remove(); }, 250);
      if (then) then();
    };
    window.addEventListener('popstate', onPop);
    let closing = false;
    const close = (fn = null) => { if (closing) return; closing = true; then = fn; history.back(); };
    dim.onclick = () => close();
    pop.onclick = (e) => {
      const b = e.target.closest('[data-ci]');
      if (!b) return;
      const i = +b.dataset.ci;
      close(() => goCat(i, i > st.active ? 1 : -1));
    };
  };

  // Pannello Vista della scheda Idee: versione, ordine, carte già nel mazzo. Resta aperto mentre si sceglie.
  const ideasView = () => {
    const seg = (key, opts, cur) => `
      <div class="seg">${opts.map(([v, label]) => `<button data-k="${key}" data-val="${v}" class="${v === cur ? 'active' : ''}">${label}</button>`).join('')}</div>`;
    const render = (keep) => {
      const page = main();
      const themes = page?.themes || [];
      const body = openSheet(`
        <div class="sheet-head"><strong class="vp-title">Vista</strong><button class="icon-btn" data-close aria-label="Chiudi">${ICON.close}</button></div>
        <div class="vp">
          <div class="vp-row"><span>Versione</span>
            <select class="ipick" data-k="sub">
              <option value="" ${st.sub === '' ? 'selected' : ''}>Tutti i mazzi${page?.numDecks ? ` (${euroInt.format(page.numDecks)})` : ''}</option>
              <option value="budget" ${st.sub === 'budget' ? 'selected' : ''}>Versione budget</option>
              <option value="expensive" ${st.sub === 'expensive' ? 'selected' : ''}>Senza limiti di spesa</option>
              ${themes.length ? `<optgroup label="Temi">${themes.map((t) => `<option value="${esc(t.slug)}" ${st.sub === t.slug ? 'selected' : ''}>${esc(t.name)} (${t.count})</option>`).join('')}</optgroup>` : ''}
            </select></div>
          <div class="vp-row"><span>Ordina</span>${seg('sort', SORTS, st.sort)}</div>
          <div class="vp-row"><span>Nascondi quelle già nel mazzo</span>
            <button class="switch ${st.hideOwned ? 'on' : ''}" data-k="hide" role="switch" aria-checked="${st.hideOwned}" aria-label="Nascondi quelle già nel mazzo"><i></i></button></div>
          <p class="vp-note">Sotto ogni carta: <b>60%</b> = mazzi su EDHREC con questo comandante che la giocano; <b class="pos">+53</b> = sinergia, quanto è più giocata con lui rispetto agli altri mazzi dei suoi colori.</p>
        </div>`, keep);
      body.onclick = (e) => {
        const b = e.target.closest('[data-k]');
        if (!b || b.tagName === 'SELECT') return;
        if (b.dataset.k === 'sort') st.sort = b.dataset.val;
        if (b.dataset.k === 'hide') st.hideOwned = !st.hideOwned;
        draw();
        render(true);
      };
      body.onchange = (e) => {
        if (e.target.dataset.k !== 'sub') return;
        st.sub = e.target.value;
        st.active = 0;
        ensure();
        render(true);
      };
    };
    render(false);
  };

  // Riga di una carta del mazzo (tagli, scelte fuori dalla lista media): come nel Mazzo, con la percentuale
  // EDHREC al posto del prezzo; swipe a sinistra per Forse/Togli, pressione lunga per l'anteprima.
  const deckRow = (c, idx) => {
    const m = lookup(idx, c.name);
    return `<div class="rwrap">${actsHtml(c, 'card')}<button class="crow" data-name="${esc(c.name)}" data-kind="card" data-cut="${esc(c.name)}">
      ${c.art ? `<img class="rart" loading="lazy" src="${esc(c.art)}" alt="">` : ''}
      <i class="edge" style="background:${edgeColor(c)}"></i>
      <span class="mid">
        <span class="nm">${c.qty > 1 ? `<span class="q">${c.qty}×</span>` : ''}${gcName(c, esc(frontFace(displayName(c))))}</span>
        <span class="sub">${esc(subtypeOf(c))}</span>
      </span>
      <span class="rt"><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span>
        ${m?.inclusion != null ? `<span class="ipct">${m.inclusion}%</span>` : '<span class="ipct none">non su EDHREC</span>'}</span>
    </button></div>`;
  };

  // ----- vista "Consigli": funzioni scarse, confronto con la media, possibili tagli -----
  const drawSmart = () => {
    const page = main();
    if (!page || !st.pool) return '<p class="empty">Analizzo il mazzo con i dati EDHREC…</p>';
    const idx = pageIndex(page);
    const gaps = gapSuggestions(deck, catsOf, st.pool, idx, functionsOf);
    const types = typeComparison(deck, page.types);
    const tmax = Math.max(1, ...types.flatMap((t) => [t.mine, t.avg]));
    const cuts = deck.cards.length >= 20 ? cutCandidates(deck, idx) : [];
    const few = deck.cards.length < 30;
    // Un riquadro per funzione: anello col conteggio, fascia tipica, carte da scorrere a destra e sinistra.
    const gapBox = (g) => {
      const p = Math.min(1, g.count / g.range[0]);
      return `<div class="gbox glass">
        <div class="ghead">
          <span class="gring ${g.count ? '' : 'zero'}"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bgc"/>
            <circle cx="20" cy="20" r="17" class="fgc" stroke-dasharray="${RING_C}" style="--p:${RING_C * (1 - p)}"/></svg><b>${g.count}</b></span>
          <span class="gtit"><span class="st">${esc(g.label)}</span>
            <span class="gsub">Fascia tipica ${g.range[0]}–${g.range[1]} · <em>ne ${g.need === 1 ? 'manca 1' : `mancano ${g.need}`}</em></span></span>
        </div>
        ${g.cards.length ? `<div class="gstrip" data-g="${g.key}">${g.cards.map((c) => card2({ c, m: lookup(idx, c.name) })).join('')}</div>
          ${g.cards.length > 1 ? `<div class="gdots">${g.cards.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}`
          : '<p class="gnone">Nessuna carta adatta tra quelle più giocate su EDHREC: prova la scheda Cerca.</p>'}
      </div>`;
    };
    return `
      ${page.numDecks ? `<p class="cx-note">Basato su <b>${euroInt.format(page.numDecks)}</b> mazzi EDHREC con questo comandante.</p>` : ''}
      <div class="sh"><span class="st">Funzioni da rinforzare</span>${gaps.length ? `<span class="sn">${gaps.length}</span>` : ''}</div>
      ${few ? '<p class="cx-note">Il mazzo è ancora piccolo: i conteggi diventano utili verso le 60-70 carte.</p>' : ''}
      ${gaps.length ? gaps.map(gapBox).join('')
        : `<div class="gok glass">${ICON.check}Ramp, pescate, rimozioni e wipe sono nella fascia tipica.</div>`}
      ${types.length ? `
        <div class="sh"><span class="st">Tipi rispetto alla media</span></div>
        <div class="panel">${types.map((t) => {
          // v32: niente giallo, la differenza dalla media la dice l'etichetta (come in Stats).
          const d = t.mine - t.avg;
          return `<div class="tyrow"><span class="tyn">${esc(TYPE_NAMES[t.type] || t.type)}</span>
            <span class="tybar"><i style="width:${(t.mine / tmax) * 100}%"></i><u style="left:${(t.avg / tmax) * 100}%"></u></span>
            <span class="tyv"><b>${t.mine}</b><span> / ${t.avg}</span></span><span class="sg">${chip(Math.abs(d) <= 1 ? 0 : d)}</span></div>`;
        }).join('')}</div>
        <div class="tyleg"><span><i></i>Il tuo mazzo</span><span><u></u>Media EDHREC</span></div>` : ''}
      ${cuts.length ? `
        <div class="sh"><span class="st">Possibili tagli</span><span class="sn">${cuts.length}</span></div>
        <div class="panel">${cuts.map((x) => deckRow(x.card, idx)).join('')}</div>
        <p class="sfoot">Le carte meno giocate con questo comandante. Non per forza sono da togliere: le scelte personali sono il bello del Commander. Scorri una riga a sinistra per Forse o Togli.</p>` : ''}`;
  };

  // ----- vista "Mazzo medio": la lista media EDHREC contro la tua -----
  const drawAvg = () => {
    if (!st.avg) return '<p class="empty">Carico il mazzo medio da EDHREC…</p>';
    const diff = averageDiff(deck, st.avg.list);
    const idx = main() ? pageIndex(main()) : new Map();
    // Totale della lista media, comandanti compresi se EDHREC non li mette nella lista.
    const inList = new Set(st.avg.list.flatMap((a) => [a.name, frontFace(a.name)]));
    const tot = st.avg.list.reduce((n, a) => n + a.qty, 0) + deck.commanders.filter((c) => !inList.has(c.name)).length;
    const miss = diff.missing.reduce((n, m) => n + m.qty, 0);
    const have = Math.max(0, tot - miss);
    // Carte mancanti raggruppate per tipo, nell'ordine della lista del mazzo.
    const groups = {};
    diff.missing.forEach((m) => {
      const c = edhCards.get(m.name);
      if (c) (groups[mainType(c)] ||= []).push({ m, c });
    });
    const order = TYPE_ORDER.filter((t) => groups[t]);
    return `
      <div class="avbox glass">
        <div class="avtop"><b>${have}</b><span>delle ${tot} carte della lista media</span></div>
        <div class="avbar"><i style="width:${tot ? (have / tot) * 100 : 0}%"></i></div>
        <div class="avsub">La lista che EDHREC costruisce con le carte più giocate da questo comandante.</div>
      </div>
      <div class="sh"><span class="st">Ti mancano</span><span class="sn">${miss}</span></div>
      ${order.length ? order.map((t) => `
        <div class="sh avh"><span class="st">${esc(TYPE_NAMES[t] || t)}</span><span class="sn">${groups[t].reduce((n, x) => n + x.m.qty, 0)}</span></div>
        <div class="igrid">${groups[t].map(({ m, c }) => card2({ c, m: lookup(idx, c.name) }, m.qty > 1 ? `<span class="avq">×${m.qty}</span>` : '')).join('')}</div>`).join('')
        : `<div class="gok glass">${ICON.check}Hai già tutte le carte della lista media.</div>`}
      <div class="sh avx"><span class="st">Tue scelte fuori dalla lista</span><span class="sn">${diff.extra.length}</span></div>
      <div class="panel">${diff.extra.length ? diff.extra.map((c) => deckRow(c, idx)).join('')
        : '<div class="pnone">Tutte le tue carte sono nella lista media.</div>'}</div>`;
  };

  const draw = () => {
    if (!isHere() || !st.el.isConnected) return;
    const el = st.el;
    if (st.error) {
      el.innerHTML = `${head()}<p class="empty">${esc(st.error)}<br><br>
        <a href="#/deck/${deck.id}/search">Vedi le carte più giocate nei tuoi colori</a></p>
        <button class="btn full" data-a="retry">Riprova</button>`;
      return;
    }
    // Le strisce dei Consigli restano dov'erano (es. dopo "+" o "Forse"), poi i puntini si aggiornano.
    const strips = Object.fromEntries([...el.querySelectorAll('.gstrip')].map((x) => [x.dataset.g, x.scrollLeft]));
    el.innerHTML = head() + (st.view === 'smart' ? drawSmart() : st.view === 'avg' ? drawAvg() : drawCards());
    el.querySelectorAll('.gstrip').forEach((x) => { if (strips[x.dataset.g]) x.scrollLeft = strips[x.dataset.g]; });
    // Cambiata categoria: si torna al titolo se era già sopra lo schermo; l'entrata laterale si fa una volta sola.
    if (st.toHead && st.cards[`${st.sub}|${st.active}`]) {
      st.toHead = false;
      const h = el.querySelector('.ihead');
      const top = ($('.ptabs')?.getBoundingClientRect().bottom || 120) + 6;
      if (h && h.getBoundingClientRect().top < top) scrollTo(0, scrollY + h.getBoundingClientRect().top - top);
    }
    if (st.slide && st.cards[`${st.sub}|${st.active}`]) st.slide = '';
  };

  // Filtro: ridisegna solo la griglia, così la tastiera resta aperta.
  el.oninput = (e) => {
    if (e.target.id !== 'if') return;
    st.filter = e.target.value;
    $('[data-a="clear"]', el).hidden = !st.filter;
    const g = $('#ig', el);
    if (g) { g.className = ''; g.innerHTML = gridHtml(); }
    const n = $('#ig-n', el);
    const shown = shownCards();
    if (n && shown) n.textContent = shown.length;
  };

  // Scarica ciò che serve alla vista corrente, poi ridisegna.
  const ensure = async () => {
    if (st.loading) { draw(); return; }
    st.loading = true; st.error = null; draw();
    try {
      if (!main()) st.pages[''] = await edhPage(deck);
      if (!main().lists.length) throw new Error('EDHREC non ha dati per questo comandante');
      if (st.view === 'cards') {
        if (!st.pages[st.sub]) {
          st.pages[st.sub] = await edhPage(deck, st.sub);
          st.active = 0;
        }
        const page = st.pages[st.sub];
        if (!page.lists.length) throw new Error('EDHREC non ha dati per questa versione');
        if (st.active >= page.lists.length) st.active = 0;
        const key = `${st.sub}|${st.active}`;
        if (!st.cards[key]) {
          const names = page.lists[st.active].cards.slice(0, CONFIG.EDHREC_PER_LIST).map((c) => c.name);
          st.cards[key] = await edhFetchCards(names);
        }
        if (!st.similar && main().similar?.length) {
          // Se le immagini non arrivano, la riga semplicemente non compare.
          st.similar = await edhFetchCards(main().similar).catch(() => []);
        }
      } else if (st.view === 'smart' && !st.pool) {
        const names = [...pageIndex(main()).values()]
          .sort((a, b) => (b.inclusion ?? 0) - (a.inclusion ?? 0))
          .slice(0, CONFIG.EDHREC_SMART_POOL)
          .map((c) => c.name);
        st.pool = await edhFetchCards(names);
      } else if (st.view === 'avg' && !st.avg) {
        const list = await edhAverage(deck);
        if (!list.length) throw new Error('EDHREC non ha un mazzo medio per questo comandante');
        await edhFetchCards(list.map((m) => m.name));
        st.avg = { list };
      }
    } catch (e) {
      st.error = edhError(e);
    }
    st.loading = false;
    // Se durante il caricamento è stata scelta un'altra vista (o lista, o versione),
    // i suoi dati potrebbero mancare ancora: li carico subito invece di restare su "Carico…".
    if (!st.error && isHere() && missingData()) { ensure(); return; }
    draw();
  };

  // true se alla vista attuale mancano ancora i dati da EDHREC/Scryfall.
  const missingData = () => {
    if (!main()) return true;
    if (st.view === 'smart') return !st.pool;
    if (st.view === 'avg') return !st.avg;
    const page = st.pages[st.sub];
    return !page || !st.cards[`${st.sub}|${st.active}`];
  };

  const findCard = (name) => edhCards.get(name)
    || deck.cards.find((c) => c.name === name) || deck.maybe.find((c) => c.name === name);

  el.onclick = async (e) => {
    if (Date.now() < swallowUntil) return;
    const v = e.target.closest('[data-v]')?.dataset.v;
    if (v) { st.view = v; st.error = null; ensure(); return; }
    const dc = e.target.closest('[data-cat]');
    if (dc) { goCat(st.active + +dc.dataset.cat, +dc.dataset.cat); return; }
    if (e.target.closest('[data-a="cats"]')) { openCats(); return; }
    if (e.target.closest('[data-a="iview"]')) { ideasView(); return; }
    if (e.target.closest('[data-a="clear"]')) {
      e.preventDefault();
      st.filter = '';
      draw();
      return;
    }
    if (e.target.closest('[data-a="retry"]')) {
      st.error = null;
      if (st.view === 'cards') delete st.pages[st.sub];
      ensure();
      return;
    }
    const addBtn = e.target.closest('[data-add]');
    if (addBtn) { addIdea(addBtn.dataset.add, addBtn.closest('.icard')); return; }
    // Azioni dello swipe sulle righe del mazzo (tagli, scelte fuori dalla lista media).
    const act = e.target.closest('[data-act]');
    if (act) {
      const row = act.closest('.rwrap').querySelector('[data-name]');
      quickAction(deck, 'card', row.dataset.name, act.dataset.act);
      return;
    }
    const b = e.target.closest('[data-cut], [data-n]');
    if (b) openAt(b);
  };

  // Apre la scheda della carta toccata, con lo swipe nell'ordine in cui le carte si vedono nella pagina;
  // i comandanti simili e le carte di una funzione dei Consigli scorrono tra loro.
  // Le carte dei tagli sono del mazzo: se le togli, lo swipe le salta. page: 'prints' = sulle stampe.
  const openAt = (b, page) => {
    const strip = b.closest('.gstrip, .simrow');
    const btns = [...(strip || el).querySelectorAll('[data-cut], [data-n]')].filter((x) => strip || !x.closest('.gstrip, .simrow'));
    const items = btns.map((x) => (x.dataset.cut != null ? { cut: x.dataset.cut } : { n: x.dataset.n }));
    const get = (x) => (x.cut != null ? deck.cards.find((c) => c.name === x.cut) : findCard(x.n));
    const i = btns.indexOf(b);
    const c = get(items[i]);
    if (c) openCard(c, { deck, page, fromSearch: true, nav: { items, i, get } });
  };

  // Aggiunge una carta dei suggerimenti al mazzo, con "Annulla". tile = la carta da far sparire.
  const addIdea = (name, tile) => {
    const card = findCard(name);
    const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
    if (!card || !addCard(deck, card)) return;
    updateDeckHeader(deck);
    toast(`Aggiunta: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
      const old = JSON.parse(snap);
      deck.cards = old.cards;
      deck.maybe = old.maybe;
      store.touch(deck);
      updateDeckHeader(deck);
      draw();
    } });
    if (tile && (st.hideOwned || st.view !== 'cards')) { tile.classList.add('gone'); setTimeout(draw, 260); } else draw();
  };

  // Pressione lunga su una carta di Idee: anteprima con Scheda, Forse, Aggiungi.
  // Sulle righe del mazzo (tagli, scelte fuori dalla lista) la stessa anteprima del Mazzo.
  const peekIdea = (item) => {
    if (!item.matches('.icard')) { peekCard(deck, item, openAt); return; }
    const btn = item.querySelector('[data-n]');
    const card = btn && findCard(btn.dataset.n);
    if (!card) return;
    const has = owned(card.name);
    const acts = [['card', 'card', 'Scheda']];
    if (!has && !maybeHas(card.name)) acts.push(['maybe', 'bookmark', 'Forse']);
    if (!has) acts.push(['add', 'plus', 'Aggiungi']);
    showPeek(card, `${card.set_name || ''}${card.set_name ? ' · ' : ''}${euro(card.eur)}`, acts, (a) => {
      if (a === 'card') openAt(btn);
      else if (a === 'add') addIdea(card.name, item);
      else if (a === 'maybe') {
        const snap = JSON.stringify(deck.maybe);
        addMaybe(deck, card);
        toast(`In forse: ${frontFace(card.name)}`, { label: 'Annulla', fn: () => {
          deck.maybe = JSON.parse(snap);
          store.touch(deck);
          draw();
        } });
        draw();
      }
    });
  };
  listGestures(el, deck, openAt, peekIdea);

  // Puntini sotto le carte di una funzione: seguono lo scorrimento della striscia.
  el.addEventListener('scroll', (e) => {
    const s = e.target;
    if (!s.classList?.contains('gstrip')) return;
    const dots = s.nextElementSibling?.children;
    if (!dots?.length) return;
    const w = s.firstElementChild.offsetWidth + parseFloat(getComputedStyle(s).columnGap || 0);
    const i = s.scrollLeft >= s.scrollWidth - s.clientWidth - 2 ? dots.length - 1 : Math.round(s.scrollLeft / w);
    [...dots].forEach((d, k) => d.classList.toggle('on', k === i));
  }, true);
  el.onchange = null;

  // Swipe orizzontale sulle carte: categoria successiva (verso sinistra) o precedente (verso destra).
  // La griglia segue il dito; lo scorrimento verticale resta al browser.
  let swallowUntil = 0;
  let sw = null;
  // Il dito può partire anche sotto la griglia (categoria vuota o con poche carte):
  // vale tutta la scheda dal titolo della categoria in giù, tranne la barra e il pannello delle categorie.
  el.ontouchstart = (e) => {
    const g = $('#ig', el);
    const head = $('.ihead', el);
    const ok = g && head && !e.target.closest('.catbar, .catpop')
      && (g.contains(e.target) || e.touches[0]?.clientY >= head.getBoundingClientRect().top);
    sw = ok && e.touches.length === 1 && st.view === 'cards'
      ? { x: e.touches[0].clientX, y: e.touches[0].clientY, g, horiz: null } : null;
  };
  el.ontouchmove = (e) => {
    if (!sw) return;
    const dx = e.touches[0].clientX - sw.x;
    const dy = e.touches[0].clientY - sw.y;
    if (sw.horiz == null && Math.abs(dx) + Math.abs(dy) > 10) sw.horiz = Math.abs(dx) > Math.abs(dy) * CONFIG.SWIPE_RATIO;
    if (!sw.horiz) return;
    const page = st.pages[st.sub];
    const edge = (dx > 0 && st.active === 0) || (dx < 0 && st.active >= page.lists.length - 1);
    sw.dx = dx;
    sw.g.style.transition = 'none';
    sw.g.style.transform = `translateX(${edge ? dx / 4 : dx}px)`;
    sw.g.style.opacity = edge ? '' : String(Math.max(0.3, 1 - Math.abs(dx) / 500));
  };
  el.ontouchend = () => {
    if (!sw) return;
    const { g, horiz, dx = 0 } = sw;
    sw = null;
    if (!horiz) return;
    swallowUntil = Date.now() + 400;
    const page = st.pages[st.sub];
    const to = st.active + (dx < 0 ? 1 : -1);
    if (Math.abs(dx) >= CONFIG.SWIPE_MIN_PX && to >= 0 && to < page.lists.length) {
      g.style.transition = 'transform .18s ease-in, opacity .18s ease-in';
      g.style.transform = `translateX(${dx < 0 ? -110 : 110}%)`;
      g.style.opacity = '0';
      setTimeout(() => goCat(to, dx < 0 ? 1 : -1), 170);
    } else {
      g.style.transition = 'transform .2s ease-out, opacity .2s ease-out';
      g.style.transform = '';
      g.style.opacity = '';
    }
  };

  ensure();
}

// Nomi delle voci del Nuovo mazzo su misura.
const FILL_LABEL = { land: 'Terre', ...CAT_LABEL };
const FILL_WHY = { basic: 'Terre base', land: 'Terre', ...CAT_LABEL, syn: 'Sinergia col comandante', pop: 'Le più giocate' };

// ---------- mano di prova ----------
function playtest(deck) {
  const t = { lib: [], hand: [], mulligans: 0, toBottom: 0, turn: 0 };
  const deal = () => {
    t.lib = buildLibrary(deck);
    t.hand = t.lib.splice(0, CONFIG.HAND_SIZE);
    t.toBottom = mulliganBottom(t.mulligans);
    t.turn = 0;
  };
  const render = () => {
    const lands = t.hand.filter((c) => mainType(c) === 'Land').length;
    const body = openSheet(`
      <div class="sheet-head"><strong>Mano di prova</strong><button class="icon-btn" data-close>✕</button></div>
      <p class="muted small">
        ${t.turn ? `Turno ${t.turn} · ` : ''}${t.hand.length} in mano · ${lands} terre · ${t.lib.length} nel grimorio
        ${t.mulligans ? ` · mulligan ${t.mulligans}` : ''}
      </p>
      ${t.toBottom ? `<p class="note">Tocca ${t.toBottom} ${t.toBottom === 1 ? 'carta' : 'carte'} da mettere in fondo al grimorio.</p>` : ''}
      <div class="grid hand">
        ${t.hand.map((c, i) => `<button class="grid-card" data-h="${i}"><img src="${esc(c.img_small || c.img)}" alt="${esc(c.name)}"></button>`).join('')}
      </div>
      <div class="row gap wrap">
        <button class="btn grow" data-a="draw" ${t.toBottom || !t.lib.length ? 'disabled' : ''}>Pesca</button>
        <button class="btn grow" data-a="mull" ${t.turn ? 'disabled' : ''}>Mulligan</button>
        <button class="btn primary grow" data-a="new">Nuova mano</button>
      </div>
      <p class="muted small">Il primo mulligan è gratis (regola Commander in multiplayer), poi metti in fondo una carta per ogni mulligan. Tieni premuto su una carta per vederla grande.</p>`, true);
    body.onclick = (e) => {
      const h = e.target.closest('[data-h]')?.dataset.h;
      if (h != null && t.toBottom) {
        t.lib.push(...t.hand.splice(+h, 1));
        t.toBottom -= 1;
        render();
        return;
      }
      const a = e.target.closest('[data-a]')?.dataset.a;
      if (a === 'draw') { t.hand.push(t.lib.shift()); t.turn += 1; render(); }
      if (a === 'mull') { t.mulligans += 1; deal(); render(); }
      if (a === 'new') { t.mulligans = 0; deal(); render(); }
    };
    body.oncontextmenu = (e) => {
      const h = e.target.closest('[data-h]')?.dataset.h;
      if (h == null) return;
      e.preventDefault();
      const big = t.hand[+h];
      const ov = document.createElement('div');
      ov.className = 'zoom';
      ov.innerHTML = `<img src="${esc(big.img)}" alt="">`;
      ov.onclick = () => ov.remove();
      document.body.appendChild(ov);
    };
  };
  deal();
  render();
}

// ---------- controlli (v33, dal bozzetto in bozzetti/controlli/) ----------
// Esito in alto, regole del formato (prima i problemi, con le carte coinvolte come righe del Mazzo
// e i pulsanti per sistemare), consigli non obbligatori. I bracket arriveranno qui.
const CK = {
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  err: '<svg viewBox="0 0 24 24"><path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 6.5v7M12 17.2v.3"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  alert: '<svg viewBox="0 0 24 24"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.9-7.5-9.5V6z"/><path d="M12 8v5M12 16.2v.3"/></svg>',
  wand: '<svg viewBox="0 0 24 24"><path d="M5 19L15 9M14 5v2M19 10h-2M17.5 6.5l-1.4 1.4"/></svg>',
  info: '<svg viewBox="0 0 24 24"><path d="M12 10.5v6.5M12 7.2v.3"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M12 5v13M6.5 12.5L12 18l5.5-5.5"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/></svg>',
};

// Riga di una carta come nel Mazzo (swipe per Forse/Togli, pressione lunga per l'anteprima).
function checkRow(c, kind, sub = null) {
  return `<div class="rwrap">${actsHtml(c, kind)}<button class="crow" data-name="${esc(c.name)}" data-kind="${kind}">
    ${c.art ? `<img class="rart" loading="lazy" src="${esc(c.art)}" alt="">` : ''}
    <i class="edge" style="background:${edgeColor(c)}"></i>
    <span class="mid">
      <span class="nm">${kind === 'card' && c.qty > 1 ? `<span class="q">${c.qty}×</span>` : ''}${gcName(c, esc(frontFace(displayName(c))))}</span>
      <span class="sub">${esc(sub || (c.legal !== 'legal' && c.legal !== 'banned' ? `${{ banned: 'Bandita', not_legal: 'Non legale', restricted: 'Ristretta' }[c.legal] || c.legal} · ${subtypeOf(c)}` : subtypeOf(c)))}</span>
    </span>
    <span class="rt"><span class="mc">${manaHtml(frontFace(c.mana_cost))}</span><span class="pr">${c.foil ? '<span class="foil">F</span>' : ''}${euro(cardPrice(c) || null)}</span></span>
  </button></div>`;
}

// ---------- bracket (v34, dal bozzetto in bozzetti/bracket/) ----------
// Combo del mazzo e velocità simulata, per mazzo. Combo da Commander Spellbook (v37), salvate per mazzo (cb.sb) e
// richieste di nuovo quando cambiano le carte o dopo SPELLBOOK_CACHE_DAYS; se Spellbook non risponde e non c'è niente
// di salvato, le combo più giocate col comandante secondo EDHREC (come nella v34).
// brData: id del mazzo → { combos: lista | null (in arrivo) | 'err', src: 'sb' | 'edh', at, csig (carte delle combo),
//   loading, tried (ultima richiesta a Spellbook), failed (Spellbook non risponde), sig (carte della simulazione), speed }
const brData = new Map();
const brOpen = new Set(); // sezioni delle combo aperte (chiuse all'inizio)
// Resoconto del bracket coi dati che ci sono adesso (combo in memoria o nella cache EDHREC, velocità se aggiornata).
// Il bracket lo decide l'app (v36): niente bracket scelto, niente problemi di bracket.
function bracketNow(deck) {
  const bd = brData.get(deck.id);
  return bracketReport(deck, combosNow(deck), bd?.sig === cardsSig(deck) ? bd.speed : null);
}
// Combo che si conoscono adesso per il mazzo (in memoria, salvate da Spellbook o dalla cache EDHREC), null = nessuna.
function combosNow(deck) {
  const bd = brData.get(deck.id);
  const combos = Array.isArray(bd?.combos) ? bd.combos : store.getSpellbook(deck.id)?.list || store.getEdhrec(`combos:${api.edhrecSlug(cmdNames(deck))}`);
  return Array.isArray(combos) ? combos : null;
}
const cardsSig = (deck) => [...deck.commanders.map((c) => `${c.name}*`), ...deck.cards.map((c) => `${c.name}${c.qty}`)].sort().join('|');

// Dati delle combo per mazzo (brData), creati la prima volta dalle combo salvate. Quelle salvate prima della v40
// (senza "come funziona" né "ti manca una carta", v != 2) si tengono finché non arrivano le nuove.
function comboData(deck) {
  let d = brData.get(deck.id);
  if (!d) {
    d = { combos: null, almost: null, src: null, at: 0, csig: null, loading: null, tried: null, failed: false, sig: null, speed: null };
    const saved = store.getSpellbook(deck.id);
    if (saved) Object.assign(d, { combos: saved.list, almost: saved.almost || null, src: 'sb', at: saved.v === 3 ? saved.t : 0, csig: saved.sig });
    brData.set(deck.id, d);
  }
  return d;
}
// Chiede le combo a Spellbook se le carte sono cambiate o sono vecchie (una volta per elenco di carte). Usata da
// Controlli (bracket) e dalla sezione Combo del Mazzo; due chiamate insieme aspettano la stessa richiesta.
function loadCombos(deck) {
  const d = comboData(deck);
  if (d.loading) return d.loading;
  const now = store.getDeck(deck.id) || deck;
  const sig = cardsSig(now);
  const old = d.src !== 'sb' || d.csig !== sig || Date.now() - d.at > CONFIG.SPELLBOOK_CACHE_DAYS * 864e5;
  if (!old || d.tried === sig) return Promise.resolve(false);
  d.tried = sig;
  d.loading = (async () => {
    try {
      const { list, almost } = await api.spellbookCombos(now);
      Object.assign(d, { combos: list, almost, src: 'sb', at: Date.now(), csig: sig, failed: false });
      store.setSpellbook(deck.id, { sig, list, almost, v: 3 });
    } catch {
      d.failed = true;
      // Niente di salvato: le combo di EDHREC. Con combo salvate si tengono quelle (deckCombos toglie le carte uscite).
      if (!Array.isArray(d.combos)) {
        const key = `combos:${api.edhrecSlug(cmdNames(now))}`;
        let list = store.getEdhrec(key);
        if (!list) {
          try { list = await api.edhrecCombos(cmdNames(now)); store.setEdhrec(key, list); } catch { list = 'err'; }
        }
        Object.assign(d, { combos: list, src: list === 'err' ? null : 'edh' });
      }
    }
    d.loading = null;
    d.sig = null; // combo nuove: si rifà la simulazione
    return true;
  })();
  return d.loading;
}

async function loadBracket(el, deck) {
  const d = comboData(deck);
  await loadCombos(deck); // se un'altra scheda l'ha già chiesta, si aspetta la stessa richiesta
  const now = store.getDeck(deck.id) || deck;
  const sig = cardsSig(now);
  if (d.combos === null || d.sig === sig) return;
  d.sig = sig;
  // La simulazione dura poco (circa 100 ms): parte dopo il disegno, per non bloccare l'apertura della scheda.
  await new Promise((r) => setTimeout(r, 30));
  const combos = Array.isArray(d.combos) ? deckCombos(now, d.combos) : [];
  d.speed = simulate({ deck: now, combos, games: CONFIG.BRACKET_GAMES });
  // v61: all'apertura la scheda si disegna due volte; se quella di partenza non è più a schermo si ridisegna quella
  // di adesso (prima restava su "Cerco le combo…" finché non si cambiava scheda).
  const tab = el.isConnected ? el : $('#tab');
  if (tab?.querySelector('.kchecks') && shownDeck === deck.id) renderChecks(tab, store.getDeck(deck.id) || now);
}

function bracketHtml(deck, r, d) {
  const B = BRACKETS;
  const saved = store.getSpellbook(deck.id);
  const loading = (!d || d.combos === null) && !saved && !store.getEdhrec(`combos:${api.edhrecSlug(cmdNames(deck))}`);
  const err = d?.combos === 'err';
  const src = d?.src || (saved ? 'sb' : 'edh');
  const srcName = src === 'sb' ? 'Spellbook' : 'EDHREC';
  const [T, P] = CONFIG.BRACKET_FAST;
  const pct = (x) => Math.round(x * 100);
  const isApp = (n) => n === r.app || (r.app <= 2 && n <= 2);
  // Sotto (o sopra) le 100 carte il bracket è provvisorio: può cambiare mentre si completa il mazzo.
  const total = deckCount(deck);
  const prov = total !== CONFIG.DECK_SIZE;
  const cell = (n) => `<div class="bcell ${isApp(n) ? 'app' : ''} ${prov ? 'prov' : ''}">${isApp(n) && (n === r.app || n === 1) ? `<span class="bt">App</span>` : ''}<span class="bn">${n}</span><span class="bl">${B[n].name}</span></div>`;

  // Perché l'app dice quel bracket.
  const why = [];
  // Solo il motivo, senza parlare dei bracket più bassi (scelta di Rabbit, v43).
  if (r.mins.mld === 5) why.push(`<b>${esc(r.mld.map((c) => frontFace(c.name)).join(', '))}</b> ${r.mld.length === 1 ? 'è' : 'sono'} distruzione di terre di massa`);
  if (r.mins.gc === 5) why.push(`<b>${r.gc.length} Game Changer</b>, di cui ${r.fast} di mana veloce`);
  if (r.mins.gc === 4 && r.app === 4) why.push(`<b>${r.gc.length} Game Changer</b>${r.fast ? `, di cui ${r.fast} di mana veloce` : ''}`);
  if (r.mins.two === 4 && r.app === 4) why.push(`<b>${r.two.length === 1 ? 'una combo' : `${r.two.length} combo`} da 2 carte</b>`);
  if (r.mins.extra === 4 && r.app === 4) why.push(`<b>${r.extra.length} carte con turni extra</b>`);
  // Già 4 o più per le regole: la velocità non cambia il bracket, si confronta coi mazzi bracket 4.
  const rulesB = Math.max(r.mins.gc, r.mins.extra, r.mins.mld, r.mins.two);
  const vs4 = rulesB >= 4;
  const speedWhy = r.mins.speed === 4 && !vs4 ? `${why.length ? 'Anche per la velocità' : 'Per la velocità'}: combo pronta entro il turno ${T} nel <b>${pct(r.speed.comboBy[T])}%</b> delle partite (dal ${pct(P)}% in su è bracket 4).` : '';
  const verdict = `<div class="bverd"><div class="bv1">Secondo l'app: <b>${r.appLabel} · ${r.app <= 2 ? 'Exhibition o Battlecruiser' : B[r.app].name}</b>${prov ? '<span class="bprov">provvisorio</span>' : ''}</div>
    ${prov ? `<div class="bv2 bvp">${total < CONFIG.DECK_SIZE ? (CONFIG.DECK_SIZE - total === 1 ? 'Manca 1 carta' : `Mancano ${CONFIG.DECK_SIZE - total} carte`) : `${total - CONFIG.DECK_SIZE} carte di troppo`}: il bracket può cambiare mentre completi il mazzo.</div>` : ''}
    ${why.length || speedWhy ? `<div class="bv2">${why.length ? `Per le regole: ${why.join('; ')}.` : ''} ${speedWhy}</div>` : ''}
    <div class="bv2">${r.app <= 2 ? 'Nessun Game Changer, combo da 2 carte o distruzione di terre: 1 o 2 dipende dallo spirito del mazzo' : B[r.app].it}.${loading ? ' Cerco le combo su Commander Spellbook…' : err ? ' Spellbook ed EDHREC non rispondono: senza combo e velocità.' : ''}</div></div>`;
  const down = loading || err ? '' : bracketDownHtml(deck, r, rulesB);
  // Criteri: neutro con la pillola quello che decide il bracket del mazzo, spunta gli altri.
  // v43: nessun riferimento ai bracket più bassi (scelta di Rabbit): un criterio sotto il bracket del mazzo
  // è solo un conteggio con la spunta.
  const decides = (k) => r.mins[k] > 1 && r.mins[k] === r.app;
  const st = (k) => (decides(k) ? 'info' : 'ok');
  const ic = (s) => (s === 'ok' ? CK.ok : s === 'err' ? CK.err : CK.info);
  const pill = (k) => (decides(k) ? `<span class="bmin">Bracket ${r.mins[k]}</span>` : '');
  const head = (k, title, detail, tog = false) => `<div class="krule ${st(k)} ${tog ? 'tog' : ''} ${brOpen.has(k) ? 'open' : ''}" ${tog ? `data-tog="${k}"` : ''}><span class="kic">${ic(st(k))}</span>
    <div class="ktx"><b>${title}</b><span>${detail}</span></div>${pill(k)}${tog ? `<span class="bchev">${ICON.chev}</span>` : ''}</div>`;
  const kind = (c) => (deck.commanders.includes(c) ? 'cmd' : 'card');
  const rows = (key, list, sub) => (list.length ? `<div class="kcards" data-rule="${key}">${list.map((c) => checkRow(c, kind(c), sub?.(c))).join('')}</div>` : '');
  const byFront = (n) => deck.commanders.find((c) => front(c.name) === n) || deck.cards.find((c) => front(c.name) === n);
  const combo = (c) => `<button class="bcombo ${isTwoCard(c) ? 'two' : ''}" data-combo="${esc(c.cards.join('|'))}"><span class="pcs">${c.cards.map((n, i) => pieceDot(c, i, byFront(n)?.art || '')).join('')}${genDots(c)}</span>
    <span class="ctx"><b>${c.cards.map((n, i) => pieceName(c, i, esc(n))).join(' + ')}${genNames(c)}</b><span>${esc(comboText(c.results))}</span>${libNote(c)}</span></button>`;
  const comboWait = loading ? 'cerco le combo su Commander Spellbook…' : err ? 'Spellbook ed EDHREC non rispondono' : null;
  const sec = (k, list) => `<div class="bsec ${brOpen.has(k) ? 'open' : ''}" data-sec="${k}"><div class="bcombos">${list.map(combo).join('')}</div></div>`;
  const crits = [
    { k: 'mld', html: head('mld', 'Distruzione di terre', r.mld.length ? r.mld.length === 1 ? 'una carta' : `${r.mld.length} carte` : 'nessuna carta') + rows('mld', r.mld) },
    { k: 'two', html: head('two', 'Combo da 2 carte', comboWait || (r.two.length ? (r.two.length === 1 ? 'una combo' : `${r.two.length} combo`) : 'nessuna'), r.two.length > 0)
      + (r.two.length ? sec('two', r.two) : '') },
    { k: 'gc', html: head('gc', 'Game Changer', `${r.gc.length ? `${r.gc.length}${r.fast ? `, di cui ${r.fast} di mana veloce` : ''}` : 'nessuno'}`)
      + rows('gc', [...r.gc].sort((a, b) => GC_CATS[a.cat].localeCompare(GC_CATS[b.cat])).map((x) => x.card), (c) => GC_CATS[gameChanger(c)]) },
    { k: 'extra', html: head('extra', 'Turni extra', r.extra.length > 1 ? `${r.extra.length} carte` : r.extra.length ? 'una carta' : 'nessuna carta') + rows('extra', r.extra) },
  ];
  const ord = { err: 0, info: 1, ok: 2 };
  crits.sort((a, b) => ord[st(a.k)] - ord[st(b.k)]);
  const more = `<div class="krule info ${r.more.length ? 'tog' : ''} ${brOpen.has('more') ? 'open' : ''}" ${r.more.length ? 'data-tog="more"' : ''}><span class="kic">${CK.info}</span><div class="ktx"><b>Combo da 3 o più carte</b>
    <span>${comboWait || (r.more.length ? `${r.more.length} nel mazzo · solo informazione, non cambiano il bracket` : 'nessuna')}</span></div>${r.more.length ? `<span class="bchev">${ICON.chev}</span>` : ''}</div>
    ${r.more.length ? sec('more', r.more) : ''}`;

  // Velocità: barre della quota di partite con una combo pronta entro ogni turno.
  let speed = '';
  const sp = r.speed;
  const sps = st('speed');
  const spHead = (detail) => `<div class="krule ${sps === 'ok' ? 'info' : sps}"><span class="kic">${sps === 'err' ? CK.err : CK.info}</span><div class="ktx"><b>Velocità stimata</b><span>${detail}</span></div>${vs4 ? '' : pill('speed')}</div>`;
  const cmdT = sp?.cmdTurn ? `Comandante in campo in media al <b>turno ${Math.round(sp.cmdTurn)}</b>.` : '';
  if (err) speed = spHead('servono le combo, ma Spellbook ed EDHREC non rispondono') + (cmdT ? `<div class="bspeed"><div class="bnote">${cmdT}</div></div>` : '');
  else if (!sp) speed = spHead('calcolo…');
  else if (!r.two.length && !r.more.length) speed = spHead(`nessuna combo nota a ${srcName} con queste carte`) + (cmdT ? `<div class="bspeed"><div class="bnote">${cmdT}</div></div>` : '');
  else {
    const by = sp.comboBy.slice(1);
    const max = Math.max(...by, P * 2);
    const t = pct(sp.comboBy[T]);
    const A = CONFIG.BRACKET_SPEED_AVG;
    // Mazzo già 4 o 5 per le regole: confronto solo coi mazzi del suo bracket (v43, niente bracket più bassi).
    // "In linea" fino a metà strada dalla media del bracket vicino (sopra il 5: stessa distanza che sotto).
    const nb = Math.min(rulesB, 5);
    const line = vs4 ? A[nb] : P;
    const cmp = speedCmp(t, nb);
    const verdictSpeed = vs4
      ? `: <b>${cmp}</b> (media ${pct(A[nb])}%).`
      : t >= pct(P) ? `: dal ${pct(P)}% in su, <b>da bracket 4</b>.` : `: sotto il ${pct(P)}%, non alza il bracket.`;
    speed = spHead(`combo pronta entro il turno indicato, su ${CONFIG.BRACKET_GAMES} partite in solitario`)
      + `<div class="bspeed"><div class="bchart">${by.map((x, i) => `<i class="${i === T - 1 ? 'hl' : ''}" style="--h:${(x / max) * 100}%"></i>`).join('')}
        <span class="thr" style="--t:${(line / max) * 100}%"><span>${vs4 ? `media B${nb} · ${pct(line)}%` : `${pct(P)}%`}</span></span></div>
        <div class="bturns">${by.map((_, i) => `<span class="${i === T - 1 ? 'hl' : ''}">T${i + 1}</span>`).join('')}</div>
        <div class="bnote">Entro il turno ${T} nel <b>${t}%</b> delle partite${verdictSpeed}<br>
        ${cmdT} Senza interazione degli avversari: stima un po' ottimista.</div></div>`;
  }

  // Da dove vengono le combo e quando sono state controllate.
  const at = d?.at || saved?.t;
  const srcNote = loading || err ? '' : src === 'sb'
    ? `<div class="bsrc">Combo da Commander Spellbook · controllate ${timeAgo(at)}${d?.loading ? ' · aggiorno…' : d?.failed ? ' · ora non risponde' : ''}</div>`
    : `<div class="bsrc">Spellbook non risponde: combo più giocate col comandante secondo EDHREC.</div>`;
  return `<div class="spanel kbr">
    <div class="sp-h"><span class="st">Bracket</span><span class="r">regole Wizards, salvo accordi al tavolo</span></div>
    <div class="bscale">${[1, 2, 3, 4, 5].map(cell).join('')}</div>
    ${verdict}
    ${down}
    <div class="krules">${crits.map((x) => x.html).join('')}${more}${speed}</div>
    ${srcNote}
  </div>`;
}

// "Per scendere al bracket N" (v61, dal bozzetto in bozzetti/via-completa/, variante A scelta da Rabbit): solo quando
// il mazzo è 4 o 5 per le regole (se decide la velocità non c'è una carta precisa da togliere). Carte da bracketOut
// (come faceva Completa su misura): il pezzo che sta in più combo da 2 carte, poi distruzione di terre, Game Changer e
// mana veloce oltre il limite (restano i più giocati secondo la pagina EDHREC in cache). Solo un consiglio: le carte
// si tolgono con lo swipe.
function bracketDownHtml(deck, r, rulesB) {
  if (rulesB < 4 || r.app !== rulesB) return '';
  const to = r.app - 1;
  const page = store.getEdhrec(api.edhrecSlug(cmdNames(deck)));
  const idx = page ? pageIndex(page) : null;
  const pctOf = (c) => (idx && lookup(idx, c.name)?.inclusion) || 0;
  const { out } = bracketOut(deck, to, combosNow(deck), pctOf);
  if (!out.length) return '';
  const short = (n) => frontFace(n).split(',')[0]; // checkRow fa già esc
  const sub = (o) => (o.with
    ? `${o.with.length === 1 ? '1 combo' : `${o.with.length} combo`} da 2 carte: con ${o.with.map((w) => w.map(short).join(' + ')).join(', ')}`
    : o.why === 'distruzione di terre' ? 'Distruzione di terre di massa' : o.why.replace(/^./, (x) => x.toUpperCase()));
  const L = BRACKET_LIMITS[to];
  const why = [];
  if (out.some((o) => o.with)) why.push('spariscono tutte le combo da 2 carte');
  if (out.some((o) => o.why === 'distruzione di terre')) why.push('la distruzione di terre di massa è ammessa solo nel bracket 5');
  if (out.some((o) => /Game Changer|mana veloce/.test(o.why))) why.push(`restano i ${L.gc} Game Changer più giocati, ${L.fast ? `al massimo ${L.fast} di mana veloce` : 'nessuno di mana veloce'}`);
  const n = out.length;
  return `<div class="kdown">
    <div class="krule info"><span class="kic">${CK.down}</span><div class="ktx"><b>Per scendere al bracket ${to}</b>
      <span>togli ${n === 1 ? '1 carta' : `${n} carte`}: ${why.join('; ')}</span></div></div>
    <div class="kcards" data-rule="down">${out.map((o) => checkRow(o.card, 'card', sub(o))).join('')}</div>
    <div class="kdnote">Solo un consiglio: ${n === 1 ? 'toglila' : 'togli una carta alla volta'} con lo swipe a sinistra.</div>
  </div>`;
}

function renderChecks(el, deck) {
  const { rules, tips, low } = checkReport(deck, catsOf);
  const errs = rules.filter((r) => !r.ok);
  const okN = rules.length - errs.length;
  const nTips = tips.length + (low.length ? 1 : 0);
  const tipTxt = nTips ? ` · <b>${nTips}</b> ${nTips === 1 ? 'consiglio' : 'consigli'}` : '';
  // Bracket: solo con un comandante. Combo e velocità arrivano dopo (loadBracket ridisegna).
  const hasBr = deck.commanders.length > 0;
  const bd = brData.get(deck.id);
  const br = hasBr ? bracketNow(deck) : null;
  const nBad = errs.length;
  const brTxt = br ? ` · <b>bracket ${br.appLabel}</b>${deckCount(deck) !== CONFIG.DECK_SIZE ? ' provvisorio' : ''}` : '';
  const hero = nBad
    ? `<div class="spanel khero bad"><span class="kbig">${CK.alert}</span><div><div class="kt">${nBad === 1 ? 'Un problema' : `${nBad} problemi`} da sistemare</div>
        <div class="ks"><b>${okN}</b> ${okN === 1 ? 'regola rispettata' : 'regole rispettate'}${brTxt}${tipTxt}</div></div></div>`
    : `<div class="spanel khero"><span class="kbig">${CK.shield}</span><div><div class="kt">Pronto da giocare</div>
        <div class="ks">Tutte le <b>${rules.length}</b> regole rispettate${brTxt}${tipTxt}</div></div></div>`;
  const FIX = {
    ideas: [ICON.fwd, 'Vedi i consigli', true], // icona dopo la scritta
    offMaybe: [ICON.bookmark, (r) => (r.cards.length === 1 ? 'Sposta in Forse' : 'Sposta tutte in Forse')],
  };
  const rule = (r) => {
    const f = r.fix && FIX[r.fix];
    return `<div class="krule ${r.ok ? 'ok' : 'err'}"><span class="kic">${r.ok ? CK.ok : CK.err}</span>
        <div class="ktx"><b>${esc(r.title)}</b><span>${esc(r.detail)}</span></div></div>
      ${r.cards?.length ? `<div class="kcards" data-rule="${r.key}">${r.cards.map((x) => checkRow(x.card, x.kind)).join('')}</div>` : ''}
      ${f ? `<div class="kfixes"><button class="kfix" data-fix="${r.fix}">${f[2] ? '' : f[0]}<span>${typeof f[1] === 'function' ? f[1](r) : f[1]}</span>${f[2] ? f[0] : ''}</button></div>` : ''}`;
  };
  const tip = (t) => `<div class="krule warn"><span class="kic">${CK.warn}</span><div class="ktx"><b>${esc(t.title)}</b><span>${esc(t.detail)}</span></div></div>`;
  el.innerHTML = `<div class="kchecks">${hero}
    ${br ? bracketHtml(deck, br, bd) : ''}
    <div class="spanel">
      <div class="sp-h"><span class="st">Regole del formato</span><span class="r"><b>${okN} su ${rules.length}</b> rispettate</span></div>
      <div class="krules">${rules.map(rule).join('')}</div>
    </div>
    ${nTips ? `<div class="spanel">
      <div class="sp-h"><span class="st">Consigli</span><span class="r">non obbligatori</span></div>
      ${tips.length ? `<div class="krules">${tips.map(tip).join('')}</div>` : ''}
      ${low.length ? `<button class="fmore"><span>Da rinforzare: <b>${esc(low.join(', '))}</b></span>${ICON.fwd}</button>` : ''}
    </div>` : ''}
  </div>`;

  // Scheda della carta toccata, con lo swipe tra le carte dello stesso problema.
  const get = (n) => deck.commanders.find((c) => c.name === n) || deck.cards.find((c) => c.name === n);
  const openFromRow = (b, page) => {
    const names = [...b.closest('.kcards').querySelectorAll('.crow')].map((x) => x.dataset.name);
    const card = get(b.dataset.name);
    if (card) openCard(card, { deck, page, nav: { items: names, i: Math.max(0, names.indexOf(b.dataset.name)), get } });
  };
  el.onclick = (e) => {
    const tog = e.target.closest('[data-tog]');
    if (tog) {
      // Sezioni delle combo: chiuse all'inizio, si aprono toccando il titolo.
      const k = tog.dataset.tog;
      if (brOpen.has(k)) brOpen.delete(k); else brOpen.add(k);
      el.querySelector(`[data-sec="${k}"]`)?.classList.toggle('open', brOpen.has(k));
      tog.classList.toggle('open', brOpen.has(k));
      return;
    }
    const cb = e.target.closest('[data-combo]');
    if (cb) {
      // Scheda del primo pezzo, con lo swipe tra i pezzi della combo.
      const names = cb.dataset.combo.split('|');
      const getF = (n) => deck.commanders.find((c) => front(c.name) === n) || deck.cards.find((c) => front(c.name) === n) || null;
      if (getF(names[0])) openCard(getF(names[0]), { deck, nav: { items: names, i: 0, get: getF } });
      return;
    }
    const act = e.target.closest('[data-act]');
    if (act) {
      const row = act.closest('.rwrap').querySelector('[data-name]');
      quickAction(deck, row.dataset.kind, row.dataset.name, act.dataset.act);
      return;
    }
    const fix = e.target.closest('[data-fix]')?.dataset.fix;
    if (fix === 'ideas') { nextIdeasView = 'smart'; location.hash = `#/deck/${deck.id}/ideas`; return; }
    if (fix === 'offMaybe') {
      // Tutte le carte fuori identità in Forse, con Annulla.
      const names = [...el.querySelectorAll('[data-rule="identity"] .crow')].map((x) => x.dataset.name);
      const snap = JSON.stringify({ cards: deck.cards, maybe: deck.maybe });
      names.forEach((n) => {
        const c = deck.cards.find((x) => x.name === n);
        if (!c) return;
        deck.cards = deck.cards.filter((x) => x.name !== n);
        if (!deck.maybe.some((x) => x.name === n)) deck.maybe.push({ ...c, qty: 1 });
      });
      store.touch(deck);
      toast(names.length === 1 ? `In forse: ${frontFace(names[0])}` : `${names.length} carte in Forse`, { label: 'Annulla', fn: () => {
        const old = JSON.parse(snap);
        deck.cards = old.cards;
        deck.maybe = old.maybe;
        store.touch(deck);
        if (location.hash.includes(deck.id)) refreshDeck(deck);
      } });
      refreshDeck(deck);
      return;
    }
    if (e.target.closest('.fmore')) { nextIdeasView = 'smart'; location.hash = `#/deck/${deck.id}/ideas`; return; }
    const b = e.target.closest('.crow');
    if (b) openFromRow(b);
  };
  // Ridisegnando nella stessa scheda (es. dopo una modifica dalla scheda carta) i gesti restano quelli di prima.
  if (!el.dataset.gest) { el.dataset.gest = '1'; listGestures(el, deck, openFromRow); }
  if (hasBr) loadBracket(el, deck);
}

// ---------- avvio ----------
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // Quando arriva una versione nuova dell'app, ricarico una volta per usarla subito.
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController && !reloaded) { reloaded = true; location.reload(); }
  });
  navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
}
route();

// Esposto solo per i test automatici.
window.__cb = { store, openCard, setCommander, addCard };
