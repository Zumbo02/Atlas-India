import test from "node:test"; import assert from "node:assert";
import { buildQuery, toFeatures, upcoming } from "../src/lib.js";
const ring=[[0,0],[0,1],[1,1],[0,0]].map(([lat,lon])=>({lat,lon}));
test("query uses the view", ()=>assert.match(buildQuery('node["a"](6,68,37,98);',"1,2,3,4"),/\(1,2,3,4\)/));
test("relations and areas", ()=>{const f=toFeatures([{type:"relation",id:1,tags:{natural:"water"},members:[{role:"outer",geometry:ring}]},{type:"way",id:2,tags:{natural:"wood"},geometry:ring}]);assert.deepEqual(f.map(x=>x.geometry.type),["Polygon","Polygon"]);});
test("forecast starts now", ()=>{const time=Array.from({length:72},(_,h)=>new Date(Date.UTC(2026,0,1,h)).toISOString().slice(0,16));assert.equal(upcoming({time},19800,Date.UTC(2026,0,1,12)).time[0],"2026-01-01T17:00");});
import { analyse, sort, NEEDS } from "../src/gap.js";
test("gap score: near is 0, absent is 100", ()=>{
  const home={type:"way",tags:{highway:"residential"},center:{lat:23.001,lon:77.001}};
  const w={green:1,transit:1,ev:1};
  assert.equal(analyse(sort([home]),23,77,w).cells[0].score,100);
  const near=[{leisure:"park"},{highway:"bus_stop"},{amenity:"charging_station"}].map(tags=>({type:"node",tags,lat:23.002,lon:77.002}));
  assert.equal(analyse(sort([home,...near]),23,77,w).cells[0].score,0);
});
import { optimise } from "../src/optimise.js";
import { buildReport } from "../src/pdf.js";
import { writeFileSync } from "node:fs";
test("optimiser respects budget; report builds", ()=>{
  const homes = Array.from({length:81},(_,i)=>({type:"way",tags:{highway:"residential"},center:{lat:23+(Math.floor(i/9)-4)*.0045,lon:77+(i%9-4)*.0049}}));
  const r = { city:"SAMPLE (synthetic data)", at:"2026-12-27", weights:{green:2,transit:2,ev:1}, ...analyse(sort([...homes,{type:"node",tags:{highway:"bus_stop"},lat:23,lon:77}]),23,77,{green:2,transit:2,ev:1}) };
  const plan = optimise(r,{green:150,transit:10,ev:15},400);
  assert.ok(plan.spent<=400 && plan.reduction>0);
  writeFileSync("docs/sample-report-synthetic.pdf", buildReport(r,plan,"2026-12-27"), "latin1");
});
import { network, parsePopulation } from "../src/walk.js";
test("walking goes around barriers", ()=>{
  const net = network([[[23,77],[23,77.01],[23.001,77.01],[23.001,77]]]);
  const d = net.distances([[23.001,77]])[net.snap([23,77]).n];
  assert.ok(d > 2000 && d < 2300, String(d));
});
test("population CSV", ()=>{ assert.deepEqual(parsePopulation("x,y,z\n77,23,12.5\n77,23,-9999"), [[23,77,12.5]]); assert.throws(()=>parsePopulation("a,b\n1,2")); });
