// Layout demo: three site-style versions built on the live route data.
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
const rtext = (s) => `${s.o} ⇄ ${s.d}${s.days ? `・${s.days} 天` : ""}`;
const off = (r) => Math.round(((r.avg - r.low) / r.avg) * 100);
const nextRun = () => { const t = new Date(Date.now() + 8 * 3600e3), m = t.getUTCHours() * 60 + t.getUTCMinutes(); return ([[630, "10:30"], [750, "12:30"], [990, "16:30"], [1270, "21:10"]].find(([x]) => m < x) || [0, "明天 10:30"])[1]; };
const STEPS = [["設定航線", "選目的地、天數與航空公司，收件信箱可留空。"], ["每天自動查價", "未來 12 個月的每個出發日，每天查 4 次。"], ["低價即時通知", "跌破歷史低點或出現疑似錯價，立即寄信。"]];

/* ---------- A: navy hero with search bar ---------- */
function A(R, heroOf = heroA, theme = "") {
  const best = R[0];
  return h("div", { class: "A " + theme }, heroOf(R, best), ...bodyA(R));
}
function heroA(R, best) {
  return h("div", { class: "hero", style: `background-image:linear-gradient(180deg,rgba(5,32,60,.82),rgba(5,32,60,.94)),url(${HERO})` }, h("div", { class: "wrap" },
      h("nav", {}, h("div", { class: "brand" }, h("i", { html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="#fff"><path d="M21 3 3 10.5l6.5 2.5L12 19.5l3-5.5 5.5 3z"/></svg>' }), "SKUMA FLIGHTS"),
        h("div", { class: "links" }, h("a", { href: "#routes" }, "我的航線"), h("a", { href: "#promo" }, "航空促銷"), h("a", { href: "#how" }, "運作方式")), h("button", { class: "cta" }, "新增航線")),
      h("div", { class: "tabs" }, h("span", { class: "on" }, "✈ 航線監控"), h("span", {}, "航空促銷"), h("span", {}, "錯價通知")),
      h("h1", { class: "rise" }, "全年最低價，", h("br"), "每天替你盯著。"),
      h("div", { class: "sub rise", style: "animation-delay:.08s" }, "未來 12 個月每個出發日每天查價四次，跌到低點立即寄信通知。"),
      h("div", { class: "search rise", style: "animation-delay:.16s" }, h("div", {}, h("small", {}, "目的地"), h("b", {}, "城市、機場或地區")), h("div", {}, h("small", {}, "出發地"), h("b", { style: "color:#0b1b33" }, "桃園 TPE")), h("div", {}, h("small", {}, "旅遊天數"), h("b", { style: "color:#0b1b33" }, "7 天")), h("button", {}, "開始監控")),
      h("div", { class: "stats rise", style: "animation-delay:.24s" }, h("div", {}, "監控中航線", h("b", {}, R.length)), best ? h("div", {}, "目前最划算", h("b", {}, `${best.place.split(" ").pop()} ${money(best.low)}`)) : null, h("div", {}, "下次查價", h("b", {}, nextRun())))));
}
function bodyA(R) {
  return [
    h("section", { id: "routes" }, h("div", { class: "wrap" }, h("h2", {}, "我的航線"), h("div", { class: "h2s" }, "依低於全年平均的幅度排序"),
      h("div", { class: "grid" }, R.map((r, i) => h("div", { class: "card rise", style: `animation-delay:${0.05 * i}s` }, h("div", { class: "ph" }, h("img", { src: photo(r, 700), alt: r.place, loading: "lazy" })), h("div", { class: "pl" }, r.place), h("div", { class: "rt" }, rtext(r.spec)),
        countUp(h("div", { class: "pr" }), r.low), h("div", { class: "dt" }, trip(r.dep, r.spec.days)), bars(r), h("span", { class: "off" }, `較全年平均 ▼ ${off(r)}%`)))))),
    h("section", { class: "why" }, h("div", { class: "wrap why-in" }, h("div", { class: "why-img", style: `background-image:url(${WING})` }),
      h("div", {}, h("div", { class: "kick" }, "WHY SKUMA"), h("h2", {}, "不用每天自己查票價"), h("p", {}, "航空公司的票價隨時在變，促銷常在上午 10 點或中午 12 點開賣，錯價往往只存在幾個小時。SKUMA FLIGHTS 每天四次查完未來一整年的每個出發日，替你記住每一天的價格走勢。"),
        h("ul", {}, h("li", {}, "未來 12 個月、每個出發日"), h("li", {}, "去回程班機、機型、座位排列一次看"), h("li", {}, "疑似錯價當場複查後立即通知"))))),
    h("section", { id: "how" }, h("div", { class: "wrap" }, h("h2", {}, "運作方式"), h("div", { class: "steps" }, STEPS.map(([t, p], i) => h("div", {}, h("b", {}, i + 1), h("h3", {}, t), h("p", {}, p)))))),
    h("footer", {}, h("div", { class: "wrap" }, h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "票價來源 Google Flights，實際價格以訂票頁為準")))];
}
const navD = () => h("nav", {}, h("div", { class: "brand" }, h("i", { html: '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M21 3 3 10.5l6.5 2.5L12 19.5l3-5.5 5.5 3z"/></svg>' }), "SKUMA FLIGHTS"),
  h("div", { class: "links" }, h("a", { href: "#routes" }, "我的航線"), h("a", { href: "#how" }, "運作方式")), h("button", { class: "cta" }, "＋ 新增航線"));

/* D: departure board — the product's own idea: a live board of what is cheap right now */
const FLAP = "0123456789NT$,./（）一二三四五六日→ ";
function flap(el, text, delay) {
  const chars = [...text]; el.replaceChildren(...chars.map(() => h("span", { class: "fl" }, " ")));
  chars.forEach((c, i) => { let n = 0; const steps = 6 + ((i * 7) % 9); setTimeout(function step() { el.children[i].textContent = n++ < steps ? FLAP[(Math.random() * FLAP.length) | 0] : c; if (n <= steps) setTimeout(step, 45); }, delay + i * 25); });
  return el;
}
function heroD(R, best) {
  const rows = R.slice(0, 6);
  return h("div", { class: "hero heroD", style: `background-image:linear-gradient(90deg,rgba(14,17,22,.92) 35%,rgba(14,17,22,.55)),url(${HERO})` }, h("div", { class: "wrap" }, navD(),
    h("div", { class: "dgrid" },
      h("div", {}, h("div", { class: "kick rise" }, "LOW FARE BOARD"), h("h1", { class: "rise", style: "animation-delay:.06s" }, "低價起飛前，", h("br"), "先替你看好。"),
        h("div", { class: "sub rise", style: "animation-delay:.12s" }, "每天四次查完未來一年的每個出發日。跌破低點、出現疑似錯價，第一時間寄到你的信箱。"),
        h("div", { class: "dbtns rise", style: "animation-delay:.18s" }, h("a", { class: "p", href: "#routes" }, "查看全部航線"), h("a", { class: "s", href: "#how" }, "運作方式")),
        h("div", { class: "stats rise", style: "animation-delay:.24s" }, h("div", {}, "監控中航線", h("b", {}, R.length)), h("div", {}, "下次查價", h("b", {}, nextRun())), h("div", {}, "查價範圍", h("b", {}, "12 個月")))),
      h("div", { class: "board rise", style: "animation-delay:.1s" }, h("div", { class: "bh" }, h("span", {}, "目的地"), h("span", {}, "出發"), h("span", {}, "票價"), h("span", {}, "狀態")),
        rows.map((r, i) => h("div", { class: "br" }, h("span", {}, r.place.split(" ").pop()), flap(h("span", { class: "mono" }), md(r.dep).replace(/（.）/, ""), 300 + i * 120),
          flap(h("span", { class: "mono pr" }), money(r.low), 400 + i * 120), h("span", { class: "st" + (off(r) >= 20 ? " hot" : "") }, off(r) >= 20 ? `低點 ▼${off(r)}%` : `▼${off(r)}%`)))))));
}

/* E: one destination, full bleed, the best fare as the headline */
function heroE(R, best) {
  if (!best) return heroA(R, best);
  return h("div", { class: "hero heroE" }, h("img", { class: "bgimg", src: photo(best, 2000), alt: best.place }), h("div", { class: "shade" }),
    h("div", { class: "wrap" }, navD(),
      h("div", { class: "ebox" }, h("div", { class: "kick rise" }, "今日最划算"), h("div", { class: "eplace rise", style: "animation-delay:.05s" }, `台北 → ${best.place.split(" ").pop()}`),
        countUp(h("div", { class: "eprice rise", style: "animation-delay:.1s" }), best.low),
        h("div", { class: "emeta rise", style: "animation-delay:.15s" }, `${trip(best.dep, best.spec.days)}・較全年平均 ▼ ${off(best)}%`),
        h("div", { class: "dbtns rise", style: "animation-delay:.2s" }, h("a", { class: "p", href: "#routes" }, "查看全部航線"), h("a", { class: "s", href: "#" }, "＋ 新增航線")))),
    h("div", { class: "estrip" }, h("div", { class: "wrap" }, R.slice(1, 5).map((r) => h("div", {}, h("small", {}, r.place.split(" ").pop()), h("b", {}, money(r.low)), h("em", {}, `▼${off(r)}%`))))));
}

/* F: A's structure, own details — glass search card, no tab pills, ink + amber */
function heroF(R, best) {
  return h("div", { class: "hero heroF", style: `background-image:linear-gradient(180deg,rgba(14,17,22,.55),rgba(14,17,22,.88)),url(${HERO})` }, h("div", { class: "wrap" }, navD(),
    h("div", { class: "fgrid" },
      h("div", {}, h("div", { class: "kick rise" }, "FARE WATCH・12 MONTHS"), h("h1", { class: "rise", style: "animation-delay:.06s" }, "全年最低價，", h("br"), "每天替你盯著。"),
        h("div", { class: "sub rise", style: "animation-delay:.12s" }, "設定一次，未來一年每個出發日每天查價四次。")),
      h("div", { class: "glass rise", style: "animation-delay:.16s" },
        h("div", { class: "gtitle" }, "新增監控"),
        h("label", {}, h("span", {}, "目的地"), h("b", { class: "ph" }, "城市、機場或地區")),
        h("div", { class: "g2" }, h("label", {}, h("span", {}, "出發地"), h("b", {}, "桃園 TPE")), h("label", {}, h("span", {}, "天數"), h("b", {}, "5–7 天"))),
        h("button", {}, "開始監控 →"))),
    h("div", { class: "fstats rise", style: "animation-delay:.24s" }, h("div", {}, h("b", {}, R.length), h("span", {}, "條航線監控中")), best ? h("div", {}, h("b", {}, money(best.low)), h("span", {}, `目前最划算・${best.place.split(" ").pop()}`)) : null, h("div", {}, h("b", {}, nextRun()), h("span", {}, "下次查價")), h("div", {}, h("b", {}, "4 次"), h("span", {}, "每日查價")))));
}

/* G: C in light — paper white, ink type, mono labels, grayscale photos */
function G(R) { const el = C(R); el.classList.add("Glight"); return el; }

/* H: editorial magazine — serif headlines, thin rules, asymmetric photo grid */
function H(R) {
  const best = R[0], rest = R.slice(1, 7);
  return h("div", { class: "H" },
    h("div", { class: "wrap" },
      h("nav", {}, h("span", { class: "hb" }, "SKUMA FLIGHTS"), h("span", { class: "hm" }, `Vol. 01 — ${new Date().getFullYear()} 冬季號`), h("button", {}, "新增航線")),
      h("div", { class: "hrule" }),
      h("div", { class: "hhero" },
        h("div", {}, h("div", { class: "hkick" }, "本期封面"), h("h1", { class: "rise" }, "等一張", h("br"), h("em", {}, "剛剛好"), "的機票"),
          h("p", { class: "rise", style: "animation-delay:.1s" }, "票價每小時都在變。我們每天四次走完未來一年的每一天，把最划算的那幾天留給你。"),
          best ? h("div", { class: "hcover rise", style: "animation-delay:.18s" }, h("small", {}, "封面航線"), h("b", {}, `${best.place}　${money(best.low)}`), h("span", {}, `${trip(best.dep, best.spec.days)}・較平均 ▼ ${off(best)}%`)) : null),
        best ? h("figure", { class: "rise", style: "animation-delay:.08s" }, h("img", { src: photo(best, 1400), alt: best.place }), h("figcaption", {}, `${best.place}｜Photo: Unsplash`)) : null),
      h("div", { class: "hrule" }),
      h("div", { class: "hsec", id: "routes" }, h("h2", {}, "航線目錄"), h("span", {}, `共 ${R.length} 條・依划算程度排序`)),
      h("div", { class: "hgrid" }, rest.map((r, i) => h("article", { class: "rise" + (i === 0 ? " big" : ""), style: `animation-delay:${0.06 * i}s` },
        h("div", { class: "hph" }, h("img", { src: photo(r, i === 0 ? 1200 : 700), alt: r.place, loading: "lazy" })),
        h("div", { class: "hno" }, String(i + 2).padStart(2, "0")), h("h3", {}, r.place), h("div", { class: "hrow" }, h("span", {}, rtext(r.spec)), h("b", {}, money(r.low))), h("p", {}, `${trip(r.dep, r.spec.days)}・較平均 ▼ ${off(r)}%`)))),
      h("div", { class: "hrule" }),
      h("div", { class: "hsteps", id: "how" }, STEPS.map(([t, p], i) => h("div", {}, h("span", {}, ["一", "二", "三"][i]), h("h3", {}, t), h("p", {}, p)))),
      h("footer", {}, h("span", {}, "SKUMA FLIGHTS"), h("span", {}, "票價來源 Google Flights・實際價格以訂票頁為準"))));
}

/* I: F + D + a little of G — headline and numbers (F), live low-fare board (D), mono labels and wordmark (G).
   Muted sage, ink and cream; a plane crosses the hero on a dotted route. */
const PLANE = '<path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/>';
function flightPath() {
  return h("div", { class: "fpath", html: `<svg viewBox="0 0 1200 260" preserveAspectRatio="none"><path id="fp" d="M-40 230 C 280 40, 760 20, 1240 120" fill="none" stroke="rgba(244,241,234,.35)" stroke-width="1.6" stroke-dasharray="3 10" stroke-linecap="round"/>
    <g><svg x="-14" y="-14" width="28" height="28" viewBox="0 0 24 24" fill="#f4f1ea" overflow="visible"><g transform="rotate(90 12 12)">${PLANE}</g></svg>
    <animateMotion dur="14s" repeatCount="indefinite" rotate="auto"><mpath href="#fp"/></animateMotion></g></svg>` });
}
const planeIcon = (cls = "") => h("i", { class: "pl-ic " + cls, html: `<svg viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(90 12 12)">${PLANE}</g></svg>` });
/* headline options for version I: [line 1, line 2 lead, highlighted words, line 2 end, sub line 1, sub line 2] */
const HEADS = [
  ["好的票價，", "值得", "慢慢等", "", "我們替你看著未來一年的每一天。", "當價格安靜地落到低點，信會比你先抵達。"],
  ["把想去的地方，", "交給", "時間", "", "每天看一遍未來一年的天空，", "等票價落到剛好的位置，再寫信告訴你。"],
  ["便宜的機票，", "總是", "悄悄來", "", "所以我們每天替你守著。", "它一出現，你就會第一個知道。"],
  ["下一趟旅行，", "從", "等待", "開始", "寫下目的地，其餘的交給我們。", "低點出現的那天，信會先到。"],
  ["先決定去哪裡，", "再等", "便宜", "來找你", "未來 365 天的每一個出發日，", "我們都替你看過一遍。"],
  ["熊熊便宜，", "剛好", "出發", "", "票價交給熊盯著，", "你只需要想好下一站要去哪裡。"],
];
let headI = Math.min(HEADS.length - 1, Math.max(0, (+new URLSearchParams(location.search).get("c") || 4) - 1));
const HL = () => HEADS[headI];
const PALS = [["sage", "鼠尾草"], ["forest", "深林綠"], ["milktea", "奶茶"], ["mist", "霧藍"], ["ink", "墨黑"]];
let palI = Math.min(PALS.length - 1, Math.max(0, (+new URLSearchParams(location.search).get("p") || 1) - 1));
const qsI = () => `?v=I&c=${headI + 1}&p=${palI + 1}`;
function heroI(R, best) {
  const clock = h("span", { class: "mono iclock" }); const tick = () => { clock.textContent = new Date(Date.now() + 8 * 3600e3).toISOString().slice(11, 19) + "  TAIPEI"; }; tick(); setInterval(tick, 1000);
  const rows = R.slice(0, 6);
  return h("div", { class: "hero heroI", style: `background-image:linear-gradient(90deg,rgb(var(--hero) / .95) 32%,rgb(var(--hero) / .62)),url(${HERO})` }, flightPath(), h("div", { class: "wrap" },
    h("nav", {}, h("div", { class: "brand" }, h("i", { html: `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><g transform="rotate(45 12 12)">${PLANE}</g></svg>` }), "SKUMA FLIGHTS"), clock,
      h("div", { class: "links" }, h("a", { href: "#routes" }, "正在等待的航線"), h("a", { href: "#how" }, "關於")), h("button", { class: "cta" }, "＋ 新增航線")),
    h("div", { class: "igrid" },
      h("div", {}, h("div", { class: "mono ieyebrow rise" }, `boarding soon / ${String(R.length).padStart(3, "0")} routes`),
        h("h1", { class: "rise", style: "animation-delay:.06s" }, HL()[0], h("br"), HL()[1], h("em", {}, HL()[2]), HL()[3]),
        h("div", { class: "sub rise", style: "animation-delay:.12s" }, HL()[4], h("br"), HL()[5]),
        h("div", { class: "dbtns rise", style: "animation-delay:.18s" }, h("a", { class: "p", href: "#" }, "寫下下一個目的地"), h("a", { class: "s", href: "#routes" }, "看看正在等的航線"))),
      h("div", { class: "board rise", style: "animation-delay:.1s" }, h("div", { class: "btop mono" }, h("span", {}, "DEPARTURES・低價看板"), h("span", { class: "live" }, "LIVE")),
        h("div", { class: "bh mono" }, h("span", {}, "目的地"), h("span", {}, "出發"), h("span", {}, "票價"), h("span", {}, "狀態")),
        rows.map((r, i) => h("div", { class: "br" }, h("span", {}, r.place.split(" ").pop()), flap(h("span", { class: "mono" }), md(r.dep).replace(/（.）/, ""), 300 + i * 120),
          flap(h("span", { class: "mono pr" }), money(r.low), 400 + i * 120), h("span", { class: "st" + (off(r) >= 20 ? " hot" : "") }, off(r) >= 20 ? `低點 ▼${off(r)}%` : `▼${off(r)}%`))))),
    h("div", { class: "fstats rise", style: "animation-delay:.24s" }, h("div", {}, h("b", {}, R.length), h("span", { class: "mono" }, "條航線，正在等待")), best ? h("div", {}, h("b", {}, money(best.low)), h("span", { class: "mono" }, `此刻最溫柔的價格・${best.place.split(" ").pop()}`)) : null,
      R[0] ? h("div", {}, h("b", {}, `▼${off(R[0])}%`), h("span", { class: "mono" }, `比平時更低，最多・${R[0].place.split(" ").pop()}`)) : null, h("div", {}, h("b", {}, "365"), h("span", { class: "mono" }, "天，每一天都看")))));
}
const COPY_I = { routes: ["正在等待的航線", "依低於平時的程度排列，越前面越值得出發"], kick: "ABOUT", why: "不必每天盯著票價", whyP: "票價像天氣，每個小時都在變。促銷總在上午十點、中午十二點悄悄開賣，錯價則往往只停留幾個小時。我們把未來一年的每一天都看過一遍，記下它們的高低起伏，等到對的那一天，再輕輕提醒你。",
  whyL: ["未來十二個月，每一個出發日", "去程與回程、機型與座位，一次看清楚", "疑似錯價，當場複查後立刻寄出"], how: "三件事，交給我們", steps: [["寫下目的地", "想去的城市、想待的天數，信箱可以晚點再填。"], ["交給時間", "每天四次，替你走完未來一年的每一天。"], ["收到那封信", "當價格落到低點，或出現罕見的錯價，信會先抵達。"]] };
function I(R) {
  const el = A(R, heroI, "tI pal-" + PALS[palI][0]);
  const q = (sel) => el.querySelector(sel);
  q("#routes h2").replaceChildren(planeIcon(), COPY_I.routes[0]); q("#routes .h2s").textContent = COPY_I.routes[1];
  q(".why .kick").textContent = COPY_I.kick; q(".why h2").textContent = COPY_I.why; q(".why p").textContent = COPY_I.whyP;
  q(".why ul").replaceChildren(...COPY_I.whyL.map((t) => h("li", {}, t)));
  q("#how h2").replaceChildren(planeIcon(), COPY_I.how);
  el.querySelectorAll("#how .steps > div").forEach((d, i) => { d.querySelector("h3").textContent = COPY_I.steps[i][0]; d.querySelector("p").textContent = COPY_I.steps[i][1]; });
  // each card reads like a ticket stub: TPE ✈ destination with a dotted route
  el.querySelectorAll("#routes .card").forEach((c, i) => { const r = R[i]; c.querySelector(".rt").replaceWith(h("div", { class: "tkt mono" }, h("span", {}, r.spec.o.split("/")[0]), h("i", { class: "dots" }), planeIcon("sm"), h("i", { class: "dots" }), h("span", {}, r.spec.d.split("/")[0]), h("em", {}, r.spec.days ? `${r.spec.days} 天` : "單程"))); });
  el.querySelector("footer").before(h("div", { class: "wrap" }, h("div", { class: "iword" }, "SKUMA FLIGHTS", planeIcon("big"))));
  el.querySelector("footer .wrap").replaceChildren(h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "fares from google flights・see you in the sky"));
  return el;
}

/* ---------- B: floating card over a large visual ---------- */
const HUES = [["#ff7a59", "#ffb36b"], ["#3a7bd5", "#6fb1fc"], ["#11998e", "#38ef7d"], ["#8e54e9", "#c38cff"], ["#e65c00", "#f9d423"], ["#0f2027", "#2c5364"]];
function B(R) {
  const best = R[0];
  const art = h("div", { class: "art rise" }, best ? h("img", { src: photo(best, 1600), alt: best.place }) : null, h("div", { class: "shade" }),
    best ? h("div", { class: "tag" }, h("small", {}, `目前最划算・${best.place}`), h("b", {}, money(best.low)), h("small", {}, `${trip(best.dep, best.spec.days)}・較平均 ▼ ${off(best)}%`)) : null);
  return h("div", { class: "B" },
    h("header", {}, h("div", { class: "wrap" }, h("nav", {}, h("div", { class: "brand" }, h("i", { html: '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M21 3 3 10.5l6.5 2.5L12 19.5l3-5.5 5.5 3z"/></svg>' }), "SKUMA FLIGHTS"),
      h("div", { class: "links" }, h("a", { href: "#routes" }, "我的航線"), h("a", { href: "#promo" }, "航空促銷"), h("a", { href: "#how" }, "運作方式"))))),
    h("div", { class: "wrap" }, h("div", { class: "hero" },
      h("div", { class: "panel rise", style: "animation-delay:.1s" }, h("h1", {}, "等到低點，", h("br"), "再出發。"), h("div", { class: "sub" }, "設定想去的城市與天數，我們每天替你查完未來一整年的票價。"),
        h("div", { class: "fld" }, h("small", {}, "目的地"), h("b", {}, "東京、大阪、首爾…")),
        h("div", { class: "row2" }, h("div", { class: "fld" }, h("small", {}, "出發地"), h("b", {}, "桃園 TPE")), h("div", { class: "fld" }, h("small", {}, "天數"), h("b", {}, "5–7 天"))),
        h("button", { class: "go" }, "開始監控")),
      art)),
    h("section", { id: "routes" }, h("div", { class: "wrap" }, h("h2", {}, "我的航線"),
      h("div", { class: "grid" }, R.map((r, i) => { const [c1, c2] = HUES[i % HUES.length]; return h("div", { class: "card rise", style: `animation-delay:${0.05 * i}s` },
        h("div", { class: "thumb" }, h("img", { src: photo(r, 700), alt: r.place, loading: "lazy" }), h("div", { class: "veil", style: `background:linear-gradient(180deg,transparent 30%,${c1}cc)` }), bars(r)[0], h("b", {}, r.place.split(" ").pop())),
        h("div", { class: "meta" }, h("div", {}, r.place, h("small", {}, rtext(r.spec))), h("div", { class: "p" }, h("b", {}, money(r.low)), h("small", {}, `▼ ${off(r)}%`)))); })))),
    h("section", { id: "how" }, h("div", { class: "wrap" }, h("h2", {}, "三個步驟，等低價上門"), h("div", { class: "bsteps" }, STEPS.map(([t, p], i) => h("div", { class: "rise", style: `animation-delay:${0.08 * i}s` }, h("span", {}, `0${i + 1}`), h("h3", {}, t), h("p", {}, p)))))),
    h("footer", {}, h("div", { class: "wrap" }, h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "票價來源 Google Flights，實際價格以訂票頁為準"))));
}

/* ---------- C: dark editorial ---------- */
function C(R) {
  const clock = h("div", { class: "clock mono" });
  const tick = () => { const t = new Date(Date.now() + 8 * 3600e3); clock.replaceChildren(h("div", {}, t.toISOString().slice(11, 19)), h("div", { style: "opacity:.55" }, "Taipei, Taiwan")); };
  tick(); setInterval(tick, 1000);
  return h("div", { class: "C" }, h("div", { class: "wrap" },
      h("nav", {}, clock, h("div", { class: "pill" }, h("b", {}, "SKUMA FLIGHTS"), h("span", { class: "dots" }, h("i"), h("i"), h("i"), h("i"))), h("button", { class: "add mono" }, "+ 新增航線")),
      h("div", { class: "eyebrow mono" }, `www / skuma flights / ${String(R.length).padStart(3, "0")}`),
      h("h1", { class: "rise" }, "等到", h("em", {}, "最低價"), h("br"), "才出發"),
      h("div", { class: "sub rise", style: "animation-delay:.1s" }, "未來 12 個月的每個出發日，每天查價四次。跌破低點或出現疑似錯價，立即通知你。"),
      h("div", { class: "ctas rise", style: "animation-delay:.18s" }, h("a", { class: "p", href: "#routes" }, "查看我的航線"), h("a", { class: "s", href: "#how" }, "運作方式"))),
    h("div", { class: "strip", id: "routes" }, R.map((r, i) => h("div", { class: "tile rise", style: `animation-delay:${0.06 * i}s` },
      h("div", { class: "box" }, h("img", { class: "bg", src: photo(r, 700), alt: "", loading: "lazy" }), h("div", { class: "mono", style: "display:flex;justify-content:space-between;opacity:.75;position:relative" }, h("span", {}, String(i + 1).padStart(2, "0")), h("span", {}, rtext(r.spec))),
        h("div", { style: "position:relative" }, countUp(h("div", { class: "pr" }), r.low), h("div", { class: "mono", style: "opacity:.7;margin-top:6px" }, trip(r.dep, r.spec.days))), h("div", { style: "position:relative" }, bars(r)[0])),
      h("div", { class: "cap mono" }, h("span", {}, r.place), h("span", { style: "color:#7cf0a8" }, `▼ ${off(r)}%`))))),
    h("div", { class: "wrap" },
      h("div", { class: "h2", id: "how" }, "運作方式"),
      h("div", { class: "how" }, STEPS.map(([t, p], i) => h("div", {}, h("b", {}, i + 1), h("h3", {}, t), h("p", {}, p)))),
      h("div", { class: "cphoto", style: `background-image:url(${WING})` }, h("div", { class: "mono" }, "001 / ABOVE THE CLOUDS"), h("div", { class: "q" }, "「票價每小時都在變，", h("br"), "但低點值得等。」")),
      h("div", { class: "word" }, "SKUMA FLIGHTS"),
      h("footer", { class: "mono" }, h("span", {}, "© 2026 SKUMA FLIGHTS"), h("span", {}, "Fares from Google Flights"))));
}

const V = { I: ["I 綜合版（F+D+G）", I], A: ["A 深藍搜尋列", (R) => A(R)], F: ["F 搜尋卡片版", (R) => A(R, heroF, "tD")], D: ["D 低價看板", (R) => A(R, heroD, "tD")], E: ["E 今日最划算", (R) => A(R, heroE, "tE")], B: ["B 浮動卡片", B], C: ["C 暗色精品", C], G: ["G 亮色精品", G], H: ["H 雜誌編排", H] };
const R = await load();
let cur = new URLSearchParams(location.search).get("v") || "I";
function draw() {
  if (!V[cur]) cur = "I";
  document.getElementById("switch").replaceChildren(...Object.entries(V).map(([k, [n]]) => h("button", { class: k === cur ? "on" : "", onclick: () => { cur = k; history.replaceState(0, "", "?v=" + k); draw(); scrollTo(0, 0); } }, n)),
    cur === "I" ? h("div", { class: "copyrow" }, h("span", {}, "配色"), PALS.map(([k, n], i) => h("button", { class: i === palI ? "on" : "", onclick: () => { palI = i; history.replaceState(0, "", qsI()); draw(); } }, h("i", { class: "sw sw-" + k }), n)),
      h("span", { style: "margin-left:14px" }, "主標"), HEADS.map((x, i) => h("button", { class: i === headI ? "on" : "", onclick: () => { headI = i; history.replaceState(0, "", qsI()); draw(); scrollTo(0, 0); } }, String(i + 1)))) : "");
  document.getElementById("root").replaceChildren(V[cur][1](R));
}
draw();
