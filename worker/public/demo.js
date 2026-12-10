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
const R = (country, o, d, r, days, base, amp) => { const c = curve(base, amp), ps = c.map((x) => x.p), low = c.reduce((a, x) => (x.p < a.p ? x : a)); return { country, route: r === o ? `${o}⇄${d}` : `${o}→${d}→${r}`, days, c, low, avg: ps.reduce((a, b) => a + b, 0) / ps.length, hi: Math.max(...ps), p20: pct(ps, 0.2) }; };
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
    let lastM = -1; c.forEach((x, i) => { if (x.d.getDate() === 1 && x.d.getMonth() !== lastM) { lastM = x.d.getMonth(); svg.append(s("text", { x: X(i), y: H - 8, "text-anchor": "middle" }, `${x.d.getMonth() + 1} 月`)); } });
    const line = c.map((x, i) => `${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" ");
    svg.append(s("rect", { x: L, y: Y(r.p20), width: W - L - Rr, height: H - B - Y(r.p20), fill: "rgba(26,156,72,.07)" }));
    svg.append(s("line", { x1: L, x2: W - Rr, y1: Y(r.p20), y2: Y(r.p20), stroke: "#1a9c48", "stroke-dasharray": "4 4" }), s("text", { x: W - Rr - 4, y: Y(r.p20) - 5, "text-anchor": "end", style: "fill:#1a9c48" }, "便宜區（最便宜的 20%）"));
    svg.append(s("line", { x1: L, x2: W - Rr, y1: Y(r.avg), y2: Y(r.avg), stroke: "#86868b", "stroke-dasharray": "2 4" }), s("text", { x: W - Rr - 4, y: Y(r.avg) - 5, "text-anchor": "end" }, "全年平均"));
    svg.append(s("polygon", { points: `${L},${H - B} ${line} ${W - Rr},${H - B}`, fill: "rgba(0,113,227,.07)", class: "rise" }));
    svg.append(s("polyline", { points: line, fill: "none", stroke: "#0071e3", "stroke-width": 1.8, "stroke-linejoin": "round", pathLength: 1, class: "draw" }));
    const li = c.indexOf(r.low);
    svg.append(s("circle", { cx: X(li), cy: Y(lo), r: 5, fill: "#1a9c48", class: "pulse" }), s("circle", { cx: X(li), cy: Y(lo), r: 5, fill: "#1a9c48", stroke: "#fff", "stroke-width": 2 }));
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
    for (const x of list) { const c = h("i", { "data-p": x.p, class: "rise" + (x === r.low ? " best" : ""), style: `background:${col(x.p)};--i:${(n++ / 12) | 0}` });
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
  return h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, [withMod ? "#" : null, "國家", "航線", "天數", "最低價出發日", "目前最低", "比全年平均", "全年走勢", withMod ? "監控" : null].filter(Boolean).map((t) => h("th", {}, t)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: "pick rise", style: `--i:${i}`, onclick: (e) => onPick(r, e.currentTarget) }, withMod ? h("td", {}, i + 1) : null, h("td", {}, r.country), h("td", {}, r.route), h("td", {}, r.days + " 天"), h("td", {}, `${md(r.low.d)}（${WD[r.low.d.getDay()]}）`), h("td", { class: "price" }, money(r.low.p)),
      h("td", { class: "pos" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`), h("td", { style: "width:180px;padding:2px 10px" }, spark(r.c, "spark sm")), withMod ? h("td", { style: "text-transform:none" }, r.mod) : null)))));
}
function picker(slot) { return (r, tr) => { [...tr.parentNode.children].forEach((x) => x.classList.toggle("sel", x === tr)); slot.replaceChildren(h("div", { class: "sec" }, `${r.country}　${r.route}　${r.days} 天`), detail(r)); }; }

function kpis() {
  const a = all(), best = a.reduce((x, y) => (y.low.p < x.low.p ? y : x)), deep = a.reduce((x, y) => (diff(y) < diff(x) ? y : x));
  const tile = (k, v, sub, i) => { const val = h("div", { class: "v" }); typeof v === "number" ? countUp(val, v) : (val.textContent = v); return h("div", { class: "kpi rise", style: `--i:${i}` }, h("div", { class: "k" }, k), val, h("div", { class: "s" }, sub)); };
  return h("div", { class: "kpis" }, tile("今日最便宜", best.low.p, `${best.country} ${best.route}・${md(best.low.d)} 出發`, 0), tile("比平均便宜最多", `▼ ${Math.abs(diff(deep)).toFixed(1)}%`, `${deep.country} ${deep.route}・${money(deep.low.p)}`, 1),
    tile("監控中的航線", `${a.length} 條`, `${MODS.length} 個監控`, 2), tile("下次查價", "21:07", "每天 09:07、21:07 自動查價", 3));
}
function cardsView() {
  return MODS.map((m, i) => {
    const best = m.routes.reduce((a, r) => (r.low.p < a.low.p ? r : a)), slot = h("div", {}), v = h("div", { class: "v" }); countUp(v, best.low.p);
    const card = h("div", { class: "card rise", style: `--i:${i + 2}` },
      h("div", { class: "head" }, h("span", { class: "name" }, m.name), h("span", { class: "chip ok" }, "監控中"), m.mine ? h("span", { class: "chip pri" }, "我的") : null, h("span", { class: "chip" }, `${m.routes.length} 條航線`), h("span", { class: "sp" }),
        h("button", { class: "btn", onclick: openPanel }, m.mine ? "編輯設定" : "複製一份")),
      h("div", { class: "body", onclick: () => { const open = card.classList.toggle("sel"); if (open && !slot.firstChild) picker(slot)(best, tbl.querySelector("tbody tr")); } },
        h("div", { class: "low" }, h("div", { class: "k" }, "目前最低"), v, h("div", { class: "d" }, `${best.country}　${best.route}　${md(best.low.d)} 出發　`, h("span", { class: "pos" }, `▼ ${Math.abs(diff(best)).toFixed(1)}%`))), spark(best.c)));
    const tbl = routeTable(m.routes, false, picker(slot));
    card.append(h("div", { class: "fold-x" }, h("div", {}, h("div", { class: "sec" }, "航線明細"), tbl, slot)));
    return card;
  });
}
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
function render(v) { $app.replaceChildren(kpis(), ...(v === "A" ? cardsView() : v === "B" ? rankView() : [...rankView(), h("div", { class: "sec" }, "監控清單"), ...cardsView()])); }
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
render("C");
