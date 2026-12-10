// Flight Watch front end. All user-supplied text goes through textContent (never innerHTML).
const $app = document.getElementById("app"), $nav = document.getElementById("nav");
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : document.createTextNode(kid));
  return e;
};
const money = (n) => (n == null ? "—" : "NT$" + Math.round(n).toLocaleString("en-US"));
const md = (d) => (d ? `${d.slice(5, 7)}/${d.slice(8, 10)}` : "—");
const store = {
  all() { try { return JSON.parse(localStorage.getItem("fw_modules") || "[]"); } catch { return []; } },
  save(l) { try { localStorage.setItem("fw_modules", JSON.stringify(l)); } catch {} },
  add(id, token) { const l = this.all().filter((m) => m.id !== id); l.unshift({ id, token }); this.save(l); },
  remove(id) { this.save(this.all().filter((m) => m.id !== id)); },
  token(id) { return this.all().find((m) => m.id === id)?.token; },
};
async function api(path, { method = "GET", body, id } = {}) {
  const headers = {};
  if (body) headers["content-type"] = "application/json";
  const tok = id && store.token(id);
  if (tok) headers.authorization = "Bearer " + tok;
  const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "連線失敗"), { status: r.status });
  return j;
}
const go = (path) => { history.pushState({}, "", path); route(); };
const link = (path, attrs, ...kids) => h("a", { href: path, ...attrs, onclick: (e) => { e.preventDefault(); go(path); } }, ...kids);
const routeText = (s) => (s.days ? (s.r && s.r !== s.o ? `${s.o}→${s.d}→${s.r}` : `${s.o}⇄${s.d}`) : `${s.o}→${s.d}`);
const statusTag = (s) => h("span", { class: "tag " + (s === "active" ? "ok" : "warn") }, { active: "監控中", paused: "已暫停", pending: "待確認 Email" }[s] || s);
let META;
const meta = async () => (META ||= await api("/api/meta"));

function nav(on) {
  $nav.replaceChildren(link("/", { class: on === "mine" ? "on" : "" }, "個人看板"), link("/board", { class: on === "board" ? "on" : "" }, "團隊看板"),
    h("span", { class: "sp" }), link("/new", { class: "btn pri" }, "新增模組"));
}

async function viewMine() {
  nav("mine");
  const list = store.all();
  $app.replaceChildren(h("h1", {}, "個人看板"));
  if (!list.length) return $app.append(h("div", { class: "empty" }, "還沒有模組。按右上角「新增模組」開始監控機票，或從團隊看板複製一個。"));
  const grid = h("div", { class: "grid" });
  $app.append(grid);
  for (const { id } of list) {
    const card = link("/?m=" + id, { class: "card" }, h("div", { class: "s" }, "載入中…"));
    grid.append(card);
    api(`/api/modules/${id}/data`, { id }).then((d) => {
      const lows = d.keys.map((k) => k.low).filter((v) => v != null);
      card.replaceChildren(h("div", { class: "t" }, d.module.name, statusTag(d.module.status)), h("div", { class: "s" }, d.module.config.dests.join("、")),
        h("div", { class: "p" }, lows.length ? money(Math.min(...lows)) + " 起" : "尚無價格"), h("div", { class: "s" }, `${d.keys.length} 條航線`));
    }).catch((e) => card.replaceChildren(h("div", { class: "t" }, "無法載入"), h("div", { class: "s" }, e.status === 404 ? "這個模組已被刪除" : e.message),
      e.status === 404 ? h("button", { class: "btn", onclick: (ev) => { ev.preventDefault(); ev.stopPropagation(); store.remove(id); route(); } }, "從看板移除") : null));
  }
}

async function viewBoard() {
  nav("board");
  $app.replaceChildren(h("h1", {}, "團隊看板"));
  const { modules } = await api("/api/board");
  if (!modules.length) return $app.append(h("div", { class: "empty" }, "目前沒有公開的模組。"));
  $app.append(h("div", { class: "grid" }, modules.map((m) => link("/?m=" + m.id, { class: "card" }, h("div", { class: "t" }, m.name),
    h("div", { class: "s" }, `${m.origins.join("／")} 出發 → ${m.dests.join("、")}`), h("div", { class: "p" }, m.low != null ? money(m.low) + " 起" : "尚無價格")))));
}

function chart(curve, alerts) {
  const W = 1000, H = 260, L = 64, R = 12, T = 12, B = 28, NS = "http://www.w3.org/2000/svg";
  const s = (tag, a, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart", preserveAspectRatio: "none" });
  if (curve.length < 2) return h("div", { class: "empty" }, "價格資料還不夠畫出走勢。");
  const t = (d) => Date.parse(d), x0 = t(curve[0].dep), x1 = t(curve.at(-1).dep);
  const ps = curve.map((c) => c.price), lo = Math.min(...ps), hi = Math.max(...ps), pad = (hi - lo) * 0.1 || 1;
  const X = (d) => L + ((t(d) - x0) / (x1 - x0)) * (W - L - R), Y = (p) => T + (1 - (p - lo + pad) / (hi - lo + 2 * pad)) * (H - T - B);
  for (let i = 0; i <= 3; i++) { const p = lo + ((hi - lo) * i) / 3; svg.append(s("line", { x1: L, x2: W - R, y1: Y(p), y2: Y(p), stroke: "#eef0f3" }), s("text", { x: L - 6, y: Y(p) + 4, "text-anchor": "end" }, Math.round(p).toLocaleString("en-US"))); }
  for (let i = 0; i <= 5; i++) { const c = curve[Math.round(((curve.length - 1) * i) / 5)]; svg.append(s("text", { x: X(c.dep), y: H - 8, "text-anchor": "middle" }, md(c.dep))); }
  svg.append(s("polyline", { points: curve.map((c) => `${X(c.dep).toFixed(1)},${Y(c.price).toFixed(1)}`).join(" "), fill: "none", stroke: "#2563eb", "stroke-width": 1.6, "vector-effect": "non-scaling-stroke" }));
  const min = curve.reduce((a, c) => (c.price < a.price ? c : a));
  svg.append(s("circle", { cx: X(min.dep), cy: Y(min.price), r: 4, fill: "#15803d" }));
  for (const a of alerts) if (t(a.dep) >= x0 && t(a.dep) <= x1) svg.append(s("circle", { cx: X(a.dep), cy: Y(Math.min(hi, Math.max(lo, a.price))), r: 3.5, fill: "#b45309" }));
  return svg;
}

async function viewModule(id) {
  nav("");
  $app.replaceChildren(h("div", { class: "empty" }, "載入中…"));
  const owner = !!store.token(id);
  let d;
  try { d = await api(`/api/modules/${id}/data`, { id }); } catch (e) { return $app.replaceChildren(h("div", { class: "msg err" }, e.message)); }
  const m = d.module, note = h("div", {}), detail = h("div", { class: "card" }, h("div", { class: "empty" }, "點一條航線看全年價格走勢。"));
  const act = async (fn, okText) => { try { await fn(); if (okText) note.replaceChildren(h("div", { class: "msg ok" }, okText)); else route(); } catch (e) { note.replaceChildren(h("div", { class: "msg err" }, e.message)); } };
  const rows = d.keys.sort((a, b) => (a.low ?? 1e12) - (b.low ?? 1e12)).map((k) => {
    const tr = h("tr", { class: "pick", onclick: async () => {
      [...tr.parentNode.children].forEach((x) => x.classList.remove("sel")); tr.classList.add("sel");
      const c = await api(`/api/modules/${id}/data?key=${encodeURIComponent(k.key)}`, { id });
      detail.replaceChildren(h("h2", {}, `${k.country}　${routeText(k.spec)}　${k.spec.days ? k.spec.days + " 天" : "單程"}`), chart(c.curve, c.alerts),
        h("div", { class: "s", style: "color:#6b7280;font-size:12px" }, "綠點：目前最低價　橘點：已通知過的出發日" + (k.split ? "　｜　這條航線查不到來回票，價格為去回程兩張單程票相加" : "")));
    } }, h("td", {}, k.country), h("td", {}, routeText(k.spec)), h("td", {}, k.spec.days ? k.spec.days + " 天" : "單程"), h("td", {}, h("b", {}, money(k.low))), h("td", {}, md(k.low_dep)), h("td", {}, k.seen ? md(k.seen) : "尚未查價"));
    return tr;
  });
  $app.replaceChildren(h("div", { class: "stack" },
    h("div", { class: "row" }, h("h1", { style: "margin:0" }, m.name, statusTag(m.status)), h("span", { class: "sp" }),
      owner ? [h("button", { class: "btn", onclick: () => go("/edit?m=" + id) }, "編輯"),
        m.status !== "pending" ? h("button", { class: "btn", onclick: () => act(() => api(`/api/modules/${id}/status`, { method: "POST", id, body: { status: m.status === "active" ? "paused" : "active" } })) }, m.status === "active" ? "暫停" : "恢復") : null,
        h("button", { class: "btn", onclick: () => act(() => api(`/api/modules/${id}/testmail`, { method: "POST", id }), "測試信已寄出。") }, "寄測試信")]
        : h("button", { class: "btn", onclick: () => { sessionStorage.setItem("fw_copy", JSON.stringify(m)); go("/new"); } }, "複製到我的看板")),
    note,
    m.status === "pending" ? h("div", { class: "msg" }, "請到信箱點確認信裡的按鈕，確認後才會開始查價。") : null,
    h("table", {}, h("thead", {}, h("tr", {}, ["國家", "航線", "天數", "目前最低", "出發日", "最後查價"].map((t) => h("th", {}, t)))), h("tbody", {}, rows)),
    detail,
    owner && d.alerts.length ? h("div", {}, h("h2", {}, "通知紀錄"), h("table", {}, h("thead", {}, h("tr", {}, ["通知時間", "航線", "出發日", "價格"].map((t) => h("th", {}, t)))),
      h("tbody", {}, d.alerts.map((a) => h("tr", {}, h("td", {}, md(a.sent_at.slice(0, 10))), h("td", {}, a.key.split("|")[0]), h("td", {}, md(a.dep)), h("td", {}, money(a.price))))))) : null));
}

async function viewEdit(id) {
  nav("");
  const mt = await meta();
  let cur = { name: "", emails: { to: [], cc: [], bcc: [] }, config: {}, mail: mt.default_mail, is_public: 0 };
  if (id) { try { cur = await api(`/api/modules/${id}`, { id }); } catch (e) { return $app.replaceChildren(h("div", { class: "msg err" }, e.message)); } }
  else { const c = sessionStorage.getItem("fw_copy"); if (c) { sessionStorage.removeItem("fw_copy"); const m = JSON.parse(c); cur.name = m.name; cur.config = m.config; } }
  const c = cur.config, ml = { ...mt.default_mail, ...cur.mail };
  const inp = (name, value, a = {}) => h("input", { type: "text", name, value: value ?? "", ...a });
  const sel = (name, value, opts) => h("select", { name }, opts.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)));
  const F = (label, el, hint) => h("div", { class: "f" }, h("label", {}, label), el, hint ? h("div", { class: "hint" }, hint) : null);
  const dests = inp("dests", (c.dests || []).join("、"), { placeholder: "例如：斯里蘭卡、烏茲別克、TAS", list: "countries" });
  const wd = ["一", "二", "三", "四", "五", "六", "日"].map((t, i) => h("label", {}, h("input", { type: "checkbox", name: "wd", value: i, checked: !c.weekdays?.length || c.weekdays.includes(i) }), "週" + t));
  const order = [...ml.fields, ...Object.keys(mt.fields).filter((f) => !ml.fields.includes(f))];
  const fields = order.map((f) => h("label", {}, h("input", { type: "checkbox", name: "field", value: f, checked: ml.fields.includes(f) }), mt.fields[f]));
  const msg = h("div", {}), prev = h("iframe", { class: "prev", sandbox: "", title: "信件預覽" }), prevSub = h("div", { class: "hint" });
  const form = h("form", { class: "stack", onsubmit: (e) => { e.preventDefault(); save(); } },
    h("datalist", { id: "countries" }, Object.keys(mt.countries).map((n) => h("option", { value: n }))),
    h("div", { class: "card" }, h("h2", {}, "基本設定"),
      F("模組名稱", inp("name", cur.name, { maxlength: 40, required: true, placeholder: "例如：明年暑假中亞" })),
      F("通知 Email", inp("to", cur.emails.to.join(", "), { required: true, placeholder: "you@example.com" }), "可填多個，用逗號分開。每個 Email 都要點確認信後才會收到通知。"),
      h("div", { class: "cols" }, F("副本", inp("cc", cur.emails.cc.join(", "))), F("密件副本", inp("bcc", cur.emails.bcc.join(", ")))),
      h("div", { class: "checks" }, h("label", {}, h("input", { type: "checkbox", name: "is_public", checked: !!cur.is_public }), "公開到團隊看板（別人看得到名稱、目的地和價格，看不到 Email）"))),
    h("div", { class: "card" }, h("h2", {}, "要監控的機票"),
      F("目的地", dests, "填國家名稱或 3 碼機場代碼，可填多個。填國家時會用該國的主要機場。"),
      h("div", { class: "row", style: "margin:-6px 0 14px" }, h("span", { class: "hint" }, "範本："), Object.entries(mt.templates).map(([n, l]) => h("button", { type: "button", class: "btn", onclick: () => { dests.value = l.join("、"); } }, n))),
      h("div", { class: "cols" },
        F("出發機場", inp("origins", (c.origins || ["TPE"]).join(", ")), "例如 TPE, KHH"),
        F("旅行天數", inp("days", (c.days || [7]).join(", ")), "可填多個（最多 3 種）或範圍 6-8；0 代表單程"),
        F("往後查幾天", h("input", { type: "number", name: "window", min: 14, max: 300, value: c.window || 300 }))),
      h("div", { class: "checks f" }, h("label", {}, h("input", { type: "checkbox", name: "open_jaw", checked: !!c.open_jaw }), "包含不同機場進出（例如台北去、高雄回）")),
      h("div", { class: "cols" },
        F("去程起飛時段", sel("time", c.time || "any", [["any", "不限"], ["morning", "上午 06–12 點"], ["afternoon", "下午 12–18 點"]])),
        F("轉機", sel("stops", c.stops ?? 1, [[0, "只要直飛"], [1, "最多轉 1 次"], [2, "不限"]])),
        F("艙等", sel("cabin", c.cabin || "ECONOMY", [["ECONOMY", "經濟艙"], ["PREMIUM_ECONOMY", "豪華經濟艙"], ["BUSINESS", "商務艙"], ["FIRST", "頭等艙"]])),
        F("大人", h("input", { type: "number", name: "adults", min: 1, max: 6, value: c.adults || 1 })),
        F("小孩", h("input", { type: "number", name: "children", min: 0, max: 4, value: c.children || 0 })),
        F("嬰兒", h("input", { type: "number", name: "infants", min: 0, max: 2, value: c.infants || 0 }))),
      F("只看星期幾出發", h("div", { class: "checks" }, wd)),
      h("div", { class: "cols" }, F("最早出發日", h("input", { type: "date", name: "date_from", value: c.date_from || "" }), "選填"), F("最晚出發日", h("input", { type: "date", name: "date_to", value: c.date_to || "" }), "選填"))),
    h("div", { class: "card" }, h("h2", {}, "通知條件"),
      h("div", { class: "cols" },
        F("目標價（NT$）", h("input", { type: "number", name: "target", min: 0, value: c.target || "" }), "選填。低於這個價格就通知"),
        F("價格上限（NT$）", h("input", { type: "number", name: "cap", min: 0, value: c.cap || "" }), "選填。高於這個價格不通知"),
        F("歷史低點：低於平均幾個標準差", h("input", { type: "number", name: "z", min: 1, max: 4, step: 0.5, value: c.rules?.z || 2 })),
        F("全年便宜日：最便宜的前幾 %", h("input", { type: "number", name: "pct", min: 5, max: 50, value: c.rules?.pct || 20 })),
        F("再次通知：要再降幾 %", h("input", { type: "number", name: "renotify", min: 1, max: 20, value: c.rules?.renotify || 3 })))),
    h("div", { class: "card" }, h("h2", {}, "信件內容"),
      h("div", { class: "cols" }, F("寄件人名稱", inp("sender_name", ml.sender_name, { maxlength: 30 })),
        F("排序", sel("sort_by", ml.sort_by, [["price", "價格低到高"], ["change", "降幅大到小"], ["date", "出發日期"], ["country", "國家"]])),
        F("每封最多幾筆", h("input", { type: "number", name: "max_items", min: 1, max: 50, value: ml.max_items })),
        F("版面", sel("layout", ml.layout, [["standard", "標準"], ["compact", "精簡"], ["table", "表格"]]))),
      F("主旨", inp("subject", ml.subject, { maxlength: 120 }), "可用變數：{count} 筆數、{top_country} 最低價國家、{top_price} 最低價、{module} 模組名稱、{date} 日期"),
      F("顯示欄位", h("div", { class: "checks" }, fields)),
      h("div", { class: "row" }, h("button", { type: "button", class: "btn", onclick: preview }, "預覽信件"), prevSub), prev),
    msg,
    h("div", { class: "row" }, h("button", { class: "btn pri" }, id ? "儲存" : "建立模組"), h("button", { type: "button", class: "btn", onclick: () => history.back() }, "取消"), h("span", { class: "sp" }),
      id ? h("button", { type: "button", class: "btn danger", onclick: del }, "刪除模組") : null));
  $app.replaceChildren(h("h1", {}, id ? "編輯模組" : "新增模組"), form);
  const v = (n) => form.elements[n].value.trim(), split = (s) => s.split(/[\s,，、;]+/).filter(Boolean);
  const read = () => ({
    name: v("name"), is_public: form.elements.is_public.checked,
    emails: { to: split(v("to")), cc: split(v("cc")), bcc: split(v("bcc")) },
    config: { dests: split(v("dests")), origins: split(v("origins")), days: split(v("days")), window: v("window"), open_jaw: form.elements.open_jaw.checked, time: v("time"), stops: v("stops"), cabin: v("cabin"),
      adults: v("adults"), children: v("children"), infants: v("infants"), weekdays: [...form.querySelectorAll("[name=wd]:checked")].map((x) => +x.value), date_from: v("date_from"), date_to: v("date_to"),
      target: v("target"), cap: v("cap"), rules: { z: v("z"), pct: v("pct"), renotify: v("renotify") } },
    mail: { sender_name: v("sender_name"), subject: v("subject"), sort_by: v("sort_by"), max_items: v("max_items"), layout: v("layout"), fields: [...form.querySelectorAll("[name=field]:checked")].map((x) => x.value) },
  });
  const err = (e) => msg.replaceChildren(h("div", { class: "msg err" }, e.message));
  async function preview() { try { const b = read(); const r = await api("/api/preview", { method: "POST", body: { name: b.name, mail: b.mail } }); prev.srcdoc = r.html; prevSub.textContent = "主旨：" + r.subject; } catch (e) { err(e); } }
  async function save() {
    try {
      if (id) { await api(`/api/modules/${id}`, { method: "PUT", id, body: read() }); go("/?m=" + id); }
      else { const r = await api("/api/modules", { method: "POST", body: read() }); store.add(r.id, r.token); go("/?m=" + r.id); }
    } catch (e) { err(e); }
  }
  async function del() { if (!form.dataset.sure) { form.dataset.sure = 1; return msg.replaceChildren(h("div", { class: "msg err" }, "再按一次「刪除模組」確認。刪除後無法復原。")); }
    try { await api(`/api/modules/${id}`, { method: "DELETE", id }); store.remove(id); go("/"); } catch (e) { err(e); } }
}

function viewAction(title, text, btn, run, done) {
  nav("");
  const box = h("div", { class: "card", style: "max-width:520px;margin:40px auto;text-align:center" }, h("h1", {}, title), h("p", {}, text),
    h("button", { class: "btn pri", onclick: async (e) => { e.target.disabled = true; try { const r = await run(); box.replaceChildren(h("h1", {}, done(r)), link("/", { class: "btn" }, "回到看板")); } catch (er) { box.append(h("div", { class: "msg err", style: "margin-top:14px" }, er.message)); } } }, btn));
  $app.replaceChildren(box);
}

function route() {
  const u = new URL(location.href), q = u.searchParams;
  const hm = location.hash.match(/^#m=([0-9a-f]{16})\.([0-9a-f]{64})$/);
  if (hm) { store.add(hm[1], hm[2]); history.replaceState({}, "", "/?m=" + hm[1]); return route(); }
  const run = (p) => p.catch((e) => $app.replaceChildren(h("div", { class: "msg err" }, e.message)));
  if (u.pathname === "/confirm") return viewAction("確認 Email", "按下按鈕後，這個模組就會開始監控機票並寄通知到你的信箱。", "確認並開始監控", () => api("/api/confirm", { method: "POST", body: { t: q.get("t") } }), (r) => `已確認，「${r.name || "模組"}」開始監控。`);
  if (u.pathname === "/quick") { const del = q.get("a") === "delete"; return viewAction(del ? "刪除模組" : "暫停模組", del ? "刪除後不會再收到通知，而且無法復原。" : "暫停後不會再收到通知，之後可以在網站恢復。", del ? "確認刪除" : "確認暫停",
    () => api("/api/quick", { method: "POST", body: { id: q.get("id"), a: q.get("a"), s: q.get("s") } }), () => (del ? "模組已刪除。" : "模組已暫停。")); }
  if (u.pathname === "/board") return run(viewBoard());
  if (u.pathname === "/new") return run(viewEdit(null));
  if (u.pathname === "/edit" && q.get("m")) return run(viewEdit(q.get("m")));
  if (q.get("m")) return run(viewModule(q.get("m")));
  return run(viewMine());
}
addEventListener("popstate", route);
route();
