import { connect } from "cloudflare:sockets";
import { esc } from "./util.js";
import { placeOf } from "./airports.js";

const b64 = (s) => { const b = new TextEncoder().encode(s); let o = ""; for (const x of b) o += String.fromCharCode(x); return btoa(o); };
const word = (s) => `=?UTF-8?B?${b64(s)}?=`;
const clean = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").trim();

/** Send one HTML mail through Gmail SMTP (implicit TLS). Never logs credentials. */
export async function sendMail(env, { to, cc = [], bcc = [], subject, html, fromName = "SKUMA FLIGHTS" }) {
  if (env.MAIL_MODE === "log") { console.log("MAIL", JSON.stringify({ to, cc, bcc, subject, bytes: html.length })); return; }
  const user = env.GMAIL_USER, pass = (env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, "");
  if (!user || !pass) throw new Error("mail not configured");
  const sock = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on" });
  const w = sock.writable.getWriter(), r = sock.readable.getReader();
  const enc = new TextEncoder(), dec = new TextDecoder();
  let buf = "";
  const read = async () => {
    for (;;) {
      if (buf.endsWith("\r\n")) {
        const lines = buf.split("\r\n");
        if (/^\d{3} /.test(lines[lines.length - 2])) { const out = buf; buf = ""; return out; }
      }
      const { value, done } = await r.read();
      if (done) throw new Error("smtp connection closed");
      buf += dec.decode(value, { stream: true });
    }
  };
  const cmd = async (line, expect, label) => {
    if (line !== null) await w.write(enc.encode(line + "\r\n"));
    const rep = await read();
    if (!rep.startsWith(expect)) throw new Error(`smtp ${label}: ${rep.slice(0, 60).replace(/\s+/g, " ")}`);
  };
  try {
    await cmd(null, "220", "greeting");
    await cmd("EHLO flight-watch.local", "250", "ehlo");
    await cmd("AUTH LOGIN", "334", "auth");
    await cmd(b64(user), "334", "user");
    await cmd(b64(pass), "235", "login");
    await cmd(`MAIL FROM:<${user}>`, "250", "from");
    for (const rcpt of [...to, ...cc, ...bcc]) await cmd(`RCPT TO:<${rcpt}>`, "250", "rcpt");
    await cmd("DATA", "354", "data");
    const body = b64(html).replace(/(.{76})/g, "$1\r\n");
    const head = [
      `From: ${word(clean(fromName).replace(/[<>"]/g, ""))} <${user}>`,
      `To: ${to.join(", ")}`,
      ...(cc.length ? [`Cc: ${cc.join(", ")}`] : []),
      `Subject: ${word(clean(subject).slice(0, 150))}`,
      "MIME-Version: 1.0", "Content-Type: text/html; charset=UTF-8", "Content-Transfer-Encoding: base64",
    ].join("\r\n");
    await cmd(`${head}\r\n\r\n${body}\r\n.`, "250", "send");
    await w.write(enc.encode("QUIT\r\n"));
  } finally {
    try { await sock.close(); } catch {}
  }
}

export const FIELDS = {
  country: "目的地", route: "航線", dates: "日期", days: "天數", price: "價格", change: "降幅", rule: "觸發規則",
  year_low: "全年最低", year_avg: "全年平均", percentile: "全年排名", airline: "航空公司", stops: "轉機",
  depart_time: "去程時間", duration: "飛行時間", source: "來源", links: "訂票連結",
};
export const DEFAULT_MAIL = {
  sender_name: "SKUMA FLIGHTS", subject: "【機票降價】{count} 筆｜最低 {top_country} {top_price}",
  fields: ["country", "route", "dates", "days", "price", "change", "rule", "year_low", "year_avg", "airline", "stops", "depart_time", "links"],
  sort_by: "price", max_items: 20, layout: "standard",
};
const RULE = { A: "低於歷史平均", B: "全年便宜日新低", C: "低於目標價", E: "疑似錯價（低於全年中位數一半）" };
const md = (d) => d.slice(0, 10).replace(/-/g, "/");
const money = (n) => (n == null ? "—" : "NT$" + Math.round(n).toLocaleString("en-US"));
const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/** Turn one alert item into display strings (already escaped where needed). */
export function cells(it) {
  const s = it.spec, f = it.detail || {};
  const route = s.days ? (s.r && s.r !== s.o ? `${s.o}→${s.d}→${s.r}` : `${s.o}⇄${s.d}`) : `${s.o}→${s.d}`;
  const range = it.dep_to && it.dep_to !== it.dep ? `${md(it.dep)}–${md(it.dep_to)} 出發` : `${md(it.dep)} 出發`;
  const dates = s.days ? `${range}，${s.days} 天後回程${it.dep_to && it.dep_to !== it.dep ? "" : `（${md(addDays(it.dep, s.days))}）`}` : range;
  const drop = it.prev && it.prev > it.price ? `▼ ${money(it.prev - it.price)}（${(((it.prev - it.price) / it.prev) * 100).toFixed(1)}%）` : "—";
  const url = /^https:\/\/www\.google\.com\/travel\/flights\?/.test(it.url || "") ? it.url : null;
  return {
    country: esc(placeOf(s.d)), route: esc(route), dates: esc(dates), days: s.days ? `${s.days} 天` : "單程",
    price: `<b>${money(it.price)}</b>`, change: esc(drop), rule: esc((it.rules || []).map((r) => RULE[r] || r).join("、") || "—"),
    year_low: money(it.year_low), year_avg: money(it.year_avg), percentile: it.pct == null ? "—" : `前 ${Math.max(1, Math.round(it.pct))}%`,
    airline: esc([f.airline, (f.flights || []).join(" / ")].filter(Boolean).join(" ") || "—"),
    stops: f.stops == null ? "—" : f.stops === 0 ? "直飛" : esc(`轉機 ${f.stops} 次${(f.via || []).length ? "（" + f.via.join("、") + "）" : ""}`),
    depart_time: f.dep ? esc(`${f.dep.slice(11, 16)} 起飛，${(f.arr || "").slice(11, 16)} 抵達`) : "—",
    duration: f.duration ? `${Math.floor(f.duration / 60)} 小時 ${f.duration % 60} 分` : "—",
    source: s.split ? "Google Flights（去回程兩張單程票相加）" : "Google Flights",
    links: url ? `<a href="${esc(url)}" style="color:#0071e3">在 Google Flights 查看</a>` : "—",
  };
}

const SORTS = {
  price: (a, b) => a.price - b.price,
  change: (a, b) => ((b.prev || b.price) - b.price) / (b.prev || 1) - ((a.prev || a.price) - a.price) / (a.prev || 1),
  date: (a, b) => a.dep.localeCompare(b.dep),
  country: (a, b) => placeOf(a.spec.d).localeCompare(placeOf(b.spec.d), "zh-Hant") || a.price - b.price,
};

export function subjectOf(mail, items, name, type, day) {
  const top = [...items].sort(SORTS.price)[0];
  const vars = { count: items.length, top_country: top ? placeOf(top.spec.d) : "", top_price: top ? money(top.price) : "", module: name, date: md(day), type };
  const subj = clean((mail.subject || DEFAULT_MAIL.subject).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)));
  return items.some((i) => (i.rules || []).includes("E")) ? `【疑似錯價】${subj}` : subj;
}

export function renderMail({ mail, name, items, type, intro, footer }) {
  const m = { ...DEFAULT_MAIL, ...mail };
  const fields = m.fields.filter((f) => FIELDS[f]);
  const list = [...items].sort(SORTS[m.sort_by] || SORTS.price);
  const shown = list.slice(0, m.max_items), more = list.length - shown.length;
  const rows = shown.map(cells);
  const box = "border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:0 0 12px;background:#fff";
  let body;
  if (m.layout === "table") {
    body = `<table style="border-collapse:collapse;width:100%;font-size:13px"><tr>${fields.map((f) => `<th style="border:1px solid #e5e7eb;padding:6px 8px;background:#f9fafb;text-align:center">${FIELDS[f]}</th>`).join("")}</tr>${rows
      .map((c) => `<tr>${fields.map((f) => `<td style="border:1px solid #e5e7eb;padding:6px 8px;text-align:center">${c[f]}</td>`).join("")}</tr>`).join("")}</table>`;
  } else if (m.layout === "compact") {
    body = rows.map((c) => `<div style="${box};padding:10px 14px">${fields.map((f) => c[f]).filter((v) => v !== "—").join("　")}</div>`).join("");
  } else {
    body = rows.map((c) => `<div style="${box}"><table style="font-size:14px;border-collapse:collapse">${fields
      .map((f) => `<tr><td style="color:#6b7280;padding:3px 16px 3px 0;white-space:nowrap;vertical-align:top">${FIELDS[f]}</td><td style="padding:3px 0">${c[f]}</td></tr>`).join("")}</table></div>`).join("");
  }
  return `<!doctype html><html lang="zh-Hant"><body style="margin:0;background:#f3f4f6;font-family:'Segoe UI','Microsoft JhengHei',sans-serif;color:#1f2937">
<div style="max-width:680px;margin:0 auto;padding:24px 16px">
<div style="${box}"><div style="font-size:12px;color:#6b7280">${esc(type)}</div><div style="font-size:20px;font-weight:600;margin-top:4px">${esc(name)}</div>
${intro ? `<div style="font-size:14px;margin-top:8px">${intro}</div>` : ""}</div>
${items.some((i) => (i.rules || []).includes("E")) ? `<div style="${box};border-color:#f5c26b;background:#fff8ea;font-size:13.5px;line-height:1.75"><b>疑似錯價</b>：票價低於此航線全年中位數的一半，已在幾分鐘內複查確認仍可查得。錯價通常數小時內就會被修正，有意購買請盡快。<br>航空公司可能事後取消錯價機票並全額退款；建議直接向航空公司官網訂購，並在確認正式開票、數日內未被取消前，暫不安排不可退的住宿與行程。</div>` : ""}
${body}${more > 0 ? `<div style="font-size:13px;color:#6b7280;margin:0 0 12px">另有 ${more} 筆未列出。</div>` : ""}
<div style="font-size:12px;color:#6b7280;line-height:1.7">${footer || ""}<br>價格為查詢當下的最低價，實際價格以訂票網站為準。</div>
</div></body></html>`;
}

export const SAMPLE_ITEMS = [
  { spec: { o: "TPE", d: "CMB", r: "TPE", days: 7 }, dep: "2027-03-12", dep_to: "2027-03-14", price: 17980, prev: 19580, rules: ["B"], year_low: 17761, year_avg: 21350, pct: 4,
    detail: { airline: "Thai Airways", flights: ["TG635", "TG307"], stops: 1, via: ["BKK"], dep: "2027-03-12T08:25:00", arr: "2027-03-12T17:40:00", duration: 705 },
    url: "https://www.google.com/travel/flights?q=sample" },
  { spec: { o: "TPE", d: "TAS", r: "KHH", days: 10, split: 1 }, dep: "2027-04-02", price: 41450, prev: 45200, rules: ["A", "B"], year_low: 40980, year_avg: 47800, pct: 6,
    detail: { airline: "Air Astana", flights: ["KC930", "KC127"], stops: 1, via: ["ALA"], dep: "2027-04-02T13:10:00", arr: "2027-04-02T23:55:00", duration: 825 },
    url: "https://www.google.com/travel/flights?q=sample" },
];
