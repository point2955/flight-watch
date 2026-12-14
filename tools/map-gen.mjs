import rewind from "@mapbox/geojson-rewind";
import fs from "fs";
import { feature } from "topojson-client";
import { geoMercator, geoPath } from "d3-geo";
const topo = JSON.parse(fs.readFileSync("node_modules/world-atlas/countries-10m.json"));
const jp = feature(topo, topo.objects.countries).features.find((f) => f.id === "392");
// region, note shown under the name, [lat, lon]
const A = {
  CTS: ["北海道", "北海道・札幌、小樽", 42.775, 141.692], HKD: ["北海道", "北海道・函館市區", 41.770, 140.822], AKJ: ["北海道", "北海道・富良野、美瑛", 43.671, 142.447],
  AOJ: ["東北", "青森縣・青森、弘前", 40.735, 140.690], AXT: ["東北", "秋田縣・秋田、角館", 39.616, 140.219], HNA: ["東北", "岩手縣・盛岡、平泉", 39.428, 141.135], SDJ: ["東北", "宮城縣・仙台、松島", 38.139, 140.917],
  NRT: ["關東", "千葉縣・東京都心", 35.765, 140.386], HND: ["關東", "東京都・東京都心", 35.549, 139.780], IBR: ["關東", "茨城縣・東京近郊", 36.181, 140.415],
  KIJ: ["中部", "新潟縣・新潟市區", 37.956, 139.121], TOY: ["中部", "富山縣・立山黑部", 36.648, 137.188], KMQ: ["中部", "石川縣・金澤", 36.395, 136.407], FSZ: ["中部", "靜岡縣・富士山", 34.796, 138.189], NGO: ["中部", "愛知縣・名古屋", 34.858, 136.805],
  KIX: ["關西", "大阪府・大阪、京都", 34.434, 135.244], UKB: ["關西", "兵庫縣・神戶", 34.633, 135.224],
  YGJ: ["中國", "鳥取縣・米子、松江", 35.492, 133.236], OKJ: ["中國", "岡山縣・岡山、倉敷", 34.757, 133.855], HIJ: ["中國", "廣島縣・廣島、宮島", 34.436, 132.919],
  TAK: ["四國", "香川縣・高松", 34.214, 134.016], TKS: ["四國", "德島縣・德島、鳴門", 34.133, 134.607], MYJ: ["四國", "愛媛縣・道後溫泉", 33.827, 132.700], KCZ: ["四國", "高知縣・高知市區", 33.546, 133.669],
  KKJ: ["九州", "福岡縣・北九州、門司港", 33.846, 131.035], FUK: ["九州", "福岡縣・博多、天神", 33.585, 130.451], HSG: ["九州", "佐賀縣・佐賀市區", 33.150, 130.302], NGS: ["九州", "長崎縣・長崎、豪斯登堡", 32.917, 129.914], OIT: ["九州", "大分縣・別府、由布院", 33.479, 131.737], KMJ: ["九州", "熊本縣・熊本、阿蘇", 32.837, 130.855], KMI: ["九州", "宮崎縣・宮崎市區", 31.877, 131.449], KOJ: ["九州", "鹿兒島縣・櫻島", 31.803, 130.719],
  OKA: ["沖繩", "沖繩縣・那霸", 26.196, 127.646], SHI: ["沖繩", "沖繩縣・宮古島", 24.827, 125.145], ISG: ["沖繩", "沖繩縣・石垣島", 24.396, 124.245],
};
const W = 700, H = 700;

const REG = (id) => { const n = +id; return n === 1 ? "北海道" : n <= 7 ? "東北" : n <= 14 ? "關東" : n <= 23 ? "中部" : n <= 30 ? "關西" : n <= 35 ? "中國" : n <= 39 ? "四國" : n <= 46 ? "九州" : "沖繩"; };
const prefs = rewind(JSON.parse(fs.readFileSync("prefs.json")), true).features;
const cyOf = (ring) => ring.reduce((a, p) => a + p[1], 0) / ring.length, cxOf = (ring) => ring.reduce((a, p) => a + p[0], 0) / ring.length;
const polysOf = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates);
const mainF = [], okiF = [];
for (const f of prefs) { const r = REG(f.id), ps = polysOf(f.geometry);
  const m = ps.filter((p) => cyOf(p[0]) > 29.6 && !(cxOf(p[0]) > 142 && cyOf(p[0]) < 33)), o = ps.filter((p) => cyOf(p[0]) <= 27.5 && cxOf(p[0]) < 129 && r === "沖繩");
  if (m.length) mainF.push({ type: "Feature", id: f.id, r, geometry: { type: "MultiPolygon", coordinates: m } });
  if (o.length) okiF.push({ type: "Feature", id: f.id, r, geometry: { type: "MultiPolygon", coordinates: o } }); }
const FC = (fs_) => ({ type: "FeatureCollection", features: fs_ });
const pm = geoMercator().angle(-8).fitExtent([[16, 16], [W - 16, H - 16]], { type: "MultiPoint", coordinates: [[129.4, 31.0], [145.8, 45.5], [129.4, 45.5], [145.8, 31.0], [129.6, 33.2]] });
const IB = [[430, 520], [690, 690]];
const po = geoMercator().fitExtent([[IB[0][0] + 14, IB[0][1] + 26], [IB[1][0] - 14, IB[1][1] - 14]], FC(okiF));
const trim = (d) => d.replace(/(\d+\.\d)\d+/g, "$1");
const shapes = [...mainF.map((f) => [f.r, trim(geoPath(pm)(f))]), ...okiF.map((f) => [f.r, trim(geoPath(po)(f))])];
const d = "", d2 = "";
const airports0 = 0;
const airports = Object.fromEntries(Object.entries(A).map(([k, [r, note, lat, lon]]) => { const [x, y] = (r === "沖繩" ? po : pm)([lon, lat]); return [k, { r, note, x: +x.toFixed(1), y: +y.toFixed(1) }]; }));
fs.writeFileSync("/home/claude/fw-repo/worker/public/map-jp.js", `// Generated from jpn-atlas (GSI Global Map Japan 2016, BSD-3-Clause) prefecture boundaries, Mercator. Airport positions projected with the same projection.\nexport const W = ${W}, H = ${H};\nexport const SHAPES = ${JSON.stringify(shapes)}, INSET = ${JSON.stringify(IB)};\nexport const AIRPORTS = ${JSON.stringify(airports)};\nexport const REGIONS = ["北海道", "東北", "關東", "中部", "關西", "中國", "四國", "九州", "沖繩"];\n`);
console.log("oki", okiF.length, okiF.map((f)=>f.geometry.coordinates.length)); console.log("bytes", fs.statSync("/home/claude/fw-repo/worker/public/map-jp.js").size);
