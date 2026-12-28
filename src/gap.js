import { network, metres } from "./walk.js";
export const NEEDS = {
  green: { label:"Green space", limit:500, action:"Assess vacant or public land for a pocket park or street planting" },
  transit: { label:"Bus or rail stop", limit:500, action:"Study a new stop or feeder route" },
  ev: { label:"EV charger", limit:3000, action:"Screen for a public charging point (check grid capacity)" },
};
export const RADIUS = 4000, CELL = 500;
export function query(lat, lng) {
  const near = m => `(around:${m},${lat},${lng})`, wide = near(RADIUS + 3000);
  return `[out:json][timeout:50];(way["highway"="residential"]${near(RADIUS)};);out center;(nwr["leisure"~"^(park|garden|nature_reserve)$"]${wide};way["landuse"~"^(forest|recreation_ground)$"]${wide};way["natural"="wood"]${wide};);out geom;(node["highway"="bus_stop"]${wide};nwr["railway"~"^(station|halt|tram_stop)$"]${wide};nwr["amenity"="bus_station"]${wide};nwr["amenity"="charging_station"]${wide};);out center;way["highway"]["highway"!~"^(motorway|motorway_link|trunk|trunk_link|construction|proposed)$"]["foot"!="no"]["access"!="private"]${near(RADIUS+1500)};out geom;`;
}
export function sort(elements) {
  const out = { homes:[], green:[], transit:[], ev:[], ways:[] };
  for (const e of elements) {
    const t = e.tags || {};
    if (e.type === "way" && t.highway && e.geometry) { out.ways.push(e.geometry.map(p=>[+p.lat.toFixed(5),+p.lon.toFixed(5)])); continue; }
    const pts = e.geometry?.map(p=>[p.lat,p.lon]) || e.members?.flatMap(m=>m.geometry?.map(p=>[p.lat,p.lon]) || []) || (e.center ? [[e.center.lat,e.center.lon]] : e.lat != null ? [[e.lat,e.lon]] : []);
    const kind = t.highway === "residential" ? "homes" : t.amenity === "charging_station" ? "ev" : t.highway === "bus_stop" || t.railway || t.amenity === "bus_station" ? "transit" : "green";
    out[kind].push(...pts);
  }
  return out;
}
export function analyse(data, lat, lng, weights, people) {
  const net = network(data.ways || []), walk = Object.fromEntries(Object.keys(NEEDS).map(k=>[k, net.distances(data[k])])), ratios = [];
  let fallback = 0;
  const dLat = CELL/111320, dLng = dLat/Math.cos(lat*Math.PI/180), n = Math.floor(RADIUS/CELL);
  const occupied = new Set(data.homes.map(p => `${Math.floor((p[0]-lat)/dLat)},${Math.floor((p[1]-lng)/dLng)}`));
  const total = Object.values(weights).reduce((a,b)=>a+b, 0) || 1;
  const cells = [];
  for (let i=-n;i<n;i++) for (let j=-n;j<n;j++) {
    if (!occupied.has(`${i},${j}`)) continue;
    const mid = [lat+(i+.5)*dLat, lng+(j+.5)*dLng];
    if (metres(mid,[lat,lng]) > RADIUS) continue;
    const dist = {}; let score = 0, straight = false; const home = net.snap(mid);
    for (const [k, need] of Object.entries(NEEDS)) {
      const line = data[k].reduce((m,p)=>Math.min(m, metres(mid,p)), Infinity), route = home ? home.d + walk[k][home.n] : Infinity;
      if (Number.isFinite(route)) { dist[k] = Math.max(line, route); if (line > 100) ratios.push(dist[k]/line); }
      else { dist[k] = line; if (Number.isFinite(line)) straight = true; }
      score += weights[k] * Math.min(1, Math.max(0, dist[k]/need.limit - 1));
    }
    if (straight) fallback++;
    const bounds = [[lat+i*dLat,lng+j*dLng],[lat+(i+1)*dLat,lng+(j+1)*dLng]];
    const pop = people?.length ? Math.round(people.reduce((s,p)=>s + (p[0]>=bounds[0][0] && p[0]<bounds[1][0] && p[1]>=bounds[0][1] && p[1]<bounds[1][1] ? p[2] : 0), 0)) : null;
    cells.push({ id:`${i},${j}`, mid, dist, pop, bounds, score:Math.round(100*score/total) });
  }
  const population = cells.reduce((s,c)=>s+(c.pop||0),0), weight = c => population ? c.pop || 0 : 1;
  cells.sort((a,b)=>b.score*weight(b)-a.score*weight(a) || b.score-a.score);
  ratios.sort((a,b)=>a-b);
  const share = k => cells.length ? Math.round(100*cells.filter(c=>c.dist[k]>NEEDS[k].limit).reduce((s,c)=>s+weight(c),0)/(population || cells.length)) : 0;
  return { cells, population, detour: ratios[ratios.length>>1] || 1, fallback: cells.length ? Math.round(100*fallback/cells.length) : 0, share:{ green:share("green"), transit:share("transit"), ev:share("ev") } };
}
