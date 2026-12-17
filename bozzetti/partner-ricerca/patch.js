
// ===== bozzetto "Coppie partner dalla ricerca" (aggiunto al volo in fondo ad app.js, non fa parte dell'app) =====
// Nel passo Comandante, scegliendo dalla ricerca un comandante con Partner / Background / Friends forever / compagno
// del Dottore / Partner with, sotto la riga si apre "Con chi lo giochi?": da solo o con le coppie più giocate su EDHREC
// (pages/partners/<slug>.json, numeri di tutti i bracket: EDHREC non divide le coppie per bracket).
const PP = new Map();
function ppKind(c) {
  const t = c.oracle_text || '';
  const w = (t.match(/(?:^|\n)Partner with ([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1];
  if (w) return { label: `Partner with ${w}`, text: `ha <b>Partner with ${esc(w)}</b>: può stare da solo o con ${esc(frontFace(w))}.`, named: w };
  if (/(^|\n)Partner(\s*\(|\s*$|\n)/.test(t)) return { label: 'Partner', text: 'ha <b>Partner</b>: puoi giocarlo da solo o con un altro comandante con Partner.' };
  const g = (t.match(/(?:^|\n)Partner—([^\n(]+?)\s*(?:\(|\n|$)/) || [])[1];
  if (g) return { label: `Partner—${g}`, text: `ha <b>Partner—${esc(g)}</b>: puoi giocarlo da solo o con un altro del gruppo.` };
  if (/(^|\n)Friends forever/.test(t)) return { label: 'Friends forever', text: 'ha <b>Friends forever</b>: puoi giocarlo da solo o con un altro Friends forever.' };
  if (/(^|\n)Choose a Background/.test(t)) return { label: 'Background', text: 'ha <b>Choose a Background</b>: puoi aggiungere un Background come secondo comandante.' };
  if (/(^|\n)Doctor's companion/.test(t)) return { label: "Doctor's companion", text: "ha <b>Doctor's companion</b>: puoi giocarlo da solo o con un Dottore." };
  if (/Time Lord Doctor/.test(c.type_line || '')) return { label: 'Dottore', text: "è un <b>Dottore</b>: puoi giocarlo da solo o con un compagno (Doctor's companion)." };
  return null;
}
async function ppLoad(card) {
  const slug = api.edhrecSlug([card.name]);
  if (PP.has(slug)) return PP.get(slug);
  const r = { loading: true, list: [], solo: null, more: false };
  PP.set(slug, r);
  const k = ppKind(card);
  try {
    let views = [];
    try { views = (await twGet(`partners/${slug}`)).container.json_dict.cardlists[0].cardviews; } catch { /* Partner with: niente pagina */ }
    if (!views.length && k?.named) views = [{ name: k.named, num_decks: null }];
    await edhFetchCards(views.map((v) => v.name));
    r.list = views.map((v) => ({ name: v.name, decks: v.num_decks, slug: v.url ? v.url.replace('/commanders/', '') : api.edhrecSlug([card.name, v.name]), card: edhCards.get(v.name) }))
      .filter((x) => x.card && pairAllowed(card, x.card));
  } catch (e) { r.error = edhError(e); }
  try { r.solo = parsePage(await twGet(`commanders/${slug}`)).numDecks; } catch { r.solo = 0; }
  r.loading = false;
  if (tw?.step === 2) twDrawList();
  return r;
}
function ppPanel(base) {
  const k = ppKind(base);
  const r = PP.get(api.edhrecSlug([base.name]));
  if (!k) return '';
  if (!r) { ppLoad(base); return ''; }
  const short = frontFace(base.name).split(',')[0];
  const two = tw.pick.cards.length === 2;
  const opt = (on, key, art, name, ci, decks) => `<button class="ccopt ppopt ${on ? 'on' : ''}" data-pp="${key}"><span class="rad"></span>
    <span class="ppa">${art.map((a) => `<img src="${esc(a)}" alt="">`).join('')}</span>
    <span class="ppm"><b>${name}</b><span class="sb"><span class="pips">${identityHtml(ci)}</span>${decks != null ? `<span>${twNum(decks)} mazzi${key === 'solo' ? '' : ' insieme'}</span>` : ''}</span></span></button>`;
  const max = r.more ? r.list.length : 5;
  const rows = r.list.slice(0, max).map((x, i) => opt(two && tw.pick.cards[1].name === x.card.name, i, [x.card.art], `+ ${esc(frontFace(x.card.name))}`, twIdentity([base, x.card]), x.decks));
  return `<div class="spanel ppan"><div class="sp-h"><span class="st">Con chi lo giochi?</span><span class="r">${esc(k.label)}</span></div>
    <p class="ccal no">${esc(short)} ${k.text}${r.list.length > 1 ? ' Le coppie più giocate su EDHREC:' : ''}</p>
    ${r.loading ? '<p class="empty">Carico le coppie da EDHREC…</p>' : `
    ${base.type_line?.includes('Background') ? '' : opt(!two, 'solo', [base.art], `Solo ${esc(short)}`, twIdentity([base]), r.solo || null)}
    ${rows.join('')}
    ${r.list.length > max ? `<button class="ppmore" data-pp="more">Mostra le altre ${r.list.length - max}</button>` : ''}
    <p class="ppnote">Numero di mazzi di tutti i bracket: EDHREC non divide le coppie per bracket. Lo stile del passo dopo invece è del bracket ${tw.n}.</p>`}</div>`;
}
twListHtml = ((orig) => function () {
  if (!tw.search || tw.search.loading || !tw.search.list.length || !tw.pick) return orig();
  const s = tw.search;
  tw.shown = s.list;
  const base = tw.pick.cards[0];
  return `<div class="subh"><b>Risultati</b><small>${s.list.length}</small></div>${s.list.map((e, i) => {
    if (e.cards[0].name !== base.name) return twCmdRow(e, i);
    const ci = twIdentity(tw.pick.cards);
    return `<button class="cmd on" data-cmd="${i}"><span class="ca">${tw.pick.cards.map((c) => `<img src="${esc(c.art)}" alt="">`).join('')}</span>
      <span class="rk"></span><span class="mid"><span class="nm">${esc(tw.pick.cards.map((c) => frontFace(c.name)).join(' + '))}</span>
      <span class="sb"><span class="pips">${identityHtml(ci)}</span>${tw.pick.decks ? `<span>${twNum(tw.pick.decks)} mazzi</span>` : ''}</span></span>
      <span class="ck">${ICON.check}</span></button>${ppPanel(base)}`;
  }).join('')}`;
})(twListHtml);
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-pp]');
  if (!b || !tw) return;
  e.stopPropagation();
  const base = tw.pick.cards[0];
  const r = PP.get(api.edhrecSlug([base.name]));
  const k = b.dataset.pp;
  if (k === 'more') r.more = true;
  else if (k === 'solo') tw.pick = { name: base.name, slug: api.edhrecSlug([base.name]), decks: r.solo, rank: '', cards: [base] };
  else { const x = r.list[+k]; tw.pick = { name: `${base.name} // ${x.card.name}`, slug: x.slug, decks: x.decks, rank: '', cards: [base, x.card] }; }
  tw.theme = null; tw.name = '';
  renderTailor();
}, true);
