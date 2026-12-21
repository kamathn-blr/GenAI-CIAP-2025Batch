import { normalizeLanguage } from '../config/languages.js'
import { ApiError } from '../utils/ApiError.js'

function validationError(issues) {
  return new ApiError(400, 'VALIDATION_ERROR', 'Request validation failed.', { issues })
}

function validateString(value, field, { required, maxLength }) {
  if (value === undefined || value === null) {
    return required
      ? { error: { field, message: 'This field is required.' } }
      : { value: '' }
  }
  if (typeof value !== 'string') {
    return { error: { field, message: 'This field must be a string.' } }
  }

  const trimmed = value.trim()
  if (required && !trimmed) {
    return { error: { field, message: 'This field cannot be empty.' } }
  }
  if (trimmed.length > maxLength) {
    return { error: { field, message: 'This field is longer than the allowed limit.' } }
  }
  return { value: trimmed }
}

export function validateAnalysisRequest(operation, config) {
  return function validate(req, res, next) {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? req.body
      : {}
    const issues = []
    const language = normalizeLanguage(body.language)
    if (!language) {
      issues.push({
        field: 'language',
        message: 'Choose Python, JavaScript, Java, C, or C++.',
      })
    }

    const codeResult = validateString(body.code, 'code', {
      required: operation === 'debug',
      maxLength: config.maxCodeLength,
    })
    if (codeResult.error) issues.push(codeResult.error)

    const rawErrorMessage = body.errorMessage === undefined ? body.error : body.errorMessage
    const errorResult = validateString(rawErrorMessage, 'errorMessage', {
      required: operation === 'explain',
      maxLength: config.maxErrorLength,
    })
    if (errorResult.error) issues.push(errorResult.error)

    if (issues.length > 0) {
      return next(validationError(issues))
    }

    req.analysisInput = {
      operation,
      language: language.name,
      code: codeResult.value,
      errorMessage: errorResult.value,
    }
    return next()
  }
}
