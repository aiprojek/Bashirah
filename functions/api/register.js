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

function getAllowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return '*';

  const requestUrl = new URL(request.url);
  if (origin === requestUrl.origin) return origin;
  if (NATIVE_ALLOWED_ORIGINS.has(origin)) return origin;
  if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;

  const extra = String(env.TELEMETRY_ALLOWED_ORIGIN || '').trim();
  if (extra) {
    if (extra === '*') return '*';
    const list = extra.split(',').map((s) => s.trim()).filter(Boolean);
    if (list.includes(origin)) return origin;
  }

  return null;
}

function buildCorsHeaders(allowedOrigin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  return headers;
}

function jsonResponse(obj, status, corsHeaders) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json',
      ...corsHeaders
    }
  });
}

export async function onRequestOptions(context) {
  const { request, env } = context;
  const allowedOrigin = getAllowedOrigin(request, env);
  if (!allowedOrigin) {
    return new Response(null, { status: 403 });
  }
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(allowedOrigin)
  });
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const allowedOrigin = getAllowedOrigin(request, env);
  const corsHeaders = buildCorsHeaders(allowedOrigin || '*');
  const url = new URL(request.url);

  if (url.searchParams.get('deep') === '1') {
    const workerUrl = String(env.TELEMETRY_WORKER_URL || '').trim();
    const workerSecret = String(env.TELEMETRY_WORKER_SECRET || '').trim();
    const gasUrl = String(env.GAS_WEBHOOK_URL || '').trim();
    const via = workerUrl ? 'worker' : gasUrl ? 'gas' : 'none';

    let workerStatus = null;
    let workerData = null;

    if (workerUrl) {
      try {
        const testRes = await fetch(workerUrl, {
          method: 'GET',
          headers: workerSecret ? { 'X-Worker-Secret': workerSecret } : {}
        });
        workerStatus = testRes.status;
        const text = await testRes.text();
        try {
          workerData = JSON.parse(text);
        } catch {
          workerData = text.slice(0, 300);
        }
      } catch (err) {
        workerStatus = err.toString();
      }
    }

    return jsonResponse(
      {
        ok: true,
        configured: Boolean(workerUrl || gasUrl),
        via,
        hasPagesWorkerSecret: Boolean(workerSecret),
        workerStatus,
        workerConfigured: Boolean(workerData && workerData.configured),
        workerRequireSecret: workerData ? workerData.requireSecret : null,
        workerHasSecret: workerData ? workerData.hasSecret : null,
        workerHasGasSecret: workerData ? workerData.hasGasSecret : null,
        workerResponse: workerData
      },
      200,
      corsHeaders
    );
  }

  return jsonResponse({ ok: true, name: 'Bashirah Telemetry API' }, 200, corsHeaders);
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const allowedOrigin = getAllowedOrigin(request, env);
  if (!allowedOrigin) {
    return jsonResponse({ status: 'error', message: 'origin_not_allowed' }, 403, buildCorsHeaders(null));
  }
  const corsHeaders = buildCorsHeaders(allowedOrigin);

  try {
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return jsonResponse({ status: 'error', message: 'invalid_content_type' }, 400, corsHeaders);
    }

    const rawBody = await request.text();
    if (rawBody.length > 16384) {
      return jsonResponse({ status: 'error', message: 'payload_too_large' }, 413, corsHeaders);
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return jsonResponse({ status: 'error', message: 'invalid_json' }, 400, corsHeaders);
    }

    const action = String(payload?.action || 'ping').toLowerCase();
    if (action !== 'ping' && action !== 'feedback') {
      return jsonResponse({ status: 'error', message: 'invalid_action' }, 400, corsHeaders);
    }

    const workerUrl = String(env.TELEMETRY_WORKER_URL || '').trim();
    const workerSecret = String(env.TELEMETRY_WORKER_SECRET || '').trim();

    if (workerUrl) {
      const headers = { 'Content-Type': 'application/json' };
      if (workerSecret) {
        headers['X-Worker-Secret'] = workerSecret;
      }

      const workerRes = await fetch(workerUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const workerText = await workerRes.text();
      let workerJson = null;
      try {
        workerJson = JSON.parse(workerText);
      } catch {
        return jsonResponse(
          { status: 'error', message: 'invalid_worker_response' },
          502,
          corsHeaders
        );
      }

      return jsonResponse(workerJson, workerRes.status, corsHeaders);
    }

    // Optional fallback if TELEMETRY_WORKER_URL is not configured yet
    const gasUrl = String(env.GAS_WEBHOOK_URL || '').trim();
    if (!gasUrl) {
      return jsonResponse({ status: 'error', message: 'telemetry_worker_not_configured' }, 500, corsHeaders);
    }

    const gasSecret = String(env.GAS_SHARED_SECRET || '').trim();
    if (gasSecret) {
      payload.secret = gasSecret;
    }

    const gasRes = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });

    const gasText = await gasRes.text();
    let gasJson = null;
    try {
      gasJson = JSON.parse(gasText);
    } catch {
      return jsonResponse(
        { status: 'error', message: 'gas_auth_required_or_html_response' },
        502,
        corsHeaders
      );
    }

    const status = gasJson?.status === 'error' ? 502 : gasRes.status;
    return jsonResponse(gasJson, status, corsHeaders);
  } catch (err) {
    return jsonResponse({ status: 'error', message: err.toString() }, 500, corsHeaders);
  }
}
