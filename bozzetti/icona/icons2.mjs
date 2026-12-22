// Ampolla foil rifinita: più grande (sempre nella zona sicura maskable), vetro vero, foil più acceso, fondo più chiaro in alto.
const BODY = 'M220 112 V206 L120 352 Q92 398 148 400 H364 Q420 398 392 352 L292 206 V112';
const star = [['#ffe9a8', 0], ['#59b4ff', 1], ['#9b7bff', 2], ['#ff7f9f', 3], ['#5fdca4', 4]];
// Sfumature del liquido: foil di partenza e colori di Magic (bianco, blu, nero, rosso, verde), col nero viola o scuro.
export const FOIL = [['#4fb0ff', 0], ['#9a7bff', .27], ['#ff86bd', .52], ['#ffcb66', .76], ['#62e0ab', 1]];
export const WUBRG_VIOLA = [['#fff3c4', .22], ['#3f9dff', .4], ['#7a4fc4', .55], ['#ff5a4a', .7], ['#35c978', .84]];
export const WUBRG_NERO = [['#fff3c4', .22], ['#3f9dff', .38], ['#2a2038', .52], ['#2a2038', .57], ['#ff5a4a', .7], ['#35c978', .84]];
export function flask2({ bands = false, mono = false, foil = FOIL } = {}) {
  const defs = `<defs>
  <linearGradient id="ag" gradientUnits="userSpaceOnUse" x1="150" y1="90" x2="380" y2="420"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="#e6eaf1"/><stop offset=".7" stop-color="#a4adbd"/><stop offset="1" stop-color="#dfe4ec"/></linearGradient>
  <linearGradient id="bg" x1=".2" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="#465066"/><stop offset=".5" stop-color="#222835"/><stop offset="1" stop-color="#0e1016"/></linearGradient>
  <radialGradient id="gl" cx=".5" cy=".68" r=".45"><stop offset="0" stop-color="#a98bff" stop-opacity=".5"/><stop offset=".55" stop-color="#5f8cff" stop-opacity=".14"/><stop offset="1" stop-color="#5f8cff" stop-opacity="0"/></radialGradient>
  <linearGradient id="foil" gradientUnits="userSpaceOnUse" x1="110" y1="300" x2="400" y2="400">${foil.map(([c, o]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
  <linearGradient id="sh" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#10122a" stop-opacity=".42"/></linearGradient>
  <linearGradient id="gs" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".24"/><stop offset=".5" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#fff" stop-opacity=".14"/></linearGradient>
  <clipPath id="liq"><path d="M80 286 C150 268 200 268 256 286 S370 304 440 286 V430 H80Z"/></clipPath>
  <clipPath id="in"><path d="${BODY}Z"/></clipPath></defs>`;
  const wave = (y, a) => `M80 ${y} C150 ${y - a} 200 ${y - a} 256 ${y} S370 ${y + a} 440 ${y} V430 H80Z`;
  const liquid = mono ? `<path d="${wave(292, 16)}" fill="#fff"/>`
    : bands ? star.map(([c, i]) => `<path d="${wave(280 + i * 25, i % 2 ? -18 : 18)}" fill="${c}"/>`).join('') + `<path d="${wave(280, 18)}" fill="url(#sh)"/>`
    : `<path d="${wave(286, 18)}" fill="url(#foil)"/><path d="${wave(286, 18)}" fill="url(#sh)"/>
       <path d="M250 270 L170 420 H214 L290 270Z M318 270 L250 420 H266 L332 270Z" fill="#fff" opacity=".17" clip-path="url(#liq)"/>
       <path d="M80 286 C150 268 200 268 256 286 S370 304 440 286" fill="none" stroke="#fff" stroke-width="5" opacity=".75"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${defs}
  ${mono ? '' : '<rect width="512" height="512" fill="url(#bg)"/><rect width="512" height="512" fill="url(#gl)"/>'}
  <g clip-path="url(#in)">${mono ? '' : '<rect width="512" height="512" fill="#0d1018" opacity=".45"/><rect x="90" y="100" width="332" height="310" fill="url(#gs)"/>'}${liquid}</g>
  ${mono ? '' : '<circle cx="270" cy="246" r="10" fill="#fff" opacity=".8"/><circle cx="246" cy="212" r="7" fill="#fff" opacity=".6"/><circle cx="264" cy="178" r="5" fill="#fff" opacity=".45"/>'}
  <path d="${BODY}" fill="none" stroke="${mono ? '#fff' : 'url(#ag)'}" stroke-width="20" stroke-linejoin="round"/>
  <path d="M202 108 H310" stroke="${mono ? '#fff' : 'url(#ag)'}" stroke-width="24" stroke-linecap="round"/>
  ${mono ? '' : '<path d="M150 356 L212 264" stroke="#fff" stroke-width="9" stroke-linecap="round" opacity=".6"/>'}</svg>`;
}
