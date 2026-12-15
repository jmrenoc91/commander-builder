// Bozzetto della sezione Pedine. Uso: python3 fetch.py (scarica carte e pedine), poi app servita su localhost:8765 (python3 -m http.server 8765 dalla root) e node mock.mjs
import fs from 'fs';
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const cards = JSON.parse(fs.readFileSync('cards.json'));
const toks = JSON.parse(fs.readFileSync('tokens.json'));
const tokById = Object.fromEntries(toks.map((t) => [t.id, t]));
// raggruppa per oracle_id della pedina
const groups = new Map();
const special = (p) => p.component === 'token' || ['The Monarch', 'The Initiative'].includes(p.name) || /Dungeon/.test(p.type_line);
for (const c of cards) for (const p of (c.all_parts || []).filter(special)) {
  const t = tokById[p.id]; if (!t) continue;
  const g = groups.get(t.oracle_id) || { t, by: [] };
  if (!g.by.includes(c)) g.by.push(c);
  groups.set(t.oracle_id, g);
}
const isGame = (t) => /Dungeon/.test(t.type_line) || ['The Monarch'].includes(t.name);
const face = (t) => t.card_faces && !t.image_uris ? (t.name.includes('Initiative') ? t.card_faces[1] : t.card_faces[0]) : t;
const art = (t) => (t.image_uris || t.card_faces?.[1]?.image_uris || t.card_faces?.[0]?.image_uris).art_crop;
const img = (t) => (t.image_uris || t.card_faces?.[1]?.image_uris || t.card_faces?.[0]?.image_uris).normal;
const nameOf = (t) => t.name.includes('Initiative') ? 'The Initiative' : t.name;
const subOf = (t) => {
  if (t.name.includes('Initiative')) return 'Iniziativa · Undercity';
  if (t.name === 'The Monarch') return 'Monarca';
  if (/^Dungeon/.test(t.type_line)) return 'Dungeon';
  const ty = t.type_line.replace(/^Token\s*/, '').replace(/^—\s*/, '') || 'Copia di un permanente';
  return (t.power != null ? `${t.power}/${t.toughness} · ` : '') + ty;
};
const col = { W: '#efe6c8', U: '#4a8fd8', B: '#7c6f8f', R: '#e0603a', G: '#3fa66b' };
const edge = (t) => { const cs = t.colors || []; return cs.length ? (cs.length > 1 ? `linear-gradient(${cs.map((x) => col[x]).join(',')})` : col[cs[0]]) : '#9aa0ab'; };
const all = [...groups.values()];
const tokensL = all.filter((g) => !isGame(g.t)).sort((a, b) => b.by.length - a.by.length || a.t.name.localeCompare(b.t.name));
const gameL = all.filter((g) => isGame(g.t) || g.t.name.includes('Initiative'));
const tokL = tokensL.filter((g) => !g.t.name.includes('Initiative'));
const fan = (by) => `<span class="fan">${by.slice(0, 3).reverse().map((c) => `<img src="${c.image_uris.small}">`).join('')}</span>`;
const short = (n) => n.split(',')[0].split(' // ')[0];
const by = (g) => `${g.by.slice(0, 2).map((c) => short(c.name)).join(', ')}${g.by.length > 2 ? ` +${g.by.length - 2}` : ''}`;
const row = (g, i) => `<button class="tkrow2" style="--d:${i * 40}ms">
  <span class="tkcard"><img src="${img(g.t)}"></span>
  <span class="tkinfo"><span class="tknm">${nameOf(g.t)}</span><span class="tkty">${subOf(g.t)}</span>
    <span class="tkfrom"><span class="tkfan">${g.by.slice(0, 4).map((c) => `<img src="${c.image_uris.art_crop}">`).join('')}</span><span class="tkfl">da ${by(g)}</span></span></span>
  ${g.by.length > 1 ? `<span class="tkn">${g.by.length} carte</span>` : ''}</button>`;
const cell = (g, i) => `<button class="gcard tkcell" style="--d:${i * 40}ms"><span class="gimg"><img src="${img(g.t)}"></span>
  <span class="tkfoot">${fan(g.by)}<span class="gpr">${g.by.length} ${g.by.length > 1 ? 'carte' : 'carta'}</span></span></button>`;
const head = (n) => `<button class="sh"><span class="st">Token</span><span class="sn">${n}</span><span class="snote">fuori dalle 100</span><span class="grow"></span><span class="chev"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></span></button>`;
const sub = '<div class="tksub">Monarca, Iniziativa e dungeon</div>';
const listHtml = `<div class="lsec tksec">${head(tokL.length + gameL.length)}<div class="tklist">${tokL.map(row).join('')}</div>${sub}<div class="tklist">${gameL.map(row).join('')}</div></div>`;
const gridHtml = `<div class="lsec tksec">${head(tokL.length + gameL.length)}<div class="grid3">${tokL.map(cell).join('')}</div>${sub}<div class="grid3">${gameL.map(cell).join('')}</div></div>`;
const css = `.tklist{display:flex;flex-direction:column;gap:10px}
.tkrow2{position:relative;display:flex;align-items:center;gap:14px;width:100%;padding:10px 14px 10px 10px;text-align:left;border-radius:16px;
 background:linear-gradient(135deg,rgba(255,255,255,.07),rgba(255,255,255,.02));border:1px dashed rgba(255,255,255,.16);}
.tkcard{flex:none;width:74px;transform:rotate(-3deg)}.tkcard img{display:block;width:100%;aspect-ratio:488/680;border-radius:4.75%/3.5%;box-shadow:0 6px 16px rgba(0,0,0,.6)}
.tkinfo{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.tknm{font-family:Cinzel,serif;font-size:17px;font-weight:600;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tkty{font-size:12.5px;color:#aab0bd}
.tkfrom{display:flex;align-items:center;gap:7px;margin-top:6px;min-width:0}
.tkfan{display:flex;flex:none;padding-left:8px}.tkfan img{width:22px;height:22px;border-radius:50%;object-fit:cover;margin-left:-8px;border:1.5px solid #16181f}
.tkfl{font-size:12px;color:#8f96a3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tkn{position:absolute;top:10px;right:12px;font-size:12.5px;font-weight:600;padding:2px 8px;border-radius:10px;color:#fff;background:linear-gradient(135deg,var(--c1,#7a5cff),var(--c2,#7a5cff))}
.tkrow{height:72px}.tkby{font-size:11.5px;color:#8f96a3;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 4px rgba(0,0,0,.9)}
.tkrow .rt{flex-direction:row;align-items:center;gap:2px}.tkrow .rt .pr{margin-top:0}
.tksub{font-family:Cinzel,serif;font-size:13px;letter-spacing:.04em;color:#aab0bd;margin:14px 4px 8px}
.tkfoot{display:flex;align-items:center;gap:0}.tkfoot .fan img{width:18px;margin-left:-9px}.tkfoot .fan{padding-left:9px;margin-right:4px}
.tkcell .gimg img{border-radius:4.75%/3.5%}`;

const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 2 });
await pg.goto('http://localhost:8765/');
await pg.evaluate(async (raw) => {
  const { slim } = await import('/js/api.js');
  const s = raw.map(slim);
  const lands = [['Swamp', 14], ['Mountain', 14]];
  const deck = { id: 'mock1', name: 'Prosper tesori', commanders: [s[0]], cards: s.slice(1).map((c) => ({ ...c, qty: 1, foil: false })), maybe: [], createdAt: Date.now(), updatedAt: Date.now() };
  localStorage.setItem('cb.decks', JSON.stringify([deck]));
}, cards);
for (const [view, html, file, y] of [['list', listHtml, '1-token-lista.png'], ['grid', gridHtml, '2-token-immagini.png']]) {
  await pg.evaluate((v) => { const s = JSON.parse(localStorage.getItem('cb.settings') || '{}'); s.view = v; s.showMaybe = false; localStorage.setItem('cb.settings', JSON.stringify(s)); }, view);
  await pg.reload(); await pg.waitForTimeout(500); await pg.evaluate(() => { location.hash = '#/deck/mock1/list'; });
  await pg.waitForTimeout(2500);
  await pg.evaluate(([html, css]) => {
    const st = document.createElement('style'); st.textContent = css; document.head.append(st);
    const secs = document.querySelectorAll('.lsec'); secs[secs.length - 1].insertAdjacentHTML('afterend', html);
    document.querySelectorAll('.intro').forEach((e) => e.classList.add('in'));
  }, [html, css]);
  await pg.waitForLoadState('networkidle'); await pg.waitForTimeout(1500);
  await pg.evaluate(() => document.querySelector('.tksec').scrollIntoView({ block: 'start' }));
  await pg.evaluate(() => window.scrollBy(0, -175));
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: file });
  if (view === 'list') { await pg.evaluate(() => document.querySelector('.tksub').scrollIntoView({ block: 'start' })); await pg.evaluate(() => window.scrollBy(0, -360)); await pg.waitForTimeout(800); await pg.screenshot({ path: '3-token-lista-giu.png' }); }
}
await b.close();
