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
  const rank = new Map([...top].map((d, i) => [d, i + 1]));
  return { rank, months, lo: ps[0], hi: ps.at(-1), q20: q(.2), q40: q(.4), q60: q(.6), q80: q(.8), q10: q(.1), top }; }
const mName = (m) => `${m.getFullYear() !== new Date().getFullYear() && m.getMonth() === 0 ? m.getFullYear() + " 年 " : ""}${m.getMonth() + 1} 月`;

const col = (S, p) => p <= S.q20 ? "#1a9c48" : p <= S.q40 ? "#8fd0a5" : p <= S.q60 ? "#dfe3ea" : p <= S.q80 ? "#f3c6c1" : "#e08a83";
const heat = (S, pick, cell) => [h("div", { class: "heat" }, S.months.map((M) => h("div", {}, h("div", { class: "m" }, mName(M.m)), h("div", { class: "g" }, Array.from({ length: M.lead }, () => h("span")), M.days.map((x) => { if (x.p == null) return h("i"); const top = S.rank.get(x.s), c = cell(x, top);
  return h("i", { "data-p": x.p, class: c.cls || "", style: `background:${c.bg || col(S, x.p)}`, title: `${x.s}　${money(x.p)}`, onclick: (e) => pick(x, e.currentTarget) }, c.txt || ""); }))))),
  h("div", { class: "legend" }, "低", ...["#1a9c48", "#8fd0a5", "#dfe3ea", "#f3c6c1", "#e08a83"].map((c) => h("i", { style: `background:${c}` })), "高")];
const V = {
  dot: { name: "現在　白點", desc: "目前的做法：最便宜的 5 天在格子中間加白點。", draw: (S, pick) => heat(S, pick, (x, top) => ({ cls: top ? "top" : "" })) },
  num: { name: "1　名次數字", desc: "最便宜的 5 天直接寫 1–5 名，一眼知道哪天最便宜、哪天第二。", draw: (S, pick) => heat(S, pick, (x, top) => ({ cls: top ? "n" : "", txt: top || "", bg: top ? "#0b6b36" : null })) },
  deep: { name: "2　加深顏色", desc: "不加任何記號，最便宜的 5 天用更深的墨綠，其餘照色階。最乾淨。", draw: (S, pick) => heat(S, pick, (x, top) => ({ bg: top ? "#07552a" : null })) },
  ring: { name: "3　外框", desc: "最便宜的 5 天加一圈深色外框並略為放大，像被圈起來。", draw: (S, pick) => heat(S, pick, (x, top) => ({ cls: top ? "ring" : "" })) },
  star: { name: "4　星號", desc: "最便宜的 5 天格內放白色星號，比圓點更有「推薦」的意思。", draw: (S, pick) => heat(S, pick, (x, top) => ({ cls: top ? "n" : "", txt: top ? "★" : "" })) },
  one: { name: "5　只標第一名", desc: "只有全年最低那一天標記（皇冠色塊＋數字 1），其餘不標，畫面最單純。", draw: (S, pick) => heat(S, pick, (x, top) => ({ cls: top === 1 ? "n gold" : "", txt: top === 1 ? "1" : "" })) },
};

const routes = await load(); let ri = 0, vk = new URLSearchParams(location.search).get("v") || "num";
$("route").append(...routes.map((r, i) => h("option", { value: i }, r.name))); $("route").onchange = (e) => { ri = +e.target.value; draw(); };
function draw() { const R = routes[ri], S = prep(R), out = h("div", { class: "pick" }, "點選日期可查看行程與票價");
  $("tabs").replaceChildren(...Object.entries(V).map(([k, v]) => h("button", { class: k === vk ? "on" : "", onclick: () => { vk = k; history.replaceState(0, "", "?v=" + k); draw(); } }, v.name)));
  const pick = (x, el) => { $("box").querySelectorAll(".pk").forEach((e) => e.classList.remove("pk")); el.classList.add("pk"); out.textContent = `${label(x.s, R.days)}　${money(x.p)}`; };
  const box = h("div", { class: "box", id: "box" }, h("h4", {}, "價格日曆"), h("div", { class: "desc" }, V[vk].desc), ...V[vk].draw(S, pick), out); $("box").replaceWith(box); }
draw();
