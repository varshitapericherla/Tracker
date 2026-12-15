// Tiny relay for Google Gemini calls from the Tracker API.
// Google refuses its free Gemini API from the API server's region (Render Singapore), so the
// API sends its AI requests here instead; this Worker runs near US East (see wrangler.toml)
// and passes them on unchanged. It only relays the one endpoint the API uses, and only for
// callers that know RELAY_SECRET, so it can't be used as an open proxy.
const GOOGLE = 'https://generativelanguage.googleapis.com';
const ALLOWED = /^\/v1beta\/interactions(\/[\w.-]+)?$/;

const API_PING = 'https://tracker-api-y0e0.onrender.com/api/ping';

export default {
  // Cron trigger (see wrangler.toml): wakes / keeps the API awake so the app opens fast.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(fetch(API_PING, { headers: { 'user-agent': 'tracker-keep-awake' } }).catch(() => {}));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok');

    if (!env.RELAY_SECRET || request.headers.get('x-relay-secret') !== env.RELAY_SECRET) {
      return Response.json({ error: { message: 'Not allowed' } }, { status: 401 });
    }
    if (!ALLOWED.test(url.pathname) || !['GET', 'POST'].includes(request.method)) {
      return Response.json({ error: { message: 'Not found' } }, { status: 404 });
    }

    const headers = new Headers();
    for (const name of ['content-type', 'x-goog-api-key', 'accept']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    const res = await fetch(GOOGLE + url.pathname + url.search, {
      method: request.method,
      headers,
      body: request.method === 'POST' ? request.body : undefined,
    });
    return new Response(res.body, {
      status: res.status,
      headers: { 'content-type': res.headers.get('content-type') ?? 'application/json' },
    });
  },
};
