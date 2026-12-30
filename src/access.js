// Login via Cloudflare Access. Access giver et signeret JWT, som tjekkes her: signatur, udløb, app (aud) og e-mail.
//
// Tokenet kommer fra cookien dagbog_adgang, som porteføljens /log-ind?til=dagbog sætter (repoet Stock_Portfolio),
// eller fra Access selv (header eller CF_Authorization). Alle tjekkes ens, så en hjemmelavet cookie ikke giver adgang.
// Mangler opsætningen, er alt lukket. Lokalt kan UDEN_LOGIN="ja" i .dev.vars slå login fra.

export const COOKIE = 'dagbog_adgang';

const bytes = s => {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(b + '='.repeat((4 - (b.length % 4)) % 4)), c => c.charCodeAt(0));
};
const del = s => JSON.parse(new TextDecoder().decode(bytes(s)));

let cache = { team: '', at: 0, keys: [] };
async function noegler(team, hent, frisk) {
  if (!frisk && cache.team === team && Date.now() - cache.at < 3600_000) return cache.keys;
  const r = await hent(`${team}/cdn-cgi/access/certs`);
  if (!r.ok) throw new Error('Kunne ikke hente Access-nøgler: ' + r.status);
  cache = { team, at: Date.now(), keys: (await r.json()).keys || [] };
  return cache.keys;
}

async function email(token, env, hent) {
  const [h, p, s] = token.split('.');
  if (!h || !p || !s) return null;
  const hoved = del(h), krop = del(p), nu = Date.now() / 1000;
  const team = env.ACCESS_TEAM_DOMAIN.replace(/\/+$/, '');
  if (hoved.alg !== 'RS256' || krop.iss !== team || !(krop.exp > nu) || (krop.nbf && krop.nbf > nu + 60)) return null;
  if (![krop.aud].flat().some(a => env.ACCESS_AUD.split(',').map(x => x.trim()).includes(a))) return null;
  const find = k => k.find(x => x.kid === hoved.kid);
  const jwk = find(await noegler(team, hent)) || (Date.now() - cache.at > 60_000 && find(await noegler(team, hent, true)));
  if (!jwk) return null;
  const alg = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
  const key = await crypto.subtle.importKey('jwk', jwk, alg, false, ['verify']);
  return await crypto.subtle.verify(alg.name, key, bytes(s), new TextEncoder().encode(`${h}.${p}`)) ? krop.email : null;
}

const sha256 = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export async function loggetInd(request, env, hent = fetch) {
  if (env.UDEN_LOGIN === 'ja') return true;
  if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ALLOWED_EMAIL_SHA256) return false;
  const cookies = request.headers.get('Cookie') || '';
  const cookie = n => new RegExp(`(?:^|;\\s*)${n}=([^;]+)`).exec(cookies)?.[1];
  for (const t of [request.headers.get('Cf-Access-Jwt-Assertion'), cookie(COOKIE), cookie('CF_Authorization')]) {
    if (!t) continue;
    try { const e = await email(t, env, hent); if (e && await sha256(e.toLowerCase()) === env.ALLOWED_EMAIL_SHA256) return true; } catch { /* prøv næste */ }
  }
  return false;
}
