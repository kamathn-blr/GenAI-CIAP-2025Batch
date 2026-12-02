export function createHealthController(config) {
  return function health(req, res) {
    res.json({
      success: true,
      data: {
        status: 'ok',
        service: 'codemind-ai-api',
        geminiConfigured: Boolean(config.geminiApiKey),
      },
    })
  }
}
