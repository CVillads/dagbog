# Dagbog: dataformat (version 1)

Siden får sit eget repo, `CVillads/dagbog` (en Cloudflare Worker med egen D1-database, adskilt fra Stock_Portfolio), og kommer på `https://christianvilladsen.dk/dagbog/` bag login. **Læg aldrig rigtige data i repoet.**

## Sådan skriver man data

Samme JSON alle steder. Alt er "opret eller ret": samme `id` (for vægt: samme `dato`) overskriver, så en gentagen kørsel er ufarlig.

1. **Fra kode i workeren** (fx et cron-job til Strava/Hevy, i egne filer under `src/`): `import { gemDagbog } from './data.js'; await gemDagbog(env.DB, data)`
2. **Udefra** (den daglige log): `POST https://christianvilladsen.dk/dagbog/upload` med `Authorization: Bearer <DAGBOG_NOEGLE>`. Lukket, indtil hemmeligheden `DAGBOG_NOEGLE` er sat i Cloudflare. Nøglen kan kun skrive, ikke læse.
3. **Fra siden selv**: `POST /dagbog/api/data` (kræver Cloudflare Access-login).

```json
{
  "tid":         [ ... ],
  "aktiviteter": [ ... ],
  "vaegt":       [ ... ],
  "ugenoter":    [ ... ],
  "dagsnoter":   [ ... ],
  "maal":        [ ... ],
  "tal":         [ ... ],
  "slet":        [ { "slags": "tid", "id": "..." } ]
}
```

Alle felter er valgfri. Svar: `{ "gemt": 3, "slettet": 0, "afvist": [ { "slags": "tid", "nr": 0, "fejl": "..." } ] }`. Tjek altid `afvist`. Højst 1000 poster pr. kald.
`GET /dagbog/api/data?fra=2027-01-01&til=2027-12-31` (login) giver de samme lister.

Fælles: `dato` er lokal dansk dato `ÅÅÅÅ-MM-DD`, klokkeslæt er lokal dansk tid `TT:MM`, tal bruger punktum. `id` er 1-80 tegn af `a-z 0-9 - _`.

## `tid`: hvad tiden er brugt på

| felt | krav | eksempel |
|---|---|---|
| `id` | ja | `tid-2027-01-04-0800-arbejde` (skal kunne genskabes, så rettelser rammer samme post) |
| `dato` | ja | `2027-01-04` (dagen, hvor det begyndte) |
| `kategori` | ja | se listen |
| `tekst` | ja | `Arbejde` |
| `start`, `slut` | nej | `08:00`, `16:00`. `slut` før `start` betyder næste dag. Kender man dem ikke, udelades de. Gæt ikke. |
| `minutter` | ja, hvis `start`+`slut` mangler | `30`. Regnes ellers ud af klokkeslættene. |
| `kilde` | nej | `log` (den daglige log) eller `side` |

Kategorier: `arbejde`, `traening`, `projekter` (egne projekter og læring), `socialt` (familie og venner), `hjem` (indkøb, mad, rengøring), `transport`, `fritid`, `skaerm` (computerspil, serier og telefon), `soevn`, `andet`.

"Mandag på arbejde 8-16, handlede ind en halv time":
```json
{ "tid": [
  { "id": "tid-2027-01-04-0800-arbejde", "dato": "2027-01-04", "start": "08:00", "slut": "16:00", "kategori": "arbejde", "tekst": "Arbejde", "kilde": "log" },
  { "id": "tid-2027-01-04-hjem-1", "dato": "2027-01-04", "minutter": 30, "kategori": "hjem", "tekst": "Handlede ind", "kilde": "log" }
] }
```

## `aktiviteter`: træning fra Strava, Garmin og Hevy

| felt | krav | eksempel |
|---|---|---|
| `id` | ja | `strava-123`, `garmin-123`, `hevy-abc` (kilde + kildens eget id, små bogstaver) |
| `dato` | ja | `2027-01-05` |
| `type` | ja | `cykling`, `loeb`, `styrke`, `gang`, `svoemning`, `andet` |
| `kilde` | ja | `strava`, `garmin`, `hevy`, `manuel` |
| `minutter` | ja | `95` (tid i bevægelse; for styrke hele passet) |
| `start` | helst | `17:10` (bruges til at finde dubletter) |
| `km` | nej | `42.3` |
| `hoejdemeter`, `puls` | nej | `310`, `142` (gennemsnit) |
| `indendoers` | nej | `true` for hometrainer/Zwift |
| `navn` | nej | `Aftentur` |

**Dubletter:** send bare det hele. Samme tur i to kilder (samme `type` og dato, start højst 15 minutter fra hinanden) tælles én gang af siden. Forrang: Hevy for styrke, ellers Strava, så Garmin.
**Skrevet i hånden eller fortalt til loggen:** `kilde: "manuel"`, id som `manuel-<dato>-<type>-1`. Uden `start` viger det senere for ét pas af samme type samme dag fra en app, så intet tælles dobbelt. Kilometer tæller kun mod årsmålet, når de ligger her og ikke i `tid`.
**Træning i tidsregnskabet:** aktiviteter kommer selv med under Træning. Har den daglige log allerede en `traening`-post for samme pas, tælles passet kun én gang.

## `vaegt`

`{ "dato": "2027-01-04", "kg": 78.4, "fedt_pct": 15.2, "kilde": "garmin" }`. Én pr. dag; `fedt_pct` er valgfri.

## `ugenoter`: Claudes ord til ugerapporten

`{ "id": "2027-W01", "tekst": "..." }` (ISO-uge, mandag til søndag). Alle tal i rapporten regner siden selv ud, så noten skal kun rumme det, tallene ikke viser. Ren tekst, højst 4000 tegn.

## `dagsnoter`: var det en rigtig dag, vanerne og dagens ord

```json
{ "dato": "2027-01-04", "dom": "rigtig", "vaner": { "soevn": true, "skaerm": false }, "tekst": "..." }
```

Én pr. dag. **Felter, der udelades, ændres ikke**, og `null` sletter et felt, så man kan sende `dom` uden at røre teksten.

- `dom`: `rigtig` eller `off`. Det er Chris' egen afgørelse, så spørg, og gæt aldrig. Månedens skov og "vind måneden" bygger på den. En måned er vundet, når mindst 80 % af dagene er rigtige.
- `vaner`: `true`/`false` for `soevn` (mindst 7 timer), `bevaegelse`, `maal` (arbejdede mod et mål) og `skaerm` (`true` = højst en time med spil og skærm). Send dem kun, hvis Chris har sagt det. Ellers regner siden dem ud af `tid` (søvn hører til den dag, man vågner).
- `tekst`: Chris' egne ord om dagen. Erstatter den gamle tekst. Ren tekst, højst 8000 tegn.
Slettes med `{ "slags": "dagsnoter", "id": "2027-01-04" }`.

## `tal`: skridt og opsparing

`{ "id": "skridt-2027-01-04", "maal": "skridt", "dato": "2027-01-04", "vaerdi": 9120 }`. `maal` er `skridt` (dagens antal, id `skridt-<dato>`) eller `opsparing` (beløb i kroner lagt til side den dag, negativt hvis der er brugt af det). `tekst` er valgfri.

## `maal`: årets mål

`{ "id": "cykling-2027", "vaerdi": 10000 }`. `id` er `cykling-<år>`, `loeb-<år>` (km), `styrke-<år>` (pas pr. uge), `skridt-<år>`, `opsparing-<år>` (kr.) eller `maaned` (procent rigtige dage). Rettes normalt af Chris på siden Mål.

## Virker databasen?

`GET https://christianvilladsen.dk/dagbog/status` er åben og svarer kun `{"database":true}`, ellers 503.
