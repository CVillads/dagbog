// Dagbog på christianvilladsen.dk/dagbog/.
//
//   /dagbog/velkommen/   offentlig forside
//   /dagbog/log-ind      -> /log-ind?til=dagbog (repoet Stock_Portfolio, bag Cloudflare Access), som sender tilbage hertil
//   /dagbog/log-ud       sletter cookien og logger ud af Access
//   /dagbog/status       offentlig: om databasen svarer, og intet andet
//   /dagbog/upload       POST med Authorization: Bearer <DAGBOG_NOEGLE>; kan kun skrive (den daglige log)
//   /dagbog/api/data     GET (?fra=&til=) og POST; kræver login
//   alt andet            selve siden; kræver login
import { COOKIE, loggetInd } from './access.js';
import { databaseOk, gemDagbog, gemStatus, hentDagbog } from './data.js';
import { hentKilder } from './kilder/hent.js';

const BASE = '/dagbog';
const svar = (krop, status = 200) => Response.json(krop, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } });
const til = (sted, headers = {}) => new Response(null, { status: 302, headers: { Location: sted, 'Cache-Control': 'no-store', ...headers } });

async function gem(request, env) {
  // Kræver JSON som indholdstype, så en fremmed side ikke kan sende en formular på dine vegne.
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) return svar({ error: 'Forventer application/json' }, 415);
  let data;
  try { data = await request.json(); } catch { return svar({ error: 'Ugyldig JSON' }, 400); }
  try { return svar(await gemDagbog(env.DB, data)); } catch (e) { return svar({ error: e.message }, 400); }
}

async function noeglePasser(request, env) {
  if (!env.DAGBOG_NOEGLE) return false;
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [a, b] = await Promise.all([hash(request.headers.get('Authorization') || ''), hash('Bearer ' + env.DAGBOG_NOEGLE)]);
  return a.reduce((d, x, i) => d | (x ^ b[i]), 0) === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === BASE) return til(`${BASE}/`);
    if (!url.pathname.startsWith(`${BASE}/`)) return new Response('Ikke fundet', { status: 404 });
    const sti = url.pathname.slice(BASE.length);
    const fil = () => env.ASSETS.fetch(new Request(new URL(sti, url), request));

    if (sti === '/log-ind') return til('/log-ind?til=dagbog');
    if (sti === '/log-ud') return til('/cdn-cgi/access/logout', { 'Set-Cookie': `${COOKIE}=; Path=${BASE}; Max-Age=0; Secure; HttpOnly; SameSite=Lax` });
    if (sti === '/index.html') return til(`${BASE}/`);
    if (sti === '/velkommen') return til(`${BASE}/velkommen/`);
    if (sti === '/velkommen/') return fil();
    if (sti === '/status') {
      try { await databaseOk(env.DB); return svar({ database: true }); } catch (e) { console.error('Databasen svarer ikke:', e); return svar({ database: false }, 503); }
    }
    if (sti === '/upload') {
      if (request.method !== 'POST') return svar({ error: 'Metoden understøttes ikke' }, 405);
      return await noeglePasser(request, env) ? gem(request, env) : svar({ error: 'Forkert nøgle' }, 401);
    }

    const inde = await loggetInd(request, env);
    if (sti === '/api/data') {
      if (!inde) return svar({ error: 'Kræver login' }, 401);
      if (request.method === 'GET') return svar(await hentDagbog(env.DB, url.searchParams.get('fra') || undefined, url.searchParams.get('til') || undefined));
      if (request.method === 'POST') return gem(request, env);
      return svar({ error: 'Metoden understøttes ikke' }, 405);
    }
    if (!inde) return sti === '/' ? til(`${BASE}/velkommen/`) : new Response('Kræver login', { status: 401 });
    const r = await fil(), ud = new Response(r.body, r);
    ud.headers.set('Cache-Control', 'private, no-cache');
    ud.headers.set('X-Robots-Tag', 'noindex');
    return ud;
  },

  // Hver tredje time (wrangler.toml) hentes træning og vægt fra Garmin og Hevy: de sidste 14 dage, og kl. 03 UTC det hele.
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const r = await hentKilder(env, d => gemDagbog(env.DB, d), { alt: new Date(event.scheduledTime).getUTCHours() === 3 });
      for (const [navn, x] of Object.entries(r)) await gemStatus(env.DB, navn, { fejl: x.fejl });
    })());
  },
};
