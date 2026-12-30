// Garmin Connect Personal API: kun læsning af ejerens egne data.
// Stier og nøgleveksling følger Garmins egen klient, garmin-connect-personal-api-python 1.1.0.
const VAERT = 'https://personal.connectapi.garmin.com';
const PR_SIDE = 100;

export async function hentGarmin(noegle, fra, til, hent = fetch) {
  // Tokenet kommer som ren tekst, ikke JSON.
  const token = (await kaldTekst(hent, '/personalapitoken-service/personal-api/personal-api-key/token', {
    method: 'POST',
    headers: { Authorization: `ApiKey ${noegle}`, Accept: '*/*' },
  })).trim();
  if (!token) throw new Error('Garmin: intet adgangstoken i svaret');
  const laes = (sti) => kald(hent, sti, {
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });

  const aktiviteter = [];
  for (let start = 0; ; start += PR_SIDE) {
    const side = await laes(`/activitylist-service/activities/search/activities?start=${start}&limit=${PR_SIDE}&startDate=${fra}&endDate=${til}`);
    const liste = Array.isArray(side) ? side : side?.activityList;
    if (!Array.isArray(liste)) throw new Error('Garmin: ukendt format på aktiviteter');
    aktiviteter.push(...liste.map(aktivitet));
    if (liste.length < PR_SIDE) break;
  }

  const vaegt = await laes(`/weight-service/weight/range/${fra}/${til}`);
  // Uden vejninger i perioden kan svaret være tomt (204).
  const dage = vaegt === null ? [] : vaegt.dailyWeightSummaries;
  if (!Array.isArray(dage)) throw new Error('Garmin: ukendt format på vægt');
  return { aktiviteter, vaegt: dage.filter((d) => d.latestWeight?.weight).map(vejning) };
}

async function kald(hent, sti, valg) {
  const tekst = await kaldTekst(hent, sti, valg);
  return tekst ? JSON.parse(tekst) : null;
}

async function kaldTekst(hent, sti, valg) {
  const svar = await hent(VAERT + sti, valg);
  if (!svar.ok) throw new Error(`Garmin svarede ${svar.status} på ${sti.split('?')[0]}`);
  return svar.text();
}

export function garminType(noegle = '') {
  if (/motor/.test(noegle)) return 'andet';
  if (/cycl|bik|bmx|virtual_ride/.test(noegle)) return 'cykling';
  if (/run/.test(noegle)) return 'loeb';
  if (/strength/.test(noegle)) return 'styrke';
  if (/walk|hik|ruck/.test(noegle)) return 'gang';
  if (/swim/.test(noegle)) return 'svoemning';
  return 'andet';
}

function aktivitet(a) {
  const noegle = a.activityType?.typeKey;
  const type = garminType(noegle);
  // Bevægelsestid er 0 på nogle indendørs pas, og for styrke tæller pauserne med.
  const sekunder = (type !== 'styrke' && a.movingDuration) || a.duration || 0;
  const [dato, tid] = a.startTimeLocal.split(/[ T]/);
  const ud = {
    id: `garmin-${a.activityId}`, dato, start: tid.slice(0, 5), type, kilde: 'garmin',
    minutter: Math.max(1, Math.round(sekunder / 60)),
  };
  if (a.distance > 0) ud.km = Math.round(a.distance / 10) / 100;
  if (a.elevationGain > 0) ud.hoejdemeter = Math.round(a.elevationGain);
  if (a.averageHR > 0) ud.puls = Math.round(a.averageHR);
  if (/indoor|virtual|treadmill/.test(noegle)) ud.indendoers = true;
  if (a.activityName) ud.navn = a.activityName;
  return ud;
}

function vejning(d) {
  // Garmin angiver vægt i gram.
  const ud = { dato: d.summaryDate, kg: Math.round(d.latestWeight.weight / 100) / 10, kilde: 'garmin' };
  if (d.latestWeight.bodyFat > 0) ud.fedt_pct = Math.round(d.latestWeight.bodyFat * 10) / 10;
  return ud;
}
