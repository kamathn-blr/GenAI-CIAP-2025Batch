const crypto = require('crypto');
const config = require('../config');
const geminiService = require('../services/gemini.service');
const historyService = require('../services/history.service');
const webhookService = require('../services/webhook.service');

function handleGeminiError(error, res, action = 'conversion') {
  console.error(`[${action}] Error:`, error.message);

  if (error.message && (error.message.includes('not configured') || error.message.includes('missing'))) {
    return res.status(503).json({
      success: false,
      error: 'Google Gemini API key is not configured. Please set a valid GEMINI_API_KEY in your .env file.',
      code: 'GEMINI_NOT_CONFIGURED',
    });
  }

  if (error.message && (error.message.includes('API key not valid') || error.message.includes('API_KEY_INVALID') || error.message.includes('invalid'))) {
    return res.status(503).json({
      success: false,
      error: 'The configured Google Gemini API key is invalid. Please get a valid key from https://aistudio.google.com/app/apikey',
      code: 'GEMINI_KEY_INVALID',
    });
  }

  if (error.message && (error.message.includes('quota') || error.message.includes('429') || error.message.includes('RESOURCE_EXHAUSTED'))) {
    return res.status(429).json({
      success: false,
      error: 'AI request rate limit or quota exceeded. Please wait a minute and try again.',
      code: 'GEMINI_QUOTA_EXCEEDED',
    });
  }

  return res.status(500).json({
    success: false,
    error: `An unexpected error occurred during ${action}: ${error.message}`,
    code: 'INTERNAL_ERROR',
    details: process.env.NODE_ENV !== 'production' ? error.message : undefined,
  });
}

/**
 * POST /api/convert
 * Convert Java to Python or Python to Java using Gemini AI
 */
async function convert(req, res) {
  try {
    const { sourceCode, sourceLang, targetLang, webhookUrl } = req.body || {};
    const apiKey = (req.headers && req.headers['x-gemini-key']) || (req.body && req.body.geminiApiKey) || null;

    // Input validation
    if (!sourceCode || typeof sourceCode !== 'string' || !sourceCode.trim()) {
      return res.status(400).json({
        success: false,
        error: 'sourceCode is required and must be a non-empty string.',
        code: 'INVALID_INPUT',
      });
    }

    if (!sourceLang || !targetLang) {
      return res.status(400).json({
        success: false,
        error: 'sourceLang and targetLang are required fields.',
        code: 'MISSING_LANGUAGE',
      });
    }

    const validLangs = ['java', 'python'];
    if (!validLangs.includes(sourceLang.toLowerCase()) || !validLangs.includes(targetLang.toLowerCase())) {
      return res.status(400).json({
        success: false,
        error: 'Only "java" and "python" are supported languages.',
        code: 'UNSUPPORTED_LANGUAGE',
      });
    }

    if (sourceLang.toLowerCase() === targetLang.toLowerCase()) {
      return res.status(400).json({
        success: false,
        error: 'Source and target languages cannot be the same.',
        code: 'SAME_LANGUAGE',
      });
    }

    if (sourceCode.length > 50000) {
      return res.status(400).json({
        success: false,
        error: 'Source code must not exceed 50,000 characters.',
        code: 'CODE_TOO_LARGE',
      });
    }

    // Perform AI conversion
    const result = await geminiService.convertCode({ sourceCode, sourceLang, targetLang, apiKey });

    // Generate unique conversion ID
    const conversionId = `conv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    // Save to history (awaited so serverless functions complete persistence before returning, but non-fatal on error)
    try {
      await historyService.saveConversion({
        conversionId,
        sourceCode: sourceCode.trim(),
        convertedCode: result.convertedCode,
        sourceLang: sourceLang.toLowerCase(),
        targetLang: targetLang.toLowerCase(),
        modelUsed: result.modelUsed,
      });
    } catch (e) {
      console.warn('[Convert] History save error:', e.message);
    }

    // Trigger webhooks (awaited so serverless functions complete outbound deliveries before returning)
    try {
      await webhookService.triggerWebhook(
        'conversion.completed',
        {
          conversionId,
          status: 'completed',
          sourceLang: sourceLang.toLowerCase(),
          targetLang: targetLang.toLowerCase(),
          charCount: sourceCode.length,
          success: true,
        },
        webhookUrl || null
      );
    } catch (e) {
      console.warn('[Convert] Webhook dispatch error:', e.message);
    }

    return res.status(200).json({
      success: true,
      conversionId,
      sourceLang: sourceLang.toLowerCase(),
      targetLang: targetLang.toLowerCase(),
      convertedCode: result.convertedCode,
      modelUsed: result.modelUsed,
      timestamp: result.timestamp,
    });
  } catch (error) {
    return handleGeminiError(error, res, 'code conversion');
  }
}

/**
 * POST /api/explain
 * Explain source or converted code
 */
async function explain(req, res) {
  try {
    const { code, language, sourceCode, sourceLang, mode } = req.body || {};
    const apiKey = (req.headers && req.headers['x-gemini-key']) || (req.body && req.body.geminiApiKey) || null;

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ success: false, error: 'code is required.', code: 'INVALID_INPUT' });
    }
    if (!language) {
      return res.status(400).json({ success: false, error: 'language is required.', code: 'MISSING_LANGUAGE' });
    }

    const result = await geminiService.explainCode({ code, language, sourceCode, sourceLang, mode, apiKey });

    return res.status(200).json({
      success: true,
      explanation: result.explanation,
      language: result.language,
      mode: result.mode,
      timestamp: result.timestamp,
    });
  } catch (error) {
    return handleGeminiError(error, res, 'code explanation');
  }
}

/**
 * POST /api/optimize
 * Optimize source code using Gemini AI
 */
async function optimize(req, res) {
  try {
    const { code, language } = req.body || {};
    const apiKey = (req.headers && req.headers['x-gemini-key']) || (req.body && req.body.geminiApiKey) || null;

    if (!code || typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ success: false, error: 'code is required.', code: 'INVALID_INPUT' });
    }
    if (!language) {
      return res.status(400).json({ success: false, error: 'language is required.', code: 'MISSING_LANGUAGE' });
    }

    const result = await geminiService.optimizeCode({ code, language, apiKey });

    return res.status(200).json({
      success: true,
      optimizedCode: result.optimizedCode,
      analysis: result.analysis,
      language: result.language,
      timestamp: result.timestamp,
    });
  } catch (error) {
    return handleGeminiError(error, res, 'code optimization');
  }
}

module.exports = { convert, explain, optimize };
