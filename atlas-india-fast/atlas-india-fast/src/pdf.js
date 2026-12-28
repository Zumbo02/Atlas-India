import { NEEDS, CELL, RADIUS } from "./gap.js";
const clean = s => String(s).replace(/[^\x20-\x7e]/g,"-").replace(/[\\()]/g,"\\$&");
const rgb = s => s>66?"0.79 0.16 0.16":s>33?"0.94 0.55 0":s>0?"1 0.83 0.23":"0.18 0.62 0.27";
export function buildReport(r, plan, date) {
  const pages = []; let ops, y;
  const text = (t,x,yy,size=10,bold=false,color="0.09 0.24 0.19") => ops.push(`${color} rg BT /F${bold?2:1} ${size} Tf ${x} ${yy} Td (${clean(t)}) Tj ET`);
  const page = () => { ops=[]; pages.push(ops); text("ATLAS INDIA  |  "+r.city,50,810,8); text(`Page ${pages.length}`,500,30,8); y=780; };
  const line = (t,size=10,bold=false) => { const max = Math.floor(940/size); let row="";
    for (const word of String(t).split(" ")) { if ((row+" "+word).length>max) { put(row,size,bold); row=word; } else row = row ? row+" "+word : word; }
    put(row,size,bold); };
  const put = (t,size,bold) => { if (y<60) page(); text(t,50,y,size,bold); y -= size*1.5; };
  const head = t => { y-=8; if (y<120) page(); line(t,13,true); };
  page(); line(`Urban access assessment: ${r.city}`,20,true); line(`Report date ${date}. OpenStreetMap data fetched ${r.at}.`);
  head("Executive summary");
  line(`${r.cells.length} cells of ${CELL} m with mapped residential streets were scored within ${RADIUS/1000} km of the centre point.`);
  for (const [k,n] of Object.entries(NEEDS)) line(`${r.share[k]}% of cells are more than ${n.limit} m from: ${n.label}.`);
  line(r.population ? `Percentages are weighted by ${r.population} people from a user-supplied population file (source not verified by ATLAS INDIA).` : "No population data: percentages count cells, not people.");
  head("Gap map (north up; analysis grid only, no base map)");
  const lats = r.cells.flatMap(c=>[c.bounds[0][0],c.bounds[1][0]]), lngs = r.cells.flatMap(c=>[c.bounds[0][1],c.bounds[1][1]]);
  const s = Math.min(...lats), w = Math.min(...lngs), cos = Math.cos(s*Math.PI/180);
  const scale = Math.min(340/((Math.max(...lats)-s)*111320), 440/((Math.max(...lngs)-w)*111320*cos)), base = y-350;
  for (const c of r.cells) { const [a,b]=c.bounds; ops.push(`${rgb(c.score)} rg ${(50+(a[1]-w)*111320*cos*scale).toFixed(1)} ${(base+(a[0]-s)*111320*scale).toFixed(1)} ${((b[1]-a[1])*111320*cos*scale-.5).toFixed(1)} ${((b[0]-a[0])*111320*scale-.5).toFixed(1)} re f`); }
  y = base-16; ops.push(`0 0 0 rg 50 ${y} ${(1000*scale).toFixed(1)} 2 re f`); text("1 km",50,y-11,8); y-=28;
  line("Score: green none, yellow 1-33, orange 34-66, red 67-100.",9);
  head("Priority locations");
  r.cells.filter(c=>c.score>0).slice(0,8).forEach((c,i)=>line(`${i+1}. ${c.mid[0].toFixed(4)}, ${c.mid[1].toFixed(4)} - score ${c.score}. ` + Object.entries(NEEDS).filter(([k,n])=>r.weights[k]&&c.dist[k]>n.limit).map(([k,n])=>`${n.label}: ${Number.isFinite(c.dist[k])?Math.round(c.dist[k])+" m":"none mapped"}; ${n.action}`).join(". ")));
  if (plan) { head("Budget scenario");
    line(`Budget Rs ${plan.budget} lakh; used Rs ${plan.spent} lakh. Modelled total gap score falls by ${plan.reduction}%.`);
    line(`Assumed unit costs (Rs lakh, user-editable, not quotes): ${Object.entries(plan.costs).map(([k,v])=>`${NEEDS[k].label} ${v}`).join(", ")}.`);
    plan.picks.forEach((p,i)=>line(`${i+1}. ${NEEDS[p.k].label} near ${p.at[0].toFixed(4)}, ${p.at[1].toFixed(4)} (Rs ${plan.costs[p.k]} lakh)`));
  }
  head("Method and limitations");
  line(`Penalty per need rises from 0 at the distance limit to 1 at twice the limit; score is the weighted average. Weights: ${Object.entries(r.weights).map(([k,v])=>`${k} ${v}`).join(", ")}. Distances are walking distances on mapped OpenStreetMap streets; ${r.fallback}% of cells used a straight-line fallback. New facilities are estimated as straight-line distance times ${r.detour.toFixed(2)}. The optimiser is a greedy heuristic, not a proven optimum, and assumes a facility can be built at a cell centre.`);
  line("No land ownership or capacity data. Unmapped facilities appear as gaps. Verify on the ground before any decision.");
  head("Data source"); line("(c) OpenStreetMap contributors, Open Database Licence (ODbL). openstreetmap.org/copyright");
  const objs = ["<</Type/Catalog/Pages 2 0 R>>", "", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold>>"];
  const kids = pages.map(p => { const body = p.join("\n"); objs.push(`<</Length ${body.length}>>\nstream\n${body}\nendstream`); objs.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F1 3 0 R/F2 4 0 R>>>>/Contents ${objs.length} 0 R>>`); return `${objs.length} 0 R`; });
  objs[1] = `<</Type/Pages/Kids[${kids.join(" ")}]/Count ${kids.length}>>`;
  let out = "%PDF-1.4\n"; const at = objs.map((o,i)=>{ const p=out.length; out+=`${i+1} 0 obj\n${o}\nendobj\n`; return p; });
  const x = out.length;
  return out + `xref\n0 ${objs.length+1}\n0000000000 65535 f \n${at.map(p=>String(p).padStart(10,"0")+" 00000 n \n").join("")}trailer\n<</Size ${objs.length+1}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
}
