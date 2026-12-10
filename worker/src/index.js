// Flight Watch — skeleton. Full API and pages follow spec.md.
const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      const row = await env.DB.prepare("SELECT count(*) AS n FROM modules").first();
      return Response.json({ ok: true, modules: row.n }, { headers: SECURITY_HEADERS });
    }
    const html = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>機票監控</title><body style="font-family:'Segoe UI','Microsoft JhengHei',sans-serif;background:#fff;color:#1f2937;max-width:640px;margin:80px auto;padding:0 20px">
<h1 style="font-size:22px">機票監控</h1><p>系統建置中。</p></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", ...SECURITY_HEADERS } });
  },
};
