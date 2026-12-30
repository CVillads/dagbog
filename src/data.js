// Dagbogens data i D1: én tabel med flere slags poster. Formatet står i FORMAT.md.

export const KATEGORIER = ['arbejde', 'traening', 'projekter', 'socialt', 'hjem', 'soevn', 'fritid', 'skaerm', 'transport', 'andet'];
const TYPER = ['cykling', 'loeb', 'styrke', 'gang', 'svoemning', 'andet'];
const KILDER = ['strava', 'garmin', 'hevy', 'manuel'];
export const SLAGS = ['tid', 'aktiviteter', 'vaegt', 'ugenoter', 'dagsnoter', 'maal', 'tal'];
export const VANER = ['soevn', 'bevaegelse', 'maal', 'skaerm'];
const MAX = 1000;

const ID = /^[a-z0-9_-]{1,80}$/;
const fejl = t => { throw new Error(t); };
const tekst = (v, n) => String(v ?? '').trim().slice(0, n);
const dato = v => {
  const d = new Date(v + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(d) && d.toISOString().slice(0, 10) === v ? v : fejl('dato skal være ÅÅÅÅ-MM-DD');
};
const kl = (v, navn) => v == null || v === '' ? undefined : /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : fejl(`${navn} skal være TT:MM`);
const tal = (v, navn, min, max) => {
  if (v == null || v === '') return undefined;
  const x = Number(v);
  return Number.isFinite(x) && x >= min && x <= max ? x : fejl(`${navn} skal være et tal mellem ${min} og ${max}`);
};
const en = (v, liste, navn) => liste.includes(v) ? v : fejl(`${navn} skal være en af: ${liste.join(', ')}`);
const id = v => ID.test(v || '') ? v : fejl('id mangler eller har ugyldige tegn');
const minut = t => +t.slice(0, 2) * 60 + +t.slice(3);

export const rens = {
  tid(p) {
    const start = kl(p.start, 'start'), slut = kl(p.slut, 'slut');
    // Et slut før start betyder, at posten går over midnat.
    const minutter = start && slut ? ((minut(slut) - minut(start) + 1440) % 1440 || 1440) : tal(p.minutter, 'minutter', 1, 1440);
    return {
      id: id(p.id), dato: dato(p.dato), start, slut, minutter: minutter ?? fejl('minutter eller start og slut mangler'),
      kategori: en(p.kategori, KATEGORIER, 'kategori'), tekst: tekst(p.tekst, 300) || fejl('tekst mangler'), kilde: tekst(p.kilde, 20) || undefined,
    };
  },
  aktiviteter: p => ({
    id: id(p.id), dato: dato(p.dato), start: kl(p.start, 'start'), type: en(p.type, TYPER, 'type'), kilde: en(p.kilde, KILDER, 'kilde'),
    minutter: tal(p.minutter, 'minutter', 0, 2880) ?? fejl('minutter mangler'), km: tal(p.km, 'km', 0, 2000),
    hoejdemeter: tal(p.hoejdemeter, 'hoejdemeter', 0, 20000), puls: tal(p.puls, 'puls', 20, 260),
    indendoers: p.indendoers === true || undefined, navn: tekst(p.navn, 200) || undefined,
  }),
  vaegt: p => ({ dato: dato(p.dato), kg: tal(p.kg, 'kg', 20, 400) ?? fejl('kg mangler'), fedt_pct: tal(p.fedt_pct, 'fedt_pct', 1, 80), kilde: tekst(p.kilde, 20) || undefined }),
  // Felter, der udelades, ændres ikke. null sletter feltet.
  dagsnoter(p) {
    const r = { dato: dato(p.dato) };
    if (p.tekst !== undefined) r.tekst = tekst(p.tekst, 8000) || null;
    if (p.dom !== undefined) r.dom = p.dom === null ? null : en(p.dom, ['rigtig', 'off'], 'dom');
    if (p.vaner !== undefined) {
      r.vaner = {};
      for (const [k, v] of Object.entries(p.vaner || {})) r.vaner[en(k, VANER, 'vaner')] = v === null || typeof v === 'boolean' ? v : fejl('en vane skal være true, false eller null');
    }
    return Object.keys(r).length > 1 ? r : fejl('tekst, dom eller vaner mangler');
  },
  maal: p => ({ id: id(p.id), vaerdi: tal(p.vaerdi, 'vaerdi', 0, 1e9) ?? fejl('vaerdi mangler') }),
  tal: p => ({ id: id(p.id), maal: en(p.maal, ['skridt', 'opsparing'], 'maal'), dato: dato(p.dato), vaerdi: tal(p.vaerdi, 'vaerdi', -1e9, 1e9) ?? fejl('vaerdi mangler'), tekst: tekst(p.tekst, 200) || undefined }),
  ugenoter: p => ({ id: /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(p.id) ? p.id : fejl('id skal være en uge som 2027-W01'), tekst: tekst(p.tekst, 4000) || fejl('tekst mangler') }),
};

let klar = false;
async function tabel(db) {
  if (klar) return;
  await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS poster (slags TEXT NOT NULL, id TEXT NOT NULL, dato TEXT, data TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (slags, id))'),
    db.prepare('CREATE INDEX IF NOT EXISTS poster_dato ON poster (dato)'),
  ]);
  klar = true;
}

/** Opretter eller retter poster. Ugyldige poster springes over og meldes tilbage i "afvist". */
export async function gemDagbog(db, data) {
  const nu = new Date().toISOString(), saet = [], afvist = [];
  let slettet = 0;
  const lister = [...SLAGS, 'slet'].map(s => [s, data?.[s] ?? []]);
  if (lister.some(([, l]) => !Array.isArray(l))) throw new Error(`${SLAGS.join(', ')} og slet skal være lister`);
  if (lister.reduce((n, [, l]) => n + l.length, 0) > MAX) throw new Error(`Højst ${MAX} poster pr. kald`);
  for (const [slags, liste] of lister) liste.forEach((p, nr) => {
    try {
      if (slags === 'slet') {
        saet.push(db.prepare('DELETE FROM poster WHERE slags = ? AND id = ?').bind(en(p?.slags, SLAGS, 'slags'), String(p.id)));
        slettet++;
      } else {
        const r = rens[slags](p || {});
        saet.push(db.prepare('INSERT INTO poster (slags, id, dato, data, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(slags, id) DO UPDATE SET dato = excluded.dato, data = ' + (slags === 'dagsnoter' ? 'json_patch(data, excluded.data)' : 'excluded.data') + ', updated_at = excluded.updated_at')
          .bind(slags, r.id ?? r.dato, r.dato ?? null, JSON.stringify(r), nu));
      }
    } catch (e) { afvist.push({ slags, nr, fejl: e.message }); }
  });
  await tabel(db);
  for (let i = 0; i < saet.length; i += 100) await db.batch(saet.slice(i, i + 100));
  return { gemt: saet.length - slettet, slettet, afvist };
}

/** Kaster en fejl, hvis databasen ikke svarer. */
export async function databaseOk(db) {
  await db.prepare('SELECT 1').bind().all();
  await tabel(db);
}

/** Alle poster mellem to datoer (begge med). Poster uden dato (ugenoter og mål) følger altid med. */
export async function hentDagbog(db, fra = '0000', til = '9999') {
  await tabel(db);
  const { results } = await db.prepare('SELECT slags, id, data FROM poster WHERE dato IS NULL OR (dato >= ? AND dato <= ?) ORDER BY dato').bind(fra, til).all();
  const ud = Object.fromEntries(SLAGS.map(s => [s, []]));
  ud.status = {};
  for (const r of results) {
    if (r.slags === 'status') ud.status[r.id] = JSON.parse(r.data);
    else ud[r.slags]?.push(JSON.parse(r.data));
  }
  return ud;
}

/** Hvornår en kilde sidst blev hentet, og den seneste fejl. Ved fejl bevares tidspunktet for den seneste gode hentning. */
export async function gemStatus(db, navn, { fejl }) {
  await tabel(db);
  const nu = new Date().toISOString();
  const { results } = await db.prepare("SELECT data FROM poster WHERE slags = 'status' AND id = ?").bind(navn).all();
  const foer = results[0] ? JSON.parse(results[0].data) : {};
  await db.prepare("INSERT INTO poster (slags, id, dato, data, updated_at) VALUES ('status', ?, NULL, ?, ?) ON CONFLICT(slags, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at")
    .bind(navn, JSON.stringify(fejl ? { ok: foer.ok, fejl } : { ok: nu }), nu).run();
}
