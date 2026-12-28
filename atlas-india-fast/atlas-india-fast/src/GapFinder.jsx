import { useState } from "react";
import { CITIES } from "./data.js";
import { NEEDS, query, sort, analyse } from "./gap.js";
import { parsePopulation } from "./walk.js";
import { COSTS, optimise } from "./optimise.js";
import { buildReport } from "./pdf.js";
import { safeLoad } from "./lib.js";
const save = (k,v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
const far = d => Number.isFinite(d) ? `${Math.round(d)} m` : "none mapped nearby";

export default function GapFinder({ result, onResult, onGo }) {
  const [city,setCity] = useState(result?.city || "Bhopal");
  const [weights,setWeights] = useState({ green:2, transit:2, ev:1 });
  const [status,setStatus] = useState("");
  const [history,setHistory] = useState(()=>safeLoad("atlas-gaps", {}, v=>typeof v==="object"));
  const [costs,setCosts] = useState(COSTS);
  const [budget,setBudget] = useState(1000);
  const [plan,setPlan] = useState(null);
  const [people,setPeople] = useState(null);
  const [popNote,setPopNote] = useState("");
  const loadPeople = async file => { if (!file) return; try { const rows = parsePopulation(await file.text()); setPeople(rows); setPopNote(`${rows.length} population points loaded from ${file.name}. Press Find gaps.`); } catch (e) { setPeople(null); setPopNote(e.message); } };
  const run = async (w = weights, fresh = false) => {
    let c = CITIES.find(x=>x.name.toLowerCase()===city.trim().toLowerCase()); const key = `atlas-walk-${city.trim().toLowerCase()}`;
    let saved = fresh ? null : safeLoad(key, null, v=>v?.data?.homes);
    if (!saved) {
      setStatus("Fetching OpenStreetMap data (can take a minute)…");
      try {
        if (!c) {
          const g = await (await fetch(`https://photon.komoot.io/api/?countrycode=IN&limit=1&q=${encodeURIComponent(city)}`)).json();
          const f = g.features?.[0]; if (!f) { setStatus("Place not found in India."); return; }
          c = { lat:f.geometry.coordinates[1], lng:f.geometry.coordinates[0] };
        }
        let json = null;
        for (const url of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]) {
          try { const r = await fetch(url, { method:"POST", body:query(c.lat,c.lng), signal:AbortSignal.timeout(60000) }); const j = r.ok ? await r.json() : null; if (j && !j.remark) { json = j; break; } } catch { /* try the next server */ }
        }
        if (!json) throw new Error();
        saved = { at:new Date().toISOString().slice(0,10), centre:[c.lat,c.lng], data:sort(json.elements) };
        save(key, saved);
      } catch { setStatus("Could not fetch data: the server is busy or unreachable. Try again."); return; }
    }
    const [lat,lng] = saved.centre || [c.lat,c.lng];
    setPlan(null);
    const out = { city, at:saved.at, weights:w, ...analyse(saved.data, lat, lng, w, people) };
    if (!out.cells.length) { setStatus("No residential streets are mapped here, so nothing can be scored."); return; }
    setStatus(""); onResult(out);
    const next = { ...history, [city]:{ ...out.share, at:out.at } }; setHistory(next); save("atlas-gaps", next);
  };
  const top = result?.cells.filter(c=>c.score>0).slice(0,5) || [];
  const worst = c => Object.keys(NEEDS).filter(k=>result.weights[k] && c.dist[k]>NEEDS[k].limit);
  const report = () => {
    const date = new Date().toISOString().slice(0,10);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([buildReport(result, plan, date)], { type:"application/pdf" }));
    a.download = `ATLAS_INDIA_Urban_Assessment_${result.city.replace(/\W+/g,"_")}_${date}.pdf`; a.click();
  };
  return <div className="drawer-content">
    <p className="source">Which neighbourhoods are farthest from everyday green infrastructure? Scores 500 m cells with residential streets, within 4 km of the city centre.</p>
    <div className="chips"><input aria-label="City or town" list="gap-cities" value={city} onChange={e=>setCity(e.target.value)}/><datalist id="gap-cities">{CITIES.map(c=><option key={c.name} value={c.name}/>)}</datalist><button onClick={()=>run()}>Find gaps</button><button onClick={()=>run(weights,true)}>Refresh data</button></div>
    {Object.entries(NEEDS).map(([k,n])=><label className="weight" key={k}>{n.label} priority: {weights[k]}<input type="range" min="0" max="3" value={weights[k]} onChange={e=>setWeights({ ...weights, [k]:+e.target.value })}/></label>)}
    <label className="weight">Population points (CSV: lat, lon, population), optional<input type="file" accept=".csv,.txt,.xyz" onChange={e=>loadPeople(e.target.files[0])}/></label>
    {popNote && <p className="source">{popNote}</p>}
    {status && <p role="status">{status}</p>}
    {result && <>
      <h3>{result.city}: {result.cells.length} cells scored</h3>
      <p className="source">{result.population ? `Percentages are weighted by ${result.population.toLocaleString("en-IN")} people from your file.` : "Percentages count cells, not people."} Walking distance on mapped streets; {result.fallback}% of cells needed some straight-line fallback.</p>
      {Object.entries(NEEDS).map(([k,n])=><div className="metric" key={k}><b>{n.label} beyond {n.limit} m</b><strong>{result.share[k]}%</strong><meter min="0" max="100" value={result.share[k]}/></div>)}
      <h3>Where to look first</h3>
      {!top.length && <p>No gaps found with these weights.</p>}
      {top.map((c,i)=><button className="project" key={c.id} onClick={()=>onGo(c)}><b>{i+1}. Score {c.score}{c.pop!=null && ` · ${c.pop.toLocaleString("en-IN")} people`}</b>{worst(c).map(k=><span key={k}>{NEEDS[k].label}: {far(c.dist[k])}. {NEEDS[k].action}.</span>)}</button>)}
      <h3>Spend a budget</h3>
      <label className="weight">Budget (₹ lakh)<input type="number" min="0" max="10000" value={budget} onChange={e=>setBudget(Math.min(10000,Math.max(0,+e.target.value)))}/></label>
      {Object.entries(NEEDS).map(([k,n])=><label className="weight" key={k}>{n.label}: assumed cost (₹ lakh)<input type="number" min="1" value={costs[k]} onChange={e=>setCosts({ ...costs, [k]:+e.target.value })}/></label>)}
      <div className="chips"><button onClick={()=>setPlan(optimise(result, Object.fromEntries(Object.entries(costs).map(([k,v])=>[k,v>0?Math.max(5,v):0])), budget))}>Optimise</button></div>
      {plan && <><div className="metric"><b>Modelled gap reduction</b><strong>{plan.reduction}%</strong><span>₹{plan.spent} of ₹{plan.budget} lakh, {plan.picks.length} facilities (limit 40). Costs are your assumptions.</span></div>
        {plan.picks.map((p,i)=><button className="project" key={i} onClick={()=>onGo({ mid:p.at })}><b>{i+1}. {NEEDS[p.k].label}</b><span>{p.at[0].toFixed(4)}, {p.at[1].toFixed(4)}</span></button>)}
        <div className="chips"><button onClick={()=>onResult({ ...result, view:"now" })}>Map: today</button><button onClick={()=>onResult({ ...result, view:"plan", planCells:plan.cells })}>Map: with plan</button></div></>}
      <div className="chips"><button onClick={report}>Download PDF report</button></div>
      <p className="source">OpenStreetMap, fetched {result.at}. Walking distances where the street network connects. A gap may be missing mapping, so verify on site.</p>
    </>}
    {Object.keys(history).length>1 && <table className="compare"><thead><tr><th>% beyond</th><th>Green</th><th>Transit</th><th>EV</th></tr></thead><tbody>{Object.entries(history).map(([n,h])=><tr key={n}><td>{n}</td><td>{h.green}</td><td>{h.transit}</td><td>{h.ev}</td></tr>)}</tbody></table>}
  </div>;
}
