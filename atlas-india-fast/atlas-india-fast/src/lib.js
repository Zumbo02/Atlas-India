export function safeLoad(key, fallback, valid) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v != null && valid(v) ? v : fallback; } catch { return fallback; }
}
export const isPlace = p => !!p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
export const isPlaces = a => Array.isArray(a) && a.every(isPlace);
export function buildQuery(q, b) {
  return `[out:json][timeout:25];(${q.replaceAll("(6,68,37,98)", `(${b})`)});out body geom 3000;`;
}
const line = g => g.map(p => [p.lon, p.lat]);
const closed = c => c.length > 3 && String(c[0]) === String(c.at(-1));
export function toFeatures(elements) {
  return elements.flatMap(x => {
    const tags = x.tags || {};
    const area = tags.waterway === undefined && ["natural","landuse","leisure","building","power","amenity"].some(k => tags[k]);
    const make = (geometry, i = "") => ({ type:"Feature", id:`${x.type}/${x.id}${i}`, properties:tags, geometry });
    const shape = c => area && closed(c) ? { type:"Polygon", coordinates:[c] } : { type:"LineString", coordinates:c };
    if (x.type === "node") return x.lat == null ? [] : [make({ type:"Point", coordinates:[x.lon, x.lat] })];
    if (x.type === "way") return x.geometry?.length > 1 ? [make(shape(line(x.geometry)))] : [];
    return (x.members || []).filter(m => m.role !== "inner" && m.geometry?.length > 1).map((m, i) => make(shape(line(m.geometry)), `-${i}`));
  });
}
export function upcoming(hourly, offsetSeconds, now = Date.now()) {
  const hour = new Date(now + offsetSeconds * 1000).toISOString().slice(0, 13);
  const i = hourly.time.findIndex(t => t.slice(0, 13) >= hour);
  return i < 0 ? {} : Object.fromEntries(Object.entries(hourly).map(([k, v]) => [k, v.slice(i, i + 24)]));
}
