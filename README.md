# Dagbog

Personlig dagbog på `christianvilladsen.dk/dagbog/`: hvad tiden går med, hvor langt du er på cyklen mod årets mål, løb, styrketræning og vægt. Kun for dig, bag login.

- **Overblik**: dagen, ugen indtil nu, dagens ord og det store billede (seneste 7 dage mod de 4 uger før).
- **Tid**: kalender og fordeling. **Rapport**: uge, måned og år. **Træning** og **Vægt**: mål og udvikling.
- Hver beregning er forklaret på siden under *Sådan regnes det*.

## Opbygning

| Sted | Indhold |
|---|---|
| `public/beregn.js` | alle beregninger, testet i `test/beregn.test.js` |
| `public/app.js`, `dagbog.css` | siderne. Målene (10.000 km, 3 pas om ugen) står øverst i `app.js` |
| `public/eksempel.js` | opdigtede tal til at vise siden uden data |
| `public/velkommen/` | den offentlige forside |
| `src/worker.js` | adresser, login og upload |
| `src/data.js` | gemmer og henter i D1. Formatet står i `FORMAT.md` |
| `src/kilder/` | henter fra Garmin og Hevy hver tredje time, når det er slået til i `wrangler.toml` (på pause nu) |

Der må aldrig ligge rigtige data i repoet.

## Sæt den online (én gang)

1. Cloudflare → *Workers & Pages* → *Create* → *Import a repository* → `dagbog`. Kommandoen er `npx wrangler deploy`. Produktionsgrenen (*Settings → Builds → Production branch*) skal være `main`; hvert push dertil lægges online automatisk. Databasen `dagbog` oprettes ved første deploy. Sker det ikke, så opret den under *Storage & Databases → D1*, og skriv dens `database_id` i `wrangler.toml`.
2. Login genbruger det fælles login. Det kræver, at `/log-ind?til=dagbog` findes i repoet `Stock_Portfolio`. Læg **ikke** `/dagbog` ind som *Destination* på Access-appen, for så virker forsiden og upload ikke.
3. Under workerens *Settings → Variables and Secrets* lægges de hemmeligheder, der skal bruges:
   - `DAGBOG_NOEGLE`: en lang tilfældig kode, som den daglige log sender data med. Uden den er upload lukket.
   - `GARMIN_NOEGLE` og `HEVY_NOEGLE`: bruges først, når hentningen slås til i `wrangler.toml`.

## Lokalt

`npm install`, skriv `UDEN_LOGIN="ja"` i `.dev.vars`, og kør `npm run dev`. Siden ligger på `localhost:8787/dagbog/`. `npm test` kører testene.
