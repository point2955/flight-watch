// Country → main international airports. The FIRST code is the default when a country name is entered.
export const COUNTRIES = {
  "日本": ["NRT", "HND", "KIX", "FUK", "CTS", "OKA", "NGO"], "韓國": ["ICN", "GMP", "PUS", "CJU"],
  "泰國": ["BKK", "DMK", "CNX", "HKT"], "越南": ["SGN", "HAN", "DAD", "PQC"], "新加坡": ["SIN"],
  "馬來西亞": ["KUL", "PEN", "BKI"], "印尼": ["DPS", "CGK"], "菲律賓": ["MNL", "CEB"], "柬埔寨": ["PNH", "SAI"],
  "寮國": ["VTE", "LPQ"], "緬甸": ["RGN"], "香港": ["HKG"], "澳門": ["MFM"], "中國": ["PVG", "PEK", "CAN", "CTU"],
  "蒙古": ["UBN"], "哈薩克": ["ALA", "NQZ"], "烏茲別克": ["TAS", "SKD"], "吉爾吉斯": ["FRU"], "塔吉克": ["DYU"],
  "斯里蘭卡": ["CMB"], "印度": ["DEL", "BOM", "BLR"], "尼泊爾": ["KTM"], "馬爾地夫": ["MLE"], "不丹": ["PBH"],
  "土耳其": ["IST", "SAW"], "阿聯": ["DXB", "AUH"], "卡達": ["DOH"], "以色列": ["TLV"], "約旦": ["AMM"],
  "埃及": ["CAI"], "摩洛哥": ["CMN", "RAK"], "南非": ["JNB", "CPT"], "肯亞": ["NBO"],
  "英國": ["LHR", "LGW", "MAN"], "法國": ["CDG", "ORY"], "德國": ["FRA", "MUC", "BER"], "義大利": ["FCO", "MXP", "VCE"],
  "西班牙": ["MAD", "BCN"], "葡萄牙": ["LIS", "OPO"], "荷蘭": ["AMS"], "比利時": ["BRU"], "瑞士": ["ZRH", "GVA"],
  "奧地利": ["VIE"], "捷克": ["PRG"], "匈牙利": ["BUD"], "波蘭": ["WAW", "KRK"], "希臘": ["ATH"],
  "克羅埃西亞": ["ZAG", "DBV"], "蒙特內哥羅": ["TGD", "TIV"], "塞爾維亞": ["BEG"], "阿爾巴尼亞": ["TIA"],
  "喬治亞": ["TBS"], "亞美尼亞": ["EVN"], "亞塞拜然": ["GYD"], "冰島": ["KEF"], "挪威": ["OSL"], "瑞典": ["ARN"],
  "丹麥": ["CPH"], "芬蘭": ["HEL"], "愛爾蘭": ["DUB"],
  "美國": ["LAX", "SFO", "JFK", "SEA"], "加拿大": ["YVR", "YYZ"], "墨西哥": ["MEX", "CUN"],
  "澳洲": ["SYD", "MEL", "BNE"], "紐西蘭": ["AKL", "CHC"], "關島": ["GUM"], "帛琉": ["ROR"],
  "巴西": ["GRU"], "阿根廷": ["EZE"], "秘魯": ["LIM"], "智利": ["SCL"],
};
export const TEMPLATES = {
  "冷門五國": ["哈薩克", "烏茲別克", "蒙特內哥羅", "蒙古", "斯里蘭卡"],
  "日韓": ["日本", "韓國"],
  "東南亞": ["泰國", "越南", "新加坡", "馬來西亞"],
};
const BY_CODE = {};
for (const [c, list] of Object.entries(COUNTRIES)) for (const a of list) BY_CODE[a] = c;
export const countryOf = (code) => BY_CODE[code] || code;
/** Resolve user input (country names or IATA codes) to airport codes. */
export function resolveDests(items) {
  const codes = [], unknown = [];
  for (const raw of items) {
    const s = String(raw).trim();
    if (!s) continue;
    if (COUNTRIES[s]) codes.push(COUNTRIES[s][0]);
    else if (/^[A-Za-z]{3}$/.test(s)) codes.push(s.toUpperCase());
    else unknown.push(s);
  }
  return { codes: [...new Set(codes)], unknown };
}
