// Site-style demo (version I): live route data, with palette options to compare.
const h = (t, a = {}, ...c) => { const e = document.createElement(t); for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k === "class") e.className = v; else if (k === "style") e.style.cssText = v; else if (k === "html") e.innerHTML = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v); } e.append(...c.flat(9).filter((x) => x != null && x !== false)); return e; };
const money = (n) => "NT$" + Math.round(n).toLocaleString("en-US");
const WD = ["日", "一", "二", "三", "四", "五", "六"];
const D = (s) => new Date(s + "T00:00:00");
const md = (s) => { const d = D(s); return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")}（${WD[d.getDay()]}）`; };
const trip = (s, days) => days ? `${md(s)} → ${md(new Date(+D(s) + days * 864e5).toISOString().slice(0, 10))}` : md(s);

async function load() {
  try {
    const j = await (await fetch("/api/mine")).json();
    return j.routes.filter((r) => r.low != null).map((r) => {
      const prices = r.spark ? JSON.parse(r.spark) : [], deps = r.spark_d ? JSON.parse(r.spark_d) : [];
      return { place: r.place, spec: r.spec, low: r.low, avg: r.avg, dep: r.low_dep, prices, deps };
    }).sort((a, b) => (a.low - a.avg) / a.avg - (b.low - b.avg) / b.avg);
  } catch { return []; }
}
function months(r) {
  const now = new Date(), out = [];
  for (let i = 0; i < 12; i++) out.push({ y: now.getFullYear() + Math.floor((now.getMonth() + i) / 12), m: (now.getMonth() + i) % 12, p: null });
  r.prices.forEach((p, i) => { if (p == null) return; const d = D(r.deps[i]), o = out.find((x) => x.y === d.getFullYear() && x.m === d.getMonth()); if (o && (o.p == null || p < o.p)) o.p = p; });
  return out;
}
function bars(r) {
  const ms = months(r), got = ms.filter((x) => x.p != null), lo = Math.min(...got.map((x) => x.p)), hi = Math.max(...got.map((x) => x.p));
  return [h("div", { class: "bars" }, ms.map((x) => x.p == null ? h("i", { class: "none" }) : h("i", { class: x.p === lo ? "lo" : "", style: `height:${18 + ((x.p - lo) / (hi - lo || 1)) * 82}%` }))),
    h("div", { class: "mlab" }, ms.map((x) => h("span", {}, x.m + 1)))];
}
// destination photos (Unsplash, free licence); falls back to clouds
const U = (id, w = 1200) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;
const PHOTO = [[/HND|NRT|TYO/, "photo-1513407030348-c983a97b98d8"], [/PUS/, "photo-1638591751482-1a7d27fcea15"], [/AKJ/, "photo-1738394620508-55f7b4f79a09"], [/CTS|SPK/, "photo-1695059564034-a6f547b330cd"], [/HKD/, "photo-1686672712107-d2d4b269b124"],
  [/FUK/, "photo-1605088298038-2876387a80c1"], [/ICN|GMP|SEL/, "photo-1546874177-9e664107314e"], [/KIX|ITM|UKB|OSA/, "photo-1589452271712-64b8a66c7b71"],
  [/TAS|SKD|BHK/, "photo-1733586092622-1b3201e802a5"], [/CMB/, "photo-1566296314736-6eaac1ca0cb9"]];
const photo = (r, w) => U((PHOTO.find(([re]) => re.test(r.spec.d)) || [0, "photo-1504608524841-42fe6f032b4b"])[1], w);
const HERO = U("photo-1504608524841-42fe6f032b4b", 2000), WING = U("photo-1543797414-a0c3ad076f7c", 1600);
const countUp = (el, to) => { const t0 = performance.now(), from = to * 0.7; const f = (t) => { const k = Math.min(1, (t - t0) / 900), e = 1 - (1 - k) ** 3; el.textContent = money(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); return el; };
const off = (r) => Math.round(((r.avg - r.low) / r.avg) * 100);
const FLAP = "0123456789";
function flap(el, text, delay) {
  const chars = [...text]; el.replaceChildren(...chars.map(() => h("span", { class: "fl" }, " ")));
  chars.forEach((c, i) => { let n = 0; const steps = 6 + ((i * 7) % 9); setTimeout(function step() { el.children[i].textContent = n++ < steps ? FLAP[(Math.random() * FLAP.length) | 0] : c; if (n <= steps) setTimeout(step, 45); }, delay + i * 25); });
  return el;
}
const PLANE = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>';
const planeIcon = (cls = "") => h("i", { class: "pl-ic " + cls, html: `<svg viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(90 12 12)">${PLANE}</g></svg>` });
function flightPath() {
  return h("div", { class: "fpath", html: `<svg viewBox="0 0 1200 260" preserveAspectRatio="none"><path id="fp" d="M-40 230 C 280 40, 760 20, 1240 120" fill="none" stroke="currentColor" stroke-opacity=".35" stroke-width="1.6" stroke-dasharray="3 10" stroke-linecap="round"/>
    <g><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24" fill="currentColor" overflow="visible"><g transform="rotate(90 12 12)">${PLANE}</g></svg>
    <animateMotion dur="14s" repeatCount="indefinite" rotate="auto"><mpath href="#fp"/></animateMotion></g></svg>` });
}

/* palettes: each one is a different idea of where the colour sits (dark/light hero, dark/light body, coloured cards) */
const PALS = [
  ["forest", "深林夜航", "深色首屏・淺色內頁"],
  ["latte", "奶茶晨光", "淺色首屏・深色內頁"],
  ["tea", "奶茶滿版", "奶茶色首屏・米白內頁"],
  ["mist", "霧藍全亮", "全淺色"],
  ["ink", "墨黑全暗", "全深色"],
  ["grove", "森林卡片", "淺色首屏・深綠內頁配米白卡片"],
  ["sage", "鼠尾草", "原本的版本"],
  ["navy", "深藍亮藍", "深藍首屏・亮藍重點・淺灰藍內頁"],
  ["paper", "白與米", "白色首屏・米色內頁"],
];
/* ways to show "this much below the yearly average" */
const MARKS = [["minus", "−38%"], ["arrow", "↘ 線條箭頭"], ["save", "省 38%"], ["trend", "下降折線"]];
let markI = Math.max(0, MARKS.findIndex(([k]) => k === (new URLSearchParams(location.search).get("m") || "arrow")));
const ARROW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4l8 8M12 6v6H6"/></svg>';
const TREND = '<svg viewBox="0 0 22 14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M1 3l6 5 4-3 9 7"/><path d="M15 12h5V7"/></svg>';
// n = percent below average; returns a small inline element in the chosen style
function drop(n) {
  const k = MARKS[markI][0];
  if (k === "minus") return h("span", { class: "drop" }, `−${n}%`);
  if (k === "save") return h("span", { class: "drop" }, `省 ${n}%`);
  return h("span", { class: "drop" }, h("i", { class: "dic", html: k === "arrow" ? ARROW : TREND }), `${n}%`);
}
let palI = Math.max(0, PALS.findIndex(([k]) => k === new URLSearchParams(location.search).get("p"))); if (!new URLSearchParams(location.search).get("p")) palI = PALS.findIndex(([k]) => k === "mist");

function hero(R, best) {
  const clock = h("span", { class: "mono clock" }); const tick = () => { clock.textContent = new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 19) + "  TAIPEI"; }; tick(); setInterval(tick, 1000);
  const deep = R[0];
  return h("header", { class: "hero", style: `--photo:url(${HERO})` }, flightPath(), h("div", { class: "wrap" },
    h("nav", {}, h("div", { class: "brand" }, h("i", { html: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(45 12 12)">${PLANE}</g></svg>` }), "SKUMA FLIGHTS"), clock,
      h("div", { class: "links" }, h("a", { href: "#routes" }, "正在等待的航線"), h("a", { href: "#about" }, "關於")), h("button", { class: "cta" }, "＋ 新增航線")),
    h("div", { class: "hgrid" },
      h("div", {}, h("div", { class: "mono eyebrow rise" }, `boarding soon / ${String(R.length).padStart(3, "0")} routes`),
        h("h1", { class: "rise", style: "animation-delay:.06s" }, "下一趟旅行，", h("br"), "從", h("em", {}, "等待"), "開始"),
        h("div", { class: "sub rise", style: "animation-delay:.12s" }, "寫下目的地，其餘的交給我們。", h("br"), "低點出現的那天，信會先到。"),
        h("div", { class: "btns rise", style: "animation-delay:.18s" }, h("a", { class: "p", href: "#" }, "寫下下一個目的地"), h("a", { class: "s", href: "#routes" }, "看看正在等的航線"))),
      h("div", { class: "board rise", style: "animation-delay:.1s" }, h("div", { class: "btop mono" }, h("span", {}, "DEPARTURES・低價看板"), h("span", { class: "live" }, "LIVE")),
        h("div", { class: "bh mono" }, h("span", {}, "目的地"), h("span", {}, "出發"), h("span", {}, "票價"), h("span", {}, "狀態")),
        R.slice(0, 6).map((r, i) => h("div", { class: "br" }, h("span", {}, r.place.split(" ").pop()), flap(h("span", { class: "mono" }), md(r.dep).replace(/（.）/, ""), 300 + i * 120),
          flap(h("span", { class: "mono" }), money(r.low), 400 + i * 120), h("span", { class: "st" + (off(r) >= 20 ? " hot" : "") }, off(r) >= 20 ? ["低點 ", drop(off(r))] : drop(off(r))))))),
    h("div", { class: "stats rise", style: "animation-delay:.24s" }, h("div", {}, h("b", {}, R.length), h("span", { class: "mono" }, "條航線，正在等待")),
      best ? h("div", {}, h("b", {}, money(best.low)), h("span", { class: "mono" }, `此刻最溫柔的價格・${best.place.split(" ").pop()}`)) : null,
      deep ? h("div", {}, h("b", {}, drop(off(deep))), h("span", { class: "mono" }, `比平時更低，最多・${deep.place.split(" ").pop()}`)) : null,
      h("div", {}, h("b", {}, "365"), h("span", { class: "mono" }, "天，每一天都看")))));
}
const card = (r, i) => h("div", { class: "card rise", style: `animation-delay:${0.05 * i}s` },
  h("div", { class: "ph" }, h("img", { src: photo(r, 700), alt: r.place, loading: "lazy" })),
  h("div", { class: "in" }, h("div", { class: "pl" }, r.place),
    h("div", { class: "tkt mono" }, h("span", {}, r.spec.o.split("/")[0]), h("i", { class: "dots" }), planeIcon("sm"), h("i", { class: "dots" }), h("span", {}, r.spec.d.split("/")[0]), h("em", {}, r.spec.days ? `${r.spec.days} 天` : "單程")),
    countUp(h("div", { class: "pr" }), r.low), h("div", { class: "dt" }, trip(r.dep, r.spec.days)), bars(r), h("span", { class: "off" }, "較全年平均 ", drop(off(r)))));
const STEPS = [["寫下目的地", "想去的城市、想待的天數，信箱可以晚點再填。"], ["交給時間", "每天四次，替你走完未來一年的每一天。"], ["收到那封信", "當價格落到低點，或出現罕見的錯價，信會先抵達。"]];
function page(R) {
  const best = [...R].sort((a, b) => a.low - b.low)[0];
  return h("div", { class: "site pal-" + PALS[palI][0] }, hero(R, best),
    h("section", { id: "routes" }, h("div", { class: "wrap" }, h("h2", {}, planeIcon(), "正在等待的航線"), h("div", { class: "h2s" }, "依低於平時的程度排列，越前面越值得出發"), h("div", { class: "grid" }, R.map(card)))),
    h("section", { class: "why", id: "about" }, h("div", { class: "wrap why-in" }, h("div", { class: "why-img", style: `background-image:url(${WING})` }),
      h("div", {}, h("div", { class: "kick mono" }, "ABOUT"), h("h2", {}, "不必每天盯著票價"),
        h("p", {}, "票價像天氣，每個小時都在變。促銷總在上午十點、中午十二點悄悄開賣，錯價則往往只停留幾個小時。我們把未來一年的每一天都看過一遍，記下它們的高低起伏，等到對的那一天，再輕輕提醒你。"),
        h("ul", {}, ["未來十二個月，每一個出發日", "去程與回程、機型與座位，一次看清楚", "疑似錯價，當場複查後立刻寄出"].map((t) => h("li", {}, t)))))),
    h("section", { id: "how" }, h("div", { class: "wrap" }, h("h2", {}, planeIcon(), "三件事，交給我們"), h("div", { class: "steps" }, STEPS.map(([t, p], i) => h("div", {}, h("b", {}, i + 1), h("h3", {}, t), h("p", {}, p)))))),
    h("div", { class: "wrap" }, h("div", { class: "word" }, "SKUMA FLIGHTS", planeIcon("big"))),
    h("footer", {}, h("div", { class: "wrap mono" }, h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "fares from google flights・see you in the sky"))));
}

const R = await load();
function draw() {
  document.getElementById("switch").replaceChildren(h("span", { class: "lab" }, "配色"), ...PALS.map(([k, n, d], i) => h("button", { class: i === palI ? "on" : "", title: d, onclick: () => { palI = i; history.replaceState(0, "", `?p=${k}&m=${MARKS[markI][0]}`); draw(); } }, h("i", { class: "sw sw-" + k }), n)),
    h("div", { class: "desc" }, PALS[palI][2]),
    h("div", { class: "row2" }, h("span", { class: "lab" }, "降幅標示"), ...MARKS.map(([k, n], i) => h("button", { class: i === markI ? "on" : "", onclick: () => { markI = i; history.replaceState(0, "", `?p=${PALS[palI][0]}&m=${k}`); draw(); } }, n))));
  document.getElementById("root").replaceChildren(page(R));
}
draw();
