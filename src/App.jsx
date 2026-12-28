import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MapContainer, useMap, useMapEvents, GeoJSON, Marker, Popup, Rectangle } from "react-leaflet";
import L from "leaflet";
import {
  Globe2, Menu, X, Search, ChevronRight, MapPin, LocateFixed,
  Layers3, Sun, Wind, Droplets, Trees, TrainFront, Bike,
  Building2, Zap, Leaf, CloudSun, Activity, Bookmark,
  Home, BriefcaseBusiness, UserRound, LogIn, LogOut, Compass,
  Route, Factory, ArrowUpRight, Check,
  RotateCcw, SlidersHorizontal, Plus, Minus, Sparkles, Navigation, Crosshair, Maximize2
} from "lucide-react";
import "leaflet/dist/leaflet.css";
import "./App.css";
import { safeLoad, isPlace, isPlaces, buildQuery, toFeatures } from "./lib.js";
import VectorBase from "./VectorBase.jsx";
import { TILE_LAYERS } from "./mapstyle.js";
import Logo from "./Logo.jsx";
import { Insights, Projects } from "./Panels.jsx";
import { localMatches } from "./data.js";
import GapFinder from "./GapFinder.jsx";

const layers = [
  { id:"solar", label:"Solar installations", short:"Solar", icon:Sun, color:"#f6bd55", query:'node["power"="plant"]["plant:source"="solar"](6,68,37,98);way["power"="plant"]["plant:source"="solar"](6,68,37,98);node["power"="generator"]["generator:source"="solar"](6,68,37,98);way["power"="generator"]["generator:source"="solar"](6,68,37,98);node["power"="plant"]["plant:source"="solar"](6,68,37,98);way["power"="plant"]["plant:source"="solar"](6,68,37,98);node["generator:method"~"photovoltaic|solar"](6,68,37,98);'  },
  { id:"wind", label:"Wind power", short:"Wind", icon:Wind, color:"#74c8e8", query:'node["power"="plant"]["plant:source"="wind"](6,68,37,98);way["power"="plant"]["plant:source"="wind"](6,68,37,98);node["power"="generator"]["generator:source"="wind"](6,68,37,98);way["power"="generator"]["generator:source"="wind"](6,68,37,98);node["generator:method"="wind_turbine"](6,68,37,98);way["generator:method"="wind_turbine"](6,68,37,98);'  },
  { id:"air", label:"Air quality stations", short:"Air", icon:Activity, color:"#f18d83", query:'node["man_made"="monitoring_station"]["monitoring:air_quality"="yes"](6,68,37,98);' },
  { id:"water", label:"Water & rivers", short:"Water", icon:Droplets, color:"#55b9e9", query:'way["waterway"~"river|stream|canal|drain"](6,68,37,98);relation["waterway"="river"](6,68,37,98);way["natural"="water"](6,68,37,98);way["landuse"="reservoir"](6,68,37,98);'  },
  { id:"green", label:"Parks & green cover", short:"Green", icon:Trees, color:"#71c99b", query:'way["leisure"~"park|garden|nature_reserve"](6,68,37,98);relation["leisure"~"park|nature_reserve"](6,68,37,98);way["landuse"~"forest|grass|meadow"](6,68,37,98);way["natural"~"wood|scrub"](6,68,37,98);'  },
  { id:"mobility", label:"Public transport", short:"Transit", icon:TrainFront, color:"#b69aef", query:'node["railway"~"station|halt"](6,68,37,98);node["amenity"~"bus_station|bus_stop"](6,68,37,98);'  },
  { id:"ev", label:"EV charging", short:"EV", icon:Zap, color:"#a9d66f", query:'node["amenity"="charging_station"](6,68,37,98);way["amenity"="charging_station"](6,68,37,98);'  },
  { id:"industry", label:"Industry & utilities", short:"Industry", icon:Factory, color:"#e5a16f", query:'way["landuse"="industrial"](6,68,37,98);node["power"~"substation|plant|generator"](6,68,37,98);way["power"="plant"](6,68,37,98);' },
  { id:"cycling", label:"Walking & cycling", short:"Active travel", icon:Bike, color:"#e6a4c5", query:'way["highway"~"cycleway|path|footway|pedestrian"](6,68,37,98);'  },
];

const sections = [
  {id:"gaps",label:"Access gaps",icon:Crosshair,desc:"Find under-served neighbourhoods."},
  { id:"climate", label:"Climate & nature", icon:CloudSun, desc:"Explore the natural systems shaping places." },
  { id:"energy", label:"Clean energy", icon:Zap, desc:"Find renewable energy and power infrastructure." },
  { id:"cities", label:"Better city living", icon:Building2, desc:"Discover the places and services that make cities work." },
  { id:"projects", label:"Local solutions", icon:Leaf, desc:"Browse projects and ideas for a greener India." },
  { id:"saved", label:"My places", icon:Bookmark, desc:"Keep home, work and favourite places close." },
];

const indiaCenter = [22.8, 79.0];
const markerIcon = L.divIcon({ className:"atlas-pin", html:'<span></span>', iconSize:[18,18], iconAnchor:[9,9] });

function FlyToHandler() {
  const map = useMap();
  useEffect(() => {
    const fly = (e) => map.flyTo([e.detail.lat, e.detail.lng], e.detail.zoom || 12, { duration:1.25 });
    window.addEventListener("atlas:fly", fly);
    return () => window.removeEventListener("atlas:fly", fly);
  }, [map]);
  return null;
}

function Viewport({ onChange }) {
  const map = useMap();
  useMapEvents({ moveend: () => {
    const c = map.getCenter();
    onChange({ lat:c.lat, lng:c.lng, zoom:map.getZoom() });
  }});
  return null;
}

function MapPointer({ onPointer }) {
  const lastUpdate=useRef(0);
  useMapEvents({ mousemove: e => { const now=Date.now(); if(now-lastUpdate.current>100){lastUpdate.current=now;onPointer({lat:e.latlng.lat,lng:e.latlng.lng});} }, mouseout: () => onPointer(null) });
  return null;
}
function MapBridge({ mapRef }) { const map=useMap(); useEffect(()=>{mapRef.current=map;return ()=>{mapRef.current=null};},[map,mapRef]); return null; }

const cache = new Map();
let running = 0;
const waiting = [];
const next = () => { while (running < 2 && waiting.length) { running++; waiting.shift()().finally(()=>{ running--; next(); }); } };
const MIN_ZOOM = 9;
function MapLayer({ layer, onStatus }) {
  const map = useMap();
  const [shown,setShown] = useState(null);
  const [view,setView] = useState(0);
  useMapEvents({ moveend: () => setView(v=>v+1) });
  useEffect(() => {
    const controller = new AbortController();
    const report = (text, retry) => onStatus(layer.id, { text, retry: retry ? () => setView(v=>v+1) : null });
    if (map.getZoom() < MIN_ZOOM) { setShown(null); report("zoom in to level 9 to load"); return; }
    const box = map.getBounds();
    const bbox = [Math.floor(box.getSouth()*10)/10, Math.floor(box.getWest()*10)/10, Math.ceil(box.getNorth()*10)/10, Math.ceil(box.getEast()*10)/10].join(",");
    const key = `${layer.id}:${bbox}`;
    const show = r => { setShown({ key, ...r }); report(r.partial ? `${r.features.length} shown, partial: zoom in` : r.features.length ? `${r.features.length} mapped here` : "none mapped in OpenStreetMap here"); };
    if (cache.has(key)) { show(cache.get(key)); return; }
    setShown(null);
    const load = async () => {
      if (controller.signal.aborted) return;
      for (const [n,url] of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"].entries()) {
        report(`loading from server ${n+1} of 2 (up to 30 s)…`);
        const timeout = setTimeout(()=>controller.signal.dispatchEvent(new Event("slow")), 30000);
        const attempt = new AbortController();
        const stop = () => attempt.abort();
        controller.signal.addEventListener("abort", stop); controller.signal.addEventListener("slow", stop);
        try {
          const res = await fetch(url,{method:"POST",body:buildQuery(layer.query,bbox),signal:attempt.signal});
          if (!res.ok) continue;
          const json = await res.json();
          if (json.remark || !Array.isArray(json.elements)) continue;
          const result = { features: toFeatures(json.elements), partial: json.elements.length >= 3000 };
          cache.set(key, result); show(result); return;
        } catch { if (controller.signal.aborted) return; }
        finally { clearTimeout(timeout); controller.signal.removeEventListener("abort", stop); controller.signal.removeEventListener("slow", stop); }
      }
      report("failed to load (busy, timed out or unavailable)", true);
    };
    const timer = setTimeout(()=>{ report("waiting for another layer to finish…"); waiting.push(load); next(); }, 600);
    return ()=>{ clearTimeout(timer); controller.abort(); };
  },[layer,view,map,onStatus]);
  if(!shown) return null;
  return <GeoJSON key={shown.key} data={{type:"FeatureCollection",features:shown.features}} style={{color:layer.color,weight:4,opacity:1,fillColor:layer.color,fillOpacity:.38}} pointToLayer={(_,ll)=>L.circleMarker(ll,{radius:10,color:"#ffffff",fillColor:layer.color,fillOpacity:1,weight:3})} onEachFeature={(f,l)=>l.bindPopup(`<strong>${String(f.properties?.name || layer.label).replace(/[<>&"]/g,"")}</strong><br/><small>${layer.label} · OpenStreetMap</small>`)} />;
}

function App() {
  const [drawerOpen,setDrawerOpen] = useState(false);
  
  const [activeSection,setActiveSection] = useState(null);
  const [activeLayers,setActiveLayers] = useState([]);
  const [search,setSearch] = useState("");
  const [searchResults,setSearchResults] = useState([]);
  const [searchOpen,setSearchOpen] = useState(false);
  const [accountOpen,setAccountOpen] = useState(false);
  const [account,setAccount] = useState(()=>localStorage.getItem("atlas-user") || "");
  const [authOpen,setAuthOpen] = useState(false);
  const [authName,setAuthName] = useState("");
  const [home,setHome] = useState(()=>safeLoad("atlas-home",null,isPlace));
  const [work,setWork] = useState(()=>safeLoad("atlas-work",null,isPlace));
  const [favorites,setFavorites] = useState(()=>safeLoad("atlas-favorites",[],isPlaces));
  const [mapStyle,setMapStyle] = useState("street");
  const [mapLanguage,setMapLanguage] = useState(()=>safeLoad("atlas-language","english",v=>v==="local"||v==="english"));
  const [position,setPosition] = useState({lat:indiaCenter[0],lng:indiaCenter[1],zoom:5});
  const [notice,setNotice] = useState("");
  const [selectedPlace,setSelectedPlace] = useState(null);
  const [showMapTools,setShowMapTools] = useState(false);
  const [pointer,setPointer] = useState(null);
  const [liveConditions,setLiveConditions] = useState(null);
  const [conditionsLoading,setConditionsLoading] = useState(false);
  const [status,setStatus] = useState({});
  const [baseMapReady,setBaseMapReady] = useState(false);
  const onStatus = useCallback((id,v)=>setStatus(o=>({...o,[id]:v})),[]);
  const onBaseMapReady = useCallback(ready=>setBaseMapReady(ready),[]);
  const [searchState,setSearchState] = useState("idle");
  const [cursor,setCursor] = useState(-1);
  const searchCache = useRef(new Map());
  const mapRef = useRef(null);
  const [gap,setGap] = useState(null);
  useEffect(()=>{ try { localStorage.setItem("atlas-language",JSON.stringify(mapLanguage)); } catch { /* storage unavailable */ } },[mapLanguage]);
  const searchRef = useRef(null);
  const searchAbort = useRef(null);
  const searchTimer = useRef(null);

  const activeDetails = useMemo(()=>layers.filter(l=>activeLayers.includes(l.id)),[activeLayers]);
  useEffect(()=>{
    if(!activeLayers.includes("air") && !activeLayers.includes("climate-live")){setLiveConditions(null);return;}
    let cancelled=false; setConditionsLoading(true);
    const {lat,lng}=position;
    Promise.all([
      fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lng}&current=us_aqi,european_aqi,pm2_5,pm10`).then(r=>r.ok?r.json():null),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m`).then(r=>r.ok?r.json():null)
    ]).then(([air,weather])=>{if(!cancelled)setLiveConditions({air:air?.current,weather:weather?.current});}).catch(()=>{if(!cancelled)setLiveConditions(null);}).finally(()=>{if(!cancelled)setConditionsLoading(false);});
    return ()=>{cancelled=true;};
  },[activeLayers,position.lat,position.lng]);
  const flyTo = (lat,lng,zoom=12) => window.dispatchEvent(new CustomEvent("atlas:fly",{detail:{lat,lng,zoom}}));
  const toggleLayer = id => setActiveLayers(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);
  const clearLayers = () => setActiveLayers([]);

  const positionRef = useRef(position);
  positionRef.current = position;
  const local = localMatches(search);
  const shown = [...local, ...searchResults.filter(r=>!local.some(l=>l.name===r.name))];
  const runSearch = useCallback(async (term) => {
    const q = term.trim();
    searchAbort.current?.abort(); setCursor(-1);
    if (q.length < 2) { setSearchResults([]); setSearchState("idle"); return; }
    const key = `${mapLanguage}:${q.toLowerCase()}`;
    if (searchCache.current.has(key)) { setSearchResults(searchCache.current.get(key)); setSearchState("done"); return; }
    const controller = new AbortController(); searchAbort.current = controller;
    setSearchState("loading");
    try {
      const u = new URL("https://photon.komoot.io/api/");
      Object.entries({ q, limit:8, countrycode:"IN", lat:positionRef.current.lat, lon:positionRef.current.lng, lang:mapLanguage==="english"?"en":"default" }).forEach(([k,v])=>u.searchParams.set(k,String(v)));
      const r = await fetch(u,{signal:controller.signal});
      if (!r.ok) throw new Error();
      const results = ((await r.json()).features || []).map((f,i)=>{
        const p = f.properties || {};
        const name = p.name || p.street || p.city || p.county || "Unnamed place";
        const address = [...new Set([p.name,p.street,p.district,p.city,p.state,p.country].filter(Boolean))].join(", ");
        return { id:`${p.osm_type}-${p.osm_id}-${i}`, name, display_name:address||name, lat:f.geometry.coordinates[1], lon:f.geometry.coordinates[0] };
      });
      if (controller.signal.aborted) return;
      searchCache.current.set(key,results); setSearchResults(results); setSearchState("done");
    } catch { if (!controller.signal.aborted) { setSearchResults([]); setSearchState("error"); } }
  },[mapLanguage]);
  const doSearch = e => { e?.preventDefault(); clearTimeout(searchTimer.current); setSearchOpen(true); runSearch(search); };
  const onSearchKey = e => {
    if (!searchOpen || !shown.length) return;
    if (e.key==="ArrowDown" || e.key==="ArrowUp") { e.preventDefault(); const d=e.key==="ArrowDown"?1:-1; setCursor(c=>c<0&&d<0?shown.length-1:(c+d+shown.length)%shown.length); }
    else if (e.key==="Enter" && cursor>=0) { e.preventDefault(); choosePlace(shown[cursor]); }
  };
  useEffect(()=>{
    searchAbort.current?.abort(); setSearchResults([]); setCursor(-1);
    if(!searchOpen || search.trim().length<2){setSearchState("idle");return;}
    setSearchState("loading");
    searchTimer.current=setTimeout(()=>runSearch(search),250);
    return ()=>clearTimeout(searchTimer.current);
  },[search,searchOpen,runSearch]);
  useEffect(()=>{
    const outside=e=>{if(searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);};
    const key=e=>{if(e.key==="Escape"){setSearchOpen(false);setSearchResults([]);}};
    document.addEventListener("pointerdown",outside); document.addEventListener("keydown",key);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key);searchAbort.current?.abort();};
  },[]);
  const choosePlace = p => {
    const place={name:p.name||p.display_name.split(",")[0],address:p.display_name,lat:Number(p.lat),lng:Number(p.lon)};
    setSelectedPlace(place);setSearch(place.name);setSearchResults([]);setSearchOpen(false);flyTo(place.lat,place.lng,13);
  };
  const savePlace = kind => {
    if(!selectedPlace){setNotice("Search for a place first, then choose it on the map.");return;}
    const value={...selectedPlace};
    if(kind==="home"){setHome(value);localStorage.setItem("atlas-home",JSON.stringify(value));setNotice("Home location saved.");}
    else {setWork(value);localStorage.setItem("atlas-work",JSON.stringify(value));setNotice("Work location saved.");}
  };
  const saveFavorite = () => {
    if(!selectedPlace){setNotice("Choose a place on the map before saving it.");return;}
    const exists=favorites.some(p=>p.name===selectedPlace.name && p.lat===selectedPlace.lat);
    const next=exists?favorites.filter(p=>!(p.name===selectedPlace.name && p.lat===selectedPlace.lat)):[...favorites,selectedPlace];
    setFavorites(next);localStorage.setItem("atlas-favorites",JSON.stringify(next));setNotice(exists?"Removed from saved places.":"Place saved to My places.");
  };
  const login = e => {e.preventDefault();if(!authName.trim())return;setAccount(authName.trim());localStorage.setItem("atlas-user",authName.trim());setAuthOpen(false);setNotice(`Welcome, ${authName.trim()}.`);};
  const logout = () => {setAccount("");localStorage.removeItem("atlas-user");setAccountOpen(false);setNotice("You are signed out.");};
  const locate = () => {
    if(!navigator.geolocation){setNotice("Location is not available in this browser.");return;}
    navigator.geolocation.getCurrentPosition(p=>flyTo(p.coords.latitude,p.coords.longitude,13),()=>setNotice("Location permission was not granted."));
  };
  const setSection = id => {setActiveSection(id);setDrawerOpen(true);};
  const selectedSection = sections.find(s=>s.id===activeSection);

  return <div className="atlas-shell">
    <div className="map-stage"><MapContainer center={indiaCenter} zoom={5.5} minZoom={4} maxZoom={18} zoomControl={false} className="full-map">
      {(gap?.view==="plan"?gap.planCells:gap?.cells)?.map(c=><Rectangle key={gap.city+(gap.view||"")+c.id} bounds={c.bounds} pathOptions={{stroke:false,fillOpacity:.45,fillColor:c.score>66?"#c92a2a":c.score>33?"#f08c00":c.score>0?"#ffd43b":"#2f9e44"}}/>)}
      <VectorBase language={mapLanguage} terrain={mapStyle==="terrain"} active={activeDetails.map(l=>l.id)} onStatus={onStatus} onReady={onBaseMapReady}/>
      <FlyToHandler/>
      <MapBridge mapRef={mapRef}/>
      <Viewport onChange={setPosition}/>
      <MapPointer onPointer={setPointer}/>
      {activeDetails.filter(l=>!TILE_LAYERS[l.id]).map(layer=><MapLayer key={layer.id} layer={layer} onStatus={onStatus}/>)}
      {[selectedPlace,...favorites].filter(Boolean).map((p,i)=><Marker key={`${i}-${p.lat},${p.lng}`} position={[p.lat,p.lng]} icon={markerIcon}><Popup>{p.name}</Popup></Marker>)}
      {home && <Marker position={[home.lat,home.lng]} icon={markerIcon}><Popup><b>Home</b><br/>{home.name}</Popup></Marker>}
      {work && <Marker position={[work.lat,work.lng]} icon={markerIcon}><Popup><b>Work</b><br/>{work.name}</Popup></Marker>}
    </MapContainer>
    {!baseMapReady && <div className="map-loading-surface" role="status" aria-live="polite">
      <div className="map-loading-card">
        <span className="map-loading-mark" aria-hidden="true"><i/><i/><i/></span>
        <span className="map-loading-copy"><b>Preparing your map</b><small>Loading geographic layers…</small></span>
        <span className="map-loading-track"><i/></span>
      </div>
    </div>}
    </div>

    <div className="map-wash" aria-hidden="true"/>
    <header className="floating-top">
      <Logo position={position} onHome={()=>{setDrawerOpen(false);setActiveSection(null);flyTo(...indiaCenter,5);}} onGo={x=>flyTo(x.lat,x.lng,11)} onMessage={setNotice}/>
      <form ref={searchRef} className={`map-search ${searchOpen?"expanded":""}`} onSubmit={doSearch}>
        <Search size={18}/>
        <input value={search} onFocus={()=>setSearchOpen(true)} onKeyDown={onSearchKey} role="combobox" aria-expanded={searchOpen} aria-controls="search-list" onChange={e=>{setSearch(e.target.value);setSearchResults([]);setSelectedPlace(null);}} placeholder="Find a city, place or project..." aria-label="Search places"/>
        {searchState==="loading" && <span className="search-spinner"/>}
        {search && <button type="button" className="search-clear" onClick={()=>{setSearch("");setSearchResults([]);setSelectedPlace(null);}}><X size={15}/></button>}
        <button className="search-submit" type="submit" aria-label="Search"><ArrowUpRight size={16}/></button>
        {searchOpen && search.trim().length>=2 && <div className="search-popover" id="search-list" role="listbox">
          {searchState==="loading" && <div className="search-message">Searching…</div>}
          {searchState==="error" && <div className="search-message">Search is unavailable. Press Enter to retry.</div>}
          {searchState==="done" && !shown.length && <div className="search-message">No matching places found in India.</div>}
          {shown.map((p,i)=><button type="button" role="option" aria-selected={i===cursor} style={i===cursor?{background:"#e2f0e5"}:undefined} key={p.id} onClick={()=>choosePlace(p)}><MapPin size={16}/><span><b>{p.name||p.display_name.split(",")[0]}</b><small>{p.display_name}</small></span></button>)}
        </div>}
      </form>
      <div className="top-right">
        <button className="account-orb" onClick={()=>setAccountOpen(v=>!v)} aria-label="Account"><UserRound size={19}/>{account && <span className="account-dot"/>}</button>
        {accountOpen && <div className="account-popover">
          <div className="account-heading"><span className="avatar">{account?account[0].toUpperCase():"G"}</span><span><b>{account||"Your Atlas"}</b><small>{account?"Personal workspace":"Explore without signing in"}</small></span></div>
          {account ? <button onClick={logout}><LogOut size={15}/> Sign out</button> : <button onClick={()=>{setAuthOpen(true);setAccountOpen(false);}}><LogIn size={15}/> Sign in / Create account</button>}
          <div className="account-divider"/>
          <button onClick={()=>setSection("saved")}><Bookmark size={15}/> My saved places</button>
        </div>}
      </div>
    </header>

    <aside className={`nav-rail ${drawerOpen?"rail-open":""}`}>
      <button className="rail-menu" onClick={()=>setDrawerOpen(v=>!v)} aria-label={drawerOpen?"Close menu":"Open menu"}>{drawerOpen?<X size={20}/>:<Menu size={20}/>}</button>
      <div className="rail-divider"/>
      <button className={`rail-item ${!activeSection?"selected":""}`} title="Explore map" onClick={()=>{setActiveSection(null);setDrawerOpen(false);}}><Compass size={19}/><span>Explore</span></button>
      {sections.map(s=>{const I=s.icon;return <button key={s.id} className={`rail-item ${activeSection===s.id?"selected":""}`} title={s.label} onClick={()=>setSection(s.id)}><I size={19}/><span>{s.label}</span></button>;})}
      <div className="rail-spacer"/>
      <button className="rail-item" title="Map layers" onClick={()=>setShowMapTools(v=>!v)}><Layers3 size={19}/><span>Map view</span></button>
    </aside>

    <div className="filter-stack" aria-label="Map filters">
      <button className={`language-bubble ${mapLanguage==="english"?"on":""}`} onClick={()=>setMapLanguage(v=>v==="local"?"english":"local")} title="Switch map label language"><Globe2 size={18}/><span>{mapLanguage==="local"?"Local labels":"English labels"}</span><span className="language-state">EN</span></button>
      <div className="filter-caption">MAP LAYERS</div>
      {layers.map(layer=>{const I=layer.icon;const on=activeLayers.includes(layer.id);return <button key={layer.id} className={`filter-bubble ${on?"on":""}`} style={{"--layer":layer.color}} onClick={()=>toggleLayer(layer.id)} aria-pressed={on} title={layer.label}><I size={18} strokeWidth={2.3}/><span>{layer.label}</span>{on&&<Check size={14} className="bubble-check"/>}</button>;})}
      {activeLayers.length>0 && <button className="clear-bubble" onClick={clearLayers} title="Clear all filters"><RotateCcw size={17}/><span>Clear filters</span></button>}
    </div>

    {drawerOpen && <><button className="drawer-scrim" onClick={()=>setDrawerOpen(false)} aria-label="Close navigation panel"/><section className={`side-drawer ${activeSection?"insight-drawer":""}`}>
      <div className="drawer-top"><div><span className="eyebrow">ATLAS INDIA</span><h2>{selectedSection?.label||"Explore India"}</h2><p>{selectedSection?.desc||"A living map of cleaner, greener places."}</p></div><button className="close-drawer" onClick={()=>setDrawerOpen(false)}><X size={18}/></button></div>
      {!activeSection && <div className="drawer-content">
        <div className="welcome-card"><Sparkles size={18}/><div><b>Your map, your India</b><p>Turn on map layers to explore the places and systems around you.</p></div></div>
        <h3>Explore by theme</h3>
        {sections.slice(0,4).map(s=>{const I=s.icon;return <button className="section-link" key={s.id} onClick={()=>setSection(s.id)}><span className="section-icon"><I size={19}/></span><span><b>{s.label}</b><small>{s.desc}</small></span><ChevronRight size={17}/></button>;})}
        <h3>Your shortcuts</h3>
        <div className="home-work-list">
          <button onClick={()=>home?flyTo(home.lat,home.lng,13):(setSearchOpen(true),setSearch(""),searchRef.current?.querySelector("input")?.focus(),setNotice("Search for your home area, select it, then choose Set as home."))}><Home size={17}/><span><b>Home</b><small>{home?.name||"Set your home location"}</small></span><ChevronRight size={15}/></button>
          <button onClick={()=>work?flyTo(work.lat,work.lng,13):(setSearchOpen(true),setSearch(""),searchRef.current?.querySelector("input")?.focus(),setNotice("Search for your workplace, select it, then choose Set as work."))}><BriefcaseBusiness size={17}/><span><b>Work</b><small>{work?.name||"Set your work location"}</small></span><ChevronRight size={15}/></button>
        </div>
      </div>}
      {["climate","energy","cities"].includes(activeSection) && <Insights section={activeSection} position={position} active={activeLayers} onToggle={toggleLayer}/>}
      {activeSection==="gaps" && <GapFinder result={gap} onResult={r=>{setGap(r);const c=r.cells;flyTo(c.reduce((a,x)=>a+x.mid[0],0)/c.length,c.reduce((a,x)=>a+x.mid[1],0)/c.length,13);}} onGo={c=>{flyTo(c.mid[0],c.mid[1],16);setDrawerOpen(false);}}/>}
      {activeSection==="projects" && <Projects onGo={x=>{flyTo(x.lat,x.lng,11);setDrawerOpen(false);}}/>}
      {activeSection==="saved" && <div className="drawer-content">
        <div className="saved-places">
          <h3>Your shortcuts</h3>
          {[{kind:"home",label:"Home",value:home,icon:Home},{kind:"work",label:"Work",value:work,icon:BriefcaseBusiness}].map(x=>{const I=x.icon;return <div className="saved-row" key={x.kind}><span className="saved-icon"><I size={18}/></span><span><b>{x.label}</b><small>{x.value?.name||"Not set yet"}</small></span>{x.value&&<button onClick={()=>flyTo(x.value.lat,x.value.lng,13)}><Navigation size={15}/></button>}</div>;})}
          <h3>Favourite places</h3>
          {favorites.length===0?<div className="empty-saved"><Bookmark size={23}/><b>No saved places yet</b><p>Search for a place, then tap the bookmark on its map card.</p></div>:favorites.map((p,i)=><button className="favorite-row" key={`${p.name}-${i}`} onClick={()=>flyTo(p.lat,p.lng,13)}><MapPin size={17}/><span><b>{p.name}</b><small>{p.address}</small></span><ChevronRight size={15}/></button>)}
        </div>
      </div>}
      <div className="drawer-bottom"><span className="online-dot"/> Map data © OpenStreetMap contributors <button onClick={()=>setShowMapTools(v=>!v)}><SlidersHorizontal size={15}/> Map settings</button></div>
    </section></>}

    {showMapTools && <div className="map-tools-pop"><b>Map appearance</b><button className={mapStyle==="street"?"chosen":""} onClick={()=>setMapStyle("street")}>Standard map {mapStyle==="street"&&<Check size={15}/>}</button><button className={mapStyle==="terrain"?"chosen":""} onClick={()=>setMapStyle("terrain")}>Terrain {mapStyle==="terrain"&&<Check size={15}/>}</button><button onClick={()=>{setMapStyle("street");clearLayers();flyTo(...indiaCenter,5);}}>Reset map <RotateCcw size={14}/></button></div>}

    <div className="map-actions">
      <button title="Zoom in" onClick={()=>mapRef.current?.zoomIn()}><Plus size={18}/></button>
      <button title="Zoom out" onClick={()=>mapRef.current?.zoomOut()}><Minus size={18}/></button>
      <button title="Use my location" onClick={locate}><LocateFixed size={18}/></button>
      <button title="Return to India" onClick={()=>flyTo(...indiaCenter,5.5)}><Compass size={18}/></button>
      <button title="Toggle full screen" onClick={()=>{if(!document.fullscreenElement) document.documentElement.requestFullscreen?.(); else document.exitFullscreen?.();}}><Maximize2 size={18}/></button>
      
    </div>

    {selectedPlace && <div className="place-card">
      <div className="place-card-head"><span className="place-pin"><MapPin size={17}/></span><div><small>SELECTED PLACE</small><b>{selectedPlace.name}</b><span>{selectedPlace.address}</span></div><button className="place-close" onClick={()=>setSelectedPlace(null)}><X size={16}/></button></div>
      <div className="place-actions"><button onClick={()=>savePlace("home")}><Home size={15}/> Set as home</button><button onClick={()=>savePlace("work")}><BriefcaseBusiness size={15}/> Set as work</button><button className={favorites.some(p=>p.name===selectedPlace.name)?"saved":""} onClick={saveFavorite}><Bookmark size={15}/> Save place</button><button onClick={()=>window.open(`https://www.google.com/maps/dir/?api=1&destination=${selectedPlace.lat},${selectedPlace.lng}`,"_blank","noopener,noreferrer")}><Route size={15}/> Directions</button></div>
    </div>}

    {activeLayers.includes("air") && <div className="live-data-card"><div><b>Conditions near map centre</b><small>Open-Meteo · updates as you move the map</small></div>{conditionsLoading?<span>Updating…</span>:liveConditions?<div className="live-metrics"><span><b>{liveConditions.air?.us_aqi ?? "—"}</b><small>US AQI</small></span><span><b>{liveConditions.air?.pm2_5?.toFixed?.(1) ?? "—"}</b><small>PM2.5 μg/m³</small></span><span><b>{liveConditions.weather?.temperature_2m ?? "—"}°</b><small>Temperature</small></span><span><b>{liveConditions.weather?.wind_speed_10m ?? "—"}</b><small>Wind km/h</small></span></div>:<span>Live readings unavailable for this location right now.</span>}</div>}
    {activeDetails.length>0 && <div role="status" style={{position:"absolute",zIndex:660,right:16,top:76,maxWidth:230,maxHeight:"30vh",overflow:"auto",padding:"8px 10px",borderRadius:12,background:"#fbfff4f2",color:"#214d3d",fontSize:11}}>{activeDetails.map(l=><div key={l.id}><b>{l.short}:</b> {status[l.id]?.text} {status[l.id]?.retry&&<button onClick={status[l.id].retry}>Retry</button>}</div>)}</div>}
    {gap && <button style={{position:"absolute",zIndex:660,bottom:56,left:"50%",transform:"translateX(-50%)",padding:"6px 12px",borderRadius:99,border:0,background:"#123c31",color:"#fff",fontSize:11}} onClick={()=>setGap(null)}>Gap score: green none, yellow low, orange medium, red high · Clear ✕</button>}
    <div className="map-coordinates"><Crosshair size={12}/>{pointer?`${Math.abs(pointer.lat).toFixed(4)}° ${pointer.lat>=0?"N":"S"}, ${Math.abs(pointer.lng).toFixed(4)}° ${pointer.lng>=0?"E":"W"}`:`${position.lat.toFixed(3)}°, ${position.lng.toFixed(3)}°`}<span>·</span> Zoom {position.zoom}</div>
    {notice && <div className="toast" role="status">{notice}<button onClick={()=>setNotice("")}><X size={15}/></button></div>}

    {authOpen && <div className="modal-backdrop" onClick={()=>setAuthOpen(false)}><form className="auth-modal" onSubmit={login} onClick={e=>e.stopPropagation()}><button type="button" className="modal-close" onClick={()=>setAuthOpen(false)}><X size={18}/></button><div className="auth-logo"><Globe2 size={26}/></div><span className="eyebrow">WELCOME TO ATLAS</span><h2>Your India, at a glance.</h2><p>Sign in to keep your favourite places and map shortcuts on this device.</p><label>Your name or email</label><input autoFocus value={authName} onChange={e=>setAuthName(e.target.value)} placeholder="Enter your name or email" required/><button className="auth-submit" type="submit">Continue <ArrowUpRight size={16}/></button><small>This is a local profile for this browser. No password or secure account is created.</small></form></div>}
  </div>;
}

export default App;
