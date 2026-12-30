import test from 'node:test';
import assert from 'node:assert/strict';
import { hentGarmin, garminType } from '../src/kilder/garmin.js';
import { hentHevy } from '../src/kilder/hevy.js';
import { hentKilder } from '../src/kilder/hent.js';

const json = (d, status = 200) => new Response(d === null ? null : JSON.stringify(d), { status });
const tur = (n, mere = {}) => ({
  activityId: n, activityName: 'Aftentur', activityType: { typeKey: 'road_biking' },
  startTimeLocal: '2027-01-05 17:10:33', distance: 42345.6, duration: 6000, movingDuration: 5700,
  elevationGain: 310.4, averageHR: 142, ...mere,
});
function garminServer(ture, vaegt) {
  const kald = [];
  return { kald, hent: async (url, valg) => {
    const u = new URL(url); kald.push([u, valg]);
    if (u.pathname.endsWith('/token')) return new Response('T\n');
    if (u.pathname.includes('/activities/')) {
      const s = +u.searchParams.get('start');
      return json(ture.slice(s, s + 100));
    }
    return vaegt === null ? new Response(null, { status: 204 }) : json(vaegt);
  } };
}
const vejninger = { dailyWeightSummaries: [
  { summaryDate: '2027-01-04', latestWeight: { weight: 78412, bodyFat: 15.23 } },
  { summaryDate: '2027-01-05', latestWeight: { weight: 78300, bodyFat: null } },
] };

test('Garmin: tur og vægt oversættes til dagbogens format', async () => {
  const s = garminServer([tur(1)], vejninger);
  const d = await hentGarmin('N', '2027-01-01', '2027-01-06', s.hent);
  assert.deepEqual(d.aktiviteter, [{ id: 'garmin-1', dato: '2027-01-05', start: '17:10', type: 'cykling',
    kilde: 'garmin', minutter: 95, km: 42.35, hoejdemeter: 310, puls: 142, navn: 'Aftentur' }]);
  assert.deepEqual(d.vaegt, [
    { dato: '2027-01-04', kg: 78.4, kilde: 'garmin', fedt_pct: 15.2 },
    { dato: '2027-01-05', kg: 78.3, kilde: 'garmin' }]);
  assert.equal(s.kald[0][1].headers.Authorization, 'ApiKey N');
  assert.equal(s.kald[1][1].headers.Authorization, 'Bearer T');
});

test('Garmin: alle sider hentes, og ingen vejninger er ikke en fejl', async () => {
  const s = garminServer(Array.from({ length: 230 }, (_, i) => tur(i)), null);
  const d = await hentGarmin('N', '2026-01-01', '2027-01-06', s.hent);
  assert.equal(new Set(d.aktiviteter.map((a) => a.id)).size, 230);
  assert.deepEqual(d.vaegt, []);
});

test('Garmin: indendørs uden bevægelsestid og styrke bruger hele varigheden', async () => {
  const s = garminServer([tur(1, { activityType: { typeKey: 'indoor_cycling' }, movingDuration: 0 }),
    tur(2, { activityType: { typeKey: 'strength_training' }, distance: 0, movingDuration: 60 })], null);
  const [a, b] = (await hentGarmin('N', 'x', 'y', s.hent)).aktiviteter;
  assert.equal(a.minutter, 100); assert.equal(a.indendoers, true);
  assert.equal(b.minutter, 100); assert.equal(b.type, 'styrke'); assert.equal('km' in b, false);
});

test('Garmin: typer', () => {
  for (const [n, t] of Object.entries({ mountain_biking: 'cykling', virtual_ride: 'cykling', motorcycling: 'andet',
    trail_running: 'loeb', hiking: 'gang', lap_swimming: 'svoemning', yoga: 'andet' })) assert.equal(garminType(n), t);
});

const hevyPas = (id, start, slut) => ({ type: 'updated', workout: { id, title: 'Ben', start_time: start, end_time: slut } });
test('Hevy: sider, slettede pas og dansk tid hen over midnat', async () => {
  const sider = [
    [hevyPas('AB-1', '2027-01-04T23:30:00Z', '2027-01-05T00:35:00Z')],
    [hevyPas('ab-2', '2027-07-01T16:00:00Z', '2027-07-01T17:00:00Z'), { type: 'deleted', id: 'ab-3' }]];
  const d = await hentHevy('H', '2027-01-01', async (url, v) => {
    assert.equal(v.headers['api-key'], 'H');
    return json({ page: 1, page_count: 2, events: sider[new URL(url).searchParams.get('page') - 1] });
  });
  assert.deepEqual(d.aktiviteter[0], { id: 'hevy-ab-1', dato: '2027-01-05', start: '00:30', type: 'styrke',
    kilde: 'hevy', minutter: 65, navn: 'Ben' });
  assert.equal(d.aktiviteter[1].start, '18:00');
  assert.deepEqual(d.slet, [{ slags: 'aktiviteter', id: 'hevy-ab-3' }]);
});

test('hentKilder: en fejl i Garmin stopper ikke Hevy, og nøglen står ikke i fejlen', async (t) => {
  t.mock.method(console, 'error', () => {});
  const gemt = [];
  const gem = async (d) => { gemt.push(d); return { gemt: Object.values(d)[0].length, slettet: 0, afvist: [] }; };
  const hent = async (url) => url.includes('garmin') ? json({}, 401)
    : json({ page_count: 1, events: [hevyPas('a', '2027-01-04T10:00:00Z', '2027-01-04T11:00:00Z')] });
  const r = await hentKilder({ GARMIN_NOEGLE: 'HEMMELIG', HEVY_NOEGLE: 'H' }, gem, { hent });
  assert.match(r.garmin.fejl, /401/); assert.doesNotMatch(r.garmin.fejl, /HEMMELIG/);
  assert.equal(r.hevy.gemt, 1);
  assert.deepEqual(await hentKilder({}, gem, { hent }), {});
});

test('hentKilder: perioden', async () => {
  const s = garminServer([], null); const nu = Date.parse('2027-01-10T03:00:00Z');
  const gem = async () => ({ gemt: 0, slettet: 0, afvist: [] });
  await hentKilder({ GARMIN_NOEGLE: 'N' }, gem, { hent: s.hent, nu });
  await hentKilder({ GARMIN_NOEGLE: 'N' }, gem, { hent: s.hent, nu, alt: true });
  const datoer = s.kald.filter(([u]) => u.pathname.includes('/activities/')).map(([u]) => u.searchParams.get('startDate') + ' ' + u.searchParams.get('endDate'));
  assert.deepEqual(datoer, ['2026-12-27 2027-01-11', '2026-01-01 2027-01-11']);
});
