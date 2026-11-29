export async function onRequestGet(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  if (url.searchParams.get('deep') === '1') {
    const hasWorkerUrl = Boolean(env.TELEMETRY_WORKER_URL);
    const hasWorkerSecret = Boolean(env.TELEMETRY_WORKER_SECRET);
    let workerStatus = null;
    let workerData = null;

    if (hasWorkerUrl) {
      try {
        const testRes = await fetch(env.TELEMETRY_WORKER_URL, {
          method: 'GET',
          headers: hasWorkerSecret ? { 'X-Worker-Secret': env.TELEMETRY_WORKER_SECRET } : {}
        });
        workerStatus = testRes.status;
        try {
          workerData = await testRes.json();
        } catch (_) {
          workerData = await testRes.text();
        }
      } catch (err) {
        workerStatus = err.toString();
      }
    }

    return new Response(
      JSON.stringify(
        {
          ok: true,
          configured: hasWorkerUrl,
          via: hasWorkerUrl ? 'worker' : 'direct',
          hasPagesWorkerSecret: hasWorkerSecret,
          workerStatus,
          workerResponse: workerData
        },
        null,
        2
      ),
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }

  return new Response(JSON.stringify({ ok: true, name: 'Bashirah Telemetry API' }), {
    headers: { 'Content-Type': 'application/json' }
  });
}

export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return new Response(JSON.stringify({ status: 'error', message: 'invalid_content_type' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const rawBody = await request.text();
    if (rawBody.length > 16384) {
      return new Response(JSON.stringify({ status: 'error', message: 'payload_too_large' }), {
        status: 413,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    let payload;
    try {
      payload = JSON.parse(rawBody);
    } catch (e) {
      return new Response(JSON.stringify({ status: 'error', message: 'invalid_json' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const workerUrl = env.TELEMETRY_WORKER_URL;
    const workerSecret = env.TELEMETRY_WORKER_SECRET;

    if (!workerUrl) {
      return new Response(JSON.stringify({ status: 'error', message: 'telemetry_worker_not_configured' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const headers = { 'Content-Type': 'application/json' };
    if (workerSecret) {
      headers['X-Worker-Secret'] = workerSecret;
    }

    const workerRes = await fetch(workerUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload)
    });

    const workerResText = await workerRes.text();
    return new Response(workerResText, {
      status: workerRes.status,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ status: 'error', message: err.toString() }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
