/**
 * Frontend API Service
 * Communicates with the Flask backend.
 * Base URL is read from import.meta.env.VITE_API_BASE_URL with fallback to http://localhost:5001.
 */

export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001';

/**
 * Check if the backend is reachable via GET /api/health.
 */
export async function checkBackendHealth() {
  try {
    const response = await fetch(`${API_BASE_URL}/api/health`, {
      method: 'GET'
    });
    return response.ok;
  } catch (err) {
    return false;
  }
}

/**
 * Send code to the Flask backend for validation and analysis.
 * Calls POST /api/analyze without API keys.
 */
export async function analyzeCode(language, code) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 25000); // 25s timeout for AI analysis

    const response = await fetch(`${API_BASE_URL}/api/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ language, code }),
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      // 429: Rate limited
      if (response.status === 429) {
        throw new Error(
          data.error?.message ||
          'Rate limit reached: Too many requests were sent in a short time. Please wait a minute before trying again.'
        );
      }
      // 413: Code too long
      if (response.status === 413) {
        throw new Error(
          data.error?.message ||
          'Code exceeds the maximum limit of 8,000 characters. Please shorten your code and try again.'
        );
      }
      // 502: AI upstream unavailable
      if (response.status === 502) {
        throw new Error(
          data.error?.message ||
          'The AI analysis service is temporarily unavailable. Please try again in a few moments.'
        );
      }

      const errorMsg =
        data.error?.message ||
        `Backend returned HTTP status ${response.status} (${response.statusText})`;
      throw new Error(errorMsg);
    }

    if (!data.success || !data.result) {
      throw new Error('Backend response did not contain a valid result.');
    }

    const res = data.result;
    if (data.provider && !res.provider) res.provider = data.provider;
    if (data.fallback_used !== undefined && res.fallback_used === undefined) res.fallback_used = data.fallback_used;
    if (data.fallback_reason && !res.fallback_reason) res.fallback_reason = data.fallback_reason;
    return res;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error(
        'Request timed out: The analysis took longer than 25 seconds. If the backend was asleep, please try again.'
      );
    }

    // Network error when backend is offline or sleeping
    if (
      err.message.includes('Failed to fetch') ||
      err.message.includes('NetworkError') ||
      err.message.includes('Load failed')
    ) {
      throw new Error(
        `Cannot connect to backend at ${API_BASE_URL}. The server may be waking up or offline. Please ensure the backend is running.`
      );
    }

    // Propagate backend error message
    throw err;
  }
}
