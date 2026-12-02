import { ApiError } from '../utils/ApiError.js'

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: 'The requested API route was not found.',
      requestId: req.requestId,
    },
  })
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  let safeError = error
  if (error?.type === 'entity.too.large') {
    safeError = new ApiError(413, 'REQUEST_TOO_LARGE', 'The JSON request is larger than the allowed limit.')
  } else if (error?.type === 'entity.parse.failed') {
    safeError = new ApiError(400, 'INVALID_JSON', 'The request body must contain valid JSON.')
  } else if (error?.message === 'CORS origin is not allowed.') {
    safeError = new ApiError(403, 'CORS_ORIGIN_DENIED', 'This request origin is not allowed.')
  }

  const status = safeError instanceof ApiError ? safeError.status : 500
  const code = safeError instanceof ApiError ? safeError.code : 'INTERNAL_SERVER_ERROR'
  const message = safeError instanceof ApiError
    ? safeError.message
    : 'The server could not complete the request.'
  const body = {
    success: false,
    error: { code, message, requestId: req.requestId },
  }
  if (safeError instanceof ApiError && safeError.details) {
    body.error.details = safeError.details
  }

  if (status >= 500 && !(safeError instanceof ApiError)) {
    console.error('Unhandled API error for request ' + req.requestId)
  }
  return res.status(status).json(body)
}
