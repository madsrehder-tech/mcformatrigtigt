
// SUPERMOTORCYKELKORT – live fra Wikidata SPARQL
// Felter: cc (P8628), power (P2109), vægt (P2067), topfart (P2052), moment (P2230), tank (— hvis ikke findes), billede (P18)
// Wikidata class for motorcycle model: Q23866334
// Endpoints
const WDQS = 'https://query.wikidata.org/sparql';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

const q = s=>document.querySelector(s);
let pool = [];

function escHtml(s){return (s||'').toString().replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]))}

async function fetchSPARQL(query){
  const url = WDQS + '?format=json&query=' + encodeURIComponent(query);
  const res = await fetch(url, {headers:{'Accept':'application/sparql-results+json'}});
  if(!res.ok) throw new Error('SPARQL fejl: '+res.status);
  return res.json();
}

async function loadPool(force=false){
  if(pool.length && !force) return pool;
  const query = `
  SELECT ?item ?itemLabel ?cc WHERE {
    ?item wdt:P31/wdt:P279* wd:Q23866334 .
    ?item wdt:P8628 ?cc .
    SERVICE wikibase:label { bd:serviceParam wikibase:language "da,en". }
  } LIMIT 1000`;
  const data = await fetchSPARQL(query);
  pool = data.results.bindings.map(b=>({
    id: b.item.value.split('/').pop(),
    label: b.itemLabel?.value || '',
    cc: b.cc?.value
  }));
  if(!pool.length) throw new Error('Ingen kandidater fundet.');
  q('#meta').textContent = `Kandidater i hukommelse: ${pool.length}`;
  return pool;
}

function pickRandom(){ return pool[Math.floor(Math.random()*pool.length)] }

async function fetchDetails(qid){
  const query = `
  SELECT ?item ?itemLabel ?brandLabel ?img ?cc ?power ?mass ?speed ?torque ?tank WHERE {
    VALUES ?item { wd:${qid} }
    OPTIONAL { ?item wdt:P176 ?brand }
    OPTIONAL { ?item wdt:P18 ?img }
    OPTIONAL { ?item wdt:P8628 ?cc }
    OPTIONAL { ?item wdt:P2109 ?power }
    OPTIONAL { ?item wdt:P2067 ?mass }
    OPTIONAL { ?item wdt:P2052 ?speed }
    OPTIONAL { ?item wdt:P2230 ?torque }
    # Tank-kapacitet har ikke en entydig property på tværs af items – vis \"—\" hvis mangler
    SERVICE wikibase:label { bd:serviceParam wikibase:language "da,en". }
  } LIMIT 1`;
  const j = await fetchSPARQL(query);
  const b = j.results.bindings[0] || {};
  return {
    qid,
    label: b.itemLabel?.value || qid,
    brand: b.brandLabel?.value || '',
    img: b.img?.value || '',
    cc: b.cc?.value,
    power: b.power?.value,
    mass: b.mass?.value,
    speed: b.speed?.value,
    torque: b.torque?.value,
    tank: b.tank?.value // vil være undefined → vi viser “—”
  };
}

async function commonsImageSearch(term){
  const params = new URLSearchParams({
    action:'query',
    format:'json',
    origin:'*',
    generator:'search',
    gsrsearch: term,
    gsrlimit:'1',
    prop:'imageinfo',
    iiprop:'url|extmetadata'
  });
  const u = `${COMMONS_API}?${params.toString()}`;
  const r = await fetch(u);
  if(!r.ok) return null;
  const j = await r.json();
  const pages = j?.query?.pages || {};
  const first = Object.values(pages)[0];
  const ii = first?.imageinfo?.[0];
  if(!ii) return null;
  return {
    url: ii.url,
    credit: ii.extmetadata?.Artist?.value || '',
    license: ii.extmetadata?.LicenseShortName?.value || '',
    title: first.title
  };
}

function fmtNum(v, digits=0){
  if(v==null) return '—';
  const n = Number(v); if(Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('da-DK',{maximumFractionDigits:digits}).format(n);
}

function render(details, imgMeta){
  const name = escHtml(details.brand ? `${details.brand} ${details.label}` : details.label);
  const imgTag = (imgMeta?.url || details.img)
    ? `<img src="${(imgMeta?.url || details.img)}" alt="${name}">`
    : '';
  const credit = imgMeta
    ? `<div class="credit">Billede: ${escHtml(imgMeta.title)} – ${imgMeta.license?escHtml(imgMeta.license):''} via Wikimedia Commons</div>`
    : (details.img? `<div class="credit">Billede: Wikidata P18</div>` : '<div class="credit">Billede: —</div>');

  q('#cardWrap').innerHTML = `
    <article class="card holo">
      <h2>${name}</h2>
      ${imgTag}
      <div class="grid">
        <div class="stat">Slagvolumen<br><b>${fmtNum(details.cc)} cc</b></div>
        <div class="stat">Effekt<br><b>${fmtNum(details.power)} W</b></div>
        <div class="stat">Vægt<br><b>${fmtNum(details.mass)} kg</b></div>
      </div>
      <div class="grid2">
        <div class="stat">Tophastighed<br><b>${fmtNum(details.speed)} km/t</b></div>
        <div class="stat">Moment<br><b>${fmtNum(details.torque)} Nm</b></div>
        <div class="stat">Tankvolumen<br><b>${details.tank?fmtNum(details.tank):'—'} L</b></div>
      </div>
      <div class="meta">QID: <a href="https://www.wikidata.org/wiki/${details.qid}" target="_blank" rel="noopener">${details.qid}</a></div>
      ${credit}
    </article>`;
}

async function newCard(){
  if(!pool.length) await loadPool();
  const item = pickRandom();
  const det = await fetchDetails(item.id);
  let meta=null;
  if(!det.img){
    meta = await commonsImageSearch(`${det.brand||''} ${det.label}`.trim());
  }
  render(det, meta);
}

function resetCache(){ pool = []; }

window.addEventListener('DOMContentLoaded', ()=>{
  if(location.protocol==='file:'){
    q('#envHint').textContent = 'Tip: Åbn siden via http/https (fx GitHub Pages/Netlify/Vercel). file:// blokerer ofte netværkskald.';
  }
  newCard().catch(err=>{
    q('#cardWrap').innerHTML = `<article class='card'><h2>Fejl ved indlæsning</h2><p>${escHtml(err.message)}</p></article>`;
  });
  q('#newBtn').addEventListener('click', ()=> newCard());
  q('#reloadBtn').addEventListener('click', ()=>{ resetCache(); q('#meta').textContent=''; loadPool(true).then(newCard); });
});
