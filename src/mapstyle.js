export const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const labelField = language => language === "english"
  ? ["coalesce", ["get","name_en"], ["get","name:en"], ["get","name:latin"], ["get","name"]]
  : ["coalesce", ["get","name"], ["get","name_en"]];
const line = (color, width) => ({ type:"line", paint:{ "line-color":color, "line-width":width } });
const fill = color => ({ type:"fill", paint:{ "fill-color":color, "fill-opacity":.45 } });
const is = (key, ...values) => ["match", ["get",key], values, true, false];
// Layers drawn straight from the base map's own tiles: [leaflet min zoom, parts]
export const TILE_LAYERS = {
  water: [3, [{ "source-layer":"water", ...fill("#0077ff") }, { "source-layer":"waterway", ...line("#0077ff",2.5) }]],
  green: [8, [{ "source-layer":"park", ...fill("#14a44d") }, { "source-layer":"landcover", filter:is("class","wood","grass"), ...fill("#14a44d") }]],
  mobility: [10, [{ "source-layer":"transportation", filter:is("class","rail","transit"), ...line("#7b2cbf",4) }, { "source-layer":"poi", filter:is("class","bus","railway"), type:"circle", paint:{ "circle-color":"#7b2cbf", "circle-radius":6, "circle-stroke-color":"#fff", "circle-stroke-width":2 } }]],
  industry: [10, [{ "source-layer":"landuse", filter:is("class","industrial"), ...fill("#d9480f") }]],
  cycling: [14, [{ "source-layer":"transportation", filter:is("subclass","cycleway","footway","path","pedestrian"), ...line("#e8590c",3) }]],
};
