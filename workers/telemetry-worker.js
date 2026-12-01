const NATIVE_ALLOWED_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
  'app://-',
  'file://',
  'null'
]);

function getWorkerCorsOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return '*';

  if (NATIVE_ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;

  const allowed = String(env.ALLOWED_ORIGINS || '').trim();
  if (!allowed || allowed === '*') return origin;

  const list = allowed.split(',').map((s) => s.trim()).filter(Boolean);
  if (list.includes(origin)) return origin;

  return null;
}

function workerJson(obj, status, allowOrigin) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Worker-Secret',
    'Vary': 'Origin'
  };
  if (allowOrigin) {
    headers['Access-Control-Allow-Origin'] = allowOrigin;
  }
  return new Response(JSON.stringify(obj), { status, headers });
}

export default {
  async fetch(request, env) {
    const corsOrigin = getWorkerCorsOrigin(request, env);

    if (request.method === 'OPTIONS') {
      if (!corsOrigin) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': corsOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Worker-Secret',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }

    const requireSecret = String(env.REQUIRE_WORKER_SECRET || 'true').toLowerCase() === 'true';
    const providedSecret = (request.headers.get('X-Worker-Secret') || '').trim();
    const workerSecret = String(env.WORKER_SHARED_SECRET || '').trim();

    if (requireSecret && workerSecret && providedSecret !== workerSecret) {
      return workerJson({ status: 'error', message: 'unauthorized_worker_caller' }, 403, corsOrigin || '*');
    }

    // If Mode B (no worker secret required), enforce ALLOWED_ORIGINS when Origin header is present
    if (!requireSecret && request.headers.get('Origin') && !corsOrigin) {
      return workerJson({ status: 'error', message: 'origin_not_allowed' }, 403, null);
    }

    const activeCorsOrigin = corsOrigin || '*';

    if (request.method === 'GET') {
      return workerJson(
        {
          ok: true,
          service: 'Bashirah Telemetry Worker Proxy',
          configured: Boolean(env.GAS_WEBHOOK_URL),
          requireSecret,
          hasSecret: Boolean(workerSecret),
          hasGasSecret: Boolean(env.GAS_SHARED_SECRET)
        },
        200,
        activeCorsOrigin
      );
    }

    if (request.method !== 'POST') {
      return workerJson({ status: 'error', message: 'method_not_allowed' }, 405, activeCorsOrigin);
    }

    try {
      const body = await request.json();
      const action = String(body?.action || 'ping').toLowerCase();
      if (action !== 'ping' && action !== 'feedback') {
        return workerJson({ status: 'error', message: 'invalid_action' }, 400, activeCorsOrigin);
      }

      if (action === 'feedback' && typeof body.message === 'string') {
        body.message = body.message.trim().slice(0, 2000);
      }

      const gasUrl = String(env.GAS_WEBHOOK_URL || '').trim();
      const gasSecret = String(env.GAS_SHARED_SECRET || '').trim();

      if (!gasUrl) {
        return workerJson({ status: 'error', message: 'gas_webhook_not_configured' }, 500, activeCorsOrigin);
      }

      if (gasSecret) {
        body.secret = gasSecret;
      }

      const gasRes = await fetch(gasUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const gasText = await gasRes.text();
      let gasJson = null;
      try {
        gasJson = JSON.parse(gasText);
      } catch {
        return workerJson(
          { status: 'error', message: 'gas_auth_required_or_html_response' },
          502,
          activeCorsOrigin
        );
      }

      if (!gasRes.ok || gasJson?.status === 'error') {
        return workerJson(
          { status: 'error', message: gasJson?.message || `gas_http_${gasRes.status}` },
          502,
          activeCorsOrigin
        );
      }

      return workerJson(gasJson, 200, activeCorsOrigin);
    } catch (err) {
      return workerJson({ status: 'error', message: err.toString() }, 500, activeCorsOrigin);
    }
  }
};
