const { handleCorsPreflight, sendJson, sendError, parseBody, normalizeLanguage } = require('../lib/util');
const { checkRateLimit, getClientIp } = require('../lib/ratelimit');
const { generateCodeWithGemini } = require('../lib/gemini');

module.exports = async function handler(req, res) {
  if (handleCorsPreflight(req, res)) return;

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    return sendError(res, 405, `Method ${req.method} Not Allowed`);
  }

  // Rate limiting per IP (20 req / min)
  const clientIp = getClientIp(req);
  const rateLimit = checkRateLimit(`ip:${clientIp}`, 20, 60 * 1000);
  res.setHeader('X-RateLimit-Limit', '20');
  res.setHeader('X-RateLimit-Remaining', String(rateLimit.remaining));
  res.setHeader('X-RateLimit-Reset', String(rateLimit.resetSeconds));

  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', String(rateLimit.resetSeconds));
    return sendError(
      res,
      429,
      `Rate limit reached. Please wait ${rateLimit.resetSeconds}s before trying again.`,
      { 'Retry-After': String(rateLimit.resetSeconds) }
    );
  }

  // Parse body
  let body;
  try {
    body = await parseBody(req);
  } catch (err) {
    return sendError(res, 400, err.message || 'Invalid JSON body');
  }

  const action = body.action === 'update' || body.action === 'verify' ? body.action : 'generate';
  const rawLanguage = body.language || 'python';
  const language = normalizeLanguage(rawLanguage);
  if (!language) {
    return sendError(
      res,
      400,
      `Unsupported language "${rawLanguage}". Supported: Python, JavaScript, TypeScript, Java, C++, C, SQL, Go.`
    );
  }

  const existingCode = typeof body.existing_code === 'string'
    ? body.existing_code
    : (typeof body.code === 'string' ? body.code : '');

  let prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt && typeof body.update_prompt === 'string') {
    prompt = body.update_prompt.trim();
  }

  // Action-specific validations
  if (action === 'verify') {
    if (!existingCode || existingCode.trim().length < 3) {
      return sendError(res, 400, 'Code to verify must be provided and contain at least 3 characters.');
    }
  } else if (action === 'update') {
    if (!existingCode || existingCode.trim().length < 3) {
      return sendError(res, 400, 'Existing code to update must be provided.');
    }
    if (!prompt || prompt.length < 3 || prompt.length > 2000) {
      return sendError(res, 400, 'Update instructions must be between 3 and 2000 characters.');
    }
  } else {
    // action === 'generate'
    if (!prompt || prompt.length < 5 || prompt.length > 2000) {
      return sendError(res, 400, 'Prompt must be between 5 and 2000 characters.');
    }
  }

  try {
    const result = await generateCodeWithGemini({
      prompt,
      language,
      action,
      existingCode,
    });

    return sendJson(res, 200, {
      code: result.code,
      explanation: result.explanation,
      feedback: result.feedback || null,
      is_valid: result.is_valid !== undefined ? result.is_valid : true,
      status: result.status || 'verified',
      dependencies: result.dependencies,
      language,
      action,
      model: result.model,
    });
  } catch (err) {
    const statusCode = err.status || 500;
    const msg = statusCode === 429
      ? 'API rate limit reached. Try again in a minute.'
      : err.message || 'Error processing code request.';
    return sendError(res, statusCode, msg);
  }
};
