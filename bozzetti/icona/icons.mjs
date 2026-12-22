// Icone dell'app in SVG (512×512, sfondo a tutto riquadro: la forma la dà il telefono).
// Il disegno sta nella zona sicura delle icone maskable (cerchio di raggio ~205 al centro).

const AG = `<linearGradient id="ag" gradientUnits="userSpaceOnUse" x1="96" y1="96" x2="416" y2="416">
  <stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#dfe3ea"/><stop offset="1" stop-color="#9aa3b2"/></linearGradient>`;

const BG = `<radialGradient id="bg" cx=".5" cy=".38" r=".75">
  <stop offset="0" stop-color="#262b35"/><stop offset=".6" stop-color="#16191f"/><stop offset="1" stop-color="#0c0e12"/></radialGradient>
  <radialGradient id="glow" cx=".5" cy=".62" r=".42">
  <stop offset="0" stop-color="#c9d4ff" stop-opacity=".18"/><stop offset="1" stop-color="#c9d4ff" stop-opacity="0"/></radialGradient>`;

const bg = (mono) => mono ? '' : `<rect width="512" height="512" fill="url(#bg)"/><rect width="512" height="512" fill="url(#glow)"/>`;

// Corpo dell'ampolla (beuta), usato anche come maschera del liquido.
const BODY = 'M226 128 V214 L136 362 Q118 398 160 400 H352 Q394 398 376 362 L286 214 V128';

// A1: ampolla con liquido dal riflesso foil (come le carte foil dell'app).
export function flaskFoil({ mono = false } = {}) {
  const stroke = mono ? '#fff' : 'url(#ag)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${AG}${BG}
  <linearGradient id="foil" x1="0" y1="0" x2="1" y2=".35">
    <stop offset="0" stop-color="#8fc8ff"/><stop offset=".28" stop-color="#c3a6ff"/>
    <stop offset=".52" stop-color="#ffb8d6"/><stop offset=".76" stop-color="#ffe0a0"/><stop offset="1" stop-color="#a6f0cf"/></linearGradient>
  <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></linearGradient>
  <clipPath id="in"><path d="${BODY} Z"/></clipPath></defs>
  ${bg(mono)}
  <g clip-path="url(#in)">
    <path d="M100 300 Q170 284 256 300 T412 298 V420 H100Z" fill="${mono ? '#fff' : 'url(#foil)'}" opacity="${mono ? 1 : .92}"/>
    ${mono ? '' : '<path d="M100 300 Q170 284 256 300 T412 298 V420 H100Z" fill="url(#shade)"/>'}
  </g>
  ${mono ? '' : `<circle cx="226" cy="352" r="9" fill="#fff" opacity=".55"/><circle cx="276" cy="330" r="6" fill="#fff" opacity=".5"/><circle cx="300" cy="370" r="4.5" fill="#fff" opacity=".45"/>
  <circle cx="246" cy="262" r="7" fill="none" stroke="#e8ecf3" stroke-width="3" opacity=".6"/><circle cx="270" cy="232" r="4.5" fill="none" stroke="#e8ecf3" stroke-width="2.5" opacity=".45"/>`}
  <path d="${BODY}" fill="none" stroke="${stroke}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M208 126 H304" stroke="${stroke}" stroke-width="16" stroke-linecap="round"/>
  ${mono ? '' : '<path d="M166 372 L222 278" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".35"/>'}
</svg>`;
}

// A2: ampolla con dentro una carta (il "mazzo in prova"), liquido argento.
export function flaskCard({ mono = false } = {}) {
  const stroke = mono ? '#fff' : 'url(#ag)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${AG}${BG}
  <linearGradient id="liq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfd6e2" stop-opacity=".55"/><stop offset="1" stop-color="#7d8697" stop-opacity=".35"/></linearGradient>
  <linearGradient id="card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f5f7fb"/><stop offset="1" stop-color="#aeb6c4"/></linearGradient>
  <clipPath id="in"><path d="${BODY} Z"/></clipPath></defs>
  ${bg(mono)}
  <g clip-path="url(#in)">
    <g transform="rotate(-12 256 316)">
      <rect x="208" y="244" width="96" height="134" rx="10" fill="${mono ? '#fff' : 'url(#card)'}"/>
      ${mono ? '' : `<rect x="217" y="253" width="78" height="54" rx="4" fill="#1a1e26"/>
      <rect x="217" y="314" width="78" height="5" rx="2.5" fill="#1a1e26" opacity=".7"/>
      <rect x="217" y="326" width="78" height="40" rx="4" fill="#1a1e26" opacity=".25"/>
      <path d="M217 297 L238 276 L252 290 L268 270 L295 297 V307 H217Z" fill="#8fa0bd" opacity=".9"/>`}
    </g>
    ${mono ? '' : '<path d="M100 314 Q170 302 256 314 T412 312 V420 H100Z" fill="url(#liq)"/>'}
  </g>
  <path d="${BODY}" fill="none" stroke="${stroke}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>
  <path d="M208 126 H304" stroke="${stroke}" stroke-width="16" stroke-linecap="round"/>
</svg>`;
}

// Anello WUBRG a cinque archi (colori tenui, come la linea dei colori delle righe).
const WUBRG = ['#e9e0c2', '#4a90d9', '#9a86a3', '#e0603a', '#3fa66b'];
function ring(r = 188, w = 7) {
  const seg = 360 / 5, gap = 9;
  return WUBRG.map((c, i) => {
    const a0 = (-90 + i * seg + gap / 2) * Math.PI / 180, a1 = (-90 + (i + 1) * seg - gap / 2) * Math.PI / 180;
    const p = (a) => `${(256 + r * Math.cos(a)).toFixed(1)} ${(256 + r * Math.sin(a)).toFixed(1)}`;
    return `<path d="M${p(a0)} A${r} ${r} 0 0 1 ${p(a1)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity=".85"/>`;
  }).join('');
}

// B: monogramma in Cinzel. text = 'CL' o 'EDH'.
export function monogram(text = 'CL', { mono = false, sub = '' } = {}) {
  const fill = mono ? '#fff' : 'url(#ag)';
  const big = text.length <= 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${AG}${BG}</defs>
  ${bg(mono)}
  ${mono ? `<circle cx="256" cy="256" r="188" fill="none" stroke="#fff" stroke-width="7"/>` : ring()}
  <text x="256" y="${sub ? 286 : 300}" text-anchor="middle" font-family="Cinzel" font-weight="700"
    font-size="${big ? 172 : 128}" letter-spacing="${big ? -6 : 0}" fill="${fill}">${text}</text>
  ${sub ? `<text x="258" y="352" text-anchor="middle" font-family="Cinzel" font-weight="700" font-size="44" letter-spacing="22" fill="${fill}" opacity=".85">${sub}</text>` : ''}
</svg>`;
}
