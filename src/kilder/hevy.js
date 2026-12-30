// Hevys officielle API (kræver Hevy Pro). "events" giver både nye, rettede og slettede pas.
const dansk = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Copenhagen', dateStyle: 'short', timeStyle: 'short',
});

export async function hentHevy(noegle, fra, hent = fetch) {
  const aktiviteter = [];
  const slet = [];
  for (let side = 1, sider = 1; side <= sider; side++) {
    const svar = await hent(
      `https://api.hevyapp.com/v1/workouts/events?page=${side}&pageSize=10&since=${fra}T00:00:00Z`,
      { headers: { 'api-key': noegle, Accept: 'application/json' } },
    );
    if (!svar.ok) throw new Error(`Hevy svarede ${svar.status}`);
    const { events, page_count } = await svar.json();
    if (!Array.isArray(events)) throw new Error('Hevy: ukendt format på træningspas');
    sider = page_count;
    for (const e of events) {
      if (e.type === 'deleted') slet.push({ slags: 'aktiviteter', id: `hevy-${e.id.toLowerCase()}` });
      else aktiviteter.push(pas(e.workout));
    }
  }
  return { aktiviteter, slet };
}

function pas(w) {
  const [dato, start] = dansk.format(new Date(w.start_time)).split(' ');
  const ud = {
    id: `hevy-${w.id.toLowerCase()}`, dato, start, type: 'styrke', kilde: 'hevy',
    minutter: Math.max(1, Math.round((new Date(w.end_time) - new Date(w.start_time)) / 60000)),
  };
  if (w.title) ud.navn = w.title;
  return ud;
}
