// DEMO only: sample data, nothing is saved. Lets Ken compare layouts, motion and charts before the real UI is rebuilt.
const NS = "http://www.w3.org/2000/svg";
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const s = (t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
const money = (n) => "NT$" + Math.round(n).toLocaleString("en-US");
const md = (d) => `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
const WD = ["日", "一", "二", "三", "四", "五", "六"];
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const curve = (base, amp) => { const ph = rnd() * 6; return Array.from({ length: 300 }, (_, i) => { const d = new Date(2026, 11, 11 + i), wk = [0, 5, 6].includes(d.getDay()) ? amp * 0.35 : 0; return { d, p: Math.round(base + amp * Math.sin(i / 27 + ph) + amp * 0.5 * Math.sin(i / 9.3 + ph) + rnd() * amp * 0.35 + wk + (i > 190 && i < 235 ? amp * 1.5 : 0)) }; }); };
const pct = (arr, q) => { const v = [...arr].sort((a, b) => a - b); return v[Math.floor((v.length - 1) * q)]; };
const R = (country, o, d, r, days, base, amp) => { const c = curve(base, amp), ps = c.map((x) => x.p), low = c.reduce((a, x) => (x.p < a.p ? x : a)); const avg = ps.reduce((a, b) => a + b, 0) / ps.length; return { country, route: r === o ? `${o}⇄${d}` : `${o}→${d}→${r}`, days, c, low, avg, hi: Math.max(...ps), p20: pct(ps, 0.2), typ: [Math.round(avg * 0.86 / 100) * 100, Math.round(avg * 1.18 / 100) * 100] }; };
const MODS = [
  { name: "明年暑假中亞", mine: true, routes: [R("烏茲別克", "TPE", "TAS", "TPE", 10, 41000, 3800), R("烏茲別克", "TPE", "TAS", "KHH", 10, 42500, 3600), R("哈薩克", "TPE", "ALA", "TPE", 10, 30500, 3200), R("哈薩克", "KHH", "ALA", "KHH", 10, 33800, 3000)] },
  { name: "斯里蘭卡隨時看", mine: true, routes: [R("斯里蘭卡", "TPE", "CMB", "TPE", 7, 20800, 1900), R("斯里蘭卡", "KHH", "CMB", "KHH", 7, 22300, 2100)] },
  { name: "蒙古草原季", mine: false, routes: [R("蒙古", "TPE", "UBN", "TPE", 7, 19800, 2600)] },
];
const all = () => MODS.flatMap((m) => m.routes.map((r) => ({ ...r, mod: m.name })));
const diff = (r) => ((r.low.p - r.avg) / r.avg) * 100;
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;

function countUp(el, to, fmt = money) { if (still) return (el.textContent = fmt(to)); const t0 = performance.now(), from = to * 0.85; const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = fmt(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }

function spark(c, cls = "spark") {
  const W = 600, H = 64, pts = c.filter((_, i) => i % 3 === 0), lo = Math.min(...pts.map((x) => x.p)), hi = Math.max(...pts.map((x) => x.p)), X = (i) => (i / (pts.length - 1)) * W, Y = (p) => 6 + (1 - (p - lo) / (hi - lo)) * (H - 12);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: cls + " reveal", preserveAspectRatio: "none" });
  svg.append(s("polyline", { points: pts.map((x, i) => `${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" "), fill: "none", stroke: "#0071e3", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }));
  const i = pts.findIndex((x) => x.p === lo);
  svg.append(s("line", { x1: X(i), x2: X(i), y1: Y(lo), y2: Y(lo), stroke: "#1a9c48", "stroke-width": 7, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
  return svg;
}

/** Full-year chart drawn in real pixels: area, average and cheap-threshold lines, hover read-out. */
function bigChart(r) {
  const box = h("div", { class: "vbox" }), tip = h("div", { class: "tip" }), holder = h("div", { style: "position:relative" });
  box.append(h("h4", {}, "全年價格走勢", h("span", { class: "chip" }, "滑鼠移上去看每一天")), holder, tip);
  const draw = () => {
    const W = holder.clientWidth || 600, H = 240, L = 58, Rr = 10, T = 14, B = 26, c = r.c, lo = r.low.p, hi = r.hi, pad = (hi - lo) * 0.08;
    const X = (i) => L + (i / (c.length - 1)) * (W - L - Rr), Y = (p) => T + (1 - (p - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "big" });
    for (let k = 0; k <= 3; k++) { const p = lo + ((hi - lo) * k) / 3; svg.append(s("line", { x1: L, x2: W - Rr, y1: Y(p), y2: Y(p), stroke: "#eef0f3" }), s("text", { x: L - 8, y: Y(p) + 4, "text-anchor": "end" }, Math.round(p).toLocaleString("en-US"))); }
    let lastM = -1; c.forEach((x, i) => { if (x.d.getDate() === 1 && x.d.getMonth() !== lastM) { lastM = x.d.getMonth(); if (W >= 520 || x.d.getMonth() % 2 === 0) svg.append(s("text", { x: X(i), y: H - 8, "text-anchor": "middle" }, `${x.d.getMonth() + 1} 月`)); } });
    const line = c.map((x, i) => `${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" ");
    svg.append(s("rect", { x: L, y: Y(r.p20), width: W - L - Rr, height: H - B - Y(r.p20), fill: "rgba(26,156,72,.07)" }));
    svg.append(s("line", { x1: L, x2: W - Rr, y1: Y(r.p20), y2: Y(r.p20), stroke: "#1a9c48", "stroke-dasharray": "4 4" }), s("text", { x: W - Rr - 4, y: Y(r.p20) - 5, "text-anchor": "end", style: "fill:#1a9c48" }, "便宜區（最便宜的 20%）"));
    svg.append(s("line", { x1: L, x2: W - Rr, y1: Y(r.avg), y2: Y(r.avg), stroke: "#86868b", "stroke-dasharray": "2 4" }), s("text", { x: W - Rr - 4, y: Y(r.avg) - 5, "text-anchor": "end" }, "全年平均"));
    svg.append(s("polygon", { points: `${L},${H - B} ${line} ${W - Rr},${H - B}`, fill: "rgba(0,113,227,.07)", class: "rise" }));
    svg.append(s("polyline", { points: line, fill: "none", stroke: "#0071e3", "stroke-width": 1.8, "stroke-linejoin": "round", pathLength: 1, class: "draw" }));
    const li = c.indexOf(r.low);
    svg.append(s("circle", { cx: X(li), cy: Y(lo), r: 5, fill: "#1a9c48", stroke: "#fff", "stroke-width": 2 }));
    const vl = s("line", { y1: T, y2: H - B, stroke: "#1d1d1f", "stroke-width": 1, opacity: 0 }), dot = s("circle", { r: 4.5, fill: "#fff", stroke: "#0071e3", "stroke-width": 2, opacity: 0 });
    svg.append(vl, dot);
    svg.addEventListener("mousemove", (e) => { const b = svg.getBoundingClientRect(), i = Math.max(0, Math.min(c.length - 1, Math.round(((e.clientX - b.left - L) / (W - L - Rr)) * (c.length - 1)))), x = c[i];
      vl.setAttribute("x1", X(i)); vl.setAttribute("x2", X(i)); vl.setAttribute("opacity", .25); dot.setAttribute("cx", X(i)); dot.setAttribute("cy", Y(x.p)); dot.setAttribute("opacity", 1);
      tip.textContent = `${md(x.d)}（${WD[x.d.getDay()]}）出發　${money(x.p)}${x.p <= r.p20 ? "　便宜" : ""}`; tip.style.left = holder.offsetLeft + X(i) + "px"; tip.style.top = holder.offsetTop + Y(x.p) + "px"; tip.classList.add("on"); });
    svg.addEventListener("mouseleave", () => { vl.setAttribute("opacity", 0); dot.setAttribute("opacity", 0); tip.classList.remove("on"); });
    holder.replaceChildren(svg);
  };
  requestAnimationFrame(draw); new ResizeObserver(() => { if (holder.firstChild && Math.abs(holder.clientWidth - holder.firstChild.viewBox.baseVal.width) > 4) draw(); }).observe(holder);
  return box;
}

/** Price calendar: every departure day as a coloured square, cheap = green. */
function calendar(r) {
  const col = (p) => { const k = (p - r.low.p) / (r.hi - r.low.p); return k < .12 ? "#1a9c48" : k < .25 ? "#7cc795" : k < .4 ? "#c4e6cf" : k < .65 ? "#e8ebf0" : k < .82 ? "#f3c6c1" : "#e08a83"; };
  const box = h("div", { class: "vbox" }, h("h4", {}, "價格日曆", h("span", { class: "chip" }, "越綠越便宜"))), tip = h("div", { class: "tip" }), cal = h("div", { class: "cal" }), months = {};
  for (const x of r.c) (months[`${x.d.getFullYear()}-${x.d.getMonth()}`] ||= []).push(x);
  let n = 0;
  for (const list of Object.values(months).slice(0, 10)) {
    const g = h("div", { class: "g" }); for (let k = 0; k < (list[0].d.getDay() + 6) % 7; k++) g.append(h("span", {}));
    for (const x of list) { const c = h("i", { "data-p": x.p, class: x === r.low ? "best" : "", style: `background:${col(x.p)}` });
      c.addEventListener("mouseenter", () => { tip.textContent = `${md(x.d)}（${WD[x.d.getDay()]}）${money(x.p)}`; tip.style.left = c.offsetLeft + 7 + "px"; tip.style.top = c.offsetTop + "px"; tip.classList.add("on"); });
      c.addEventListener("mouseleave", () => tip.classList.remove("on")); g.append(c); }
    cal.append(h("div", {}, h("div", { class: "m" }, `${list[0].d.getMonth() + 1} 月`), g));
  }
  const pos = h("b", {}); requestAnimationFrame(() => requestAnimationFrame(() => { pos.style.left = Math.max(2, ((r.low.p - r.low.p) / (r.hi - r.low.p)) * 100 + 3) + "%"; }));
  box.append(cal, h("div", { class: "legend" }, "便宜", ...["#1a9c48", "#7cc795", "#c4e6cf", "#e8ebf0", "#f3c6c1", "#e08a83"].map((c) => h("i", { style: `background:${c}` })), "貴", h("span", { style: "margin-left:10px" }, "黑框＝全年最低")), tip);
  return box;
}
const detail = (r) => h("div", {}, h("div", { class: "viz" }, bigChart(r), calendar(r)));

function routeTable(rows, withMod, onPick) {
  return h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, [withMod ? "#" : null, "國家", "航線", "天數", "目前最低", "最低價出發日", "比全年平均", "全年走勢", withMod ? "監控" : null].filter(Boolean).map((t) => h("th", {}, t)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: "pick rise", style: `--i:${i}`, onclick: (e) => onPick(r, e.currentTarget) }, withMod ? h("td", {}, i + 1) : null, h("td", {}, r.country), h("td", {}, r.route), h("td", {}, r.days + " 天"), h("td", { class: "price" }, money(r.low.p)), h("td", {}, `${md(r.low.d)}（${WD[r.low.d.getDay()]}）`),
      h("td", { class: "pos" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`), h("td", { style: "width:180px;padding:2px 10px" }, spark(r.c, "spark sm")), withMod ? h("td", { style: "text-transform:none" }, r.mod) : null)))));
}
function picker(slot) { return (r, tr) => { [...tr.parentNode.children].forEach((x) => x.classList.toggle("sel", x === tr)); slot.replaceChildren(h("div", { class: "sec" }, `${r.country}　${r.route}　${r.days} 天`), detail(r)); }; }

function kpis() {
  const a = all(), best = a.reduce((x, y) => (y.low.p < x.low.p ? y : x)), deep = a.reduce((x, y) => (diff(y) < diff(x) ? y : x));
  const tile = (k, v, sub, i) => { const val = h("div", { class: "v" }); typeof v === "number" ? countUp(val, v) : (val.textContent = v); return h("div", { class: "kpi rise", style: `--i:${i}` }, h("div", { class: "k" }, k), val, h("div", { class: "s" }, sub)); };
  return h("div", { class: "kpis" }, tile("今日最便宜", best.low.p, `${best.country} ${best.route}・${md(best.low.d)} 出發`, 0), tile("比平均便宜最多", `▼ ${Math.abs(diff(deep)).toFixed(1)}%`, `${deep.country} ${deep.route}・${money(deep.low.p)}`, 1),
    tile("監控中的航線", `${a.length} 條`, `${MODS.length} 個監控`, 2), tile("下次查價", "21:07", "每天 09:07、21:07 自動查價", 3));
}
const full = (d) => `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}（${WD[d.getDay()]}）`;
/** Card chart in real pixels. opts: h, axis (y labels), band (cheap zone), labels (high / low / average text). */
function cchart(r, o = {}) {
  const holder = h("div", { style: "position:relative;min-height:" + (o.h || 150) + "px" }), tip = h("div", { class: "tip" });
  const draw = () => {
    const c = r.c, W = holder.clientWidth || 600, H = o.h || 150, L = o.axis ? 54 : 6, R = 8, T = 20, B = 24, pad = (r.hi - r.low.p) * 0.1;
    const X = (i) => L + (i / (c.length - 1)) * (W - L - R), Y = (p) => T + (1 - (p - r.low.p + pad) / (r.hi - r.low.p + 2 * pad)) * (H - T - B);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "cchart reveal", height: H });
    if (o.axis) for (let k = 0; k <= 3; k++) { const p = r.low.p + ((r.hi - r.low.p) * k) / 3; svg.append(s("line", { x1: L, x2: W - R, y1: Y(p), y2: Y(p), stroke: "#eef0f3" }), s("text", { x: L - 8, y: Y(p) + 4, "text-anchor": "end" }, Math.round(p).toLocaleString("en-US"))); }
    let lastM = -1; c.forEach((x, i) => { if (x.d.getDate() === 1 && x.d.getMonth() !== lastM) { lastM = x.d.getMonth(); if (W >= 560 || lastM % 2 === 0) svg.append(s("text", { x: X(i), y: H - 6, "text-anchor": "middle" }, lastM === 0 ? `${x.d.getFullYear()}/1` : `${lastM + 1} 月`)); } });
    const line = c.map((x, i) => `${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" ");
    if (o.band) svg.append(s("rect", { x: L, y: Y(r.p20), width: W - L - R, height: Math.max(0, H - B - Y(r.p20)), fill: "rgba(26,156,72,.08)" }), s("text", { x: L + 6, y: H - B - 6, style: "fill:#1a9c48" }, "便宜區"));
    svg.append(s("line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: "#e8ebf0" }), s("polygon", { points: `${L},${H - B} ${line} ${W - R},${H - B}`, fill: "rgba(0,113,227,.06)" }),
      s("line", { x1: L, x2: W - R, y1: Y(r.avg), y2: Y(r.avg), stroke: "#86868b", "stroke-dasharray": "3 4" }), s("polyline", { points: line, fill: "none", stroke: "#0071e3", "stroke-width": 1.7, "stroke-linejoin": "round" }));
    const li = c.indexOf(r.low), hiI = c.findIndex((x) => x.p === r.hi), halo = "paint-order:stroke;stroke:#fff;stroke-width:3px;font-weight:600;";
    svg.append(s("circle", { cx: X(hiI), cy: Y(r.hi), r: 3.5, fill: "#fff", stroke: "#d4443c", "stroke-width": 2 }), s("circle", { cx: X(li), cy: Y(r.low.p), r: 4.5, fill: "#1a9c48", stroke: "#fff", "stroke-width": 2 }));
    if (o.labels) { const anc = (x) => (x < 80 ? "start" : x > W - 80 ? "end" : "middle");
      svg.append(s("text", { x: X(hiI), y: Y(r.hi) - 8, "text-anchor": anc(X(hiI)), style: halo + "fill:#d4443c" }, `最高 ${money(r.hi)}`), s("text", { x: X(li), y: Y(r.low.p) - 9, "text-anchor": anc(X(li)), style: halo + "fill:#1a9c48" }, `最低 ${money(r.low.p)}`),
        s("text", { x: W - R - 2, y: Y(r.avg) - 5, "text-anchor": "end", style: "paint-order:stroke;stroke:#fff;stroke-width:3px" }, `平均 ${money(r.avg)}`)); }
    const vl = s("line", { y1: T, y2: H - B, stroke: "#1d1d1f", opacity: 0 }), dot = s("circle", { r: 4.5, fill: "#fff", stroke: "#0071e3", "stroke-width": 2, opacity: 0 }); svg.append(vl, dot);
    svg.addEventListener("mousemove", (e) => { const i = Math.max(0, Math.min(c.length - 1, Math.round(((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R)) * (c.length - 1)))), x = c[i];
      vl.setAttribute("x1", X(i)); vl.setAttribute("x2", X(i)); vl.setAttribute("opacity", .25); dot.setAttribute("cx", X(i)); dot.setAttribute("cy", Y(x.p)); dot.setAttribute("opacity", 1); tip.textContent = `${full(x.d)}　${money(x.p)}`; tip.style.left = X(i) + "px"; tip.style.top = Y(x.p) + "px"; tip.classList.add("on"); });
    svg.addEventListener("mouseleave", () => { vl.setAttribute("opacity", 0); dot.setAttribute("opacity", 0); tip.classList.remove("on"); });
    holder.replaceChildren(svg, tip);
  };
  requestAnimationFrame(draw); new ResizeObserver(() => { if (holder.firstChild && Math.abs(holder.clientWidth - holder.firstChild.viewBox.baseVal.width) > 4) draw(); }).observe(holder);
  return holder;
}
const headRow = (m) => h("div", { class: "head" }, h("span", { class: "name" }, m.name), h("span", { class: "chip ok" }, "監控中"), h("span", { class: "chip" }, `${m.routes.length} 條航線`), h("span", { class: "sp" }), h("button", { class: "btn", onclick: openPanel }, "編輯設定"));
const bestOf = (m) => m.routes.reduce((a, r) => (r.low.p < a.low.p ? r : a));
/** Where the lowest price sits against the usual price range. */
function band(r) {
  const lo = Math.min(r.low.p, r.typ[0]) * 0.97, hi = r.typ[1] * 1.03, P = (v) => ((v - lo) / (hi - lo)) * 100;
  return h("div", { class: "band" }, h("div", { class: "t" }, h("span", {}, "和一般價位比"), h("span", {}, `一般價位 ${money(r.typ[0])}–${money(r.typ[1])}`)),
    h("div", { class: "bar" }, h("div", { class: "typ", style: `left:${P(r.typ[0])}%;right:${100 - P(r.typ[1])}%` }), h("div", { class: "dot", style: `left:${P(r.low.p)}%` })));
}
const strip = (r) => h("div", { class: "strip" }, [["最低", money(r.low.p), full(r.low.d), "pos"], ["平均", money(r.avg), "未來一年", ""], ["最高", money(r.hi), "未來一年", ""], ["買點參考", money(r.p20), "低於就算便宜", "pos"]].map(([k, v, sub, cls]) => h("div", {}, h("div", { class: "k" }, k), h("div", { class: "v " + cls }, v), h("div", { class: "s" }, sub))));
function cardA(m, i) { const r = bestOf(m);
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m),
    h("div", { class: "q-top" }, h("div", {}, h("div", { class: "q-route" }, `${r.country}　${r.route}　${r.days} 天`), h("div", { class: "q-price" }, money(r.low.p)), h("div", { class: "q-sub" }, `${full(r.low.d)}出發`),
      h("div", { class: "delta" }, `比全年平均便宜 ${Math.abs(diff(r)).toFixed(1)}%`), band(r)), cchart(r, { h: 170, labels: true })), strip(r)); }
function cardC(m, i) { const r = bestOf(m);
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m),
    h("div", { class: "c-head" }, h("div", {}, h("div", { class: "q-route" }, `${r.country}　${r.route}　${r.days} 天`), h("div", { class: "q-price" }, money(r.low.p), h("span", { class: "delta", style: "margin:0 0 0 10px;vertical-align:middle" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`)), h("div", { class: "q-sub" }, `${full(r.low.d)}出發`)),
      h("div", { class: "st" }, [["平均", money(r.avg)], ["最高", money(r.hi)], ["買點參考", money(r.p20)]].map(([k, v]) => h("div", {}, h("div", { class: "k" }, k), h("div", { class: "v" }, v))))),
    h("div", { style: "margin-top:10px" }, cchart(r, { h: 220, axis: true, band: true }))); }
function listB() {
  return h("div", { class: "card rise" }, h("div", { class: "head" }, h("span", { class: "name" }, "我的監控")), h("div", { class: "tw", style: "margin-top:8px" }, h("table", { class: "wl" },
    h("thead", {}, h("tr", {}, ["監控", "目的地", "航線", "目前最低", "出發日", "比全年平均", "最低 ─ 平均 ─ 最高", "全年走勢", ""].map((t) => h("th", {}, t)))),
    h("tbody", {}, MODS.map((m) => { const r = bestOf(m), P = (v) => ((v - r.low.p) / (r.hi - r.low.p)) * 100;
      return h("tr", { class: "pick" }, h("td", { class: "nm" }, m.name), h("td", {}, r.country), h("td", {}, `${r.route}・${r.days} 天`), h("td", { class: "price" }, money(r.low.p)), h("td", {}, full(r.low.d)), h("td", { class: "pos" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`),
        h("td", { style: "padding:7px 16px" }, h("div", { class: "rng" }, h("i", { style: `left:${P(r.avg)}%` }), h("b", { style: "left:0" })), h("div", { style: "display:flex;justify-content:space-between;font-size:11px;color:#86868b;margin-top:5px" }, h("span", {}, money(r.low.p)), h("span", {}, money(r.hi)))),
        h("td", { style: "width:200px;padding:2px 10px" }, spark(r.c, "spark sm")), h("td", {}, h("button", { class: "btn", onclick: openPanel }, "編輯"))); })))));
}
/** D — after Google Flights price insights: a verdict, a low / typical / high scale, and the recent price history. */
function cardD(m, i) { const r = bestOf(m), under = r.typ[0] - r.low.p, lowSide = r.low.p < r.typ[0];
  const pos = lowSide ? Math.max(6, 29 - (under / r.typ[0]) * 120) : 29 + ((r.low.p - r.typ[0]) / (r.typ[1] - r.typ[0])) * 41;
  const hist = Array.from({ length: 60 }, (_, k) => ({ d: new Date(2026, 9, 12 + k), p: Math.round(r.low.p * (1.12 - 0.12 * (k / 59) ** 2 + 0.03 * Math.sin(k / 3))) })); hist[59].p = r.low.p;
  const hr = { c: hist, low: hist.reduce((a, x) => (x.p < a.p ? x : a)), hi: Math.max(...hist.map((x) => x.p)), avg: hist.reduce((a, x) => a + x.p, 0) / 60, p20: 0 };
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m), h("div", { class: "g-top" },
    h("div", {}, h("div", { class: "q-route" }, `${r.country}　${r.route}　${r.days} 天　${full(r.low.d)}出發`), h("div", { class: "verdict" + (lowSide ? " good" : "") }, lowSide ? "目前價格偏低" : "目前是一般價位"),
      h("div", { class: "q-sub", style: "font-size:13px;color:var(--text);margin-top:6px" }, lowSide ? `${money(r.low.p)} 比這趟行程的一般價位低 ${money(under)}` : `${money(r.low.p)} 落在一般價位區間內`),
      h("div", { class: "scale" }, h("span", { class: "lo" }), h("span", { class: "mid" }), h("span", { class: "hi" }), h("div", { class: "pin", style: `left:${pos}%` }, money(r.low.p))),
      h("div", { class: "scale-l" }, h("span", {}, "低"), h("span", {}, `一般 ${money(r.typ[0])}–${money(r.typ[1])}`), h("span", {}, "高"))),
    h("div", {}, h("div", { class: "q-sub", style: "font-weight:600;margin-bottom:4px" }, "過去 60 天，這趟行程的價格"), cchart(hr, { h: 170, axis: true })))); }
/** E — after Hopper: a plain buy-or-wait verdict next to a colour-coded calendar. */
function cardE(m, i) { const r = bestOf(m), cal = calendar(r); cal.className = ""; cal.querySelector("h4")?.remove();
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m), h("div", { class: "h-top" },
    h("div", { class: "buy" }, h("div", { class: "v" }, "現在可以買"), h("div", { class: "p" }, money(r.low.p)), h("div", { style: "font-size:13px;font-weight:600;margin-top:2px;text-transform:none" }, `${r.country} ${r.route}・${full(r.low.d)}出發`),
      h("div", { class: "s" }, `這是未來一年裡最便宜的出發日，比全年平均便宜 ${Math.abs(diff(r)).toFixed(1)}%。低於 ${money(r.p20)} 都算便宜。`)), cal)); }
/** F — after the Google Flights / Skyscanner price graph: one bar per departure week, cheap weeks in green. */
function cardF(m, i) { const r = bestOf(m), weeks = []; for (let k = 0; k < r.c.length; k += 7) { const w = r.c.slice(k, k + 7), b = w.reduce((a, x) => (x.p < a.p ? x : a)); weeks.push(b); }
  const lo = r.low.p, hi = Math.max(...weeks.map((w) => w.p)), H = (p) => 14 + ((p - lo) / (hi - lo)) * 86, tip = h("div", { class: "tip" }), bars = h("div", { class: "bars" });
  for (const w of weeks) { const b = h("i", { class: w.p === lo ? "min cheap" : w.p <= r.p20 ? "cheap" : "", style: `height:${H(w.p)}%` });
    b.addEventListener("mouseenter", () => { tip.textContent = `${full(w.d)}　${money(w.p)}`; tip.style.left = b.offsetLeft + b.offsetWidth / 2 + "px"; tip.style.top = b.offsetTop + "px"; tip.classList.add("on"); }); b.addEventListener("mouseleave", () => tip.classList.remove("on")); bars.append(b); }
  bars.append(h("div", { class: "avg", style: `bottom:${H(r.avg)}%` }, h("em", {}, `平均 ${money(r.avg)}`)), tip);
  const months = [...new Set(r.c.map((x) => (x.d.getMonth() === 0 ? `${x.d.getFullYear()}/1` : `${x.d.getMonth() + 1} 月`)))];
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m), h("div", { class: "c-head" }, h("div", {}, h("div", { class: "q-route" }, `${r.country}　${r.route}　${r.days} 天`), h("div", { class: "q-price" }, money(r.low.p), h("span", { class: "delta", style: "margin:0 0 0 10px;vertical-align:middle" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`)), h("div", { class: "q-sub" }, `${full(r.low.d)}出發　綠色＝便宜的出發週`)),
    h("div", { class: "st" }, [["平均", money(r.avg)], ["最高", money(r.hi)], ["買點參考", money(r.p20)]].map(([k, v]) => h("div", {}, h("div", { class: "k" }, k), h("div", { class: "v" }, v))))), bars, h("div", { class: "bars-x" }, months.map((t) => h("span", {}, t)))); }
function cardG(m, i) {
  const rs = [...m.routes].sort((x, y) => x.low.p - y.low.p), best = rs[0];
  const tile = (r) => { const mon = []; for (const x of r.c) { const k = x.d.getFullYear() * 12 + x.d.getMonth(), l = mon.at(-1); if (l && l.k === k) { if (x.p < l.p) Object.assign(l, x); } else mon.push({ ...x, k }); }
    const lo = r.low.p, hi = Math.max(...mon.map((x) => x.p)), H = (v) => 16 + ((v - lo) / (hi - lo || 1)) * 84, d = diff(r), cheap = r === best;
    return h("div", { class: "g-col" }, h("div", { class: "g-name" }, h("b", {}, r.country), h("span", {}, `${r.route}・${r.days} 天`)),
      h("div", { class: "g-tile" + (cheap ? " best" : "") }, h("div", { class: "g-k" }, "目前最低"), h("div", { class: "g-v" }, money(lo)),
        h("div", { class: "g-bars" }, mon.map((x) => h("div", { class: "g-b" }, h("i", { class: x.p === lo ? "min" : "", style: `height:${H(x.p)}%`, title: `${full(x.d)}　${money(x.p)}` }), h("em", {}, x.d.getMonth() + 1))))),
      h("div", { class: "g-sub" }, h("div", { class: "g-k" }, "最低價出發日"), h("div", { class: "g-s" }, full(r.low.d))),
      h("div", { class: "g-sub dark" }, h("div", { class: "g-k" }, "比全年平均"), h("div", { class: "g-s" + (d < 0 ? " pos" : "") }, `${d < 0 ? "▼" : "▲"} ${Math.abs(d).toFixed(1)}%`, h("small", {}, `平均 ${money(r.avg)}`)))); };
  return h("div", { class: "card rise", style: `--i:${i}` }, headRow(m), h("div", { class: "g-row" }, rs.map(tile))); }
function cardsView(v) { const f = { A: cardA, C: cardC, D: cardD, E: cardE, F: cardF, G: cardG }[v]; return v === "B" ? [listB()] : MODS.map((m, i) => f(m, i + 1)); }
function rankView() {
  const slot = h("div", {}), only = h("div", { class: "seg slide", style: "width:220px" }, h("button", { class: "on" }, "全部"), h("button", {}, "只看我的")), body = h("div", { style: "margin-top:8px" });
  const fill = () => { const mine = only.querySelectorAll("button")[1].classList.contains("on"); body.replaceChildren(routeTable(all().filter((r) => !mine || MODS.find((m) => m.name === r.mod).mine).sort((a, b) => a.low.p - b.low.p), true, picker(slot))); slot.replaceChildren(); };
  slide(only, fill); fill();
  return [h("div", { class: "card rise", style: "--i:1" }, h("div", { class: "head" }, h("span", { class: "name" }, "現在最便宜"), h("span", { class: "chip" }, "點任一列看全年走勢與價格日曆"), h("span", { class: "sp" }), only), body, slot)];
}

/** Single-select segmented control with a sliding highlight. */
function slide(el, onChange) {
  el.classList.add("slide"); const sl = h("span", { class: "sl" }); el.prepend(sl);
  const move = () => { const on = el.querySelector("button.on"); if (on) { sl.style.left = on.offsetLeft + "px"; sl.style.width = on.offsetWidth + "px"; } };
  el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; [...el.querySelectorAll("button")].forEach((x) => x.classList.toggle("on", x === b)); move(); onChange?.(b); });
  requestAnimationFrame(move); new ResizeObserver(move).observe(el); return el;
}
const $app = document.getElementById("app");
function render(v) { $app.replaceChildren(h("div", { class: "sec", style: "margin-top:4px" }, "監控清單　七種樣式，切換上方按鈕比較"), ...cardsView(v)); }
slide(document.getElementById("ver"), (b) => render(b.dataset.v));

// ----- create / edit panel -----
const seg = (opts, on, multi) => { const el = h("div", { class: "seg" }, opts.map((o) => h("button", { type: "button", class: on.includes(o) ? "on" : "" }, o))); if (!multi) return slide(el, count); el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; b.classList.toggle("on"); if (!el.querySelector(".on")) b.classList.add("on"); count(); }); return el; };
let dests, origins, days, counter;
function count() { if (!counter) return; const d = dests.value.split(/[\s,，、]+/).filter(Boolean).length, o = origins.querySelectorAll(".on").length, n = days.querySelectorAll(".on").length, jaw = document.getElementById("jaw")?.querySelector(".on")?.textContent === "包含"; const k = d * (jaw ? o * o : o) * n; counter.textContent = `航線組合 ${k}／24`; counter.style.color = k > 24 ? "#b71c1c" : ""; }
function openPanel() {
  dests = h("input", { class: "in", placeholder: "國家或機場代碼，例如：斯里蘭卡、TAS", value: "斯里蘭卡、烏茲別克", oninput: count });
  origins = seg(["TPE", "KHH", "TSA", "RMQ"], ["TPE", "KHH"], true); days = seg(["5 天", "7 天", "10 天", "14 天", "單程"], ["7 天"], true); counter = h("span", { class: "count" });
  const row = (t, el) => h("div", { class: "row" }, h("span", {}, t), el);
  document.getElementById("panel").replaceChildren(
    h("div", { class: "ph" }, h("b", {}, "新增監控"), h("button", { class: "btn ico", onclick: close }, "✕")),
    h("div", { class: "pb" },
      h("div", { class: "fld" }, h("label", {}, "想去哪裡"), dests, h("div", { class: "tags" }, [["冷門五國", "哈薩克、烏茲別克、蒙特內哥羅、蒙古、斯里蘭卡"], ["日韓", "日本、韓國"], ["東南亞", "泰國、越南、新加坡、馬來西亞"]].map(([t, v]) => h("span", { class: "chip", onclick: () => { dests.value = v; count(); } }, t)))),
      h("div", { class: "fld" }, h("label", {}, "從哪裡出發"), origins, h("div", { style: "display:grid;grid-template-columns:1fr 150px;gap:8px;align-items:center;margin-top:8px" }, h("span", { class: "hint", style: "margin:0" }, "不同機場進出（台北去、高雄回）"), Object.assign(seg(["包含", "不含"], ["不含"]), { id: "jaw" }))),
      h("div", { class: "fld" }, h("label", {}, "去幾天"), days),
      h("div", { class: "fld" }, h("label", {}, "通知寄到"), h("input", { class: "in", placeholder: "you@example.com" }), h("div", { class: "hint" }, "建立後會寄一封確認信，點確認才開始監控。")),
      h("details", { class: "fold" }, h("summary", {}, "進階條件"), row("時段", seg(["不限", "上午", "下午"], ["不限"])), row("轉機", seg(["直飛", "最多 1 次", "不限"], ["最多 1 次"])), row("艙等", seg(["經濟", "豪經", "商務"], ["經濟"])),
        row("星期", seg(["一", "二", "三", "四", "五", "六", "日"], ["一", "二", "三", "四", "五", "六", "日"], true)), row("目標價", h("input", { class: "in", placeholder: "選填，低於就通知" })), row("名稱", h("input", { class: "in", placeholder: "選填，預設用目的地命名" }))),
      h("details", { class: "fold" }, h("summary", {}, "信件內容"), row("版面", seg(["標準", "精簡", "表格"], ["標準"])), row("排序", seg(["價格", "降幅", "日期"], ["價格"])), h("div", { class: "hint" }, "欄位、主旨與預覽在這裡設定。"))),
    h("div", { class: "pf" }, counter, h("span", { class: "sp" }), h("button", { class: "btn", onclick: close }, "取消"), h("button", { class: "btn pri", onclick: close }, "建立監控")));
  document.body.classList.add("open"); count();
}
function close() { document.body.classList.remove("open"); }
document.getElementById("add").addEventListener("click", openPanel);
document.getElementById("mask").addEventListener("click", close);
render("G");
