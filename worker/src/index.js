import { AIRLINES, ALIASES, PLACES, TEMPLATES, resolveDests, placeOf, cityOf, countryOf, AIRLINE_GROUPS } from "./airports.js";
import { DEFAULT_MAIL, FIELDS, SAMPLE_ITEMS, renderMail, sendMail, subjectOf } from "./mail.js";
import { allow, esc, fail, hmac, json, nowIso, randHex, safeEq, sha256, taipeiDay } from "./util.js";
import { pushTo, vapidReady } from "./push.js";
import { GOOGLE_CLIENT_ID, clearCookie, currentUser, ownersFor, sessionCookie, verifyGoogle, withCookie } from "./auth.js";

const LIMITS = { editPerHour: 30, keys: 24, mine: 20, claimPerDay: 3, dests: 6, days: 6, origins: 3, emails: 5, perEmail: 5, createPerHour: 5, confirmPerDay: 5, testPerDay: 3 };
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/;
const DEFAULT_RULES = { z: 2, pct: 20, renotify: 3 };
const str = (v, max) => String(v ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, max);
const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const emails = (v) => [...new Set((Array.isArray(v) ? v : String(v ?? "").split(/[\s,;]+/)).map((s) => String(s).trim().toLowerCase()).filter(Boolean))];

/** Validate and normalise a module submitted by the browser. Throws {status, error}. */
function normalise(b) {
  const bad = (error, extra) => { throw { status: 400, error, ...extra }; };
  let name = str(b.name, 40);
  const em = { to: emails(b.emails?.to), cc: emails(b.emails?.cc), bcc: emails(b.emails?.bcc) };
  for (const k of ["to", "cc", "bcc"]) {
    if (em[k].length > LIMITS.emails) bad(`每一欄最多 ${LIMITS.emails} 個 Email`);
    for (const e of em[k]) if (!EMAIL.test(e) || e.length > 100) bad(`Email 格式不正確：${e}`);
  }
  const c = b.config || {};
  const destsRaw = (Array.isArray(c.dests) ? c.dests : String(c.dests ?? "").split(/[\s,，、;]+/)).map((s) => str(s, 20)).filter(Boolean);
  const { codes, unknown } = resolveDests(destsRaw);
  if (unknown.length) bad(`無法辨識的目的地：${unknown.join("、")}`);
  if (!codes.length) bad("請填寫至少一個目的地");
  if (codes.length > LIMITS.dests) bad(`目的地最多 ${LIMITS.dests} 個機場`);
  const origins = [...new Set((Array.isArray(c.origins) ? c.origins : String(c.origins ?? "TPE").split(/[\s,，、;]+/)).map((s) => String(s).trim().toUpperCase()).filter(Boolean))];
  if (!origins.length) bad("請選擇出發地");
  if (origins.some((o) => !/^[A-Z]{3}$/.test(o))) bad("出發機場請填 3 碼代碼，例如 TPE");
  if (origins.length > LIMITS.origins) bad(`出發機場最多 ${LIMITS.origins} 個`);
  const unknownO = origins.filter((o) => countryOf(o) === o);
  if (unknownO.length) bad(`不支援的出發機場：${unknownO.join("、")}`);
  let days = [];
  for (const part of (Array.isArray(c.days) ? c.days : String(c.days ?? "7").split(/[\s,，、;]+/))) {
    const m = String(part).match(/^(\d+)\s*[-–~]\s*(\d+)$/);
    if (m) for (let d = +m[1]; d <= +m[2] && d - +m[1] < 10; d++) days.push(d);
    else if (String(part).trim() !== "") days.push(Number(part));
  }
  days = [...new Set(days)];
  if (!days.length || days.some((d) => !Number.isInteger(d) || d < 0 || d > 60)) bad("旅行天數請填 0–60 的整數（0 代表單程）");
  if (days.length > LIMITS.days) bad(`旅行天數最多 ${LIMITS.days} 種`);
  const weekdays = [...new Set((c.weekdays || []).map(Number).filter((n) => n >= 0 && n <= 6))].sort();
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  const config = {
    dests: destsRaw, airports: codes, origins, open_jaw: !!c.open_jaw && origins.length > 1, merge: c.merge !== false, days,
    window: int(c.window, 14, 360, 360), date_from: isDate(c.date_from) ? c.date_from : null, date_to: isDate(c.date_to) ? c.date_to : null,
    weekdays: weekdays.length === 7 ? [] : weekdays,
    time: ["morning", "afternoon"].includes(c.time) ? c.time : "any", stops: int(c.stops, 0, 2, 1),
    cabin: ["ECONOMY", "PREMIUM_ECONOMY", "BUSINESS", "FIRST"].includes(c.cabin) ? c.cabin : "ECONOMY",
    adults: int(c.adults, 1, 6, 1), children: int(c.children, 0, 4, 0), infants: int(c.infants, 0, 2, 0),
    airline_mode: ["only", "exclude"].includes(c.airline_mode) ? c.airline_mode : "any",
    airlines: [...new Set((Array.isArray(c.airlines) ? c.airlines : String(c.airlines ?? "").split(/[\s,，、;]+/)).map((x) => String(x).trim().toUpperCase()).filter((x) => /^[A-Z0-9]{2}$/.test(x)))].sort().slice(0, 24),
    max_hours: c.max_hours ? int(c.max_hours, 2, 72, null) : null,
    target: c.target ? int(c.target, 1, 9999999, null) : null, cap: c.cap ? int(c.cap, 1, 9999999, null) : null,
    rules: { z: Math.min(4, Math.max(1, Number(c.rules?.z) || DEFAULT_RULES.z)), pct: int(c.rules?.pct, 5, 50, DEFAULT_RULES.pct), renotify: int(c.rules?.renotify, 1, 20, DEFAULT_RULES.renotify) },
  };
  if (config.airline_mode !== "any" && !config.airlines.length) config.airline_mode = "any";
  if (config.airline_mode === "any") config.airlines = [];
  const extra = {}, tail = [];
  if (config.airline_mode === "only") { extra.al = config.airlines; tail.push("al:" + config.airlines.join(",")); }
  if (config.airline_mode === "exclude") { extra.ax = config.airlines; tail.push("ax:" + config.airlines.join(",")); }
  if (config.max_hours) { extra.maxh = config.max_hours; tail.push("h:" + config.max_hours); }
  const keys = [];
  for (const d of codes) for (const o of origins) for (const r of origins) for (const n of days) {
    if (o === d) continue;
    if (n === 0 && r !== o) continue;
    if (r !== o && !config.open_jaw) continue;
    const spec = { o, d, r: n ? r : null, days: n, time: config.time, stops: config.stops, cabin: config.cabin, adults: config.adults, children: config.children, infants: config.infants, currency: "TWD", ...extra };
    keys.push({ key: `${o}-${d}-${n ? r : ""}|${n}|${spec.time}|${spec.stops}|${spec.cabin}|${spec.adults}.${spec.children}.${spec.infants}|TWD${tail.length ? "|" + tail.join("|") : ""}`, spec });
  }
  const skip = [...new Set((Array.isArray(c.skip) ? c.skip : []).map(String))].slice(0, 50);
  if (skip.length) { config.skip = skip; for (let i = keys.length - 1; i >= 0; i--) if (skip.includes(keys[i].key)) keys.splice(i, 1); }
  if (!name) name = destsRaw.join("、").slice(0, 40);
  if (!keys.length) bad("沒有可查詢的航線組合");
  if (keys.length > LIMITS.keys) bad(`這個設定會產生 ${keys.length} 條航線組合，上限是 ${LIMITS.keys} 條。請減少目的地、出發機場或天數，或拆成多個監控。`);
  const mi = b.mail || {};
  const mail = {
    sender_name: str(mi.sender_name, 30).replace(/[<>"]/g, "") || DEFAULT_MAIL.sender_name,
    subject: str(mi.subject, 120) || DEFAULT_MAIL.subject,
    fields: Array.isArray(mi.fields) && mi.fields.some((f) => FIELDS[f]) ? [...new Set(mi.fields.filter((f) => FIELDS[f]))] : DEFAULT_MAIL.fields,
    sort_by: ["price", "change", "date", "country"].includes(mi.sort_by) ? mi.sort_by : "price",
    max_items: int(mi.max_items, 1, 50, 20), layout: ["standard", "compact", "table"].includes(mi.layout) ? mi.layout : "standard",
  };
  return { name, emails: em, config, mail, is_public: 1, keys };
}

async function saveQueries(db, id, keys) {
  const now = nowIso();
  await db.batch([
    db.prepare("INSERT OR IGNORE INTO queries (key, spec, created_at) SELECT j.value->>'key', j.value->>'spec', ?2 FROM json_each(?1) j").bind(JSON.stringify(keys.map((k) => ({ key: k.key, spec: JSON.stringify(k.spec) }))), now),
    db.prepare("DELETE FROM module_queries WHERE module_id = ?1").bind(id),
    db.prepare("INSERT INTO module_queries (module_id, key) SELECT ?1, j.value FROM json_each(?2) j").bind(id, JSON.stringify(keys.map((k) => k.key))),
  ]);
}

/** Send confirmation mails to addresses of this module that are not confirmed yet. */
async function sendConfirms(env, origin, mod, token) {
  const db = env.DB, day = taipeiDay();
  const have = await db.prepare("SELECT email, confirmed_at FROM confirms WHERE module_id = ?1").bind(mod.id).all();
  const done = new Set(have.results.filter((r) => r.confirmed_at).map((r) => r.email));
  let sent = 0;
  for (const email of [...new Set([...mod.emails.to, ...mod.emails.cc, ...mod.emails.bcc])]) {
    if (done.has(email)) continue;
    if (!(await allow(db, `cm:${email}:${day}`, LIMITS.confirmPerDay))) continue;
    const t = randHex(24);
    // a fresh link replaces any earlier unconfirmed one for this address
    await db.batch([
      db.prepare("DELETE FROM confirms WHERE module_id = ?1 AND email = ?2 AND confirmed_at IS NULL").bind(mod.id, email),
      db.prepare("INSERT INTO confirms (token_hash, module_id, email, sent_at) VALUES (?1, ?2, ?3, ?4)").bind(await sha256(t), mod.id, email, nowIso()),
    ]);
    const manage = "";
    const html = renderMail({ mail: mod.mail, name: mod.name, items: [], type: "請確認 Email",
      intro: `此信箱已被設定為 SKUMA FLIGHTS 航線「${esc(mod.name)}」的通知對象。完成驗證後，系統將開始查價並寄送低價通知。<p><a href="${origin}/confirm?t=${t}" style="display:inline-block;background:#0071e3;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">確認並開始監控</a></p>${manage}`,
      footer: "如果不是你本人建立的，直接忽略這封信即可，不會再收到通知。" });
    await sendMail(env, { to: [email], subject: `信箱驗證：SKUMA FLIGHTS「${mod.name}」`, html, fromName: mod.mail.sender_name });
    sent++;
  }
  return sent;
}

const publicView = (m) => ({ id: m.id, name: m.name, config: JSON.parse(m.config), is_public: m.is_public, status: m.status, created_at: m.created_at });
async function tokenOk(db, m, tok) {
  if (!tok) return false;
  const hsh = await sha256(tok);
  if (safeEq(hsh, m.token_hash)) return true;
  return !!(await db.prepare("SELECT 1 FROM tokens WHERE token_hash = ?1 AND module_id = ?2").bind(hsh, m.id).first());
}
// Personal accounts: a route belongs to one Google account and is shared, read and write, with the addresses
// that account names. Addresses are never sent to the browser in full; mail only goes to confirmed addresses.
async function authed(request, env, id, owners) {
  const m = await env.DB.prepare("SELECT * FROM modules WHERE id = ?1").bind(id).first();
  // a route is visible only to its owner and the accounts it is shared with; to anyone else it does not exist
  if (!m || !owners.includes(m.owner)) return { m: null, ok: false };
  return { m, ok: true };
}
const maskMail = (e) => { const [u, d] = String(e).split("@"); return `${u.slice(0, 2)}•••@${d}`; };
/** Masked addresses coming back from the browser are swapped for the real ones they stand for. */
function unmask(list, real) {
  const pool = [...real];
  return (Array.isArray(list) ? list : String(list ?? "").split(/[\s,;]+/)).map((e) => String(e).trim()).filter(Boolean).map((e) => {
    if (!e.includes("•")) return e;
    const i = pool.findIndex((r) => maskMail(r).toLowerCase() === e.toLowerCase()); return i < 0 ? null : pool.splice(i, 1)[0];
  }).filter(Boolean);
}

/** Start a first scan on GitHub right away instead of waiting for the hourly schedule. Never blocks the reply. */
/** Outbound legs as sent by the scanner, reduced to short known fields. */
const legsOf = (l) => (Array.isArray(l) ? l.slice(0, 3).map((g) => ({ c: String(g?.c || "").slice(0, 3), f: String(g?.f || "").slice(0, 8), o: String(g?.o || "").slice(0, 4), d: String(g?.d || "").slice(0, 4),
  dt: String(g?.dt || "").slice(0, 5), at: String(g?.at || "").slice(0, 5), on: !!g?.on, m: Number(g?.m) || 0, ac: String(g?.ac || "").slice(0, 30), lr: String(g?.lr || "").slice(0, 20),
  tv: g?.tv == null ? null : !!g.tv, pw: g?.pw == null ? null : !!g.pw, usb: g?.usb == null ? null : !!g.usb, wf: g?.wf == null ? null : !!g.wf })) : []);
async function kickScan(env, slot = "new") {
  if (!env.GH_DISPATCH_TOKEN) return "未設定查價權杖";
  if (slot === "new" && !(await allow(env.DB, `kick:${nowIso().slice(0, 13)}`, 20))) return "本小時查價次數已達上限，請稍後再試";
  try {
    const r = await fetch("https://api.github.com/repos/point2955/flight-watch/actions/workflows/daily.yml/dispatches", {
      method: "POST", headers: { authorization: `Bearer ${env.GH_DISPATCH_TOKEN}`, accept: "application/vnd.github+json", "user-agent": "flight-watch", "content-type": "application/json" },
      body: JSON.stringify({ ref: "main", inputs: { slot } }) });
    if (!r.ok) { const t = await r.text(); console.log("kick failed", r.status, t); return `GitHub 回應 ${r.status}`; }
    return "";
  } catch (e) { console.log("kick failed", e.message); return "無法連線 GitHub"; }
}
async function api(request, env, url) {
  const db = env.DB, p = url.pathname, method = request.method, origin = url.origin;
  // Google redirect sign-in (iPhone Safari and the home-screen app, where popups fail): Google posts the signed ID token here as a form
  if (p === "/api/login/google" && method === "POST") {
    const ip0 = request.headers.get("cf-connecting-ip") || "local";
    if (!(await allow(db, `login:${await sha256(ip0)}:${nowIso().slice(0, 13)}`, 30))) return Response.redirect(origin + "/?login=busy", 303);
    let u = null; try { const f = await request.formData(); u = await verifyGoogle(String(f.get("credential") || "")); } catch (e) { console.log("google redirect", e.message); }
    if (!u) return Response.redirect(origin + "/?login=fail", 303);
    return withCookie(new Response(null, { status: 303, headers: { location: origin + "/" } }), await sessionCookie(env, u));
  }
  const body = ["POST", "PUT"].includes(method) ? await request.json().catch(() => ({})) : {};
  const ip = request.headers.get("cf-connecting-ip") || "local";
  // state-changing calls must come from this site's own pages
  if (method !== "GET" && request.headers.get("origin") && request.headers.get("origin") !== origin) return fail(403, "來源不符");
  const user = await currentUser(request, env), owners = await ownersFor(db, user?.email);

  if (p === "/api/login" && method === "POST") {
    if (!(await allow(db, `login:${await sha256(ip)}:${nowIso().slice(0, 13)}`, 30))) return fail(429, "登入次數過於頻繁，請稍後再試");
    let u; try { u = await verifyGoogle(body.credential); } catch (e) { console.log("google verify", e.message); return fail(502, "暫時無法驗證 Google 帳號，請稍後再試"); }
    if (!u) return fail(401, "Google 登入驗證失敗");
    return withCookie(json({ email: u.email, name: u.name, picture: u.picture }), await sessionCookie(env, u));
  }
  if (p === "/api/logout" && method === "POST") return withCookie(json({ ok: true }), clearCookie());
  if (p === "/api/me") {
    if (!user) return json({ email: null, client_id: GOOGLE_CLIENT_ID });
    const [mine, theirs] = await db.batch([
      db.prepare("SELECT viewer FROM shares WHERE owner = ?1 ORDER BY created_at").bind(user.email),
      db.prepare("SELECT owner FROM shares WHERE viewer = ?1 ORDER BY created_at").bind(user.email)]);
    return json({ ...user, client_id: GOOGLE_CLIENT_ID, shared_with: mine.results.map((r) => r.viewer), shared_from: theirs.results.map((r) => r.owner) });
  }
  // phone notifications (web push)
  if (p === "/api/push/key") return json({ key: vapidReady(env) ? env.VAPID_PUBLIC : null });
  if (p === "/api/push" && ["POST", "DELETE"].includes(method)) {
    if (!user) return fail(401, "請先登入");
    const sub = body.subscription || {}, ep = String(sub.endpoint || body.endpoint || "");
    if (!/^https:\/\/[^\s]{10,800}$/.test(ep)) return fail(400, "通知設定無效");
    if (method === "DELETE") { await db.prepare("DELETE FROM push_subs WHERE endpoint = ?1 AND email = ?2").bind(ep, user.email).run(); return json({ ok: true }); }
    const k = sub.keys || {};
    if (!/^[\w-]{40,200}$/.test(k.p256dh || "") || !/^[\w-]{10,60}$/.test(k.auth || "")) return fail(400, "通知設定無效");
    const n = await db.prepare("SELECT COUNT(*) AS n FROM push_subs WHERE email = ?1").bind(user.email).first();
    if (n.n >= 10) await db.prepare("DELETE FROM push_subs WHERE endpoint IN (SELECT endpoint FROM push_subs WHERE email = ?1 ORDER BY created_at LIMIT 1)").bind(user.email).run();
    await db.prepare("INSERT INTO push_subs (endpoint, email, p256dh, auth, created_at) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(endpoint) DO UPDATE SET email = excluded.email, p256dh = excluded.p256dh, auth = excluded.auth")
      .bind(ep, user.email, k.p256dh, k.auth, nowIso()).run();
    return json({ ok: true });
  }
  if (p === "/api/push/test" && method === "POST") {
    if (!user) return fail(401, "請先登入");
    if (!(await allow(db, `pushtest:${user.email}:${nowIso().slice(0, 13)}`, 6))) return fail(429, "測試次數過多，請稍後再試");
    const n = await pushTo(env, [user.email], { title: "SKUMA FLIGHTS・測試通知", body: "手機通知已開啟。出現低價時，會像這樣通知你。", url: "/" });
    return n ? json({ ok: true, n }) : fail(400, "這個帳號還沒有開啟通知的裝置");
  }
  if (p === "/api/shares" && ["POST", "DELETE"].includes(method)) {
    if (!user) return fail(401, "請先登入");
    const viewer = String(body.email || url.searchParams.get("email") || "").trim().toLowerCase();
    if (!EMAIL.test(viewer) || viewer === user.email) return fail(400, "請輸入對方的 Google 信箱");
    if (method === "DELETE") { await db.prepare("DELETE FROM shares WHERE owner = ?1 AND viewer = ?2").bind(user.email, viewer).run(); return json({ ok: true }); }
    const n = await db.prepare("SELECT COUNT(*) AS n FROM shares WHERE owner = ?1").bind(user.email).first();
    if (n.n >= 10) return fail(400, "最多共享給 10 個帳號");
    await db.prepare("INSERT OR IGNORE INTO shares (owner, viewer, created_at) VALUES (?1, ?2, ?3)").bind(user.email, viewer, nowIso()).run();
    return json({ ok: true });
  }

  if (p === "/api/health") return json({ ok: true });
  if (p === "/api/meta") return json({ places: PLACES, aliases: ALIASES, airlines: AIRLINES, airline_groups: AIRLINE_GROUPS, templates: TEMPLATES, fields: FIELDS, default_mail: DEFAULT_MAIL, limits: LIMITS });

  if (p === "/api/preview" && method === "POST") {
    let n; try { n = normalise({ name: body.name || "範例模組", emails: { to: ["a@example.com"] }, config: { dests: ["CMB"] }, mail: body.mail }); } catch (e) { return fail(400, e.error); }
    return json({ subject: subjectOf(n.mail, SAMPLE_ITEMS, n.name, "降價通知", taipeiDay()),
      html: renderMail({ mail: n.mail, name: n.name, items: SAMPLE_ITEMS, type: "降價通知（範例）", intro: `找到 ${SAMPLE_ITEMS.length} 筆降價機票。`, footer: "這是預覽，內容為範例資料。" }) });
  }

  if (p === "/api/promos") {
    const r = await db.prepare("SELECT v FROM settings WHERE k = 'promos_checked'").first();
    return json(r ? JSON.parse(r.v) : { day: null, items: [] });
  }
  // notification history: every drop alert of the last 30 days on routes this user can see
  if (p === "/api/alerts") {
    if (!user) return fail(401, "請先登入");
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const rs = (await db.prepare(`SELECT a.module_id, a.key, a.dep, a.price, a.rules, a.sent_at, q.spec FROM alerts a JOIN modules m ON m.id = a.module_id LEFT JOIN queries q ON q.key = a.key
      WHERE m.owner IN (SELECT value FROM json_each(?1)) AND a.sent_at >= ?2 ORDER BY a.sent_at DESC LIMIT 600`).bind(JSON.stringify(owners), since).all()).results;
    const g = new Map();
    for (const r of rs) { const id = `${r.module_id}|${r.key}|${r.sent_at}`; let x = g.get(id);
      if (!x) { const sp = r.spec ? JSON.parse(r.spec) : {}; g.set(id, x = { module: r.module_id, key: r.key, at: r.sent_at, from: cityOf(sp.o), to: placeOf(sp.d), days: sp.days || 0, price: r.price, deps: [], err: false }); }
      x.price = Math.min(x.price, r.price); x.deps.push(r.dep); if (String(r.rules).includes("E")) x.err = true; }
    const items = [...g.values()].map((x) => ({ ...x, deps: [...new Set(x.deps)].sort() })).slice(0, 100);
    return json({ items });
  }
  if (p === "/api/mine") {
    const day = taipeiDay(), gone = [];
    if (!user) return json({ signed_in: false, modules: [], routes: [], gone, order: [] });
    const ids = (await db.prepare("SELECT id FROM modules WHERE owner IN (SELECT value FROM json_each(?1)) ORDER BY created_at DESC LIMIT 200").bind(JSON.stringify(owners)).all()).results.map((r) => r.id);
    if (!ids.length) return json({ signed_in: true, modules: [], routes: [], gone, order: [] });
    const j = JSON.stringify(ids);
    const [mods, routes] = await db.batch([
      db.prepare("SELECT m.id, m.name, m.status, m.owner, COALESCE(json_extract(m.config, '$.merge'), 1) AS merge, mq.key FROM modules m JOIN module_queries mq ON mq.module_id = m.id WHERE m.id IN (SELECT value FROM json_each(?1)) ORDER BY m.created_at DESC").bind(j),
      db.prepare(`SELECT q.key, q.spec, q.split, t.low, t.high, t.avg, t.n, t.spark, t.spark_d, b.dep AS low_dep, b.typ_lo, b.typ_hi
        FROM queries q LEFT JOIN (
          SELECT key, MIN(price) AS low, MAX(price) AS high, AVG(price) AS avg, COUNT(*) AS n, json_group_array(price) AS spark, json_group_array(dep) AS spark_d
          FROM (SELECT key, dep, price FROM latest WHERE state = 'ok' AND seen_day >= date(?2, '-10 day') AND dep > ?2 ORDER BY key, dep) GROUP BY key
        ) t ON t.key = q.key
        LEFT JOIN latest b ON b.key = q.key AND b.dep = (SELECT dep FROM latest WHERE key = q.key AND state = 'ok' AND seen_day >= date(?2, '-10 day') AND dep > ?2 ORDER BY price, dep LIMIT 1)
        WHERE q.key IN (SELECT key FROM module_queries WHERE module_id IN (SELECT value FROM json_each(?1)))`).bind(j, day),
    ]);
    const ms = {};
    for (const r of mods.results) (ms[r.id] ||= { id: r.id, name: r.name, status: r.status, owner: r.owner, merge: r.merge !== 0, keys: [] }).keys.push(r.key);
    const ord = await db.prepare("SELECT v FROM settings WHERE k = ?1").bind("order:" + user.email).first();
    return json({ signed_in: true, gone, order: ord ? JSON.parse(ord.v) : [], modules: Object.values(ms), routes: routes.results.map((r) => { const spec = JSON.parse(r.spec); return { ...r, spec, place: placeOf(spec.d) }; }) });
  }

  if (p === "/api/order" && method === "PUT") {
    const keys = (Array.isArray(body.keys) ? body.keys : []).map(String).filter((k) => k.length < 200).slice(0, 300);
    if (!user) return fail(401, "請先登入");
    if (!(await allow(db, `order:${await sha256(ip)}:${nowIso().slice(0, 13)}`, 120))) return fail(429, "操作過於頻繁，請稍後再試");
    await db.prepare("INSERT INTO settings (k, v) VALUES (?2, ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(keys), "order:" + user.email).run();
    return json({ ok: true });
  }
  if (p.startsWith("/api/claim")) return fail(410, "請改用 Google 登入");   // replaced by Google sign-in

  if (p === "/api/modules" && method === "POST") {
    if (!user) return fail(401, "請先登入");
    let n; try { n = normalise(body); } catch (e) { return fail(e.status || 400, e.error); }
    const owner = owners.includes(String(body.owner || "")) ? String(body.owner) : user.email;
    if (!(await allow(db, `create:${await sha256(ip)}:${nowIso().slice(0, 13)}`, LIMITS.createPerHour))) return fail(429, "建立次數太頻繁，請一小時後再試");
    const cnt = n.emails.to.length ? await db.prepare("SELECT COUNT(*) AS n FROM modules m, json_each(m.emails, '$.to') j WHERE j.value = ?1").bind(n.emails.to[0]).first() : { n: 0 };
    if (cnt.n >= LIMITS.perEmail) return fail(400, `同一個 Email 最多建立 ${LIMITS.perEmail} 個監控`);
    const id = randHex(8), token = randHex(32), now = nowIso();
    await db.prepare("INSERT INTO modules (id, name, emails, config, mail, is_public, status, token_hash, created_at, updated_at, owner) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'pending', ?7, ?8, ?8, ?9)")
      .bind(id, n.name, JSON.stringify(n.emails), JSON.stringify(n.config), JSON.stringify(n.mail), n.is_public, await sha256(token), now, owner).run();
    await saveQueries(db, id, n.keys);
    // addresses already verified on any route count as verified here too: the route starts at once
    // the signed-in Google address is already verified by Google; so is any address confirmed before
    const known = [...new Set([...(await db.prepare("SELECT DISTINCT email FROM confirms WHERE confirmed_at IS NOT NULL AND email IN (SELECT value FROM json_each(?1))").bind(JSON.stringify(n.emails.to)).all()).results.map((r) => r.email),
      ...[...n.emails.to, ...n.emails.cc, ...n.emails.bcc].filter((e) => e === user.email)])];
    if (known.length || !n.emails.to.length) {
      await db.batch([...(await Promise.all(known.map(async (e) => db.prepare("INSERT INTO confirms (token_hash, module_id, email, confirmed_at, sent_at) VALUES (?1, ?2, ?3, ?4, ?4)").bind(await sha256(randHex(24)), id, e, now)))),
        db.prepare("UPDATE modules SET status = 'active' WHERE id = ?1").bind(id)]);
      env.ctx?.waitUntil(kickScan(env));
    }
    let mailed = true;
    try { await sendConfirms(env, origin, { id, ...n }, token); } catch (e) { mailed = false; console.log("confirm mail failed:", e.message); }
    return json({ id, token, keys: n.keys.length, mailed, active: known.length > 0 || !n.emails.to.length });
  }

  let m = p.match(/^\/api\/modules\/([0-9a-f]{16})(\/\w+)?$/);
  if (m) {
    const id = m[1], sub = m[2] || "";
    if (!user) return fail(401, "請先登入");
    const a = await authed(request, env, id, owners);
    if (!a.m) return fail(404, "找不到這個監控");
    const mod = a.m;
    if (sub === "/data" && method === "GET") {
      if (!a.ok) return fail(403, "沒有權限");
      const day = taipeiDay(), key = url.searchParams.get("key");
      if (key) {
        const own = await db.prepare("SELECT 1 FROM module_queries WHERE module_id = ?1 AND key = ?2").bind(id, key).first();
        if (!own) return fail(404, "找不到這條航線");
        const curve = await db.prepare("SELECT dep, price, seen_day, info, suspicious AS x FROM latest WHERE key = ?1 AND state = 'ok' AND seen_day >= date(?2, '-10 day') AND dep > ?2 ORDER BY dep").bind(key, day).all();
        const al = await db.prepare("SELECT dep, price, sent_at FROM alerts WHERE module_id = ?1 AND key = ?2 ORDER BY id DESC LIMIT 50").bind(id, key).all();
        return json({ curve: curve.results, alerts: al.results });
      }
      const keys = await db.prepare(`SELECT q.key, q.spec, q.split, COUNT(l.dep) AS n, MIN(l.price) AS low, MAX(l.seen_day) AS seen,
        (SELECT dep FROM latest WHERE key = q.key AND state = 'ok' AND seen_day >= date(?2, '-10 day') AND dep > ?2 ORDER BY price, dep LIMIT 1) AS low_dep
        FROM module_queries mq JOIN queries q ON q.key = mq.key LEFT JOIN latest l ON l.key = q.key AND l.state = 'ok' AND l.seen_day >= date(?2, '-10 day') AND l.dep > ?2
        WHERE mq.module_id = ?1 GROUP BY q.key`).bind(id, day).all();
      const al = a.ok ? await db.prepare("SELECT key, dep, price, rules, sent_at FROM alerts WHERE module_id = ?1 ORDER BY id DESC LIMIT 30").bind(id).all() : { results: [] };
      return json({ module: publicView(mod), keys: keys.results.map((k) => ({ ...k, spec: JSON.parse(k.spec), place: placeOf(JSON.parse(k.spec).d) })), alerts: al.results });
    }
    if (!a.ok) return fail(403, "沒有權限，請用管理連結開啟");
    if (sub === "" && method === "GET") {
      const cf = await db.prepare("SELECT email, confirmed_at FROM confirms WHERE module_id = ?1").bind(id).all();
      const em = JSON.parse(mod.emails), mk = (l) => (l || []).map(maskMail);
      return json({ ...publicView(mod), emails: { to: mk(em.to), cc: mk(em.cc), bcc: mk(em.bcc) }, mail: JSON.parse(mod.mail), confirmed: mk(cf.results.filter((r) => r.confirmed_at).map((r) => r.email)) });
    }
    if (["PUT", "DELETE"].includes(method) && !(await allow(db, `edit:${await sha256(ip)}:${nowIso().slice(0, 13)}`, LIMITS.editPerHour))) return fail(429, "操作過於頻繁，請稍後再試");
    if (sub === "" && method === "PUT") {
      const old = JSON.parse(mod.emails); body.emails = { to: unmask(body.emails?.to, old.to), cc: unmask(body.emails?.cc, old.cc), bcc: unmask(body.emails?.bcc, old.bcc) };
      let n; try { n = normalise(body); } catch (e) { return fail(e.status || 400, e.error); }
      await db.prepare("UPDATE modules SET name = ?2, emails = ?3, config = ?4, mail = ?5, is_public = ?6, updated_at = ?7 WHERE id = ?1")
        .bind(id, n.name, JSON.stringify(n.emails), JSON.stringify(n.config), JSON.stringify(n.mail), n.is_public, nowIso()).run();
      await saveQueries(db, id, n.keys);
      const all = [...n.emails.to, ...n.emails.cc, ...n.emails.bcc];
      await db.prepare("DELETE FROM confirms WHERE module_id = ?1 AND email NOT IN (SELECT value FROM json_each(?2))").bind(id, JSON.stringify(all)).run();
      if (all.includes(user.email) && !(await db.prepare("SELECT 1 FROM confirms WHERE module_id = ?1 AND email = ?2 AND confirmed_at IS NOT NULL").bind(id, user.email).first())) {
        // the editor's own Google address needs no confirmation mail
        await db.prepare("INSERT INTO confirms (token_hash, module_id, email, confirmed_at, sent_at) VALUES (?1, ?2, ?3, ?4, ?4)").bind(await sha256(randHex(24)), id, user.email, nowIso()).run();
        if (mod.status === "pending" && n.emails.to.includes(user.email)) { await db.prepare("UPDATE modules SET status = 'active' WHERE id = ?1").bind(id).run(); mod.status = "active"; }
      }
      try { await sendConfirms(env, origin, { id, ...n }, null); } catch (e) { console.log("confirm mail failed:", e.message); }
      if (mod.status === "pending" && !n.emails.to.length) { await db.prepare("UPDATE modules SET status = 'active' WHERE id = ?1").bind(id).run(); mod.status = "active"; }
      if (mod.status === "active") env.ctx?.waitUntil(kickScan(env));
      return json({ ok: true, keys: n.keys.length });
    }
    if (sub === "" && method === "DELETE") {
      await db.batch(["modules WHERE id", "module_queries WHERE module_id", "confirms WHERE module_id", "alerts WHERE module_id", "tokens WHERE module_id"].map((t) => db.prepare(`DELETE FROM ${t} = ?1`).bind(id)));
      return json({ ok: true });
    }
    if (sub === "/detach" && method === "POST") {
      const key = String(body.key || ""), ks = (await db.prepare("SELECT key FROM module_queries WHERE module_id = ?1").bind(id).all()).results.map((r) => r.key);
      if (!ks.includes(key)) return fail(404, "找不到這條航線");
      if (ks.length === 1) return json({ id });
      const q = await db.prepare("SELECT spec FROM queries WHERE key = ?1").bind(key).first(), sp = JSON.parse(q.spec), old = JSON.parse(mod.config);
      const city = Object.values(PLACES).flat().find(([, code]) => code === sp.d)?.[0] || sp.d;
      const cfg = { ...old, dests: [city], origins: sp.r && sp.r !== sp.o ? [sp.o, sp.r] : [sp.o], open_jaw: !!(sp.r && sp.r !== sp.o), days: [sp.days], skip: [] };
      let n; try { n = normalise({ name: "", emails: JSON.parse(mod.emails), config: cfg, mail: JSON.parse(mod.mail) }); } catch (e) { return fail(400, e.error); }
      n.config.skip = n.keys.filter((k) => k.key !== key).map((k) => k.key); n.keys = n.keys.filter((k) => k.key === key);
      if (!n.keys.length) return fail(400, "無法拆分這條航線");
      n.name = city;
      const nid = randHex(8), now = nowIso(), cf = (await db.prepare("SELECT email, confirmed_at, sent_at FROM confirms WHERE module_id = ?1").bind(id).all()).results;
      await db.batch([
        db.prepare("INSERT INTO modules (id, name, emails, config, mail, is_public, status, token_hash, baseline_sent, created_at, updated_at, owner) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?8, ?9, ?9, ?10)")
          .bind(nid, n.name, mod.emails, JSON.stringify(n.config), mod.mail, mod.status, await sha256(randHex(32)), mod.baseline_sent, now, mod.owner),
        ...(await Promise.all(cf.map(async (r) => db.prepare("INSERT INTO confirms (token_hash, module_id, email, confirmed_at, sent_at) VALUES (?1, ?2, ?3, ?4, ?5)").bind(await sha256(randHex(24)), nid, r.email, r.confirmed_at, r.sent_at)))),
        db.prepare("UPDATE alerts SET module_id = ?2 WHERE module_id = ?1 AND key = ?3").bind(id, nid, key),
        db.prepare("DELETE FROM module_queries WHERE module_id = ?1 AND key = ?2").bind(id, key),
        db.prepare("UPDATE modules SET config = json_set(config, '$.skip', json(?2)), updated_at = ?3 WHERE id = ?1").bind(id, JSON.stringify([...new Set([...(old.skip || []), key])]), now),
      ]);
      await saveQueries(db, nid, n.keys);
      return json({ id: nid });
    }
    if (sub === "/scan" && method === "POST") {
      if (mod.status !== "active") return fail(400, mod.status === "pending" ? "請先完成信箱驗證" : "此航線已暫停");
      const err = await kickScan(env);
      return err ? fail(502, "無法啟動查價：" + err) : json({ ok: true });
    }
    if (sub === "/resend" && method === "POST") {
      const m2 = { id, name: mod.name, emails: JSON.parse(mod.emails), mail: JSON.parse(mod.mail) };
      let n; try { n = await sendConfirms(env, origin, m2, null); } catch (e) { return fail(502, e.message === "mail not configured" ? "寄信功能尚未開通，請稍後再試" : "寄信失敗，請稍後再試"); }
      return n ? json({ ok: true, sent: n }) : fail(429, "今天的確認信已達上限，或所有 Email 都已確認");
    }
    if (sub === "/status" && method === "POST") {
      if (mod.status === "pending") return fail(400, "請先完成 Email 確認");
      await db.prepare("UPDATE modules SET status = ?2, updated_at = ?3 WHERE id = ?1").bind(id, body.status === "paused" ? "paused" : "active", nowIso()).run();
      return json({ ok: true });
    }
    if (sub === "/testmail" && method === "POST") {
      if (!(await allow(db, `test:${id}:${taipeiDay()}`, LIMITS.testPerDay))) return fail(429, `測試信每天最多 ${LIMITS.testPerDay} 封`);
      const cf = await db.prepare("SELECT email FROM confirms WHERE module_id = ?1 AND confirmed_at IS NOT NULL").bind(id).all();
      const ok = new Set(cf.results.map((r) => r.email)), em = JSON.parse(mod.emails), mail = JSON.parse(mod.mail);
      const to = em.to.filter((e) => ok.has(e));
      if (!to.length) return fail(400, "還沒有已確認的 Email");
      try {
        await sendMail(env, { to, subject: "[測試] " + subjectOf(mail, SAMPLE_ITEMS, mod.name, "降價通知", taipeiDay()), fromName: mail.sender_name,
          html: renderMail({ mail, name: mod.name, items: SAMPLE_ITEMS, type: "測試信（範例資料）", intro: "這是測試信，內容為範例資料。" }) });
      } catch (e) { return fail(502, "寄信失敗：" + e.message); }
      return json({ ok: true });
    }
  }

  if (p === "/api/confirm" && method === "POST") {
    const h = await sha256(String(body.t || ""));
    const c = await db.prepare("SELECT module_id, email FROM confirms WHERE token_hash = ?1").bind(h).first();
    if (!c) return fail(404, "連結無效或已過期");
    await db.batch([
      db.prepare("UPDATE confirms SET confirmed_at = COALESCE(confirmed_at, ?2) WHERE token_hash = ?1").bind(h, nowIso()),
      db.prepare("UPDATE modules SET status = 'active' WHERE id = ?1 AND status = 'pending' AND EXISTS (SELECT 1 FROM json_each(modules.emails, '$.to') WHERE value = ?2)").bind(c.module_id, c.email),
    ]);
    const mod = await db.prepare("SELECT name, status FROM modules WHERE id = ?1").bind(c.module_id).first();
    if (mod?.status === "active") env.ctx?.waitUntil(kickScan(env));
    return json({ ok: true, name: mod?.name, id: c.module_id });
  }

  if (p === "/api/quick" && method === "POST") {
    const id = String(body.id || ""), act = body.a === "delete" ? "delete" : "pause";
    if (!/^[0-9a-f]{16}$/.test(id) || !safeEq(await hmac(env.RUNNER_SECRET, `${id}:${act}`), String(body.s || ""))) return fail(403, "連結無效");
    if (act === "pause") await db.prepare("UPDATE modules SET status = 'paused' WHERE id = ?1 AND status = 'active'").bind(id).run();
    else await db.batch(["modules WHERE id", "module_queries WHERE module_id", "confirms WHERE module_id", "alerts WHERE module_id", "tokens WHERE module_id"].map((t) => db.prepare(`DELETE FROM ${t} = ?1`).bind(id)));
    return json({ ok: true });
  }
  return fail(404, "not found");
}

// Search-page relay for the scanner. Google throttles the shared GitHub runner addresses (ADR-069) but answers
// Cloudflare's network, so scan jobs fetch Google Flights search pages through here. Only Google Flights search
// URLs, only with a run token from /runner/pagetoken; only the ds:1 data block is returned (a few KB, not 2 MB).
const GF_PAGE = "https://www.google.com/travel/flights?tfs=";
const SOCS = "CAISNQgQEitib3FfaWRlbnRpdHlmcm9udGVuZHVpc2VydmVyXzIwMjQwMzE3LjA5X3AwGgJlbiADGgYIgLC_rwY";
async function page(url, env, request) {
  const u = url.searchParams.get("u") || "", t = url.searchParams.get("t") || "", x = Number(url.searchParams.get("x"));
  const owner = (await currentUser(request, env))?.email === "point2955@gmail.com";   // the site owner may check the relay by hand
  if (!owner && (!env.RUNNER_SECRET || !(x > Date.now() / 1000) || !safeEq(await hmac(env.RUNNER_SECRET, `page:${x}`), t))) return fail(401, "bad token");
  if (!u.startsWith(GF_PAGE) || u.length > 2000) return fail(400, "not a search page");
  const hl = new URL(u).searchParams.get("hl") || "en";
  const r = await fetch(u, { redirect: "follow", headers: {
    "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "accept": "text/html,application/xhtml+xml", "accept-language": hl, cookie: `SOCS=${SOCS}` } });
  const html = await r.text(), at = html.indexOf("AF_initDataCallback({key: 'ds:1'"), end = at < 0 ? -1 : html.indexOf("});", at);
  const body = end > 0 ? html.slice(at, end + 3) : "";
  return new Response(body, { status: r.status, headers: { "content-type": "text/plain; charset=utf-8", "x-final-url": r.url.slice(0, 300), "cache-control": "no-store" } });
}

async function runner(request, env, url) {
  const db = env.DB, p = url.pathname, raw = await request.text();
  const ts = request.headers.get("x-ts") || "", sig = request.headers.get("x-sig") || "";
  if (!env.RUNNER_SECRET || Math.abs(Date.now() / 1000 - Number(ts)) > 300) return fail(401, "stale");
  if (!safeEq(await hmac(env.RUNNER_SECRET, `${ts}\n${request.method}\n${p}${url.search}\n${await sha256(raw)}`), sig)) return fail(401, "bad signature");
  const b = raw ? JSON.parse(raw) : {};

  // a short-lived token that lets this run's scan jobs (which hold no secrets) fetch search pages through /runner/page
  if (p === "/runner/pagetoken") {
    const x = Math.floor(Date.now() / 1000) + 4 * 3600;
    return json({ t: await hmac(env.RUNNER_SECRET, `page:${x}`), x });
  }
  if (p === "/runner/promos") {   // promotions that were priced and found below Google's typical range
    const items = (b.items || []).slice(0, 20).filter((x) => /^https:\/\//.test(x.url || ""));
    await db.prepare("INSERT INTO settings (k, v) VALUES ('promos_checked', ?1) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify({ day: b.day, items })).run();
    return json({ ok: true, n: items.length });
  }
  if (p === "/runner/keys") {
    const r = await db.prepare(`SELECT q.key, q.spec, q.split, m.id, m.config, m.baseline_sent FROM modules m
      JOIN module_queries mq ON mq.module_id = m.id JOIN queries q ON q.key = mq.key WHERE m.status = 'active'`).all();
    const keys = {};
    for (const row of r.results) {
      const c = JSON.parse(row.config);
      (keys[row.key] ||= { key: row.key, spec: { ...JSON.parse(row.spec), split: row.split }, subs: [] }).subs.push({
        module: row.id, baseline: row.baseline_sent, weekdays: c.weekdays, date_from: c.date_from, date_to: c.date_to, window: c.window, target: c.target, cap: c.cap, rules: c.rules });
    }
    return json({ day: taipeiDay(), keys: Object.values(keys) });
  }
  if (p === "/runner/state") {
    const key = url.searchParams.get("key"), day = url.searchParams.get("day"), slot = url.searchParams.get("slot");
    const back = (n) => new Date(Date.parse(day) - n * 864e5).toISOString().slice(0, 10);
    const [latest, s60, s30, al] = await db.batch([
      db.prepare("SELECT dep, state, price, seen_day, suspicious FROM latest WHERE key = ?1 AND dep > ?2").bind(key, day),
      db.prepare(`SELECT dep, COUNT(*) AS n, AVG(price) AS m, SUM(1.0 * price * price) AS ss FROM prices WHERE key = ?1 AND slot = 'am' AND obs_day >= ?2 AND obs_day ${slot === "am" ? "<" : "<="} ?3 AND dep > ?3 GROUP BY dep`).bind(key, back(60), day),
      db.prepare("SELECT dep, COUNT(DISTINCT obs_day) AS n, MIN(price) AS mn FROM prices WHERE key = ?1 AND obs_day >= ?2 AND NOT (obs_day = ?3 AND slot = ?4) AND dep > ?3 GROUP BY dep").bind(key, back(30), day, slot),
      db.prepare("SELECT module_id, dep, price FROM alerts a WHERE key = ?1 AND dep > ?2 AND id = (SELECT MAX(id) FROM alerts WHERE module_id = a.module_id AND key = a.key AND dep = a.dep)").bind(key, day),
    ]);
    return json({ latest: latest.results, s60: s60.results, s30: s30.results, alerts: al.results });
  }
  if (p === "/runner/prices") {
    const rows = Object.entries(b.results || {}).map(([d, v]) => ({ d, s: v.s, p: v.p ?? null, x: (b.susp || []).includes(d) ? 1 : 0, lo: v.g?.lo ?? null, hi: v.g?.hi ?? null, a: v.a ? JSON.stringify({ n: String(v.a.n || '').slice(0, 40), t: String(v.a.t || '').slice(0, 5), s: Number(v.a.s) || 0, m: Number(v.a.m) || 0, l: legsOf(v.a.l), ...(Array.isArray(v.a.r) && v.a.r.length ? { r: legsOf(v.a.r) } : {}) }) : null }));
    const j = JSON.stringify(rows), ago = (n) => new Date(Date.parse(b.day) - n * 864e5).toISOString().slice(0, 10);
    const st = [
      db.prepare("INSERT OR REPLACE INTO prices (key, dep, obs_day, slot, price) SELECT ?1, j.value->>'d', ?2, ?3, j.value->>'p' FROM json_each(?4) j WHERE j.value->>'s' = 'ok'").bind(b.key, b.day, b.slot, j),
      db.prepare(`INSERT INTO latest (key, dep, state, price, seen_day, suspicious, typ_lo, typ_hi, info) SELECT ?1, j.value->>'d', j.value->>'s', j.value->>'p', ?2, j.value->>'x', j.value->>'lo', j.value->>'hi', j.value->>'a' FROM json_each(?3) j WHERE true
        ON CONFLICT(key, dep) DO UPDATE SET
          -- a failed fetch says nothing about the fare: keep the last price (it ages out of view after 3 days, see FRESH)
          state = CASE WHEN excluded.state = 'fail' AND latest.state = 'ok' THEN 'ok' ELSE excluded.state END,
          suspicious = CASE WHEN excluded.state = 'fail' THEN latest.suspicious ELSE excluded.suspicious END,
          typ_lo = COALESCE(excluded.typ_lo, latest.typ_lo), typ_hi = COALESCE(excluded.typ_hi, latest.typ_hi),
          info = CASE WHEN excluded.state <> 'ok' THEN latest.info
            WHEN json_extract(excluded.info, '$.r') IS NULL AND json_extract(latest.info, '$.r') IS NOT NULL
              AND excluded.price = latest.price AND latest.state = 'ok'
              AND json_extract(latest.info, '$.l[0].f') = json_extract(excluded.info, '$.l[0].f') AND json_extract(latest.info, '$.l[0].c') = json_extract(excluded.info, '$.l[0].c')
            THEN json_set(excluded.info, '$.r', json_extract(latest.info, '$.r')) ELSE excluded.info END,
          price = CASE WHEN excluded.state = 'ok' THEN excluded.price ELSE latest.price END,
          seen_day = CASE WHEN excluded.state = 'fail' THEN latest.seen_day ELSE excluded.seen_day END`).bind(b.key, b.day, j),
      // history is kept forever; after 90 days only the morning price of each day is kept
      db.prepare("DELETE FROM prices WHERE key = ?1 AND obs_day < ?2 AND slot = 'pm'").bind(b.key, ago(90)),
      db.prepare("DELETE FROM latest WHERE key = ?1 AND dep <= ?2").bind(b.key, b.day),
    ];
    if (b.split) st.push(db.prepare("UPDATE queries SET split = 1 WHERE key = ?1").bind(b.key));
    await db.batch(st);
    return json({ ok: true, rows: rows.length });
  }
  if (p === "/runner/notify") {
    const mod = await db.prepare("SELECT * FROM modules WHERE id = ?1 AND status = 'active'").bind(b.module).first();
    if (!mod) return json({ sent: false, reason: "inactive" });
    const [cf, qs] = await db.batch([
      db.prepare("SELECT email FROM confirms WHERE module_id = ?1 AND confirmed_at IS NOT NULL").bind(mod.id),
      db.prepare("SELECT q.key, q.spec, q.split FROM module_queries mq JOIN queries q ON q.key = mq.key WHERE mq.module_id = ?1").bind(mod.id),
    ]);
    const ok = new Set(cf.results.map((r) => r.email)), em = JSON.parse(mod.emails), mail = JSON.parse(mod.mail);
    const pick = (l) => l.filter((e) => ok.has(e));
    const specs = Object.fromEntries(qs.results.map((q) => [q.key, { ...JSON.parse(q.spec), split: q.split }]));
    const items = (b.items || []).filter((i) => specs[i.key]).map((i) => ({ ...i, spec: specs[i.key] }));
    const baseline = b.type === "baseline", type = baseline ? "基準報告" : "降價通知", o = url.origin;
    // phone notifications go to the route's owner and everyone the owner shares with
    let pushed = 0;
    if (!baseline && items.length) {
      const people = [mod.owner, ...(await db.prepare("SELECT viewer FROM shares WHERE owner = ?1").bind(mod.owner).all()).results.map((r) => r.viewer)].filter(Boolean);
      const top = [...items].sort((a, c) => a.price - c.price)[0], place = placeOf(top.spec.d);
      const err = (top.rules || []).includes("E");
      pushed = await pushTo(env, people, { title: err ? "SKUMA FLIGHTS・疑似錯價" : "SKUMA FLIGHTS・降價通知",
        // which route, which day, how long: enough to know at a glance; tapping opens that route's detail
        body: `${cityOf(top.spec.o)} → ${place}${top.spec.days ? `・${top.spec.days} 天` : "・單程"}\nNT$${Number(top.price).toLocaleString("en-US")}　${String(top.dep || "").slice(5).replace("-", "/")} 出發${items.length > 1 ? `（另有 ${items.length - 1} 筆）` : ""}`,
        url: `/?open=${encodeURIComponent(mod.id)}&k=${encodeURIComponent(top.key)}`, tag: `fare-${mod.id}` });
    }
    if (!pick(em.to).length || !items.length) {
      if (pushed && !baseline) { const rows = items.flatMap((i) => (i.deps || [i.dep]).map((d) => ({ k: i.key, d, p: i.price, r: (i.rules || []).join(""), x: JSON.stringify(i.detail || null) })));
        await db.prepare("INSERT INTO alerts (module_id, key, dep, price, rules, detail, sent_at) SELECT ?1, j.value->>'k', j.value->>'d', j.value->>'p', j.value->>'r', j.value->>'x', ?2 FROM json_each(?3) j").bind(mod.id, nowIso(), JSON.stringify(rows)).run();
        return json({ sent: true, pushed }); }
      return json({ sent: false, reason: "nothing to send" });
    }
    const q = async (a) => `${o}/quick?id=${mod.id}&a=${a}&s=${await hmac(env.RUNNER_SECRET, `${mod.id}:${a}`)}`;
    const html = renderMail({ mail, name: mod.name, items, type,
      intro: baseline ? "已開始監控。以下是目前各航線最便宜的出發日，之後出現更低的價格時會再通知你。" : `找到 ${items.length} 筆降價機票。`,
      footer: `<a href="${o}/?m=${mod.id}" style="color:#0071e3">查看價格走勢</a>　｜　<a href="${await q("pause")}" style="color:#6b7280">暫停這個監控</a>　｜　<a href="${await q("delete")}" style="color:#6b7280">刪除這個監控</a>` });
    try {
      await sendMail(env, { to: pick(em.to), cc: pick(em.cc), bcc: pick(em.bcc), fromName: mail.sender_name, html,
        subject: baseline ? `【首次查價報告】${mod.name}：目前最低價出發日` : subjectOf(mail, items, mod.name, type, b.day) });
    } catch (e) { return fail(502, "mail: " + e.message); }
    if (baseline) await db.prepare("UPDATE modules SET baseline_sent = 1 WHERE id = ?1").bind(mod.id).run();
    else {
      const rows = items.flatMap((i) => (i.deps || [i.dep]).map((d) => ({ k: i.key, d, p: i.price, r: (i.rules || []).join(""), x: JSON.stringify(i.detail || null) })));
      await db.prepare("INSERT INTO alerts (module_id, key, dep, price, rules, detail, sent_at) SELECT ?1, j.value->>'k', j.value->>'d', j.value->>'p', j.value->>'r', j.value->>'x', ?2 FROM json_each(?3) j").bind(mod.id, nowIso(), JSON.stringify(rows)).run();
    }
    return json({ sent: true });
  }
  if (p === "/runner/run") {
    await db.prepare("INSERT INTO runs (started_at, slot, stats) VALUES (?1, ?2, ?3)").bind(nowIso(), String(b.slot), JSON.stringify(b.stats || {})).run();
    if (b.alert_admin && env.GMAIL_USER) {
      try { await sendMail(env, { to: [env.GMAIL_USER], subject: "【SKUMA FLIGHTS】查價失敗率過高", html: `<p>${esc(b.day)} ${esc(b.slot)} 這次執行的失敗率偏高。</p><pre>${esc(JSON.stringify(b.stats, null, 1))}</pre>` }); } catch {}
    }
    return json({ ok: true });
  }
  return fail(404, "not found");
}

// The daily scans start from here: GitHub's own schedule often runs 30 minutes to 2 hours late, Cloudflare's runs on the minute.
const CRON_SLOT = { "30 2 * * *": "watch", "30 4 * * *": "am", "30 8 * * *": "watch", "10 13 * * *": "pm" };
export default {
  async scheduled(event, env, ctx) {
    const slot = CRON_SLOT[event.cron];
    if (slot) ctx.waitUntil(kickScan(env, slot).then((e) => e && console.log("scheduled scan", slot, e)));
  },
  async fetch(request, env, ctx) {
    env = { ...env, ctx };
    const url = new URL(request.url);
    try {
      if (url.pathname === "/runner/page") return await page(url, env, request);
      if (url.pathname.startsWith("/runner/")) return await runner(request, env, url);
      if (url.pathname.startsWith("/api/")) return await api(request, env, url);
      return env.ASSETS.fetch(request);
    } catch (e) {
      console.log("error:", e.message);
      return fail(500, "系統錯誤，請稍後再試");
    }
  },
};
