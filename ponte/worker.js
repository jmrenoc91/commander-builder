// Ponte tra Commander Builder e Commander Spellbook (Cloudflare Worker).
// Spellbook risponde al browser solo se la pagina viene dal suo sito: il ponte
// gira la richiesta e aggiunge il permesso (CORS) per l'indirizzo dell'app.
// Passa solo le richieste che servono all'app, così non è un ponte aperto a tutti.

const SPELLBOOK = 'https://backend.commanderspellbook.com';

// Siti da cui l'app può chiamare il ponte.
const ORIGINI = [
  'https://jmrenoc91.github.io',
  'http://localhost:8080', // prove dalla sandbox
];

// Indirizzi di Spellbook che il ponte accetta.
const PERCORSI = ['/find-my-combos', '/estimate-bracket', '/variants', '/cards'];

const MAX_CORPO = 200000; // byte: una lista di 100 carte ne usa pochi kB

export default {
  async fetch(req) {
    const origine = req.headers.get('Origin') || '';
    const ok = ORIGINI.includes(origine);
    const cors = {
      'Access-Control-Allow-Origin': ok ? origine : ORIGINI[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin',
    };
    const errore = (stato, testo) =>
      new Response(JSON.stringify({ errore: testo }), {
        status: stato, headers: { ...cors, 'Content-Type': 'application/json' },
      });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (origine && !ok) return errore(403, 'Sito non autorizzato');
    if (req.method !== 'GET' && req.method !== 'POST') return errore(405, 'Metodo non ammesso');

    const url = new URL(req.url);
    const percorso = url.pathname.replace(/\/+$/, '');
    if (!PERCORSI.some(p => percorso === p || percorso.startsWith(p + '/'))) {
      return errore(404, 'Percorso non ammesso');
    }

    const init = { method: req.method, headers: { Accept: 'application/json' } };
    if (req.method === 'POST') {
      const corpo = await req.text();
      if (corpo.length > MAX_CORPO) return errore(413, 'Richiesta troppo grande');
      init.body = corpo;
      init.headers['Content-Type'] = 'application/json';
    }

    try {
      const r = await fetch(SPELLBOOK + percorso + '/' + url.search, init);
      return new Response(r.body, {
        status: r.status,
        headers: { ...cors, 'Content-Type': r.headers.get('Content-Type') || 'application/json' },
      });
    } catch (e) {
      return errore(502, 'Spellbook non raggiungibile');
    }
  },
};
