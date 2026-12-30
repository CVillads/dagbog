import { hentGarmin } from './garmin.js';
import { hentHevy } from './hevy.js';

const DOEGN = 86400000;
const isoDato = (t) => new Date(t).toISOString().slice(0, 10);

// Kaldes fra workerens scheduled(). En kilde er slået til, når dens nøgle findes som secret.
// `alt` henter fra 1. januar sidste år, ellers kun de sidste 14 dage.
// Fejler én kilde, gemmes de andre stadig. Returnerer { garmin: {...}, hevy: {...} }.
export async function hentKilder(env, gem, { nu = Date.now(), alt = false, hent = fetch } = {}) {
  const fra = alt ? `${new Date(nu).getUTCFullYear() - 1}-01-01` : isoDato(nu - 14 * DOEGN);
  const til = isoDato(nu + DOEGN); // en dag ekstra, fordi dansk tid er foran UTC
  const kilder = {
    garmin: env.GARMIN_NOEGLE && (() => hentGarmin(env.GARMIN_NOEGLE, fra, til, hent)),
    hevy: env.HEVY_NOEGLE && (() => hentHevy(env.HEVY_NOEGLE, fra, hent)),
  };
  const resultat = {};
  for (const [navn, koer] of Object.entries(kilder)) {
    if (!koer) continue;
    try {
      resultat[navn] = await gemIBidder(gem, await koer());
    } catch (e) {
      resultat[navn] = { fejl: e.message };
    }
    const { fejl, afvist } = resultat[navn];
    if (fejl || afvist.length) console.error('hentning', navn, fejl ?? JSON.stringify(afvist));
  }
  return resultat;
}

// gemDagbog tager højst 1000 poster pr. kald.
async function gemIBidder(gem, data) {
  const ialt = { gemt: 0, slettet: 0, afvist: [] };
  for (const [felt, poster] of Object.entries(data)) {
    for (let i = 0; i < poster.length; i += 500) {
      const svar = await gem({ [felt]: poster.slice(i, i + 500) });
      ialt.gemt += svar.gemt;
      ialt.slettet += svar.slettet;
      ialt.afvist.push(...svar.afvist);
    }
  }
  return ialt;
}
