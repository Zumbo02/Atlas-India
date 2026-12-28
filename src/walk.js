export const metres = (a,b) => Math.hypot((a[0]-b[0])*111320, (a[1]-b[1])*111320*Math.cos(a[0]*Math.PI/180));
const SIZE = 0.003;
export function network(ways) {
  const nodes = [], edges = [], ids = new Map(), grid = new Map();
  const node = p => { const key = p.join(); let i = ids.get(key);
    if (i === undefined) { i = nodes.push(p)-1; ids.set(key,i); edges.push([]); const g = `${Math.floor(p[0]/SIZE)},${Math.floor(p[1]/SIZE)}`; (grid.get(g) || grid.set(g,[]).get(g)).push(i); }
    return i; };
  for (const way of ways) for (let k=1;k<way.length;k++) { const a=node(way[k-1]), b=node(way[k]), d=metres(way[k-1],way[k]); edges[a].push([b,d]); edges[b].push([a,d]); }
  const snap = (p, max=250) => { let best=null; const x=Math.floor(p[0]/SIZE), y=Math.floor(p[1]/SIZE);
    for (let i=-1;i<2;i++) for (let j=-1;j<2;j++) for (const n of grid.get(`${x+i},${y+j}`) || []) { const d=metres(p,nodes[n]); if (d<=max && (!best || d<best.d)) best={n,d}; }
    return best; };
  // Shortest walking distance from every node to the nearest of the targets (Dijkstra).
  const distances = targets => {
    const dist = new Array(nodes.length).fill(Infinity), heap = [];
    const push = (d,n) => { if (d >= dist[n]) return; dist[n]=d; let i=heap.push([d,n])-1; while (i) { const p=(i-1)>>1; if (heap[p][0]<=d) break; heap[i]=heap[p]; i=p; } heap[i]=[d,n]; };
    const pop = () => { const top=heap[0], last=heap.pop(); if (heap.length) { let i=0; for (;;) { let c=2*i+1; if (c>=heap.length) break; if (c+1<heap.length && heap[c+1][0]<heap[c][0]) c++; if (heap[c][0]>=last[0]) break; heap[i]=heap[c]; i=c; } heap[i]=last; } return top; };
    for (const t of targets) { const s=snap(t,100); if (s) push(s.d,s.n); }
    while (heap.length) { const [d,n]=pop(); if (d>dist[n]) continue; for (const [m,len] of edges[n]) push(d+len,m); }
    return dist;
  };
  return { snap, distances };
}
export function parsePopulation(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/).map(l=>l.split(/[,;\t ]+/).map(v=>v.replace(/"/g,"").trim()));
  const col = names => head.findIndex(h=>names.includes(h.toLowerCase()));
  const lat=col(["lat","latitude","y"]), lng=col(["lon","lng","longitude","x"]), pop=col(["population","pop","z"]);
  if (lat<0 || lng<0 || pop<0) throw new Error("The file needs a header with lat, lon and population columns.");
  return rows.map(r=>[+r[lat],+r[lng],+r[pop]]).filter(r=>r.every(Number.isFinite) && r[2]>0);
}
