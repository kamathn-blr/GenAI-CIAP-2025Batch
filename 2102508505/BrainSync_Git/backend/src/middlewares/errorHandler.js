export function errorHandler(err, req, res, next) {
  console.error('[Error]', err.message || err);
  if (res.headersSent) return next(err);

  const statusCode = Number.isInteger(err.statusCode) && err.statusCode >= 400 && err.statusCode < 600
    ? err.statusCode
    : (err.name === 'ValidationError' ? 400 : 500);
  const message = process.env.NODE_ENV === 'development'
    ? (err.message || 'An internal server error occurred.')
    : (statusCode >= 500 ? 'An internal server error occurred.' : (err.publicMessage || 'The request could not be completed.'));

  res.status(statusCode).json({
    success: false,
    error: message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}
