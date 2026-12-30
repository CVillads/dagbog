import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/worker.js';
import { loggetInd } from '../src/access.js';
import { gemStatus, hentDagbog, rens } from '../src/data.js';

// Et lille D1 oven på SQLite.
const d1 = () => {
  const db = new DatabaseSync(':memory:');
  const st = (sql, a = []) => ({ bind: (...b) => st(sql, b), run: () => db.prepare(sql).run(...a), all: async () => ({ results: db.prepare(sql).all(...a) }) });
  return { prepare: st, batch: async l => l.map(x => x.run()) };
};
const ASSETS = { fetch: async r => new Response('fil ' + new URL(r.url).pathname) };
const kald = (env, sti, o = {}) => worker.fetch(new Request('https://christianvilladsen.dk' + sti, o), { ASSETS, ...env });
const json = (krop, h = {}) => ({ method: 'POST', body: JSON.stringify(krop), headers: { 'Content-Type': 'application/json', ...h } });

// Ét D1 til hele filen: data.js husker, at tabellen er oprettet.
const DB = d1();

test('uden login er alt lukket undtagen forsiden', async () => {
  assert.equal((await kald({ DB }, '/dagbog/')).headers.get('Location'), '/dagbog/velkommen/');
  assert.equal((await kald({ DB }, '/dagbog/app.js')).status, 401);
  assert.equal((await kald({ DB }, '/dagbog/api/data')).status, 401);
  assert.equal((await kald({ DB }, '/dagbog/api/data', json({}))).status, 401);
  assert.equal(await (await kald({ DB }, '/dagbog/velkommen/')).text(), 'fil /velkommen/');
  assert.equal((await kald({ DB }, '/dagbog/velkommen/../api/data')).status, 401);
});
test('upload kræver nøglen, og er lukket uden en', async () => {
  const krop = { vaegt: [{ dato: '2027-01-04', kg: 80 }] };
  assert.equal((await kald({ DB }, '/dagbog/upload', json(krop, { Authorization: 'Bearer undefined' }))).status, 401);
  assert.equal((await kald({ DB, DAGBOG_NOEGLE: 'x' }, '/dagbog/upload', json(krop, { Authorization: 'Bearer y' }))).status, 401);
  const r = await kald({ DB, DAGBOG_NOEGLE: 'x' }, '/dagbog/upload', json(krop, { Authorization: 'Bearer x' }));
  assert.deepEqual(await r.json(), { gemt: 1, slettet: 0, afvist: [] });
});
test('gem, ret, afvis, hent og slet', async () => {
  const env = { DB, UDEN_LOGIN: 'ja' }, t = { id: 'tid-1', dato: '2027-01-04', start: '23:00', slut: '07:00', kategori: 'soevn', tekst: 'Søvn' };
  let r = await (await kald(env, '/dagbog/api/data', json({ tid: [t, { ...t, id: 'b', kategori: 'x' }], ugenoter: [{ id: '2027-W01', tekst: 'Fin uge' }], dagsnoter: [{ dato: '2027-01-04', tekst: 'God dag' }] }))).json();
  assert.equal(r.gemt, 3); assert.equal(r.afvist[0].nr, 1);
  await kald(env, '/dagbog/api/data', json({ tid: [{ ...t, slut: '06:00' }], vaegt: [{ dato: '2027-01-04', kg: 79 }] }));
  r = await (await kald(env, '/dagbog/api/data?fra=2027-01-01&til=2027-01-31')).json();
  assert.equal(r.tid.length, 1); assert.equal(r.tid[0].minutter, 420); assert.equal(r.vaegt[0].kg, 79); assert.equal(r.vaegt.length, 1); assert.equal(r.ugenoter.length, 1); assert.deepEqual(r.dagsnoter, [{ dato: '2027-01-04', tekst: 'God dag' }]);
  await kald(env, '/dagbog/api/data', json({ slet: [{ slags: 'tid', id: 'tid-1' }] }));
  assert.equal((await (await kald(env, '/dagbog/api/data')).json()).tid.length, 0);
  assert.equal((await kald(env, '/dagbog/api/data', { method: 'POST', body: '{}' })).status, 415);
});
test('dagsnoter flettes, så teksten ikke sletter dagens afgørelse', async () => {
  const env = { DB, UDEN_LOGIN: 'ja' }, gem = async d => (await kald(env, '/dagbog/api/data', json({ dagsnoter: [d] }))).json();
  const dag = async () => (await (await kald(env, '/dagbog/api/data')).json()).dagsnoter.find(d => d.dato === '2027-02-01');
  await gem({ dato: '2027-02-01', dom: 'off', vaner: { soevn: true } });
  await gem({ dato: '2027-02-01', tekst: 'Sent i seng' });
  await gem({ dato: '2027-02-01', dom: 'rigtig', vaner: { skaerm: false } });
  assert.deepEqual(await dag(), { dato: '2027-02-01', dom: 'rigtig', vaner: { soevn: true, skaerm: false }, tekst: 'Sent i seng' });
  await gem({ dato: '2027-02-01', tekst: null });
  assert.equal('tekst' in await dag(), false);
  assert.equal((await gem({ dato: '2027-02-01' })).afvist.length, 1);
  assert.equal((await gem({ dato: '2027-02-01', dom: 'ja' })).afvist.length, 1);
});
test('status siger kun, om databasen svarer', async () => {
  assert.deepEqual(await (await kald({ DB }, '/dagbog/status')).json(), { database: true });
  assert.equal((await kald({}, '/dagbog/status')).status, 503);
});
test('datoer og tal tjekkes', () => {
  assert.throws(() => rens.vaegt({ dato: '2027-02-30', kg: 80 }));
  assert.throws(() => rens.tid({ id: 'a', dato: '2027-01-01', kategori: 'arbejde', tekst: 'x' }));
  assert.throws(() => rens.aktiviteter({ id: 'a', dato: '2027-01-01', type: 'cykling', kilde: 'strava', minutter: 10, km: 'mange' }));
});
test('kun et rigtigt signeret token til den rigtige konto og app giver adgang', async () => {
  const b64 = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
  const k = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', k.publicKey)), kid: 'k' };
  const env = { ALLOWED_EMAIL_SHA256: '14683d88481ac34d430f390f08ceab111c960cc1466e2a35eec98f914661f18d', ACCESS_TEAM_DOMAIN: 'https://t.example', ACCESS_AUD: 'aud' }, hent = async () => Response.json({ keys: [jwk] });
  const ok = { email: 'a@b.dk', aud: ['aud'], iss: 'https://t.example', exp: Date.now() / 1000 + 60 };
  const proev = async (krop, roer = false) => {
    const d = `${b64({ alg: 'RS256', kid: 'k' })}.${b64(krop)}`;
    let s = Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', k.privateKey, Buffer.from(roer ? 'andet' : d))).toString('base64url');
    return loggetInd(new Request('https://x.dk', { headers: { Cookie: `dagbog_adgang=${d}.${s}` } }), env, hent);
  };
  assert.equal(await proev(ok), true);
  assert.equal(await proev({ ...ok, email: 'A@B.dk' }), true);
  assert.equal(await proev({ ...ok, email: undefined }), false);
  assert.equal(await proev(ok, true), false);
  assert.equal(await proev({ ...ok, email: 'c@d.dk' }), false);
  assert.equal(await proev({ ...ok, aud: ['anden'] }), false);
  assert.equal(await proev({ ...ok, exp: 1 }), false);
  assert.equal(await loggetInd(new Request('https://x.dk', { headers: { 'Cf-Access-Authenticated-User-Email': 'a@b.dk' } }), env, hent), false);
});
test('status bevarer den seneste gode hentning ved fejl', async () => {
  await gemStatus(DB, 'garmin', {});
  const { ok } = (await hentDagbog(DB)).status.garmin;
  await gemStatus(DB, 'garmin', { fejl: 'Garmin svarede 401' });
  assert.deepEqual((await hentDagbog(DB)).status.garmin, { ok, fejl: 'Garmin svarede 401' });
});
