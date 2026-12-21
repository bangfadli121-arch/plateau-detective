// Plateau Detective — Cloudflare Worker (free tier).
// Only job: OAuth token exchange/refresh + read-only API proxy so the
// client secret NEVER reaches the browser or repo.
// Env (wrangler secret put): HEVY_CLIENT_ID, HEVY_CLIENT_SECRET
// Vars: ALLOWED_ORIGIN (exact frontend origin), ALLOWED_REDIRECT_URIS
// (comma-separated exact redirect URIs registered in the Developer Portal).
// Optional KV binding TOKENS for refresh-token rotation storage.
// Endpoints per https://developers.hevy.com/authentication (checked 20 Dec 2026):
// authorize https://hevy.com/oauth/authorize, token https://hevy.com/api/token,
// API https://api.hevyapp.com/v1/* with Authorization: Bearer <access_token>.
const HEVY_API = 'https://api.hevyapp.com';
const TOKEN_URL = 'https://hevy.com/api/token';
const ALLOWED_PATHS = [/^workouts$/, /^exercise_templates(\/[\w-]+)?$/, /^user\/info$/];
const SESSION_TTL_SECONDS = 90 * 24 * 3600;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const cors = {
      'access-control-allow-origin': env.ALLOWED_ORIGIN || '*',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const json = (obj, status = 200) => new Response(JSON.stringify(obj),
      { status, headers: { ...cors, 'content-type': 'application/json' } });

    // One-time bootstrap: the Hevy secret is shown once in the portal and the
    // Cloudflare dashboard has no saved login, so the browser pastes it here
    // over HTTPS with a one-time token; it is stored server-side in KV and
    // never returned. Disabled once done or when BOOTSTRAP_TOKEN is removed.
    // Migrate to env secret_text (HEVY_CLIENT_SECRET) when dashboard access
    // exists, then delete the KV entry — env takes precedence below.
    if (url.pathname === '/bootstrap' && req.method === 'POST') {
      if (!env.BOOTSTRAP_TOKEN || !env.TOKENS) return json({ error: 'bootstrap_disabled' }, 403);
      if (await env.TOKENS.get('bootstrap_done')) return json({ error: 'bootstrap_done' }, 403);
      const { token, client_id, client_secret } = await req.json().catch(() => ({}));
      if (!token || token !== env.BOOTSTRAP_TOKEN) return json({ error: 'bad_token' }, 403);
      if (!client_id || !client_secret) return json({ error: 'missing_fields' }, 400);
      await env.TOKENS.put('hevy_client_id', client_id);
      await env.TOKENS.put('hevy_client_secret', client_secret);
      await env.TOKENS.put('bootstrap_done', new Date().toISOString());
      return json({ ok: true });
    }

    if (url.pathname === '/oauth/token' && req.method === 'POST') {
      const { code, redirect_uri } = await req.json().catch(() => ({}));
      if (!code) return json({ error: 'missing_code' }, 400);
      const allowed = (env.ALLOWED_REDIRECT_URIS || '').split(',').map(s => s.trim()).filter(Boolean);
      if (allowed.length && !allowed.includes(redirect_uri))
        return json({ error: 'redirect_uri_not_allowed' }, 400);
      const tok = await exchange(env, { grant_type: 'authorization_code', code });
      if (!tok.ok) return json({ error: 'exchange_failed' }, 502);
      // Refresh token stays server-side; browser only gets access token + session key.
      const out = { access_token: tok.body.access_token, expires_in: tok.body.expires_in,
                    username: tok.body.username || null };
      if (env.TOKENS && tok.body.refresh_token) {
        const key = crypto.randomUUID();
        await env.TOKENS.put(`refresh:${key}`, tok.body.refresh_token,
          { expirationTtl: SESSION_TTL_SECONDS });
        out.session = key;
      }
      return json(out);
    }

    if (url.pathname === '/oauth/refresh' && req.method === 'POST') {
      const { session } = await req.json().catch(() => ({}));
      if (!env.TOKENS || !session) return json({ error: 'no_session_store' }, 400);
      const refresh = await env.TOKENS.get(`refresh:${session}`);
      if (!refresh) return json({ error: 'unknown_session' }, 401);
      const tok = await exchange(env, { grant_type: 'refresh_token', refresh_token: refresh });
      if (!tok.ok) return json({ error: 'refresh_failed' }, 502);
      // Refresh tokens are single-use/rotating: persist the new one BEFORE replying.
      if (tok.body.refresh_token)
        await env.TOKENS.put(`refresh:${session}`, tok.body.refresh_token,
          { expirationTtl: SESSION_TTL_SECONDS });
      return json({ access_token: tok.body.access_token, expires_in: tok.body.expires_in });
    }

    if (url.pathname.startsWith('/api/')) {
      if (req.method !== 'GET') return json({ error: 'read_only' }, 405);
      const path = url.pathname.slice(5);
      if (!ALLOWED_PATHS.some(re => re.test(path))) return json({ error: 'path_not_allowed' }, 403);
      const auth = req.headers.get('authorization') || '';
      if (!auth.startsWith('Bearer ')) return json({ error: 'missing_bearer' }, 401);
      const upstream = await fetch(`${HEVY_API}/v1/${path}${url.search}`,
        { headers: { authorization: auth } });
      const body = await upstream.text();
      return new Response(body, { status: upstream.status,
        headers: { ...cors, 'content-type': 'application/json' } });
    }
    return json({ error: 'not_found' }, 404);
  },
};

async function exchange(env, params) {
  const client_id = env.HEVY_CLIENT_ID || (env.TOKENS && await env.TOKENS.get('hevy_client_id'));
  const client_secret = env.HEVY_CLIENT_SECRET || (env.TOKENS && await env.TOKENS.get('hevy_client_secret'));
  if (!client_id || !client_secret) return { ok: false, body: {} };
  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id, client_secret, ...params }),
  });
  const body = await r.json().catch(() => ({}));
  return { ok: r.ok && !!body.access_token, body };
}
