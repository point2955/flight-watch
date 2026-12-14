import fs from "fs"; import * as shp from "shapefile"; import { topology } from "topojson-server"; import { merge, feature } from "topojson-client"; import { presimplify, simplify, quantile } from "topojson-simplify";
const src = await shp.read("node_modules/jpn-atlas/build/polbnda_jpn.shp", "node_modules/jpn-atlas/build/polbnda_jpn.dbf", { encoding: "utf-8" });
const fsx = src.features.filter((f) => f.properties.adm_code && f.properties.adm_code !== "UNK").map((f) => ({ ...f, id: f.properties.adm_code, properties: {} }));
let t = topology({ m: { type: "FeatureCollection", features: fsx } }, 1e5);
t = presimplify(t); t = simplify(t, quantile(t, 0.04));
const groups = {}; for (const g of t.objects.m.geometries) (groups[g.id.slice(0, 2)] ||= []).push(g);
const out = Object.entries(groups).map(([id, gs]) => ({ type: "Feature", id, geometry: merge(t, gs) }));
fs.writeFileSync("prefs.json", JSON.stringify({ type: "FeatureCollection", features: out }));
console.log(out.length, fs.statSync("prefs.json").size);
