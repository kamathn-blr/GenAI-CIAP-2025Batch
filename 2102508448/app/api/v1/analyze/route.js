import { checkDistributedRateLimit, readBoundedJson } from '../../../../lib/rate-limit.js';
import { validatePythonSource, MAX_CODE_CHARS } from '../../../../lib/security.js';
import { parsePython } from '../../../../lib/ast-parser.js';
import {
  analyzePythonCompatibility,
  detectPythonDependencies,
  enrichDependenciesWithRegistry,
  analyzeCodeQuality,
} from '../../../../lib/compatibility.js';

export async function POST(request) {
  const rl = await checkDistributedRateLimit(request, {
    keyPrefix: 'analyze:',
    limit: 30,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 131072);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const pyVal = validatePythonSource(body?.python_code || '', 'python_code', MAX_CODE_CHARS);
  if (!pyVal.valid) {
    return Response.json({ ok: false, error: pyVal.error }, { status: pyVal.status });
  }

  const javaSrc = typeof body?.java_code === 'string' ? body.java_code.slice(0, MAX_CODE_CHARS) : '';
  const compatibility = analyzePythonCompatibility(body.python_code);
  const rawDeps = detectPythonDependencies(body.python_code);
  const dependencies =
    body?.skip_registry === true ? rawDeps : await enrichDependenciesWithRegistry(rawDeps);
  const quality = analyzeCodeQuality({ pythonCode: body.python_code, javaCode: javaSrc });
  const astNodes = parsePython(body.python_code);

  return Response.json(
    {
      ok: true,
      compatibility,
      dependencies,
      quality,
      astSummary: {
        nodeCount: astNodes.length,
        nodes: astNodes.slice(0, 60),
      },
    },
    { status: 200, headers: rl.headers }
  );
}
