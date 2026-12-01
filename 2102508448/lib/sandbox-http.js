/**
 * Shared remote Wandbox sandbox HTTP client with bounded retries,
 * timeout composition, and structured unavailable error normalization.
 */

const WANDBOX_URL = 'https://wandbox.org/api/compile.json';
const RETRYABLE_HTTP_STATUSES = new Set([429, 502, 503, 504]);

function composeAbortSignal(timeoutMs, externalSignal) {
  const timeoutSignal = AbortSignal.timeout(Math.max(500, timeoutMs));
  if (!externalSignal) return timeoutSignal;
  if (typeof AbortSignal.any === 'function') {
    return AbortSignal.any([timeoutSignal, externalSignal]);
  }
  return timeoutSignal;
}

/**
 * Execute a remote Wandbox compile/run request with controlled retry on transient
 * HTTP gateway errors (502/503/504/429) or transient connection failures when
 * sufficient time budget remains.
 */
export async function callWandboxSandbox({
  compiler,
  code,
  stdin = '',
  fetchImpl = fetch,
  timeoutMs = 20000,
  signal = null,
  maxRetries = 1,
}) {
  const start = performance.now();
  const payload = {
    compiler,
    code,
    ...(typeof stdin === 'string' && stdin.length > 0 ? { stdin } : {}),
  };

  let attempt = 0;
  let lastError = null;

  while (attempt <= maxRetries) {
    if (signal?.aborted) {
      return {
        ok: false,
        aborted: true,
        elapsedMs: Math.max(1, Math.round(performance.now() - start)),
        errorMessage: 'Execution was cancelled.',
      };
    }

    const remainingMs = Math.round(timeoutMs - (performance.now() - start));
    if (remainingMs < 1500) {
      return {
        ok: false,
        timedOut: true,
        elapsedMs: Math.max(1, Math.round(performance.now() - start)),
        errorMessage: `Sandbox execution timed out (${Math.round(timeoutMs / 1000)}s limit).`,
      };
    }

    try {
      const res = await fetchImpl(WANDBOX_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: composeAbortSignal(remainingMs, signal),
      });

      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      if (!res.ok) {
        if (attempt < maxRetries && RETRYABLE_HTTP_STATUSES.has(res.status) && timeoutMs - elapsedMs > 3000) {
          attempt += 1;
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        return {
          ok: false,
          elapsedMs,
          errorMessage: `Sandbox service returned HTTP ${res.status}`,
        };
      }

      const data = await res.json().catch(() => null);
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return {
          ok: false,
          malformedJson: true,
          elapsedMs,
          errorMessage: 'Sandbox returned malformed JSON response.',
        };
      }

      return { ok: true, data, elapsedMs };
    } catch (err) {
      lastError = err;
      const elapsedMs = Math.max(1, Math.round(performance.now() - start));
      const isCancelled = Boolean(signal?.aborted);
      const isTimeout = err?.name === 'TimeoutError' && !isCancelled;

      if (isCancelled) {
        return { ok: false, aborted: true, elapsedMs, errorMessage: 'Execution was cancelled.' };
      }

      if (!isTimeout && attempt < maxRetries && timeoutMs - elapsedMs > 3000) {
        attempt += 1;
        await new Promise((r) => setTimeout(r, 300));
        continue;
      }

      return {
        ok: false,
        timedOut: isTimeout,
        elapsedMs,
        errorMessage: isTimeout
          ? `Sandbox execution timed out (${Math.round(timeoutMs / 1000)}s limit).`
          : `Sandbox unreachable: ${err?.message || 'Unknown error'}`,
      };
    }
  }

  return {
    ok: false,
    elapsedMs: Math.max(1, Math.round(performance.now() - start)),
    errorMessage: lastError?.message || 'Sandbox unavailable.',
  };
}
