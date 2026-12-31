import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// public/beregn.js er et almindeligt browserscript, så det køres her i sin egen funktion.
const m = { exports: {} };
new Function('module', readFileSync(new URL('../public/beregn.js', import.meta.url), 'utf8'))(m);
const B = m.exports;
const naer = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≠ ${b}`);

test('ISO-uger omkring nytår', () => {
  assert.equal(B.ugeId('2027-01-01'), '2026-W53');
  assert.equal(B.ugeId('2027-01-04'), '2027-W01');
  assert.equal(B.ugeId('2027-12-31'), '2027-W52');
  assert.equal(B.mandag('2027-01-03'), '2026-12-28');
});
test('perioder', () => {
  assert.deepEqual(B.periode('maaned', '2027-12-15'), { fra: '2027-12-01', til: '2027-12-31', foer: '2027-11-01', efter: '2028-01-01' });
  assert.deepEqual(B.periode('maaned', '2028-02-29').til, '2028-02-29');
});
test('samme tur fra Strava og Garmin tælles én gang, Strava vinder', () => {
  const a = { type: 'cykling', dato: '2027-01-05', km: 40, minutter: 90 };
  const l = B.udenDubletter([{ ...a, id: 'g', kilde: 'garmin', start: '17:10' }, { ...a, id: 's', kilde: 'strava', start: '17:12' }, { ...a, id: 's2', kilde: 'strava', start: '17:20' }, { ...a, id: 'g2', kilde: 'garmin', start: '20:00' }]);
  assert.deepEqual(l.map(p => p.id), ['s', 's2', 'g2']);
});
test('et pas skrevet i hånden viger for samme pas fra en app, men kun ét for ét', () => {
  const a = { type: 'cykling', dato: '2027-01-05', km: 40, minutter: 90 };
  const l = B.udenDubletter([{ ...a, id: 'm1', kilde: 'manuel' }, { ...a, id: 'm2', kilde: 'manuel' }, { ...a, id: 'g', kilde: 'garmin', start: '17:10' }, { ...a, id: 'm3', kilde: 'manuel', type: 'loeb' }]);
  assert.deepEqual(l.map(p => p.id).sort(), ['g', 'm2', 'm3']);
});
test('dage før dagbogen blev taget i brug tæller ikke som glemte', () => {
  const d = { start: '2026-12-30', poster: [], akt: [], vaegt: [] };
  assert.equal(B.rapport(d, 'aar', '2026-12-31', '2026-12-31').nu.fraStart, 2);
  assert.equal(B.rapport(d, 'maaned', '2027-01-03', '2027-01-03').nu.fraStart, 3);
  assert.equal(B.rapport({ ...d, start: undefined }, 'uge', '2027-01-03', '2027-01-03').nu.fraStart, 7);
});
test('årsmål: jævn plan, krævet tempo og prognose', () => {
  const akt = [{ type: 'cykling', dato: '2027-01-10', km: 300 }, { type: 'loeb', dato: '2027-01-10', km: 10 }];
  const x = B.maal(akt, 'cykling', '2027', 10000, '2027-01-10');
  assert.equal(x.d, 10); naer(x.plan, 10000 * 10 / 365); naer(x.foran, 300 - x.plan);
  naer(x.kraevetUge, 9700 / 355 * 7); naer(x.prognose, 300 + 30 * 355);
  const slut = B.maal(akt, 'cykling', '2027', 10000, '2028-02-01');
  assert.equal(slut.d, 365); assert.equal(slut.kraevetUge, 0); assert.equal(slut.A, 300);
  assert.equal(B.maal(akt, 'cykling', '2027', 10000, '2026-12-30').d, 0);
});
test('prognosen bruger kun de seneste 28 dage', () => {
  const x = B.maal([{ type: 'cykling', dato: '2027-01-01', km: 500 }, { type: 'cykling', dato: '2027-03-01', km: 280 }], 'cykling', '2027', 10000, '2027-03-10');
  naer(x.tempoUge, 70); naer(x.prognose, 780 + 10 * (365 - 69));
});
test('træning fra apps kommer kun med i tiden én gang', () => {
  const akt = [{ id: 'a', type: 'styrke', dato: '2027-01-04', start: '16:30', minutter: 60 }, { id: 'b', type: 'cykling', dato: '2027-01-04', start: '18:30', minutter: 90 }];
  const fortalt = { id: 't', dato: '2027-01-04', kategori: 'traening', tekst: 'Fitness' };
  assert.equal(B.prKategori(B.tidsposter([], akt)).traening, 150);
  assert.equal(B.prKategori(B.tidsposter([{ ...fortalt, start: '16:25', minutter: 65 }], akt)).traening, 155);
  assert.equal(B.prKategori(B.tidsposter([{ ...fortalt, minutter: 60 }], akt)).traening, 150);
  assert.equal(B.prKategori(B.tidsposter([{ ...fortalt, dato: '2027-01-05', minutter: 60 }], akt)).traening, 210);
});
test('vægt: 7-dages snit og hældning', () => {
  const l = Array.from({ length: 28 }, (_, i) => ({ dato: B.plus('2027-01-01', i), kg: 80 - i * 0.1 }));
  naer(B.vaegt(l)[27].snit, 80 - 2.4); naer(B.haeldning(l, '2027-01-28'), -0.7);
  assert.equal(B.haeldning(l.slice(0, 6), '2027-01-28'), null);
});
test('en periode i gang sammenlignes med lige så mange dage', () => {
  const p = (dato, minutter) => ({ dato, minutter, kategori: 'arbejde' });
  const r = B.rapport({ poster: [p('2027-01-04', 60), p('2027-01-08', 99), p('2027-01-11', 30)], akt: [], vaegt: [] }, 'uge', '2027-01-13', '2027-01-13');
  assert.equal(r.iGang, true); assert.equal(r.sidst.til, '2027-01-06'); assert.equal(r.sidst.minutter, 60); assert.equal(r.nu.minutter, 30);
});
test('minutter pr. dag deler kun med loggede dage', () => {
  const p = (dato, minutter) => ({ dato, minutter, kategori: 'arbejde' });
  assert.deepEqual(B.prDag([p('2027-01-04', 60), p('2027-01-04', 60), p('2027-01-06', 60), p('2027-02-01', 999)], '2027-01-04', '2027-01-10'), { dage: 2, kat: { arbejde: 90 } });
});
test('vaner aflæses af tiden, og eget kryds vinder', () => {
  const p = (dato, kategori, minutter, start) => ({ dato, kategori, minutter, start });
  const v = B.vaner([p('2027-01-04', 'soevn', 450, '23:00'), p('2027-01-04', 'arbejde', 480, '08:00'), p('2027-01-04', 'traening', 60), p('2027-01-05', 'skaerm', 180), p('2027-01-06', 'soevn', 300, '01:00')], [{ dato: '2027-01-05', vaner: { skaerm: true } }]);
  assert.deepEqual(v('2027-01-04'), { soevn: null, bevaegelse: true, maal: null, skaerm: true });
  assert.deepEqual(v('2027-01-05'), { soevn: true, bevaegelse: null, maal: null, skaerm: true });
  assert.equal(v('2027-01-06').soevn, false);
  assert.equal(v('2027-01-09').soevn, null);
});
const domme = (ym, s) => [...s].map((c, i) => ({ dato: B.plus(ym + '-01', i), dom: { r: 'rigtig', o: 'off' }[c] }));
test('måneden: 31 dage ved 80 % kræver 25 og tåler 6 off-dage', () => {
  let m = B.maaned(domme('2027-01', 'rrorr'), '2027-01', '2027-01-06', .8);
  assert.deepEqual([m.N, m.K, m.rigtige, m.off, m.maaTabe, m.status], [31, 25, 4, 1, 5, 'aaben']);
  m = B.maaned(domme('2027-01', 'r'.repeat(25)), '2027-01', '2027-01-26', .8); assert.equal(m.status, 'vundet');
  m = B.maaned(domme('2027-01', 'ooooooo'), '2027-01', '2027-01-08', .8); assert.equal(m.status, 'tabt');
  m = B.maaned(domme('2027-01', 'rrr'), '2027-01', '2027-02-03', .8); assert.equal(m.status, 'uafgjort');
  assert.equal(B.maaned([], '2027-06', '2027-01-01', .8).K, 24);
});
test('en måned begyndt til sidst dømmes ikke', () => {
  const m = B.maaned([{ dato: '2026-12-29', dom: 'off' }], '2026-12', '2026-12-30', .8);
  assert.equal(m.N, 3); assert.equal(m.kort, true);
  assert.equal(B.maaned([], '2026-12', '2026-12-30', .8).N, 2);
});
test('comeback', () => { assert.deepEqual(B.comeback(domme('2027-01', 'roroorro')), { af: 3, igen: 2 }); });
