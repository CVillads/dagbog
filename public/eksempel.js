// Opdigtede tal, så siden kan ses, før dine egne er koblet på. Slumpen har fast frø, så tallene er ens hver gang.
const Eksempel = (() => {
  const B = Beregn, idag = '2027-03-17';
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const mellem = (a, b) => a + r() * (b - a), kl = m => { m = Math.round(m / 5) * 5; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
  const vaelg = l => l[Math.floor(r() * l.length)];
  const d = { tid: [], aktiviteter: [], vaegt: [], ugenoter: [], dagsnoter: [], maal: [], tal: [] };
  const tid = (dato, a, b, kategori, tekst) => d.tid.push({ id: `tid-${dato}-${d.tid.length}`, dato, start: kl(a), slut: kl(b), minutter: B.min(kl(b)) - B.min(kl(a)) + (B.min(kl(b)) <= B.min(kl(a)) ? 1440 : 0), kategori, tekst });
  for (let dato = '2027-01-01', n = 0; dato <= idag; dato = B.plus(dato, 1), n++) {
    const u = B.ugedag(dato), fri = u > 4 || n === 0, akt = (type, start, minutter, mere) => {
      const p = { id: `strava-${n}-${type}`, kilde: type === 'styrke' ? 'hevy' : 'strava', dato, type, start: kl(start), minutter: Math.round(minutter), ...mere };
      d.aktiviteter.push(p);
      if (type === 'cykling') d.aktiviteter.push({ ...p, id: 'garmin-' + n, kilde: 'garmin' });
    };
    if (r() < .93) d.vaegt.push({ dato, kg: +(81.6 - n * .021 + mellem(-.55, .55)).toFixed(1) });
    const sidste = dato === idag;
    if (!fri) {
      tid(dato, 455, 480, 'transport', 'På cykel til arbejde'); tid(dato, 480, 960, 'arbejde', 'Arbejde');
      if (sidste) continue;
      tid(dato, 960, 985, 'transport', 'Hjem fra arbejde');
      if ((u === 1 || u === 3) && r() < .93) { const km = mellem(38, 58); akt('cykling', 1020, km / 28 * 60, { km: +km.toFixed(1), navn: 'Aftentur', indendoers: n < 45 }); }
      if ((u === 0 || u === 2 || u === 4) && r() < .84) akt('styrke', 1010, mellem(50, 70), { navn: vaelg(['Overkrop', 'Ben', 'Hele kroppen']) });
      if (u === 2 && r() < .8) { const km = mellem(6, 9); akt('loeb', 1090, km * 5.4, { km: +km.toFixed(1), navn: 'Løbetur' }); }
      if (u === 0 || u === 3) d.tid.push({ id: 'ind-' + n, dato, minutter: 30, kategori: 'hjem', tekst: 'Handlede ind' });
      tid(dato, 1155, 1200, 'hjem', 'Madlavning');
      if (u === 4) tid(dato, 1200, 1380, 'socialt', 'Aften med venner');
      else if (r() < .6) tid(dato, 1200, 1200 + mellem(60, 110), 'projekter', vaelg(['Elmarked: priser', 'Læsning om volatilitet', 'Vinatlas']));
      else tid(dato, 1200, 1200 + mellem(60, 120), 'fritid', vaelg(['Film', 'Bog', 'Serie']));
    } else {
      if (r() < .94) { const km = u === 6 ? mellem(48, 82) : mellem(28, 52); akt('cykling', 570, km / 27 * 60, { km: +km.toFixed(1), hoejdemeter: Math.round(km * 7), navn: u === 6 ? 'Søndagstur' : 'Morgentur' }); }
      tid(dato, 800, 800 + mellem(60, 120), 'hjem', vaelg(['Rengøring', 'Storindkøb', 'Vasketøj']));
      if (u === 5) tid(dato, 1080, 1350, 'socialt', 'Middag med familien'); else tid(dato, 950, 950 + mellem(90, 170), 'projekter', 'Egne projekter');
      if (r() < .5) tid(dato, 1100 + (u === 5 ? 260 : 0), 1200 + (u === 5 ? 240 : 0), 'fritid', 'Afslapning');
    }
    tid(dato, 1375, 1375 + mellem(420, 490), 'soevn', 'Søvn');
  }
  d.ugenoter.push({ id: '2027-W10', tekst: 'Ugen gik mest med arbejde og træning, og du nåede to af tre styrkepas. Aftenerne blev brugt på elmarkedet, men der er ingen aftener uden planer tilbage. Overvej, om en af dem skal stå fri i næste uge.' });
  d.ugenoter.push({ id: '2027-W11', tekst: 'Ugen er kun halvt gået. Der er endnu ikke styrketrænet, så skal du nå tre pas, skal det være torsdag, fredag og i weekenden.' });
  const ord = { '2027-03-10': 'Sov for lidt, spillede for længe. Lagde telefonen væk kl. 23.', '2027-03-11': 'Bedre. Kom tidligt op og fik lavet det svære først.', '2027-03-14': 'Lang tur i solen og en rolig eftermiddag med elmarkedet. Fik endelig ringet hjem.', '2027-03-15': 'Travl mandag. Fik lavet det vigtigste før frokost.', '2027-03-16': 'God energi hele dagen. Turen efter arbejde gjorde en forskel.' };
  const off = ['01-01', '01-09', '01-16', '01-29', '02-03', '02-04', '02-12', '02-13', '02-20', '02-21', '02-26', '03-03', '03-10'].map(x => '2027-' + x);
  for (let dato = '2027-01-01'; dato < idag; dato = B.plus(dato, 1)) {
    const o = off.includes(dato);
    d.dagsnoter.push({ dato, dom: o ? 'off' : 'rigtig', vaner: o ? { soevn: false, skaerm: false } : {}, tekst: ord[dato] });
    if (o) d.tid.push({ id: 'spil-' + dato, dato, minutter: 150, kategori: 'skaerm', tekst: 'Computerspil' });
    d.tal.push({ id: 'skridt-' + dato, maal: 'skridt', dato, vaerdi: Math.round(mellem(5200, 12800)) });
  }
  for (const m of ['01', '02', '03']) d.tal.push({ id: 'opsparing-' + m, maal: 'opsparing', dato: `2027-${m}-01`, vaerdi: m === '02' ? 3500 : 5000 });
  d.maal.push({ id: 'opsparing-2027', vaerdi: 60000 });
  return { idag, data: d };
})();
