import { useEffect, useState } from "react";
import { useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import { STYLE_URL, TILE_LAYERS, labelField } from "./mapstyle.js";

export default function VectorBase({ language, terrain, active, onStatus }) {
  const map = useMap();
  const [gl,setGl] = useState(null);
  const [error,setError] = useState(false);
  const [zoom,setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  useEffect(() => {
    // Light picture tiles appear at once; the vector map (a large download) replaces them when ready.
    const quick = L.tileLayer("https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png", { attribution:"© OpenStreetMap contributors © CARTO" }).addTo(map);
    let layer, gone = false;
    import("@maplibre/maplibre-gl-leaflet").then(() => {
      if (gone) return;
      layer = L.maplibreGL({ style: STYLE_URL, fadeDuration: 0, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © OpenMapTiles © OpenStreetMap contributors · Terrain: Mapzen' }).addTo(map);
      const m = layer.getMaplibreMap();
      m.on("load", () => { setError(false); setGl(m); quick.remove(); });
      m.on("error", () => { if (!m.isStyleLoaded()) setError(true); });
    }).catch(() => setError(true));
    return () => { gone = true; setGl(null); quick.remove(); layer?.remove(); };
  }, [map]);

  useEffect(() => {
    if (!gl) return;
    for (const l of gl.getStyle().layers)
      if (l.type === "symbol" && JSON.stringify(l.layout?.["text-field"] ?? "").includes("name"))
        gl.setLayoutProperty(l.id, "text-field", labelField(language));
  }, [gl, language]);

  useEffect(() => {
    if (!gl) return;
    const style = gl.getStyle();
    const source = Object.keys(style.sources).find(k => style.sources[k].type === "vector");
    const below = style.layers.find(l => l.type === "symbol")?.id;
    const added = [];
    if (terrain) {
      if (!gl.getSource("dem")) gl.addSource("dem", { type:"raster-dem", encoding:"terrarium", tileSize:256, maxzoom:14, tiles:["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"] });
      gl.addLayer({ id:"atlas-hills", type:"hillshade", source:"dem" }, below);
      added.push("atlas-hills");
    }
    for (const id of active) (TILE_LAYERS[id]?.[1] || []).forEach((part, i) => {
      gl.addLayer({ ...part, id:`atlas-${id}-${i}`, source }, below);
      added.push(`atlas-${id}-${i}`);
    });
    return () => added.forEach(id => { if (gl.style && gl.getLayer(id)) gl.removeLayer(id); });
  }, [gl, terrain, active.join()]);

  useEffect(() => {
    for (const id of active) if (TILE_LAYERS[id]) {
      const min = TILE_LAYERS[id][0];
      onStatus(id, { text: error ? "base map failed to load: check connection and reload" : !gl ? "loading map…" : zoom < min ? `zoom in to level ${min}` : "highlighted on map" });
    }
  }, [gl, error, zoom, active.join(), onStatus]);
  return null;
}
