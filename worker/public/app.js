// Flight Watch front end (layout C). All user-supplied text goes through textContent, never innerHTML.
const NS = "http://www.w3.org/2000/svg";
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const s = (t, a = {}, text) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
const money = (n) => (n == null ? "-" : "NT$" + Math.round(n).toLocaleString("en-US"));
const WD = ["日", "一", "二", "三", "四", "五", "六"];
const D = (iso) => new Date(iso + "T00:00:00");
const md = (iso) => (iso ? `${iso.slice(5, 7)}/${iso.slice(8, 10)}` : "-");
const fd = (iso) => (iso ? iso.slice(0, 10).replace(/-/g, "/") : "-");
const mdw = (iso) => (iso ? `${fd(iso)}（${WD[D(iso).getDay()]}）` : "-");
const routeText = (sp) => (sp.days ? (sp.r && sp.r !== sp.o ? `${sp.o} → ${sp.d} → ${sp.r}` : `${sp.o} ⇄ ${sp.d}`) : `${sp.o} → ${sp.d}`);
const daysText = (sp) => (sp.days ? `${sp.days} 天` : "單程");
const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
const $app = document.getElementById("app"), $panel = document.getElementById("panel"), $toast = document.getElementById("toast");

const store = {
  all() { try { return JSON.parse(localStorage.getItem("fw_modules") || "[]"); } catch { return []; } },
  save(l) { try { localStorage.setItem("fw_modules", JSON.stringify(l)); } catch {} },
  add(id, token) { const l = this.all().filter((m) => m.id !== id); l.unshift({ id, token }); this.save(l); },
  remove(id) { this.save(this.all().filter((m) => m.id !== id)); },
  token(id) { return this.all().find((m) => m.id === id)?.token; },
};
async function api(path, { method = "GET", body, id } = {}) {
  const headers = {}; if (body) headers["content-type"] = "application/json";
  const tok = id && store.token(id); if (tok) headers.authorization = "Bearer " + tok;
  const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "連線失敗，請稍後再試"), { status: r.status });
  return j;
}
let toastT; function toast(text, err) { $toast.textContent = text; $toast.className = "toast on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => ($toast.className = "toast"), err ? 5000 : 2600); }
function countUp(el, to) { if (still || to == null) return (el.textContent = money(to)); const t0 = performance.now(), from = to * 0.85; const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = money(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
const diffOf = (r) => (r.low != null && r.avg ? ((r.low - r.avg) / r.avg) * 100 : null);
const diffEl = (r) => { const d = diffOf(r); return d == null ? h("span", { class: "muted" }, "-") : h("span", { class: d <= 0 ? "pos" : "neg" }, `${d <= 0 ? "▼" : "▲"} ${Math.abs(d).toFixed(1)}%`); };

/** Single-select segmented control with a sliding highlight. */
function slide(el, onChange) {
  el.classList.add("slide"); const sl = h("span", { class: "sl" }); el.prepend(sl);
  const move = () => { const on = el.querySelector("button.on"); if (on) { sl.style.left = on.offsetLeft + "px"; sl.style.width = on.offsetWidth + "px"; } };
  el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); move(); onChange?.(b.dataset.v); });
  requestAnimationFrame(move); new ResizeObserver(move).observe(el); return el;
}
const seg = (opts, value, multi, onChange) => {
  const vals = multi ? value.map(String) : [String(value)];
  const el = h("div", { class: "seg" }, opts.map(([v, t]) => h("button", { type: "button", "data-v": v, class: vals.includes(String(v)) ? "on" : "" }, t)));
  el.get = () => { const on = [...el.querySelectorAll("button.on")].map((b) => b.dataset.v); return multi ? on : on[0]; };
  if (!multi) return slide(el, onChange);
  el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; b.classList.toggle("on"); if (!el.querySelector(".on")) b.classList.add("on"); onChange?.(); });
  return el;
};

function spark(prices, cls = "spark") {
  if (!prices || prices.length < 2) return h("span", { class: "muted" }, "-");
  const W = 600, H = 64, lo = Math.min(...prices), hi = Math.max(...prices), X = (i) => (i / (prices.length - 1)) * W, Y = (p) => 6 + (1 - (p - lo) / (hi - lo || 1)) * (H - 12);
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: cls + " reveal", preserveAspectRatio: "none" });
  svg.append(s("polyline", { points: prices.map((p, i) => `${X(i).toFixed(1)},${Y(p).toFixed(1)}`).join(" "), fill: "none", stroke: "#0071e3", "stroke-width": 1.5, "vector-effect": "non-scaling-stroke" }));
  const i = prices.indexOf(lo);
  svg.append(s("line", { x1: X(i), x2: X(i), y1: Y(lo), y2: Y(lo), stroke: "#1a9c48", "stroke-width": 7, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
  return svg;
}
const pctl = (arr, q) => { const v = [...arr].sort((a, b) => a - b); return v[Math.floor((v.length - 1) * q)]; };

/** Lowest price of each departure week (Monday to Sunday). */
function weekly(curve) {
  const out = [];
  for (const x of curve) { const d = D(x.dep), k = Math.floor((d.getTime() / 864e5 + 3) / 7), last = out.at(-1); if (last && last.k === k) { if (x.price < last.price) Object.assign(last, x); } else out.push({ ...x, k }); }
  return out;
}
/** One tinted tile per route: price, monthly-low bars, cheapest date, vs average. */
function routeTile(r, best, onPick) {
  const name = h("div", { class: "g-name" }, h("b", {}, r.place), h("span", {}, `${routeText(r.spec)}・${daysText(r.spec)}`));
  if (r.low == null) return h("div", { class: "g-col" }, name, h("div", { class: "g-tile", style: "border-radius:14px" }, h("div", { class: "g-k" }, "目前最低"), h("div", { class: "g-v muted", style: "font-size:18px;font-weight:600;margin-top:6px" }, "查價中"), h("div", { class: "g-bars" }, Array.from({ length: 11 }, (_, k) => h("div", { class: "g-b" }, h("i", { class: "wait", style: `height:${24 + ((k * 37) % 40)}%` }))))));
  const mon = []; r.prices.forEach((p, k) => { const d = D(r.deps[k]), key = d.getFullYear() * 12 + d.getMonth(), l = mon.at(-1); if (l && l.key === key) { if (p < l.p) { l.p = p; l.dep = r.deps[k]; } } else mon.push({ key, p, dep: r.deps[k], m: d.getMonth() + 1 }); });
  const lo = r.low, hi = Math.max(...mon.map((x) => x.p)), H = (v) => 16 + ((v - lo) / (hi - lo || 1)) * 84, off = ((r.low - r.avg) / r.avg) * 100;
  const col = h("div", { class: "g-col pick", tabindex: 0, role: "button", onkeydown: (e) => { if (e.key === "Enter") col.click(); }, onclick: () => { const was = col.classList.contains("sel"); col.parentNode.querySelectorAll(".g-col").forEach((x) => x.classList.toggle("sel", x === col && !was)); onPick(was ? null : r); } }, name,
    h("div", { class: "g-tile" + (best ? " best" : "") }, h("div", { class: "g-k" }, "目前最低"), h("div", { class: "g-v" }, money(lo)),
      h("div", { class: "g-bars" }, mon.map((x) => h("div", { class: "g-b" }, h("i", { class: x.p === lo ? "min" : "", style: `height:${H(x.p)}%`, title: `${x.m} 月最低　${money(x.p)}　${fd(x.dep)} 出發` }), h("em", {}, x.m))))),
    h("div", { class: "g-sub" }, h("div", { class: "g-k" }, "最低價出發日"), h("div", { class: "g-s" }, mdw(r.low_dep))),
    h("div", { class: "g-sub dark" }, h("div", { class: "g-k" }, "比全年平均"), h("div", { class: "g-s" + (off < 0 ? " pos" : "") }, `${off < 0 ? "▼" : "▲"} ${Math.abs(off).toFixed(1)}%`, h("small", {}, `平均 ${money(r.avg)}`))));
  return col;
}
/** Card chart, stock style: price line by departure date with high, low and average marked. */
function miniChart(prices, deps) {
  const holder = h("div", { class: "mini" });
  if (!prices || prices.length < 2) return holder;
  const avgAll = prices.reduce((a, b) => a + b, 0) / prices.length, wk = weekly(prices.map((p, i) => ({ dep: deps[i], price: p })));
  prices = wk.map((x) => x.price); deps = wk.map((x) => x.dep);
  const t = deps.map((d) => +D(d)), t0 = t[0], t1 = t.at(-1), lo = Math.min(...prices), hi = Math.max(...prices, avgAll), avg = avgAll, li = prices.indexOf(lo);
  const draw = () => {
    const W = holder.clientWidth || 600, H = 150, L = 10, R = 10, T = 24, B = 44, AX = H - 22;   // AX: axis line; the gap above it holds the low-price label
    const X = (i) => L + ((t[i] - t0) / (t1 - t0 || 1)) * (W - L - R), Y = (p) => T + (1 - (p - lo) / (hi - lo || 1)) * (H - T - B);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "minisvg reveal" }), line = prices.map((p, i) => `${X(i).toFixed(1)},${Y(p).toFixed(1)}`).join(" ");
    const tag = (x, y, text, color, above) => { const anchor = x < 70 ? "start" : x > W - 70 ? "end" : "middle"; svg.append(s("text", { x, y: above ? y - 8 : y + 15, "text-anchor": anchor, style: `fill:${color};font-weight:600;paint-order:stroke;stroke:#fff;stroke-width:3px` }, text)); };
    svg.append(s("line", { x1: L, x2: W - R, y1: AX, y2: AX, stroke: "#e8ebf0" }));
    for (let d = new Date(t0); +d <= t1; d.setDate(d.getDate() + 1)) if (d.getDate() === 1 && (W >= 640 || d.getMonth() % 2 === 0)) { const x = L + ((+d - t0) / (t1 - t0 || 1)) * (W - L - R); svg.append(s("line", { x1: x, x2: x, y1: AX, y2: AX + 4, stroke: "#cdd5e0" }), s("text", { x, y: H - 6, "text-anchor": "middle" }, d.getMonth() === 0 ? `${d.getFullYear()}/1` : `${d.getMonth() + 1} 月`)); }
    svg.append(s("polygon", { points: `${X(0)},${AX} ${line} ${X(prices.length - 1)},${AX}`, fill: "rgba(0,113,227,.06)" }),
      s("line", { x1: L, x2: W - R, y1: Y(avg), y2: Y(avg), stroke: "#86868b", "stroke-dasharray": "3 4" }),
      s("polyline", { points: line, fill: "none", stroke: "#0071e3", "stroke-width": 1.6, "stroke-linejoin": "round" }),
      s("circle", { cx: X(li), cy: Y(lo), r: 4, fill: "#1a9c48", stroke: "#fff", "stroke-width": 1.5 }));
    tag(X(li), Y(lo), `最低 ${money(lo)}`, "#1a9c48", false);
    const ax = Math.abs(X(li) - (W - R)) < 160 ? L + 2 : W - R - 2;
    svg.append(s("text", { x: ax, y: Y(avg) - 5, "text-anchor": ax < W / 2 ? "start" : "end", style: "paint-order:stroke;stroke:#fff;stroke-width:3px" }, `平均 ${money(avg)}`));
    holder.replaceChildren(svg);
  };
  requestAnimationFrame(draw); new ResizeObserver(() => { if (holder.firstChild && Math.abs(holder.clientWidth - holder.firstChild.viewBox.baseVal.width) > 4) draw(); }).observe(holder);
  return holder;
}
/** Full-year chart in real pixels: area, average and cheap-zone lines, alert markers, hover read-out. */
function bigChart(daily, alerts) {
  const c = weekly(daily);
  const box = h("div", { class: "vbox" }), tip = h("div", { class: "tip" }), holder = h("div", { style: "position:relative" });
  box.append(h("h4", {}, "全年價格走勢", h("span", { class: "chip" }, "每週最低價")), holder, tip);
  const dp = daily.map((x) => x.price), avg = dp.reduce((a, b) => a + b, 0) / dp.length, p20 = pctl(dp, 0.2), ps = c.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps, avg), t0 = +D(c[0].dep), t1 = +D(c.at(-1).dep);
  const draw = () => {
    const W = holder.clientWidth || 600, H = 240, L = 58, R = 10, T = 14, B = 26, pad = (hi - lo) * 0.08 || 1;
    const X = (iso) => L + ((+D(iso) - t0) / (t1 - t0 || 1)) * (W - L - R), Y = (p) => T + (1 - (p - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "big" });
    for (let k = 0; k <= 3; k++) { const p = lo + ((hi - lo) * k) / 3; svg.append(s("line", { x1: L, x2: W - R, y1: Y(p), y2: Y(p), stroke: "#eef0f3" }), s("text", { x: L - 8, y: Y(p) + 4, "text-anchor": "end" }, Math.round(p).toLocaleString("en-US"))); }
    for (let d = new Date(t0); +d <= t1; d.setDate(d.getDate() + 1)) if (d.getDate() === 1) { const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; if (W >= 520 || d.getMonth() % 2 === 0) svg.append(s("text", { x: X(iso), y: H - 8, "text-anchor": "middle" }, `${d.getMonth() + 1} 月`)); }
    const line = c.map((x) => `${X(x.dep).toFixed(1)},${Y(x.price).toFixed(1)}`).join(" ");
    svg.append(s("rect", { x: L, y: Y(p20), width: W - L - R, height: Math.max(0, H - B - Y(p20)), fill: "rgba(26,156,72,.07)" }),
      s("line", { x1: L, x2: W - R, y1: Y(p20), y2: Y(p20), stroke: "#1a9c48", "stroke-dasharray": "4 4" }), s("text", { x: W - R - 4, y: Y(p20) - 5, "text-anchor": "end", style: "fill:#1a9c48" }, "便宜區（最便宜的 20%）"),
      s("line", { x1: L, x2: W - R, y1: Y(avg), y2: Y(avg), stroke: "#86868b", "stroke-dasharray": "2 4" }), s("text", { x: W - R - 4, y: Y(avg) - 5, "text-anchor": "end" }, "全年平均"),
      s("polygon", { points: `${L},${H - B} ${line} ${W - R},${H - B}`, fill: "rgba(0,113,227,.07)", class: "rise" }),
      s("polyline", { points: line, fill: "none", stroke: "#0071e3", "stroke-width": 1.8, "stroke-linejoin": "round", pathLength: 1, class: "draw" }));
    for (const a of alerts) if (+D(a.dep) >= t0 && +D(a.dep) <= t1) svg.append(s("circle", { cx: X(a.dep), cy: Y(Math.min(hi, Math.max(lo, a.price))), r: 4, fill: "#fff", stroke: "#8a6d00", "stroke-width": 2 }));
    const low = c.find((x) => x.price === lo);
    svg.append(s("circle", { cx: X(low.dep), cy: Y(lo), r: 5, fill: "#1a9c48", stroke: "#fff", "stroke-width": 2 }));
    const vl = s("line", { y1: T, y2: H - B, stroke: "#1d1d1f", "stroke-width": 1, opacity: 0 }), dot = s("circle", { r: 4.5, fill: "#fff", stroke: "#0071e3", "stroke-width": 2, opacity: 0 });
    svg.append(vl, dot);
    svg.addEventListener("mousemove", (e) => { const mx = e.clientX - svg.getBoundingClientRect().left; let x = c[0]; for (const k of c) if (Math.abs(X(k.dep) - mx) < Math.abs(X(x.dep) - mx)) x = k;
      vl.setAttribute("x1", X(x.dep)); vl.setAttribute("x2", X(x.dep)); vl.setAttribute("opacity", .25); dot.setAttribute("cx", X(x.dep)); dot.setAttribute("cy", Y(x.price)); dot.setAttribute("opacity", 1);
      tip.textContent = `這週最便宜：${mdw(x.dep)}出發　${money(x.price)}${x.price <= p20 ? "　便宜" : ""}`; tip.style.left = holder.offsetLeft + X(x.dep) + "px"; tip.style.top = holder.offsetTop + Y(x.price) + "px"; tip.classList.add("on"); });
    svg.addEventListener("mouseleave", () => { vl.setAttribute("opacity", 0); dot.setAttribute("opacity", 0); tip.classList.remove("on"); });
    holder.replaceChildren(svg);
  };
  requestAnimationFrame(draw); new ResizeObserver(() => { if (holder.firstChild && Math.abs(holder.clientWidth - holder.firstChild.viewBox.baseVal.width) > 4) draw(); }).observe(holder);
  return box;
}
/** Price calendar: each checked departure day as a coloured square, cheap = green; unchecked days stay grey. */
function calendar(c) {
  const ps = c.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps), by = Object.fromEntries(c.map((x) => [x.dep, x.price]));
  const col = (p) => { const k = (p - lo) / (hi - lo || 1); return k < .12 ? "#1a9c48" : k < .25 ? "#7cc795" : k < .4 ? "#c4e6cf" : k < .65 ? "#dfe3ea" : k < .82 ? "#f3c6c1" : "#e08a83"; };
  const box = h("div", { class: "vbox" }, h("h4", {}, "價格日曆", h("span", { class: "chip" }, "越綠越便宜"))), tip = h("div", { class: "tip" }), cal = h("div", { class: "cal" });
  const first = D(c[0].dep), last = D(c.at(-1).dep); let n = 0;
  for (let m = new Date(first.getFullYear(), first.getMonth(), 1); m <= last; m.setMonth(m.getMonth() + 1)) {
    const g = h("div", { class: "g" }), dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let k = 0; k < (m.getDay() + 6) % 7; k++) g.append(h("span", {}));
    for (let d = 1; d <= dim; d++) { const iso = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, p = by[iso];
      const cell = h("i", p != null ? { "data-p": p, class: p === lo ? "best" : "", style: `background:${col(p)}` } : { style: "background:#f3f4f6" });
      if (p != null) { cell.addEventListener("mouseenter", () => { tip.textContent = `${mdw(iso)}${money(p)}`; tip.style.left = cell.offsetLeft + 7 + "px"; tip.style.top = cell.offsetTop + "px"; tip.classList.add("on"); }); cell.addEventListener("mouseleave", () => tip.classList.remove("on")); }
      g.append(cell); }
    cal.append(h("div", {}, h("div", { class: "m" }, `${m.getMonth() + 1} 月`), g));
  }
  box.append(cal, h("div", { class: "legend" }, "便宜", ...["#1a9c48", "#7cc795", "#c4e6cf", "#dfe3ea", "#f3c6c1", "#e08a83"].map((x) => h("i", { style: `background:${x}` })), "貴", h("span", { style: "margin-left:10px" }, "黑框＝全年最低　淺灰＝尚未查價")), tip);
  return box;
}
/** Buy-or-wait box and Google's usual-price scale, from the route summary. */
function verdict(r) {
  const lo = r.low, avg = r.avg, p20 = pctl(r.prices, 0.2), off = ((avg - lo) / avg) * 100;
  const level = r.typ_lo && r.typ_hi ? (lo < r.typ_lo ? ["低於一般價位", "pos"] : lo > r.typ_hi ? ["高於一般價位", "neg"] : ["一般價位", ""]) : null, good = level ? level[1] === "pos" : off >= 15;
  const buy = h("div", { class: "buy" + (good ? "" : " wait") }, h("div", { class: "v" }, good ? "價格偏低，可以考慮買" : level ? "落在一般價位，可以再等" : "目前不算便宜，可以再等"), h("div", { class: "p" }, money(lo)),
    h("div", { style: "font-size:13px;font-weight:600;margin-top:2px;text-transform:none" }, `${mdw(r.low_dep)}出發`),
    h("div", { class: "s" }, `這是未來一年最便宜的出發日，比全年平均 ${money(avg)} 便宜 ${off.toFixed(1)}%。低於 ${money(p20)} 就落在全年最便宜的 20%。`));
  if (!level) return h("div", { class: "d-top one" }, buy);
  const pos = lo < r.typ_lo ? Math.max(6, 29 - ((r.typ_lo - lo) / r.typ_lo) * 120) : lo > r.typ_hi ? Math.min(94, 71 + ((lo - r.typ_hi) / r.typ_hi) * 120) : 29 + ((lo - r.typ_lo) / (r.typ_hi - r.typ_lo)) * 42;
  return h("div", { class: "d-top" }, buy, h("div", {}, h("div", { class: "scale" }, h("span", { class: "lo" }), h("span", { class: "mid" }), h("span", { class: "hi" }), h("div", { class: "pin", style: `left:${pos}%` }, `${money(lo)}　${level[0]}`)),
    h("div", { class: "scale-l" }, h("span", {}, "偏低"), h("span", {}, `一般價位 ${money(r.typ_lo)}–${money(r.typ_hi)}`), h("span", {}, "偏高")), h("div", { class: "muted", style: "font-size:11.5px;margin-top:6px;text-transform:none" }, "一般價位來自 Google 對這趟行程過去 60 天的統計")));
}
async function showDetail(slot, r, modId, opts = {}) {
  slot.replaceChildren(opts.bare ? h("span", {}) : h("div", { class: "sec" }, `${r.place}　${routeText(r.spec)}　${daysText(r.spec)}`), h("div", { class: "muted", style: "padding:8px 0" }, "LOADING"));
  try {
    const d = await api(`/api/modules/${modId}/data?key=${encodeURIComponent(r.key)}`, { id: modId });
    slot.lastChild.remove();
    if (d.curve.length < 2) return slot.append(h("div", { class: "empty" }, h("b", {}, "尚無價格資料"), "下次查價後就會出現全年走勢。"));
    const ps = d.curve.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps), avg = ps.reduce((a, b) => a + b, 0) / ps.length, lowDay = d.curve.find((x) => x.price === lo);
    const stat = (k, v, sub, cls = "") => h("div", { class: "kpi" }, h("div", { class: "k" }, k), h("div", { class: "v " + cls }, v), h("div", { class: "s" }, sub));
    const level = r.typ_lo && r.typ_hi ? (lo < r.typ_lo ? ["低於一般價位", "pos"] : lo > r.typ_hi ? ["高於一般價位", "neg"] : ["一般價位", ""]) : null;
    slot.append(...[opts.bare ? null : verdict(r),
      h("div", { class: "viz" }, bigChart(d.curve, d.alerts), calendar(d.curve)), r.split ? h("div", { class: "note" }, "這條航線查不到來回票，價格為去程與回程兩張單程票相加。") : null].filter(Boolean));
  } catch (e) { slot.lastChild.textContent = e.message; }
}
function routeTable(rows, withMod, onPick) {
  return h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, [withMod ? "#" : null, "目的地", "航線", "天數", "目前最低", "最低價出發日", "比全年平均", withMod ? "監控" : null].filter(Boolean).map((t) => h("th", {}, t)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: "pick rise", tabindex: 0, style: `--i:${Math.min(i, 8)}`, onkeydown: (e) => { if (e.key === "Enter") e.currentTarget.click(); }, onclick: (e) => { if (r.low == null) return; const tr = e.currentTarget; tr.parentNode.querySelectorAll("tr").forEach((x) => x.classList.toggle("sel", x === tr)); onPick(r); } },
      withMod ? h("td", {}, i + 1) : null, h("td", {}, r.place), h("td", {}, routeText(r.spec)), h("td", {}, daysText(r.spec)), h("td", { class: "price" }, r.low == null ? h("span", { class: "muted", style: "font-weight:400" }, "查價中") : money(r.low)), h("td", {}, mdw(r.low_dep)), h("td", {}, diffEl(r)),
      withMod ? h("td", { style: "text-transform:none" }, r.mods.map((m) => m.name).join("、")) : null)))));
}

// ---------- data ----------
let DATA = { modules: [], routes: {} }, META;
const meta = async () => (META ||= await api("/api/meta"));
async function load() {
  const mine = store.all();
  const ov = mine.length ? await api("/api/mine", { method: "POST", body: { mods: mine } }) : { modules: [], routes: [] };
  const routes = Object.fromEntries(ov.routes.map((r) => [r.key, { ...r, prices: r.spark ? JSON.parse(r.spark) : [], deps: r.spark_d ? JSON.parse(r.spark_d) : [], mods: [] }]));
  const modules = ov.modules.map((m) => ({ ...m, mine: true }));
  for (const m of modules) for (const k of m.keys) routes[k]?.mods.push(m);
  DATA = { modules, routes };
}
function nextRun() { const now = new Date(Date.now() + 8 * 3600e3), mins = now.getUTCHours() * 60 + now.getUTCMinutes(); return mins < 547 ? "09:07" : mins < 1267 ? "21:07" : "明天 09:07"; }

function home() {
  const mods = DATA.modules, keys = new Set(mods.flatMap((m) => m.keys));
  const routes = Object.values(DATA.routes).filter((r) => keys.has(r.key)), priced = routes.filter((r) => r.low != null).sort((a, b) => a.low - b.low);
  if (!DATA.modules.length) return $app.replaceChildren(h("div", { class: "empty rise", style: "margin-top:24px" }, h("b", {}, "還沒有監控"), "按右上角「新增監控」，選目的地、填 Email，就會每天自動查價，出現便宜機票時通知你。", (document.getElementById("sum").textContent = "", ""), h("div", { style: "margin-top:14px" }, h("button", { class: "btn", style: "display:inline-block", onclick: claimDialog }, "之前建立過？用 EMAIL 找回"))));
  const tile = (k, val, sub, i) => { const v = h("div", { class: "v" }); typeof val === "number" ? countUp(v, val) : (v.textContent = val); return h("div", { class: "kpi rise", style: `--i:${i}` }, h("div", { class: "k" }, k), v, h("div", { class: "s" }, sub)); };
  const best = priced[0], deep = priced.filter((r) => diffOf(r) != null).sort((a, b) => diffOf(a) - diffOf(b))[0];
  const slot = h("div", {});
  const rank = h("div", { class: "card rise", style: "--i:1" }, h("div", { class: "head" }, h("span", { class: "name" }, "現在最便宜"), h("span", { class: "chip" }, "點任一列看全年走勢與價格日曆")),
    priced.length ? h("div", { style: "margin-top:8px" }, routeTable(priced, true, (r) => showDetail(slot, r, r.mods[0].id))) : h("div", { class: "empty", style: "margin-top:8px" }, h("b", {}, "尚無價格資料"), "新的監控在確認 Email 後約 30 分鐘內完成第一次查價，查完就會出現在這裡。"), slot);
  const cards = mods.map((m, i) => {
    const rs = m.keys.map((k) => DATA.routes[k]).filter(Boolean), pr = rs.filter((r) => r.low != null).sort((a, b) => a.low - b.low), b = pr[0], cslot = h("div", {}), v = h("div", { class: "v" }); countUp(v, b?.low);
    const solo = rs.length === 1 && pr.length === 1;
    const pickFn = (x) => (x ? showDetail(cslot, x, m.id, { bare: solo }) : cslot.replaceChildren());
    const tileEls = [...pr, ...rs.filter((r) => r.low == null)].map((r) => routeTile(r, r === b, pickFn));
    const tiles = solo ? h("div", { class: "g-solo" }, tileEls[0], h("div", {}, verdict(b), h("div", { class: "muted", style: "font-size:12.5px;margin-top:12px;text-transform:none" }, "點左邊的色磚，展開或收起全年走勢與價格日曆。"))) : h("div", { class: "g-row" }, tileEls);
    const card = h("div", { class: "card rise", style: `--i:${Math.min(i + 2, 8)}` },
      h("div", { class: "head" }, h("span", { class: "name" }, m.name), h("span", { class: "chip " + (m.status === "active" ? "ok" : "warn") }, { active: "監控中", paused: "已暫停", pending: "待確認 EMAIL" }[m.status]), h("span", { class: "chip" }, `${m.keys.length} 條航線`), h("span", { class: "sp" }), h("button", { class: "btn", onclick: () => openPanel({ id: m.id }) }, "編輯設定"),
        h("button", { class: "btn danger", style: "margin-left:8px", onclick: async (e) => { const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "再按一次確認刪除"; setTimeout(() => { delete b.dataset.sure; b.textContent = "刪除"; }, 4000); return; } try { await api(`/api/modules/${m.id}`, { method: "DELETE", id: m.id }); store.remove(m.id); toast("已刪除。"); await refresh(); } catch (err) { toast(err.message, true); } } }, "刪除")),
      m.status === "pending" ? h("div", { class: "note", style: "display:flex;align-items:center;gap:12px;flex-wrap:wrap" }, h("span", { style: "flex:1;min-width:200px" }, "請到信箱點確認信裡的「確認並開始監控」，確認後約 30 分鐘內完成第一次查價。"),
        h("button", { class: "btn", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await api(`/api/modules/${m.id}/resend`, { method: "POST", id: m.id }); toast("確認信已重新寄出。"); } catch (er) { toast(er.message, true); } b.disabled = false; } }, "重寄確認信")) : null,
      !rs.some((r) => r.low != null) && m.status !== "pending" ? h("div", { class: "muted", style: "margin-top:10px;font-size:12.5px;text-transform:none" }, "第一次查價進行中，查完會自動出現價格。") : null,
      tiles, cslot);
    return card;
  });
  document.getElementById("sum").textContent = `${mods.length} 個監控・${routes.length} 條航線・下次查價 ${nextRun()}`;
  $app.replaceChildren(h("div", { class: "sec" }, "監控清單"), ...cards, ...(priced.length >= 2 && mods.length >= 2 ? [rank] : []));

}

// ---------- create / edit panel ----------
function closePanel() { document.body.classList.remove("open"); }
async function openPanel({ id } = {}) {
  const mt = await meta();
  let cur = { name: "", emails: { to: [], cc: [], bcc: [] }, config: {}, mail: mt.default_mail, status: null };
  try {
    if (id) cur = await api(`/api/modules/${id}`, { id });
  } catch (e) { return toast(e.message, true); }
  const c = cur.config, ml = { ...mt.default_mail, ...cur.mail }, edit = !!id;
  const inp = (value, a = {}) => h("input", { class: "in", value: value ?? "", ...a });
  const row = (t, el) => h("div", { class: "row" }, h("span", {}, t), el);
  const counter = h("span", { class: "count" }), errBox = h("div", {});
  // destinations: chosen cities shown as chips; type to search, or pick a country and tick its cities
  const codeOf = {}; for (const list of Object.values(mt.places)) for (const [city, code] of list) codeOf[city] = code;
  let sel = [...(c.dests || [])];
  const picked = h("div", { class: "chips", style: "margin-bottom:8px" }), cityBox = h("div", { class: "chips", style: "margin-top:8px" });
  // search box with our own suggestion list: matches city, country, region or nickname, and airport code
  const all = Object.entries(mt.places).flatMap(([cn, list]) => list.map(([city, code]) => ({ city, code, cn })));
  const menu = h("div", { class: "menu" });
  function suggest(q) {
    q = q.trim(); if (!q) return [];
    const up = q.toUpperCase(), out = [], push = (x) => { if (!out.includes(x)) out.push(x); };
    for (const [k, cities] of Object.entries(mt.aliases)) if (k.includes(q) || q.includes(k)) for (const c of cities) { const x = all.find((y) => y.city === c); if (x) push(x); }
    for (const x of all) if (x.city.includes(q) || x.code.startsWith(up)) push(x);
    for (const x of all) if (x.cn.includes(q)) push(x);
    return out.slice(0, 8);
  }
  function drawMenu() { const list = suggest(dests.value); menu.classList.toggle("on", !!dests.value.trim());
    menu.replaceChildren(...(list.length ? list.map((x, i) => h("div", { class: "mi" + (i === 0 ? " first" : "") + (sel.includes(x.city) ? " picked" : ""), onmousedown: (e) => { e.preventDefault(); pick(x.city); } }, h("b", {}, x.city), h("span", {}, x.code), h("span", { class: "muted" }, x.cn)))
      : [h("div", { class: "mi none" }, /^[A-Za-z]{3}$/.test(dests.value.trim()) ? `按 Enter 加入機場代碼 ${dests.value.trim().toUpperCase()}` : "找不到這個地點。可以改輸入城市名稱，或 3 碼機場代碼。")])); }
  function pick(city) { if (!sel.includes(city)) sel.push(city); dests.value = ""; drawMenu(); drawPicked(); drawCities(); count(); dests.focus(); }
  const dests = inp("", { placeholder: "輸入城市或地區，例如：北海道、大阪、曼谷", autocomplete: "off", oninput: () => drawMenu(), onblur: () => menu.classList.remove("on"), onfocus: () => drawMenu(),
    onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); const l = suggest(dests.value), v = dests.value.trim(); if (l.length) pick(l[0].city); else if (/^[A-Za-z]{3}$/.test(v)) pick(v.toUpperCase()); } else if (e.key === "Escape") { dests.value = ""; drawMenu(); e.stopPropagation(); } } });
  const country = h("select", { class: "in", onchange: () => drawCities() }, h("option", { value: "" }, "依國家挑選城市"), Object.keys(mt.places).map((n) => h("option", { value: n }, n)));
  function drawPicked() { picked.replaceChildren(...sel.map((d) => h("span", { class: "chip pri", title: "點一下移除", onclick: () => { sel = sel.filter((x) => x !== d); drawPicked(); drawCities(); count(); } }, `${d}${codeOf[d] ? " " + codeOf[d] : ""} ✕`))); picked.style.display = sel.length ? "" : "none"; }
  function drawCities() { cityBox.replaceChildren(...(mt.places[country.value] || []).map(([city, code]) => h("span", { class: "chip" + (sel.includes(city) ? " pri" : ""), onclick: () => { sel = sel.includes(city) ? sel.filter((x) => x !== city) : [...sel, city]; drawPicked(); drawCities(); count(); } }, `${city} ${code}`))); }
  drawPicked();
  const stdO = ["TPE", "KHH", "TSA", "RMQ"], curO = c.origins || ["TPE"];
  const origins = seg(stdO.map((o) => [o, o]), curO.filter((o) => stdO.includes(o)).length ? curO.filter((o) => stdO.includes(o)) : ["TPE"], true, () => count());
  const jaw = seg([["1", "包含"], ["0", "不含"]], c.open_jaw ? "1" : "0", false, () => count());
  // trip length: two thumbs. Same spot = one length, apart = every length in between. 0 = one way.
  const d0 = (c.days || [7]).slice().sort((x, y) => x - y), DMAX = Math.max(30, d0.at(-1)), SPAN = mt.limits.days - 1;
  let lo = d0[0], hi = d0[0] === 0 ? 0 : Math.min(d0.at(-1), d0[0] + SPAN), dsel = [];
  const dLab = h("b", { style: "font-size:20px;font-weight:700;min-width:92px;text-align:right;white-space:nowrap" }), trk = h("div", { class: "trk" });
  // own pointer handling: big handles, drag anywhere on the bar, the nearer handle follows
  const tA = h("div", { class: "th", tabindex: 0, role: "slider", "aria-label": "最少幾天" }), tB = h("div", { class: "th", tabindex: 0, role: "slider", "aria-label": "最多幾天" });
  const fillEl = h("div", { class: "fl" });
  const bar = h("div", { class: "rng2" }, trk, fillEl, tA, tB, h("div", { class: "tk" }, [1, 7, 14, 21, 30].filter((n) => n <= DMAX).map((n) => h("span", { style: `left:${(n / DMAX) * 100}%` }, n))));
  const setLo = (v) => { lo = v; if (lo === 0) hi = 0; else { if (hi < lo) hi = lo; if (hi - lo > SPAN) hi = lo + SPAN; } };
  const setHi = (v) => { hi = v; if (hi === 0) lo = 0; else { if (lo === 0 || lo > hi) lo = hi; if (hi - lo > SPAN) lo = hi - SPAN; } };
  function drawDays() {
    dsel = lo === 0 ? [0] : Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
    const pa = (lo / DMAX) * 100 + "%", pb = (hi / DMAX) * 100 + "%";
    fillEl.style.left = pa; fillEl.style.width = `calc(${pb} - ${pa})`; tA.style.left = pa; tB.style.left = pb; tA.textContent = lo || ""; tB.textContent = hi !== lo ? hi : ""; tB.style.display = hi === lo ? "none" : "";
    dLab.textContent = lo === 0 ? "單程" : lo === hi ? `${lo} 天` : `${lo}–${hi} 天`;
  }
  let grab = null, anchor = 0;
  const valAt = (e) => { const r = bar.getBoundingClientRect(); return Math.max(0, Math.min(DMAX, Math.round(((e.clientX - r.left) / r.width) * DMAX))); };
  const move = (e) => { const v = valAt(e); if (grab === "new") { if (v >= anchor) { lo = anchor; setHi(Math.max(v, anchor)); if (lo !== anchor) { lo = anchor; hi = Math.min(v, anchor + SPAN); } } else { hi = anchor; lo = Math.max(v, anchor - SPAN, 1); } } else if (grab === "a") setLo(v); else setHi(v); drawDays(); count(); };
  bar.addEventListener("pointerdown", (e) => { e.preventDefault(); bar.setPointerCapture(e.pointerId); const v = valAt(e);
    if (lo === hi) { grab = "new"; anchor = Math.abs(v - lo) <= 1 ? lo : v; if (anchor === 0) { lo = hi = 0; } else { lo = hi = anchor; } }
    else grab = Math.abs(v - lo) <= Math.abs(v - hi) ? "a" : "b";
    if (grab !== "new") move(e); else { drawDays(); count(); } });
  bar.addEventListener("pointermove", (e) => { if (grab) move(e); });
  const end = () => { grab = null; }; bar.addEventListener("pointerup", end); bar.addEventListener("pointercancel", end);
  const key = (which) => (e) => { const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!d) return; e.preventDefault(); which === "a" ? setLo(Math.max(0, Math.min(DMAX, lo + d))) : setHi(Math.max(0, Math.min(DMAX, hi + d))); drawDays(); count(); };
  tA.addEventListener("keydown", key("a")); tB.addEventListener("keydown", key("b"));
  const dBox = h("div", { style: "display:flex;align-items:center;gap:14px" }, bar, dLab);
  drawDays();
  const email = inp(cur.emails.to.join(", "), { placeholder: "you@example.com", inputmode: "email" });
  // airlines: any / only these / exclude these
  let als = [...(c.airlines || [])];
  const alBox = h("div", { class: "chips", style: "margin-top:8px" });
  const alMode = seg([["any", "不限"], ["only", "只搭這些"], ["exclude", "排除這些"]], c.airline_mode || "any", false, () => drawAl());
  function drawAl() { const on = alMode.get() !== "any"; alBox.style.display = on ? "" : "none"; if (on) alBox.replaceChildren(...mt.airlines.map(([code, nm]) => h("span", { class: "chip" + (als.includes(code) ? " pri" : ""), onclick: () => { als = als.includes(code) ? als.filter((x) => x !== code) : [...als, code]; drawAl(); } }, `${nm} ${code}`))); }
  drawAl();
  const maxH = inp(c.max_hours, { type: "number", min: 2, max: 72, placeholder: "選填，例如 20" });
  const time = seg([["any", "不限"], ["morning", "上午"], ["afternoon", "下午"]], c.time || "any"), stops = seg([[0, "直飛"], [1, "最多 1 次"], [2, "不限"]], c.stops ?? 1);
  const cabin = seg([["ECONOMY", "經濟"], ["PREMIUM_ECONOMY", "豪經"], ["BUSINESS", "商務"], ["FIRST", "頭等"]], c.cabin || "ECONOMY");
  const wd = seg(["一", "二", "三", "四", "五", "六", "日"].map((t, i) => [i, t]), c.weekdays?.length ? c.weekdays : [0, 1, 2, 3, 4, 5, 6], true);
  const adults = inp(c.adults || 1, { type: "number", min: 1, max: 6 }), from = inp(c.date_from, { type: "date" }), to = inp(c.date_to, { type: "date" });
  const target = inp(c.target, { type: "number", min: 0, placeholder: "選填，低於就通知" }), cap = inp(c.cap, { type: "number", min: 0, placeholder: "選填，高於不通知" }), name = inp(cur.name, { maxlength: 40, placeholder: "選填，預設用目的地命名" });
  const cc = inp(cur.emails.cc.join(", "), { placeholder: "選填" }), bcc = inp(cur.emails.bcc.join(", "), { placeholder: "選填" });
  const z = inp(c.rules?.z || 2, { type: "number", min: 1, max: 4, step: 0.5 }), pct = inp(c.rules?.pct || 20, { type: "number", min: 5, max: 50 }), ren = inp(c.rules?.renotify || 3, { type: "number", min: 1, max: 20 });
  const layout = seg([["standard", "標準"], ["compact", "精簡"], ["table", "表格"]], ml.layout), sort = seg([["price", "價格"], ["change", "降幅"], ["date", "日期"], ["country", "國家"]], ml.sort_by);
  const subject = inp(ml.subject, { maxlength: 120 }), maxItems = inp(ml.max_items, { type: "number", min: 1, max: 50 }), sender = inp(ml.sender_name, { maxlength: 30 });
  const order = [...ml.fields, ...Object.keys(mt.fields).filter((f) => !ml.fields.includes(f))];
  const fields = h("div", { class: "chips" }, order.map((f) => h("span", { class: "chip" + (ml.fields.includes(f) ? " pri" : ""), "data-v": f, onclick: (e) => e.currentTarget.classList.toggle("pri") }, mt.fields[f])));
  const split = (v) => v.split(/[\s,，、;]+/).filter(Boolean);
  const read = () => ({ name: edit && name.value.trim() === cur.name && sel.join() !== (c.destinations || []).join() ? "" : name.value.trim(), emails: { to: split(email.value), cc: split(cc.value), bcc: split(bcc.value) },
    config: { dests: sel, origins: origins.get(), open_jaw: jaw.get() === "1", days: dsel, time: time.get(), stops: stops.get(), cabin: cabin.get(), weekdays: wd.get().map(Number),
      airline_mode: alMode.get(), airlines: als, max_hours: maxH.value, adults: adults.value, date_from: from.value, date_to: to.value, target: target.value, cap: cap.value, rules: { z: z.value, pct: pct.value, renotify: ren.value } },
    mail: { sender_name: sender.value, subject: subject.value, sort_by: sort.get(), max_items: maxItems.value, layout: layout.get(), fields: [...fields.querySelectorAll(".pri")].map((x) => x.dataset.v) } });
  function count() { const b = read().config, d = b.dests.length, o = b.origins.length; let n = 0; for (const p of b.days) { const m = String(p).match(/^(\d+)\s*[-–~]\s*(\d+)$/); n += m ? Math.max(0, +m[2] - +m[1] + 1) : 1; }
    const rt = b.days.filter((x) => String(x) !== "0").length ? 1 : 0, ow = b.days.some((x) => String(x) === "0") ? 1 : 0, k = d * ((b.open_jaw ? o * o : o) * (n - ow) * rt + o * ow);
    counter.textContent = `航線組合 ${k}／${mt.limits.keys}`; counter.style.color = k > mt.limits.keys ? "#b71c1c" : ""; }
  const fail = (e) => { errBox.replaceChildren(h("div", { class: "note", style: "background:var(--err-bg);color:var(--err-text)" }, e.message)); errBox.scrollIntoView({ block: "nearest" }); };
  const act = async (fn, okText) => { try { await fn(); closePanel(); toast(okText); await refresh(); } catch (e) { fail(e); } };
  const save = h("button", { class: "btn pri", onclick: async () => { save.disabled = true; try {
    if (edit) { await api(`/api/modules/${id}`, { method: "PUT", id, body: read() }); closePanel(); toast("已儲存。"); }
    else { const r = await api("/api/modules", { method: "POST", body: read() }); store.add(r.id, r.token); closePanel(); toast(r.mailed ? "已建立。請到信箱點確認信，確認後開始監控。" : "已建立，但確認信寄送失敗。請稍後按「重寄確認信」。", !r.mailed); }
    await refresh(); } catch (e) { fail(e); } finally { save.disabled = false; } } }, edit ? "儲存設定" : "建立監控");
  let sure = false;
  $panel.replaceChildren(
    
    h("div", { class: "ph" }, h("b", {}, edit ? "編輯設定" : "新增監控"), h("button", { class: "btn ico", onclick: closePanel, "aria-label": "關閉" }, "✕")),
    h("div", { class: "pb" },
      h("div", { class: "fld" }, h("label", {}, "想去哪裡"), picked, h("div", { class: "grid2" }, h("div", { style: "position:relative" }, dests, menu), country), cityBox,
        h("div", { class: "tags" }, h("span", { class: "muted", style: "font-size:12px;align-self:center" }, "快速帶入"), Object.entries(mt.templates).map(([t, l]) => h("span", { class: "chip", onclick: () => { sel = [...l]; drawPicked(); drawCities(); count(); } }, t))),
        h("div", { class: "hint" }, "可選多個城市。打地區名稱也找得到，例如北海道、九州、關西。清單沒有的機場，直接輸入 3 碼代碼。")),
      h("div", { class: "fld" }, h("label", {}, "從哪裡出發"), origins, h("div", { style: "display:grid;grid-template-columns:1fr 150px;gap:8px;align-items:center;margin-top:8px" }, h("span", { class: "hint", style: "margin:0" }, "不同機場進出（台北去、高雄回）"), jaw)),
      h("div", { class: "fld" }, h("label", {}, "去幾天"), dBox, h("div", { class: "hint" }, `點一下選天數；按住往旁邊拖就是範圍（例如 5–7 天），最多 ${mt.limits.days} 種。最左邊是單程。`)),
      h("div", { class: "fld" }, h("label", {}, "航空公司"), alMode, alBox),
      h("div", { class: "fld" }, h("label", {}, "通知寄到"), email, h("div", { class: "hint" }, edit ? "新增的 Email 會收到確認信，點確認後才會收到通知。" : "建立後會寄一封確認信，點確認才開始監控。")),
      h("details", { class: "fold" }, h("summary", {}, "進階條件"), row("時段", time), row("轉機", stops), row("艙等", cabin), row("星期", wd), row("飛行上限", maxH), row("大人", adults), row("最早出發", from), row("最晚出發", to), row("目標價", target), row("價格上限", cap), row("名稱", name),
        h("div", { class: "hint" }, "時段只套用在去程起飛時間。飛行上限是單趟含轉機的總時數。")),
      h("details", { class: "fold" }, h("summary", {}, "通知規則"), row("歷史低點", z), h("div", { class: "hint" }, "低於這個出發日歷史平均幾個標準差就通知。"), row("便宜日", pct), h("div", { class: "hint" }, "價格落在全年最便宜的前幾 %，且創近 30 天新低就通知。"), row("再次通知", ren), h("div", { class: "hint" }, "通知過的出發日，要再降幾 % 才會再通知。")),
      h("details", { class: "fold" }, h("summary", {}, "信件內容"), row("版面", layout), row("排序", sort), row("主旨", subject), h("div", { class: "hint" }, "可用變數：{count} 筆數、{top_country} 最低價國家、{top_price} 最低價、{module} 名稱、{date} 日期"), row("每封筆數", maxItems), row("寄件名稱", sender), row("副本", cc), row("密件副本", bcc),
        h("div", { style: "margin-top:10px;font-size:12.5px;font-weight:600;color:var(--text-muted)" }, "顯示欄位"), h("div", { style: "margin-top:8px" }, fields),
        h("div", { style: "margin-top:12px" }, h("button", { class: "btn", onclick: async () => { try { const b = read(); const r = await api("/api/preview", { method: "POST", body: { name: b.name, mail: b.mail } }); preview(r); } catch (e) { fail(e); } } }, "預覽信件"))),
      edit ? h("div", { class: "fld" }, h("label", {}, "管理這個監控"), h("div", { style: "display:flex;flex-wrap:wrap;gap:8px" },
        cur.status !== "pending" ? h("button", { class: "btn", onclick: () => act(() => api(`/api/modules/${id}/status`, { method: "POST", id, body: { status: cur.status === "active" ? "paused" : "active" } }), cur.status === "active" ? "已暫停。" : "已恢復監控。") }, cur.status === "active" ? "暫停監控" : "恢復監控") : null,
        h("button", { class: "btn", onclick: async () => { try { await api(`/api/modules/${id}/testmail`, { method: "POST", id }); toast("測試信已寄出。"); } catch (e) { fail(e); } } }, "寄測試信"),
        h("button", { class: "btn danger", onclick: (e) => { if (!sure) { sure = true; e.currentTarget.textContent = "再按一次確認刪除"; return; } act(async () => { await api(`/api/modules/${id}`, { method: "DELETE", id }); store.remove(id); }, "已刪除。"); } }, "刪除監控"))) : null,
      errBox),
    h("div", { class: "pf" }, counter, h("span", { class: "sp" }), h("button", { class: "btn", onclick: closePanel }, "取消"), save));
  document.body.classList.add("open"); count();
}
function preview(r) {
  const box = h("div", { class: "modal on" }), shut = () => box.remove();
  box.append(h("div", { class: "ph" }, h("b", {}, "主旨：" + r.subject), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")), h("iframe", { sandbox: "", srcdoc: r.html, title: "信件預覽" }));
  document.body.append(box);
}

// ---------- confirmation pages ----------
function actionPage(title, text, btn, run, done) {
  document.querySelector(".bar").style.display = "none";
  const box = h("div", { class: "card center rise" }, h("h1", {}, title), h("p", {}, text));
  const b = h("button", { class: "btn pri", onclick: async () => { b.disabled = true; try { const r = await run(); box.replaceChildren(h("h1", {}, done(r)), h("p", {}, ""), h("a", { class: "btn", href: "/" }, "回到機票監控")); } catch (e) { b.disabled = false; toast(e.message, true); } } }, btn);
  box.append(b); $app.replaceChildren(box);
}
function claimDialog() {
  const box = h("div", { class: "modal on", style: "max-width:392px;height:max-content;inset:0" }), shut = () => { box.remove(); bg.remove(); }, bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30", onclick: () => shut() });
  const email = h("input", { class: "in", placeholder: "you@example.com", inputmode: "email" });
  const go = h("button", { class: "btn pri", onclick: async () => { go.disabled = true; try { await api("/api/claim", { method: "POST", body: { email: email.value } }); shut(); toast("如果這個 Email 建立過監控，連結已寄到信箱。"); } catch (e) { go.disabled = false; toast(e.message, true); } } }, "寄送連結");
  box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, "找回監控"), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")),
    h("div", { style: "padding:16px" }, h("div", { class: "hint", style: "text-transform:none;color:var(--text-muted);margin-bottom:10px" }, "監控是記在建立時的瀏覽器裡。換裝置或換瀏覽器時，輸入當初填的 Email，我們會寄一個連結讓你在這裡開啟。"), email,
      h("div", { style: "display:flex;justify-content:flex-end;gap:8px;margin-top:14px" }, h("button", { class: "btn", onclick: shut }, "取消"), go)));
  document.body.append(bg, box); email.focus();
}
async function refresh() { await load(); home(); }
async function start() {
  const u = new URL(location.href), q = u.searchParams, hm = location.hash.match(/^#m=([0-9a-f]{16})\.([0-9a-f]{64})$/);
  if (hm) { store.add(hm[1], hm[2]); history.replaceState({}, "", "/"); toast("已取得這個監控的管理權。"); }
  if (u.pathname === "/confirm") return actionPage("確認 EMAIL", "按下按鈕後，就會開始監控機票並寄通知到你的信箱。", "確認並開始監控", () => api("/api/confirm", { method: "POST", body: { t: q.get("t") } }), (r) => `已確認，「${r.name || "監控"}」開始監控。`);
  if (u.pathname === "/quick") { const del = q.get("a") === "delete"; return actionPage(del ? "刪除監控" : "暫停監控", del ? "刪除後不會再收到通知，而且無法復原。" : "暫停後不會再收到通知，之後可以在網站恢復。", del ? "確認刪除" : "確認暫停",
    () => api("/api/quick", { method: "POST", body: { id: q.get("id"), a: q.get("a"), s: q.get("s") } }), () => (del ? "監控已刪除。" : "監控已暫停。")); }
  const hc = location.hash.match(/^#c=([0-9a-f]{48})$/);
  if (hc) { history.replaceState({}, "", "/"); try { const r = await api("/api/claim/use", { method: "POST", body: { t: hc[1] } }); for (const m of r.mods) store.add(m.id, m.token); toast(r.mods.length ? `已開啟 ${r.mods.length} 個監控。` : "這個 Email 沒有監控。"); } catch (e) { toast(e.message, true); } }
  document.getElementById("claim").addEventListener("click", claimDialog);
  document.getElementById("add").addEventListener("click", () => openPanel());
  document.getElementById("mask").addEventListener("click", closePanel);
  addEventListener("keydown", (e) => { if (e.key === "Escape") closePanel(); });
  $app.replaceChildren(h("div", { class: "muted", style: "padding:24px;text-align:center" }, "LOADING"));
  try { await refresh(); } catch (e) { $app.replaceChildren(h("div", { class: "empty" }, h("b", {}, "載入失敗"), e.message)); }
}
start();

// ---------- new version notice ----------
(() => {
  let mine = null; const btn = document.getElementById("upd"); if (!btn) return;
  btn.onclick = () => location.reload();
  const check = async () => { try { const r = await fetch("/version.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return; const v = (await r.json()).v; if (mine === null) mine = v; else if (v !== mine) btn.hidden = false; } catch {} };
  check(); setInterval(check, 60000); document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();
