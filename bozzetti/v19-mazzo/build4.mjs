import fs from 'fs';
const cards = JSON.parse(fs.readFileSync('cards.json'));
const by = Object.fromEntries(cards.map(c => [c.name.split(' // ')[0], c]));
const qty = { Mountain: 6, Forest: 10 };
const symU = t => `https://svgs.scryfall.io/card-symbols/${t.replace(/[{}/]/g, '')}.svg`;
const mana = m => (m || '').replace(/\{[^}]+\}/g, t => `<img class="sym" src="${symU(t)}">`);
const eur = v => v == null ? '—' : Number(v).toFixed(2).replace('.', ',') + ' €';
const typeOf = t => ['Creature','Instant','Sorcery','Artifact','Enchantment','Land'].find(x => t.includes(x));
const NAMES = { Creature:'Creature', Instant:'Istantanei', Sorcery:'Stregonerie', Artifact:'Artefatti', Enchantment:'Incantesimi', Land:'Terre' };
const COL = { W:'#e9e0c2', U:'#4a90d9', B:'#8a7a8f', R:'#e0603a', G:'#3fa66b' };
const edge = c => { const ci = c.ci || []; if (!ci.length) return '#8f96a6'; if (ci.length === 1) return COL[ci[0]]; return `linear-gradient(${ci.map(x => COL[x]).join(',')})`; };
const cmd = by['Etali, Primal Conqueror'];
const rest = cards.filter(c => c !== cmd);
const groups = {}; rest.forEach(c => (groups[typeOf(c.type)] ||= []).push(c));
const ico = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.6" class="f"/><circle cx="12" cy="12" r="1.6" class="f"/><circle cx="19" cy="12" r="1.6" class="f"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  sliders: '<svg viewBox="0 0 24 24"><path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/></svg>',
  hand: '<svg viewBox="0 0 24 24"><rect x="3.5" y="6" width="8" height="12" rx="1.5" transform="rotate(-12 7.5 12)"/><rect x="12" y="5" width="8" height="12" rx="1.5" transform="rotate(10 16 11)"/></svg>',
  chev: '<svg viewBox="0 0 24 24"><path d="M7 10l5 5 5-5"/></svg>',
};
const curve = [0,1,2,3,4,5,6].map(() => ({ R: 0, G: 0, M: 0, C: 0 }));
rest.filter(c => !c.type.includes('Land')).forEach(c => { const k = c.ci.length > 1 ? 'M' : c.ci[0] || 'C'; curve[Math.min(6, Math.round(c.cmc))][k]++; });
const tot = b => b.R + b.G + b.M + b.C; const cmax = Math.max(...curve.map(tot));
const curveHtml = `<div class="curve">${curve.map((b,i)=>`<div class="cb"><em>${tot(b)}</em><div class="stack" style="--h:${Math.max(3, tot(b)/cmax*100)}%;--d:${i*70}ms">${['C','M','R','G'].filter(k=>b[k]).map(k=>`<i class="k${k}" style="flex:${b[k]}"></i>`).join('')}</div><span>${i===6?'6+':i}</span></div>`).join('')}</div>
<div class="legend"><span><i class="kR"></i>Rosso</span><span><i class="kG"></i>Verde</span><span><i class="kM"></i>Multicolore</span><span><i class="kC"></i>Incolore</span></div>`;
const funcs = [['Terre',36,[36,38]],['Rocce',5,[4,6]],['Ramp',11,[5,7]],['Pescate',6,[10,12]],['Rimozioni',8,[8,10]],['Wipe',2,[2,4]]];
const ring = ([l,n,[a]], i) => { const st = n < a ? 'low' : 'ok'; const p = Math.min(1, n / a); const C = 2*Math.PI*17;
  return `<div class="ring ${st}"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" class="bgc"/><circle cx="20" cy="20" r="17" class="fgc" style="--c:${C};--p:${C*(1-p)};--d:${300+i*90}ms" stroke-dasharray="${C}"/></svg><b data-n="${n}">${n}</b><span>${l}</span></div>`; };
const rowList = (c, i = 0) => { const n = c.name.split(' // ')[0], q = qty[n] || 1;
  return `<div class="rwrap"><div class="acts"><span class="a1"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Copia</span><span class="a2"><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>Forse</span><span class="a3"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>Togli</span></div><div class="crow" style="--d:${Math.min(i,10)*40}ms"><div class="rart" style="background-image:url(${c.art})"></div><i class="edge" style="background:${edge(c)}"></i><div class="mid"><div class="nm">${q>1?`<span class="q">${q}×</span>`:''}${n}</div><div class="sub">${c.type.split(' // ')[0].replace(/^.*— /,'')}</div></div><div class="rt"><div class="mc">${mana(c.mana)}</div><div class="pr">${eur(c.eur ?? (q>1?0.1:null))}</div></div></div></div>`; };
const order = ['Creature','Instant','Sorcery','Artifact','Enchantment','Land'];
const sorted = t => groups[t].sort((a,b)=>a.cmc-b.cmc||a.name.localeCompare(b.name));
const body = order.map(t => { const l = sorted(t); const n = l.reduce((a,c)=>a+(qty[c.name]||1),0), tot = l.reduce((a,c)=>a+(+c.eur||0)*(qty[c.name]||1),0), eur2 = 0;
  return `<div class="sec"><div class="sh"><span class="st">${NAMES[t]}</span><span class="sn">${n}</span><span class="grow"></span><span class="fan">${[...l].sort((a,b)=>(+b.eur||0)-(+a.eur||0)).slice(0,3).reverse().map(c=>`<img src="${c.small}">`).join('')}</span><span class="stot">${eur(tot)}</span><i class="ic s">${ico.chev}</i></div><div class="panel">${l.map(rowList).join('')}</div></div>`; }).join('');
const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Inter:wght@400;500;600&display=swap"><style>${fs.readFileSync('mock3.css','utf8') + fs.readFileSync('mock4.css','utf8')}</style></head><body style="--c1:${COL.R};--c2:${COL.G}">
<div class="ambient" style="background-image:url(${cmd.art})"></div>
<header class="top"><i class="ic">${ico.back}</i><div class="tt"><div class="t1">Etali, Primal Conqueror</div><div class="t2">100/100 · 806,30 €</div></div><i class="ic">${ico.more}</i></header>
<section class="hero"><div class="bg" style="background-image:url(${cmd.art})"></div><div class="shade"></div>
  <div class="hin"><div class="hl"><div class="pips">${mana('{R}{G}')}</div><h1>Etali, Primal<br>Conqueror</h1><div class="kpi"><div><b class="count" data-to="100">100</b><span>/100 carte</span></div><div class="sep"></div><div><b class="count" data-to="806">806</b><span>,30 €</span></div></div></div>
  <div class="cardwrap"><div class="card3d"><img src="${cmd.img}"><div class="foil"></div><div class="glare"></div></div></div></div></section>
<div class="glass dash"><div class="dlab">Curva di mana <span>media 3,2</span></div>${curveHtml}<div class="rings">${funcs.map(ring).join('')}</div></div>
<nav class="tabs"><b class="pill"></b><a class="on">Mazzo</a><a>Cerca</a><a>Idee</a><a>Stats</a><a>Controlli</a></nav>
<div class="tools"><div class="field glass"><i class="ic s">${ico.search}</i><span>Filtra nel mazzo</span></div><button class="tb glass">${ico.hand}</button><button class="tb glass">${ico.sliders}</button></div>
<div class="sec"><div class="sh"><span class="st">Comandante</span></div><div class="panel">${rowList(cmd)}</div></div>
${body}
<div class="peek"><div class="pk-card"><img src="${by['Ancient Copper Dragon'].img}"></div><div class="pk-info"><div class="pk-n">Ancient Copper Dragon</div><div class="pk-s">Commander Legends: Battle for Baldur's Gate · 124,04 €</div></div><div class="pk-acts"><span><svg viewBox="0 0 24 24"><rect x="5" y="4" width="11" height="15" rx="2"/><path d="M9 8h4M9 11h4"/></svg>Scheda</span><span><svg viewBox="0 0 24 24"><path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/></svg>Stampe</span><span><svg viewBox="0 0 24 24"><path d="M7 4h10v16l-5-3.5L7 20z"/></svg>Forse</span><span class="d"><svg viewBox="0 0 24 24"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>Togli</span></div></div>
<script>
const hero = document.querySelector('.hero .bg'), card = document.querySelector('.card3d');
addEventListener('scroll', () => { const y = scrollY; hero.style.transform = 'translateY(' + y * 0.45 + 'px) scale(' + (1 + y / 1500) + ')';
  document.body.classList.toggle('scrolled', y > 230); card.style.setProperty('--sy', Math.min(y, 300)); }, { passive: true });
// inclinazione: sul telefono segue il giroscopio, qui un movimento automatico
let t0 = performance.now();
(function tilt(t) { const a = (t - t0) / 1000; const rx = Math.sin(a * 1.3) * 9, ry = Math.cos(a * 0.9) * 13;
  card.style.setProperty('--rx', rx + 'deg'); card.style.setProperty('--ry', ry + 'deg'); card.style.setProperty('--gx', 50 + ry * 3 + '%'); card.style.setProperty('--gy', 50 - rx * 3 + '%');
  requestAnimationFrame(tilt); })(t0);
document.querySelectorAll('.count').forEach(el => { const to = +el.dataset.to; const s = performance.now();
  (function f(t) { const k = Math.min(1, (t - s) / 900); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(s); });
requestAnimationFrame(() => document.body.classList.add('in'));
</script>
</body></html>`;
fs.writeFileSync('v4.html', html); // uso: node build4.mjs (dalla cartella del bozzetto)
