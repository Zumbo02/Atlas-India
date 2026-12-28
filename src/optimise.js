import { NEEDS } from "./gap.js";
// Costs are placeholders for the user to replace, in lakh rupees per facility.
export const MAX_PICKS = 40;
export const COSTS = { green:150, transit:10, ev:15 };
const score = (dist, w) => 100 * Object.keys(NEEDS).reduce((s,k)=>s + w[k]*Math.min(1,Math.max(0,dist[k]/NEEDS[k].limit-1)), 0) / (Object.values(w).reduce((a,b)=>a+b,0)||1);
const metres = (a,b) => Math.hypot((a[0]-b[0])*111320, (a[1]-b[1])*111320*Math.cos(a[0]*Math.PI/180));
const add = (cells, k, at, detour) => cells.map(c => { const d = metres(c.mid, at) * detour; return d < c.dist[k] ? { ...c, dist:{ ...c.dist, [k]:d } } : c; });
const total = (cells, w) => cells.reduce((s,c)=>s+score(c.dist,w)*(c.pop ?? 1), 0);
function greedy(start, w, costs, budget, perCost, detour) {
  let cells = start, left = budget; const picks = [];
  while (picks.length < MAX_PICKS) {
    let best = null; const now = total(cells, w);
    for (const k of Object.keys(NEEDS)) {
      if (!w[k] || !(costs[k] > 0) || costs[k] > left) continue;
      for (const c of start) {
        const gain = now - total(add(cells,k,c.mid,detour), w), value = perCost ? gain/costs[k] : gain;
        if (gain > 0.5 && (!best || value > best.value)) best = { k, at:c.mid, gain, value };
      }
    }
    if (!best) break;
    cells = add(cells, best.k, best.at, detour); left -= costs[best.k]; picks.push(best);
  }
  return { cells, picks, spent:budget-left, left:total(cells,w) };
}
export function optimise(result, costs, budget) {
  const runs = [true,false].map(p => greedy(result.cells, result.weights, costs, budget, p, result.detour || 1));
  const best = runs[0].left <= runs[1].left ? runs[0] : runs[1];
  const before = total(result.cells, result.weights);
  const cells = best.cells.map(c => ({ ...c, score:Math.round(score(c.dist, result.weights)) }));
  const newly = Object.fromEntries(Object.entries(NEEDS).map(([k,n]) => [k, result.cells.filter((c,i)=>c.dist[k]>n.limit && cells[i].dist[k]<=n.limit).length]));
  return { picks:best.picks, spent:best.spent, budget, costs, cells, newly, reduction: before ? Math.round(100*(before-best.left)/before) : 0 };
}
