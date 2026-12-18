// Builds map-<key>.js for every non-Japan destination area: destination countries tinted by region,
// neighbouring land in grey, airports projected with the same Mercator projection, labels placed to avoid overlaps.
import fs from "fs"; import rewind from "@mapbox/geojson-rewind";
import { feature } from "topojson-client"; import { geoMercator, geoPath, geoBounds } from "d3-geo";
const T50 = JSON.parse(fs.readFileSync("node_modules/world-atlas/countries-50m.json"));
const W50 = rewind(feature(T50, T50.objects.countries), true).features;
const byId = (id) => W50.filter((f) => +f.id === +id);
const OUT = process.argv[2];
// [code, lat, lon, airport name]
const AP = {
  ICN: [37.460, 126.440, "仁川國際機場"], GMP: [37.558, 126.791, "金浦國際機場"], PUS: [35.180, 128.938, "金海國際機場"], CJU: [33.511, 126.493, "濟州國際機場"], TAE: [35.894, 128.659, "大邱國際機場"], CJJ: [36.717, 127.499, "清州國際機場"],
  TPE: [25.080, 121.233, "桃園國際機場"], TSA: [25.069, 121.552, "松山機場"], KHH: [22.577, 120.350, "高雄國際機場"], RMQ: [24.264, 120.621, "台中國際機場"],
  PVG: [31.143, 121.805, "浦東國際機場"], PEK: [40.080, 116.585, "首都國際機場"], CAN: [23.392, 113.299, "白雲國際機場"], TFU: [30.319, 104.445, "天府國際機場"], SZX: [22.639, 113.811, "寶安國際機場"], HKG: [22.308, 113.918, "香港國際機場"], MFM: [22.149, 113.592, "澳門國際機場"], UBN: [47.646, 106.819, "成吉思汗國際機場"],
  BKK: [13.690, 100.750, "蘇凡納布機場"], DMK: [13.913, 100.607, "廊曼機場"], CNX: [18.767, 98.963, "清邁國際機場"], HKT: [8.113, 98.317, "普吉國際機場"], SGN: [10.819, 106.652, "新山一國際機場"], HAN: [21.221, 105.807, "內排國際機場"], DAD: [16.044, 108.199, "峴港國際機場"], PQC: [10.170, 103.993, "富國國際機場"], CXR: [11.998, 109.219, "金蘭國際機場"],
  SIN: [1.364, 103.991, "樟宜機場"], KUL: [2.746, 101.710, "吉隆坡國際機場"], PEN: [5.297, 100.277, "檳城國際機場"], BKI: [5.937, 116.051, "亞庇國際機場"], DPS: [-8.748, 115.167, "伍拉・賴國際機場"], CGK: [-6.126, 106.656, "蘇加諾-哈達國際機場"], MNL: [14.509, 121.020, "艾奎諾國際機場"], CEB: [10.307, 123.979, "麥克坦-宿霧國際機場"], CRK: [15.186, 120.560, "克拉克國際機場"], SAI: [13.370, 104.220, "吳哥國際機場"], VTE: [17.988, 102.563, "瓦岱國際機場"], LPQ: [19.897, 102.161, "龍坡邦國際機場"], RGN: [16.907, 96.133, "仰光國際機場"],
  ALA: [43.352, 77.040, "阿拉木圖國際機場"], NQZ: [51.022, 71.467, "阿斯塔納國際機場"], TAS: [41.258, 69.281, "塔什干國際機場"], SKD: [39.700, 66.984, "撒馬爾罕國際機場"], DYU: [38.543, 68.825, "杜尚貝國際機場"], CMB: [7.180, 79.884, "班達拉奈克國際機場"], DEL: [28.556, 77.100, "英迪拉・甘地國際機場"], BOM: [19.089, 72.866, "孟買國際機場"], BLR: [13.199, 77.706, "班加羅爾國際機場"], KTM: [27.697, 85.359, "特里布萬國際機場"], MLE: [4.191, 73.529, "維拉納國際機場"], PBH: [27.403, 89.425, "帕羅國際機場"],
  IST: [41.275, 28.752, "伊斯坦堡機場"], SAW: [40.898, 29.309, "薩比哈・格克琴機場"], DXB: [25.253, 55.365, "杜拜國際機場"], AUH: [24.433, 54.651, "阿布達比國際機場"], DOH: [25.273, 51.608, "哈馬德國際機場"], TLV: [32.011, 34.887, "本古里安機場"], AMM: [31.723, 35.993, "阿麗亞王后國際機場"], CAI: [30.122, 31.406, "開羅國際機場"], CMN: [33.367, -7.590, "穆罕默德五世國際機場"], RAK: [31.607, -8.036, "馬拉喀什梅納拉機場"], JNB: [-26.139, 28.246, "坦博國際機場"], CPT: [-33.965, 18.602, "開普敦國際機場"], NBO: [-1.319, 36.928, "喬莫・肯雅塔國際機場"], TBS: [41.669, 44.955, "提比里斯國際機場"], EVN: [40.147, 44.396, "茲瓦爾特諾茨國際機場"], GYD: [40.467, 50.047, "阿利耶夫國際機場"],
  LHR: [51.470, -0.454, "希斯洛機場"], LGW: [51.153, -0.182, "蓋威克機場"], MAN: [53.354, -2.275, "曼徹斯特機場"], EDI: [55.950, -3.373, "愛丁堡機場"], CDG: [49.010, 2.548, "戴高樂機場"], NCE: [43.658, 7.216, "蔚藍海岸機場"], FRA: [50.038, 8.562, "法蘭克福機場"], MUC: [48.354, 11.786, "慕尼黑機場"], BER: [52.366, 13.503, "布蘭登堡機場"], FCO: [41.800, 12.239, "菲烏米奇諾機場"], MXP: [45.630, 8.723, "馬爾彭薩機場"], VCE: [45.505, 12.352, "馬可波羅機場"], MAD: [40.472, -3.561, "巴拉哈斯機場"], BCN: [41.297, 2.078, "埃爾普拉特機場"], LIS: [38.774, -9.134, "里斯本機場"], OPO: [41.248, -8.681, "波多機場"], AMS: [52.310, 4.768, "史基浦機場"], BRU: [50.901, 4.484, "布魯塞爾機場"], ZRH: [47.458, 8.548, "蘇黎世機場"], GVA: [46.238, 6.109, "日內瓦機場"], VIE: [48.110, 16.570, "維也納國際機場"], PRG: [50.101, 14.260, "哈維爾機場"], BUD: [47.437, 19.256, "李斯特機場"], WAW: [52.166, 20.967, "蕭邦機場"], KRK: [50.078, 19.785, "克拉科夫機場"], ATH: [37.936, 23.947, "雅典國際機場"], ZAG: [45.743, 16.069, "札格瑞布機場"], DBV: [42.561, 18.268, "杜布羅夫尼克機場"], TGD: [42.359, 19.252, "波德里查機場"], TIV: [42.405, 18.723, "蒂瓦特機場"], BEG: [44.818, 20.309, "特斯拉機場"], TIA: [41.415, 19.721, "地拉那國際機場"], KEF: [63.985, -22.605, "凱夫拉維克機場"], OSL: [60.194, 11.100, "加勒穆恩機場"], ARN: [59.652, 17.919, "阿蘭達機場"], CPH: [55.618, 12.656, "凱斯楚普機場"], HEL: [60.317, 24.963, "萬塔機場"], DUB: [53.421, -6.270, "都柏林機場"],
  LAX: [33.942, -118.408, "洛杉磯國際機場"], SFO: [37.619, -122.375, "舊金山國際機場"], JFK: [40.641, -73.778, "甘迺迪國際機場"], SEA: [47.450, -122.309, "西雅圖-塔科馬機場"], HNL: [21.319, -157.922, "檀香山國際機場"], YVR: [49.195, -123.184, "溫哥華國際機場"], YYZ: [43.678, -79.624, "皮爾遜國際機場"], MEX: [19.436, -99.072, "墨西哥城國際機場"], CUN: [21.037, -86.877, "坎昆國際機場"], GRU: [-23.435, -46.473, "瓜魯柳斯國際機場"], EZE: [-34.822, -58.536, "埃塞薩國際機場"], LIM: [-12.022, -77.114, "查韋斯國際機場"], SCL: [-33.393, -70.786, "聖地牙哥國際機場"],
  SYD: [-33.946, 151.177, "京斯福德・史密斯機場"], MEL: [-37.669, 144.841, "墨爾本機場"], BNE: [-27.384, 153.117, "布里斯本機場"], AKL: [-37.008, 174.792, "奧克蘭機場"], CHC: [-43.489, 172.532, "基督城機場"], GUM: [13.484, 144.797, "關島國際機場"], ROR: [7.367, 134.544, "帛琉國際機場"],
};
// map key → title, frame [lonMin, latMin, lonMax, latMax], regions [name, colour, [[countryName, isoId, [codes]]...]], insets
const P = ["#3b82c4", "#2a9d8f", "#e76f51", "#8a5cf6", "#e0a100", "#d6336c", "#1a9c48", "#f08c00", "#0aa2c0", "#6d6875", "#c05621"];
const MAPS = {
  kr: { title: "韓國機場地圖", frame: [124.6, 33.0, 130.2, 38.7], size: [600, 700], regions: [["首都圈", P[0], [["韓國", 410, ["ICN", "GMP"]]]], ["忠清", P[3], [["韓國", 410, ["CJJ"]]]], ["慶尚", P[2], [["韓國", 410, ["PUS", "TAE"]]]], ["濟州", P[8], [["韓國", 410, ["CJU"]]]]] },
  ea: { title: "東亞機場地圖", frame: [97, 18.5, 126, 50], size: [640, 700], regions: [["中國", P[5], [["中國", 156, ["PEK", "PVG", "CAN", "SZX", "TFU"]]]], ["港澳", P[4], [["香港", 344, ["HKG"]], ["澳門", 446, ["MFM"]]]], ["蒙古", P[0], [["蒙古", 496, ["UBN"]]]], ["台灣", P[1], [["台灣", 158, ["TPE", "TSA", "RMQ", "KHH"]]]]] },
  sea: { title: "東南亞機場地圖", frame: [94, -10, 127, 24], size: [700, 700], regions: [["泰國", P[2], [["泰國", 764, ["BKK", "DMK", "CNX", "HKT"]]]], ["越南", P[5], [["越南", 704, ["HAN", "DAD", "CXR", "SGN", "PQC"]]]], ["柬寮緬", P[9], [["柬埔寨", 116, ["SAI"]], ["寮國", 418, ["VTE", "LPQ"]], ["緬甸", 104, ["RGN"]]]], ["馬新", P[1], [["馬來西亞", 458, ["KUL", "PEN", "BKI"]], ["新加坡", 702, ["SIN"]]]], ["印尼", P[7], [["印尼", 360, ["CGK", "DPS"]]]], ["菲律賓", P[0], [["菲律賓", 608, ["MNL", "CRK", "CEB"]]]]] },
  cs: { title: "中亞與南亞機場地圖", frame: [60, 2, 92, 54], size: [620, 700], regions: [["中亞", P[1], [["哈薩克", 398, ["ALA", "NQZ"]], ["烏茲別克", 860, ["TAS", "SKD"]], ["塔吉克", 762, ["DYU"]], ["吉爾吉斯", 417, []]]], ["印度", P[7], [["印度", 356, ["DEL", "BOM", "BLR"]]]], ["喜馬拉雅", P[3], [["尼泊爾", 524, ["KTM"]], ["不丹", 64, ["PBH"]]]], ["印度洋", P[8], [["斯里蘭卡", 144, ["CMB"]], ["馬爾地夫", 462, ["MLE"]]]]] },
  me: { title: "中東、高加索與非洲機場地圖", frame: [-18, -36, 58, 45], size: [700, 700], regions: [["土耳其", P[5], [["土耳其", 792, ["IST", "SAW"]]]], ["高加索", P[3], [["喬治亞", 268, ["TBS"]], ["亞美尼亞", 51, ["EVN"]], ["亞塞拜然", 31, ["GYD"]]]], ["波斯灣", P[4], [["阿聯", 784, ["DXB", "AUH"]], ["卡達", 634, ["DOH"]]]], ["黎凡特", P[0], [["以色列", 376, ["TLV"]], ["約旦", 400, ["AMM"]]]], ["北非", P[7], [["埃及", 818, ["CAI"]], ["摩洛哥", 504, ["CMN", "RAK"]]]], ["東非與南非", P[6], [["肯亞", 404, ["NBO"]], ["南非", 710, ["JNB", "CPT"]]]]] },
  eu: { title: "歐洲機場地圖", frame: [-25, 35, 32, 66.5], size: [700, 640], regions: [["西歐", P[0], [["英國", 826, ["LHR", "LGW", "MAN", "EDI"]], ["愛爾蘭", 372, ["DUB"]], ["法國", 250, ["CDG", "NCE"]], ["荷蘭", 528, ["AMS"]], ["比利時", 56, ["BRU"]]]], ["南歐", P[2], [["西班牙", 724, ["MAD", "BCN"]], ["葡萄牙", 620, ["LIS", "OPO"]], ["義大利", 380, ["FCO", "MXP", "VCE"]], ["希臘", 300, ["ATH"]]]], ["中歐", P[3], [["德國", 276, ["FRA", "MUC", "BER"]], ["瑞士", 756, ["ZRH", "GVA"]], ["奧地利", 40, ["VIE"]], ["捷克", 203, ["PRG"]], ["匈牙利", 348, ["BUD"]], ["波蘭", 616, ["WAW", "KRK"]]]], ["巴爾幹", P[4], [["克羅埃西亞", 191, ["ZAG", "DBV"]], ["蒙特內哥羅", 499, ["TGD", "TIV"]], ["塞爾維亞", 688, ["BEG"]], ["阿爾巴尼亞", 8, ["TIA"]]]], ["北歐", P[8], [["冰島", 352, ["KEF"]], ["挪威", 578, ["OSL"]], ["瑞典", 752, ["ARN"]], ["丹麥", 208, ["CPH"]], ["芬蘭", 246, ["HEL"]]]]] },
  am: { title: "美洲機場地圖", frame: [-128, -56, -33, 56], size: [600, 720], insets: [{ name: "夏威夷", frame: [-160.5, 18.8, -154.6, 22.4], box: [[20, 470], [210, 590]] }],
    regions: [["美國", P[0], [["美國", 840, ["SEA", "SFO", "LAX", "JFK", "HNL"]]]], ["加拿大", P[5], [["加拿大", 124, ["YVR", "YYZ"]]]], ["墨西哥", P[6], [["墨西哥", 484, ["MEX", "CUN"]]]], ["南美洲", P[7], [["巴西", 76, ["GRU"]], ["阿根廷", 32, ["EZE"]], ["秘魯", 604, ["LIM"]], ["智利", 152, ["SCL"]]]]] },
  oc: { title: "大洋洲機場地圖", frame: [112, -47.5, 179, 27], size: [640, 700], regions: [["澳洲", P[7], [["澳洲", 36, ["BNE", "SYD", "MEL"]]]], ["紐西蘭", P[1], [["紐西蘭", 554, ["AKL", "CHC"]]]], ["密克羅尼西亞", P[0], [["關島", 316, ["GUM"]], ["帛琉", 585, ["ROR"]]]]] },
};
const ORIGIN = [25.08, 121.23];
const trim = (d) => d.replace(/(\d+\.\d)\d+/g, "$1");
const rectGeo = ([x0, y0, x1, y1]) => ({ type: "MultiPoint", coordinates: [[x0, y0], [x1, y1], [x0, y1], [x1, y0]] });
for (const [key, M] of Object.entries(MAPS)) {
  const [W, H] = M.size, proj = geoMercator().fitExtent([[18, 18], [W - 18, H - 18]], rectGeo(M.frame)), path = geoPath(proj);
  const [[fx0, fy0], [fx1, fy1]] = [proj([M.frame[0], M.frame[3]]), proj([M.frame[2], M.frame[1]])];
  const inFrame = (f) => { const [[a, b], [c, d]] = geoBounds(f); return !(c < M.frame[0] - 8 || a > M.frame[2] + 8 || d < M.frame[1] - 8 || b > M.frame[3] + 8) || (c - a > 300); };
  const dest = new Set(M.regions.flatMap(([, , cs]) => cs.map(([, id]) => +id)));
  const context = W50.filter((f) => !dest.has(+f.id) && inFrame(f)).map((f) => path(f)).filter(Boolean).join("");
  const shapes = [], airports = {}, regions = [], colors = {};
  for (const [rname, col, cs] of M.regions) {
    regions.push(rname); colors[rname] = col;
    for (const [cname, id, codes] of cs) {
      if (!shapes.some((x) => x[2] === String(id))) for (const f of byId(id)) { const d = path(f); if (d) shapes.push([rname, trim(d), String(id)]); }
      for (const code of codes) { const [lat, lon, an] = AP[code]; const [x, y] = proj([lon, lat]); airports[code] = { r: rname, note: `${cname}・${an}`, p: String(id), x: +x.toFixed(1), y: +y.toFixed(1) }; }
    }
  }
  const insets = [];
  for (const ins of M.insets || []) {
    const [[bx0, by0], [bx1, by1]] = ins.box, ip = geoMercator().fitExtent([[bx0 + 10, by0 + 24], [bx1 - 10, by1 - 10]], rectGeo(ins.frame)), ipath = geoPath(ip);
    const clipF = W50.filter((f) => { const [[a, b], [c, d]] = geoBounds(f); return dest.has(+f.id) && !(c < ins.frame[0] || a > ins.frame[2]); });
    for (const f of clipF) { const g = { ...f, geometry: { type: "MultiPolygon", coordinates: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).filter((p) => { const [x, y] = p[0][0]; return x >= ins.frame[0] && x <= ins.frame[2] && y >= ins.frame[1] && y <= ins.frame[3]; }) } };
      if (g.geometry.coordinates.length) { const rn = M.regions.find(([, , cs]) => cs.some(([, id]) => +id === +f.id))[0]; shapes.push([rn, trim(ipath(g)), String(f.id)]); } }
    for (const [code, a] of Object.entries(airports)) { const [lat, lon] = AP[code]; if (lon >= ins.frame[0] && lon <= ins.frame[2] && lat >= ins.frame[1] && lat <= ins.frame[3]) { const [x, y] = ip([lon, lat]); a.x = +x.toFixed(1); a.y = +y.toFixed(1); } }
    insets.push([[bx0, by0], [bx1, by1], ins.name]);
  }
  // labels: try right, left, above, below; keep the one that overlaps least with dots and placed labels
  const boxes = Object.values(airports).map((a) => [a.x - 8, a.y - 8, a.x + 8, a.y + 8]), city = JSON.parse(fs.readFileSync("cities.json"));
  const ov = (b) => boxes.reduce((s, o) => s + Math.max(0, Math.min(b[2], o[2]) - Math.max(b[0], o[0])) * Math.max(0, Math.min(b[3], o[3]) - Math.max(b[1], o[1])), 0) + (b[0] < 2 || b[2] > W - 2 || b[1] < 2 || b[3] > H - 2 ? 1e4 : 0);
  for (const [code, a] of Object.entries(airports).sort((p, q) => p[1].y - q[1].y)) {
    const w = (city[code] || code).replace(/（.*）/, "").length * 12.5 + 4, hgt = 15;
    const opts = [[10, 0, "start", [a.x + 9, a.y - 8, a.x + 9 + w, a.y - 8 + hgt]], [-10, 0, "end", [a.x - 9 - w, a.y - 8, a.x - 9, a.y - 8 + hgt]], [0, -13, "middle", [a.x - w / 2, a.y - 24, a.x + w / 2, a.y - 24 + hgt]], [0, 19, "middle", [a.x - w / 2, a.y + 10, a.x + w / 2, a.y + 10 + hgt]]];
    let best = opts[0], bs = Infinity; for (const o of opts) { const sc = ov(o[3]); if (sc < bs) { bs = sc; best = o; } }
    a.l = best.slice(0, 3); boxes.push(best[3]);
  }
  const [ox, oy] = proj([ORIGIN[1], ORIGIN[0]]), origin = airports.TPE ? null : ox > 0 && ox < W && oy > 0 && oy < H ? { x: +ox.toFixed(1), y: +oy.toFixed(1) } : null;
  const js = `// Generated by tools/map-world.mjs from Natural Earth 1:50m (world-atlas). Mercator.\nexport const TITLE = ${JSON.stringify(M.title)}, W = ${W}, H = ${H};\nexport const CONTEXT = ${JSON.stringify(trim(context))};\nexport const SHAPES = ${JSON.stringify(shapes)};\nexport const INSETS = ${JSON.stringify(insets)};\nexport const AIRPORTS = ${JSON.stringify(airports)};\nexport const REGIONS = ${JSON.stringify(regions)}, COLORS = ${JSON.stringify(colors)}, ORIGIN = ${JSON.stringify(origin)};\n`;
  fs.writeFileSync(`${OUT}/map-${key}.js`, js);
  console.log(key, Math.round(js.length / 1024) + "KB", Object.keys(airports).length, "airports", origin ? "origin" : "");
}
