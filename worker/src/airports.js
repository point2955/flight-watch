// Country → cities [name, IATA]. The FIRST city is the default when only a country name is entered.
export const PLACES = {"日本":[["東京成田","NRT"],["東京羽田","HND"],["大阪","KIX"],["名古屋","NGO"],["福岡","FUK"],["札幌","CTS"],["沖繩","OKA"],["仙台","SDJ"],["廣島","HIJ"],["熊本","KMJ"],["鹿兒島","KOJ"],["高松","TAK"],["岡山","OKJ"],["小松","KMQ"],["函館","HKD"]],"韓國":[["首爾仁川","ICN"],["首爾金浦","GMP"],["釜山","PUS"],["濟州","CJU"],["大邱","TAE"],["清州","CJJ"]],"泰國":[["曼谷","BKK"],["曼谷廊曼","DMK"],["清邁","CNX"],["普吉","HKT"]],"越南":[["胡志明市","SGN"],["河內","HAN"],["峴港","DAD"],["富國島","PQC"],["芽莊","CXR"]],"新加坡":[["新加坡","SIN"]],"馬來西亞":[["吉隆坡","KUL"],["檳城","PEN"],["亞庇","BKI"]],"印尼":[["峇里島","DPS"],["雅加達","CGK"]],"菲律賓":[["馬尼拉","MNL"],["宿霧","CEB"],["克拉克","CRK"]],"柬埔寨":[["暹粒","SAI"]],"寮國":[["永珍","VTE"],["龍坡邦","LPQ"]],"緬甸":[["仰光","RGN"]],"香港":[["香港","HKG"]],"澳門":[["澳門","MFM"]],"中國":[["上海","PVG"],["北京","PEK"],["廣州","CAN"],["成都","TFU"],["深圳","SZX"]],"蒙古":[["烏蘭巴托","UBN"]],"哈薩克":[["阿拉木圖","ALA"],["阿斯塔納","NQZ"]],"烏茲別克":[["塔什干","TAS"],["撒馬爾罕","SKD"]],"吉爾吉斯":[],"塔吉克":[["杜尚貝","DYU"]],"斯里蘭卡":[["可倫坡","CMB"]],"印度":[["德里","DEL"],["孟買","BOM"],["班加羅爾","BLR"]],"尼泊爾":[["加德滿都","KTM"]],"馬爾地夫":[["馬列","MLE"]],"不丹":[["帕羅","PBH"]],"土耳其":[["伊斯坦堡","IST"],["伊斯坦堡薩比哈","SAW"]],"阿聯":[["杜拜","DXB"],["阿布達比","AUH"]],"卡達":[["杜哈","DOH"]],"以色列":[["特拉維夫","TLV"]],"約旦":[["安曼","AMM"]],"埃及":[["開羅","CAI"]],"摩洛哥":[["卡薩布蘭卡","CMN"],["馬拉喀什","RAK"]],"南非":[["約翰尼斯堡","JNB"],["開普敦","CPT"]],"肯亞":[["奈洛比","NBO"]],"英國":[["倫敦希斯洛","LHR"],["倫敦蓋威克","LGW"],["曼徹斯特","MAN"],["愛丁堡","EDI"]],"法國":[["巴黎","CDG"],["尼斯","NCE"]],"德國":[["法蘭克福","FRA"],["慕尼黑","MUC"],["柏林","BER"]],"義大利":[["羅馬","FCO"],["米蘭","MXP"],["威尼斯","VCE"]],"西班牙":[["馬德里","MAD"],["巴塞隆納","BCN"]],"葡萄牙":[["里斯本","LIS"],["波多","OPO"]],"荷蘭":[["阿姆斯特丹","AMS"]],"比利時":[["布魯塞爾","BRU"]],"瑞士":[["蘇黎世","ZRH"],["日內瓦","GVA"]],"奧地利":[["維也納","VIE"]],"捷克":[["布拉格","PRG"]],"匈牙利":[["布達佩斯","BUD"]],"波蘭":[["華沙","WAW"],["克拉科夫","KRK"]],"希臘":[["雅典","ATH"]],"克羅埃西亞":[["札格瑞布","ZAG"],["杜布羅夫尼克","DBV"]],"蒙特內哥羅":[["波德里查","TGD"],["蒂瓦特","TIV"]],"塞爾維亞":[["貝爾格勒","BEG"]],"阿爾巴尼亞":[["地拉那","TIA"]],"喬治亞":[["提比里斯","TBS"]],"亞美尼亞":[["葉里溫","EVN"]],"亞塞拜然":[["巴庫","GYD"]],"冰島":[["雷克雅維克","KEF"]],"挪威":[["奧斯陸","OSL"]],"瑞典":[["斯德哥爾摩","ARN"]],"丹麥":[["哥本哈根","CPH"]],"芬蘭":[["赫爾辛基","HEL"]],"愛爾蘭":[["都柏林","DUB"]],"美國":[["洛杉磯","LAX"],["舊金山","SFO"],["紐約","JFK"],["西雅圖","SEA"],["檀香山","HNL"]],"加拿大":[["溫哥華","YVR"],["多倫多","YYZ"]],"墨西哥":[["墨西哥城","MEX"],["坎昆","CUN"]],"澳洲":[["雪梨","SYD"],["墨爾本","MEL"],["布里斯本","BNE"]],"紐西蘭":[["奧克蘭","AKL"],["基督城","CHC"]],"關島":[["關島","GUM"]],"帛琉":[["帛琉","ROR"]],"巴西":[["聖保羅","GRU"]],"阿根廷":[["布宜諾斯艾利斯","EZE"]],"秘魯":[["利馬","LIM"]],"智利":[["聖地牙哥","SCL"]]};
export const TEMPLATES = {
  "冷門五國": ["阿拉木圖", "塔什干", "波德里查", "烏蘭巴托", "可倫坡"],
  "日本熱門": ["東京成田", "大阪", "福岡", "沖繩"],
  "韓國": ["首爾仁川", "釜山"],
  "東南亞": ["曼谷", "胡志明市", "新加坡", "吉隆坡"],
};
const BY_CODE = {}, BY_CITY = {};
for (const [country, list] of Object.entries(PLACES)) for (const [city, code] of list) { BY_CODE[code] = { country, city }; BY_CITY[city] = code; }
/** "日本 大阪" for KIX; the bare code when unknown. */
export const placeOf = (code) => { const p = BY_CODE[code]; return !p ? code : p.city.startsWith(p.country) || p.city === p.country ? p.city : `${p.country} ${p.city}`; };
export const countryOf = (code) => BY_CODE[code]?.country || code;
/** Resolve user input (city names, country names or IATA codes) to airport codes. */
export function resolveDests(items) {
  const codes = [], unknown = [];
  for (const raw of items) {
    const s = String(raw).trim();
    if (!s) continue;
    if (BY_CITY[s]) codes.push(BY_CITY[s]);
    else if (PLACES[s]) codes.push(PLACES[s][0][1]);
    else if (/^[A-Za-z]{3}$/.test(s)) codes.push(s.toUpperCase());
    else unknown.push(s);
  }
  return { codes: [...new Set(codes)], unknown };
}
