

export function createAnalysisController(geminiService, operation) {
  return async function analyze(req, res) {
    const analysis = await geminiService[operation](req.analysisInput)
    res.json({ success: true, data: analysis })
  }
}
