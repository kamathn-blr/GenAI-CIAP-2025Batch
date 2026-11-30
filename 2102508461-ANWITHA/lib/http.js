// Shared helpers for JSON requests, responses and errors.

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-API-Key',
};

export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function json(status, body, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

// Wraps an endpoint: handles CORS, wrong methods and errors in one place.
export function endpoint(method, run) {
  return {
    async fetch(request) {
      if (request.method === 'OPTIONS') {
        return new Response(null, { status: 204, headers: CORS_HEADERS });
      }
      if (request.method !== method) {
        return json(
          405,
          { success: false, error: { code: 'method_not_allowed', message: `Use ${method} for this endpoint.` } },
          { Allow: `${method}, OPTIONS` },
        );
      }
      try {
        return await run(request);
      } catch (error) {
        if (error instanceof ApiError) {
          return json(error.status, { success: false, error: { code: error.code, message: error.message } });
        }
        console.error(error);
        return json(500, { success: false, error: { code: 'internal_error', message: 'Something went wrong on the server.' } });
      }
    },
  };
}

export async function readText(request, maxBytes = 100_000) {
  const text = await request.text();
  if (Buffer.byteLength(text) > maxBytes) {
    throw new ApiError(413, 'payload_too_large', 'The request body is too large.');
  }
  return text;
}

export async function readJson(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.toLowerCase().includes('application/json')) {
    throw new ApiError(415, 'unsupported_media_type', 'Send the header Content-Type: application/json.');
  }
  let body;
  try {
    body = JSON.parse(await readText(request));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.');
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'invalid_json', 'The request body must be a JSON object.');
  }
  return body;
}
