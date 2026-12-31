// Alle dagbogens beregninger, uden noget med skærmen, så de kan testes (test/beregn.test.js).
// Datoer er tekst (ÅÅÅÅ-MM-DD). Der regnes i hele dage i UTC, så sommertid ikke flytter noget.
const Beregn = (() => {
  const ms = d => Date.parse(d + 'T00:00:00Z');
  const iso = t => new Date(t).toISOString().slice(0, 10);
  const plus = (d, n) => iso(ms(d) + n * 864e5);
  const dage = (a, b) => Math.round((ms(b) - ms(a)) / 864e5);          // antal dage fra a til b
  const ugedag = d => (new Date(ms(d)).getUTCDay() + 6) % 7;            // 0 = mandag
  const mandag = d => plus(d, -ugedag(d));
  const ugeId = d => {                                                  // ISO-ugen ejes af det år, dens torsdag ligger i
    const to = plus(mandag(d), 3), aar = to.slice(0, 4);
    return `${aar}-W${String(1 + Math.floor(dage(aar + '-01-01', to) / 7)).padStart(2, '0')}`;
  };
  const min = t => +t.slice(0, 2) * 60 + +t.slice(3);
  const imellem = (l, fra, til) => l.filter(p => p.dato >= fra && p.dato <= til);
  const sum = (l, f) => l.reduce((s, p) => s + (f(p) || 0), 0);

  // Samme pas fra flere kilder tælles én gang: samme type og dag, og start højst 15 minutter fra hinanden.
  // Et pas, du selv har skrevet ind uden klokkeslæt, viger for ét pas af samme type samme dag fra en app.
  function udenDubletter(akt) {
    const rang = p => (p.type === 'styrke' ? ['hevy', 'strava', 'garmin'] : ['strava', 'garmin', 'hevy']).indexOf(p.kilde) + 1 || 4;
    const ud = [], brugt = new Set();
    for (const p of [...akt].sort((a, b) => rang(a) - rang(b))) {
      const app = p.kilde === 'manuel' && !p.start && ud.find(q => q.kilde !== 'manuel' && q.type === p.type && q.dato === p.dato && !brugt.has(q.id));
      if (app) { brugt.add(app.id); continue; }
      if (!ud.some(q => q.kilde !== p.kilde && q.type === p.type && q.dato === p.dato && q.start && p.start && Math.abs(min(q.start) - min(p.start)) <= 15)) ud.push(p);
    }
    return ud.sort((a, b) => (a.dato + (a.start || '')).localeCompare(b.dato + (b.start || '')));
  }

  const NAVN = { cykling: 'Cykling', loeb: 'Løb', styrke: 'Styrketræning', gang: 'Gang', svoemning: 'Svømning', andet: 'Træning' };
  // Tidsregnskabet: det, du har fortalt, plus de pas fra Strava, Garmin og Hevy, du ikke selv har nævnt.
  // En træningspost med klokkeslæt dækker de pas, den overlapper; en uden dækker ét pas samme dag.
  function tidsposter(tid, akt) {
    const ud = [...tid];
    const brugt = new Set();
    for (const a of akt) {
      const kand = tid.filter(t => t.kategori === 'traening' && t.dato === a.dato && !brugt.has(t.id));
      const medTid = a.start && kand.find(t => t.start && min(a.start) < min(t.start) + t.minutter && min(t.start) < min(a.start) + a.minutter);
      if (medTid) continue;
      const uden = kand.find(t => !t.start || !a.start);
      if (uden) { brugt.add(uden.id); continue; }
      if (a.minutter > 0) ud.push({ id: 'akt-' + a.id, dato: a.dato, start: a.start, minutter: a.minutter, kategori: 'traening', tekst: a.navn || NAVN[a.type], fraApp: true, akt: a });
    }
    return ud;
  }
  const prKategori = poster => {
    const s = {};
    for (const p of poster) s[p.kategori] = (s[p.kategori] || 0) + p.minutter;
    return s;
  };

  // Minutter pr. dag i hver kategori. Der deles kun med de dage, der er logget noget på, så glemte dage ikke trækker ned.
  function prDag(poster, fra, til) {
    const l = imellem(poster, fra, til), n = new Set(l.map(p => p.dato)).size, s = prKategori(l);
    return { dage: n, kat: Object.fromEntries(Object.entries(s).map(([k, m]) => [k, m / n])) };
  }

  // Vanerne aflæses af tiden, hvor det kan lade sig gøre: true, false eller null (ved det ikke). Dit eget kryds vinder altid.
  function vaner(poster, dagsnoter) {
    const auto = {}, d = x => auto[x] ||= { soevn: 0, traening: 0, projekter: 0, skaerm: 0, alt: 0 };
    for (const p of poster) {
      d(p.dato).alt += p.minutter;
      // Søvn hører til den dag, man vågner.
      if (p.kategori === 'soevn') d(p.start && min(p.start) + p.minutter >= 1440 ? plus(p.dato, 1) : p.dato).soevn += p.minutter;
      else if (p.kategori in d(p.dato)) d(p.dato)[p.kategori] += p.minutter;
    }
    const egne = Object.fromEntries(dagsnoter.map(n => [n.dato, n.vaner || {}]));
    return dato => {
      const a = auto[dato], e = egne[dato] || {};
      const g = a ? {
        soevn: a.soevn ? a.soevn >= 420 : null, bevaegelse: a.traening ? true : null, maal: a.projekter >= 30 ? true : null,
        skaerm: a.skaerm > 60 ? false : a.alt >= 480 ? true : null,
      } : { soevn: null, bevaegelse: null, maal: null, skaerm: null };
      return Object.fromEntries(Object.keys(g).map(k => [k, e[k] ?? g[k]]));
    };
  }

  // Vind måneden: med N dage skal K = ⌈andel · N⌉ være rigtige, så N − K må være off-dage.
  // En måned, der blev begyndt undervejs, tælles fra den første dag med en afgørelse (eller i dag, hvis der ingen er), og er der under 14 dage, dømmes den ikke.
  function maaned(dagsnoter, ym, idag, andel) {
    const p = periode('maaned', ym + '-01'), domme = Object.fromEntries(dagsnoter.filter(n => n.dom).map(n => [n.dato, n.dom]));
    const foerste = Object.keys(domme).sort()[0] || idag, start = foerste > p.fra && foerste <= p.til ? foerste : p.fra;
    const N = dage(start, p.til) + 1, K = Math.ceil(andel * N - 1e-9), l = Object.entries(domme).filter(([d]) => d >= p.fra && d <= p.til);
    const rigtige = l.filter(([, x]) => x === 'rigtig').length, off = l.length - rigtige, maaTabe = N - K - off;
    const slut = p.til < idag, aabne = N - l.length;
    return {
      fra: p.fra, til: p.til, start, N, K, rigtige, off, maaTabe, aabne, kort: N < 14,
      status: rigtige >= K ? 'vundet' : maaTabe < 0 ? 'tabt' : slut ? 'uafgjort' : 'aaben',
    };
  }
  // Hvor ofte blev dagen efter en off-dag en rigtig dag? Kun par, hvor begge dage er afgjort.
  function comeback(dagsnoter) {
    const d = Object.fromEntries(dagsnoter.map(n => [n.dato, n.dom])), efter = Object.keys(d).filter(x => d[x] === 'off' && d[plus(x, 1)]);
    return { af: efter.length, igen: efter.filter(x => d[plus(x, 1)] === 'rigtig').length };
  }

  // Årsmålet mod en jævn plan: M km fordelt ligeligt over årets D dage.
  function maal(akt, type, aar, M, idag) {
    const D = dage(`${aar}-01-01`, `${+aar + 1}-01-01`);
    const d = Math.max(0, Math.min(D, dage(`${aar}-01-01`, idag) + 1));
    const mine = akt.filter(p => p.type === type && p.dato.startsWith(aar) && p.dato <= idag);
    const A = sum(mine, p => p.km), plan = M * d / D, vindue = Math.min(28, d);
    const seneste = sum(mine.filter(p => p.dato > plus(idag, -vindue)), p => p.km);
    return {
      D, d, A, M, plan, foran: A - plan,
      jaevnUge: M / D * 7,
      kraevetUge: d < D ? Math.max(0, M - A) / (D - d) * 7 : 0,
      tempoUge: vindue ? seneste / vindue * 7 : 0,
      prognose: vindue ? A + seneste / vindue * (D - d) : 0,
    };
  }
  function akkumuleret(akt, type, aar, idag) {
    const ud = [], prDag = {};
    for (const p of akt) if (p.type === type) prDag[p.dato] = (prDag[p.dato] || 0) + (p.km || 0);
    let s = 0;
    for (let d = `${aar}-01-01`; d <= idag && d.startsWith(aar); d = plus(d, 1)) ud.push({ dato: d, dag: prDag[d] || 0, sum: s += prDag[d] || 0 });
    return ud;
  }
  // Én række pr. uge, også de tomme, fra den første uge i perioden til den sidste.
  function uger(akt, fra, til) {
    const ud = [];
    for (let m = mandag(fra); m <= til; m = plus(m, 7)) {
      const u = imellem(akt, m, plus(m, 6)), t = x => u.filter(p => p.type === x);
      ud.push({ mandag: m, id: ugeId(m), cykling: sum(t('cykling'), p => p.km), loeb: sum(t('loeb'), p => p.km), styrke: t('styrke').length, minutter: sum(u, p => p.minutter) });
    }
    return ud;
  }

  // Daglig vægt svinger med væske og mad. Gennemsnittet af de seneste 7 dages målinger viser retningen.
  function vaegt(maalinger) {
    const l = [...maalinger].sort((a, b) => a.dato.localeCompare(b.dato));
    return l.map(p => {
      const v = l.filter(q => q.dato <= p.dato && q.dato > plus(p.dato, -7));
      return { ...p, snit: sum(v, q => q.kg) / v.length };
    });
  }
  // Mindste kvadraters hældning over de seneste 28 dage, i kg pr. uge. Kræver mindst 7 målinger over mindst 14 dage.
  function haeldning(maalinger, idag) {
    const l = maalinger.filter(p => p.dato <= idag && p.dato > plus(idag, -28)).map(p => [dage(idag, p.dato), p.kg]);
    if (l.length < 7) return null;
    const xs = l.map(p => p[0]);
    if (Math.max(...xs) - Math.min(...xs) < 14) return null;
    const x = sum(xs, v => v) / l.length, y = sum(l, p => p[1]) / l.length;
    return sum(l, p => (p[0] - x) * (p[1] - y)) / sum(l, p => (p[0] - x) ** 2) * 7;
  }

  // En uge, måned eller et år omkring en dato, og perioden før.
  function periode(slags, d) {
    const [aar, m] = d.split('-').map(Number), p2 = n => String(n).padStart(2, '0');
    if (slags === 'uge') { const a = mandag(d); return { fra: a, til: plus(a, 6), foer: plus(a, -7), efter: plus(a, 7) }; }
    if (slags === 'maaned') {
      const a = `${aar}-${p2(m)}-01`, n = m === 12 ? `${aar + 1}-01-01` : `${aar}-${p2(m + 1)}-01`;
      return { fra: a, til: plus(n, -1), foer: plus(a, -1).slice(0, 8) + '01', efter: n };
    }
    return { fra: `${aar}-01-01`, til: `${aar}-12-31`, foer: `${aar - 1}-01-01`, efter: `${aar + 1}-01-01` };
  }
  // fraStart er antallet af dage, siden dagbogen blev taget i brug (d.start), så tiden før ikke tæller som glemte dage.
  // Tallene til en rapport. Er perioden i gang, sammenlignes der med lige så mange dage af den forrige.
  function rapport(d, slags, dato, idag) {
    const nu = periode(slags, dato), til = nu.til < idag ? nu.til : idag, iGang = nu.til > idag;
    const f = periode(slags, nu.foer), fTil = iGang ? [plus(f.fra, dage(nu.fra, til)), f.til].sort()[0] : f.til;
    const tal = (a, b) => {
      const poster = imellem(d.poster, a, b), akt = imellem(d.akt, a, b), v = imellem(d.vaegt, a, b);
      const t = x => akt.filter(p => p.type === x);
      return {
        fra: a, til: b, dage: Math.max(0, dage(a, b) + 1), fraStart: Math.max(0, dage(d.start > a ? d.start : a, b) + 1), kat: prKategori(poster), minutter: sum(poster, p => p.minutter),
        logget: new Set(poster.map(p => p.dato)).size, cykling: sum(t('cykling'), p => p.km), loeb: sum(t('loeb'), p => p.km),
        styrke: t('styrke').length, vaegt: v.length ? v[v.length - 1].snit : null, vaegtDage: v.length,
      };
    };
    return { ...nu, iGang, nu: tal(nu.fra, til), sidst: tal(f.fra, fTil) };
  }

  return { plus, dage, ugedag, mandag, ugeId, min, imellem, sum, udenDubletter, tidsposter, prKategori, prDag, vaner, maaned, comeback, maal, akkumuleret, uger, vaegt, haeldning, periode, rapport, NAVN };
})();
if (typeof module !== 'undefined') module.exports = Beregn;
