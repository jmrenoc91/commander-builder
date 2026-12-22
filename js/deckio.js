// Import/export delle liste in formato testo (Moxfield, Archidekt, MTGO, Arena).
import { mainType, TYPE_ORDER } from './rules.js';

const HEADER_CMD = /^(\/\/\s*)?(commanders?|comandant[ei])\s*:?\s*$/i;
const HEADER_MAIN = /^(\/\/\s*)?(deck|main\s*deck|mainboard|main|mazzo)\s*:?\s*$/i;
const HEADER_MAYBE = /^(\/\/\s*)?(maybeboard|maybe|considering|forse)\s*:?\s*$/i;
const HEADER_SKIP = /^(\/\/\s*)?(sideboard|tokens?|companion)\s*:?\s*$/i;
// Intestazioni tra parentesi quadre, come le esporta ManaBox: [COMMANDER], [CREATURE], [ARTEFATTI]...
const BRACKET_HEADER = /^\[([^\]]+)\]\s*(?:\(\d+\))?$/;
const LINE = /^(\d+)\s*x?\s+(.+)$/i;
const SET_CN = /\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([A-Za-z0-9★†\-]+))?\s*$/;

// Restituisce { commanders, cards, maybe, skipped } con righe { qty, name, set?, cn?, foil? }.
export function parseList(text) {
  const commanders = [];
  const cards = [];
  const maybe = [];
  const skipped = [];
  let section = 'main';

  text.split(/\r?\n/).forEach((raw) => {
    let line = raw.trim();
    if (!line) return;
    if (HEADER_CMD.test(line)) { section = 'cmd'; return; }
    if (HEADER_MAIN.test(line)) { section = 'main'; return; }
    if (HEADER_MAYBE.test(line)) { section = 'maybe'; return; }
    if (HEADER_SKIP.test(line)) { section = 'skip'; return; }
    if (line.startsWith('//') || line.startsWith('#')) return;
    const bh = line.match(BRACKET_HEADER);
    if (bh) {
      const h = bh[1].trim();
      if (HEADER_CMD.test(h)) section = 'cmd';
      else if (HEADER_MAYBE.test(h)) section = 'maybe';
      else if (HEADER_SKIP.test(h)) section = 'skip';
      else section = 'main'; // [CREATURE], [TERRE]... sono solo raggruppamenti del mazzo
      return;
    }

    let isCmd = section === 'cmd';
    if (/\*CMDR\*/i.test(line) || /\[[^\]]*commander[^\]]*\]/i.test(line)) isCmd = true;
    const foil = /\*[FE]\*/i.test(line); // *F* foil, *E* etched (v79)
    // Toglie i marcatori: *F*, *E*, *CMDR*, [Commander{top}], ^tag^
    line = line.replace(/\*[A-Z]+\*/gi, '').replace(/\[[^\]]*\]/g, '').replace(/\^[^^]*\^/g, '').trim();

    let qty = 1;
    const m = line.match(LINE);
    if (m) { qty = parseInt(m[1], 10); line = m[2].trim(); }

    if (!line) return; // riga rimasta vuota dopo aver tolto i marcatori
    const entry = { qty, name: line, ...(foil ? { foil: true } : {}) };
    const sc = line.match(SET_CN);
    if (sc) {
      entry.name = line.slice(0, sc.index).trim();
      entry.set = sc[1].toLowerCase();
      if (sc[2]) entry.cn = sc[2];
    }
    if (section === 'skip') { skipped.push(entry); return; }
    if (section === 'maybe' && !isCmd) { maybe.push(entry); return; }
    (isCmd ? commanders : cards).push(entry);
  });

  return { commanders, cards, maybe, skipped };
}

const lineFor = (c, qty, withSet) =>
  `${qty} ${c.name}${withSet && c.set ? ` (${c.set.toUpperCase()}) ${c.cn}` : ''}${c.foil ? ' *F*' : ''}`;

export function exportList(deck, { withSet = true, withMaybe = true } = {}) {
  const out = [];
  if (deck.commanders.length) {
    out.push('Commander');
    deck.commanders.forEach((c) => out.push(lineFor(c, 1, withSet)));
    out.push('');
  }
  out.push('Deck');
  // Stesso ordine della schermata: incantesimi per tipo, terre in fondo.
  const order = [...TYPE_ORDER.filter((t) => t !== 'Land'), 'Other', 'Land'];
  const sorted = [...deck.cards].sort((a, b) =>
    order.indexOf(mainType(a)) - order.indexOf(mainType(b)) || a.name.localeCompare(b.name));
  sorted.forEach((c) => out.push(lineFor(c, c.qty, withSet)));
  if (withMaybe && deck.maybe?.length) {
    out.push('', 'Maybeboard');
    deck.maybe.forEach((c) => out.push(lineFor(c, c.qty || 1, withSet)));
  }
  return out.join('\n');
}
