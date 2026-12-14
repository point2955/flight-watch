// DEMO: four ways to pick where to fly from and to. Uses the real airport list from /api/meta.
const h = (tag, a = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(a)) { if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ""); else if (v !== false && v != null) e.setAttribute(k, v); } for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; };
const mt = await (await fetch("/api/meta")).json();
const ORIG = [["TPE", "桃園", "台北桃園機場"], ["TSA", "松山", "台北松山機場"], ["KHH", "高雄", "高雄小港機場"], ["RMQ", "台中", "台中清泉崗機場"]];
const CITY = {}; for (const [country, list] of Object.entries(mt.places)) for (const [c, code] of list) CITY[c] = { c, code, country };
const POP = [["首爾仁川", "#3b5bdb"], ["大阪", "#e8590c"], ["東京成田", "#c2255c"], ["福岡", "#0ca678"], ["釜山", "#1971c2"], ["名古屋", "#7048e8"], ["札幌", "#0b7285"], ["沖繩", "#f08c00"], ["曼谷", "#d6336c"], ["新加坡", "#2b8a3e"]].filter(([c]) => CITY[c]);
const S = { dest: ["大阪", "東京成田"], orig: ["TPE"], jaw: false };
const $ = (id) => document.getElementById(id);

function search(q) {
  q = q.trim(); if (!q) return { regions: [], cities: [] };
  const lq = q.toLowerCase();
  const regions = Object.entries(mt.aliases).filter(([k, v]) => v && k.includes(q)).map(([k, v]) => ({ k, v: v.filter((c) => CITY[c]) })).filter((x) => x.v.length).slice(0, 3);
  const countries = Object.keys(mt.places).filter((k) => k.includes(q)).map((k) => ({ k, v: mt.places[k].map(([c]) => c).slice(0, 8) }));
  const cities = Object.values(CITY).filter((x) => x.c.includes(q) || x.code.toLowerCase() === lq || x.country.includes(q)).slice(0, 8);
  return { regions: [...regions, ...countries].slice(0, 4), cities };
}
const toggle = (c) => { S.dest = S.dest.includes(c) ? S.dest.filter((x) => x !== c) : [...S.dest, c].slice(0, 6); draw(); };
const addAll = (list) => { for (const c of list) if (!S.dest.includes(c) && S.dest.length < 6) S.dest.push(c); draw(); };

/** Search field with chips inside and a grouped suggestion list. */
function destField(ph = "搜尋城市、地區或機場代碼") {
  const inp = h("input", { placeholder: S.dest.length ? "再加一個…" : ph, autocomplete: "off" }), sug = h("div", { class: "sug" });
  const box = h("div", { class: "fbox", onclick: () => inp.focus() }, h("span", { class: "ico-l" }),
    ...S.dest.map((c) => h("span", { class: "tok" }, c, h("em", {}, CITY[c]?.code), h("button", { "aria-label": "移除 " + c, onclick: (e) => { e.stopPropagation(); toggle(c); } }, "✕"))), inp, sug);
  box.firstChild.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
  const show = () => {
    const { regions, cities } = search(inp.value); sug.replaceChildren();
    if (!inp.value.trim()) { sug.append(h("div", { class: "grp" }, "熱門目的地"), ...POP.slice(0, 6).map(([c]) => row(c))); }
    else {
      if (regions.length) sug.append(h("div", { class: "grp" }, "地區・一次加入"), ...regions.map((r) => h("button", { class: "reg", onmousedown: (e) => { e.preventDefault(); addAll(r.v); } }, h("span", { class: "pin" }, "⌖"), h("b", {}, r.k), h("span", {}, r.v.join("、")))));
      if (cities.length) sug.append(h("div", { class: "grp" }, "城市"), ...cities.map((x) => row(x.c)));
      if (!regions.length && !cities.length) sug.append(h("div", { class: "grp" }, "找不到，可直接輸入 3 碼機場代碼"));
    }
    sug.classList.add("on");
  };
  const row = (c) => h("button", { class: S.dest.includes(c) ? "picked" : "", onmousedown: (e) => { e.preventDefault(); toggle(c); } }, h("span", { class: "pin" }, "✈"), h("b", {}, c), h("span", {}, `${CITY[c].country}・${CITY[c].code}`));
  inp.addEventListener("focus", show); inp.addEventListener("input", show); inp.addEventListener("blur", () => sug.classList.remove("on"));
  inp.addEventListener("keydown", (e) => { if (e.key === "Backspace" && !inp.value && S.dest.length) { S.dest.pop(); draw(); } if (e.key === "Enter") { const f = sug.querySelector("button"); if (f) f.dispatchEvent(new MouseEvent("mousedown")); } });
  return box;
}
const origOpts = (cols = "og") => h("div", { class: "opts " + cols }, ORIG.map(([code, name, sub]) => h("button", { class: "opt" + (S.orig.includes(code) ? " on" : ""), onclick: () => { S.orig = S.orig.includes(code) ? (S.orig.length > 1 ? S.orig.filter((x) => x !== code) : S.orig) : [...S.orig, code]; draw(); } },
  h("div", {}, h("b", {}, `${name}`), h("small", {}, `${code}・${sub}`)), h("span", { class: "ck" }, "✓"))));
const jawSw = () => h("button", { type: "button", class: "swr" + (S.jaw ? " on" : ""), onclick: () => { S.jaw = !S.jaw; draw(); } }, h("span", { class: "sw-t" }, h("b", {}, "去回程可不同機場"), h("small", {}, "例：桃園出發、松山返回，一併比價")), h("span", { class: "sw-k" }, h("i"), h("span", { class: "sw-st" }, S.jaw ? "啟用" : "停用")));

const V = {
  A: { why: ["仿 Google Flights 的「出發地 ⇄ 目的地」航線列，一眼看出是哪條航線。", "目的地只有一個搜尋框：打「北海道」會出現地區一次加入，也能打城市或機場代碼。", "已選的城市直接放在框內，按退格鍵可刪除最後一個。", "出發機場寫中文全名，不再只有代碼。"],
    build: () => [h("div", { class: "blk" }, h("div", { class: "pl" }, "航線"),
      h("div", { class: "route" }, h("div", { class: "end", onclick: () => $("ob")?.scrollIntoView({ behavior: "smooth" }) }, h("small", {}, "出發地"), h("b", {}, S.orig.map((o) => ORIG.find((x) => x[0] === o)[1]).join("、"))), h("div", { class: "arr" }, "→"),
        h("div", { class: "end" }, h("small", {}, "目的地"), h("b", {}, S.dest.length ? `${S.dest.slice(0, 2).join("、")}${S.dest.length > 2 ? ` 等 ${S.dest.length} 個` : ""}` : "尚未選擇"))),
      h("div", { style: "margin-top:12px" }, destField())),
      h("div", { class: "blk", id: "ob" }, h("div", { class: "pl" }, "出發機場", h("small", {}, "可複選")), origOpts(), jawSw())] },
  B: { why: ["先選國家分頁，再點城市方塊，適合「想去日本但還沒決定哪裡」。", "每個分頁標出已選幾個城市，不會漏看。", "搜尋框仍保留在上方，知道要去哪的人可以直接打字。"],
    build: () => { const tabs = Object.keys(mt.places); S.tab ||= "日本"; return [h("div", { class: "blk" }, h("div", { class: "pl" }, "目的地", h("small", {}, `已選 ${S.dest.length} 個`)), destField("直接搜尋城市"),
      h("div", { class: "tabs", style: "margin-top:12px" }, tabs.map((t) => { const n = mt.places[t].filter(([c]) => S.dest.includes(c)).length; return h("button", { class: t === S.tab ? "on" : "", onclick: () => { S.tab = t; draw(); } }, t, n ? h("em", {}, n) : null); })),
      h("div", { class: "tiles" }, mt.places[S.tab].map(([c, code]) => h("button", { class: "tile" + (S.dest.includes(c) ? " on" : ""), onclick: () => toggle(c) }, h("b", {}, c), h("small", {}, code))))),
      h("div", { class: "blk" }, h("div", { class: "pl" }, "出發機場", h("small", {}, "可複選")), origOpts(), jawSw())]; } },
  C: { why: ["把熱門目的地做成色塊卡片，點一下就加入，最快。", "符合「日韓熱門」這類常見需求，不用打字。", "冷門城市再用下方搜尋補上。"],
    build: () => [h("div", { class: "blk" }, h("div", { class: "pl" }, "熱門目的地", h("small", {}, `已選 ${S.dest.length} 個`)),
      h("div", { class: "pop" }, POP.map(([c, col]) => h("button", { class: "pc" + (S.dest.includes(c) ? " on" : ""), style: `background:${col}`, onclick: () => toggle(c) }, h("b", {}, c), h("small", {}, `${CITY[c].country}・${CITY[c].code}`)))),
      h("div", { class: "more" }, destField("其他城市"))),
      h("div", { class: "blk" }, h("div", { class: "pl" }, "出發機場", h("small", {}, "可複選")), origOpts(), jawSw())] },
  D: { why: ["整段設定讀起來像一句話：「從 台北桃園 飛往 大阪、東京」。", "點虛線框才展開選單，平常版面最乾淨。", "目的地選單是左國家、右城市的雙欄浮窗。"],
    build: () => { const os = S.orig.map((o) => ORIG.find((x) => x[0] === o)[1]).join("、");
      return [h("div", { class: "blk sent" }, "從", h("span", { class: "slot", onclick: () => popO() }, os), "出發，", h("br"), "飛往", h("span", { class: "slot" + (S.dest.length ? "" : " empty"), onclick: () => popD() }, S.dest.length ? (S.dest.length > 3 ? `${S.dest.slice(0, 3).join("、")} 等 ${S.dest.length} 地` : S.dest.join("、")) : "選擇目的地")), h("div", { class: "blk" }, jawSw())]; } },
};
function modal(title, body, w) {
  const bg = h("div", { class: "mask", style: "opacity:1;visibility:visible;z-index:30" }), box = h("div", { class: "pop2", style: w ? `width:${w}px;height:auto` : "" });
  const shut = () => { box.remove(); bg.remove(); draw(); }; bg.onclick = shut;
  box.append(h("div", { class: "ph" }, h("b", { style: "flex:1;font-size:15px" }, title), h("button", { class: "btn ico", onclick: shut }, "✕")), body, h("div", { class: "pf" }, h("span", { class: "muted", style: "flex:1;font-size:12.5px" }, ""), h("button", { class: "btn pri", onclick: shut }, "完成")));
  document.body.append(bg, box); return box;
}
function popO() { const b = h("div", { style: "padding:16px" }); const r = () => b.replaceChildren(h("div", { class: "opts" }, ORIG.map(([code, name, sub]) => h("button", { class: "opt" + (S.orig.includes(code) ? " on" : ""), onclick: () => { S.orig = S.orig.includes(code) ? (S.orig.length > 1 ? S.orig.filter((x) => x !== code) : S.orig) : [...S.orig, code]; r(); } }, h("div", {}, h("b", {}, name), h("small", {}, `${code}・${sub}`)), h("span", { class: "ck" }, "✓"))))); r(); modal("出發機場", b, 420); }
function popD() {
  let cur = "日本"; const l = h("div", { class: "l" }), rr = h("div", { class: "r" }), two = h("div", { class: "two" }, l, rr);
  const r = () => { l.replaceChildren(...Object.keys(mt.places).map((t) => h("button", { class: t === cur ? "on" : "", onclick: () => { cur = t; r(); } }, t)));
    rr.replaceChildren(h("div", { class: "tiles" }, mt.places[cur].map(([c, code]) => h("button", { class: "tile" + (S.dest.includes(c) ? " on" : ""), onclick: () => { S.dest = S.dest.includes(c) ? S.dest.filter((x) => x !== c) : [...S.dest, c].slice(0, 6); r(); } }, h("b", {}, c), h("small", {}, code))))); };
  r(); modal("目的地", two);
}
let ver = "A";
function draw() {
  const ae = document.activeElement, refocus = ae && ae.tagName === "INPUT" && ae.closest("#pane");
  $("pane").replaceChildren(...V[ver].build());
  $("why").replaceChildren(h("ul", { style: "margin:0;padding-left:18px" }, V[ver].why.map((t) => h("li", {}, t))));
  $("out").replaceChildren(h("div", {}, h("b", {}, "出發："), S.orig.join("、"), S.jaw ? "（去回程可不同機場）" : ""), h("div", { style: "margin-top:6px" }, h("b", {}, "目的地："), S.dest.map((c) => `${c} ${CITY[c]?.code}`).join("、") || "—"));
  if (refocus) $("pane").querySelector("input")?.focus();
}
document.querySelectorAll("#ver button").forEach((b) => b.addEventListener("click", () => { document.querySelectorAll("#ver button").forEach((x) => x.classList.toggle("on", x === b)); ver = b.dataset.v; draw(); }));
draw();
