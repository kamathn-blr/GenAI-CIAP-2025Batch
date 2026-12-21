/**
 * BrainSync Universal Error Formatter
 * Safely extracts user-readable string messages from error objects,
 * Axios errors, Supabase errors ({code, message}), and API responses.
 * Guarantees a string output so objects are never rendered directly in JSX.
 */
export const formatErrorMessage = (err, fallback = 'An unexpected error occurred') => {
  if (!err) return fallback;
  if (typeof err === 'string') return err;

  // Axios response data inspection
  if (err.response?.data) {
    const data = err.response.data;
    if (typeof data === 'string' && data.trim()) return data;
    if (typeof data.error === 'string' && data.error.trim()) return data.error;
    if (typeof data.error?.message === 'string' && data.error.message.trim()) {
      return data.error.message;
    }
    if (typeof data.message === 'string' && data.message.trim()) return data.message;
  }

  // Direct error property (e.g. Supabase or custom error wrapper)
  if (err.error) {
    if (typeof err.error === 'string' && err.error.trim()) return err.error;
    if (typeof err.error?.message === 'string' && err.error.message.trim()) {
      return err.error.message;
    }
  }

  // Standard Error instance or object with message property
  if (typeof err.message === 'string' && err.message.trim()) {
    return err.message;
  }

  // Code fallback
  if (typeof err.code === 'string' && err.code.trim()) {
    return `Error [${err.code}]`;
  }

  return fallback;
};

export default formatErrorMessage;
