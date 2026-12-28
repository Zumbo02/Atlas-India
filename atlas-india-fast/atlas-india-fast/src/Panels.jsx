import { useEffect, useState } from "react";
import { upcoming } from "./lib.js";
import { SITES } from "./data.js";
const cache = new Map();
const METRICS = {
  temperature_2m:["Temperature","°C"], relative_humidity_2m:["Humidity","%"], precipitation:["Rainfall","mm"],
  shortwave_radiation:["Sunlight","W/m²"], wind_speed_100m:["Wind at 100 m","km/h"], pm2_5:["PM2.5","µg/m³"],
};
const SHOW = { climate:["temperature_2m","relative_humidity_2m","precipitation","pm2_5"], energy:["shortwave_radiation","wind_speed_100m"], cities:["pm2_5","precipitation","temperature_2m"] };
const LAYERS = { climate:[["air","Monitors"],["water","Water"],["green","Green cover"]], energy:[["solar","Solar"],["wind","Wind"],["ev","EV charging"]], cities:[["mobility","Transit"],["cycling","Cycling"],["industry","Industry"]] };

async function get(host, lat, lng, vars) {
  const r = await fetch(`${host}?latitude=${lat}&longitude=${lng}&hourly=${vars}&timezone=auto&forecast_days=3`, { signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error();
  const d = await r.json();
  return upcoming(d.hourly, d.utc_offset_seconds || 0);
}
function useForecast(position) {
  const lat = position.lat.toFixed(1), lng = position.lng.toFixed(1), key = `${lat},${lng}`;
  const [state,setState] = useState({});
  const [retry,setRetry] = useState(0);
  useEffect(() => {
    let live = true;
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 6e5) { setState({ key, data:hit.data }); return; }
    setState({ key });
    const timer = setTimeout(async () => {
      const [w,a] = await Promise.allSettled([
        get("https://api.open-meteo.com/v1/forecast", lat, lng, "temperature_2m,relative_humidity_2m,precipitation,shortwave_radiation,wind_speed_100m"),
        get("https://air-quality-api.open-meteo.com/v1/air-quality", lat, lng, "pm2_5")]);
      const data = { ...w.value, ...a.value };
      if (w.status === "fulfilled" && a.status === "fulfilled") cache.set(key, { at:Date.now(), data });
      if (live) setState({ key, data, failed: w.status === "rejected" || a.status === "rejected" });
    }, 400);
    return () => { live = false; clearTimeout(timer); };
  }, [key, retry]);
  return [state.key === key ? state : {}, () => setRetry(n => n + 1)];
}
function Chart({ name, unit, time, values }) {
  const v = values?.filter(Number.isFinite) || [];
  if (!v.length) return <div className="metric"><b>{name}</b><span>No data</span></div>;
  const min = Math.min(...v), range = Math.max(...v) - min || 1;
  const points = values.map((y,i) => Number.isFinite(y) ? `${i*(200/(values.length-1||1))},${38-(y-min)/range*34}` : "").join(" ");
  return <div className="metric"><b>{name}</b><strong>{values[0] ?? "–"} <small>{unit}</small></strong>
    <svg viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><polyline points={points}/></svg>
    <span>{time[0].slice(11,16)} to {time.at(-1).slice(11,16)} next day · {min} to {Math.max(...v)} {unit}</span></div>;
}
export function Insights({ section, position, active, onToggle }) {
  const [{ data, failed }, retry] = useForecast(position);
  return <div className="drawer-content">
    <div className="chips">{LAYERS[section].map(([id,label]) => <button key={id} aria-pressed={active.includes(id)} onClick={()=>onToggle(id)}>{label}</button>)}</div>
    <p className="source">Next 24 hours at {position.lat.toFixed(2)}°, {position.lng.toFixed(2)}° (map centre)</p>
    {!data && <p>Loading forecast…</p>}
    {failed && <p role="alert">Some data could not load. <button onClick={retry}>Retry</button></p>}
    {data && SHOW[section].map(k => <Chart key={k} name={METRICS[k][0]} unit={METRICS[k][1]} time={data.time} values={data[k]}/>)}
    <p className="source">Model forecasts from <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0), not station readings or power output.</p>
  </div>;
}
export function Projects({ onGo }) {
  return <div className="drawer-content">{SITES.map(s => <button className="project" key={s.name} onClick={()=>onGo(s)}><b>{s.name}</b><span>{s.type} · {s.state}</span></button>)}<p className="source">A starter list of well-known sites. Locations are approximate.</p></div>;
}
