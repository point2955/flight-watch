// Google sign-in: verify the ID token from Google Identity Services, then keep a signed session cookie.
import { fail, hmac, json, safeEq } from "./util.js";

export const GOOGLE_CLIENT_ID = "1092634778149-ted5nejljln2fu0q62qk776tgh2mkkqo.apps.googleusercontent.com";
const COOKIE = "fw_s", DAYS = 30;
const b64u = (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64u = (s) => decodeURIComponent(escape(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4))));
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const secret = (env) => env.SESSION_SECRET || env.RUNNER_SECRET || "";

async function googleKeys() {
  const cache = caches.default, req = new Request("https://www.googleapis.com/oauth2/v3/certs");
  let r = await cache.match(req);
  if (!r) {
    r = await fetch(req);
    if (!r.ok) throw new Error("google keys " + r.status);
    const age = Number(/max-age=(\d+)/.exec(r.headers.get("cache-control") || "")?.[1] || 3600);
    r = new Response(await r.text(), { headers: { "content-type": "application/json", "cache-control": `max-age=${Math.min(age, 21600)}` } });
    await cache.put(req, r.clone());
  }
  return (await r.json()).keys;
}

/** Check a Google ID token (RS256) and return its claims, or null. */
export async function verifyGoogle(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 3) return null;
  let head, claims;
  try { head = JSON.parse(unb64u(parts[0])); claims = JSON.parse(unb64u(parts[1])); } catch { return null; }
  if (head.alg !== "RS256") return null;
  const jwk = (await googleKeys()).find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, bytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  const now = Date.now() / 1000;
  if (!ok || claims.aud !== GOOGLE_CLIENT_ID || !["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)) return null;
  if (!(claims.exp > now - 60) || !(claims.iat < now + 300)) return null;
  if (claims.email_verified !== true || !claims.email) return null;
  return { email: String(claims.email).toLowerCase(), name: String(claims.name || "").slice(0, 60), picture: String(claims.picture || "").slice(0, 300) };
}

export async function sessionCookie(env, user) {
  const body = b64u(JSON.stringify({ e: user.email, n: user.name, p: user.picture, x: Math.floor(Date.now() / 1000) + DAYS * 86400 }));
  const sig = await hmac(secret(env), "fw-session." + body);
  return `${COOKIE}=${body}.${sig}; Path=/; Max-Age=${DAYS * 86400}; HttpOnly; Secure; SameSite=Lax`;
}
export const clearCookie = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

/** The signed-in user from the session cookie, or null. */
export async function currentUser(request, env) {
  const c = (request.headers.get("cookie") || "").split(/;\s*/).find((x) => x.startsWith(COOKIE + "="));
  if (!c || !secret(env)) return null;
  const [body, sig] = c.slice(COOKIE.length + 1).split(".");
  if (!body || !sig || !safeEq(sig, await hmac(secret(env), "fw-session." + body))) return null;
  try { const s = JSON.parse(unb64u(body)); return s.x > Date.now() / 1000 ? { email: s.e, name: s.n, picture: s.p } : null; } catch { return null; }
}

/** Accounts whose routes this user may see and edit: their own, plus every account shared with them. */
export async function ownersFor(db, email) {
  if (!email) return [];
  const r = await db.prepare("SELECT owner FROM shares WHERE viewer = ?1").bind(email).all();
  return [email, ...r.results.map((x) => x.owner).filter((o) => o !== email)];
}

export const withCookie = (res, cookie) => { const h = new Headers(res.headers); h.append("set-cookie", cookie); return new Response(res.body, { status: res.status, headers: h }); };
export { fail, json };
