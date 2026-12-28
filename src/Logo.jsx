import { useEffect, useRef, useState } from "react";
import { SITES } from "./data.js";
// The turbine spins at the live wind speed of the map centre. Press and hold for a tour of renewable sites.
export default function Logo({ position, onHome, onGo, onMessage }) {
  const [wind,setWind] = useState(null);
  const hold = useRef(), tour = useRef([]), held = useRef(false);
  const lat = position.lat.toFixed(0), lng = position.lng.toFixed(0);
  useEffect(() => {
    const c = new AbortController();
    const t = setTimeout(() => fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=wind_speed_10m`, { signal:c.signal }).then(r => r.ok ? r.json() : null).then(d => setWind(d?.current?.wind_speed_10m ?? null)).catch(()=>{}), 800);
    return () => { clearTimeout(t); c.abort(); };
  }, [lat,lng]);
  const stop = () => { tour.current.forEach(clearTimeout); tour.current = []; };
  useEffect(() => stop, []);
  const start = () => { held.current = false; hold.current = setTimeout(() => {
    held.current = true; stop();
    tour.current = SITES.map((s,i) => setTimeout(() => { onGo(s); onMessage(`Power tour ${i+1}/${SITES.length}: ${s.name}, ${s.state}. Click the logo to stop.`); }, i*4000));
  }, 800); };
  const cancel = () => clearTimeout(hold.current);
  const label = wind == null ? "ATLAS INDIA home" : `ATLAS INDIA home. Wind here: ${wind} km/h`;
  return <button className="brand-orb" aria-label={label} title={`${label}. Hold for a surprise.`} onPointerDown={start} onPointerUp={cancel} onPointerLeave={cancel}
    onClick={() => { if (held.current) { held.current = false; return; } stop(); onHome(); }}>
    <svg viewBox="0 0 48 48" width="34" height="34"><circle cx="24" cy="24" r="22" fill="#123c31"/><path d="M23 26h2l2 17h-6z" fill="#cfe9d8"/>
      <g className="blades" style={{ animationDuration: wind ? `${Math.max(.6, 24/wind).toFixed(1)}s` : "8s" }}>{[0,120,240].map(a => <path key={a} d="M24 24C20 17 22 10 24 6c3 6 3 12 0 18z" fill={["#ffb000","#ffffff","#3ddc84"][a/120]} transform={`rotate(${a} 24 24)`}/>)}</g>
      <circle cx="24" cy="24" r="3" fill="#fff"/></svg>
  </button>;
}
