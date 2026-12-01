/** Real CPython 3 execution through the remote Wandbox API. */

import { callWandboxSandbox } from './sandbox-http.js';

const PYTHON_COMPILER = 'cpython-3.13.18';

export async function runPythonInSandbox(
  pythonCode,
  { stdin = '', fetchImpl = fetch, timeoutMs = 15000, signal = null } = {}
) {
  if (typeof pythonCode !== 'string' || !pythonCode.trim()) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: 'Python code is empty.',
      sandboxUnavailable: false,
      runtime: 'CPython 3.13',
      executionTimeMs: 0,
    };
  }

  const remote = await callWandboxSandbox({
    compiler: PYTHON_COMPILER,
    code: pythonCode,
    stdin,
    fetchImpl,
    timeoutMs,
    signal,
  });

  if (!remote.ok) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: remote.malformedJson ? 'Python sandbox returned malformed response.' : remote.errorMessage,
      sandboxUnavailable: true,
      runtime: remote.malformedJson ? 'CPython 3.13 (Wandbox)' : 'CPython 3.13',
      ...(remote.malformedJson ? { timingType: 'provider_round_trip_ms' } : {}),
      executionTimeMs: remote.elapsedMs,
    };
  }

  const { data, elapsedMs } = remote;
  const hasStatusField = data.status !== undefined && data.status !== null && String(data.status).trim() !== '';
  const stdout = typeof data.program_output === 'string' ? data.program_output.trimEnd() : '';
  const stderr = (
    (typeof data.program_error === 'string' ? data.program_error : '') ||
    (typeof data.compiler_error === 'string' ? data.compiler_error : '')
  ).trimEnd();

  if (!hasStatusField && !stdout && !stderr) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: 'Python sandbox omitted exit status and output.',
      sandboxUnavailable: true,
      runtime: 'CPython 3.13 (Wandbox)',
      timingType: 'provider_round_trip_ms',
      executionTimeMs: elapsedMs,
    };
  }

  const parsedCode = hasStatusField ? Number.parseInt(String(data.status), 10) : 1;
  const exitCode = Number.isNaN(parsedCode) ? 1 : parsedCode;

  return {
    ok: exitCode === 0,
    exitCode,
    stdout,
    stderr,
    sandboxUnavailable: false,
    runtime: 'CPython 3.13 (Wandbox)',
    executionProvider: 'wandbox_remote',
    timingType: 'provider_round_trip_ms',
    executionTimeMs: elapsedMs,
  };
}
