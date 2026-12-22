// Genera le icone vere dell'app in icons/. Uso, dalla radice del repo: node bozzetti/icona/genera.mjs
import { createRequire } from 'module';
import { flask2, WUBRG_VIOLA } from './icons2.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../../icons/', import.meta.url).pathname;
const color = flask2({ foil: WUBRG_VIOLA }), mono = flask2({ mono: true });
const b = await chromium.launch();
// [file, svg, lato, raggio degli angoli in %]: maskable a tutto riquadro (la forma la dà il telefono), monocromatica su trasparente.
for (const [file, svg, size, r] of [
  ['edh-lab-192.png', color, 192, 22], ['edh-lab-512.png', color, 512, 22],
  ['edh-lab-maskable-512.png', color, 512, 0], ['edh-lab-mono-512.png', mono, 512, 0],
]) {
  const pg = await b.newPage({ viewport: { width: size, height: size } });
  await pg.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px;border-radius:${r}%}</style>${svg}`);
  await pg.screenshot({ path: out + file, omitBackground: true });
  await pg.close();
}
await b.close();
