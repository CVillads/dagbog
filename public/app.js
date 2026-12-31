// Dagbogens sider. Tallene regnes ud i beregn.js; her tegnes de.
{
const B = Beregn;
// Mål, der gælder, indtil du retter dem på siden Mål. En måned er vundet, når denne andel af dagene er rigtige.
const STANDARD = { 'cykling-2027': 10000, 'styrke-2027': 3, maaned: 80 };
const VANER = { soevn: ['Sov mindst 7 timer', 'soevn'], bevaegelse: ['Bevægede mig', 'traening'], maal: ['Arbejdede mod et mål', 'projekter'], skaerm: ['Højst en time med spil og skærm', 'skaerm'] };
const KAT = { arbejde: 'Arbejde', traening: 'Træning', projekter: 'Projekter og læring', socialt: 'Familie og venner', hjem: 'Hjem og indkøb', soevn: 'Søvn', fritid: 'Fritid', skaerm: 'Spil og skærm', transport: 'Transport', andet: 'Andet' };
const MDR = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
const DAGE = ['mandag', 'tirsdag', 'onsdag', 'torsdag', 'fredag', 'lørdag', 'søndag'];

const $ = id => document.getElementById(id), side = $('side'), dialog = $('dialog'), tip = $('tip');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = [0, 1, 2].map(n => new Intl.NumberFormat('da-DK', { maximumFractionDigits: n, minimumFractionDigits: n === 2 ? 2 : 0 }));
const n0 = x => nf[0].format(Math.round(x) || 0), n1 = x => nf[1].format(x);
const fast1 = x => x.toLocaleString('da-DK', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fortegn = (x, f) => (x > 0 ? '+' : x < 0 ? '−' : '') + f(Math.abs(x));
const varighed = m => { m = Math.round(m); const t = Math.floor(m / 60), r = m % 60; return t && r ? `${t} t ${r} min` : t ? `${t} t` : `${r} min`; };
const dag = d => +d.slice(8), md = d => MDR[+d.slice(5, 7) - 1], stor = s => s[0].toUpperCase() + s.slice(1);
const kort = d => `${dag(d)}. ${md(d).slice(0, 3)}`, lang = d => `${DAGE[B.ugedag(d)]} den ${dag(d)}. ${md(d)}`;
const antal = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;

let eksempel = document.documentElement.hasAttribute('data-eksempel'), raa = null, D = null, idag = '', aar = '', maalaar = '';
let slags = 'uge', valgt = '', dagValgt = '', kladde = null; // kladde: dagens ord, der endnu ikke er gemt

function klargoer() {
  for (const l of ['tid', 'aktiviteter', 'vaegt', 'ugenoter', 'dagsnoter', 'maal', 'tal']) raa[l] ||= [];
  const akt = B.udenDubletter(raa.aktiviteter);
  const poster = B.tidsposter(raa.tid, akt);
  const start = [...raa.tid, ...raa.dagsnoter].map(p => p.dato).sort()[0];
  D = { akt, tid: raa.tid, poster, start, vaner: B.vaner(poster, raa.dagsnoter), vaegt: B.vaegt(raa.vaegt), noter: Object.fromEntries(raa.ugenoter.map(n => [n.id, n.tekst])) };
}
const ikkeInde = () => Object.assign(new Error('Du er ikke logget ind længere.'), { ude: true });
async function api(o) {
  const r = await fetch('api/data', { ...o, credentials: 'same-origin', cache: 'no-store' });
  if (r.status === 401) throw ikkeInde();
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error || 'Serveren svarede ikke som ventet.');
  return j;
}
async function gem(krop) {
  if (!eksempel) {
    const r = await api({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(krop) });
    if (r.afvist.length) throw new Error(stor(r.afvist[0].fejl) + '.');
    raa = await api();
  } else {
    for (const p of krop.tid || []) raa.tid = [...raa.tid.filter(q => q.id !== p.id), { ...p, minutter: p.start && p.slut ? ((B.min(p.slut) - B.min(p.start) + 1440) % 1440 || 1440) : p.minutter }];
    for (const p of krop.aktiviteter || []) raa.aktiviteter = [...raa.aktiviteter.filter(q => q.id !== p.id), p];
    for (const p of krop.dagsnoter || []) { const f = raa.dagsnoter.find(q => q.dato === p.dato) || {}; raa.dagsnoter = [...raa.dagsnoter.filter(q => q !== f), { ...f, ...p, vaner: { ...f.vaner, ...p.vaner } }]; }
    for (const l of ['maal', 'tal']) for (const p of krop[l] || []) raa[l] = [...raa[l].filter(q => q.id !== p.id), p];
    for (const p of krop.vaegt || []) raa.vaegt = [...raa.vaegt.filter(q => q.dato !== p.dato), p];
    for (const p of krop.slet || []) raa[p.slags] = raa[p.slags].filter(q => (q.id ?? q.dato) !== p.id);
  }
  klargoer(); tegn();
}
async function start() {
  if (eksempel) { idag = Eksempel.idag; raa = structuredClone(Eksempel.data); }
  else {
    idag = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' });
    try { raa = await api(); } catch (e) {
      if (e.ude) { location.href = '/dagbog/log-ind'; return; }
      side.innerHTML = `<h1>Dagbogen kunne ikke hentes</h1><p class="lede">${esc(e.message)}</p><p><button class="knap" data-goer="igen">Prøv igen</button></p>`; return;
    }
  }
  aar = idag.slice(0, 4); maalaar = aar < '2027' ? '2027' : aar; valgt = dagValgt = idag;
  const fejl = Object.entries(raa.status || {}).filter(([, s]) => s.fejl).map(([n, s]) => `${stor(n)} kunne ikke hentes (${s.fejl}). Seneste gode hentning: ${s.ok ? kort(s.ok.slice(0, 10)) : 'ingen endnu'}.`);
  const b = $('besked');
  b.textContent = eksempel ? `Eksempel med opdigtede tal, vist som om det er ${lang(idag)} ${aar}.` : fejl.join(' ');
  b.hidden = !b.textContent;
  klargoer(); tegn();
}

// --- Grafer. Hver graf tegnes i sin egen bredde, og en usynlig kolonne pr. punkt giver tallene ved berøring.
const grafer = {};
const graf = (id, hoejde, tegner, navn) => { grafer[id] = { hoejde, tegner, navn }; return `<div class="graf" data-graf="${id}" style="height:${hoejde}px"></div>`; };
const linje = pkt => 'M' + pkt.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('L');
const trin = max => { const r = max / 4, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= r); };
const obs = new ResizeObserver(l => l.forEach(e => tegnGraf(e.target)));
function tegnGraf(el) {
  const g = grafer[el.dataset.graf], w = el.clientWidth; if (!g || !w) return;
  el.innerHTML = `<svg viewBox="0 0 ${w} ${g.hoejde}" height="${g.hoejde}" role="img" aria-label="${esc(g.navn)}">${g.tegner(w, g.hoejde)}</svg>`;
}

function cykelgraf(w, h) {
  const m = B.maal(D.akt, 'cykling', aar, maalFor('cykling'), idag), data = B.akkumuleret(D.akt, 'cykling', aar, idag);
  const v = 48, o = 16, bund = h - 26, hoejre = w - 14, top = Math.max(m.M, m.d >= 14 ? m.prognose : m.A, 100) * 1.1;
  const x = d => v + d / m.D * (hoejre - v), y = k => bund - k / top * (bund - o), t = trin(top);
  let s = '';
  for (let k = 0; k <= top; k += t) s += `<line class="gitter" x1="${v}" x2="${hoejre}" y1="${y(k)}" y2="${y(k)}"/><text x="${v - 8}" y="${y(k) + 4}" text-anchor="end">${n0(k)}</text>`;
  MDR.forEach((n, i) => { if (w > 620 || i % 3 === 0) s += `<text x="${x(B.dage(aar + '-01-01', `${aar}-${String(i + 1).padStart(2, '0')}-01`))}" y="${h - 6}">${n.slice(0, 3)}</text>`; });
  if (m.M) s += `<path class="plan" d="M${x(0)} ${y(0)}L${x(m.D)} ${y(m.M)}"/><text class="halo" x="${x(m.D)}" y="${y(m.M * (w > 600 ? .66 : .3))}" text-anchor="end">Jævn plan til ${n0(m.M)} km</text>`;
  if (m.A && m.d >= 14 && m.d < m.D) s += `<path class="plan" style="stroke:var(--cykling)" d="M${x(m.d)} ${y(m.A)}L${x(m.D)} ${y(m.prognose)}"/><text class="halo" x="${x(m.D) - 8}" y="${y(Math.max(m.prognose, m.M)) - 10}" text-anchor="end">Prognose ${n0(m.prognose)} km</text>`;
  s += `<path class="streg" stroke="var(--cykling)" d="${linje([[x(0), y(0)], ...data.map((p, i) => [x(i + 1), y(p.sum)])])}"/>`;
  s += `<circle cx="${x(m.d)}" cy="${y(m.A)}" r="6" fill="var(--cykling)" stroke="var(--paper)" stroke-width="2"/><text class="staerk" x="${x(m.d) - 10}" y="${y(m.A) - 14}" text-anchor="${m.d / m.D > .15 ? 'end' : 'start'}">${n0(m.A)} km</text>`;
  const b = (hoejre - v) / m.D;
  return s + data.map((p, i) => `<rect class="fang" x="${x(i)}" y="${o}" width="${b}" height="${bund - o}" data-tip="${stor(lang(p.dato))}\n${n0(p.sum)} km i alt${p.dag ? `, ${n1(p.dag)} km den dag` : ''}${m.M ? `\nPlanen siger ${n0(m.M * (i + 1) / m.D)} km` : ''}"/>`).join('');
}
const ugesoejler = (type, maal) => (w, h) => {
  const uger = B.uger(D.akt, aar + '-01-01', idag), v = 40, o = 22, bund = h - 26, top = Math.max(...uger.map(u => u[type]), maal || 0, 10) * 1.08, t = trin(top);
  const y = k => bund - k / top * (bund - o), b = (w - v) / Math.max(uger.length, 12), br = Math.min(26, b - 2);
  let s = '';
  for (let k = 0; k <= top; k += t) s += `<line class="gitter" x1="${v}" x2="${w}" y1="${y(k)}" y2="${y(k)}"/><text x="${v - 8}" y="${y(k) + 4}" text-anchor="end">${n0(k)}</text>`;
  uger.forEach((u, i) => {
    const x = v + i * b + (b - br) / 2, y1 = y(u[type]), r = Math.min(4, bund - y1), igang = B.plus(u.mandag, 6) > idag;
    if (u[type]) s += `<path fill="var(--${type})" ${igang ? 'opacity=".5"' : ''} d="M${x} ${bund}V${y1 + r}q0 ${-r} ${r} ${-r}h${br - 2 * r}q${r} 0 ${r} ${r}V${bund}z"/>`;
    if (i % Math.ceil(34 / b) === 0) s += `<text x="${x + br / 2}" y="${h - 6}" text-anchor="middle">${+u.id.slice(6)}</text>`;
    s += `<rect class="fang" x="${v + i * b}" y="${o}" width="${b}" height="${bund - o}" data-tip="Uge ${+u.id.slice(6)}, fra ${kort(u.mandag)}${igang ? ' (i gang)' : ''}\n${n1(u[type])} km"/>`;
  });
  if (maal) s += `<path class="plan" style="pointer-events:none" d="M${v} ${y(maal)}H${w}"/>`;
  return s;
};
const vaegtgraf = dage => (w, h) => {
  const l = D.vaegt.filter(p => p.dato > B.plus(idag, -dage) && p.dato <= idag); if (!l.length) return '';
  const v = 40, o = 12, bund = h - 26, alle = l.flatMap(p => [p.kg, p.snit]), lo = Math.floor(Math.min(...alle) - .3), hi = Math.ceil(Math.max(...alle) + .3);
  const fra = l[0].dato, n = Math.max(1, B.dage(fra, idag)), x = d => v + 6 + B.dage(fra, d) / n * (w - v - 16), y = k => bund - (k - lo) / (hi - lo) * (bund - o);
  let s = '';
  for (let k = lo; k <= hi; k += Math.max(1, Math.ceil((hi - lo) / 5))) s += `<line class="gitter" x1="${v}" x2="${w}" y1="${y(k)}" y2="${y(k)}"/><text x="${v - 8}" y="${y(k) + 4}" text-anchor="end">${k}</text>`;
  s += l.map(p => `<circle cx="${x(p.dato)}" cy="${y(p.kg)}" r="4" fill="var(--vaegt)" opacity=".35"/>`).join('');
  s += `<path class="streg" stroke="var(--vaegt)" d="${linje(l.map(p => [x(p.dato), y(p.snit)]))}"/>`;
  s += `<text x="${v}" y="${h - 6}">${kort(fra)}</text><text x="${w}" y="${h - 6}" text-anchor="end">${kort(idag)}</text>`;
  const b = Math.max(6, (w - v) / n);
  return s + l.map(p => `<rect class="fang" x="${x(p.dato) - b / 2}" y="${o}" width="${b}" height="${bund - o}" data-tip="${stor(lang(p.dato))}\n${fast1(p.kg)} kg, 7-dages snit ${fast1(p.snit)} kg"/>`).join('');
};
function styrkeprikker(antalUger) {
  const m = maalFor('styrke') || 3, uger = B.uger(D.akt, B.plus(idag, -7 * (antalUger - 1)), idag);
  return `<div class="prikker">${uger.map(u => `<span role="img" aria-label="Uge ${+u.id.slice(6)}: ${antal(u.styrke, 'pas', 'pas')}" data-tip="Uge ${+u.id.slice(6)}, fra ${kort(u.mandag)}\n${antal(u.styrke, 'styrkepas', 'styrkepas')} af ${m}"><small>${+u.id.slice(6)}</small>${Array.from({ length: Math.max(m, u.styrke) }, (_, i) => `<i class="${i < u.styrke ? 'paa' : ''}"></i>`).join('')}</span>`).join('')}</div>`;
}
const orden = kat => Object.keys(KAT).filter(k => kat[k]);
const stak = (poster, loft = 0) => { const s = B.prKategori(poster), sum = B.sum(poster, p => p.minutter); return `<span class="stak">${orden(s).map(k => `<i style="--k:var(--${k});flex:${s[k]}" data-tip="${KAT[k]}\n${varighed(s[k])}"></i>`).join('')}${loft > sum ? `<b style="flex:${loft - sum}"></b>` : ''}</span>`; };
function fordeling(nu, sidst) {
  const alt = nu.minutter; if (!alt) return '<p class="daemp">Der er ikke logget tid i perioden endnu.</p>';
  let a = -Math.PI / 2;
  const buer = orden(nu.kat).map(k => {
    const v = nu.kat[k] / alt * 2 * Math.PI, til = a + Math.min(v, 6.283), p = (r, t) => `${(100 + r * Math.cos(t)).toFixed(2)} ${(100 + r * Math.sin(t)).toFixed(2)}`, st = v > Math.PI ? 1 : 0;
    const d = `M${p(96, a)}A96 96 0 ${st} 1 ${p(96, til)}L${p(58, til)}A58 58 0 ${st} 0 ${p(58, a)}Z`; a += v;
    return `<path d="${d}" fill="var(--${k})" stroke="var(--paper)" stroke-width="2" data-tip="${KAT[k]}\n${varighed(nu.kat[k])}, ${n0(nu.kat[k] / alt * 100)} %"/>`;
  }).join('');
  return `<div class="fordeling"><svg viewBox="0 0 200 200" role="img" aria-label="Fordeling af ${varighed(alt)}">${buer}<text x="100" y="104" text-anchor="middle">${n0(alt / 60)} t</text><text class="u" x="100" y="124" text-anchor="middle">logget</text></svg>
    <table><thead><tr><th>Kategori</th><th>Tid</th><th>Andel</th>${sidst ? '<th>Ændring</th>' : ''}</tr></thead><tbody>${orden(nu.kat).sort((x, y) => nu.kat[y] - nu.kat[x]).map(k => `<tr><td><i style="--k:var(--${k})"></i>${KAT[k]}</td><td>${varighed(nu.kat[k])}</td><td>${n0(nu.kat[k] / alt * 100)} %</td>${sidst ? `<td>${sidst.minutter ? fortegn(Math.round(nu.kat[k] - (sidst.kat[k] || 0)), varighed) : '–'}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

// --- Siderne
const noegletal = l => `<dl class="noegle">${l.filter(Boolean).map(([t, v]) => `<div><dt>${t}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
function cykeltekst() {
  const M = maalFor('cykling'), m = B.maal(D.akt, 'cykling', aar, M || 0, idag);
  if (!M) return { m, titel: `${n0(m.A)} km på cyklen i ${aar}`, under: maalFor('cykling', +aar + 1) ? `Målet på ${n0(maalFor('cykling', +aar + 1))} km begynder 1. januar ${+aar + 1}.` : '' };
  const f = Math.round(m.foran);
  return { m, titel: m.A >= M ? `Målet er nået: ${n0(m.A)} km på cyklen` : f === 0 ? `${n0(m.A)} km på cyklen, præcis efter planen` : `${n0(m.A)} km på cyklen, ${n0(Math.abs(f))} km ${f > 0 ? 'foran' : 'bagud for'} planen`,
    under: `Målet er ${n0(M)} km i ${aar}. ${m.d < m.D && m.A < M ? `Du skal køre ${n0(m.kraevetUge)} km om ugen resten af året.${m.d >= 28 ? ` De seneste fire uger har du kørt ${n0(m.tempoUge)} km om ugen.` : ''}` : ''}` };
}
function maalForklaring(m) {
  return `<details><summary>Sådan regnes det</summary>
    <p>Planen fordeler målet <i>M</i> = ${n0(m.M)} km jævnt over årets <i>D</i> = ${m.D} dage. Efter <i>d</i> = ${m.d} dage burde du altså have kørt</p>
    <p class="formel">P(d) = M · d / D = ${n0(m.M)} · ${m.d} / ${m.D} = ${n0(m.plan)} km</p>
    <p>Du har kørt <i>A</i> = ${n0(m.A)} km. Forskellen <i>A − P(d)</i> = ${fortegn(Math.round(m.foran), n0)} km er det, du er ${m.foran >= 0 ? 'foran' : 'bagud'}.</p>
    ${m.d < m.D ? `<p>Der mangler <i>M − A</i> = ${n0(Math.max(0, m.M - m.A))} km på <i>D − d</i> = ${m.D - m.d} dage. Pr. uge bliver det</p>
    <p class="formel">k = 7 · (M − A) / (D − d) = ${n0(m.kraevetUge)} km</p>
    ${m.d < 14 ? '<p>Prognosen kommer efter 14 dage. Før det siger et par ture for lidt om hele året.</p>' : `<p>Prognosen lader dit tempo fra de seneste ${Math.min(28, m.d)} dage, <i>t</i> = ${n1(m.tempoUge / 7)} km om dagen, fortsætte resten af året:</p>
    <p class="formel">Prognose = A + t · (D − d) = ${n0(m.A)} + ${n1(m.tempoUge / 7)} · ${m.D - m.d} ≈ ${n0(m.prognose)} km</p>
    <p>Prognosen kender ikke årstiderne. Kører du mere om sommeren end om vinteren, er den for lav først på året og for høj sidst på sommeren. Af samme grund er det normalt at ligge lidt bagud for en jævn plan i marts.</p>`}` : ''}</details>`;
}
function vaegttekst() {
  const l = D.vaegt.filter(p => p.dato <= idag), s = l[l.length - 1], h = B.haeldning(l, idag);
  return { s, h, retning: h == null ? 'Retningen kan vises efter to uger med målinger.' : Math.abs(h) < .05 ? 'Stabil de seneste fire uger.' : `${h < 0 ? 'Falder' : 'Stiger'} med ${nf[2].format(Math.abs(h))} kg om ugen de seneste fire uger.` };
}
// De seneste 7 hele dage mod de 4 uger før, i timer om dagen.
function storeBillede() {
  const a = B.prDag(D.poster, B.plus(idag, -7), B.plus(idag, -1)), b = B.prDag(D.poster, B.plus(idag, -35), B.plus(idag, -8));
  if (!a.dage) return `<section class="ark"><h2>Det store billede</h2><p class="daemp">Når du har logget et par dage, kan du her se, hvad tiden går med, og hvad der ændrer sig fra uge til uge.</p></section>`;
  const l = Object.keys(KAT).filter(k => a.kat[k] || b.kat[k]).sort((x, y) => (a.kat[y] || 0) - (a.kat[x] || 0)), top = Math.max(...l.map(k => a.kat[k] || 0));
  const stoerst = b.dage && l.map(k => [k, (a.kat[k] || 0) - (b.kat[k] || 0)]).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
  return `<section class="ark"><h2>Det store billede</h2><p class="lille">Tid om dagen i snit de seneste 7 hele dage${b.dage ? ', og ændringen mod de 4 uger før' : ''}. Kun dage, du har logget, tæller med.</p>
    ${stoerst && Math.abs(stoerst[1]) >= 5 ? `<p>Den største ændring er ${KAT[stoerst[0]].toLowerCase()}: ${varighed(Math.abs(stoerst[1]))} ${stoerst[1] > 0 ? 'mere' : 'mindre'} om dagen.</p>` : ''}
    <div class="billede">${l.map(k => `<span>${KAT[k]}</span><span class="bjaelke"><i style="--k:var(--${k});width:${(a.kat[k] || 0) / top * 100}%"></i></span><b>${varighed(a.kat[k] || 0)}</b><small>${b.dage ? fortegn(Math.round((a.kat[k] || 0) - (b.kat[k] || 0)), varighed) : ''}</small>`).join('')}</div></section>`;
}
const maalFor = (id, y = aar) => { const n = id === 'maaned' ? id : `${id}-${y}`; return raa.maal.find(m => m.id === n)?.vaerdi ?? STANDARD[n] ?? 0; };
const andel = () => Math.min(100, maalFor('maaned')) / 100;

// Månedens overskrift. En off-dag er til at bære, så den siger, hvad der stadig kan nås, og aldrig, hvad der gik tabt.
function maanedstekst(m) {
  const navn = MDR[+m.fra.slice(5, 7) - 1], N = stor(navn), igaar = raa.dagsnoter.find(n => n.dato === B.plus(idag, -1))?.dom, nu = raa.dagsnoter.find(n => n.dato === idag)?.dom;
  const naeste = MDR[+B.plus(m.til, 1).slice(5, 7) - 1], tal = `${antal(m.rigtige, 'rigtig dag', 'rigtige dage')} og ${antal(m.off, 'off-dag', 'off-dage')} indtil nu.`;
  const igen = igaar === 'off' && !nu ? ' I går var en off-dag, og det er fint. I dag er en ny.' : nu === 'off' ? ' I dag blev en off-dag. I morgen er en ny.' : '';
  if (m.kort) return [`${stor(naeste)} er din første hele måned`, `Brug resten af ${navn} på at komme i gang.${m.rigtige + m.off ? ' ' + tal : ''}${igen}`];
  if (!(m.rigtige + m.off)) return [`${N} er åben`, `Målet er ${m.K} rigtige dage ud af ${m.N}. Der er altså plads til ${m.N - m.K} off-dage.${igen}`];
  if (m.status === 'vundet') return [`Du har vundet ${navn}`, `${tal} Resten af måneden er bonus.${igen}`];
  if (m.status === 'tabt') return [`Hver rigtig dag tæller stadig`, `${tal} ${N} når ikke målet på ${m.K}, men en stærk slutning er den bedste start på ${naeste}.${igen}`];
  return [m.rigtige >= (m.rigtige + m.off) * andel() ? `Du er ved at vinde ${navn}` : `${N} kan stadig vindes`,
    `${tal} ${m.maaTabe ? `Der er plads til ${antal(m.maaTabe, 'off-dag', 'off-dage')} mere, og du vinder stadig måneden.` : `Er resten af dagene rigtige, vinder du måneden.`}${igen}`];
}

// Skoven: ét træ pr. dag. Højden følger antallet af holdte vaner.
function skov(m, lille) {
  const domme = Object.fromEntries(raa.dagsnoter.map(n => [n.dato, n])), ud = [];
  for (let d = m.fra; d <= m.til; d = B.plus(d, 1)) {
    const n = domme[d], dom = n?.dom, v = Object.values(D.vaner(d)).filter(Boolean).length, frem = d > idag, h = 46 + v * 11, w = 15 + v * 1.6, x = 25;
    const tegning = dom === 'rigtig' ? `<path d="M${x} 100V${100 - h * .3}" stroke="var(--text)" stroke-width="3"/><path d="M${x} ${96 - h}l${w * .72} ${h * .4}h${-w * .24}l${w * .52} ${h * .42}h${-w * 2}l${w * .52} ${-h * .42}h${-w * .24}z" fill="${v > 2 ? 'var(--hjem)' : '#4fae7c'}"/>`
      : dom === 'off' ? `<path d="M${x - 5} 100v-9h10v9z" fill="#b79f7c"/><ellipse cx="${x}" cy="91" rx="5" ry="2.200" fill="#dcc9a8"/>`
      : `<circle cx="${x}" cy="95" r="${frem ? 2.5 : 4}" fill="${frem ? 'var(--line)' : 'none'}" stroke="${frem ? 'none' : 'var(--text-2)'}" stroke-width="1.500"/>`;
    const tekst = `${stor(lang(d))}: ${dom === 'rigtig' ? `rigtig dag, ${v} af 4 vaner` : dom === 'off' ? 'off-dag' : frem ? 'kommer' : 'ikke afgjort'}`;
    const svg = `<svg viewBox="0 0 50 102" aria-hidden="true">${tegning}</svg>`;
    ud.push(lille ? svg : `<button ${frem ? 'disabled' : ''} class="${d === idag ? 'nu' : ''} ${d === dagValgt ? 'valgt' : ''}" data-dag="${d}" data-tip="${tekst}" aria-label="${tekst}">${svg}<span>${dag(d)}</span></button>`);
  }
  return `<div class="traeer ${lille ? 'smaa' : ''}">${ud.join('')}</div>`;
}
function dagkort() {
  const n = raa.dagsnoter.find(x => x.dato === dagValgt) || {}, v = D.vaner(dagValgt), p = B.imellem(D.poster, dagValgt, dagValgt), i = dagValgt === idag;
  return `<section class="ark" id="dagkort"><h2>${i ? 'I dag' : stor(lang(dagValgt))}</h2>
    <p class="lille">${p.length ? `${varighed(B.sum(p, x => x.minutter))} logget.` : 'Ingen tid logget.'} <button class="link" data-goer="ny">Tilføj tid</button>${i ? '' : ' · <button class="link" data-dag="' + idag + '">Til i dag</button>'}</p>
    ${i && D.start < idag && !raa.dagsnoter.find(x => x.dato === B.plus(idag, -1))?.dom ? `<p class="note">I går er ikke afgjort endnu. <button class="link" data-dag="${B.plus(idag, -1)}">Gå til i går</button></p>` : ''}
    <div class="dom" role="group" aria-label="Hvordan var dagen?"><button data-dom="rigtig" aria-pressed="${n.dom === 'rigtig'}">Rigtig dag</button><button data-dom="off" aria-pressed="${n.dom === 'off'}">Off-dag</button></div>
    <div class="vaner">${Object.entries(VANER).map(([k, [navn, farve]]) => `<button role="checkbox" aria-checked="${v[k] === true}" data-vane="${k}" style="--k:var(--${farve})"><i></i>${navn}</button>`).join('')}</div>
    <form id="ord"><label for="f-ord">Dagens ord</label><textarea id="f-ord" maxlength="8000" rows="3" placeholder="Hvad skete der? Hvad vil du huske?">${esc(kladde ?? n.tekst ?? '')}</textarea><button class="knap stille">Gem</button></form><p class="fejl" id="ord-fejl" role="alert" hidden></p></section>`;
}
function vanekort(m) {
  const til = m.til < idag ? m.til : idag, dage = []; for (let d = m.start; d <= til; d = B.plus(d, 1)) dage.push(D.vaner(d));
  const rigtigeVaner = Object.entries(VANER).map(([k, [navn, farve]]) => ({ k, navn, farve, n: dage.filter(v => v[k]).length }));
  return `<section class="ark"><h2>Vanerne bag</h2><p class="lille">Dage i ${MDR[+m.fra.slice(5, 7) - 1]}, hvor du holdt dem${m.start > m.fra ? `, regnet fra den ${dag(m.start)}.` : '.'} Søvn, bevægelse, mål og skærm krydses selv af, når din logning viser det.</p>
    <div class="billede vane">${rigtigeVaner.map(v => `<span>${v.navn}</span><b>${v.n} af ${dage.length}</b><span class="bjaelke bund2"><i style="--k:var(--${v.farve});width:${v.n / dage.length * 100}%"></i></span>`).join('')}</div></section>`;
}

const kr = x => n0(x) + ' kr.', km = x => n0(x) + ' km';
const MAALLISTE = [
  { id: 'cykling', navn: 'Cykling', enhed: 'Kilometer på et år', vis: km, farve: 'cykling', side: 'traening', kilde: 'Kommer fra Garmin, når den er koblet på. Du kan også skrive dine ture ind.' },
  { id: 'styrke', navn: 'Styrketræning', enhed: 'Pas pr. uge', vis: x => `${n0(x)} pas`, farve: 'styrke', side: 'traening', kilde: 'Kommer fra Hevy, når den er koblet på. Du kan også skrive dine pas ind.' },
  { id: 'loeb', navn: 'Løb', enhed: 'Kilometer på et år', vis: km, farve: 'loeb', side: 'traening', kilde: 'Kommer fra Garmin, når den er koblet på. Du kan også skrive dine ture ind.' },
  { id: 'skridt', navn: 'Skridt', enhed: 'Skridt på et år', vis: n0, farve: 'hjem', manuel: true, kilde: 'Kommer fra Garmin, når den er koblet på. Du kan også skrive dem ind.' },
  { id: 'opsparing', navn: 'Sparet op', enhed: 'Kroner på et år', vis: kr, farve: 'fritid', manuel: true, kilde: 'Skriv ind, når du sætter penge til side.' },
  { id: 'maaned', navn: 'Rigtige dage', enhed: 'Procent af månedens dage, der skal være rigtige', vis: x => `${n0(x)} %`, farve: 'hjem', side: 'aar', kilde: 'Afgør dagen på Overblik.' },
];
function maalstatus(g) {
  const mm = maalFor(g.id, maalaar), d = B.maal([], '', maalaar, 1, idag), akt = D.akt.filter(p => p.dato.startsWith(maalaar) && p.dato <= idag && p.type === g.id);
  if (g.id === 'maaned') {
    const m = B.maaned(raa.dagsnoter, idag.slice(0, 7), idag, andel()), n = m.rigtige + m.off;
    return { ...g, maal: mm, vaerdi: n ? m.rigtige / n * 100 : null, plan: mm / 100, af: 'mål', tekst: `${m.rigtige} rigtige ud af ${antal(n, 'afgjort dag', 'afgjorte dage')} i ${MDR[+idag.slice(5, 7) - 1]}.` };
  }
  if (g.id === 'styrke') return { ...g, maal: mm, vaerdi: akt.length ? B.uger(D.akt, idag, idag)[0].styrke : null, under: 'i denne uge', tekst: `I denne uge. ${antal(akt.length, 'pas', 'pas')} i alt i ${maalaar}.` };
  const poster = g.manuel ? raa.tal.filter(t => t.maal === g.id && t.dato.startsWith(maalaar) && t.dato <= idag) : akt;
  const v = poster.length ? B.sum(poster, p => g.manuel ? p.vaerdi : p.km) : null, f = v - mm * d.plan, md0 = B.sum(poster.filter(p => p.dato.startsWith(idag.slice(0, 7))), p => g.manuel ? p.vaerdi : p.km);
  return { ...g, maal: mm, vaerdi: v, plan: mm ? d.plan : null, under: `i ${maalaar}`, tekst: `${g.vis(md0)} i ${MDR[+idag.slice(5, 7) - 1]}.${mm ? ` ${g.vis(Math.abs(f))} ${f >= 0 ? 'foran' : 'bagud for'} en jævn plan.` : ''}` };
}
const sider = {
  overblik() {
    const ym = idag.slice(0, 7), m = B.maaned(raa.dagsnoter, ym, idag, andel()), claude = Object.keys(D.noter).sort().pop();
    const [titel, under] = maanedstekst(m), tom = !eksempel && !raa.tid.length && !raa.dagsnoter.length;
    return `<h1>${titel}</h1><p class="lede">${under}</p>
      <section class="skov" aria-label="Månedens dage">${skov(m)}</section>
      <p class="lille midt">Hvert træ er en rigtig dag, og det bliver højere, jo flere vaner du holdt. En off-dag er kun en lille stub. Tryk på en dag for at skrive om den.</p>
      ${tom ? '<p class="midt"><button class="knap stille" data-goer="eksempel">Se siden med eksempeltal</button></p>' : ''}
      <div class="to skaev">${dagkort()}${vanekort(m)}</div>
      ${storeBillede()}
      ${claude ? `<section class="ark"><h2>Claude om uge ${+claude.slice(6)}</h2><p>${esc(D.noter[claude])}</p></section>` : ''}`;
  },
  aar() {
    const alle = MDR.map((_, i) => B.maaned(raa.dagsnoter, `${aar}-${String(i + 1).padStart(2, '0')}`, idag, andel())), vundet = alle.filter(m => m.status === 'vundet' && !m.kort).length;
    const rigtige = B.sum(alle, m => m.rigtige), off = B.sum(alle, m => m.off), c = B.comeback(raa.dagsnoter);
    if (maalaar > aar) { const d = B.dage(idag, maalaar + '-01-01'); return `<h1>${maalaar} begynder ${d === 1 ? 'i morgen' : `om ${d} dage`}</h1><p class="lede">Her får hvert træ sin plads, 12 måneder på én side. En måned er vundet, når ${n0(andel() * 100)} % af dagene er rigtige. I en måned med 31 dage er det ${Math.ceil(31 * andel())} rigtige dage, så der er plads til ${31 - Math.ceil(31 * andel())} off-dage.</p>`; }
    return `<h1>${antal(vundet, 'måned', 'måneder')} vundet i ${aar}</h1><p class="lede">En måned er vundet, når ${n0(andel() * 100)} % af dagene er rigtige.</p>
      ${noegletal([['Rigtige dage', rigtige], ['Off-dage', off], c.af && ['Kom igen dagen efter en off-dag', `${c.igen} af ${c.af}`]])}
      <div class="tre maaneder">${alle.map((m, i) => `<section class="ark ${m.fra > idag ? 'kommer' : ''}"><h2>${stor(MDR[i])}</h2><p class="lille">${m.fra > idag ? 'Venter' : m.rigtige + m.off ? `${m.rigtige} af ${m.N} dage rigtige${m.kort ? '' : { vundet: ', vundet', tabt: ', ikke vundet', uafgjort: ', ikke afgjort', aaben: '' }[m.status]}` : 'Ingen dage afgjort'}</p>${m.fra > idag ? '' : skov(m, true)}</section>`).join('')}</div>`;
  },
  maal() {
    const nu = MAALLISTE.map(maalstatus);
    return `<h1>Mål for ${maalaar}</h1><p class="lede">De store tal, der flytter sig langsomt. ${maalaar > aar ? 'Året begynder 1. januar, og tallene tæller derfra.' : 'Mærket på bjælken er der, hvor en jævn plan ville være i dag.'}</p>
      <div class="to">${nu.map(g => `<section class="ark"><h2>${g.navn}</h2>
        ${g.vaerdi == null ? `<p class="stort tomt">Ingen tal endnu</p><p class="lille">${g.maal ? `Målet er ${g.vis(g.maal)}${g.id === 'styrke' ? ' om ugen' : ''}. ` : ''}${g.kilde}</p>` : `<p class="stort">${g.vis(g.vaerdi)} <span>${g.maal ? `${g.af || 'af'} ${g.vis(g.maal)}` : g.under}</span></p>
        ${g.maal ? `<div class="spor" role="img" aria-label="${n0(g.vaerdi / g.maal * 100)} % af målet"><i style="--k:var(--${g.farve});width:${Math.max(0, Math.min(100, g.af ? g.vaerdi : g.vaerdi / g.maal * 100))}%"></i>${g.plan != null ? `<b style="left:${g.plan * 100}%"></b>` : ''}</div>` : ''}<p class="lille">${g.tekst || g.under}</p>`}
        <p class="knapper">${g.side === 'traening' ? '<button class="knap stille" data-goer="pas">Tilføj træning</button>' : g.manuel && maalaar === aar ? `<button class="knap stille" data-tal="${g.id}">Tilføj tal</button>` : ''}<button class="knap stille" data-maal="${g.id}">${g.maal ? 'Ret mål' : 'Sæt mål'}</button>${g.side ? `<a class="knap stille" href="#${g.side}">Se mere</a>` : ''}</p></section>`).join('')}</div>`;
  },
  traening() {
    const vej = '<p class="knapper"><button class="knap" data-goer="pas">Tilføj træning</button></p>';
    if (!D.akt.length) return `<h1>Træning</h1><p class="lede">Her er ingen træning endnu. Skriv din første tur eller dit første pas ind. Når Garmin og Hevy bliver koblet på, kommer det af sig selv.${maalFor('cykling', maalaar) ? ` Målet er ${n0(maalFor('cykling', maalaar))} km på cyklen i ${maalaar}.` : ''}</p>${vej}`;
    const c = cykeltekst(), m = c.m, iaar = D.akt.filter(p => p.dato.startsWith(aar) && p.dato <= idag), loeb = iaar.filter(p => p.type === 'loeb'), km = B.sum(loeb, p => p.km);
    const uger = B.uger(D.akt, aar + '-01-01', idag).filter(u => B.plus(u.mandag, 6) < idag && u.mandag >= aar + '-01-01'), sm = maalFor('styrke') || 3, naaet = uger.filter(u => u.styrke >= sm).length;
    const uge = B.uger(D.akt, idag, idag)[0];
    return `<h1>${c.titel}</h1><p class="lede">${c.under}</p>${vej}
      <section class="ark hero"><h2>Kilometer i alt i ${aar}</h2>${noegletal([['Denne uge', n0(uge.cykling) + ' km'], m.M && ['Skal nås pr. uge', n0(m.kraevetUge) + ' km'], m.M && m.d >= 14 && m.d < m.D && ['Prognose for året', n0(m.prognose) + ' km'], m.M && ['Af målet', n0(m.A / m.M * 100) + ' %']])}${graf('cykel', 340, cykelgraf, `Kørte kilometer i alt i ${aar}`)}${m.M ? maalForklaring(m) : ''}</section>
      <section class="ark"><h2>Cykling pr. uge</h2>${m.M ? `<p class="lille">Den stiplede linje er ${n0(m.jaevnUge)} km, det der skal køres pr. uge for at nå målet jævnt.</p>` : ''}${graf('cykel-uge', 230, ugesoejler('cykling', m.M && m.jaevnUge), 'Cykling pr. uge')}</section>
      <div class="to"><section class="ark"><h2>Løb pr. uge</h2><p class="stort">${n0(km)} km <span>på ${antal(loeb.length, 'tur', 'ture')} i ${aar}</span></p>${graf('loeb-uge', 200, ugesoejler('loeb'), 'Løb pr. uge')}</section>
      <section class="ark"><h2>Styrketræning</h2><p class="stort">${uger.length ? `${naaet} af ${uger.length} <span>hele uger med mindst ${sm} pas</span>` : `${uge.styrke} af ${sm} <span>pas i denne uge</span>`}</p><p class="lille">Én prik er ét pas. Denne uge: ${uge.styrke} af ${sm}.</p>${styrkeprikker(12)}</section></div>
      <section class="ark"><h2>Seneste aktiviteter</h2><div class="rul"><table><thead><tr><th>Dag</th><th style="text-align:left">Aktivitet</th><th>Km</th><th>Tid</th></tr></thead><tbody>${iaar.slice(-10).reverse().map(p => `<tr><td>${kort(p.dato)}</td><td style="text-align:left">${p.kilde === 'manuel' ? `<button class="link" data-pas="${esc(p.id)}">${esc(p.navn || B.NAVN[p.type])}</button>` : esc(p.navn || B.NAVN[p.type])}${p.indendoers ? ' <small>inde</small>' : ''}</td><td>${p.km ? n1(p.km) : ''}</td><td>${varighed(p.minutter)}</td></tr>`).join('')}</tbody></table></div></section>`;
  },
  vaegt() {
    const vej = '<p class="knapper"><button class="knap" data-tal="vaegt">Tilføj vægt</button></p>', v = vaegttekst(); if (!v.s) return `<h1>Vægt</h1><p class="lede">Her er ingen målinger endnu. Skriv dagens vægt ind, så tegner siden udviklingen og et roligt 7-dages snit.</p>${vej}`;
    const l = D.vaegt.filter(p => p.dato <= idag), foer = n => [...l].reverse().find(p => p.dato <= B.plus(idag, -n)), i28 = foer(28);
    return `<h1>${fast1(v.s.snit)} kg i snit den seneste uge</h1><p class="lede">${v.retning}</p>${vej}
      <section class="ark hero"><h2>Dag for dag</h2><p class="lille">Prikkerne er de enkelte målinger. Linjen er gennemsnittet af de seneste 7 dage.</p>${noegletal([['Seneste måling, ' + kort(v.s.dato), fast1(v.s.kg) + ' kg'], i28 && ['Snittet mod for 4 uger siden', fortegn(+(v.s.snit - i28.snit).toFixed(1), fast1) + ' kg']])}${graf('vaegt', 340, vaegtgraf(366), 'Vægt dag for dag')}
      <details><summary>Sådan regnes det</summary><p>Vægten svinger let et halvt til et helt kilo fra dag til dag på grund af væske og mad. Derfor er en enkelt måling mest støj. Snittet på dag <i>t</i> er gennemsnittet af de <i>n</i> målinger, der ligger inden for de seneste 7 dage:</p>
      <p class="formel">s(t) = (1/n) · Σ v(i)</p><p>Er målefejlene uafhængige med spredning σ, har snittet spredningen σ/√n. Med 7 målinger er støjen altså kun 1/√7 ≈ 38 % så stor.</p>
      <p>Hældningen er en lineær regression med mindste kvadraters metode over de seneste 28 dage, ganget med 7 for at få kg pr. uge:</p><p class="formel">b = 7 · Σ (x(i) − x̄)(v(i) − v̄) / Σ (x(i) − x̄)²</p></details></section>`;
  },
  tid() {
    const r = B.rapport(D, slags, valgt, idag), p = B.imellem(D.poster, r.fra, r.til);
    return `<h1>Hvad går tiden med?</h1>${vaelger(r, true)}
      <section class="ark"><h2>${{ uge: 'Ugen time for time', maaned: 'Måneden dag for dag', aar: 'Året måned for måned' }[slags]}</h2>${{ uge: ugekalender, maaned: maanedskalender, aar: aarskalender }[slags](r, p)}</section>
      <section class="ark"><h2>Fordelingen</h2><p class="lille">${daekning(r.nu)}</p>${fordeling(r.nu)}</section>`;
  },
  rapport() {
    const r = B.rapport(D, slags, valgt, idag), n = r.nu, s = r.sidst, sm = maalFor('styrke', r.fra.slice(0, 4)), ord = { uge: 'ugen', maaned: 'måneden', aar: 'året' }[slags], uger = Math.max(1, n.fraStart / 7);
    const mod = (a, b, f) => s.dage && b ? ` Det er ${a === b ? 'det samme som' : `${f(Math.abs(a - b))} ${a > b ? 'mere' : 'mindre'} end`} ${r.iGang ? `på samme tid i ${ord} før` : `${ord} før`}.` : '';
    const aars = r.fra.slice(0, 4), slut = n.til.startsWith(aars) ? n.til : `${aars}-12-31`, M = maalFor('cykling', aars), m = M && B.maal(D.akt, 'cykling', aars, M, slut);
    const v = D.vaegt.filter(p => p.dato < r.fra).pop(), noter = [];
    for (let d = B.mandag(r.fra); d <= n.til; d = B.plus(d, 7)) { const u = B.ugeId(d); if (D.noter[u] && (slags === 'uge' || B.plus(d, 3) >= r.fra && B.plus(d, 3) <= r.til)) noter.push([u, D.noter[u]]); }
    const ord7 = slags === 'aar' ? [] : B.imellem(raa.dagsnoter, r.fra, n.til).filter(x => x.tekst).sort((a, b) => a.dato.localeCompare(b.dato));
    const dd = B.imellem(raa.dagsnoter, r.fra, n.til).filter(x => x.dom), rd = dd.filter(x => x.dom === 'rigtig').length;
    const linjer = [
      dd.length && `${antal(rd, 'rigtig dag', 'rigtige dage')} og ${antal(dd.length - rd, 'off-dag', 'off-dage')}.${dd.length < n.fraStart ? ` ${antal(n.fraStart - dd.length, 'dag er', 'dage er')} ikke afgjort.` : ''}`,
      n.minutter && `Du har logget ${varighed(n.minutter)}. ${(k => k ? `Mest tid ud over søvn gik til ${KAT[k].toLowerCase()}, ${varighed(n.kat[k])}.` : '')(orden(n.kat).filter(k => k !== 'soevn').sort((a, b) => n.kat[b] - n.kat[a])[0])}`,
      (n.cykling || s.cykling) && `Du cyklede ${n1(n.cykling)} km.${mod(Math.round(n.cykling), Math.round(s.cykling), x => n0(x) + ' km')}${m ? ` ${r.iGang ? 'Lige nu er du' : 'Ved periodens slutning var du'} ${n0(Math.abs(m.foran))} km ${m.foran >= 0 ? 'foran' : 'bagud for'} planen.` : ''}`,
      (n.loeb || s.loeb) && `Du løb ${n1(n.loeb)} km.${mod(Math.round(n.loeb), Math.round(s.loeb), x => n0(x) + ' km')}`,
      (n.styrke || s.styrke) && `Du styrketrænede ${antal(n.styrke, 'gang', 'gange')}${sm ? slags === 'uge' ? `. Målet er ${sm}` : `, i snit ${n1(n.styrke / uger)} om ugen mod målet på ${sm}` : ''}.`,
      n.vaegt && v && `Vægten ${r.iGang ? 'er' : 'sluttede på'} ${fast1(n.vaegt)} kg i 7-dages snit, ${fortegn(+(n.vaegt - v.snit).toFixed(1), fast1)} kg siden ${ord} begyndte.`,
    ].filter(Boolean);
    return `<h1>${{ uge: 'Ugerapport', maaned: 'Månedsrapport', aar: 'Årsrapport' }[slags]}</h1>${vaelger(r)}
      ${r.fra > idag ? '<p class="lede">Perioden er ikke begyndt endnu.</p>' : `
      <section class="ark"><h2>Det vigtigste${r.iGang ? ' indtil nu' : ''}</h2>${linjer.length ? `<ul class="liste">${linjer.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="daemp">Der er ikke logget noget i perioden.</p>'}</section>
      ${noter.length ? `<section class="ark"><h2>Claudes ${noter.length > 1 ? 'noter' : 'note'}</h2>${noter.map(([u, t]) => `<p class="note">${noter.length > 1 ? `<b>Uge ${+u.slice(6)}</b>\n` : ''}${esc(t)}</p>`).join('')}</section>` : ''}
      ${ord7.length ? `<section class="ark"><h2>Dagens ord</h2>${ord7.map(x => `<p class="ord"><b>${stor(lang(x.dato))}${x.dom ? `, ${x.dom === 'off' ? 'off-dag' : 'rigtig dag'}` : ''}</b><br>${esc(x.tekst)}</p>`).join('')}</section>` : ''}
      <section class="ark"><h2>Tiden</h2><p class="lille">${daekning(n)} ${s.minutter ? `Ændringen er mod ${kort(s.fra)} til ${kort(s.til)}.${r.iGang ? ' Dagen i dag tæller med, selv om den ikke er slut.' : ''}` : ''}</p>${fordeling(n, s)}</section>`}`;
  },
};
const daekning = n => n.minutter ? `Der er logget noget på ${n.logget} af ${antal(n.fraStart, 'dag', 'dage')}, i alt ${n0(Math.min(100, n.minutter / (n.fraStart * 1440) * 100))} % af døgnets timer.` : '';
function vaelger(r, ny) {
  const navn = slags === 'uge' ? `Uge ${+B.ugeId(r.fra).slice(6)}, ${kort(r.fra)} til ${kort(r.til)}` : slags === 'maaned' ? `${stor(md(r.fra))} ${r.fra.slice(0, 4)}` : r.fra.slice(0, 4);
  return `<div class="vaelger"><div class="gruppe" role="group" aria-label="Periode">${[['uge', 'Uge'], ['maaned', 'Måned'], ['aar', 'År']].map(([k, n]) => `<button data-slags="${k}" aria-pressed="${k === slags}">${n}</button>`).join('')}</div>
    <div class="skift"><button class="rund" data-til="${r.foer}" aria-label="Forrige">←</button><strong>${navn}</strong><button class="rund" data-til="${r.efter}" aria-label="Næste" ${r.efter > idag ? 'disabled' : ''}>→</button></div>${ny ? '<button class="knap sidst" data-goer="ny">Tilføj tid</button>' : ''}</div>`;
}
const posttip = p => `${KAT[p.kategori]}: ${p.tekst}\n${p.start ? `kl. ${p.start}, ` : ''}${varighed(p.minutter)}`;
const post = (p, stil = '') => `<button class="post" style="--k:var(--${p.kategori});${stil}" data-post="${esc(p.id)}" data-tip="${esc(posttip(p))}" aria-label="${esc(posttip(p))}">${p.minutter >= 40 || !p.start ? `<span>${esc(p.tekst)}</span>` : ''}</button>`;
function ugekalender(r, p) {
  const dage = Array.from({ length: 7 }, (_, i) => B.plus(r.fra, i));
  // Poster over midnat deles, så resten vises den næste dag. Også søndagens fra ugen før.
  const dele = B.imellem(D.poster, B.plus(r.fra, -1), r.til).filter(x => x.start).flatMap(x => { const a = B.min(x.start), b = a + x.minutter; return [{ x, dato: x.dato, a, b: Math.min(b, 1440) }, b > 1440 && { x, dato: B.plus(x.dato, 1), a: 0, b: b - 1440 }].filter(Boolean); });
  return `<div class="kalender"><span></span>${dage.map((d, i) => `<span class="hoved ${d === idag ? 'idag' : ''}">${stor(DAGE[i].slice(0, 3))}<br><small>${dag(d)}.</small></span>`).join('')}
    <span></span>${dage.map(d => `<div class="loes">${p.filter(x => x.dato === d && !x.start).map(x => post(x)).join('')}</div>`).join('')}
    <div class="timer">${[3, 6, 9, 12, 15, 18, 21].map(t => `<span style="top:${t / 24 * 100}%">${t}</span>`).join('')}</div>${dage.map(d => `<div class="dag">${dele.filter(x => x.dato === d).map(x => post(x.x, `top:${x.a / 14.4}%;height:calc(${(x.b - x.a) / 14.4}% - 2px)`)).join('')}</div>`).join('')}</div>
    <p class="lille">Øverst står det, der er logget uden klokkeslæt. Tryk på en post for at se eller rette den.</p>`;
}
function maanedskalender(r, p) {
  let s = DAGE.map(d => `<b>${stor(d.slice(0, 3))}</b>`).join('') + '<span></span>'.repeat(B.ugedag(r.fra));
  for (let d = r.fra; d <= r.til; d = B.plus(d, 1)) s += `<button data-uge="${d}" aria-label="Se ugen med ${lang(d)}">${dag(d)}${d <= idag ? stak(p.filter(x => x.dato === d), 1440) : ''}</button>`;
  return `<div class="maaned">${s}</div>${forklaring(p)}`;
}
function aarskalender(r, p) {
  const aa = r.fra.slice(0, 4);
  return `<div class="aar">${MDR.map((n, i) => { const m = `${aa}-${String(i + 1).padStart(2, '0')}`, l = p.filter(x => x.dato.startsWith(m)); return m + '-01' > idag ? '' : `<button data-maaned="${m}-01">${stor(n)}</button>${stak(l)}<small>${n0(B.sum(l, x => x.minutter) / 60)} t</small>`; }).join('')}</div>${forklaring(p)}`;
}
const forklaring = p => `<p class="lille">${orden(B.prKategori(p)).map(k => `<span style="white-space:nowrap"><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--${k})"></i> ${KAT[k]}</span>`).join(' &nbsp;')}</p>`;

function tegn() {
  const navn = sider[location.hash.slice(1)] ? location.hash.slice(1) : 'overblik';
  document.querySelectorAll('.faner a').forEach(a => a.hash === '#' + navn ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  const f = document.querySelector('.faner'), nu = f.querySelector('[aria-current]'); f.scrollLeft = nu.offsetLeft - f.offsetLeft - (f.clientWidth - nu.offsetWidth) / 2;
  tip.hidden = true; obs.disconnect();
  side.innerHTML = sider[navn]();
  side.querySelectorAll('[data-graf]').forEach(el => { tegnGraf(el); obs.observe(el); });
}

// --- Tilføj, ret og slet tid
function aabnPas(p) {
  dialog.innerHTML = `<h2 id="dialog-titel">${p ? 'Ret træning' : 'Tilføj træning'}</h2><form data-pas="${esc(p?.id || '')}" data-ny="${p ? '' : 'ja'}">
    <label class="halv">Type<select id="f-type">${Object.entries(B.NAVN).map(([k, n]) => `<option value="${k}" ${k === p?.type ? 'selected' : ''}>${n === 'Træning' ? 'Andet' : n}</option>`).join('')}</select></label>
    <label class="halv">Dato<input id="f-dato" type="date" required max="${idag}" value="${p?.dato || idag}"></label>
    <label class="halv">Kilometer<input id="f-km" type="number" min="0" max="2000" step="any" inputmode="decimal" value="${p?.km ?? ''}"></label>
    <label class="halv">Minutter<input id="f-minutter" type="number" min="1" max="2880" step="1" inputmode="numeric" required value="${p?.minutter ?? ''}"></label>
    <label>Navn (kan udelades)<input id="f-navn" maxlength="200" value="${esc(p?.navn || '')}"></label>
    <p class="fejl" id="f-fejl" role="alert" hidden></p><div class="knapper"><button class="knap">Gem</button><button type="button" class="knap stille" data-goer="luk">Annullér</button>${p ? '<button type="button" class="knap stille" data-goer="slet">Slet</button>' : ''}</div></form>`;
  dialog.showModal();
}
function aabn(p) {
  if (p?.akt?.kilde === 'manuel') return aabnPas(p.akt);
  if (p?.fraApp) {
    dialog.innerHTML = `<h2 id="dialog-titel">${esc(p.tekst)}</h2><p>${stor(lang(p.dato))}${p.start ? `, kl. ${p.start}` : ''}<br>${varighed(p.minutter)}</p><p class="lille">Passet kommer fra din træningsapp og rettes der.</p><button class="knap" data-goer="luk">Luk</button>`;
  } else {
    const d = p?.dato || (location.hash === '#tid' ? (valgt < idag && slags === 'uge' ? valgt : idag) : dagValgt);
    dialog.innerHTML = `<h2 id="dialog-titel">${p ? 'Ret tid' : 'Tilføj tid'}</h2><form data-id="${esc(p?.id || '')}">
      <label>Hvad lavede du?<input id="f-tekst" required maxlength="300" value="${esc(p?.tekst || '')}"></label>
      <label class="halv">Kategori<select id="f-kategori">${Object.entries(KAT).map(([k, n]) => `<option value="${k}" ${k === p?.kategori ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="halv">Dato<input id="f-dato" type="date" required max="${idag}" value="${d}"></label>
      <label class="halv">Fra<input id="f-start" type="time" value="${p?.start || ''}"></label><label class="halv">Til<input id="f-slut" type="time" value="${p?.slut || ''}"></label>
      <label>Eller kun varighed i minutter<input id="f-minutter" type="number" min="1" max="1440" inputmode="numeric" value="${p && !p.slut ? p.minutter : ''}"></label>
      <p class="fejl" id="f-fejl" role="alert" hidden></p>
      <div class="knapper"><button class="knap">Gem</button><button type="button" class="knap stille" data-goer="luk">Annullér</button>${p ? `<button type="button" class="knap stille" data-goer="slet">Slet</button>` : ''}</div></form>`;
  }
  dialog.showModal();
}
side.addEventListener('input', e => { if (e.target.id === 'f-ord') kladde = e.target.value; });
side.addEventListener('submit', async e => {
  e.preventDefault();
  const tekst = $('f-ord').value.trim(), foer = kladde;
  try { kladde = null; await gem({ dagsnoter: [{ dato: dagValgt, tekst: tekst || null }] }); const k = side.querySelector('#ord button'); k.textContent = 'Gemt'; k.focus(); }
  catch (x) { kladde = foer; $('ord-fejl').textContent = x.message; $('ord-fejl').hidden = false; }
});
const visFejl = e => { const f = $('f-fejl'); if (f) { f.textContent = e.message; f.hidden = false; } };
function aabnTal(id, nyt) {
  const g = MAALLISTE.find(x => x.id === id) || { navn: 'Vægt' };
  dialog.innerHTML = `<h2 id="dialog-titel">${g.navn}: ${nyt ? 'tilføj tal' : 'mål'}</h2><form data-tal="${nyt ? id : ''}" data-maal="${nyt ? '' : id}">
    <label>${nyt ? { skridt: 'Antal skridt', opsparing: 'Beløb i kroner (minus, hvis du har brugt af det)', vaegt: 'Vægt i kg' }[id] : g.enhed}<input id="f-vaerdi" type="number" step="any" required ${nyt && id === 'opsparing' ? '' : id === 'vaegt' ? 'min="20" max="400"' : 'min="0"'} ${id === 'maaned' ? 'max="100"' : ''} value="${nyt ? '' : maalFor(id, maalaar) || ''}"></label>
    ${nyt ? `<label>Dato<input id="f-dato" type="date" required max="${idag}" value="${idag}"></label>` : ''}
    <p class="fejl" id="f-fejl" role="alert" hidden></p><div class="knapper"><button class="knap">Gem</button><button type="button" class="knap stille" data-goer="luk">Annullér</button></div></form>`;
  dialog.showModal();
}
dialog.addEventListener('submit', async e => {
  e.preventDefault();
  const { tal, maal, pas } = e.target.dataset;
  if (pas !== undefined) {
    const v = n => $('f-' + n).value.trim(), foer = raa.aktiviteter.find(p => p.id === pas);
    if (['cykling', 'loeb'].includes(v('type')) && !(+v('km') > 0)) return visFejl(new Error('Skriv, hvor mange kilometer det blev til.'));
    try {
      await gem({ aktiviteter: [{ start: foer?.start, id: pas || `manuel-${v('dato')}-${Date.now().toString(36)}`, dato: v('dato'), type: v('type'), kilde: 'manuel', minutter: +v('minutter'), km: v('km') ? +v('km') : undefined, navn: v('navn') || undefined }] });
      dialog.close();
    } catch (x) { visFejl(x); }
    return;
  }
  if (tal || maal) {
    const vaerdi = +$('f-vaerdi').value, dato = $('f-dato')?.value;
    try {
      await gem(tal === 'vaegt' ? { vaegt: [{ dato, kg: vaerdi, kilde: 'side' }] } : tal ? { tal: [{ id: tal === 'skridt' ? `skridt-${dato}` : `${tal}-${dato}-${Date.now().toString(36)}`, maal: tal, dato, vaerdi }] } : { maal: [{ id: maal === 'maaned' ? maal : `${maal}-${maalaar}`, vaerdi }] });
      dialog.close();
    } catch (x) { visFejl(x); }
    return;
  }
  const v = n => $('f-' + n).value.trim(), start = v('start') || undefined, slut = v('slut') || undefined, minutter = +v('minutter') || undefined;
  if (!(start && slut) && !minutter) return visFejl(new Error('Skriv enten fra og til eller en varighed.'));
  const p = { id: e.target.dataset.id || `tid-${v('dato')}-${Date.now().toString(36)}`, dato: v('dato'), kategori: v('kategori'), tekst: v('tekst'), start, slut, minutter: start && slut ? undefined : minutter, kilde: 'side' };
  try { await gem({ tid: [p] }); dialog.close(); } catch (x) { visFejl(x); }
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  const x = b.dataset;
  if (x.slags) { slags = x.slags; tegn(); side.querySelector(`[data-slags=${slags}]`)?.focus(); }
  else if (x.til) { valgt = x.til; tegn(); side.querySelector(`[aria-label="${b.getAttribute('aria-label')}"]`)?.focus(); }
  else if (x.dag) {
    // En ugemt tekst gemmes på sin egen dag, før siden skifter til en anden.
    if (kladde != null && x.dag !== dagValgt) { try { await gem({ dagsnoter: [{ dato: dagValgt, tekst: kladde.trim() || null }] }); } catch (f) { $('ord-fejl').textContent = f.message; $('ord-fejl').hidden = false; return; } }
    dagValgt = x.dag; kladde = null; tegn(); const k = $('dagkort'); k.scrollIntoView({ block: 'nearest' }); side.querySelector(`.traeer [data-dag="${x.dag}"]`)?.focus({ preventScroll: true }); }
  else if (x.dom || x.vane) {
    const paa = b.getAttribute(x.dom ? 'aria-pressed' : 'aria-checked') === 'true', soeg = x.dom ? `[data-dom=${x.dom}]` : `[data-vane=${x.vane}]`;
    try { await gem({ dagsnoter: [{ dato: dagValgt, ...(x.dom ? { dom: paa ? null : x.dom } : { vaner: { [x.vane]: !paa } }) }] }); side.querySelector(soeg)?.focus({ preventScroll: true }); }
    catch (f) { $('ord-fejl').textContent = f.message; $('ord-fejl').hidden = false; }
  }
  else if (x.pas) aabnPas(raa.aktiviteter.find(p => p.id === x.pas));
  else if (x.goer === 'pas') aabnPas();
  else if (x.tal || x.maal) aabnTal(x.tal || x.maal, !!x.tal);
  else if (x.uge) { slags = 'uge'; valgt = x.uge; tegn(); }
  else if (x.maaned) { slags = 'maaned'; valgt = x.maaned; tegn(); }
  else if (x.post) aabn(D.poster.find(p => p.id === x.post));
  else if (x.goer === 'ny') aabn();
  else if (x.goer === 'luk') dialog.close();
  else if (x.goer === 'igen') start();
  else if (x.goer === 'eksempel') { eksempel = true; start(); }
  else if (x.goer === 'slet') { try { const f = dialog.querySelector('form').dataset; await gem({ slet: [f.pas ? { slags: 'aktiviteter', id: f.pas } : { slags: 'tid', id: f.id }] }); dialog.close(); } catch (f) { visFejl(f); } }
});
const visTip = (el, x, y) => { tip.textContent = el.dataset.tip; tip.hidden = false; const b = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, x + 14)) + 'px'; tip.style.top = (y - b.height - 14 < 8 ? y + 18 : y - b.height - 14) + 'px'; };
const paaTip = e => { const el = e.target.closest?.('[data-tip]'); if (el && !dialog.open) visTip(el, e.clientX, e.clientY); else tip.hidden = true; };
document.addEventListener('pointermove', paaTip); document.addEventListener('pointerdown', paaTip);
document.addEventListener('focusin', e => { if (e.target.matches('[data-tip]:focus-visible')) { const r = e.target.getBoundingClientRect(); visTip(e.target, r.left, r.top); } });
document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });
addEventListener('hashchange', () => { if (raa) { tegn(); scrollTo(0, 0); side.focus({ preventScroll: true }); } });
// Står fanen åben hen over midnat, skifter siden selv til den nye dag. En ugemt tekst får lov at blive stående.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !eksempel && raa && kladde == null && !dialog.open && new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Copenhagen' }) !== idag) start();
});
start();
}
