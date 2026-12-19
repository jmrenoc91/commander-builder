// Regole Commander e statistiche del mazzo. Solo funzioni pure, senza DOM né rete.
import { CONFIG } from './config.js';

export const COLORS = ['W', 'U', 'B', 'R', 'G'];
export const COLOR_NAMES = { W: 'Bianco', U: 'Blu', B: 'Nero', R: 'Rosso', G: 'Verde', C: 'Incolore' };

// Ordine di priorità: una "Artifact Creature" conta come creatura, una "Artifact Land" come terra.
export const TYPE_ORDER = ['Land', 'Creature', 'Planeswalker', 'Battle', 'Artifact', 'Enchantment', 'Instant', 'Sorcery'];
export const TYPE_NAMES = {
  Land: 'Terre', Creature: 'Creature', Planeswalker: 'Planeswalker', Battle: 'Battaglie',
  Artifact: 'Artefatti', Enchantment: 'Incantesimi', Instant: 'Istantanei', Sorcery: 'Stregonerie', Other: 'Altro',
};

const frontType = (card) => (card.type_line || '').split(' // ')[0];

export function mainType(card) {
  const t = frontType(card);
  return TYPE_ORDER.find((k) => t.includes(k)) || 'Other';
}

export const isLand = (card) => mainType(card) === 'Land';
export const isBasic = (card) => /\bBasic\b/.test(frontType(card)) && frontType(card).includes('Land');

const WORD_NUM = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

// Copie consentite: 1, oppure illimitate (base, Relentless Rats...), oppure "up to seven" ecc.
export function maxCopies(card) {
  if (isBasic(card)) return Infinity;
  const text = card.oracle_text || '';
  if (/A deck can have any number of cards named/i.test(text)) return Infinity;
  const m = text.match(/A deck can have up to (\w+) cards named/i);
  if (m) return WORD_NUM[m[1].toLowerCase()] || parseInt(m[1], 10) || 1;
  return 1;
}

export function canBeCommander(card) {
  const t = frontType(card);
  if (t.includes('Legendary') && t.includes('Creature')) return true;
  if (/can be your commander/i.test(card.oracle_text || '')) return true;
  // v39: anche Veicoli e Astronavi leggendari con forza e costituzione (regola Commander attuale, come is:commander
  // di Scryfall). Le carte salvate prima della v23 non hanno pt: si considerano valide.
  if (t.includes('Legendary') && /\b(Vehicle|Spacecraft)\b/.test(t) && (card.pt === undefined || card.pt)) return true;
  // Grist e simili: creatura in tutte le zone tranne il campo di battaglia.
  if (t.includes('Legendary') && /isn't on the battlefield, it's a [^.]*\bcreature\b/i.test(card.oracle_text || '')) return true;
  return false;
}

const isBackground = (card) => frontType(card).includes('Background');

function partnerInfo(card) {
  const text = card.oracle_text || '';
  return {
    plain: /(^|\n)Partner(\s*\(|\s*$|\n)/.test(text),
    withName: (text.match(/(?:^|\n)Partner with ([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1] || null,
    group: (text.match(/(?:^|\n)Partner—([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1] || null,
    friends: /(^|\n)Friends forever/.test(text),
    chooseBackground: /(^|\n)Choose a Background/.test(text),
    doctorsCompanion: /(^|\n)Doctor's companion/.test(text),
    isDoctor: /Time Lord Doctor/.test(frontType(card)),
  };
}

// Che secondo comandante può avere (v59, coppie dalla ricerca del Nuovo mazzo su misura): null se nessuno.
// I Background non ne hanno: si arriva a loro dal comandante con "Choose a Background".
export function partnerKind(card) {
  if (isBackground(card)) return null;
  const p = partnerInfo(card);
  if (p.withName) return { kind: 'with', label: `Partner with ${p.withName}`, name: p.withName };
  if (p.plain) return { kind: 'partner', label: 'Partner' };
  if (p.group) return { kind: 'group', label: `Partner—${p.group}`, name: p.group };
  if (p.friends) return { kind: 'friends', label: 'Friends forever' };
  if (p.chooseBackground) return { kind: 'background', label: 'Background' };
  if (p.doctorsCompanion) return { kind: 'companion', label: "Doctor's companion" };
  if (p.isDoctor) return { kind: 'doctor', label: 'Dottore' };
  return null;
}

// Due comandanti insieme: partner, "partner with", friends forever, background, companion del Dottore.
export function pairAllowed(a, b) {
  const pa = partnerInfo(a);
  const pb = partnerInfo(b);
  if (pa.plain && pb.plain) return true;
  if (pa.withName && pa.withName === b.name && pb.withName === a.name) return true;
  if (pa.group && pa.group === pb.group) return true;
  if (pa.friends && pb.friends) return true;
  if (pa.chooseBackground && isBackground(b) && canBeCommander(a)) return true;
  if (pb.chooseBackground && isBackground(a) && canBeCommander(b)) return true;
  if (pa.doctorsCompanion && pb.isDoctor) return true;
  if (pb.doctorsCompanion && pa.isDoctor) return true;
  return false;
}

export function deckIdentity(deck) {
  const set = new Set();
  deck.commanders.forEach((c) => (c.color_identity || []).forEach((x) => set.add(x)));
  return COLORS.filter((c) => set.has(c));
}

export const deckCount = (deck) => deck.commanders.length + deck.cards.reduce((n, c) => n + c.qty, 0);

const LEGAL_LABEL = { banned: 'bandita', not_legal: 'non legale', restricted: 'ristretta' };

// Restituisce una lista di controlli: { level: 'ok' | 'warn' | 'error', msg, cards? }
export function validate(deck) {
  const out = [];
  const cmd = deck.commanders;

  if (cmd.length === 0) {
    out.push({ level: 'error', msg: 'Nessun comandante scelto.' });
  } else {
    cmd.forEach((c) => {
      if (!canBeCommander(c) && !(cmd.length === 2 && isBackground(c))) {
        out.push({ level: 'error', msg: `${c.name} non può essere un comandante.`, cards: [c.name] });
      }
    });
    if (cmd.length === 2 && !pairAllowed(cmd[0], cmd[1])) {
      out.push({ level: 'error', msg: `${cmd[0].name} e ${cmd[1].name} non possono stare insieme (servono Partner, Background o simili).` });
    }
    if (cmd.length > 2) out.push({ level: 'error', msg: 'Al massimo due comandanti.' });
  }

  const total = deckCount(deck);
  if (total === CONFIG.DECK_SIZE) out.push({ level: 'ok', msg: `${total} carte, comandante incluso.` });
  else {
    const diff = total - CONFIG.DECK_SIZE;
    out.push({ level: 'error', msg: `${total} carte su ${CONFIG.DECK_SIZE}: ${diff > 0 ? `${diff} di troppo` : `ne mancano ${-diff}`}.` });
  }

  if (cmd.length) {
    const id = new Set(deckIdentity(deck));
    const off = deck.cards.filter((c) => (c.color_identity || []).some((x) => !id.has(x)));
    if (off.length) out.push({ level: 'error', msg: `${off.length} ${off.length === 1 ? 'carta' : 'carte'} fuori dall'identità di colore del comandante.`, cards: off.map((c) => c.name) });
    else out.push({ level: 'ok', msg: 'Tutte le carte rispettano l\'identità di colore.' });
  }

  const illegal = [...cmd, ...deck.cards].filter((c) => c.legal !== 'legal');
  if (illegal.length) {
    out.push({
      level: 'error',
      msg: `${illegal.length} ${illegal.length === 1 ? 'carta non legale' : 'carte non legali'} in Commander.`,
      cards: illegal.map((c) => `${c.name} (${LEGAL_LABEL[c.legal] || c.legal})`),
    });
  } else out.push({ level: 'ok', msg: 'Nessuna carta bandita.' });

  // Singleton: conto per nome, comandanti compresi.
  const byName = new Map();
  [...cmd.map((c) => ({ ...c, qty: 1 })), ...deck.cards].forEach((c) => {
    const e = byName.get(c.name) || { card: c, qty: 0 };
    e.qty += c.qty;
    byName.set(c.name, e);
  });
  const dupes = [...byName.values()].filter((e) => e.qty > maxCopies(e.card));
  if (dupes.length) out.push({ level: 'error', msg: 'Copie multiple non consentite.', cards: dupes.map((e) => `${e.card.name} ×${e.qty}`) });
  else out.push({ level: 'ok', msg: 'Singleton rispettato.' });

  const s = stats(deck);
  manaBase(deck).filter((m) => m.short).forEach((m) => out.push({
    level: 'warn',
    msg: `${COLOR_NAMES[m.color]}: ${Math.round(m.pipShare * 100)}% dei simboli ma solo ${m.landSources} terre che lo producono.`,
  }));
  if (s.lands < 33 && total >= 90) out.push({ level: 'warn', msg: `Solo ${s.lands} terre: di solito se ne giocano 35-38.` });
  if (s.missingPrices) out.push({ level: 'warn', msg: `${s.missingPrices} ${s.missingPrices === 1 ? 'carta' : 'carte'} senza prezzo Cardmarket.` });

  return out;
}

// v33: scheda Controlli. Regole del formato una per voce (prima i problemi) e consigli non obbligatori.
// rules: { key, ok, title, detail, cards?: [{ card, kind: 'cmd' | 'card' }], fix?: 'ideas' | 'offMaybe' }
// tips: { title, detail }; low: funzioni sotto la fascia (etichette), per la riga "Da rinforzare".
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function checkReport(deck, catsOf) {
  const cmd = deck.commanders;
  const rules = [];
  const asCmd = (c) => ({ card: c, kind: 'cmd' });
  const asCard = (c) => ({ card: c, kind: 'card' });

  // Comandante
  const badCmd = cmd.filter((c) => !canBeCommander(c) && !(cmd.length === 2 && isBackground(c)));
  if (!cmd.length) rules.push({ key: 'cmd', ok: false, title: 'Nessun comandante', detail: 'sceglilo nella scheda Cerca' });
  else if (cmd.length > 2) rules.push({ key: 'cmd', ok: false, title: 'Comandanti', detail: 'al massimo due', cards: cmd.map(asCmd) });
  else if (badCmd.length) rules.push({ key: 'cmd', ok: false, title: 'Comandante', detail: badCmd.length === 1 ? 'questa carta non può essere un comandante' : 'queste carte non possono essere comandanti', cards: badCmd.map(asCmd) });
  else if (cmd.length === 2 && !pairAllowed(cmd[0], cmd[1])) rules.push({ key: 'cmd', ok: false, title: 'Comandanti', detail: 'non possono stare insieme (servono Partner, Background o simili)', cards: cmd.map(asCmd) });
  else rules.push({ key: 'cmd', ok: true, title: cmd.length === 2 ? 'Comandanti' : 'Comandante', detail: cmd.map((c) => c.name).join(' e ') });

  // 100 carte
  const total = deckCount(deck);
  const size = CONFIG.DECK_SIZE;
  if (total === size) rules.push({ key: 'count', ok: true, title: `${size} carte`, detail: 'comandante incluso' });
  else rules.push({ key: 'count', ok: false, title: `${total} carte su ${size}`,
    detail: total < size ? (size - total === 1 ? 'ne manca 1' : `ne mancano ${size - total}`) : `${total - size} di troppo`,
    fix: total < size && cmd.length ? 'ideas' : undefined });

  // Identità di colore
  if (cmd.length) {
    const id = new Set(deckIdentity(deck));
    const off = deck.cards.filter((c) => (c.color_identity || []).some((x) => !id.has(x)));
    const who = cmd.length === 1 ? cmd[0].name.split(',')[0] : 'dei comandanti';
    rules.push(off.length
      ? { key: 'identity', ok: false, title: 'Identità di colore', detail: `${plural(off.length, 'carta fuori', 'carte fuori')} dai colori ${cmd.length === 1 ? `di ${who}` : who}`, cards: off.map(asCard), fix: 'offMaybe' }
      : { key: 'identity', ok: true, title: 'Identità di colore', detail: 'tutte le carte nei colori del comandante' });
  }

  // Carte bandite
  const illegal = [...cmd.map(asCmd), ...deck.cards.map(asCard)].filter((x) => x.card.legal !== 'legal');
  rules.push(illegal.length
    ? { key: 'legal', ok: false, title: 'Carte non legali', detail: `${plural(illegal.length, 'carta bandita', 'carte bandite')} o non ammess${illegal.length === 1 ? 'a' : 'e'} in Commander`, cards: illegal }
    : { key: 'legal', ok: true, title: 'Nessuna carta bandita', detail: 'tutte legali in Commander' });

  // Singleton: conto per nome, comandanti compresi.
  const byName = new Map();
  [...cmd.map((c) => ({ ...c, qty: 1 })), ...deck.cards].forEach((c) => {
    const e = byName.get(c.name) || { card: c, qty: 0 };
    e.qty += c.qty;
    byName.set(c.name, e);
  });
  const dupes = [...byName.values()].filter((e) => e.qty > maxCopies(e.card))
    .map((e) => deck.cards.find((c) => c.name === e.card.name)).filter(Boolean);
  rules.push(dupes.length
    ? { key: 'single', ok: false, title: 'Singleton', detail: dupes.length === 1 ? 'una carta in più copie' : `${dupes.length} carte in più copie`, cards: dupes.map(asCard) }
    : { key: 'single', ok: true, title: 'Singleton', detail: 'una copia per carta, terre base a parte' });

  // Consigli
  const s = stats(deck);
  const tips = [];
  if (s.lands < CONFIG.LANDS_RANGE[0] - 2 && total >= 90) tips.push({ title: `Solo ${s.lands} terre`, detail: `di solito se ne giocano ${CONFIG.LANDS_RANGE.join('–')}` });
  manaBase(deck).filter((m) => m.short).forEach((m) => tips.push({
    title: `${COLOR_NAMES[m.color]}: poche terre`,
    detail: `${Math.round(m.pipShare * 100)}% dei simboli, ${plural(m.landSources, 'terra', 'terre')} che lo ${m.landSources === 1 ? 'produce' : 'producono'}`,
  }));
  if (s.missingPrices) tips.push({ title: `${plural(s.missingPrices, 'carta', 'carte')} senza prezzo`, detail: `Cardmarket non ${s.missingPrices === 1 ? 'la ha, non conta' : 'le ha, non contano'} nel valore` });
  const low = cmd.length && deck.cards.length ? deckState(deck, catsOf).filter((x) => x.st === 'low' && x.key !== 'land').map((x) => x.label) : [];

  // Prima i problemi, poi le regole rispettate (ognuna nel suo ordine).
  return { rules: [...rules.filter((r) => !r.ok), ...rules.filter((r) => r.ok)], tips, low };
}

// Conta i simboli di mana colorati nel costo: {W/U} vale per entrambi, {2/W} e {W/P} per W.
export function pips(manaCost) {
  const res = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  (manaCost || '').match(/\{[^}]+\}/g)?.forEach((tok) => {
    tok.slice(1, -1).split('/').forEach((p) => { if (p in res) res[p] += 1; });
  });
  return res;
}

export const cardPrice = (c) => parseFloat((c.foil ? c.eur_foil || c.eur : c.eur) || '0') || 0;

export function stats(deck) {
  const all = deck.cards;
  const curve = Array(8).fill(0); // 0..6, 7+
  const types = {};
  const colorPips = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  let lands = 0;
  let spells = 0;
  let mvSum = 0;
  let value = 0;
  let missingPrices = 0;

  [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...all].forEach((c) => {
    const p = cardPrice(c);
    if (!p && !isBasic(c)) missingPrices += 1;
    value += p * c.qty;
  });

  all.forEach((c) => {
    const t = mainType(c);
    types[t] = (types[t] || 0) + c.qty;
    if (t === 'Land') { lands += c.qty; return; }
    spells += c.qty;
    mvSum += c.cmc * c.qty;
    curve[Math.min(7, Math.floor(c.cmc))] += c.qty;
    const p = pips(c.mana_cost);
    Object.keys(p).forEach((k) => (colorPips[k] += p[k] * c.qty));
  });

  const expensive = [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...all]
    .map((c) => ({ name: c.name, price: cardPrice(c), qty: c.qty }))
    .filter((c) => c.price > 0)
    .sort((a, b) => b.price - a.price)
    .slice(0, 10);

  return {
    curve, types, colorPips, lands, spells, value, missingPrices, expensive,
    avgMv: spells ? mvSum / spells : 0,
    total: deckCount(deck),
  };
}

// Terre base di ogni colore.
export const BASIC_OF = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };

// Terra che entra sempre tappata (v74): "enters tapped" senza condizioni ("unless…", "if you control…",
// "you may pay N life", "you may reveal") e le ricerche che mettono la terra tappata (Evolving Wilds).
// Le terre a due facce guardano la faccia davanti.
export function entersTapped(card) {
  const o = (card.oracle_text || '').split('\n—\n')[0];
  if (/onto the battlefield tapped/i.test(o) && /search your library/i.test(o) && !/\buntap/i.test(o)) return true;
  if (!/enters( the battlefield)? tapped/i.test(o)) return false;
  return !/unless|you may (pay \d+ life|reveal)|if you (don't|do not|control)/i.test(o);
}

// Colori che una terra cerca nel grimorio (fetch land, v56): Polluted Delta → U, B; Evolving Wilds, Fabled Passage
// ("basic land card") → tutti i colori dell'identità. Non conta come ramp: serve solo per le fonti di colore.
export function fetchColors(card, ids) {
  if (!isLand(card)) return [];
  const m = (card.oracle_text || '').match(/search your library for ([^.]*)/i);
  if (!m) return [];
  const got = ids.filter((k) => new RegExp(`\\b${BASIC_OF[k]}\\b`).test(m[1]));
  return got.length ? got : /\bland card/i.test(m[1]) ? [...ids] : [];
}

// Colori dell'identità che una carta dà: mana prodotto + (per le terre) colori cercati.
// fetched = colori che arrivano solo cercando (per l'etichetta "N fetch").
export function sourceColors(card, ids) {
  const made = (card.produced_mana || []).filter((k) => ids.includes(k));
  const fetched = fetchColors(card, ids).filter((k) => !made.includes(k));
  return { colors: [...made, ...fetched], fetched };
}

// Base di mana: per ogni colore dell'identità, quota di simboli nei costi contro terre che lo producono.
// Dalla v56 le fetch land contano come fonti dei colori che cercano (landFetch = quante sono fetch).
// short = le terre coprono il colore molto meno di quanto lo chiedono i costi.
export function manaBase(deck) {
  const ids = deckIdentity(deck);
  const s = stats(deck);
  const totalPips = ids.reduce((n, c) => n + s.colorPips[c], 0);
  const known = deck.cards.filter(isLand).every((c) => Array.isArray(c.produced_mana));
  const src = Object.fromEntries(ids.map((k) => [k, { land: 0, fetch: 0, other: 0 }]));
  deck.cards.forEach((c) => {
    const { colors, fetched } = sourceColors(c, ids);
    colors.forEach((k) => {
      if (!isLand(c)) src[k].other += c.qty;
      else { src[k].land += c.qty; if (fetched.includes(k)) src[k].fetch += c.qty; }
    });
  });
  return ids.map((color) => {
    const pipShare = totalPips ? s.colorPips[color] / totalPips : 0;
    const landShare = s.lands ? src[color].land / s.lands : 0;
    return {
      color,
      pips: s.colorPips[color],
      pipShare,
      landSources: src[color].land,
      landFetch: src[color].fetch,
      landShare,
      otherSources: src[color].other,
      short: known && s.lands >= 20 && pipShare >= 0.15 && landShare < pipShare * 0.6,
    };
  });
}

// Terre base divise sui colori (v56, Nuovo mazzo su misura, bozzetto in bozzetti/base-mana/).
// Il numero di terre base resta quello del mazzo; si contano i simboli nei costi (comandante compreso) e le fonti
// delle terre non base (fetch comprese); ogni base va al colore con meno fonti rispetto ai simboli
// (simboli / (fonti + 1) più alto). Nessun minimo per colore (scelta di Rabbit). avail(colore) = c'è la carta della base.
// → { ids, pips, share, nonBasic, fetch, old, now, lands }  (old/now = terre base per colore prima e dopo)
export function splitBasics(deck, avail = () => true) {
  const ids = ['W', 'U', 'B', 'R', 'G'].filter((k) => deck.commanders.some((c) => (c.color_identity || []).includes(k)));
  const zero = () => Object.fromEntries(ids.map((k) => [k, 0]));
  const P = zero();
  [...deck.commanders.map((c) => ({ ...c, qty: 1 })), ...deck.cards].filter((c) => !isLand(c)).forEach((c) => {
    const x = pips(c.mana_cost);
    ids.forEach((k) => { P[k] += x[k] * (c.qty || 1); });
  });
  const S = zero();
  const F = zero();
  const old = zero();
  let n = 0;
  deck.cards.filter(isLand).forEach((c) => {
    const k = ids.find((x) => c.name === BASIC_OF[x]);
    if (k) { old[k] += c.qty; n += c.qty; return; }
    const { colors, fetched } = sourceColors(c, ids);
    colors.forEach((x) => { S[x] += c.qty; if (fetched.includes(x)) F[x] += c.qty; });
  });
  const now = zero();
  const ok = ids.filter((k) => P[k] > 0 && avail(k));
  if (!ok.length) return null;
  for (; n > 0; n--) {
    const k = ok.reduce((a, b) => (P[b] / (S[b] + now[b] + 1) > P[a] / (S[a] + now[a] + 1) ? b : a));
    now[k]++;
  }
  const tot = ids.reduce((t, k) => t + P[k], 0);
  return {
    ids, pips: P, share: Object.fromEntries(ids.map((k) => [k, tot ? P[k] / tot : 0])), nonBasic: S, fetch: F, old, now,
    lands: deck.cards.filter(isLand).reduce((t, c) => t + c.qty, 0),
  };
}

// Mano di prova: mazzo mescolato (comandanti esclusi), una voce per copia.
export function buildLibrary(deck, rnd = Math.random) {
  const lib = [];
  deck.cards.forEach((c) => { for (let i = 0; i < c.qty; i++) lib.push(c); });
  for (let i = lib.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [lib[i], lib[j]] = [lib[j], lib[i]];
  }
  return lib;
}

// Mulligan di Commander: il primo in multiplayer è gratis, poi una carta in fondo per ogni mulligan.
export const mulliganBottom = (mulligans) => Math.max(0, mulligans - 1);

// Conteggio per funzione. catsOf(carta) -> ['ramp', ...] oppure null se non ancora note.
// status: 'low' sotto il minimo consigliato, 'high' sopra il massimo, 'ok', 'none' senza obiettivo.
export function functionCounts(deck, catsOf, categories = CONFIG.CATEGORIES) {
  const res = categories.map((cat) => ({ ...cat, count: 0, cards: [] }));
  let unknown = 0;
  deck.cards.forEach((c) => {
    const cats = catsOf(c);
    if (cats == null) { unknown += 1; return; }
    res.forEach((r) => { if (cats.includes(r.key)) { r.count += c.qty; r.cards.push(c); } });
  });
  res.forEach((r) => {
    r.status = !r.range ? 'none' : r.count < r.range[0] ? 'low' : r.count > r.range[1] ? 'high' : 'ok';
  });
  return { categories: res, unknown };
}

// ---------- funzioni riconosciute dal testo (sul telefono, senza rete) ----------
const PERM = '(creature|artifact|enchantment|planeswalker|permanent|nonland permanent|noncreature permanent|battle|land|nonbasic land|nonland|attacking creature|blocking creature|tapped creature|creature or planeswalker|artifact or enchantment|creature or vehicle)';
const RE = {
  manaAbility: /\badd (\{|one mana|two mana|three mana|x mana|mana|that much|an amount of)/,
  landSearch: /search your library for (up to \w+ |a |an |two |three )?(basic )?(land|forest|plains|island|swamp|mountain|gate|desert)/,
  landDrop: /put (a|up to \w+|any number of) lands? cards? from your hand onto the battlefield|play (an|two|three) additional lands?|additional land on each of your turns/,
  draw: /\bdraws? (a|an|one|two|three|four|five|six|seven|x|that many|cards equal|additional|\d+) (additional )?cards?|\bdraw cards equal|\bdraw (two|three|four|x) cards/,
  impulse: /exile the top (card|\w+ cards|x cards) of your library[^.]*\.[^.]*(you may (play|cast)|until (the )?end of)/,
  wipe: /(destroy|exile) all (other )?(creatures|nonland permanents|artifacts|enchantments|permanents|planeswalkers|nontoken|non-|creatures and|artifacts and|lands)|deals? (\d+|x|that much) damage to each (creature|other creature|non)|all (other )?creatures get [-−]|each creature gets [-−]|return all (nonland permanents|creatures|other creatures)|each player sacrifices (all|a creature|\w+ creatures)/,
  targetedKill: new RegExp(`(destroy|exile) (up to (one|two|three|x) )?(other )?target ${PERM}`, 'g'),
  damage: /deals? (\d+|x|that much|damage equal to [^.]+? )\s?damage to (any target|target creature|target planeswalker|target creature or planeswalker|any other target|target attacking|target blocking|up to one target creature)|deals? damage equal to [^.]+ to (any target|target creature|target creature or planeswalker)/,
  bounce: new RegExp(`(return|put) (up to one )?target ${PERM}[^.]*(to (its|their) owner's hand|on (the )?(top|bottom) of (its|their) owner's library|into (its|their) owner's library)`),
  shuffleIn: /target (permanent|creature|nonland permanent|artifact|enchantment)[^.]*shuffles it into (their|its owner's) library/,
  shrink: /target creature( an opponent controls)? gets [-−](\d+|x)\/[-−](\d+|x)/,
  fight: /fights? (target|another target|up to one target|one target)/,
  tutor: /search your (library|library and graveyard|library and\/or graveyard) for (a|an|up to \w+|any number of|two|three)? ?(card|cards|creature|instant|sorcery|artifact|enchantment|planeswalker|legendary|equipment|aura|noncreature|nonland|historic|card named|creature card|card with)/,
  // Tutor di un tipo qualsiasi (v46): "for a Goblin card", "any number of Sliver cards", "a Dragon permanent card".
  // Le ricerche di terre restano fuori (sono ramp o fetch land).
  tutorAny: /search your (?:library|library and graveyard|library and\/or graveyard) for ((?:a|an|one|two|three|up to \w+|any number of) [^.]*?)\bcards?\b/g,
  tutorLand: /\b(lands?|basic|nonbasic|snow|forest|plains|island|swamp|mountain|gate|desert|cave|town|locus|sphere)\b/,
  counter: /counter (up to one )?target ([a-z-]+ ){0,3}(spell|ability)|counter (all|each) (other )?spells?/,
  // Bersaglio legato al combattimento della carta stessa (Tinder Wall, Flowstone Salamander, Cromat):
  // colpisce solo chi la blocca o chi sta bloccando, quindi non è una rimozione.
  // Le magie "target creature that blocked this turn" (Sizzling Barrage) restano rimozioni.
  combatOnly: /target creature (it['’]s blocking|that['’]s blocking|blocking it|blocking or blocked by)[^.]*/g,
  // Tesori (v45): frase che crea Tesori per chi gioca la carta (non per un avversario o per tutti).
  treasure: /\bcreates? [^.]*\btreasure/,
  treasureOther: /(opponent|target player|its controller|each player|that player|their controller)( may)? creates?\b/,
  // Più Tesori in una volta: "two", "X", "a number of", "for each"...
  treasureMany: /create (two|three|four|five|six|seven|eight|nine|ten|x|a number of|that many)\b[^.]*treasure|create [^.]*treasure[^.]*for each|for each [^.]*create (a|an|one) [^.]*treasure/,
  // Più volte: innescata ("whenever", "at the beginning") o attivata ("costo: …", non le abilità − dei planeswalker).
  treasureAgain: /\bwhenever\b|\bat the beginning\b|^(?![−-]\d)[^"]*:\s/,
};

// Tesori come ramp (v45, scelta di Rabbit): conta chi ne crea più volte (Smothering Tithe, Ragavan,
// Pitiless Plunderer) o almeno 2 in una volta (Big Score, Rapacious Dragon); non chi ne crea uno solo,
// una volta (Deadly Dispute, Prosperous Innkeeper). Si guarda riga per riga: le scelte "•" valgono
// con l'innesco della riga sopra (Black Market Connections), "when … enters" non è ripetuto.
function treasureRamp(t, spell) {
  const lines = t.split('\n');
  let head = '';
  for (const line of lines) {
    if (!line.trim().startsWith('•')) head = line;
    const mine = line.split(/(?<=\.)\s/).filter((x) => RE.treasure.test(x) && (!RE.treasureOther.test(x) || /\byou create\b/.test(x)));
    if (!mine.length) continue;
    if (mine.some((x) => RE.treasureMany.test(x))) return true;
    const ctx = line.trim().startsWith('•') ? `${head} ${line}` : line.trim();
    if (!spell && RE.treasureAgain.test(ctx)) return true;
  }
  return false;
}

// Restituisce le chiavi di CONFIG.CATEGORIES che la carta svolge (anche più di una).
export function functionsOf(card) {
  const t = (card.oracle_text || '').toLowerCase().replace(/\(.*?\)/g, ''); // senza testo di richiamo
  const type = (card.type_line || '').toLowerCase();
  const front = type.split(' // ')[0];
  const land = front.includes('land') && !front.includes('creature');
  const spell = /instant|sorcery/.test(front);
  const out = [];

  // Rocce di mana: artefatti (non creature) che producono mana. Il resto del ramp
  // (creature di mana, magie e permanenti che mettono terre) è "Altro ramp".
  const rock = !land && !spell && RE.manaAbility.test(t) && front.includes('artifact') && !front.includes('creature');
  const ramp = (!land && !spell && RE.manaAbility.test(t))
    // Le terre che cercano terre (fetch land, Evolving Wilds) non sono ramp: si sacrificano.
    || (!land && RE.landSearch.test(t) && /onto the battlefield/.test(t))
    || RE.landDrop.test(t)
    || (!land && treasureRamp(t, spell));
  if (rock) out.push('rocks');
  else if (ramp) out.push('ramp');

  if (RE.draw.test(t) || RE.impulse.test(t)) out.push('draw');

  // Rimozione mirata: non conta se il bersaglio è "che controlli" (es. lampeggiare le proprie creature)
  // né se è solo la creatura che blocca o è bloccata da questa (testo tolto in tr).
  const tr = t.replace(RE.combatOnly, 'combat creature');
  const kills = [...tr.matchAll(RE.targetedKill)].some((m) => {
    const rest = tr.slice(m.index + m[0].length, m.index + m[0].length + 30);
    return !/^ you control|^ card/.test(rest);
  });
  if (kills || RE.damage.test(tr) || RE.bounce.test(tr) || RE.shuffleIn.test(tr) || RE.shrink.test(tr) || RE.fight.test(tr)) {
    if (!land || kills) out.push('removal');
  }

  if (RE.wipe.test(t)) out.push('wipe');
  if (RE.tutor.test(t) || [...t.matchAll(RE.tutorAny)].some((m) => !RE.tutorLand.test(m[1]))) out.push('tutor');
  if (RE.counter.test(t)) out.push('counter');
  return out;
}

// ---------- stampe ----------
// Filtro delle stampe per testo: nome o codice del set, numero di collezione, anno.
export function filterPrints(prints, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return prints;
  return prints.filter((p) => {
    const hay = `${p.set_name || ''} ${p.set || ''} ${p.cn || ''} #${p.cn || ''} ${(p.released || '').slice(0, 4)}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

// Stampe raggruppate per illustrazione, nell'ordine in cui arrivano (dalla più recente).
// Ogni gruppo: { key, prints, cover (la stampa scelta se è nel gruppo, se no la prima), minEur }.
export function artGroups(prints, chosenId) {
  const map = new Map();
  prints.forEach((p) => {
    const key = p.illus || p.id;
    if (!map.has(key)) map.set(key, { key, prints: [] });
    map.get(key).prints.push(p);
  });
  return [...map.values()].map((g) => {
    const eurs = g.prints.map((p) => parseFloat(p.eur)).filter((n) => !Number.isNaN(n));
    return {
      ...g,
      cover: g.prints.find((p) => p.id === chosenId) || g.prints[0],
      minEur: eurs.length ? Math.min(...eurs) : null,
    };
  });
}

// ---------- v19: testata del mazzo ----------
// Curva di mana per colore (terre escluse): 7 colonne, 0..5 e 6+.
// Ogni colonna conta le copie per colore della carta: W U B R G, M = più colori, C = incolore.
export function colorCurve(deck) {
  const cols = Array.from({ length: 7 }, () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, M: 0, C: 0 }));
  deck.cards.forEach((c) => {
    if (mainType(c) === 'Land') return;
    const cl = c.colors || [];
    const k = cl.length > 1 ? 'M' : cl[0] || 'C';
    cols[Math.min(6, Math.floor(c.cmc || 0))][k] += c.qty || 1;
  });
  return cols;
}

// v32: curva divisa solo tra creature e altre magie (terre escluse); colonne 0..last-1 e last+.
export function typeCurve(deck, last = 7) {
  const cre = Array(last + 1).fill(0);
  const oth = Array(last + 1).fill(0);
  deck.cards.forEach((c) => {
    const t = mainType(c);
    if (t === 'Land') return;
    (t === 'Creature' ? cre : oth)[Math.min(last, Math.floor(c.cmc || 0))] += c.qty || 1;
  });
  return { cre, oth };
}

// Due colori per sfumature e accenti, dall'identità del mazzo (ordine WUBRG):
// un colore = lo stesso più scuro come secondo, nessuno = grigio.
const TINT = { W: '#c9b37a', U: '#3f7fd0', B: '#7d5f8f', R: '#e0603a', G: '#3fa66b', C: '#8f96a6' };
const TINT_DARK = { W: '#8a7a4e', U: '#27508a', B: '#4e3a5c', R: '#93351d', G: '#236b42', C: '#5c6270' };
export function deckTint(identity) {
  if (!identity.length) return [TINT.C, TINT_DARK.C];
  if (identity.length === 1) return [TINT[identity[0]], TINT_DARK[identity[0]]];
  return [TINT[identity[0]], TINT[identity[identity.length - 1]]];
}

// Filtro della lista: tutte le parole devono stare in almeno uno dei testi (es. nome inglese e italiano).
export function matchWords(texts, q) {
  const words = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).join(' ').toLowerCase();
  return words.every((w) => hay.includes(w));
}

// ---------- v20: righe e sezioni della lista ----------
// Solo la faccia davanti delle carte bifronti: "Birgi, God of Storytelling // Harnfel" -> "Birgi, God of Storytelling".
export const frontFace = (s) => String(s || '').split(' // ')[0];

// Riga sotto il nome: il sottotipo ("Elf Druid"), o il tipo se non ce l'ha ("Artifact").
export function subtypeOf(card) {
  const t = frontFace(card.type_line);
  const i = t.indexOf('—');
  return (i >= 0 ? t.slice(i + 1) : t).trim();
}

// Riepilogo della sezione: copie, valore (prezzo × copie) e le 3 carte più care (per il ventaglio).
export function sectionSummary(list) {
  let count = 0;
  let total = 0;
  list.forEach((c) => { const q = c.qty || 1; count += q; total += cardPrice(c) * q; });
  const top = [...list].filter((c) => cardPrice(c) > 0).sort((a, b) => cardPrice(b) - cardPrice(a)).slice(0, 3);
  return { count, total, top };
}

// ---------- v21: gesti sulla lista ----------
// Azioni dello swipe a sinistra su una riga, da destra verso il centro come appaiono.
// kind: 'cmd' (comandante, nessuna azione), 'card' (mazzo), 'maybe' (lista forse).
// copy = +1 copia (solo se se ne possono avere altre), maybe = sposta in forse, deck = sposta nel mazzo,
// remove = togli (una copia se ce n'è più di una: minus).
export function rowActions(card, kind) {
  if (kind === 'maybe') return ['deck', 'remove'];
  if (kind !== 'card') return [];
  const out = [];
  if ((card.qty || 1) < maxCopies(card)) out.push('copy');
  out.push('maybe', (card.qty || 1) > 1 ? 'minus' : 'remove');
  return out;
}

// ---------- sezione Token ----------
// Pedine e segnalini creati dalle carte del mazzo (comandanti compresi, Forse esclusa).
// Segnalini di gioco: Monarca, Iniziativa, dungeon, emblemi e simili (Scryfall li tipizza Card, Emblem o Dungeon).
export const isGameToken = (t) => /^(Card|Emblem|Dungeon)\b/.test(t.type_line || '');
const isInitiative = (t) => /The Initiative/.test(t.name);

// Nome da mostrare (in inglese): l'Iniziativa è sul retro di Undercity, le altre carte a due facce mostrano la prima.
export function tokenName(t) {
  if (isInitiative(t)) return 'The Initiative';
  if (t.name === 'Day // Night') return t.name;
  return frontFace(t.name);
}

// Immagine: per l'Iniziativa la faccia con l'Iniziativa.
export const tokenImg = (t) => (isInitiative(t) && t.img_back) || t.img || t.img_back;

const GAME_LABEL = [
  [(t) => t.name === 'The Monarch', 'Monarca'],
  [isInitiative, 'Iniziativa · Undercity'],
  [(t) => /^Dungeon/.test(t.type_line), 'Dungeon'],
  [(t) => /^The Ring/.test(t.name), "L'Anello"],
  [(t) => /^Emblem/.test(t.type_line), 'Emblema'],
  [(t) => t.name === 'Day // Night', 'Giorno e notte'],
  [(t) => t.name === "City's Blessing", 'Benedizione della città'],
  [(t) => t.name === 'Energy Reserve', 'Energia'],
  [(t) => /^Start Your Engines/.test(t.name), 'Velocità'],
];

// Riga sotto il nome: "2/2 · Creature — Zombie", "Artifact — Treasure", "Monarca"...
export function tokenSub(t) {
  if (isGameToken(t)) return (GAME_LABEL.find(([f]) => f(t)) || [null, frontFace(t.type_line)])[1];
  if (t.name === 'Copy') return 'Copia di un permanente';
  const type = frontFace(t.type_line).replace(/^Token\s*/, '').trim() || 'Token';
  return t.pt ? `${t.pt} · ${type}` : type;
}

// Raggruppa per pedina (stesso oracle_id = stessa pedina anche se di set diversi).
// getToken(id) → pedina in cache o null. Restituisce { tokens, game, missing } con gruppi { t, by: [carte] }:
// tokens dal più creato, game nell'ordine Monarca, Iniziativa, dungeon, poi per nome; by con i comandanti prima.
// missing: id non ancora in cache; unknown: carte salvate senza l'elenco delle pedine (versioni vecchie).
export function tokenGroups(deck, getToken) {
  const groups = new Map();
  const missing = new Set();
  const unknown = [];
  const cards = [...deck.commanders.map((c) => ({ c, cmd: true })), ...deck.cards.map((c) => ({ c, cmd: false }))];
  cards.forEach(({ c, cmd }) => {
    if (!Array.isArray(c.tok)) { unknown.push(c); return; }
    c.tok.forEach((id) => {
      const t = getToken(id);
      if (!t) { missing.add(id); return; }
      const key = t.oracle_id || t.name;
      const g = groups.get(key) || { t, by: [], cmd: new Set() };
      if (!g.by.includes(c)) g.by.push(c);
      if (cmd) g.cmd.add(c);
      groups.set(key, g);
    });
  });
  const byName = (a, b) => a.name.localeCompare(b.name);
  const all = [...groups.values()].map((g) => {
    const by = [...g.by].sort((a, b) => g.cmd.has(b) - g.cmd.has(a) || byName(a, b));
    return { t: g.t, by };
  });
  const rank = (t) => (t.name === 'The Monarch' ? 0 : isInitiative(t) ? 1 : /^Dungeon/.test(t.type_line) ? 2 : 3);
  const tokens = all.filter((g) => !isGameToken(g.t))
    .sort((a, b) => b.by.length - a.by.length || tokenName(a.t).localeCompare(tokenName(b.t)));
  const game = all.filter((g) => isGameToken(g.t))
    .sort((a, b) => rank(a.t) - rank(b.t) || tokenName(a.t).localeCompare(tokenName(b.t)));
  return { tokens, game, missing: [...missing], unknown };
}

// ---------- home (v30) ----------
// Ultima attività sul mazzo: apertura o modifica, la più recente.
export const deckActivity = (d) => Math.max(d.openedAt || 0, d.updatedAt || 0);

// Ordine dei mazzi nella home: 'recent' (ultima attività), 'name', 'value' (dal più caro).
export function sortDecks(decks, sort = 'recent') {
  const list = [...decks];
  if (sort === 'name') return list.sort((a, b) => a.name.localeCompare(b.name, 'it', { sensitivity: 'base' }));
  if (sort === 'value') return list.sort((a, b) => stats(b).value - stats(a).value);
  return list.sort((a, b) => deckActivity(b) - deckActivity(a));
}

// Stato del mazzo per la home: terre e funzioni con fascia tipica.
// st = 'low' sotto il minimo, 'high' sopra il massimo, 'ok' nella fascia; diff = quante ne mancano o avanzano.
const STATE_LABEL = { land: 'Terre', rocks: 'Rocce', ramp: 'Ramp', draw: 'Pescate', removal: 'Rimozioni', wipe: 'Wipe' };
export function deckState(deck, catsOf) {
  const { categories } = functionCounts(deck, catsOf);
  const items = [{ key: 'land', n: stats(deck).lands, range: CONFIG.LANDS_RANGE },
    ...categories.filter((c) => c.range && STATE_LABEL[c.key]).map((c) => ({ key: c.key, n: c.count, range: c.range }))];
  return items.map((x) => {
    const st = x.n < x.range[0] ? 'low' : x.n > x.range[1] ? 'high' : 'ok';
    return { ...x, label: STATE_LABEL[x.key], st, diff: st === 'low' ? x.range[0] - x.n : st === 'high' ? x.n - x.range[1] : 0 };
  });
}

// "adesso", "5 min fa", "1 ora fa", "3 ore fa", "ieri", "4 giorni fa", oltre un mese la data ("12 ott").
export function timeAgo(t, now = Date.now()) {
  if (!t) return '';
  const min = Math.floor((now - t) / 60000);
  if (min < 1) return 'adesso';
  if (min < 60) return `${min} min fa`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? '1 ora fa' : `${h} ore fa`;
  const days = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5);
  if (days <= 1) return 'ieri';
  if (days <= 30) return `${days} giorni fa`;
  return new Date(t).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' });
}

// ---------- v31: scheda Cerca ----------
// Pillole per tipo: [valore per t:, etichetta]. '' = tutte.
export const SEARCH_TYPES = [
  ['', 'Tutte'], ['creature', 'Creature'], ['instant', 'Istantanei'], ['sorcery', 'Stregonerie'],
  ['artifact', 'Artefatti'], ['enchantment', 'Incantesimi'], ['planeswalker', 'Planeswalker'], ['land', 'Terre'],
];
// Ordinamenti di Scryfall: [order, pulsante, testo del riepilogo]. Il prezzo va dalle più care.
export const SEARCH_SORTS = [
  ['edhrec', 'Popolarità', 'Più giocate prima'], ['name', 'Nome', 'In ordine alfabetico'],
  ['cmc', 'Costo', 'Dal costo più basso'], ['eur', 'Prezzo', 'Dalle più care'],
];

// Query Scryfall della scheda Cerca. st = { q, type, filters: { cmdOnly, identity, legal } }; deck = null nella ricerca globale.
// Nella ricerca globale una query vuota (nessun filtro) diventa "game:paper": si vedono comunque le carte più giocate.
export function searchQuery(st, deck) {
  const f = st.filters || {};
  const parts = [String(st.q || '').trim()];
  if (st.type) parts.push(`t:${st.type}`);
  if (deck && f.cmdOnly) parts.push('is:commander');
  if (deck && f.identity && deck.commanders.length) parts.push(`id<=${deckIdentity(deck).join('').toLowerCase() || 'c'}`);
  if (f.legal) parts.push('legal:commander');
  const q = parts.filter(Boolean).join(' ');
  return q || (deck ? '' : 'game:paper');
}

// Ricerche recenti: la nuova in cima, senza doppioni (maiuscole/minuscole non contano), al massimo max.
export function pushRecent(list, q, max) {
  const t = String(q || '').trim();
  if (!t) return list || [];
  return [t, ...(list || []).filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, max);
}

// Ricerche recenti: toglie una ricerca (senza badare a maiuscole e spazi).
export function dropRecent(list, q) {
  const t = String(q || '').trim().toLowerCase();
  return (list || []).filter((x) => x.toLowerCase() !== t);
}

// Pannello "Aggiungi a un mazzo": per ogni mazzo lo stato della carta ('cmd' comandante, 'has' nel mazzo,
// 'more' nel mazzo ma se ne possono avere altre copie, 'maybe' in Forse, 'free') e se sta nei colori
// del comandante (un mazzo senza comandante va sempre bene). Prima quelli nei colori, poi gli altri,
// ognuno dal più recente.
export function deckChoices(decks, card) {
  const ci = card.color_identity || [];
  const rows = decks.map((d) => {
    const id = deckIdentity(d);
    const fits = !d.commanders.length || ci.every((x) => id.includes(x));
    const e = d.cards.find((c) => c.name === card.name);
    const state = d.commanders.some((c) => c.name === card.name) ? 'cmd'
      : e ? (e.qty < maxCopies(card) ? 'more' : 'has')
        : d.maybe?.some((c) => c.name === card.name) ? 'maybe' : 'free';
    return { deck: d, fits, state };
  });
  const recent = (a, b) => deckActivity(b.deck) - deckActivity(a.deck);
  return [...rows.filter((r) => r.fits).sort(recent), ...rows.filter((r) => !r.fits).sort(recent)];
}

// Mazzi che contengono la carta (tra le carte o i comandanti; Forse no).
export function decksWith(decks, name) {
  return decks.filter((d) => d.cards.some((c) => c.name === name) || d.commanders.some((c) => c.name === name));
}

// Link Cardmarket pulito (v64): Scryfall aggiunge referrer=scryfall e utm_…, e con quei parametri
// Cloudflare di Cardmarket blocca la pagina ("Sorry, you have been blocked"). Resta solo idProduct,
// pagina in italiano. Un link in un altro formato resta com'è.
export function cardmarketLink(url) {
  if (!url) return null;
  let u;
  try { u = new URL(url); } catch { return url; }
  if (!/(^|\.)cardmarket\.com$/.test(u.hostname)) return url;
  const id = u.searchParams.get('idProduct');
  if (!id) return url;
  const path = u.pathname.replace(/^\/[a-z]{2}\//, '/it/');
  return `${u.origin}${path}?idProduct=${encodeURIComponent(id)}`;
}
