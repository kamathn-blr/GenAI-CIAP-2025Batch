export async function handler(event) {
  const backendUrl = (process.env.BACKEND_API_URL || '').replace(/\/+$/, '')
  const appApiKey = (process.env.APP_API_KEY || '').trim()

  const path = event.path.split('/').pop()

  const routes = {
    health: { method: 'GET', backendPath: '/api/health' },
    debug: { method: 'POST', backendPath: '/api/debug' },
    explain: { method: 'POST', backendPath: '/api/explain' },
  }

  const route = routes[path]

  if (!route) {
    return {
      statusCode: 404,
      headers: { 'Cache-Control': 'no-store' },
      body: JSON.stringify({ success: false, error: { message: 'Route not found.' } }),
    }
  }

  if (event.httpMethod !== route.method) {
    return {
      statusCode: 405,
      headers: {
        Allow: route.method,
        'Cache-Control': 'no-store',
      },
      body: JSON.stringify({ success: false, error: { message: 'Method not allowed.' } }),
    }
  }

  if (!backendUrl || !appApiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({ success: false, error: { message: 'Server configuration is incomplete.' } }),
    }
  }

  try {
    const headers = {
      Accept: 'application/json',
      'X-API-Key': appApiKey,
    }

    const options = {
      method: route.method,
      headers,
    }

    if (route.method === 'POST') {
      headers['Content-Type'] = 'application/json'
      options.body = event.body || '{}'
    }

    const response = await fetch(backendUrl + route.backendPath, options)
    const responseBody = await response.text()

    return {
      statusCode: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store',
      },
      body: responseBody,
    }
  } catch {
    return {
      statusCode: 502,
      headers: { 'Cache-Control': 'no-store' },
      body: JSON.stringify({ success: false, error: { message: 'Unable to reach the backend.' } }),
    }
  }
}
