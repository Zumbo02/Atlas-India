import { useEffect, useState } from "react";
import { useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "maplibre-gl/dist/maplibre-gl.css";
import { STYLE_URL, TILE_LAYERS, labelField } from "./mapstyle.js";

export default function VectorBase({ language, terrain, active, onStatus, onReady }) {
  const map = useMap();
  const [gl,setGl] = useState(null);
  const [error,setError] = useState(false);
  const [zoom,setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });

  useEffect(() => {
    // Use the keyless OpenFreeMap vector style as the sole basemap.
    // CARTO's public raster tiles now require an API key; using them as a
    // temporary underlay causes an "API key required" watermark during startup.
    // The Leaflet container's background provides a clean loading surface until
    // the vector style is ready.
    let layer, gone = false, maplibre;
    onReady(false);
    import("@maplibre/maplibre-gl-leaflet").then(() => {
      if (gone) return;
      layer = L.maplibreGL({ style: STYLE_URL, fadeDuration: 0, pixelRatio: Math.min(window.devicePixelRatio || 1, 1.5), attribution: '<a href="https://openfreemap.org">OpenFreeMap</a> © OpenMapTiles © OpenStreetMap contributors · Terrain: Mapzen' }).addTo(map);
      maplibre = layer.getMaplibreMap();
      // The style event fires before every visible tile has finished downloading.
      // Reveal the real map as soon as its style is usable; tiles then fill in progressively.
      maplibre.once("style.load", () => {
        if (gone) return;
        setError(false);
        setGl(maplibre);
        onReady(true);
      });
      maplibre.on("error", event => {
        // Tile-level errors can be transient; only treat a style/source failure as fatal.
        if (!maplibre.isStyleLoaded() && event?.error) setError(true);
      });
    }).catch(() => { if (!gone) { setError(true); onReady(false); } });
    return () => { gone = true; onReady(false); setGl(null); layer?.remove(); };
  }, [map, onReady]);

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
