const historyService = require('../services/history.service');

/**
 * GET /api/history
 * Retrieve conversion history
 */
async function getHistory(req, res) {
  try {
    const limit = parseInt(req.query.limit, 10) || 20;
    const history = await historyService.getHistory({ limit });

    return res.status(200).json({
      success: true,
      count: history.length,
      history,
    });
  } catch (error) {
    console.error('[History] Error:', error.message);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve history.',
    });
  }
}

/**
 * DELETE /api/history
 * Clear all conversion history
 */
async function clearHistory(req, res) {
  try {
    await historyService.clearHistory();
    return res.status(200).json({ success: true, message: 'Conversion history cleared.' });
  } catch (error) {
    console.error('[History] Clear Error:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to clear history.' });
  }
}

module.exports = { getHistory, clearHistory };
