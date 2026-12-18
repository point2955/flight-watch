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
const METRO = { CTS: "北海道", HKD: "北海道", AKJ: "北海道", FUK: "福岡", KKJ: "福岡", OKA: "沖繩", ISG: "沖繩", SHI: "沖繩", TPE: "台北", TSA: "台北", NRT: "東京", HND: "東京", KIX: "大阪", UKB: "大阪", ICN: "首爾", GMP: "首爾", BKK: "曼谷", DMK: "曼谷", LHR: "倫敦", LGW: "倫敦", IST: "伊斯坦堡", SAW: "伊斯坦堡" };
const metroOf = (c) => METRO[c] || c;
/** Merge the routes of one monitor that differ only by airports of the same city into one card (cheapest per date). */
function mergeRoutes(rs) {
  const parts = rs[0].key.split("|"), sp0 = rs[0].spec, ap = (f) => [...new Set(rs.map((r) => r.spec[f]).filter(Boolean))];
  const by = new Map();
  for (const r of rs) r.deps.forEach((d, i) => { const p = r.prices[i], cur = by.get(d); if (p != null && (!cur || p < cur.p)) by.set(d, { p, k: r.key }); });
  const deps = [...by.keys()].sort(), prices = deps.map((d) => by.get(d).p), best = rs.filter((r) => r.low != null).sort((a, b) => a.low - b.low)[0];
  const low = prices.length ? Math.min(...prices) : null;
  return { ...(best || rs[0]), key: "M:" + rs.map((r) => r.key).sort().join("+"), keys: rs.map((r) => r.key), group: rs, deps, prices, low, avg: prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : null,
    low_dep: low != null ? deps[prices.indexOf(low)] : null, place: METRO[sp0.d] ? rs[0].place.replace(/\S+$/, "") + METRO[sp0.d] : rs[0].place,
    spec: { ...sp0, o: ap("o").join("/"), d: ap("d").join("/"), r: sp0.r ? ap("r").join("/") : null, days: (best || rs[0]).spec.days, dayset: [...new Set(rs.map((r) => r.spec.days))].sort((a, b) => a - b) }, parts };
}
const daysText = (sp) => (sp.dayset?.length > 1 ? `${sp.dayset.join("・")} 天` : sp.days ? `${sp.days} 天` : "單程");
// which trip lengths each multi-length card shows (kept in this browser)
const DAYSEL = (() => { try { return new Map(Object.entries(JSON.parse(localStorage.getItem("fw_daysel") || "{}"))); } catch { return new Map(); } })();
const saveDaySel = () => { try { localStorage.setItem("fw_daysel", JSON.stringify(Object.fromEntries(DAYSEL))); } catch {} };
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
let TRIP_DAYS = 0;
/** Departure + return of a round trip (return = departure + trip length), shown as one range. */
function trip(dep, days = TRIP_DAYS, short = false) {
  if (!days) return `${mdw(dep)}出發（單程）`;
  const back = new Date(Date.parse(dep + "T00:00:00Z") + days * 864e5).toISOString().slice(0, 10), md = (x) => mdw(x).replace(/^\d{4}\//, "");
  return short ? `${md(dep)} → ${md(back)}` : `${mdw(dep)} → ${md(back)}`;
}
function countUp(el, to) { if (still || to == null) return (el.textContent = money(to)); const t0 = performance.now(), from = to * 0.85; const step = (t) => { const k = Math.min(1, (t - t0) / 700), e = 1 - Math.pow(1 - k, 3); el.textContent = money(from + (to - from) * e); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }
const diffOf = (r) => (r.low != null && r.avg ? ((r.low - r.avg) / r.avg) * 100 : null);
const diffEl = (r) => { const d = diffOf(r); return d == null ? h("span", { class: "muted" }, "-") : h("span", { class: d <= 0 ? "pos" : "neg" }, dropEl(-d, 1)); };

/** Single-select segmented control with a sliding highlight. */
function slide(el, onChange) {
  el.classList.add("slide"); const sl = h("span", { class: "sl" }); el.prepend(sl);
  const move = () => { const on = el.querySelector("button.on"); if (on) { sl.style.left = on.offsetLeft + "px"; sl.style.width = on.offsetWidth + "px"; } };
  el.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; el.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); move(); onChange?.(b.dataset.v); });
  requestAnimationFrame(move); new ResizeObserver(move).observe(el); return el;
}
/** On/off switch with its state written next to it. */
// a labelled on/off switch; the explanation sits behind a circled "!" (hover on desktop, tap on phones; a tap elsewhere closes it)
document.addEventListener("click", () => document.querySelectorAll(".itip.open").forEach((t) => t.classList.remove("open")));
const toggleSw = (title, sub, on, onChange) => {
  const st = h("span", { class: "sw-st" });
  const tip = sub ? h("span", { class: "itip", role: "button", tabindex: 0, "aria-label": `${title}說明`, onclick: (e) => { e.stopPropagation(); tip.classList.toggle("open"); },
    onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); tip.classList.toggle("open"); } } }, "!", h("span", { class: "itip-b", role: "tooltip" }, sub)) : null;
  const el = h("div", { class: "swr", role: "switch", tabindex: 0 }, h("span", { class: "sw-t" }, h("b", {}, title, tip)), h("span", { class: "sw-k" }, h("i"), st));
  const set = (v) => { on = v; el.classList.toggle("on", on); el.setAttribute("aria-checked", on); st.textContent = on ? "啟用" : "停用"; };
  el.onclick = () => { set(!on); onChange?.(); }; el.onkeydown = (e) => { if (e.target === el && (e.key === " " || e.key === "Enter")) { e.preventDefault(); el.click(); } };
  el.get = () => on; set(!!on); return el;
};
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
  svg.append(s("line", { x1: X(i), x2: X(i), y1: Y(lo), y2: Y(lo), stroke: "var(--pos)", "stroke-width": 7, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }));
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
// destination photos (Unsplash, free licence); clouds when the destination has none
// never ask for more pixels than the screen can show (a 2000px hero on a phone is ~4x the bytes and decode time)
const SCREEN_W = Math.ceil(Math.min(screen.width || innerWidth, innerWidth) * Math.min(devicePixelRatio || 1, 2) / 100) * 100;
const U = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${Math.min(w, Math.max(SCREEN_W, 400))}&q=70`;
const PHOTO = [[/HND|NRT|TYO/, "photo-1513407030348-c983a97b98d8"], [/PUS/, "photo-1638591751482-1a7d27fcea15"], [/AKJ/, "photo-1629725593792-727bbe2255b2"], [/CTS|SPK/, "photo-1645611539916-e9b328d3832c"], [/HKD/, "photo-1637410909576-39822b1f254e"],
  [/FUK/, "photo-1605088298038-2876387a80c1"], [/ICN|GMP|SEL/, "photo-1546874177-9e664107314e"], [/KIX|ITM|UKB|OSA/, "photo-1589452271712-64b8a66c7b71"],
  [/TAS|SKD|BHK/, "photo-1733586092622-1b3201e802a5"], [/CMB/, "photo-1566296314736-6eaac1ca0cb9"], [/NGO/, "photo-1747546314703-6c4fc20c5a37"], [/OKA/, "photo-1785733249951-4d7bc8fb8472"]];
const CLOUDS = "photo-1603437873662-dc1f44901825";
const photo = (sp, w) => U((PHOTO.find(([re]) => re.test(sp.d)) || [0, CLOUDS])[1], w);
const PLANE = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>';
const planeIcon = (cls = "") => { const i = h("i", { class: "pl-ic " + cls }); i.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor"><g transform="translate(0 0.5) rotate(90 12 12)">${PLANE}</g></svg>`; return i; };
const offPct = (r) => (r.low != null && r.avg ? Math.round(((r.avg - r.low) / r.avg) * 100) : null);
// a thin arrow plus the percentage: down-right when cheaper than usual, up-right when dearer
const ARR = (up) => `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${up ? "M4 12l8-8M6 4h6v6" : "M4 4l8 8M12 6v6H6"}"/></svg>`;
const dropEl = (n, digits = 0) => { const i = h("i", { class: "dic" }); i.innerHTML = ARR(n < 0); return h("span", { class: "drop" }, i, `${Math.abs(n).toFixed(digits)}%`); };
const ticketLine = (sp) => h("div", { class: "tkt mono" }, h("span", {}, String(sp.o).split("/")[0]), h("i", { class: "dots" }), planeIcon("sm"), h("i", { class: "dots" }), h("span", {}, String(sp.d).split("/")[0]), h("em", {}, daysText(sp)));

function routeTile(r, best, onPick) {
  const ph = h("div", { class: "ph" }, h("img", { src: photo(r.spec, 700), alt: "", loading: "lazy", decoding: "async", draggable: "false" }));
  const head = [ph, h("div", { class: "c-pl" }, h("b", {}, r.place), best ? h("i", { class: "bestb" }, "最划算") : null), ticketLine(r.spec)];
  if (r.low == null) return h("div", { class: "g-col wait" }, ...head, h("div", { class: "c-in" }, h("div", { class: "c-pr muted" }, "查價中"),
    h("div", { class: "g-bars" }, Array.from({ length: 12 }, (_, k) => h("div", { class: "g-b" }, h("i", { class: "wait", style: `height:${24 + ((k * 37) % 40)}%` }))))));
  const mon = []; r.prices.forEach((p, k) => { const d = D(r.deps[k]), key = d.getFullYear() * 12 + d.getMonth(), l = mon.at(-1); if (l && l.key === key) { if (p < l.p) { l.p = p; l.dep = r.deps[k]; } } else mon.push({ key, p, dep: r.deps[k], m: d.getMonth() + 1 }); });
  // always show the next 12 months; a month without fares is a faint stub, so gaps are visible rather than hidden
  { const now = new Date(Date.now() + 8 * 3600e3), have = new Map(mon.map((x) => [x.key, x])), all = [];
    for (let i = 0; i < 12; i++) { const y = now.getUTCFullYear(), m0 = now.getUTCMonth() + i, key = y * 12 + m0; all.push(have.get(key) || { key, p: null, m: (m0 % 12) + 1 }); }
    mon.splice(0, mon.length, ...all); }
  const got = mon.filter((x) => x.p != null), lo = r.low, hi = Math.max(...got.map((x) => x.p)), H = (v) => 16 + ((v - lo) / (hi - lo || 1)) * 84, n = offPct(r);
  const col = h("div", { class: "g-col pick", tabindex: 0, role: "button", onkeydown: (e) => { if (e.key === "Enter") col.click(); }, onclick: () => { const was = col.classList.contains("sel"); col.parentNode.querySelectorAll(".g-col").forEach((x) => { x.classList.toggle("sel", x === col && !was); x.setAttribute("aria-expanded", x === col && !was); }); onPick(was ? null : r); } },
    ...head, h("div", { class: "c-in" }, (() => { const v = h("div", { class: "c-pr" }); countUp(v, lo); return v; })(), h("div", { class: "c-dt" }, trip(r.low_dep, r.spec.days, true)),
      h("div", { class: "g-bars" }, mon.map((x) => h("div", { class: "g-b" }, x.p == null ? h("i", { class: "none", title: `${x.m} 月目前沒有符合條件的報價` }) : h("i", { class: x.p === lo ? "min" : "", style: `height:${H(x.p)}%`, title: `${x.m} 月最低　${money(x.p)}　${trip(x.dep, r.spec.days, true)}` }), h("em", {}, x.m)))),
      h("div", { class: "c-off" }, h("span", { class: "off" + (n < 0 ? " up" : "") }, "較全年平均 ", dropEl(n)), h("small", {}, `平均 ${money(r.avg)}`))));
  return col;
}

// ---------- hero ----------
const FLAP = "0123456789";
function flap(el, text, delay) {
  const chars = [...text]; el.replaceChildren(...chars.map(() => h("span", { class: "fl" }, " ")));
  if (still) { chars.forEach((c, i) => (el.children[i].textContent = c)); return el; }
  chars.forEach((c, i) => { let n = 0; const steps = /\d/.test(c) ? 6 + ((i * 7) % 9) : 0; setTimeout(function step() { el.children[i].textContent = n++ < steps ? FLAP[(Math.random() * FLAP.length) | 0] : c; if (n <= steps) setTimeout(step, 45); }, delay + i * 25); });
  return el;
}
function heroBody(items) {
  if (!DATA.signedIn) return document.getElementById("heroBody").replaceChildren(
    h("div", { class: "hgrid solo" }, h("div", {}, h("div", { class: "mono eyebrow rise" }, "boarding soon / skuma flights"),
      h("h1", { class: "rise" }, "下一趟旅行，", h("br"), "從", h("em", {}, "等待"), "開始"),
      h("div", { class: "sub rise" }, "寫下目的地，其餘的交給我們。", h("br"), "低點出現的那天，信會先到。"),
      h("div", { class: "hbtns rise" }, (() => { const g = h("div", { class: "gsi-hero" }); renderGoogle(g, "continue_with"); return g; })(), h("a", { class: "s", href: "#deals" }, "看看本日促銷")))),
    h("div", { class: "stats rise" }, h("div", {}, h("b", {}, "365"), h("span", { class: "mono" }, "天，每一天都看")), h("div", {}, h("b", {}, "4"), h("span", { class: "mono" }, "次，每天查價")),
      h("div", {}, h("b", {}, "30+"), h("span", { class: "mono" }, "家航空，促銷每日彙整")), h("div", {}, h("b", {}, "0"), h("span", { class: "mono" }, "元，完全免費"))));
  const priced = items.filter((x) => x.r.low != null).map((x) => x.r), best = [...priced].sort((a, b) => a.low - b.low)[0], deep = [...priced].sort((a, b) => offPct(b) - offPct(a))[0];
  const short = (r) => r.place.split(" ").pop();
  document.getElementById("heroBody").replaceChildren(
    h("div", { class: "hgrid" },
      h("div", {}, h("div", { class: "mono eyebrow rise" }, `boarding soon / ${String(items.length).padStart(3, "0")} routes`),
        h("h1", { class: "rise" }, "下一趟旅行，", h("br"), "從", h("em", {}, "等待"), "開始"),
        h("div", { class: "sub rise" }, "寫下目的地，其餘的交給我們。", h("br"), "低點出現的那天，信會先到。"),
        h("div", { class: "hbtns rise" }, h("button", { class: "p", onclick: () => openPanel() }, "寫下下一個目的地"), h("a", { class: "s", href: "#routes" }, "看看正在等的航線"))),
      priced.length ? h("div", { class: "board rise" }, h("div", { class: "btop mono" }, h("span", {}, "DEPARTURES・低價看板"), h("span", { class: "live" }, "LIVE")),
        h("div", { class: "bh mono" }, h("span", {}, "目的地"), h("span", {}, "出發"), h("span", {}, "票價"), h("span", {}, "狀態")),
        [...priced].sort((a, b) => offPct(b) - offPct(a)).slice(0, 6).map((r, i) => h("div", { class: "br" }, h("span", {}, short(r)), flap(h("span", { class: "mono" }), md(r.low_dep), 300 + i * 120),
          flap(h("span", { class: "mono" }), money(r.low), 400 + i * 120), h("span", { class: "st" + (offPct(r) >= 20 ? " hot" : "") }, offPct(r) >= 20 ? [h("span", { class: "lw" }, "低點 "), dropEl(offPct(r))] : dropEl(offPct(r)))))) : h("div", {})),
    h("div", { class: "stats rise" }, h("div", {}, h("b", {}, items.length), h("span", { class: "mono" }, "條航線，正在等待")),
      best ? h("div", {}, h("b", {}, money(best.low)), h("span", { class: "mono" }, `此刻最溫柔的價格・${short(best)}`)) : null,
      deep ? h("div", {}, h("b", {}, dropEl(offPct(deep))), h("span", { class: "mono" }, `比平時更低，最多・${short(deep)}`)) : null,
      h("div", {}, h("b", {}, "365"), h("span", { class: "mono" }, "天，每一天都看"))));
}
function siteChrome() {
  const fp = document.getElementById("fpath");
  if (fp && !fp.firstChild) fp.innerHTML = `<svg viewBox="0 0 1200 260" preserveAspectRatio="none"><path id="fpl" d="M-40 230 C 280 40, 760 20, 1240 120" fill="none" stroke="currentColor" stroke-opacity=".3" stroke-width="1.6" stroke-dasharray="3 10" stroke-linecap="round"/>
    <g><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" overflow="visible"><g transform="translate(0 0.5) rotate(90 12 12)">${PLANE}</g></svg>${still ? "" : '<animateMotion dur="14s" repeatCount="indefinite" rotate="auto"><mpath href="#fpl"/></animateMotion>'}</g></svg>`;
  const ck = document.getElementById("clock"); if (ck && !ck.dataset.on) { ck.dataset.on = 1; const t = () => (ck.textContent = new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 19) + "  TAIPEI"); t(); setInterval(t, 1000); }
  document.getElementById("hero").style.setProperty("--photo", `url(${U(CLOUDS, 2000)})`);
}
const STEPS = [["寫下目的地", "想去的城市、想待的天數，信箱可以晚點再填。"], ["交給時間", "每天四次，替你走完未來一年的每一天。"], ["收到那封信", "當價格落到低點，或出現罕見的錯價，信會先抵達。"]];
// ---------- wordmark: several animated treatments to compare (?wm shows a switcher) ----------
// each treatment goes by its standard motion-design name (中文＋English), so it can be asked for precisely
const WM = [["pass", "登機證＋翻牌", "Boarding Pass・Split Flap"], ["cloud", "雲中字", "Text Mask Pattern"], ["scroll", "巨字滑過", "Huge Text Scroll"], ["swap", "目的地切換", "Headline Swap"],
  ["now", "目前・靜態", "Static"],
  ["flap", "翻牌", "Split Flap"], ["slot", "拉霸", "Slot Text"], ["type", "打字機", "Typewriter"], ["led", "LED 看板", "LED Text"], ["split", "上下裂開", "Split Halves"],
  ["hit", "逐字敲擊", "Letter Sequence"], ["stamp", "印章", "Text Stamp"],
  ["marquee", "跑馬燈", "Marquee"], ["ribbon", "封鎖膠帶", "Tape Cross"],
  ["fill", "液體填滿", "Liquid Fill"], ["glitch", "故障切片", "Glitch Slices"], ["shadow", "長陰影", "Long Shadow"], ["mark", "螢光筆", "Highlight Text"], ["invert", "雙色反轉", "Split Invert"], ["echo", "殘影", "Text Echo"],
  ["plane", "遮罩揭露（自訂）", "Mask Reveal"], ["rise", "逐字浮起（自訂）", "Staggered Rise"]];
let wmStyle = (() => { const q = new URLSearchParams(location.search).get("wm"); return WM.some(([k]) => k === q) ? q : "pass"; })();
const wmLine = () => h("div", { class: "w3 mono" }, h("span", {}, "熊便宜"), h("i", { class: "dots" }), planeIcon("sm"), h("i", { class: "dots" }), h("span", {}, "SINCE 2026"));
const letters = (t, cls = "") => [...t].map((c, i) => h("span", { class: "ch " + cls, style: `--k:${i}` }, c === " " ? "\u00a0" : c));
function wordmark() {
  const k = wmStyle; let el;
  if (k === "flap") el = h("div", { class: "word wm-flap" }, h("div", { class: "wf mono" }, letters("SKUMA FLIGHTS")), wmLine());
  else if (k === "plane") { const pl = planeIcon("wp"); el = h("div", { class: "word wm-plane" }, h("div", { class: "wp-box" }, h("div", { class: "wp-ghost" }, h("span", { class: "w1" }, "SKUMA"), " ", h("span", { class: "w2" }, "FLIGHTS")), h("div", { class: "wp-ink" }, h("span", { class: "w1" }, "SKUMA"), " ", h("span", { class: "w1" }, "FLIGHTS")), h("i", { class: "wp-trail" }), pl), wmLine()); }
  else if (k === "fill") el = h("div", { class: "word wm-fill" }, h("span", { class: "wfl" }, "SKUMA"), h("span", { class: "wfl d" }, "FLIGHTS"), wmLine());
  else if (k === "marquee") { const run = () => h("div", { class: "wq-run" }, h("span", { class: "w1" }, "SKUMA"), planeIcon("wq"), h("span", { class: "w2" }, "FLIGHTS"), planeIcon("wq"), h("span", { class: "wq-tc" }, "熊便宜"), planeIcon("wq"));
    el = h("div", { class: "word wm-marquee" }, h("div", { class: "wq" }, h("div", { class: "wq-track" }, run(), run())), wmLine()); }
  else if (k === "rise") el = h("div", { class: "word wm-rise" }, h("div", { class: "wr" }, h("span", { class: "wr-l" }, letters("SKUMA")), h("span", { class: "wr-l o" }, letters("FLIGHTS"))), wmLine());
  else if (k === "type") el = h("div", { class: "word wm-type" }, h("div", { class: "wt mono" }, h("span", { class: "wt-t" }), h("i", { class: "wt-c" })), wmLine());
  else if (k === "glitch") el = h("div", { class: "word wm-glitch" }, h("div", { class: "wg", "data-t": "SKUMA FLIGHTS" }, "SKUMA FLIGHTS"), wmLine());
  else if (k === "led") { const run = () => h("span", { class: "wl-run" }, "SKUMA FLIGHTS ✈ 熊便宜 ✈ 低點出現的那天，信會先到 ✈ ");
    el = h("div", { class: "word wm-led" }, h("div", { class: "wl" }, h("div", { class: "wl-track mono" }, run(), run())), wmLine()); }
  else if (k === "ribbon") { const tape = (cls, t) => h("div", { class: "wb " + cls }, h("div", { class: "wb-track mono" }, ...Array.from({ length: 8 }, () => h("span", {}, t, planeIcon("wbp")))));
    el = h("div", { class: "word wm-ribbon" }, h("div", { class: "wb-box" }, tape("a", "SKUMA FLIGHTS"), tape("b", "熊便宜・SINCE 2026")), wmLine()); }
  else if (k === "slot") { const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    el = h("div", { class: "word wm-slot" }, h("div", { class: "ws" }, [..."SKUMA FLIGHTS"].map((c, i) => c === " " ? h("span", { class: "ws-gap" }) :
      h("span", { class: "ws-c", style: `--k:${i}` }, h("span", { class: "ws-z" }, c), h("span", { class: "ws-s" }, ...Array.from({ length: 6 }, (_, j) => h("b", {}, AZ[(i * 7 + j * 5) % 26])), h("b", {}, c))))), wmLine()); }
  else if (k === "stamp") el = h("div", { class: "word wm-stamp" }, h("div", { class: "wsp" }, h("span", { class: "w1 sp1" }, "SKUMA"), h("span", { class: "w2 sp2" }, "FLIGHTS"), h("span", { class: "sp3" }, "熊便宜")), wmLine());
  else if (k === "split") el = h("div", { class: "word wm-split" }, h("div", { class: "wsl" }, h("div", { class: "wsl-in" }, "熊便宜・SINCE 2026"), h("div", { class: "wsl-t" }, "SKUMA FLIGHTS"), h("div", { class: "wsl-b" }, "SKUMA FLIGHTS")), wmLine());
  else if (k === "hit") el = h("div", { class: "word wm-hit" }, h("div", { class: "wh" }, letters("SKUMA FLIGHTS")), wmLine());
  else if (k === "shadow") el = h("div", { class: "word wm-shadow" }, h("div", { class: "wsh" }, "SKUMA FLIGHTS"), wmLine());
  else if (k === "mark") el = h("div", { class: "word wm-mark" }, h("div", { class: "wmk" }, h("span", {}, "SKUMA"), " ", h("span", { class: "hl" }, "FLIGHTS")), wmLine());
  else if (k === "invert") el = h("div", { class: "word wm-invert" }, h("div", { class: "wiv" }, h("div", { class: "wiv-a" }, "SKUMA FLIGHTS"), h("div", { class: "wiv-b" }, "SKUMA FLIGHTS")), wmLine());
  else if (k === "echo") el = h("div", { class: "word wm-echo" }, h("div", { class: "wec" }, ...[4, 3, 2, 1].map((n) => h("span", { class: "ec", style: `--n:${n}` }, "SKUMA FLIGHTS")), h("span", { class: "ec0" }, "SKUMA FLIGHTS")), wmLine());
  else if (k === "pass") el = boardingPass();
  else if (k === "cloud") el = h("div", { class: "word wm-cloud" }, h("div", { class: "wcl", style: `background-image:url(${U("photo-1543797414-a0c3ad076f7c", 2000)})` }, "SKUMA FLIGHTS"), wmLine());
  else if (k === "scroll") { const ph = (sp) => h("i", { class: "wsc-ph", style: `background-image:url(${photo(sp, 400)})` });
    const sps = destSpecs(), row = (cls, parts) => h("div", { class: "wsc-row " + cls }, h("div", { class: "wsc-track" }, ...[0, 1].map(() => h("div", { class: "wsc-run" }, parts()))));
    el = h("div", { class: "word wm-scroll" }, row("r1", () => ["SKUMA", ph(sps[0]), "FLIGHTS", ph(sps[1] || sps[0]), "SKUMA", ph(sps[2] || sps[0]), "FLIGHTS", ph(sps[3] || sps[0])]),
      row("r2", () => ["熊便宜", planeIcon("wsc"), "下一趟旅行，從等待開始", planeIcon("wsc"), "熊便宜", planeIcon("wsc"), "SEE YOU IN THE SKY", planeIcon("wsc")]), wmLine()); }
  else if (k === "swap") { const names = destNames(), w = h("span", { class: "wsw-w" }, ...names.map((n) => h("b", {}, n)), h("b", {}, names[0]));
    el = h("div", { class: "word wm-swap" }, h("div", { class: "wsw" }, h("span", {}, "飛往"), h("span", { class: "wsw-box" }, w), h("span", {}, "的那天，"), h("br"), h("span", {}, "比你想的還近。")), h("div", { class: "wsw-brand mono" }, "SKUMA FLIGHTS", planeIcon("sm"), "熊便宜"));
    w.style.setProperty("--n", names.length); }
  else el = h("div", { class: "word" }, h("span", { class: "w1" }, "SKUMA"), h("span", { class: "w2" }, "FLIGHTS"), wmLine());
  if (k === "pass") passFlap(el);
  if (k === "shadow") longShadow(el.querySelector(".wsh"));
  // animations start when the wordmark scrolls into view, and play again each time it comes back
  if (!still && "IntersectionObserver" in window) new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) { el.classList.remove("go"); void el.offsetWidth; el.classList.add("go"); if (k === "flap") flapWord(el); if (k === "type") typeWord(el); }
  }), { threshold: 0.4 }).observe(el); else { el.classList.add("go"); if (k === "type") el.querySelector(".wt-t").textContent = "SKUMA FLIGHTS"; }
  return el;
}
// destinations being watched, for the designed wordmarks (falls back to a few cities before data loads)
const destNames = () => { const n = [...new Set(Object.values(DATA.routes || {}).map((r) => r.place.split(" ").pop()))]; return (n.length >= 3 ? n : ["東京", "福岡", "釜山", "北海道", "首爾"]).slice(0, 6); };
const destSpecs = () => { const v = Object.values(DATA.routes || {}).map((r) => r.spec); return v.length ? v : [{ d: "NRT" }, { d: "FUK" }, { d: "PUS" }, { d: "CTS" }]; };
// 登機證 Boarding Pass: the name printed on a ticket; the destination rolls through every watched city (翻牌 Split Flap)
function boardingPass() {
  const cell = (k, v, cls = "") => h("div", { class: "bp-c " + cls }, h("small", { class: "mono" }, k), h("b", { class: "mono" }, v));
  const bars = h("div", { class: "bp-bar" }, ...Array.from({ length: 46 }, (_, i) => h("i", { style: `width:${[1, 2, 1, 3, 1, 2, 2, 1][i % 8]}px` })));
  return h("div", { class: "word wm-pass" }, h("div", { class: "bp" },
    h("div", { class: "bp-main" }, h("div", { class: "bp-top mono" }, h("span", {}, "BOARDING PASS・登機證"), h("span", {}, "SK 365")),
      h("div", { class: "bp-name" }, h("span", {}, "SKUMA"), h("span", { class: "acc" }, "FLIGHTS")),
      h("div", { class: "bp-route" }, h("div", {}, h("small", { class: "mono" }, "FROM"), h("b", {}, "TPE"), h("span", {}, "台北")), h("i", { class: "dots" }), planeIcon("bpp"), h("i", { class: "dots" }),
        h("div", { class: "to" }, h("small", { class: "mono" }, "TO"), h("b", { class: "bp-to mono" }), h("span", { class: "bp-toname" }))),
      h("div", { class: "bp-row" }, cell("PASSENGER", "熊便宜"), cell("DATE", "365 DAYS"), cell("GATE", "LOW"), cell("SEAT", "WINDOW"))),
    h("div", { class: "bp-stub" }, h("small", { class: "mono" }, "SINCE 2026"), h("div", { class: "bp-dest" }, h("small", { class: "mono" }, "DESTINATION"), h("b", { class: "bp-big mono bp-to" }), h("span", { class: "bp-toname" })), bars, h("small", { class: "mono" }, "SEE YOU IN THE SKY"))));
}
function passFlap(el) {
  const sp = Object.values(DATA.routes || {}).map((r) => [String(r.spec.d).split("/")[0], r.place.split(" ").pop()]), L = sp.length ? sp : [["NRT", "東京"], ["FUK", "福岡"], ["PUS", "釜山"]];
  const tos = [...el.querySelectorAll(".bp-to")], nms = [...el.querySelectorAll(".bp-toname")]; let i = 0; const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  let seen = false;
  const show = () => { if (!el.isConnected) { if (seen) return; return setTimeout(show, 200); } seen = true; const [code, name] = L[i++ % L.length]; nms.forEach((nm) => (nm.textContent = name));
    tos.forEach((to) => { to.replaceChildren(...[...code].map(() => h("span", { class: "fl" }, " ")));
      [...code].forEach((c, j) => { let n = 0; const steps = still ? 0 : 6 + j * 3; const t = setInterval(() => { to.children[j].textContent = n++ < steps ? AZ[(Math.random() * 26) | 0] : c; if (n > steps) clearInterval(t); }, 50); }); });
    setTimeout(show, 3200); };
  show();
}
// 長陰影 Long Shadow: a long stepped shadow whose angle turns slowly while on screen
function longShadow(t) {
  if (still) { t.style.textShadow = Array.from({ length: 24 }, (_, i) => `${i + 1}px ${i + 1}px 0 #c9d6e3`).join(","); return; }
  let a = Math.PI / 4; const tick = () => { if (!t.isConnected) return; a += 0.006;
    const dx = Math.cos(a), dy = Math.sin(a); t.style.textShadow = Array.from({ length: 28 }, (_, i) => `${((i + 1) * dx).toFixed(1)}px ${((i + 1) * dy).toFixed(1)}px 0 ${i < 2 ? "#9fbbd3" : "#d3dfeb"}`).join(","); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
function typeWord(el) {
  const t = el.querySelector(".wt-t"), full = "SKUMA FLIGHTS"; clearInterval(el._ty); t.textContent = ""; let i = 0;
  el._ty = setInterval(() => { t.textContent = full.slice(0, ++i); if (i >= full.length) clearInterval(el._ty); }, 110);
}
function flapWord(el) {
  const AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  el.querySelectorAll(".wf .ch").forEach((ch, i) => { const c = ch.dataset.c || (ch.dataset.c = ch.textContent); if (c === "\u00a0") return; let n = 0; const steps = 8 + i * 2;
    const t = setInterval(() => { ch.textContent = n++ < steps ? AZ[(Math.random() * 26) | 0] : c; if (n > steps) clearInterval(t); }, 55); });
}
if (new URLSearchParams(location.search).has("wm")) addEventListener("load", () => {
  const bar = h("div", { class: "wmbar" }, h("b", {}, "底部大字"), WM.map(([k, n, en]) => h("button", { title: en, class: k === wmStyle ? "on" : "", onclick: (e) => {
    wmStyle = k; history.replaceState(0, "", "?wm=" + k); bar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget));
    const old = document.querySelector(".word"); if (old) { const n = wordmark(); old.replaceWith(n); n.scrollIntoView({ block: "center", behavior: "smooth" }); } } }, n, h("small", {}, en))));
  document.body.append(bar); setTimeout(() => document.querySelector(".word")?.scrollIntoView({ block: "center" }), 600);
});
// thin line icons for the three steps: pen, clock, envelope
const STEP_IC = ['<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/></svg>'];
const siteFoot = () => [
  h("section", { class: "why", id: "about" }, h("div", { class: "why-img", style: `background-image:url(${U("photo-1543797414-a0c3ad076f7c", 1600)})` }),
    h("div", {}, h("div", { class: "kick mono" }, "ABOUT"), h("h2", {}, "不必每天盯著票價"),
      h("p", {}, "票價像天氣，每個小時都在變。促銷總在上午十點、中午十二點悄悄開賣，錯價則往往只停留幾個小時。我們把未來一年的每一天都看過一遍，記下它們的高低起伏，等到對的那一天，再輕輕提醒你。"),
      h("ul", {}, ["未來十二個月，每一個出發日", "去程與回程、機型與座位，一次看清楚", "疑似錯價，當場複查後立刻寄出"].map((t) => h("li", {}, t))))),
  h("section", { class: "how" }, h("h2", {}, planeIcon(), "三件事，交給我們"), h("div", { class: "steps" }, STEPS.map(([t, p], i) => {
    const ic = h("i", { class: "s-ic" }); ic.innerHTML = STEP_IC[i];
    return h("div", { class: "step" }, h("div", { class: "s-top mono" }, h("span", {}, `STEP ${String(i + 1).padStart(2, "0")}`), ic), h("h3", {}, t), h("p", {}, p), h("div", { class: "s-cut" }));
  }))),
  wordmark(),
  h("footer", { class: "foot mono" }, h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "fares from google flights・see you in the sky"))];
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
      s("circle", { cx: X(li), cy: Y(lo), r: 4, fill: "var(--pos)", stroke: "#fff", "stroke-width": 1.5 }));
    tag(X(li), Y(lo), `最低 ${money(lo)}`, "var(--pos)", false);
    const ax = Math.abs(X(li) - (W - R)) < 160 ? L + 2 : W - R - 2;
    svg.append(s("text", { x: ax, y: Y(avg) - 5, "text-anchor": ax < W / 2 ? "start" : "end", style: "paint-order:stroke;stroke:#fff;stroke-width:3px" }, `平均 ${money(avg)}`));
    holder.replaceChildren(svg);
  };
  requestAnimationFrame(draw); new ResizeObserver(() => { if (holder.firstChild && Math.abs(holder.clientWidth - holder.firstChild.viewBox.baseVal.width) > 4) draw(); }).observe(holder);
  return holder;
}
/** Full-year chart in real pixels: area, average and cheap-zone lines, alert markers, hover read-out. */
function bigChart(daily, onPick) {
  // one bar per departure week (its cheapest day); cheap weeks green, everything else grey
  const c = weekly(daily), dp = daily.map((x) => x.price), avg = dp.reduce((a, b) => a + b, 0) / dp.length, p20 = pctl(dp, 0.2);
  const ps = c.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps, avg), H = (v) => 10 + ((v - lo) / (hi - lo || 1)) * 90;
  const tip = h("div", { class: "tip" }), bars = h("div", { class: "bars big2" });
  c.forEach((x, i) => { const b = h("i", { class: "grow " + (x.price === lo ? "min cheap" : x.price <= p20 ? "cheap" : ""), style: `height:${H(x.price)}%;--i:${i}` });
    const show = () => { tip.textContent = `${trip(x.dep)}　${money(x.price)}`; tip.style.left = b.offsetLeft + b.offsetWidth / 2 + "px"; tip.style.top = b.offsetTop + "px"; tip.classList.add("on"); };
    b.addEventListener("mouseenter", show); b.addEventListener("click", () => { show(); onPick?.(x); }); b.addEventListener("mouseleave", () => tip.classList.remove("on"));
    if (x.price === lo && !bars.querySelector(".lowtag")) b.append(h("b", { class: "lowtag" }, `最低 ${money(lo)}`)); bars.append(b); });
  bars.append(h("div", { class: "avg", style: `bottom:${H(avg)}%` }, h("em", {}, `全年平均 ${money(avg)}`)), tip);
  const months = []; for (const x of c) { const d = D(x.dep), t = d.getMonth() === 0 ? `${d.getFullYear()}/1` : `${d.getMonth() + 1} 月`; if (months.at(-1) !== t) months.push(t); }
  return h("div", { class: "vbox" }, h("h4", {}, "各週最低票價", h("span", { class: "lg2" }, h("i", { style: "background:var(--pos)" }), "低價", h("i", { style: "background:var(--bar)" }), "一般")), bars, h("div", { class: "bars-x" }, months.map((t) => h("span", {}, t))));
}
/** Price calendar: each checked departure day as a coloured square, cheap = green; unchecked days stay grey. */
function calendar(c, onPick) {
  const ps = c.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps), by = Object.fromEntries(c.map((x) => [x.dep, x.price])), rowOf = Object.fromEntries(c.map((x) => [x.dep, x]));
  const sorted = [...ps].sort((a, b) => a - b), q = (k) => sorted[Math.min(sorted.length - 1, Math.floor(k * sorted.length))], q20 = q(.2), q40 = q(.4), q60 = q(.6), q80 = q(.8);
  const top5 = new Set([...c].sort((a, b) => a.price - b.price || a.dep.localeCompare(b.dep)).slice(0, 5).map((x) => x.dep));
  const col = (p) => p <= q20 ? "var(--pos)" : p <= q40 ? "var(--pos-l)" : p <= q60 ? "var(--bar)" : p <= q80 ? "var(--neg-ll)" : "var(--neg-l)";
  const box = h("div", { class: "vbox" }, h("h4", {}, "價格日曆", )), tip = h("div", { class: "tip" }), cal = h("div", { class: "cal" });
  const first = D(c[0].dep), last = D(c.at(-1).dep); let n = 0;
  for (let m = new Date(first.getFullYear(), first.getMonth(), 1); m <= last; m.setMonth(m.getMonth() + 1)) {
    const g = h("div", { class: "g" }), dim = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    for (let k = 0; k < (m.getDay() + 6) % 7; k++) g.append(h("span", {}));
    for (let d = 1; d <= dim; d++) { const iso = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`, p = by[iso];
      const cell = h("i", p != null ? { "data-p": p, class: top5.has(iso) ? "star" : "", style: `background:${col(p)}` } : { style: "background:var(--fill)" }, p != null && top5.has(iso) ? "★" : "");
      if (p != null) { cell.addEventListener("mouseenter", () => { tip.textContent = `${trip(iso)}　${money(p)}`; tip.style.left = cell.offsetLeft + 7 + "px"; tip.style.top = cell.offsetTop + "px"; tip.classList.add("on"); }); cell.addEventListener("mouseleave", () => tip.classList.remove("on")); cell.style.cursor = "pointer"; cell.addEventListener("click", () => { cal.querySelectorAll("i.pk").forEach((e) => e.classList.remove("pk")); cell.classList.add("pk"); onPick?.(rowOf[iso]); }); }
      g.append(cell); }
    cal.append(h("div", {}, h("div", { class: "m" }, `${m.getMonth() + 1} 月`), g));
  }
  box.append(cal, h("div", { class: "legend" }, "低", ...["var(--pos)", "var(--pos-l)", "var(--bar)", "var(--neg-ll)", "var(--neg-l)"].map((x) => h("i", { style: `background:${x}` })), "高", h("span", { style: "margin-left:10px" }, "★ 最便宜的 5 天　淺灰：尚無報價")), tip);
  return box;
}
/** The fare of one departure day: who flies it, when, and a link to book it. */
const gfUrl = (sp, dep) => { const back = sp.days ? new Date(Date.parse(dep + "T00:00:00Z") + sp.days * 864e5).toISOString().slice(0, 10) : null;
  return "https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=" + encodeURIComponent(`Flights from ${sp.o} to ${sp.d} on ${dep}` + (back && (!sp.r || sp.r === sp.o) ? ` through ${back}` : sp.days ? "" : " one way") + (+sp.stops === 0 ? " nonstop" : "")); };
function ticket(r, x, isLow) {
  const sp = x.spec || r.spec, back = sp.days ? new Date(Date.parse(x.dep + "T00:00:00Z") + sp.days * 864e5).toISOString().slice(0, 10) : null;
  let a = null; try { a = x.info ? JSON.parse(x.info) : null; } catch {}
  const q = `Flights from ${sp.o} to ${sp.d} on ${x.dep}` + (back && (!sp.r || sp.r === sp.o) ? ` through ${back}` : sp.days ? "" : " one way");
  const url = "https://www.google.com/travel/flights?hl=zh-TW&curr=TWD&q=" + encodeURIComponent(q);
  const row = (k, v) => h("div", { class: "tk-r" }, h("span", {}, k), h("b", {}, v));
  return h("div", { class: "ticket" }, h("div", { class: "tk-h" }, h("span", { class: "chip " + (isLow ? "ok" : "") }, isLow ? "全年最低" : "所選日期"), h("div", { class: "tk-p" }, money(x.price))),
    row("去程", mdw(x.dep) + (a?.t ? `　${a.t} 起飛` : "")), back ? row("回程", mdw(back)) : null,
    r.group ? row("機場", routeText(sp)) : null, row("航空公司", carrierText(a) || "待下次查價更新"), a?.l?.[0]?.f ? row("航班", a.l.map((g) => `${g.c} ${g.f}`).join("、")) : null, a?.l?.[0]?.ac ? row("機型", a.l[0].ac) : null, bagText(a) ? row("託運行李", bagText(a)) : null, a ? row("轉機", a.s ? `${a.s} 次` : "直飛") : null, a?.m ? row("飛行時間", `${Math.floor(a.m / 60)} 小時 ${a.m % 60} 分`) : null,
    h("a", { class: "btn pri", href: url, target: "_blank", rel: "noopener", style: "margin-top:12px;width:100%;justify-content:center;text-decoration:none" }, "前往 GOOGLE FLIGHTS 訂票"));
}
/** Buy-or-wait box and Google's usual-price scale, from the route summary. */
/** Buy-or-wait verdict, with Google's usual-price scale underneath when available. */
function verdict(r) {
  const lo = r.low, avg = r.avg, p20 = pctl(r.prices, 0.2), off = ((avg - lo) / avg) * 100;
  const level = r.typ_lo && r.typ_hi ? (lo < r.typ_lo ? ["低於行情", "pos"] : lo > r.typ_hi ? ["高於行情", "neg"] : ["行情價", ""]) : null, good = level ? level[1] === "pos" : off >= 15;
  const kv = (k, v, cls = "", sub) => h("div", { class: "bk" }, h("span", {}, k), h("b", { class: cls }, v), sub ? h("small", {}, sub) : null);
  const box = h("div", { class: "buy" + (good ? "" : " wait") }, h("div", { class: "bl" }, h("div", { class: "v" }, good ? "低於行情・建議購入" : level ? "接近行情・建議觀望" : "未達低點・建議觀望"),
    (() => { const v = h("div", { class: "p" }); countUp(v, lo); return v; })(), h("div", { class: "pd" }, ...(r.spec.days ? ["最低價行程　", h("span", { class: "nw" }, trip(r.low_dep, r.spec.days)), h("span", { class: "nw" }, `（${r.spec.days}\u00a0天）`)] : ["最低價出發日　", h("span", { class: "nw" }, mdw(r.low_dep))]))),
    h("div", { class: "bks" }, kv("較全年平均", dropEl(off, 1), off >= 0 ? "pos" : ""), kv("全年平均", money(avg)), kv("全年最高", money(Math.max(...r.prices.filter((x) => x != null)))), kv("低價門檻", money(p20), "", "最低 20% 出發日")));
  // a scale bar (low / market / high) used to sit here; it repeated the comparison with the yearly average above
  return box;
}
// Free checked baggage, economy, Asia routes. [cheapest fare, regular fare]. Checked 2026-12-14 against airline pages and fare guides; fares change.
// [lowest fare, higher fares] for economy; "" = not included.
const BAGS = {
  CI: ["1 件 23 kg", "2 件 23 kg"], BR: ["1 件 23 kg", "2 件 23 kg"], JX: ["1 件 23 kg", "2 件 23 kg"], CX: ["1 件 23 kg", "2 件 23 kg"],
  JL: ["2 件 23 kg", "2 件 23 kg"], NH: ["2 件 23 kg", "2 件 23 kg"], KE: ["1 件 23 kg", "1 件 23 kg"], OZ: ["1 件 23 kg", "1 件 23 kg"],
  IT: ["", "需加購"], MM: ["", "需加購"], GK: ["", "需加購 20 kg"], TR: ["", "需加購 20 kg"], AK: ["", "需加購"], D7: ["", "需加購"],
  "5J": ["", "需加購 20 kg"], UO: ["", "需加購 20 kg"],
};
const AL_CODE = { "China Airlines": "CI", "EVA Air": "BR", "STARLUX Airlines": "JX", "STARLUX": "JX", "Tigerair Taiwan": "IT", "Cathay Pacific": "CX", "Peach": "MM", "Peach Aviation": "MM", "Jetstar Japan": "GK", "ZIPAIR": "ZG", "ZIPAIR Tokyo": "ZG",
  "Japan Airlines": "JL", "ANA": "NH", "All Nippon Airways": "NH", "Korean Air": "KE", "Asiana": "OZ", "Asiana Airlines": "OZ", "Scoot": "TR", "AirAsia": "AK", "AirAsia X": "D7", "Cebu Pacific": "5J", "HK Express": "UO",
  "Hong Kong Airlines": "HX", "Jeju Air": "7C", "T'way Air": "TW", "Jin Air": "LJ", "Air Busan": "BX", "Thai Airways": "TG", "Thai Airways International": "TG", "VietJet Air": "VJ", "Vietjet": "VJ", "Vietnam Airlines": "VN", "Singapore Airlines": "SQ", "Malaysia Airlines": "MH", "Philippine Airlines": "PR" };
const LCC = new Set(["IT", "MM", "GK", "ZG", "IJ", "TR", "3K", "JQ", "AK", "D7", "FD", "XJ", "Z2", "QZ", "5J", "DD", "SL", "UO", "HB", "7C", "TW", "LJ", "BX", "ZE", "RS", "VJ", "VZ", "9C"]);
const alCode = (a) => a?.l?.[0]?.c || AL_CODE[a?.n] || null;
const bagText = (a) => { const c = alCode(a); if (!c) return null; const b = BAGS[c];
  if (!b) return LCC.has(c) ? "最低票價通常不含託運" : "經濟艙通常含 1–2 件 23 kg";
  if (!b[0]) return `不含託運，${b[1].replace("需加購", "可加購")}`; return b[0] === b[1] ? `含 ${b[0]}` : `最低票價含 ${b[0]}，較高票價含 ${b[1]}`; };
const AP_NAME = { TPE: "桃園國際機場", TSA: "松山機場", KHH: "高雄國際機場", RMQ: "台中國際機場" }, CITYNAME = {};
const apName = (c) => AP_NAME[c] || (CITYNAME[c] ? CITYNAME[c].replace(/（.*）/, "") : c);
/** Legroom as reported ("31 inches", "79 cm") → centimetres. */
const legCm = (t) => { const n = parseFloat(t); return !n ? t : /cm|公分/i.test(t) || n > 45 ? `${Math.round(n)} cm` : `${Math.round(n * 2.54)} cm`; };
/** One outbound itinerary, leg by leg, with the cabin details Google reports. */
// economy seat layout by airline and aircraft; [pattern, layout], first match wins, then the aircraft family
const SEAT_AL = {
  JX: [[/A321/, "3-3"], [/A330/, "2-4-2"], [/A350/, "3-3-3"]],
  BR: [[/A321/, "3-3"], [/A330/, "2-4-2"], [/787/, "3-3-3"], [/777/, "3-4-3"]],
  CI: [[/737|A321/, "3-3"], [/A330/, "2-4-2"], [/A350|787/, "3-3-3"], [/777/, "3-4-3"]],
  CX: [[/A32/, "3-3"], [/A330/, "2-4-2"], [/A350/, "3-3-3"], [/777/, "3-4-3"]],
  JL: [[/737|A32/, "3-3"], [/767/, "2-3-2"], [/787/, "2-4-2"], [/A350-1000/, "3-3-3"], [/A350/, "3-3-3"], [/777/, "3-3-3"]],
  NH: [[/737|A32/, "3-3"], [/767/, "2-3-2"], [/787-8/, "2-4-2"], [/787/, "3-3-3"], [/777/, "3-3-3"]],
  KE: [[/737|A32/, "3-3"], [/A330/, "2-4-2"], [/787/, "3-3-3"], [/777/, "3-3-3"]],
  OZ: [[/A32/, "3-3"], [/A330/, "2-4-2"], [/A350/, "3-3-3"], [/777/, "3-3-3"]],
};
const SEAT_FAM = [[/A220|E1[79]\d|E-?Jet|Embraer/, "2-2"], [/ATR|Dash|Q400/, "2-2"], [/A31\d|A32\d|737/, "3-3"], [/757/, "3-3"], [/767/, "2-3-2"], [/A330|A340/, "2-4-2"], [/A350|787/, "3-3-3"], [/777|A380/, "3-4-3"], [/747/, "3-4-3"]];
const seatOf = (c, ac) => { if (!ac) return null; const hit = (SEAT_AL[c] || []).find(([re]) => re.test(ac)) || SEAT_FAM.find(([re]) => re.test(ac)); return hit ? hit[1] : null; };
const mealOf = (c) => (!c ? null : LCC.has(c) ? "餐點需加購" : "含機上餐點");
const hm = (t) => { const [x, y] = String(t || "").split(":").map(Number); return x * 60 + y; };
// carrier names for the leg details (IATA code → name); unknown codes fall back to the code itself
const AL_NAME = { JX: "星宇航空", CI: "中華航空", BR: "長榮航空", IT: "台灣虎航", AE: "華信航空", B7: "立榮航空", CX: "國泰航空", UO: "香港快運", HX: "香港航空", HB: "大灣區航空",
  NH: "全日空", JL: "日本航空", MM: "樂桃航空", GK: "捷星日本", BC: "天馬航空", ZG: "ZIPAIR", "7G": "星悅航空", KE: "大韓航空", OZ: "韓亞航空", "7C": "濟州航空", TW: "德威航空", LJ: "真航空", ZE: "易斯達航空", BX: "釜山航空", RS: "首爾航空", YP: "Air Premia",
  TR: "酷航", SQ: "新加坡航空", "3K": "捷星亞洲", JQ: "捷星航空", VJ: "越捷航空", VZ: "泰越捷航空", VN: "越南航空", FD: "泰國亞洲航空", AK: "亞洲航空", D7: "全亞洲航空", "5J": "宿霧太平洋", PR: "菲律賓航空", TG: "泰國航空", MH: "馬來西亞航空", GA: "印尼航空",
  MU: "東方航空", CA: "中國國際航空", CZ: "南方航空", MF: "廈門航空", NX: "澳門航空", QF: "澳洲航空", UA: "聯合航空", DL: "達美航空", AA: "美國航空", AC: "加拿大航空", EK: "阿聯酋航空", QR: "卡達航空", TK: "土耳其航空", KL: "荷蘭皇家航空", AF: "法國航空", LH: "漢莎航空", BA: "英國航空" };
const alName = (c) => AL_NAME[c] || c || "";
// the carrier line: Google's name when one airline flies the whole trip; "去程 X・回程 Y" when the return is another airline
const carrierText = (a) => { if (!a) return ""; const cs = (L) => [...new Set((L || []).map((g) => g.c).filter(Boolean))].map(alName).join("＋");
  const o = cs(a.l), r = cs(a.r); return r && o && r !== o ? `去 ${o}・回 ${r}` : a.n; };
const dur = (m) => `${Math.floor(m / 60)} 小時 ${m % 60} 分`;
/** One direction of a trip, leg by leg: times, airports, aircraft, seat layout and the cabin details Google reports. */
function legBlock(L, title, a, withBag) {
  const yes = (v, t, n) => (v == null ? null : h("li", { class: v ? "" : "no" }, v ? t : n));
  return h("div", { class: "legs" }, title ? h("div", { class: "lg-t" }, title) : null, ...L.map((g, i) => [
    i ? h("div", { class: "lay" }, `${apName(g.o)}（${g.o}）轉機・等候 ${dur((hm(g.dt) - hm(L[i - 1].at) + 1440) % 1440)}`) : null,
    h("div", { class: "leg" },
      h("div", { class: "tl" }, h("div", { class: "pt" }, h("b", {}, g.dt), `・${apName(g.o)}（${g.o}）`), h("div", { class: "du" }, `飛行時間 ${dur(g.m)}`), h("div", { class: "pt" }, h("b", {}, g.at + (g.on ? " +1" : "")), `・${apName(g.d)}（${g.d}）`),
        h("div", { class: "meta" }, g.c ? h("b", { class: "al" }, alName(g.c)) : null, [g.c ? "・" : "", [g.c && g.f ? `${g.c} ${g.f}` : null, g.ac || null].filter(Boolean).join("・")].join(""))),
      h("ul", { class: "am" }, withBag && !i && bagText(a) ? h("li", { class: "bag" }, `託運行李：${bagText(a)}`) : null,
        seatOf(g.c, g.ac) ? h("li", {}, `座位排列 ${seatOf(g.c, g.ac)}`) : null, g.lr ? h("li", {}, `腿部空間 ${legCm(g.lr)}`) : null,
        !i && mealOf(g.c) ? h("li", { class: LCC.has(g.c) ? "no" : "" }, mealOf(g.c)) : null,
        yes(g.tv, "座椅螢幕", "無座椅螢幕"), g.usb ? h("li", {}, "USB 充電") : yes(g.pw, "座位電源", "無座位電源"), yes(g.wf, "機上 Wi-Fi", "無 Wi-Fi"))),
  ]).flat());
}
function legsView(a) {
  const L = a?.l || [], R = a?.r || [];
  if (!L.length) return h("div", {}, bagText(a) ? h("div", { class: "bagline" }, `託運行李：${bagText(a)}`) : null, h("div", { class: "lg-empty" }, "航班時刻與機上設備將於下次查價後提供。"));
  // baggage belongs to the ticket, not to one direction: one line above both columns keeps the two lists aligned row for row
  return h("div", {}, bagText(a) ? h("div", { class: "bagline" }, `託運行李：${bagText(a)}`) : null,
    h("div", { class: "trip-legs" + (R.length ? " two" : "") }, legBlock(L, R.length ? "去程" : null, a, false), R.length ? legBlock(R, "回程", a, false) : null));
}
/** The cheapest trips: dates, carrier, timing, how it compares, and a booking link. */
function topDays(curve, onPick, n = 10, r = null, onN = null) {
  const avg = curve.reduce((a, b) => a + b.price, 0) / curve.length;
  const box = h("div", { class: "vbox top" }, h("h4", {}, "最低價行程", h("span", { class: "muted", style: "font-weight:500;font-size:12px;margin-left:8px;text-transform:none" }, r?.spec?.dayset?.length > 1 ? `來回票價・${r.spec.dayset.join("・")} 天` : TRIP_DAYS ? `來回票價・去回間隔 ${TRIP_DAYS} 天` : "單程票價"),
      onN ? h("label", { class: "topn" }, "顯示", (() => { const sel = h("select", { class: "in", onchange: (e) => onN(+e.target.value) }, [10, 20, 30, 50].map((k) => h("option", { value: k }, `前 ${k} 名`))); sel.value = n; return sel; })()) : null),
    h("div", { class: "top-hd" }, h("span", {}), h("span", {}, "行程"), h("span", {}, "航班"), h("span", {}, "票價"), h("span", {})));
  // consecutive departure days on the same flight at the same price are one entry
  const fk = (x) => { try { const a = x.info ? JSON.parse(x.info) : null; return `${x.price}|${a?.n || ""}|${a?.t || ""}|${x.spec?.o || ""}${x.spec?.d || ""}`; } catch { return String(x.price); } };
  const groups = []; for (const x of [...curve].sort((a, b) => a.dep.localeCompare(b.dep))) { const g = groups.at(-1);
    if (g && fk(g) === fk(x) && (D(x.dep) - D(g.grp.at(-1))) / 864e5 === 1) g.grp.push(x.dep); else groups.push({ ...x, grp: [x.dep] }); }
  const rows = groups.sort((a, b) => a.price - b.price || a.dep.localeCompare(b.dep)).slice(0, n), sd = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}（${WD[D(iso).getDay()]}）`;
  const mk = (x, i) => { let a = null; try { a = x.info ? JSON.parse(x.info) : null; } catch {}
    const sp = x.spec || r?.spec || {}, off = ((x.price - avg) / avg) * 100, many = (x.grp?.length || 1) > 1;
    const fl = a ? [a.t ? `${a.t} 起飛` : null, a.s ? `轉機 ${a.s} 次` : "直飛", a.m ? `${Math.floor(a.m / 60)}h${String(a.m % 60).padStart(2, "0")}` : null].filter(Boolean).join("・") : "待下次查價更新";
    const row = h("div", { class: "top-r", role: "button", tabindex: 0, onclick: (e) => { if (e.target.closest("a")) return; const open = row.classList.contains("open"); box.querySelectorAll(".top-r").forEach((el) => { el.classList.toggle("on", el === row); el.classList.remove("open"); }); box.querySelectorAll(".top-x").forEach((el) => el.remove());
      if (!open) { row.classList.add("open"); row.after(h("div", { class: "top-x" }, many ? h("div", { class: "grp" }, h("span", {}, "同價出發日"), x.grp.map((dp) => h("a", { class: "btn", href: gfUrl(sp, dp), target: "_blank", rel: "noopener" }, trip(dp, sp.days ?? TRIP_DAYS, true)))) : null, legsView(a), h("div", { class: "x-foot" }, h("div", { class: "xnote" }, a?.r?.length ? "票價為來回總價；座位排列依機型推估，實際以訂票頁為準。" : "回程班機於下次查價後提供；票價為來回總價。"),
        h("div", { class: "x-foot" }, x.seen_day ? h("span", { class: "x-seen" }, `票價查得日 ${x.seen_day.slice(5).replace("-", "/")}`) : null,
          h("a", { class: "btn pri x-book", href: gfUrl(sp, x.dep), target: "_blank", rel: "noopener" }, "前往 Google Flights 訂票 ↗"))))); } onPick(x); } },
      h("span", { class: "rk" + (i == null ? " ex" : "") }, i == null ? "選" : i + 1),
      h("span", { class: "c1" }, h("b", {}, many ? `${sd(x.grp[0])} – ${sd(x.grp.at(-1))} 出發` : trip(x.dep, sp.days ?? TRIP_DAYS, true)), h("small", {}, [many ? `${x.grp.length} 個出發日同價` : null, r?.group ? routeText(sp) : null, (sp.days ?? TRIP_DAYS) ? `來回・${sp.days ?? TRIP_DAYS} 天` : "單程"].filter(Boolean).join("・"))),
      h("span", { class: "c2" + (a?.n ? "" : " none") }, a?.n ? h("b", {}, carrierText(a)) : null, h("small", {}, a?.n ? fl : "航班資訊待更新")),
      h("span", { class: "c3" }, h("b", {}, x.x ? h("i", { class: "errb", title: "票價低於全年中位數一半，已複查仍可查得；航空公司可能事後取消" }, "疑似錯價") : null, money(x.price)), h("small", { class: off < 0 ? "pos" : "" }, "較均價 ", dropEl(-off))),
      h("span", { class: "c4" }, h("i", { class: "chev" })));
    return row; };
  const list = rows.map(mk); list[0]?.classList.add("on"); box.append(...list);
  // a date picked on the calendar or chart: open its row, or add it above the ranking when it is not among the cheapest
  box.pick = (x) => { box.querySelector(".top-r.extra")?.remove(); let row = list[rows.findIndex((y) => y.grp.includes(x.dep))];
    if (!row) { row = mk(x, null); row.classList.add("extra"); box.querySelector(".top-hd").after(row); }
    if (!row.classList.contains("open")) row.click(); row.scrollIntoView({ block: "nearest", behavior: still ? "auto" : "smooth" }); };

  return box;
}
async function showDetail(slot, r, modId, opts = {}) {
  slot.replaceChildren(opts.bare ? h("span", {}) : h("div", { class: "sec" }, `${r.place}　${routeText(r.spec)}　${daysText(r.spec)}`), h("div", { class: "muted", style: "padding:8px 0" }, "LOADING"));
  try {
    const keys = r.keys || [r.key], parts = await Promise.all(keys.map((k) => api(`/api/modules/${modId}/data?key=${encodeURIComponent(k)}`, { id: modId })));
    const by = new Map(); parts.forEach((pt, i) => { const sp = (r.group ? r.group[i] : r).spec; for (const x of pt.curve) { const c = by.get(x.dep); if (!c || x.price < c.price) by.set(x.dep, { ...x, spec: sp }); } });
    const all = [...by.values()].sort((a, b) => a.dep.localeCompare(b.dep)), cap = capOf(all.map((x) => x.price));
    const d = { curve: all.filter((x) => x.price <= cap), alerts: parts.flatMap((p) => p.alerts) };
    slot.lastChild.remove();
    if (d.curve.length < 2) return slot.append(h("div", { class: "empty" }, h("b", {}, "尚無價格資料"), "下次查價後就會出現全年走勢。"));
    TRIP_DAYS = r.spec?.days || 0;
    const ps = d.curve.map((x) => x.price), lo = Math.min(...ps), hi = Math.max(...ps), avg = ps.reduce((a, b) => a + b, 0) / ps.length, lowDay = d.curve.find((x) => x.price === lo);
    const stat = (k, v, sub, cls = "") => h("div", { class: "kpi" }, h("div", { class: "k" }, k), h("div", { class: "v " + cls }, v), h("div", { class: "s" }, sub));
    const level = r.typ_lo && r.typ_hi ? (lo < r.typ_lo ? ["低於行情", "pos"] : lo > r.typ_hi ? ["高於行情", "neg"] : ["行情價", ""]) : null;
    const p20 = pctl(ps, 0.2), hiDay = d.curve.find((x) => x.price === hi);
    const stats = h("div", { class: "d-stats" }, stat("最低", money(lo), trip(lowDay.dep, lowDay.spec?.days ?? TRIP_DAYS, true), "pos"), stat("平均", money(avg), `未來 ${d.curve.length} 個出發日`), stat("最高", money(hi), trip(hiDay.dep, hiDay.spec?.days ?? TRIP_DAYS, true)), stat("建議買點", money(p20), "全年最低 20% 門檻", "pos"));
    let top; const mkTop = (n) => topDays(d.curve, () => {}, n, r, (k) => { const t = mkTop(k); top.replaceWith(t); top = t; });
    top = mkTop(10); const choose = (x) => top.pick(x);
    slot.append(...[h("div", { class: "d-head one" }, verdict(r)),
      h("div", { class: "viz" }, top, calendar(d.curve, choose)),
      r.split ? h("div", { class: "note" }, "此航線無來回票報價，價格為去程與回程兩張單程票合計。") : null].filter(Boolean));
  } catch (e) { slot.lastChild.textContent = e.message; }
}
function routeTable(rows, withMod, onPick) {
  return h("div", { class: "tw" }, h("table", {}, h("thead", {}, h("tr", {}, [withMod ? "#" : null, "目的地", "航線", "天數", "目前最低", "最低價出發日", "較全年平均", withMod ? "監控" : null].filter(Boolean).map((t) => h("th", {}, t)))),
    h("tbody", {}, rows.map((r, i) => h("tr", { class: "pick rise", tabindex: 0, style: `--i:${Math.min(i, 8)}`, onkeydown: (e) => { if (e.key === "Enter") e.currentTarget.click(); }, onclick: (e) => { if (r.low == null) return; const tr = e.currentTarget; tr.parentNode.querySelectorAll("tr").forEach((x) => x.classList.toggle("sel", x === tr)); onPick(r); } },
      withMod ? h("td", {}, i + 1) : null, h("td", {}, r.place), h("td", {}, routeText(r.spec)), h("td", {}, daysText(r.spec)), h("td", { class: "price" }, r.low == null ? h("span", { class: "muted", style: "font-weight:400" }, "查價中") : money(r.low)), h("td", {}, mdw(r.low_dep)), h("td", {}, diffEl(r)),
      withMod ? h("td", { style: "text-transform:none" }, r.mods.map((m) => m.name).join("、")) : null)))));
}

// ---------- data ----------
let DATA = { modules: [], routes: {} }, META;
const meta = async () => (META ||= await api("/api/meta"));
/** A fare above 3× the route's median is a data glitch (a premium cabin or a broken itinerary), not a market price: it is left out of every figure. */
const capOf = (ps) => { const v = ps.filter((x) => x != null).sort((a, b) => a - b); return v.length >= 8 ? v[v.length >> 1] * 3 : Infinity; };
function cleanRoute(r) {
  const cap = capOf(r.prices), keep = r.prices.map((p, i) => [p, r.deps[i]]).filter(([p]) => p != null && p <= cap);
  if (keep.length === r.prices.length) return r;
  const ps = keep.map((x) => x[0]);
  return { ...r, prices: ps, deps: keep.map((x) => x[1]), avg: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : r.avg, high: ps.length ? Math.max(...ps) : r.high };
}
async function load() {
  meta().then((m) => { for (const l of Object.values(m.places)) for (const [c, k] of l) CITYNAME[k] ||= c; }).catch(() => {});
  const [ov, me] = await Promise.all([api("/api/mine"), api("/api/me").catch(() => ({ email: null }))]);
  ME = me; account();
  const routes = Object.fromEntries(ov.routes.map((r) => [r.key, cleanRoute({ ...r, prices: r.spark ? JSON.parse(r.spark) : [], deps: r.spark_d ? JSON.parse(r.spark_d) : [], mods: [] })]));
  const modules = ov.modules.map((m) => ({ ...m, mine: true }));
  for (const m of modules) for (const k of m.keys) routes[k]?.mods.push(m);
  DATA = { modules, routes, order: ov.order || [], signedIn: !!me.email };
}
function nextRun() { const now = new Date(Date.now() + 8 * 3600e3), mins = now.getUTCHours() * 60 + now.getUTCMinutes(), T = [[630, "10:30"], [750, "12:30"], [990, "16:30"], [1270, "21:10"]]; return (T.find(([m]) => mins < m) || [0, "明天 10:30"])[1]; }

/** A confirmation dialog; resolves true when the person confirms. */
function confirmBox(title, body, ok = "刪除") {
  return new Promise((res) => {
    const box = h("div", { class: "modal on cfm", role: "alertdialog" }), bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" });
    const done = (v) => { box.remove(); bg.remove(); document.removeEventListener("keydown", key); res(v); }, key = (e) => { if (e.key === "Escape") done(false); };
    bg.onclick = () => done(false); document.addEventListener("keydown", key);
    const yes = h("button", { class: "btn danger-solid", onclick: () => done(true) }, ok);
    box.append(h("div", { style: "padding:22px 22px 8px" }, h("div", { class: "cfm-t" }, title), h("div", { class: "cfm-b" }, body)),
      h("div", { class: "cfm-f" }, h("button", { class: "btn", onclick: () => done(false) }, "取消"), yes));
    document.body.append(bg, box); yes.focus();
  });
}
/** Drag cards to reorder them; the order is shared by everyone. A press that does not move stays a click. */
function sortable(grid) {
  let drag = null;
  grid.addEventListener("pointerdown", (e) => {
    const card = e.target.closest(".g-col[data-key]"); if (!card || e.button !== 0 || e.target.closest("button:not(.g-col)")) return;
    drag = { card, x: e.clientX, y: e.clientY, on: false, id: e.pointerId };
  });
  grid.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.hypot(dx, dy) < 8) return; drag.on = true; grid.setPointerCapture(e.pointerId); drag.card.classList.add("dragging"); grid.classList.add("sorting"); drag.ox = 0; drag.oy = 0; }
    drag.card.style.transform = `translate(${dx - drag.ox}px,${dy - drag.oy}px) rotate(1.5deg)`;
    const g = grid.getBoundingClientRect(), px = e.clientX - g.left, py = e.clientY - g.top;   // layout boxes, not the animated ones
    const over = [...grid.querySelectorAll(".g-col[data-key]")].find((c) => c !== drag.card && px > c.offsetLeft && px < c.offsetLeft + c.offsetWidth && py > c.offsetTop && py < c.offsetTop + c.offsetHeight);
    if (over) {
      const cards = [...grid.querySelectorAll(".g-col[data-key]")], before = new Map(cards.map((c) => [c, c.getBoundingClientRect()]));
      const a = cards.indexOf(drag.card), b = cards.indexOf(over), r0 = drag.card.getBoundingClientRect();
      grid.insertBefore(drag.card, a < b ? over.nextSibling : over);
      const r1 = drag.card.getBoundingClientRect(); drag.ox += r1.left - r0.left; drag.oy += r1.top - r0.top;
      drag.card.style.transform = `translate(${dx - drag.ox}px,${dy - drag.oy}px) rotate(1.5deg)`;
      for (const c of cards) { if (c === drag.card) continue; const p = before.get(c), n = c.getBoundingClientRect(); if (p.left !== n.left || p.top !== n.top) c.animate([{ transform: `translate(${p.left - n.left}px,${p.top - n.top}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.8,.2,1)" }); }
    }
  });
  const end = async () => {
    if (!drag) return; const d = drag; drag = null; if (!d.on) return;
    d.card.classList.remove("dragging"); grid.classList.remove("sorting"); d.card.style.transform = "";
    d.card.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
    const keys = [...grid.querySelectorAll(".g-col[data-key]")].map((c) => c.dataset.key); DATA.order = keys;
    try { await api("/api/order", { method: "PUT", body: { keys } }); } catch (err) { toast(err.message, true); }
  };
  grid.addEventListener("pointerup", end); grid.addEventListener("pointercancel", end);
}
/** Airline promotions found by the daily search (promos.json); the ones touching a monitored destination come first. */
async function promos() {
  // a notice board of current airline promotions; each one was priced on Google Flights and carries the verdict
  const r = await fetch("/api/promos", { cache: "no-store" }); if (!r.ok) return null;
  const j = await r.json(), today = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  const L = (j.items || []).filter((p) => /^https:\/\//.test(p.url || "") && (!p.end || p.end >= today)).map((p) => ({ ...p, status: p.status || (p.check ? "cheap" : "unknown") }));
  if (!L.length) return null;
  const left = (end) => { if (!end) return "—"; const n = Math.round((Date.parse(end) - Date.parse(today)) / 864e5); return n <= 0 ? "今天" : `${n} 天`; };
  const VERDICT = { cheap: "真的便宜", dear: "未低於行情", unknown: "無法實查" };
  const row = (p) => { const c = p.check;
    const detail = c ? h("div", { class: "nb-chk mono" }, h("span", {}, `${c.o} ✈ ${c.d}`), h("span", {}, apName(c.d)), h("span", {}, c.days ? `來回 ${c.days} 天` : "單程"), h("span", {}, `${md(c.dep)} 出發`),
      h("b", {}, money(c.p)), h("span", { class: "nb-typ" }, `行情 ${money(c.lo)}${c.hi ? `–${money(c.hi).replace("NT$", "")}` : ""}`)) : null;
    const period = [p.sale && `銷售 ${p.sale}`, p.travel && `旅行 ${p.travel}`].filter(Boolean).join("・");
    const all = (p.checks || []).filter((x) => !c || x.d !== c.d || x.p !== c.p);
    const priced = new Set((p.checks || []).map((x) => x.d)), none = (p.tried || []).filter((d) => !priced.has(d));
    const chips = all.length || none.length ? h("div", { class: "nb-more" }, all.map((x) => h("span", { class: "nb-chip" + (x.cheap ? " ok" : "") }, `${apName(x.d)} ${money(x.p)}`, h("i", {}, `行情 ${money(x.lo).replace("NT$", "")}`), dropEl(x.off))),
      none.map((d) => h("span", { class: "nb-chip na" }, `${apName(d)} 查無航班`))) : null;
    return h("a", { class: "nb-row " + p.status, href: p.url, target: "_blank", rel: "noopener" },
      h("div", { class: "nb-al" }, p.airline, h("small", { class: "nb-src" + (p.src === "official" ? " off" : "") }, p.src === "official" ? "官網" : "新聞・旅遊網站")), h("div", { class: "nb-main" }, h("div", { class: "nb-t" }, p.title), period ? h("div", { class: "nb-per" }, period) : null, detail, chips),
      h("div", { class: "nb-end mono" }, h("small", {}, "截止"), left(p.end)),
      h("div", { class: "nb-v" }, h("span", { class: "nb-badge" }, VERDICT[p.status], p.status === "cheap" && c ? [" ", dropEl(c.off)] : null))); };
  const n = L.filter((p) => p.status === "cheap").length;
  return h("section", { class: "deals", id: "deals" }, h("h2", {}, planeIcon(), "促銷布告欄"),
    h("div", { class: "h2s" }, "每日即時彙整各航空公司促銷活動。"),
    h("div", { class: "nboard" }, h("div", { class: "nb-head mono" }, h("span", {}, "NOTICE・AIRLINE PROMOTIONS"), h("span", {}, `UPDATED ${String(j.day || today).slice(5).replace("-", "/")}`)),
      h("div", { class: "nb-cols mono" }, h("span", {}, "航空"), h("span", {}, "促銷內容・實查行程"), h("span", {}, "截止"), h("span", {}, "實查結果")),
      L.map(row)));
}
// ---------- Google sign-in and account ----------
let ME = null, gsiReady = null;
function loadGoogle() {
  return (gsiReady ||= new Promise((res, rej) => {
    const sc = document.createElement("script"); sc.src = "https://accounts.google.com/gsi/client"; sc.async = true;
    sc.onload = () => { google.accounts.id.initialize({ client_id: ME.client_id, ux_mode: isIOS ? "redirect" : "popup", login_uri: location.origin + "/api/login/google", auto_select: false, context: "signin",
      callback: async ({ credential }) => { try { await api("/api/login", { method: "POST", body: { credential } }); toast("已登入。"); await refresh(); } catch (e) { toast(e.message, true); } } }); res(); };
    sc.onerror = () => rej(new Error("無法載入 Google 登入")); document.head.append(sc);
  }));
}
function renderGoogle(el, text = "signin_with") {
  loadGoogle().then(() => google.accounts.id.renderButton(el, { type: "standard", theme: "outline", size: "large", shape: "rectangular", text, locale: "zh_TW", logo_alignment: "left" }))
    .catch((e) => el.replaceChildren(h("span", { class: "muted" }, e.message)));
}
// top-right corner: the Google sign-in button, or the account menu once signed in
function account() {
  const add = document.getElementById("add"), box = document.getElementById("acct"); if (!box) return;
  add.hidden = !ME?.email;
  if (!ME?.email) { const g = h("div", { class: "gsi-nav" }); box.replaceChildren(g); renderGoogle(g, "signin"); return; }
  const menu = h("div", { class: "acct-menu", hidden: true },
    h("div", { class: "am-who" }, h("b", {}, ME.name || ME.email), h("small", {}, ME.email)),
    h("button", { onclick: () => { menu.hidden = true; pushDialog(); } }, "手機通知", h("i", { class: "pn-state" }, PUSH_ON ? "已開啟" : "未開啟")),
    h("button", { onclick: () => { menu.hidden = true; alertsDialog(); } }, "通知紀錄"),
    h("button", { onclick: () => { menu.hidden = true; shareDialog(); } }, "共享設定", ME.shared_with?.length ? h("i", {}, ME.shared_with.length) : null),
    h("button", { onclick: async () => { await api("/api/logout", { method: "POST" }).catch(() => {}); try { google.accounts.id.disableAutoSelect(); } catch {} toast("已登出。"); await refresh(); } }, "登出"));
  const face = ME.picture ? h("img", { src: ME.picture, alt: "", referrerpolicy: "no-referrer" }) : h("span", {}, (ME.name || ME.email)[0].toUpperCase());
  const btn = h("button", { class: "acct-btn", "aria-label": "帳號", onclick: (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; } }, face);
  box.replaceChildren(btn, menu);
  document.addEventListener("click", (e) => { if (!box.contains(e.target)) menu.hidden = true; });
}
// ---------- phone notifications (web push) ----------
let PUSH_ON = false;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const pushable = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
async function swReg() { return navigator.serviceWorker.register("/sw.js").then(() => navigator.serviceWorker.ready); }
async function pushState() { if (!pushable) return false; try { const r = await swReg(); return !!(await r.pushManager.getSubscription()) && Notification.permission === "granted"; } catch { return false; } }
const keyBytes = (k) => Uint8Array.from(atob(k.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((k.length + 3) % 4)), (c) => c.charCodeAt(0));
async function pushOn() {
  const { key } = await api("/api/push/key"); if (!key) throw new Error("手機通知尚未開通，請稍後再試");
  if ((await Notification.requestPermission()) !== "granted") throw new Error("通知權限未開啟，請到手機設定允許 SKUMA FLIGHTS 傳送通知");
  const r = await swReg(); let sub = await r.pushManager.getSubscription();
  if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) });
  await api("/api/push", { method: "POST", body: { subscription: sub.toJSON() } }); PUSH_ON = true;
}
async function pushOff() { const r = await swReg(), sub = await r.pushManager.getSubscription(); if (sub) { await api("/api/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); } PUSH_ON = false; }
function pushDialog() {
  const box = h("div", { class: "modal on dlg", style: "max-width:420px;height:max-content;inset:0" }), bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" });
  const shut = () => { box.remove(); bg.remove(); account(); }; bg.onclick = shut;
  const body = h("div", { style: "padding:18px;text-transform:none" });
  const draw = () => {
    if (isIOS && !standalone) { const other = /CriOS|EdgiOS|FxiOS/.test(navigator.userAgent), B = (t) => h("b", {}, t);
      // only Safari's own menu has 加入主畫面; from Chrome/Edge, hand the page over to Safari in one tap
      const steps = [other ? ["點下方按鈕，以 ", B("Safari"), " 開啟本網站"] : null,
        ["點網址列旁的 ", B("⋯"), "，再點最上方的 ", B("分享")],
        ["分享面板向上滑，點 ", B("加入主畫面"), h("small", {}, "找不到時，滑到最下方點「編輯動作」將它加入")],
        ["確認 ", B("以網頁 App 開啟"), " 已開啟，按右上角 ", B("加入")],
        ["回到主畫面，點 ", B("SKUMA"), " 圖示開啟", h("small", {}, "之後都從這個圖示進入")],
        ["點右上角頭像 → ", B("手機通知"), " → ", B("開啟手機通知"), "，再按 ", B("允許")]].filter(Boolean);
      return body.replaceChildren(...[h("p", { class: "pn-lead" }, "iPhone 需先將網站加入主畫面，才能接收通知。"),
        h("ol", { class: "pn-list" }, ...steps.map((st, i) => h("li", {}, h("i", {}, i + 1), h("span", {}, ...st)))),
        other ? h("a", { class: "btn pri pn-go", href: "x-safari-https://" + location.host + "/" }, "以 Safari 開啟") : null].filter(Boolean)); }
    if (!pushable) return body.replaceChildren(h("p", { class: "sh-note" }, "此瀏覽器不支援通知，請改用 Chrome、Edge，或 iPhone 加入主畫面後的網頁 App。"));
    body.replaceChildren(h("p", { class: "sh-note" }, PUSH_ON ? "此裝置已開啟通知。出現低價或疑似錯價時，會傳送通知到這支手機（與 Email 通知並行）。" : "開啟後，出現低價或疑似錯價時，會傳送通知到這支手機，與 Email 通知並行。每支手機需各自開啟。"),
      h("div", { style: "display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap" }, ...(PUSH_ON
        ? [h("button", { class: "btn", onclick: async () => { try { await pushOff(); toast("此裝置已關閉通知。"); draw(); } catch (e) { toast(e.message, true); } } }, "關閉通知"),
           h("button", { class: "btn pri", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await api("/api/push/test", { method: "POST" }); toast("已傳送測試通知。"); } catch (err) { toast(err.message, true); } b.disabled = false; } }, "傳送測試通知")]
        : [h("button", { class: "btn pri", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await pushOn(); toast("手機通知已開啟。"); draw(); } catch (err) { toast(err.message, true); b.disabled = false; } } }, "開啟手機通知")])));
  };
  box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, "手機通知"), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")), body);
  draw(); document.body.append(bg, box);
}
pushState().then((v) => { PUSH_ON = v; if (ME?.email) account(); });

// notification history: the drops of the last 30 days, newest first; a row opens that route
function alertsDialog() {
  const box = h("div", { class: "modal on dlg", style: "max-width:520px;height:max-content;max-height:86vh;inset:0;display:flex;flex-direction:column" }), bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" });
  const shut = () => { box.remove(); bg.remove(); }; bg.onclick = shut;
  const body = h("div", { class: "al-body" }, h("div", { class: "muted", style: "padding:24px 0;text-align:center" }, "LOADING"));
  box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, "通知紀錄"), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")), body);
  document.body.append(bg, box);
  const md = (iso) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}`, tw = (iso) => new Date(Date.parse(iso) + 8 * 3600e3).toISOString();
  api("/api/alerts").then(({ items }) => {
    if (!items.length) return body.replaceChildren(h("div", { class: "al-empty" }, h("b", {}, "最近 30 天沒有降價通知"), "出現低於行情的票價時，會記錄在這裡。"));
    const days = new Map(); for (const x of items) { const d = tw(x.at).slice(0, 10); (days.get(d) || days.set(d, []).get(d)).push(x); }
    body.replaceChildren(h("p", { class: "al-note" }, "最近 30 天的降價通知。點一筆即可開啟該航線。"), ...[...days].map(([d, xs]) => h("div", { class: "al-day" },
      h("div", { class: "al-dh mono" }, `${md(d)}（${WD[D(d).getDay()]}）`),
      ...xs.map((x) => h("button", { class: "al-row", onclick: () => { shut(); OPEN_REQ = { m: x.module, k: x.key }; home(); } },
        h("span", { class: "al-t mono" }, tw(x.at).slice(11, 16)),
        h("span", { class: "al-m" }, h("b", {}, `${x.from} → ${x.to}`, h("small", {}, x.days ? `${x.days} 天` : "單程")),
          h("small", {}, `${x.deps.slice(0, 3).map(md).join("、")} 出發${x.deps.length > 3 ? `・共 ${x.deps.length} 個出發日` : ""}`)),
        h("span", { class: "al-p" }, x.err ? h("i", { class: "al-err" }, "疑似錯價") : null, money(x.price)))))));
  }).catch((e) => body.replaceChildren(h("div", { class: "al-empty" }, e.message)));
}
// share the whole account with other Google addresses (they can see and edit every route)
function shareDialog() {
  const box = h("div", { class: "modal on dlg", style: "max-width:440px;height:max-content;inset:0" }), bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" });
  const shut = async () => { box.remove(); bg.remove(); await refresh(); }; bg.onclick = shut;
  const list = h("div", { class: "sh-list" }), inp = h("input", { class: "in", placeholder: "對方的 Gmail", inputmode: "email", autocomplete: "off" });
  const draw = () => list.replaceChildren(...(ME.shared_with || []).map((v) => h("div", { class: "sh-row" }, h("span", {}, v),
      h("button", { class: "btn", onclick: async () => { try { await api("/api/shares?email=" + encodeURIComponent(v), { method: "DELETE" }); ME.shared_with = ME.shared_with.filter((x) => x !== v); draw(); toast("已取消共享。"); } catch (e) { toast(e.message, true); } } }, "取消共享"))),
    ...(ME.shared_with?.length ? [] : [h("div", { class: "muted", style: "padding:6px 0" }, "目前未與任何人共享。")]));
  const add = h("button", { class: "btn pri", onclick: async () => { const v = inp.value.trim().toLowerCase(); if (!v) return;
    try { await api("/api/shares", { method: "POST", body: { email: v } }); ME.shared_with = [...new Set([...(ME.shared_with || []), v])]; inp.value = ""; draw(); toast("已共享。對方以此 Google 帳號登入即可看到。"); } catch (e) { toast(e.message, true); } } }, "共享");
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") add.click(); });
  box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, "共享設定"), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")),
    h("div", { style: "padding:16px;text-transform:none" }, h("p", { class: "sh-note" }, "共享對象可查看並編輯你所有的航線，包含之後新增的；也可以自行設定是否收到通知。"),
      list, h("div", { style: "display:grid;grid-template-columns:1fr 84px;gap:8px;margin-top:12px" }, inp, add),
      ME.shared_from?.length ? h("p", { class: "sh-note", style: "margin-top:16px" }, "與我共享：" + ME.shared_from.join("、")) : null));
  draw(); document.body.append(bg, box); inp.focus();
}

// where the route detail opens on a wide screen; ?dt= shows a switcher to compare (bottom / inline / drawer / modal)
const DT = [["bottom", "卡片最下方"], ["inline", "插在那一排正下方（目前）"], ["drawer", "右側抽屜"], ["modal", "置中視窗"]];
let DT_MODE = (() => { const q = new URLSearchParams(location.search).get("dt"); return DT.some(([k]) => k === q) ? q : "inline"; })();
if (new URLSearchParams(location.search).has("dt")) addEventListener("load", () => {
  const bar = h("div", { class: "wmbar" }, h("b", {}, "詳細頁開啟方式"), DT.map(([k, n]) => h("button", { class: k === DT_MODE ? "on" : "", onclick: (e) => {
    DT_MODE = k; history.replaceState(0, "", "?dt=" + k); bar.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === e.currentTarget));
    const sel = document.querySelector(".g-col.pick.sel"); if (sel) { sel.click(); setTimeout(() => sel.click(), 50); } } }, n)));
  document.body.append(bar);
});
// card style for the trip-length filter: text (default) / seg / chips — ?dc= to compare
const DC = (() => { const q = new URLSearchParams(location.search).get("dc"); return ["text", "seg", "chips"].includes(q) ? q : "text"; })();
// the filter row: 全部 or any combination of lengths; onSet receives the new selection
function dayRow(days, onSet, cls) { const { all, sel } = days;
  const chip = (label, on, fn) => h("button", { class: "dchip" + (on ? " on" : ""), onclick: (e) => { e.stopPropagation(); fn(); } }, label);
  return h("div", { class: cls, onclick: (e) => e.stopPropagation() }, chip("全部", !sel.length, () => onSet([])),
    ...all.map((d) => chip(`${d} 天`, sel.includes(d), () => onSet(sel.includes(d) ? sel.filter((v) => v !== d) : [...sel, d].sort((a, b) => a - b))))); }
// a tapped phone notification lands on /?open=<module>&k=<route key>: open that route's detail once the cards are drawn
let OPEN_REQ = (() => { const q = new URLSearchParams(location.search), m = q.get("open"); if (!m) return null; history.replaceState(0, "", location.pathname); return { m, k: q.get("k") || "" }; })();
function home() {
  const mods = DATA.modules, sum = document.getElementById("sum");
  // every route is one small card; a route belongs to the monitor that created it
  const items = mods.flatMap((m) => {
    const rs = m.keys.map((k) => DATA.routes[k]).filter(Boolean);
    if (m.merge === false) return rs.map((r) => ({ r, m }));
    // one card per city pair: airports of the same city and different trip lengths share a card
    const g = new Map(); for (const r of rs) { const [, , ...rest] = r.key.split("|"), sp = r.spec, sig = `${metroOf(sp.o)}-${metroOf(sp.d)}-${sp.r ? metroOf(sp.r) : ""}|${rest.join("|")}`; (g.get(sig) || g.set(sig, []).get(sig)).push(r); }
    return [...g.entries()].map(([sig, list]) => {
      const dayAll = [...new Set(list.map((r) => r.spec.days))].sort((a, b) => a - b), id = `${m.id}|${sig}`;
      const sel = (DAYSEL.get(id) || []).filter((d) => dayAll.includes(d)), use = sel.length ? list.filter((r) => sel.includes(r.spec.days)) : list;
      const allKey = list.length > 1 ? "M:" + list.map((r) => r.key).sort().join("+") : list[0].key;
      return { r: use.length > 1 ? mergeRoutes(use) : use[0], m, allKey, list, days: dayAll.length > 1 ? { all: dayAll, sel, id } : null };
    });
  });
  siteChrome(); heroBody(items);
  if (!DATA.signedIn || !DATA.modules.length) {
    // signed out: an invitation to sign in; signed in without routes: an invitation to add the first one
    const gbtn = h("div", { class: "gsi-slot" }); if (!DATA.signedIn) renderGoogle(gbtn, "signin_with");
    const promo = h("div", {}); promos().then((n) => n && promo.replaceWith(n)).catch(() => {});
    return $app.replaceChildren(h("section", { id: "routes" }, h("h2", {}, planeIcon(), DATA.signedIn ? "正在等待的航線" : "你的航線"),
      h("div", { class: "invite rise" }, h("div", { class: "inv-art", style: `background-image:url(${U(CLOUDS, 800)})` }), h("div", { class: "inv-in" },
        h("b", {}, DATA.signedIn ? "還沒有正在等待的航線" : "登入後，開始等待你的下一趟旅行"),
        h("p", {}, DATA.signedIn ? "寫下想去的城市與天數，未來一年的每一天都替你看著；低點出現時，通知會寄到你的 Google 信箱。" : "使用 Google 帳號登入，即可建立自己的航線、收到低價通知，並與家人或旅伴共享。"),
        DATA.signedIn ? h("button", { class: "btn pri", onclick: () => openPanel() }, "＋ 新增航線") : gbtn))), promo, ...siteFoot());
  }
  const rank = {}; (DATA.order || []).forEach((k, i) => { if (!(k in rank)) rank[k] = i; }); const pos = (x) => rank[`${x.m.id}|${x.r.key}`] ?? 1e6;
  const priced = items.filter((x) => x.r.low != null).sort((a, b) => pos(a) - pos(b) || a.r.low - b.r.low), waiting = items.filter((x) => x.r.low == null).sort((a, b) => pos(a) - pos(b));
  const best = [...priced].sort((a, b) => a.r.low - b.r.low)[0]?.r;
  const slot = h("div", {}), grid = h("div", { class: "g-row" });
  // every card is its own route: split it out of a multi-route monitor before editing or deleting it
  const own = async (m, key) => {
    if (key.startsWith("M:")) { const ks = key.slice(2).split("+"); if (ks.length >= m.keys.length) return m.id;
      let id = m.id; for (const k of ks) id = (await api(`/api/modules/${m.id}/detach`, { method: "POST", body: { key: k } })).id; return id; }
    return m.keys.length > 1 ? (await api(`/api/modules/${m.id}/detach`, { method: "POST", body: { key } })).id : m.id; };
  const del = (m, label, key) => h("button", { class: "btn danger", onclick: () => doDel(m, key) }, label);
  const doDel = async (m, key) => { const r = DATA.routes[key];
    if (!(await confirmBox("刪除這條航線？", h("span", {}, h("b", { style: "color:#1d1d1f" }, r ? `${r.place}　${routeText(r.spec)}　${daysText(r.spec)}` : "這條航線"), h("br"), "刪除後將停止查價，通知設定一併移除，無法復原。")))) return;
    try { const id = await own(m, key); await api(`/api/modules/${id}`, { method: "DELETE", id }); toast("航線已刪除。"); await refresh(); } catch (err) { toast(err.message, true); } };
  const scanNow = (m) => h("button", { class: "btn pri", style: "flex:1", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; b.textContent = "啟動中…";
    try { await api(`/api/modules/${m.id}/scan`, { method: "POST", id: m.id }); b.textContent = "已開始查價"; toast("已開始查價，約 3–10 分鐘後更新。"); } catch (err) { b.disabled = false; b.textContent = "立即查價"; toast(err.message, true); } } }, "立即查價");
  const edit = async (m, key) => { try { const id = await own(m, key); if (id !== m.id) await load(); openPanel({ id }); } catch (err) { toast(err.message, true); } };
  const open = (x, quiet) => { const { r, m, days } = x;
    const n = m.keys.length;
    const close = () => grid.querySelector(".g-col.pick.sel")?.click() ?? (slot.replaceChildren(), document.body.classList.remove("sheet-open"));
    // wide screens: one toolbar row — length filter on the left, actions on the right; phones keep the filter under the sticky title
    const wide = !matchMedia("(max-width:720px)").matches;
    const dsel = days ? h("div", { class: "dt-days" }, h("span", { class: "dt-days-k" }, "行程天數"), dayRow(days, (v) => refilter(x, v), "dseg dtin")) : null;
    const acts = h("div", { class: "dt-acts" }, h("button", { class: "dt-act", onclick: () => edit(m, r.key) }, "編輯"), h("i", { class: "dt-sep" }), h("button", { class: "dt-act danger", onclick: () => doDel(m, r.key) }, "刪除"));
    const bar = h("div", { class: "card dcard", style: "margin-top:16px" }, h("div", { class: "head" }, h("button", { class: "btn ico sheet-back", "aria-label": "返回", onclick: close }, "‹"), h("span", { class: "name" }, h("b", {}, r.place), h("small", {}, `${routeText(r.spec)}・${daysText(r.spec)}`)),
        wide ? dsel : null, h("span", { class: "sp" }), acts),
      wide ? null : dsel, h("div", {}));
    if (quiet) { const old = slot.querySelector(".dcard"); if (!old) return;
      // a filter change: build the new panel off-screen and swap it in once loaded, so nothing blinks
      return showDetail(bar.lastChild, r, m.id, { bare: true }).then(() => { bar.className = old.className + " still"; bar.style.marginTop = old.style.marginTop; const st = old.scrollTop; old.replaceWith(bar); bar.scrollTop = st; }); }
    slot.replaceChildren(bar); showDetail(bar.lastChild, r, m.id, { bare: true });
    slot.className = "dslot"; grid.after(slot);
    // on a phone the detail is its own full-screen page; on a wide screen it follows the chosen layout (DT_MODE)
    if (matchMedia("(max-width:720px)").matches) { bar.classList.add("sheet"); document.body.classList.add("sheet-open"); bar.scrollTop = 0; return; }
    if (DT_MODE === "inline") {          // right under the row of the clicked card
      const card = grid.querySelector(".g-col.pick.sel"), cards = [...grid.children].filter((c) => c !== slot);
      const rowEnd = cards.filter((c) => c.offsetTop === card.offsetTop).at(-1);
      slot.className = "dslot dt-inline"; rowEnd.after(slot); bar.style.marginTop = "0";
      requestAnimationFrame(() => card.scrollIntoView({ behavior: "smooth", block: "start" }));
    } else if (DT_MODE === "drawer" || DT_MODE === "modal") {
      slot.className = "dslot dt-" + DT_MODE; bar.classList.add("float");
      slot.prepend(h("div", { class: "dback", onclick: close }));
      document.body.classList.add("float-open"); bar.scrollTop = 0;
      const esc = (e) => { if (e.key === "Escape") { close(); removeEventListener("keydown", esc); } }; addEventListener("keydown", esc);
    } else bar.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };
  // every card carries its own edit / delete menu, so nothing needs the detail panel open
  const cardMenu = (t, m, key) => { const ph = t.querySelector(".ph"); if (!ph) return;
    const menu = h("div", { class: "cm-menu", hidden: true }, h("button", { onclick: (e) => { e.stopPropagation(); menu.hidden = true; edit(m, key); } }, "編輯"),
      h("button", { class: "danger", onclick: (e) => { e.stopPropagation(); menu.hidden = true; doDel(m, key); } }, "刪除"));
    const btn = h("button", { class: "cm-btn", "aria-label": "更多操作", onclick: (e) => { e.stopPropagation(); document.querySelectorAll(".cm-menu").forEach((x) => x !== menu && (x.hidden = true)); menu.hidden = !menu.hidden; } }, h("i"), h("i"), h("i"));
    ph.append(btn); t.append(menu); };
  document.addEventListener("click", () => document.querySelectorAll(".cm-menu").forEach((x) => (x.hidden = true)));
  // trip-length filter on cards that hold several lengths: all, or any combination
  const dayChips = (t, x) => { if (!x.days) return; const { all, sel } = x.days, tk = t.querySelector(".tkt"); if (!tk) return;
    if (DC === "chips") return tk.after(dayRow(x.days, (v) => refilter(x, v), "dchips"));
    if (DC === "seg") return tk.after(h("div", { class: "dseg-w" }, dayRow(x.days, (v) => refilter(x, v), "dseg")));
    // text: the stub lists every length; the ones in the current filter stay dark, the rest fade
    tk.querySelector("em")?.replaceWith(h("em", { class: "dset" }, ...all.flatMap((d, i) => [i ? h("i", {}, "・") : null, h("b", { class: !sel.length || sel.includes(d) ? "" : "off" }, d)]), " 天")); };
  const sharedTag = (t, m) => { if (m.owner && ME?.email && m.owner !== ME.email) t.querySelector(".c-pl")?.append(h("i", { class: "shb", title: m.owner }, "共享自 " + m.owner.split("@")[0])); };
  const tile = (x, isBest) => { const t = routeTile(x.r, isBest, (r) => (r ? open(x) : (slot.replaceChildren(), slot.className = "", grid.after(slot), document.body.classList.remove("sheet-open", "float-open")))); t.dataset.key = `${x.m.id}|${x.allKey}`; sharedTag(t, x.m); cardMenu(t, x.m, x.allKey); dayChips(t, x); return t; };
  // a length-filter change redraws only that card (and its open panel) in place, without animations
  const refilter = (x, v) => { const { all, id } = x.days, keep = v.length && v.length < all.length ? v : [];
    if (keep.length) DAYSEL.set(id, keep); else DAYSEL.delete(id); saveDaySel();
    const use = keep.length ? x.list.filter((r) => keep.includes(r.spec.days)) : x.list; if (!use.length || use.every((r) => r.low == null)) return;
    x.r = use.length > 1 ? mergeRoutes(use) : use[0]; x.days.sel = keep;
    const old = [...grid.children].find((c) => c.dataset.key === `${x.m.id}|${x.allKey}`); if (!old) return;
    const t = tile(x, !!old.querySelector(".bestb")), was = old.classList.contains("sel"); t.classList.add("still");
    const pr = t.querySelector(".c-pr"); if (pr) { const f = pr.cloneNode(); f.textContent = money(x.r.low); pr.replaceWith(f); }
    const oph = old.querySelector(".ph"); if (oph) t.querySelector(".ph")?.replaceWith(oph);   // keep the loaded photo: a new <img> blinks while it decodes
    if (was) { t.classList.add("sel"); t.setAttribute("aria-expanded", true); }
    old.replaceWith(t); if (was) open(x, true); };
  for (const x of priced) grid.append(tile(x, x.r === best));
  if (OPEN_REQ) { const { m, k } = OPEN_REQ; OPEN_REQ = null;
    const x = priced.find((y) => y.m.id === m && (y.allKey === k || y.allKey.split(/[:+]/).includes(k))) || priced.find((y) => y.m.id === m);
    const t = x && [...grid.children].find((c) => c.dataset.key === `${x.m.id}|${x.allKey}`);
    if (t) setTimeout(() => { t.click(); t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 300); }
  for (const x of waiting) { const t = routeTile(x.r, false, () => {}); sharedTag(t, x.m); dayChips(t, x);
    t.append(h("div", { class: "c-wait" }, x.m.status === "pending"
      ? [h("div", { class: "g-k" }, "待信箱驗證"), h("div", { style: "display:flex;gap:6px;margin-top:6px" }, h("button", { class: "btn", style: "flex:1", onclick: async (e) => { const b = e.currentTarget; b.disabled = true; try { await api(`/api/modules/${x.m.id}/resend`, { method: "POST", id: x.m.id }); toast("驗證信已重新寄出。"); } catch (er) { toast(er.message, true); } b.disabled = false; } }, "重寄驗證信"), del(x.m, "刪除", x.r.key))]
      : [h("div", { class: "g-k" }, "首次查價進行中・約 10 分鐘"), h("div", { style: "display:flex;gap:6px;margin-top:6px" }, h("button", { class: "btn", style: "flex:1", onclick: () => edit(x.m, x.r.key) }, "編輯"), del(x.m, "刪除", x.r.key))]));
    t.dataset.key = `${x.m.id}|${x.r.key}`; grid.append(t); }
  sortable(grid);
  // the "add" tile is a card like the others: a dotted route where a photo would be, then a short invitation
  const addArt = h("div", { class: "a-art" }); addArt.innerHTML = `<svg viewBox="0 0 260 150" preserveAspectRatio="xMidYMid meet"><path d="M30 118 C 90 40, 170 30, 230 70" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.6" stroke-dasharray="3 8" stroke-linecap="round"/><circle cx="30" cy="118" r="4" fill="currentColor" fill-opacity=".45"/><circle cx="230" cy="70" r="5" fill="none" stroke="currentColor" stroke-width="1.6"/><g transform="translate(118 36) rotate(70 12 12)" fill="currentColor">${PLANE}</g></svg>`;
  grid.append(h("button", { class: "g-add", onclick: () => openPanel({}) }, addArt,
    h("div", { class: "a-in" }, h("b", {}, "下一個目的地"), h("small", {}, "寫下想去的城市與天數，未來一年的每一天都替你看著。"), h("span", { class: "a-btn" }, "＋ 新增航線"))));
  sum.replaceChildren(h("span", {}, h("b", {}, items.length), " 條航線"), h("span", {}, "下次查價 ", h("b", {}, nextRun())), h("span", {}, "每日查價 4 次"));
  const promo = h("div", {});
  $app.replaceChildren(h("section", { id: "routes" }, h("h2", {}, planeIcon(), "正在等待的航線"), h("div", { class: "h2s" }, "依低於平時的程度排列，越前面越值得出發"), grid, slot), promo, ...siteFoot());
  promos().then((n) => n && promo.replaceWith(n)).catch(() => {});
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
  // place picker shared by departure and destination: search (city, country, nickname or code), or pick a country
  // and tick its airports — with a map for every country that has one. Holds city names; codes via codeOf.
  const codeOf = {}; for (const list of Object.values(mt.places)) for (const [city, code] of list) codeOf[city] = code;
  const cityOfCode = Object.fromEntries(Object.entries(codeOf).map(([city, code]) => [code, city]));
  function makePicker({ init = [], empty, placeholder, onChange, maxPick = 99, priced = true, noun = "目的地" }) {
    let sel = [...init];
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
    function pick(city) { if (!sel.includes(city)) { if (sel.length >= maxPick) return toast(`最多選 ${maxPick} 個`, true); sel.push(city); } dests.value = ""; drawMenu(); drawPicked(); drawCities(); onChange?.(); dests.focus(); }
    const dests = inp("", { placeholder, autocomplete: "off", oninput: () => drawMenu(), onblur: () => menu.classList.remove("on"), onfocus: () => drawMenu(),
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); const l = suggest(dests.value), v = dests.value.trim(); if (l.length) pick(l[0].city); else if (/^[A-Za-z]{3}$/.test(v)) pick(v.toUpperCase()); } else if (e.key === "Escape") { dests.value = ""; drawMenu(); e.stopPropagation(); } } });
    const country = h("select", { class: "in", onchange: () => drawCities() }, h("option", { value: "" }, "選擇國家"), Object.keys(mt.places).map((n) => h("option", { value: n }, n)));
    function drawPicked() { picked.replaceChildren(h("span", { class: "plab" }, "已選"), ...sel.map((d) => h("span", { class: "chip pri", title: "點一下移除", onclick: () => { sel = sel.filter((x) => x !== d); drawPicked(); drawCities(); onChange?.(); } }, `${d}${codeOf[d] ? " " + codeOf[d] : ""} ✕`))); picked.style.display = sel.length ? "" : "none"; }
    const pickCity = (city) => { if (!sel.includes(city) && sel.length >= maxPick) return toast(`最多選 ${maxPick} 個`, true); sel = sel.includes(city) ? sel.filter((x) => x !== city) : [...sel, city]; drawPicked(); drawCities(); onChange?.(); };
    // which map shows which destination country
    const MAPOF = { 台灣: "ea", 日本: "jp", 韓國: "kr", 中國: "ea", 香港: "ea", 澳門: "ea", 蒙古: "ea", 泰國: "sea", 越南: "sea", 新加坡: "sea", 馬來西亞: "sea", 印尼: "sea", 菲律賓: "sea", 柬埔寨: "sea", 寮國: "sea", 緬甸: "sea",
      哈薩克: "cs", 烏茲別克: "cs", 吉爾吉斯: "cs", 塔吉克: "cs", 斯里蘭卡: "cs", 印度: "cs", 尼泊爾: "cs", 馬爾地夫: "cs", 不丹: "cs", 土耳其: "me", 阿聯: "me", 卡達: "me", 以色列: "me", 約旦: "me", 埃及: "me", 摩洛哥: "me", 南非: "me", 肯亞: "me", 喬治亞: "me", 亞美尼亞: "me", 亞塞拜然: "me",
      美國: "am", 加拿大: "am", 墨西哥: "am", 巴西: "am", 阿根廷: "am", 秘魯: "am", 智利: "am", 澳洲: "oc", 紐西蘭: "oc", 關島: "oc", 帛琉: "oc" };
    for (const k of ["英國", "法國", "德國", "義大利", "西班牙", "葡萄牙", "荷蘭", "比利時", "瑞士", "奧地利", "捷克", "匈牙利", "波蘭", "希臘", "克羅埃西亞", "蒙特內哥羅", "塞爾維亞", "阿爾巴尼亞", "冰島", "挪威", "瑞典", "丹麥", "芬蘭", "愛爾蘭"]) MAPOF[k] = "eu";
    const MAPS = {}; const mapLoad = (k) => (MAPS[k] ||= import(`/map-${k}.js`)); const jpLoad = () => mapLoad("jp");
    async function drawCities() {
      const list = mt.places[country.value] || [];
      const tile = ([city, code], note) => h("button", { type: "button", class: "ctile" + (sel.includes(city) ? " on" : ""), title: note || "", onclick: () => pickCity(city) }, h("b", {}, city, h("em", {}, code)), note ? h("small", {}, note) : null);
      const mk = MAPOF[country.value];
      if (!mk) return cityBox.replaceChildren(...(list.length ? [h("div", { class: "cgrid" }, list.map((x) => tile(x)))] : []));
      const { AIRPORTS, REGIONS } = await mapLoad(mk);
      if (mk !== "jp") return cityBox.replaceChildren(h("button", { type: "button", class: "mapbtn", onclick: () => openMap(mk) }, h("span", { class: "mapico" }), h("span", {}, h("b", {}, "在地圖上選擇"), h("small", {}, priced ? "查看各機場位置與目前票價" : "查看各機場位置")), h("i", { class: "chev", style: "transform:rotate(-90deg)" })),
        h("div", { class: "cgrid", style: "margin-top:12px" }, list.map((x) => tile(x, AIRPORTS[x[1]]?.note))));
      cityBox.replaceChildren(h("button", { type: "button", class: "mapbtn", onclick: () => openMap("jp") }, h("span", { class: "mapico" }), h("span", {}, h("b", {}, "在地圖上選擇"), h("small", {}, priced ? "依地區查看各機場位置與目前票價" : "依地區查看各機場位置")), h("i", { class: "chev", style: "transform:rotate(-90deg)" })),
        ...REGIONS.map((r) => { const xs = list.filter(([, code]) => AIRPORTS[code]?.r === r); return xs.length ? h("div", { class: "creg" }, h("div", { class: "creg-h" }, r), h("div", { class: "cgrid" }, xs.map((x) => tile(x, AIRPORTS[x[1]].note)))) : null; }).filter(Boolean));
    }
    async function openMap(mk = "jp") {
      const M = await mapLoad(mk), { W, H, SHAPES, AIRPORTS, REGIONS } = M, INSETS = M.INSETS || (M.INSET ? [[...M.INSET, "沖繩・先島群島"]] : []), INSET = INSETS[0] || [[0, 0], [0, 0]];
      const COL = M.COLORS || { 北海道: "#3b82c4", 東北: "#2a9d8f", 關東: "#e76f51", 中部: "#8a5cf6", 關西: "#e0a100", 中國: "#d6336c", 四國: "var(--pos)", 九州: "#f08c00", 沖繩: "#0aa2c0" };
      const byCode = Object.fromEntries(Object.values(mt.places).flatMap((l) => l.map(([city, code]) => [code, city]))), codes = Object.keys(AIRPORTS).filter((c) => byCode[c]);
      const short = (c) => byCode[c].replace(/（.*）/, ""), isOn = (c) => sel.includes(byCode[c]);
      const price = (code) => { const rs = Object.values(DATA.routes).filter((r) => r.spec?.d === code && r.low != null); return rs.length ? Math.min(...rs.map((r) => r.low)) : null; };
      const NS = "http://www.w3.org/2000/svg", sv = (t, a = {}) => { const e = document.createElementNS(NS, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
      const svg = sv("svg", { viewBox: `0 0 ${W} ${H}`, class: "jpmap" });
      const defs = sv("defs"); defs.innerHTML = '<pattern id="jpdots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.1" fill="#c9d8ea"/></pattern><filter id="jpsh" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#1e3c64" flood-opacity=".16"/></filter>';
      svg.append(defs, sv("rect", { x: -400, y: -400, width: W + 800, height: H + 800, fill: "url(#jpdots)", opacity: .7 }));
      if (M.CONTEXT) svg.append(sv("path", { d: M.CONTEXT, class: "ctx" }));
      for (const [[x0, y0], [x1, y1], name] of INSETS) { svg.append(sv("rect", { x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: 14, class: "inset" })); const t = sv("text", { x: x0 + 12, y: y0 + 18, class: "inset-t" }); t.textContent = name; svg.append(t); }
      const landG = sv("g", { class: "landg", filter: "url(#jpsh)" }); svg.append(landG);
      if (M.ORIGIN) { const o = sv("g", { class: "orig", transform: `translate(${M.ORIGIN.x},${M.ORIGIN.y})` }); const t = sv("text", { x: 0, y: -14, "text-anchor": "middle" }); t.textContent = "台北出發"; o.append(sv("path", { d: "M0 -7 L2 -2 L7 -2 L3 1.2 L4.6 6.5 L0 3.4 L-4.6 6.5 L-3 1.2 L-7 -2 L-2 -2 Z" }), t); svg.append(o); }
      const prefEl = {}; SHAPES.forEach(([r, d, id], i) => { const el = sv("path", { d, "data-r": r, class: "pref r-" + r, style: `--c:${COL[r]};animation-delay:${Math.min(i, 46) * 8}ms` }); (prefEl[id] ||= []).push(el); landG.append(el); });
      const LBL = { NRT: [10, -8, "start"], HND: [-10, 4, "end"], IBR: [10, -2, "start"], KIX: [10, 8, "start"], UKB: [10, -8, "start"], NGO: [10, -4, "start"], OKJ: [8, -12, "start"], HIJ: [-10, 0, "end"],
        TAK: [0, -11, "middle"], TKS: [10, 6, "start"], MYJ: [0, 18, "middle"], KCZ: [0, 19, "middle"], KKJ: [10, -8, "start"], FUK: [0, -12, "middle"], HSG: [-10, -6, "end"], NGS: [-10, 10, "end"],
        OIT: [10, 2, "start"], KMJ: [10, 10, "start"], KMI: [10, 6, "start"], KOJ: [-10, 8, "end"], OKA: [10, 0, "start"], SHI: [0, -11, "middle"], ISG: [0, 19, "middle"] };
      const dots = {}, toggle = (c) => { pickCity(byCode[c]); paint(); };
      for (const code of codes) { const a = AIRPORTS[code];
        const g = sv("g", { "data-r": a.r, class: "apt r-" + a.r, transform: `translate(${a.x},${a.y})`, tabindex: 0 }); g.style.setProperty("--d", `${Math.round(a.y)}ms`);
        const [lx, ly, an] = (mk === "jp" ? LBL[code] : a.l) || [10, 0, "start"], lbl = sv("text", { x: lx, y: ly + 4, "text-anchor": an, class: "albl" }); lbl.textContent = short(code);
        const ck = sv("path", { d: "M-3.6 0.2 L-1 2.8 L3.8 -2.4", class: "ckm" }); g.append(sv("circle", { r: 14, class: "halo", fill: COL[a.r] }), sv("circle", { r: 6.5, fill: COL[a.r], class: "dot" }), ck, lbl);
        g.addEventListener("mouseenter", () => { if (!region) info(code); }); g.addEventListener("click", () => { toggle(code); if (!region) info(code); });
        g.addEventListener("keydown", (e) => { if (e.key === "Enter") g.dispatchEvent(new Event("click")); });
        dots[code] = g; svg.append(g); }
      // camera: animate the viewBox to a region and back
      let vb = [0, 0, W, H], anim = 0;
      const zoomTo = (to) => { const from = [...vb], t0 = performance.now(), id = ++anim; const step = (t) => { if (id !== anim) return; const k = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - k, 3); vb = from.map((v, i) => v + (to[i] - v) * e); svg.setAttribute("viewBox", vb.join(" ")); svg.style.setProperty("--z", W / vb[2]); if (k < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); };
      const boxOf = (r) => {
        if (mk !== "jp") { const pts = codes.filter((c) => AIRPORTS[c].r === r).map((c) => AIRPORTS[c]); const inIns = INSETS.find(([[a, b], [c, d]]) => pts.length && pts.every((p) => p.x >= a && p.x <= c && p.y >= b && p.y <= d));
          if (inIns) { const [[a, b], [c, d]] = inIns; return [a - 10, b - 10, c - a + 20, d - b + 20]; }
          const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), s2 = Math.max((x1 - x0 + 160) / W, (y1 - y0 + 160) / H, 0.3), cw = W * s2, ch = H * s2;
          return [(x0 + x1) / 2 - cw / 2, (y0 + y1) / 2 - ch / 2, cw, ch]; }
  if (r === "沖繩") return [INSET[0][0] - 10, INSET[0][1] - 10, INSET[1][0] - INSET[0][0] + 20, INSET[1][1] - INSET[0][1] + 20];
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [rr, , id] of SHAPES) if (rr === r) for (const el of prefEl[id]) { const b = el.getBBox(); if (b.y > INSET[0][1] && b.x > INSET[0][0]) continue; x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); }
        const pad = 40, w = x1 - x0 + pad * 2, h = y1 - y0 + pad * 2, s = Math.max(w / W, h / H, 0.28); const cw = W * s, ch = H * s; return [(x0 + x1) / 2 - cw / 2, (y0 + y1) / 2 - ch / 2, cw, ch]; };
      const side = h("div", { class: "mside" }), legend = h("div", { class: "mleg" }), crumb = h("div", { class: "mcrumb" });
      let region = null;
      const mark = (cls, test) => svg.querySelectorAll(".pref,.apt").forEach((e) => e.classList.toggle(cls, test(e.dataset.r)));
      const focus = (r) => { region = r; svg.classList.toggle("focus", !!r); mark("fr", (x) => x === r); zoomTo(r ? boxOf(r) : [0, 0, W, H]); paint(); if (r) list(r); else info(sel.map(CODE_OF).find((c) => dots[c]) || (dots.CTS ? "CTS" : codes[0])); };
      const list = (r) => { const cs = codes.filter((c) => AIRPORTS[c].r === r), all = cs.every(isOn);
        side.replaceChildren(h("div", { class: "mhead", style: `--c:${COL[r]}` }, h("div", { class: "mreg" }, `${cs.length} 座機場`), h("div", { class: "mcity" }, r)),
          h("div", { class: "mlist" }, cs.map((c) => { const p = price(c), [pref, ap] = AIRPORTS[c].note.split("・");
            return h("button", { type: "button", class: "mrow" + (isOn(c) ? " on" : ""), onmouseenter: () => dots[c].classList.add("hov"), onmouseleave: () => dots[c].classList.remove("hov"), onclick: () => { toggle(c); list(r); } },
              h("span", { class: "ck" }, "✓"), h("span", { class: "mt" }, h("b", {}, short(c), h("em", {}, c)), h("small", {}, `${pref}・${ap}`)), priced ? h("span", { class: "mp" + (p ? " has" : "") }, p ? money(p) : "—") : null); })),
          h("div", { style: "display:flex;gap:8px;margin-top:12px" }, h("button", { class: "btn", style: "flex:1;justify-content:center", onclick: () => { for (const c of cs) if (all ? isOn(c) : !isOn(c)) pickCity(byCode[c]); paint(); list(r); } }, all ? "全部取消" : `全選 ${r}`),
            h("button", { class: "btn", onclick: () => focus(null) }, "返回全圖"))); };
      const info = (code) => { const a = AIRPORTS[code], city = byCode[code], p = price(code), on = isOn(code), [pref, ap] = a.note.split("・");
        side.replaceChildren(h("div", { class: "mhead", style: `--c:${COL[a.r]}` }, h("div", { class: "mreg" }, a.r, "地區"), h("div", { class: "mcity" }, short(code), h("em", {}, code)), h("div", { class: "mnote" }, pref, h("span", {}, ap))),
          priced ? h("div", { class: "mprice" + (p ? " has" : "") }, h("small", {}, "目前最低票價"), h("b", {}, p ? money(p) : "尚未監控"), h("span", {}, p ? "來自看板上已監控的航線" : "加入後下次查價即有報價")) : null,
          h("button", { class: "btn " + (on ? "" : "pri"), style: "width:100%;justify-content:center;margin-top:14px", onclick: () => { toggle(code); info(code); } }, on ? `移出${noun}` : `加入${noun}`),
          h("button", { class: "btn", style: "width:100%;justify-content:center;margin-top:8px", onclick: () => focus(a.r) }, `查看${a.r}所有機場`)); };
      // ---- price labels and flight arcs ----
      const opt = { price: priced, arc: priced }, priceOf = price;
      const pg = sv("g", { class: "prices" }), ag = sv("g", { class: "arcs" }); svg.append(ag, pg);
      const O = M.ORIGIN || { x: -60, y: H + 40 };
      const drawExtras = () => {
        pg.replaceChildren(); ag.replaceChildren();
        if (opt.price) { const ps = codes.map(priceOf).filter((x) => x != null), lo = Math.min(...ps), hi = Math.max(...ps);
          for (const c of codes) { const p = priceOf(c); if (p == null) continue; const a = AIRPORTS[c], k = (p - lo) / (hi - lo || 1), g = sv("g", { class: "pz", transform: `translate(${a.x},${a.y})` });
            const t = sv("text", { x: 0, y: 24, "text-anchor": "middle" }); t.textContent = `NT$${Math.round(p / 100) / 10}k`; g.style.setProperty("--k", k); g.append(t); pg.append(g); } }
        if (opt.arc) for (const c of codes) { if (!isOn(c)) continue; const a = AIRPORTS[c], mx = (O.x + a.x) / 2, my = Math.min(O.y, a.y) - Math.abs(a.x - O.x) * 0.25 - 40, d = `M${O.x},${O.y} Q${mx},${my} ${a.x},${a.y}`;
          const path = sv("path", { d, class: "arc" }), plane = sv("path", { d: "M-6,-2 L4,0 L-6,2 L-4,0 Z M-1,0 L-4,-5 L-2,-5 L2,0 L-2,5 L-4,5 Z", class: "plane" });
          const mo = sv("animateMotion", { dur: "2.6s", repeatCount: "indefinite", rotate: "auto", path: d }); plane.append(mo); ag.append(path, plane); }
      };
      let foot = null;
      const paint = () => { drawExtras?.();
        for (const [code, g] of Object.entries(dots)) g.classList.toggle("on", isOn(code));
        for (const els of Object.values(prefEl)) for (const el of els) el.classList.remove("sel");
        for (const c of codes) if (isOn(c)) for (const el of prefEl[AIRPORTS[c].p] || []) el.classList.add("sel");
        if (foot) foot.replaceChildren(h("span", { class: "fl" }, sel.length ? `已選 ${sel.length}` : empty), ...sel.map((c) => { const code = CODE_OF(c), r = code && AIRPORTS[code]?.r;
          return h("button", { type: "button", class: "fchip", style: r ? `--c:${COL[r]}` : "", title: "移除", onclick: () => { pickCity(c); paint(); if (region) list(region); } }, c.replace(/（.*）/, ""), h("i", {}, "✕")); }));
        crumb.replaceChildren(h("button", { class: region ? "" : "on", onclick: () => focus(null) }, mk === "jp" ? "全日本" : "全區"), ...(region ? [h("i", {}, "›"), h("b", {}, region)] : []));
        legend.replaceChildren(...REGIONS.map((r) => { const cs = codes.filter((c) => AIRPORTS[c].r === r), n = cs.filter(isOn).length;
          return h("button", { type: "button", class: "lg" + (n ? " has" : "") + (region === r ? " on" : ""), style: `--c:${COL[r]}`, onmouseenter: () => { svg.classList.add("dimming"); mark("dr", (x) => x === r); }, onmouseleave: () => svg.classList.remove("dimming"), onclick: () => focus(region === r ? null : r) },
            h("i"), r, h("span", {}, n ? `${n}/${cs.length}` : cs.length)); })); };
      const box = h("div", { class: "modal on mapmodal" }), bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" }), shut = () => { box.remove(); bg.remove(); };
      bg.onclick = shut;
      const q = h("input", { class: "in msearch", placeholder: "搜尋機場", oninput: () => { const v = q.value.trim(); for (const [c, g] of Object.entries(dots)) g.classList.toggle("hit", !!v && (byCode[c].includes(v) || c.includes(v.toUpperCase()) || AIRPORTS[c].note.includes(v))); svg.classList.toggle("searching", !!v); },
        onkeydown: (e) => { if (e.key === "Enter") { const c = Object.keys(dots).find((k) => dots[k].classList.contains("hit")); if (c) { toggle(c); info(c); } } } });
      box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, M.TITLE || "日本機場地圖"), crumb, q, h("span", { class: "sp", style: "flex:1" }), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")),
        h("div", { class: "mbody" }, h("div", { class: "mwrap" }, svg), h("div", { class: "mcol" }, legend, side)),
        h("div", { class: "pf" }, h("div", { class: "fsel" }), h("button", { class: "btn pri", onclick: shut }, "完成")));
      foot = box.querySelector(".fsel");
      document.body.append(bg, box); paint(); info(sel.map(CODE_OF).find((c) => dots[c]) || (dots.CTS ? "CTS" : codes[0]));
    }
    const CODE_OF = (city) => Object.values(mt.places).flat().find(([c]) => c === city)?.[1];
    drawPicked();
    return { picked, cityBox, row: h("div", { class: "drow" }, h("div", { style: "position:relative" }, dests, menu), country),
      get: () => sel, set: (l) => { sel = [...l]; drawPicked(); drawCities(); onChange?.(); } };
  }
  const D = makePicker({ init: c.dests || [], empty: "尚未選擇目的地", placeholder: "搜尋城市或機場", onChange: () => count() });
  const O = makePicker({ init: (c.origins || []).map((x) => cityOfCode[x] || x), empty: "尚未選擇出發地", placeholder: "搜尋城市或機場", maxPick: mt.limits.origins || 4, priced: false, noun: "出發地", onChange: () => count() });
  const origins = { get: () => O.get().map((x) => codeOf[x] || x) };
  const merge = toggleSw("同城合併比價", "同一城市的不同機場（如東京成田與羽田），以及不同的旅遊天數，合為一張卡片，顯示其中最便宜的組合；詳細頁可再依天數篩選。關閉時，每條航線各自一張卡片。", c.merge !== false, () => {});
  const jaw = toggleSw("允許異地返程", "出發地選了兩個以上的機場時，去程與回程可以是不同機場（例如桃園出發、松山返回），所有組合一併比價。只選一個出發機場時不影響。", !!c.open_jaw, () => count());
  // trip length: a grid of day counts. One click = that length; a second click = the range between the two.
  const d0 = (c.days || [7]).slice().sort((x, y) => x - y), DMAX = Math.max(30, d0.at(-1)), SPAN = mt.limits.days - 1;
  let lo = d0[0], hi = d0[0] === 0 ? 0 : Math.min(d0.at(-1), d0[0] + SPAN), dsel = [], fresh = true;
  const dLab = h("b", { class: "dlab" }), dGrid = h("div", { class: "dgrid" });
  function drawDays() {
    dsel = lo === 0 ? [0] : Array.from({ length: hi - lo + 1 }, (_, k) => lo + k);
    dLab.textContent = lo === 0 ? "單程" : lo === hi ? `${lo} 天` : `${lo}–${hi} 天`;
    dGrid.querySelectorAll("button").forEach((b) => { const n = +b.dataset.n; b.className = n === 0 ? (lo === 0 ? "on ow" : "ow") : lo && n >= lo && n <= hi ? "on" + (n === lo ? " a" : "") + (n === hi ? " z" : "") : ""; b.setAttribute("aria-pressed", b.classList.contains("on")); });
  }
  const pickDay = (n) => {
    if (n === 0) { lo = hi = 0; fresh = true; }
    else if (!fresh && lo > 0 && lo === hi && n !== lo && Math.abs(n - lo) <= SPAN) { [lo, hi] = [Math.min(lo, n), Math.max(lo, n)]; fresh = true; }
    else { lo = hi = n; fresh = false; }
    drawDays(); count();
  };
  dGrid.append(...Array.from({ length: DMAX }, (_, k) => h("button", { type: "button", "data-n": k + 1, onclick: () => pickDay(k + 1) }, k + 1)), h("button", { type: "button", "data-n": 0, onclick: () => pickDay(0) }, "單程"));
  const dBox = dGrid;
  drawDays();
  // recipients: one address at a time, shown masked and collapsed to a count
  let mails = [...cur.emails.to];
  if (!edit && !mails.length && ME?.email) mails = [ME.email];   // Google address: verified, no confirmation mail
  const mask = (m) => { if (m.includes("•")) return m; const [u, d] = m.split("@"); return `${u.slice(0, 2)}•••@${d}`; };
  const mList = h("div", { class: "chips" }), mSum = h("button", { type: "button", class: "msum" }), mIn = h("input", { class: "in", placeholder: "新增 EMAIL", inputmode: "email", autocomplete: "email" });
  let mOpen = mails.length <= 1;
  const drawMails = () => {
    mSum.replaceChildren(h("b", {}, `${mails.length} 位收件人`), h("i", { class: "chev" + (mOpen ? " up" : "") })); mSum.style.display = mails.length > 1 ? "" : "none";
    mList.style.display = mOpen && mails.length ? "" : "none";
    mList.replaceChildren(...mails.map((m) => h("span", { class: "chip pri", title: m, style: "text-transform:none", onclick: () => { mails = mails.filter((x) => x !== m); drawMails(); } }, `${mask(m)} ✕`)));
  };
  mSum.onclick = () => { mOpen = !mOpen; drawMails(); };
  const addMail = () => { const parts = split(mIn.value); if (!parts.length) return true; for (const m of parts) { if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m)) { mIn.classList.add("bad"); return false; } if (mails.length >= mt.limits.emails) { toast(`最多 ${mt.limits.emails} 位收件人`, true); return false; } if (!mails.includes(m.toLowerCase())) mails.push(m.toLowerCase()); } mIn.value = ""; mIn.classList.remove("bad"); mOpen = true; drawMails(); return true; };
  mIn.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addMail(); } }); mIn.addEventListener("input", () => mIn.classList.remove("bad"));
  const email = { get value() { addMail(); return mails.join(","); } };
  // the panel shows one row; the list lives in a dialog
  const mailBox = h("button", { type: "button", class: "msum", style: "margin:0" });
  const drawRow = () => mailBox.replaceChildren(h("b", { style: "text-transform:none" }, mails.length === 1 && mails[0] === ME?.email ? `通知寄到 ${ME.email}` : mails.length ? `${mails.length} 位收件人` : "不寄送通知（僅在看板查看）"), h("span", { class: "muted", style: "margin-left:auto;font-size:12.5px" }, "管理"), h("i", { class: "chev", style: "transform:rotate(-90deg);margin-left:6px" }));
  mailBox.onclick = () => {
    const box = h("div", { class: "modal on dlg", style: "max-width:400px;height:max-content;inset:0" }), shut = () => { if (!addMail()) return; box.remove(); bg.remove(); drawRow(); }, bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30", onclick: () => shut() });
    mOpen = true; mSum.style.display = "none"; drawMails(); mSum.style.display = "none";
    box.append(h("div", { class: "ph" }, h("b", { style: "font-size:15px" }, "通知對象"), h("button", { class: "btn ico", onclick: shut, "aria-label": "關閉" }, "✕")),
      h("div", { style: "padding:16px" }, mList, h("div", { style: "display:grid;grid-template-columns:1fr 72px;gap:8px;margin-top:8px" }, mIn, h("button", { type: "button", class: "btn", onclick: addMail }, "新增")),
        h("div", { class: "hint", style: "margin-top:8px;color:var(--text-muted)" }, `最多 ${mt.limits.emails} 位。登入的 Google 信箱免驗證；其他信箱須完成驗證，才會開始收到通知。`),
        h("div", { style: "display:flex;justify-content:flex-end;margin-top:14px" }, h("button", { class: "btn pri", onclick: shut }, "完成"))));
    document.body.append(bg, box); mIn.focus();
  };
  drawRow();
  drawMails();
  // airlines: any / only these / exclude these
  let als = [...(c.airlines || [])];
  const alBox = h("div", { class: "chips", style: "margin-top:8px" });
  // airlines: all / full-service only / custom (fly with or avoid the ones picked)
  const alName = Object.fromEntries(mt.airlines), groups = mt.airline_groups || [["全部", mt.airlines.map(([c]) => [c])]];
  const lcc = groups.flatMap(([, l]) => l.filter((x) => x[1]).map(([c]) => c));
  const m0 = c.airline_mode || "any", top0 = m0 === "any" ? "any" : m0 === "exclude" && als.length >= 10 && als.every((x) => lcc.includes(x)) ? "fsc" : "custom";   // older saves excluded a shorter LCC list
  const alMode = seg([["any", "全部航空"], ["fsc", "排除廉航"], ["custom", "自訂"]], top0, false, () => drawAl());
  const alSub = seg([["only", "只搭乘"], ["exclude", "不搭乘"]], m0 === "exclude" && top0 === "custom" ? "exclude" : "only", false, () => drawAl());
  alSub.classList.add("sm");
  const alGet = () => { const t = alMode.get(); return t === "any" ? ["any", []] : t === "fsc" ? ["exclude", lcc] : [alSub.get(), als]; };
  function drawAl() {
    const t = alMode.get();
    if (t !== "custom") return alBox.replaceChildren(h("div", { class: "alsum" }, t === "fsc" ? `已排除虎航、樂桃、酷航、亞洲航空等 ${lcc.length} 家廉價航空` : "所有航空公司皆納入比價"));
    alBox.replaceChildren(alSub, ...groups.map(([g, list]) => h("div", { class: "alg" }, h("div", { class: "alg-h" }, g), h("div", { class: "alg-l" }, list.filter(([code]) => alName[code]).map(([code, low]) =>
      h("button", { type: "button", class: "alc" + (als.includes(code) ? " on" : ""), onclick: () => { als = als.includes(code) ? als.filter((x) => x !== code) : [...als, code]; drawAl(); } }, alName[code], h("em", {}, low ? `${code}・廉航` : code)))))),
      h("div", { class: "alsum" }, als.length ? `${alSub.get() === "only" ? "只搭乘" : "不搭乘"} ${als.length} 家` : "尚未選擇航空公司"));
  }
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
  const read = () => ({ name: edit && name.value.trim() === cur.name && D.get().join() !== (c.destinations || []).join() ? "" : name.value.trim(), emails: { to: split(email.value), cc: split(cc.value), bcc: split(bcc.value) },
    config: { dests: D.get(), origins: origins.get(), open_jaw: jaw.get(), merge: merge.get(), days: dsel, time: time.get(), stops: stops.get(), cabin: cabin.get(), weekdays: wd.get().map(Number),
      airline_mode: alGet()[0], airlines: alGet()[1], max_hours: maxH.value, adults: adults.value, date_from: from.value, date_to: to.value, target: target.value, cap: cap.value, rules: { z: z.value, pct: pct.value, renotify: ren.value } },
    mail: { sender_name: sender.value, subject: subject.value, sort_by: sort.get(), max_items: maxItems.value, layout: layout.get(), fields: [...fields.querySelectorAll(".pri")].map((x) => x.dataset.v) } });
  // spell out exactly which routes will be created, so multi-select origins or mixed airports are never a surprise
  const rprev = h("div", { class: "rprev" });
  function count() {
    const b = read().config, CODE = Object.fromEntries(Object.values(mt.places).flatMap((l) => l)), NAME = Object.fromEntries(Object.values(mt.places).flatMap((l) => l.map(([c, k]) => [k, c.replace(/（.*）/, "")])));
    const nm = (x) => NAME[x] || x;
    const codes = [...new Set(b.dests.flatMap((d) => (mt.aliases[d] || [d]).map((c) => CODE[c] || (/^[A-Z]{3}$/.test(c) ? c : null)).filter(Boolean)))];
    const days = b.days.map(Number), list = [];
    for (const d of codes) for (const o of b.origins) for (const r of b.origins) for (const n of days) {
      if (o === d || (n === 0 && r !== o) || (r !== o && !b.open_jaw)) continue;
      list.push(n ? `${nm(o)} → ${nm(d)} → ${nm(r)}・${n} 天` : `${nm(o)} → ${nm(d)}・單程`); }
    const k = list.length, over = k > mt.limits.keys;
    counter.textContent = k ? `將建立 ${k} 條航線` : !b.origins.length ? "尚未選擇出發地" : "尚未選擇目的地"; counter.style.color = over ? "#b71c1c" : "";
    rprev.replaceChildren(...(k > 1 ? [h("div", { class: "rprev-h" }, `將建立 ${k} 條航線${over ? `（上限 ${mt.limits.keys}）` : ""}`), h("div", { class: "rprev-l" }, list.slice(0, 8).map((t) => h("span", {}, t)), k > 8 ? h("span", { class: "muted" }, `…另 ${k - 8} 條`) : null)] : []));
  }
  const fail = (e) => { errBox.replaceChildren(h("div", { class: "note", style: "background:var(--err-bg);color:var(--err-text)" }, e.message)); errBox.scrollIntoView({ block: "nearest" }); };
  const act = async (fn, okText) => { try { await fn(); closePanel(); toast(okText); await refresh(); } catch (e) { fail(e); } };
  const save = h("button", { class: "btn pri", onclick: async () => { save.disabled = true; try {
    if (edit) { await api(`/api/modules/${id}`, { method: "PUT", id, body: read() }); closePanel(); toast("設定已儲存。"); }
    else { const r = await api("/api/modules", { method: "POST", body: read() }); store.add(r.id, r.token); closePanel(); toast(r.active ? "航線已建立，開始查價。" : r.mailed ? "航線已建立，請至信箱完成驗證以啟動監控。" : "航線已建立，但驗證信寄送失敗，請稍後重寄。", !r.mailed); }
    await refresh(); } catch (e) { fail(e); } finally { save.disabled = false; } } }, edit ? "儲存設定" : "開始監控");
  let sure = false;
  $panel.replaceChildren(
    
    h("div", { class: "ph" }, h("b", {}, edit ? "編輯航線" : "新增航線"), h("button", { class: "btn ico", onclick: closePanel, "aria-label": "關閉" }, "✕")),
    h("div", { class: "pb" },
      h("div", { class: "fld" }, h("label", {}, "出發地"), O.picked, O.row, O.cityBox, jaw),
      h("div", { class: "fld" }, h("label", {}, "目的地"), D.picked, D.row, D.cityBox,
        merge),
      h("div", { class: "fld" }, h("label", { style: "display:flex;align-items:baseline;justify-content:space-between" }, "旅遊天數", dLab), dBox),
      h("div", { class: "fld" }, h("label", {}, "航空公司"), alMode, alBox),
      h("div", { class: "fld" }, h("label", {}, "通知對象", h("span", { class: "muted", style: "font-weight:500;font-size:12px;margin-left:6px" }, "選填")), mailBox),
      h("details", { class: "fold" }, h("summary", {}, "進階條件"), row("時段", time), row("轉機", stops), row("艙等", cabin), row("星期", wd), row("飛行上限", maxH), row("大人", adults), row("最早出發", from), row("最晚出發", to), row("目標價", target), row("價格上限", cap), row("名稱", name),
        h("div", { class: "hint" }, "時段僅適用於去程起飛時間；飛行上限為單程含轉機之總時數。")),
      h("details", { class: "fold" }, h("summary", {}, "通知規則"), row("歷史低點", z), h("div", { class: "hint" }, "票價低於該出發日歷史平均達指定標準差時通知。"), row("便宜日", pct), h("div", { class: "hint" }, "票價進入全年最低指定百分比，且創近 30 日新低時通知。"), row("再次通知", ren), h("div", { class: "hint" }, "已通知之出發日，須再下降指定百分比才會再次通知。")),
      h("details", { class: "fold" }, h("summary", {}, "信件內容"), row("版面", layout), row("排序", sort), row("主旨", subject), h("div", { class: "hint" }, "可用變數：{count} 筆數、{top_country} 最低價國家、{top_price} 最低價、{module} 名稱、{date} 日期"), row("每封筆數", maxItems), row("寄件名稱", sender), row("副本", cc), row("密件副本", bcc),
        h("div", { style: "margin-top:10px;font-size:12.5px;font-weight:600;color:var(--text-muted)" }, "顯示欄位"), h("div", { style: "margin-top:8px" }, fields),
        h("div", { style: "margin-top:12px" }, h("button", { class: "btn", onclick: async () => { try { const b = read(); const r = await api("/api/preview", { method: "POST", body: { name: b.name, mail: b.mail } }); preview(r); } catch (e) { fail(e); } } }, "預覽信件"))),
      edit ? h("div", { class: "fld" }, h("label", {}, "管理這個監控"), h("div", { style: "display:flex;flex-wrap:wrap;gap:8px" },
        cur.status !== "pending" ? h("button", { class: "btn", onclick: () => act(() => api(`/api/modules/${id}/status`, { method: "POST", id, body: { status: cur.status === "active" ? "paused" : "active" } }), cur.status === "active" ? "已暫停。" : "已恢復監控。") }, cur.status === "active" ? "暫停監控" : "恢復監控") : null,
        h("button", { class: "btn", onclick: async () => { try { await api(`/api/modules/${id}/testmail`, { method: "POST", id }); toast("測試信已寄出。"); } catch (e) { fail(e); } } }, "寄測試信"),
        h("button", { class: "btn danger", onclick: async () => { if (!(await confirmBox("刪除這組航線？", `「${cur.name}」的 ${(cur.keys || []).length || ""} 條航線將停止查價，價格紀錄與通知設定一併移除，無法復原。`))) return; act(async () => { await api(`/api/modules/${id}`, { method: "DELETE", id }); store.remove(id); }, "航線已刪除。"); } }, "刪除航線"))) : null,
      errBox),
    rprev, h("div", { class: "pf" }, counter, h("span", { class: "sp" }), h("button", { class: "btn", onclick: closePanel }, "取消"), save));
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
  const b = h("button", { class: "btn pri", onclick: async () => { b.disabled = true; try { const r = await run(); box.replaceChildren(h("h1", {}, done(r)), h("p", {}, ""), h("a", { class: "btn", href: "/" }, "回到 SKUMA FLIGHTS")); } catch (e) { b.disabled = false; toast(e.message, true); } } }, btn);
  box.append(b); $app.replaceChildren(box);
}
async function refresh() { await load(); home(); }
async function start() {
  const u = new URL(location.href), q = u.searchParams, hm = location.hash.match(/^#m=([0-9a-f]{16})\.([0-9a-f]{64})$/);
  if (hm) { store.add(hm[1], hm[2]); history.replaceState({}, "", "/"); toast("已取得此航線的管理權限。"); }
  if (u.pathname === "/confirm") return actionPage("確認 EMAIL", "按下按鈕後，就會開始監控機票並寄通知到你的信箱。", "確認並開始監控", () => api("/api/confirm", { method: "POST", body: { t: q.get("t") } }), (r) => `已確認，「${r.name || "監控"}」開始監控。`);
  if (u.pathname === "/quick") { const del = q.get("a") === "delete"; return actionPage(del ? "刪除監控" : "暫停監控", del ? "刪除後不會再收到通知，而且無法復原。" : "暫停後不會再收到通知，之後可以在網站恢復。", del ? "確認刪除" : "確認暫停",
    () => api("/api/quick", { method: "POST", body: { id: q.get("id"), a: q.get("a"), s: q.get("s") } }), () => (del ? "監控已刪除。" : "監控已暫停。")); }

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
// back from Google's redirect sign-in with an error
{ const q = new URLSearchParams(location.search).get("login"); if (q) { history.replaceState(0, "", location.pathname); addEventListener("load", () => toast(q === "busy" ? "登入次數過於頻繁，請稍後再試" : "Google 登入驗證失敗，請再試一次", true)); } }
