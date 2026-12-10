// DEMO only: sample data, nothing is saved. Lets Ken compare layouts before the real UI is rebuilt.
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const money = (n) => "NT$" + Math.round(n).toLocaleString("en-US");
const md = (d) => `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}`;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const curve = (base, amp) => Array.from({ length: 100 }, (_, i) => ({ d: new Date(2026, 11, 13 + i * 3), p: Math.round(base + amp * Math.sin(i / 9) + amp * 0.6 * Math.sin(i / 3.1) + rnd() * amp * 0.5 + (i > 62 && i < 78 ? amp * 1.4 : 0)) }));
const R = (country, o, d, r, days, base, amp) => { const c = curve(base, amp), low = c.reduce((a, x) => (x.p < a.p ? x : a)), avg = c.reduce((a, x) => a + x.p, 0) / c.length; return { country, route: r === o ? `${o}⇄${d}` : `${o}→${d}→${r}`, days, c, low, avg }; };
const MODS = [
  { name: "明年暑假中亞", mine: true, status: "監控中", routes: [R("烏茲別克", "TPE", "TAS", "TPE", 10, 41000, 3800), R("烏茲別克", "TPE", "TAS", "KHH", 10, 42500, 3600), R("哈薩克", "TPE", "ALA", "TPE", 10, 30500, 3200), R("哈薩克", "KHH", "ALA", "KHH", 10, 33800, 3000)] },
  { name: "斯里蘭卡隨時看", mine: true, status: "監控中", routes: [R("斯里蘭卡", "TPE", "CMB", "TPE", 7, 20800, 1900), R("斯里蘭卡", "KHH", "CMB", "KHH", 7, 22300, 2100)] },
  { name: "蒙古草原季", mine: false, status: "監控中", routes: [R("蒙古", "TPE", "UBN", "TPE", 7, 19800, 2600)] },
];
const all = () => MODS.flatMap((m) => m.routes.map((r) => ({ ...r, mod: m.name })));
const diff = (r) => ((r.low.p - r.avg) / r.avg) * 100;

function spark(c, cls = "spark") {
  const NS = "http://www.w3.org/2000/svg", W = 600, H = 64, s = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
  const lo = Math.min(...c.map((x) => x.p)), hi = Math.max(...c.map((x) => x.p)), X = (i) => (i / (c.length - 1)) * W, Y = (p) => 6 + (1 - (p - lo) / (hi - lo)) * (H - 12);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: cls, preserveAspectRatio: "none" });
  svg.append(s("polyline", { points: c.map((x, i) => `${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join(" "), fill: "none", stroke: "#0071e3", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }));
  const i = c.findIndex((x) => x.p === lo); svg.append(s("line", { x1: X(i), x2: X(i), y1: Y(lo), y2: Y(lo), stroke: "#1a9c48", "stroke-width": 7, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
  return svg;
}
const routeTable = (rows, withMod) => h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, [withMod ? "#" : null, "國家", "航線", "天數", "最低價出發日", "目前最低", "比全年平均", "全年走勢", withMod ? "監控" : null].filter(Boolean).map((t) => h("th", {}, t)))),
  h("tbody", {}, rows.map((r, i) => h("tr", { class: "pick" }, withMod ? h("td", {}, i + 1) : null, h("td", {}, r.country), h("td", {}, r.route), h("td", {}, r.days + " 天"), h("td", {}, md(r.low.d)), h("td", { class: "price" }, money(r.low.p)),
    h("td", { class: "pos" }, `▼ ${Math.abs(diff(r)).toFixed(1)}%`), h("td", { style: "width:180px;padding:2px 10px" }, spark(r.c, "spark sm")), withMod ? h("td", { style: "text-transform:none" }, r.mod) : null)))));

function cardsView() {
  return MODS.map((m) => {
    const best = m.routes.reduce((a, r) => (r.low.p < a.low.p ? r : a)), detail = h("div", { hidden: true }, h("div", { class: "sec" }, "航線明細"), routeTable(m.routes, false));
    const card = h("div", { class: "card" },
      h("div", { class: "head" }, h("span", { class: "name" }, m.name), h("span", { class: "chip ok" }, m.status), m.mine ? h("span", { class: "chip pri" }, "我的") : null,
        h("span", { class: "chip" }, `${m.routes.length} 條航線`), h("span", { class: "sp" }), m.mine ? h("button", { class: "btn", onclick: openPanel }, "編輯設定") : h("button", { class: "btn", onclick: openPanel }, "複製一份")),
      h("div", { class: "body", onclick: () => { detail.hidden = !detail.hidden; card.classList.toggle("sel", !detail.hidden); } },
        h("div", { class: "low" }, h("div", { class: "k" }, "目前最低"), h("div", { class: "v" }, money(best.low.p)), h("div", { class: "d" }, `${best.country}　${best.route}　${md(best.low.d)} 出發　`, h("span", { class: "pos" }, `▼ ${Math.abs(diff(best)).toFixed(1)}%`))),
        spark(best.c)), detail);
    return card;
  });
}
const rankView = () => [h("div", { class: "card" }, h("div", { class: "head" }, h("span", { class: "name" }, "現在最便宜"), h("span", { class: "chip" }, "所有監控的航線，依價格排序"), h("span", { class: "sp" }), h("div", { class: "seg", style: "width:220px" }, h("button", { class: "on" }, "全部"), h("button", {}, "只看我的"))),
  h("div", { style: "margin-top:8px" }, routeTable(all().sort((a, b) => a.low.p - b.low.p), true)))];

const $app = document.getElementById("app");
function render(v) { $app.replaceChildren(...(v === "A" ? cardsView() : v === "B" ? rankView() : [...rankView(), h("div", { class: "sec" }, "監控清單"), ...cardsView()])); }
document.getElementById("ver").addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; [...b.parentNode.children].forEach((x) => x.classList.toggle("on", x === b)); render(b.dataset.v); });

// ----- create / edit panel -----
const seg = (opts, on, multi) => { const el = h("div", { class: "seg" }, opts.map((o) => h("button", { type: "button", class: on.includes(o) ? "on" : "" }, o))); el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (multi) { b.classList.toggle("on"); if (!el.querySelector(".on")) b.classList.add("on"); } else [...el.children].forEach((x) => x.classList.toggle("on", x === b)); count(); }); return el; };
let dests, origins, days, counter;
function count() { if (!counter) return; const d = dests.value.split(/[\s,，、]+/).filter(Boolean).length, o = origins.querySelectorAll(".on").length, n = days.querySelectorAll(".on").length, jaw = document.getElementById("jaw")?.querySelector(".on")?.textContent === "包含"; const k = d * (jaw ? o * o : o) * n; counter.textContent = `航線組合 ${k}／24`; counter.style.color = k > 24 ? "#b71c1c" : ""; }
function openPanel() {
  dests = h("input", { class: "in", placeholder: "國家或機場代碼，例如：斯里蘭卡、TAS", value: "斯里蘭卡、烏茲別克", oninput: count });
  origins = seg(["TPE", "KHH", "TSA", "RMQ"], ["TPE", "KHH"], true); days = seg(["5 天", "7 天", "10 天", "14 天", "單程"], ["7 天"], true); counter = h("span", { class: "count" });
  const row = (t, el) => h("div", { class: "row" }, h("span", {}, t), el);
  document.getElementById("panel").replaceChildren(
    h("div", { class: "ph" }, h("b", {}, "新增監控"), h("button", { class: "btn ico", onclick: close }, "✕")),
    h("div", { class: "pb" },
      h("div", { class: "fld" }, h("label", {}, "想去哪裡"), dests, h("div", { class: "tags" }, ["冷門五國", "日韓", "東南亞"].map((t) => h("span", { class: "chip" }, t)))),
      h("div", { class: "fld" }, h("label", {}, "從哪裡出發"), origins, h("div", { class: "row", style: "display:grid;grid-template-columns:1fr 150px;gap:8px;align-items:center;margin-top:8px" }, h("span", { class: "hint", style: "margin:0" }, "不同機場進出（台北去、高雄回）"), Object.assign(seg(["包含", "不含"], ["不含"]), { id: "jaw" }))),
      h("div", { class: "fld" }, h("label", {}, "去幾天"), days),
      h("div", { class: "fld" }, h("label", {}, "通知寄到"), h("input", { class: "in", placeholder: "you@example.com" }), h("div", { class: "hint" }, "建立後會寄一封確認信，點確認才開始監控。")),
      h("details", { class: "fold" }, h("summary", {}, "進階條件"), row("時段", seg(["不限", "上午", "下午"], ["不限"])), row("轉機", seg(["直飛", "最多 1 次", "不限"], ["最多 1 次"])), row("艙等", seg(["經濟", "豪經", "商務"], ["經濟"])),
        row("星期", seg(["一", "二", "三", "四", "五", "六", "日"], ["一", "二", "三", "四", "五", "六", "日"], true)), row("目標價", h("input", { class: "in", placeholder: "選填，低於就通知" })), row("名稱", h("input", { class: "in", placeholder: "選填，預設用目的地命名" }))),
      h("details", { class: "fold" }, h("summary", {}, "信件內容"), row("版面", seg(["標準", "精簡", "表格"], ["標準"])), row("排序", seg(["價格", "降幅", "日期"], ["價格"])), h("div", { class: "hint" }, "欄位、主旨與預覽在這裡設定。")),
      h("details", { class: "fold" }, h("summary", {}, "公開設定"), row("清單", seg(["大家看得到", "只有我"], ["大家看得到"])), h("div", { class: "hint" }, "別人只看得到名稱、目的地和價格，看不到 Email。"))),
    h("div", { class: "pf" }, counter, h("span", { class: "sp" }), h("button", { class: "btn", onclick: close }, "取消"), h("button", { class: "btn pri", onclick: close }, "建立監控")));
  document.body.classList.add("open"); count();
}
function close() { document.body.classList.remove("open"); }
document.getElementById("add").addEventListener("click", openPanel);
document.getElementById("mask").addEventListener("click", close);
render("A");
