export async function proxyRequest(req, res, backendPath, allowedMethod) {
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== allowedMethod) {
    res.setHeader('Allow', allowedMethod)
    return res.status(405).json({
      success: false,
      error: { message: 'Method not allowed.' },
    })
  }

  const backendUrl = (process.env.BACKEND_API_URL || '').replace(/\/+$/, '')
  const appApiKey = (process.env.APP_API_KEY || '').trim()

  if (!backendUrl) {
    return res.status(500).json({
      success: false,
      error: { message: 'Backend URL is not configured.' },
    })
  }

  if (backendPath !== '/health' && !appApiKey) {
    return res.status(500).json({
      success: false,
      error: { message: 'Server authentication is not configured.' },
    })
  }

  const headers = {
    Accept: 'application/json',
  }

  if (appApiKey) {
    headers['X-API-Key'] = appApiKey
  }

  const options = {
    method: allowedMethod,
    headers,
  }

  if (allowedMethod !== 'GET') {
    headers['Content-Type'] = 'application/json'
    options.body = typeof req.body === 'string'
      ? req.body
      : JSON.stringify(req.body ?? {})
  }

  try {
    const response = await fetch(
      `${backendUrl}/api${backendPath}`,
      options,
    )

    const responseBody = await response.text()
    const contentType = response.headers.get('content-type')

    if (contentType) {
      res.setHeader('Content-Type', contentType)
    }

    return res.status(response.status).send(responseBody)
  } catch {
    return res.status(502).json({
      success: false,
      error: { message: 'Unable to reach the CodeMind AI backend.' },
    })
  }
}
