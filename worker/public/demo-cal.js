const $ = (id) => document.getElementById(id), money = (n) => "NT$" + Math.round(n).toLocaleString("en-US");
const h = (t, a = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a)) k === "class" ? (e.className = v) : k.startsWith("on") ? e.addEventListener(k.slice(2), v) : e.setAttribute(k, v); e.append(...c.flat().filter((x) => x != null)); return e; };
const WD = ["日", "一", "二", "三", "四", "五", "六"], iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const label = (s, days) => { const a = new Date(s + "T00:00"), f = (d) => `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}（${WD[d.getDay()]}）`; return days ? `${f(a)} → ${f(new Date(+a + days * 864e5))}` : f(a); };

function sample() { const by = {}, t = new Date(); for (let i = 1; i < 330; i++) { const d = new Date(+t + i * 864e5), season = 4000 * Math.sin(i / 52) + (d.getDay() === 5 || d.getDay() === 6 ? 1800 : 0); by[iso(d)] = Math.round(11000 + season + Math.random() * 2500 + (i < 12 ? 6000 : 0)); } return [{ name: "示範資料 TPE ⇄ NRT・5 天", days: 5, by }]; }
async function load() { try { const j = await (await fetch("/api/mine")).json(); const L = (j.routes || []).filter((r) => (r.spark || []).filter((p) => p != null).length > 20).map((r) => ({ name: `${r.place}　${r.spec.o} ⇄ ${r.spec.d}・${r.spec.days || "單程"}${r.spec.days ? " 天" : ""}`, days: r.spec.days, by: Object.fromEntries(r.spark_d.map((d, i) => [d, r.spark[i]]).filter(([, p]) => p != null)) })); if (L.length) return L; } catch {} return sample(); }

function prep(R) { const ds = Object.keys(R.by).sort(), ps = ds.map((d) => R.by[d]).sort((a, b) => a - b), q = (k) => ps[Math.min(ps.length - 1, Math.floor(k * ps.length))];
  const months = []; const a = new Date(ds[0] + "T00:00"), z = new Date(ds.at(-1) + "T00:00");
  for (let m = new Date(a.getFullYear(), a.getMonth(), 1); m <= z; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) { const n = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate(), days = []; for (let d = 1; d <= n; d++) { const s = iso(new Date(m.getFullYear(), m.getMonth(), d)); days.push({ s, d, p: R.by[s] ?? null }); } months.push({ m, days, lead: (m.getDay() + 6) % 7 }); }
  const top = new Set(ds.slice().sort((x, y) => R.by[x] - R.by[y] || x.localeCompare(y)).slice(0, 5));
  return { months, lo: ps[0], hi: ps.at(-1), q20: q(.2), q40: q(.4), q60: q(.6), q80: q(.8), q10: q(.1), top }; }
const mName = (m) => `${m.getFullYear() !== new Date().getFullYear() && m.getMonth() === 0 ? m.getFullYear() + " 年 " : ""}${m.getMonth() + 1} 月`;

const V = {
  A: { name: "A　分級色塊", desc: "維持現在的版面。顏色改依「排名」分五級（每級各占 20% 的日期），不再被少數高價日拉歪；白點只標最便宜的 5 天。",
    draw(S, pick) { const col = (p) => p <= S.q20 ? "#1a9c48" : p <= S.q40 ? "#8fd0a5" : p <= S.q60 ? "#dfe3ea" : p <= S.q80 ? "#f3c6c1" : "#e08a83";
      return [h("div", { class: "heat" }, S.months.map((M) => h("div", {}, h("div", { class: "m" }, mName(M.m)), h("div", { class: "g" }, Array.from({ length: M.lead }, () => h("span")), M.days.map((x) => x.p == null ? h("i") : h("i", { "data-p": x.p, class: S.top.has(x.s) ? "top" : "", style: `background:${col(x.p)}`, title: `${x.s}　${money(x.p)}`, onclick: (e) => pick(x, e.currentTarget) })))))),
        h("div", { class: "legend" }, "低", ...["#1a9c48", "#8fd0a5", "#dfe3ea", "#f3c6c1", "#e08a83"].map((c) => h("i", { style: `background:${c}` })), "高　　白點：最便宜的 5 天")]; } },
  B: { name: "B　只標低價", desc: "不用紅色。一般日期一律淺灰，只有最便宜的 20% 上綠色、最便宜的 5 天深綠，一眼只看到該買的日子。",
    draw(S, pick) { const col = (x) => S.top.has(x.s) ? "#12813a" : x.p <= S.q10 ? "#1a9c48" : x.p <= S.q20 ? "#8fd0a5" : "#dfe3ea";
      return [h("div", { class: "heat" }, S.months.map((M) => h("div", {}, h("div", { class: "m" }, mName(M.m)), h("div", { class: "g" }, Array.from({ length: M.lead }, () => h("span")), M.days.map((x) => x.p == null ? h("i") : h("i", { "data-p": x.p, style: `background:${col(x)}`, title: `${x.s}　${money(x.p)}`, onclick: (e) => pick(x, e.currentTarget) })))))),
        h("div", { class: "legend" }, h("i", { style: "background:#12813a" }), "最便宜 5 天", h("i", { style: "background:#1a9c48;margin-left:10px" }), "最低 10%", h("i", { style: "background:#8fd0a5;margin-left:10px" }), "最低 20%", h("i", { style: "background:#dfe3ea;margin-left:10px" }), "一般")]; } },
  C: { name: "C　月曆含價格", desc: "像訂票網站的月曆：每格直接寫日期與票價（千元），最低 20% 綠底、全年最低深綠。資訊最完整，版面較高。",
    draw(S, pick) { return [h("div", { class: "num" }, S.months.map((M) => h("div", {}, h("div", { class: "m" }, mName(M.m)), h("div", { class: "g" }, ["一", "二", "三", "四", "五", "六", "日"].map((w) => h("div", { class: "wd" }, w)), Array.from({ length: M.lead }, () => h("span")),
        M.days.map((x) => x.p == null ? h("div", { class: "c none" }, x.d) : h("div", { class: "c" + (x.p === S.lo ? " best" : x.p <= S.q20 ? " low" : ""), "data-p": x.p, onclick: (e) => pick(x, e.currentTarget) }, x.d, h("b", {}, (x.p / 1000).toFixed(1) + "k")))))))]; } },
  D: { name: "D　每月一列", desc: "每個月一列長條，條越矮越便宜，右側直接列出該月最低價與日期。適合比較「哪個月便宜」。",
    draw(S, pick) { const best = Math.min(...S.months.map((M) => Math.min(...M.days.filter((x) => x.p != null).map((x) => x.p), Infinity)));
      return [h("div", { class: "rows" }, S.months.map((M) => { const ok = M.days.filter((x) => x.p != null), mn = ok.length ? ok.reduce((a, b) => (b.p < a.p ? b : a)) : null;
        return h("div", { class: "r" + (mn && mn.p === best ? " bestm" : "") }, h("div", { class: "mm" }, mName(M.m)),
          h("div", { class: "s" }, M.days.map((x) => x.p == null ? h("i", { class: "none" }) : h("i", { class: x.p === S.lo ? "best" : x.p <= S.q20 ? "low" : "", "data-p": x.p, style: `height:${10 + 90 * (x.p - S.lo) / (S.hi - S.lo || 1)}%`, title: `${x.s}　${money(x.p)}`, onclick: (e) => pick(x, e.currentTarget) }))),
          h("div", { class: "mn" }, mn ? [h("b", {}, money(mn.p)), h("small", {}, label(mn.s, 0))] : h("small", {}, "尚無報價"))); })),
        h("div", { class: "legend" }, h("i", { style: "background:#1a9c48" }), "全年最低", h("i", { style: "background:#7cc795;margin-left:10px" }), "最低 20%", h("i", { style: "background:#cfd5dd;margin-left:10px" }), "一般")]; } },
};

const routes = await load(); let ri = 0, vk = new URLSearchParams(location.search).get("v") || "A";
$("route").append(...routes.map((r, i) => h("option", { value: i }, r.name))); $("route").onchange = (e) => { ri = +e.target.value; draw(); };
function draw() { const R = routes[ri], S = prep(R), out = h("div", { class: "pick" }, "點選日期可查看行程與票價");
  $("tabs").replaceChildren(...Object.entries(V).map(([k, v]) => h("button", { class: k === vk ? "on" : "", onclick: () => { vk = k; history.replaceState(0, "", "?v=" + k); draw(); } }, v.name)));
  const pick = (x, el) => { $("box").querySelectorAll(".pk").forEach((e) => e.classList.remove("pk")); el.classList.add("pk"); out.textContent = `${label(x.s, R.days)}　${money(x.p)}`; };
  const box = h("div", { class: "box", id: "box" }, h("h4", {}, "價格日曆"), h("div", { class: "desc" }, V[vk].desc), ...V[vk].draw(S, pick), out); $("box").replaceWith(box); }
draw();
