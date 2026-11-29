export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, X-Worker-Secret'
        }
      });
    }

    if (request.method === 'GET') {
      const requireSecret = String(env.REQUIRE_WORKER_SECRET || 'true').toLowerCase() === 'true';
      const providedSecret = request.headers.get('X-Worker-Secret') || '';
      const workerSecret = String(env.WORKER_SHARED_SECRET || '').trim();

      if (requireSecret && workerSecret && providedSecret !== workerSecret) {
        return new Response(JSON.stringify({ status: 'error', message: 'unauthorized_worker_caller' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      return new Response(
        JSON.stringify({
          ok: true,
          service: 'Bashirah Telemetry Worker Proxy',
          configured: Boolean(env.GAS_WEBHOOK_URL),
          requireSecret,
          hasSecret: Boolean(workerSecret),
          hasGasSecret: Boolean(env.GAS_SHARED_SECRET)
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        }
      );
    }

    if (request.method !== 'POST') {
      return new Response(JSON.stringify({ status: 'error', message: 'method_not_allowed' }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    try {
      const requireSecret = String(env.REQUIRE_WORKER_SECRET || 'true').toLowerCase() === 'true';
      const providedSecret = request.headers.get('X-Worker-Secret') || '';
      const workerSecret = String(env.WORKER_SHARED_SECRET || '').trim();

      if (requireSecret && workerSecret && providedSecret !== workerSecret) {
        return new Response(JSON.stringify({ status: 'error', message: 'unauthorized_worker_caller' }), {
          status: 403,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }

      const body = await request.json();
      const gasUrl = env.GAS_WEBHOOK_URL;
      const gasSecret = env.GAS_SHARED_SECRET;

      if (!gasUrl) {
        return new Response(JSON.stringify({ status: 'error', message: 'gas_webhook_not_configured' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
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
      return new Response(gasText, {
        status: gasRes.status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ status: 'error', message: err.toString() }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }
};
