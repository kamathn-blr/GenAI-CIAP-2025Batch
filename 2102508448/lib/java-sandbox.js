/** Real OpenJDK 21 compilation and execution through the remote Wandbox API. */

import { callWandboxSandbox } from './sandbox-http.js';

const DEFAULT_COMPILER = 'openjdk-jdk-21+35';

export function parseJavacDiagnostics(raw = '') {
  if (typeof raw !== 'string' || !raw.trim()) return [];

  const diagnostics = [];
  const lines = raw.split(/\r?\n/);
  for (let index = 0; index < lines.length; index++) {
    const match = lines[index].match(/^(.*?\.java):(\d+)(?::(\d+))?:\s*(error|warning):\s*(.+)$/i);
    if (!match) continue;

    const sourceLine = lines[index + 1] && !/^(.*?\.java):\d+/.test(lines[index + 1])
      ? lines[index + 1].trimEnd()
      : '';
    const caretLine = lines[index + 2]?.includes('^') ? lines[index + 2] : '';
    diagnostics.push({
      file: match[1],
      line: Number.parseInt(match[2], 10),
      column: match[3]
        ? Number.parseInt(match[3], 10)
        : (caretLine ? caretLine.indexOf('^') + 1 : null),
      severity: match[4].toLowerCase(),
      message: match[5].trim(),
      sourceLine,
    });
  }
  return diagnostics.slice(0, 50);
}

/**
 * Normalizes generated Java code for single-file execution in Wandbox (prog.java):
 * removes `package ...;` declarations and converts `public class` to package-private `class`
 * so `javac prog.java` succeeds regardless of class name.
 */
export function prepareJavaForSandbox(javaCode) {
  if (typeof javaCode !== 'string') return '';
  return javaCode
    .replace(/^\s*package\s+[a-zA-Z0-9_.]+\s*;\s*\n?/gm, '')
    .replace(/\bpublic\s+(final\s+|abstract\s+)?class\s+/g, '$1class ')
    .trim();
}

export async function runJavaInSandbox(
  javaCode,
  { stdin = '', fetchImpl = fetch, timeoutMs = 22000, signal = null } = {}
) {
  const prepared = prepareJavaForSandbox(javaCode);
  if (!prepared) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: '',
      compilerError: 'Java code is empty.',
      diagnostics: [],
      sandboxUnavailable: false,
      compiler: 'OpenJDK 21',
      executionTimeMs: 0,
    };
  }

  const remote = await callWandboxSandbox({
    compiler: DEFAULT_COMPILER,
    code: prepared,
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
      stderr: '',
      compilerError: remote.malformedJson ? 'Java sandbox returned malformed JSON response.' : remote.errorMessage,
      diagnostics: [],
      sandboxUnavailable: true,
      compiler: remote.malformedJson ? 'OpenJDK 21 (Wandbox)' : 'OpenJDK 21',
      ...(remote.malformedJson ? { timingType: 'provider_round_trip_ms' } : {}),
      executionTimeMs: remote.elapsedMs,
    };
  }

  const { data, elapsedMs } = remote;
  const hasStatusField = data.status !== undefined && data.status !== null && String(data.status).trim() !== '';
  const compilerError = (
    (typeof data.compiler_error === 'string' ? data.compiler_error : '') ||
    (typeof data.compiler_message === 'string' ? data.compiler_message : '')
  ).trim();
  const stdout = typeof data.program_output === 'string' ? data.program_output.trimEnd() : '';
  const stderr = typeof data.program_error === 'string' ? data.program_error.trimEnd() : '';

  if (!hasStatusField && !compilerError && !stdout && !stderr) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: '',
      compilerError: 'Java sandbox omitted process exit status and output.',
      diagnostics: [],
      sandboxUnavailable: true,
      compiler: 'OpenJDK 21 (Wandbox)',
      timingType: 'provider_round_trip_ms',
      executionTimeMs: elapsedMs,
    };
  }

  const parsedCode = hasStatusField ? Number.parseInt(String(data.status), 10) : 1;
  const exitCode = Number.isNaN(parsedCode) ? 1 : parsedCode;

  return {
    ok: exitCode === 0 && !compilerError,
    exitCode,
    stdout,
    stderr,
    compilerError,
    diagnostics: parseJavacDiagnostics(compilerError),
    sandboxUnavailable: false,
    compiler: 'OpenJDK 21 (Wandbox)',
    executionProvider: 'wandbox_remote',
    timingType: 'provider_round_trip_ms',
    executionTimeMs: elapsedMs,
  };
}
