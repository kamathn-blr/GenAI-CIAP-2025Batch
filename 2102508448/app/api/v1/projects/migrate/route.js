import { checkDistributedRateLimit, readBoundedJson } from '../../../../../lib/rate-limit.js';
import { normalizeJavaVersion, validatePythonSource, MAX_CODE_CHARS } from '../../../../../lib/security.js';
import { deterministicAstFallback } from '../../../../../lib/gemini.js';
import { analyzeJavaSyntax } from '../../../../../lib/self-healing.js';
import {
  analyzePythonCompatibility,
  detectPythonDependencies,
  enrichDependenciesWithRegistry,
} from '../../../../../lib/compatibility.js';

function sanitizeRelativePath(rawPath) {
  if (typeof rawPath !== 'string') return null;
  const normalized = rawPath.replace(/\\/g, '/').trim();
  if (!normalized || normalized.startsWith('/') || normalized.includes('\0')) return null;
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0 || segments.some((s) => s === '.' || s === '..')) return null;
  return segments.join('/');
}

function toJavaClassName(filePath) {
  const base = filePath.split('/').pop()?.replace(/\.py$/i, '') || 'Module';
  const camel = base
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
  return /^[A-Z]/.test(camel) ? camel : `Py${camel || 'Module'}`;
}

function parseModuleImportTargets(pySrc, filePath) {
  const targets = [];
  const dirParts = filePath.split('/').slice(0, -1);
  for (const line of String(pySrc || '').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const mRel = t.match(/^from\s+\.([a-zA-Z0-9_.]*)\s+import\s+(.+)$/);
    if (mRel) {
      const subMod = mRel[1].trim();
      const baseDir = dirParts.length ? `${dirParts.join('/')}/` : '';
      if (subMod) {
        targets.push({ rawMod: subMod.split('.')[0], dottedPath: `${dirParts.join('.')}${dirParts.length ? '.' : ''}${subMod}`, relPath: `${baseDir}${subMod.replace(/\./g, '/')}.py`, importedSymbols: mRel[2] });
      } else {
        for (const item of mRel[2].split(',')) {
          const sym = item.trim().split(/\s+as\s+/)[0].trim();
          if (/^[a-zA-Z_]\w*$/.test(sym)) {
            targets.push({ rawMod: sym, dottedPath: `${dirParts.join('.')}${dirParts.length ? '.' : ''}${sym}`, relPath: `${baseDir}${sym}.py`, importedSymbols: '' });
          }
        }
      }
      continue;
    }
    const mImp = t.match(/^import\s+([a-zA-Z_][\w.]*)/);
    if (mImp) {
      const dotted = mImp[1];
      const parts = dotted.split('.');
      targets.push({ rawMod: parts[parts.length - 1], rootMod: parts[0], dottedPath: dotted, relPath: `${dotted.replace(/\./g, '/')}.py`, importedSymbols: '' });
      continue;
    }
    const mFrom = t.match(/^from\s+([a-zA-Z_][\w.]*)\s+import\s+(.+)$/);
    if (mFrom) {
      const dotted = mFrom[1];
      const parts = dotted.split('.');
      const dirPrefix = dotted.replace(/\./g, '/');
      targets.push({ rawMod: parts[parts.length - 1], rootMod: parts[0], dottedPath: dotted, relPath: `${dirPrefix}.py`, importedSymbols: mFrom[2] });
      for (const item of mFrom[2].split(',')) {
        const sym = item.trim().split(/\s+as\s+/)[0].trim();
        if (/^[a-zA-Z_]\w*$/.test(sym)) {
          targets.push({ rawMod: sym, rootMod: parts[0], dottedPath: `${dotted}.${sym}`, relPath: `${dirPrefix}/${sym}.py`, importedSymbols: '' });
        }
      }
    }
  }
  return targets;
}

function detectImportCycles(graph) {
  const visited = new Set();
  const stack = new Set();
  const cycles = [];

  function dfs(node, trail) {
    visited.add(node);
    stack.add(node);
    for (const next of graph[node] || []) {
      if (!visited.has(next)) {
        dfs(next, [...trail, next]);
      } else if (stack.has(next)) {
        const idx = trail.indexOf(next);
        const cyc = (idx >= 0 ? [...trail.slice(idx), next] : [node, next]).join(' -> ');
        if (!cycles.includes(cyc)) cycles.push(cyc);
      }
    }
    stack.delete(node);
  }

  for (const node of Object.keys(graph)) {
    if (!visited.has(node)) dfs(node, [node]);
  }
  return cycles;
}

export async function POST(request) {
  const rl = await checkDistributedRateLimit(request, {
    keyPrefix: 'proj_migrate:',
    limit: 10,
    windowMs: 60 * 1000,
  });
  if (!rl.allowed) {
    return rl.response;
  }

  const parsed = await readBoundedJson(request, 512000);
  if (!parsed.ok) return parsed.response;
  const body = parsed.data;

  const rawFiles = body?.files;
  if (!Array.isArray(rawFiles) || rawFiles.length === 0 || rawFiles.length > 15) {
    return Response.json(
      { ok: false, error: 'Provide between 1 and 15 project files inside "files".' },
      { status: 400 }
    );
  }

  const ver = normalizeJavaVersion(body?.java_version || '21');
  if (!ver.valid) {
    return Response.json({ ok: false, error: ver.error }, { status: 400 });
  }
  const javaVer = ver.value;

  const projectFiles = [];
  const seenPaths = new Set();
  for (const f of rawFiles) {
    const safePath = sanitizeRelativePath(f?.path);
    const content = typeof f?.content === 'string' ? f.content : '';
    if (!safePath || content.length > MAX_CODE_CHARS) {
      return Response.json(
        { ok: false, error: `Invalid file path or oversized payload: ${String(f?.path || '')}` },
        { status: 400 }
      );
    }
    if (seenPaths.has(safePath)) {
      return Response.json(
        { ok: false, error: `Duplicate file path in project payload: ${safePath}` },
        { status: 400 }
      );
    }
    seenPaths.add(safePath);
    projectFiles.push({ path: safePath, content });
  }

  const migrationEntries = [];
  const generatedFiles = [];
  const manualInterventionRequired = [];
  const missingDependencies = [];
  const importGraph = {};
  const pathImportGraph = {};
  const usedClassNames = new Set();
  const pathToClass = new Map();
  const dottedToClass = new Map();
  const stemToClass = new Map();
  const filePlan = [];

  for (const file of projectFiles) {
    if (!file.path.endsWith('.py')) {
      if (file.path.endsWith('requirements.txt')) {
        manualInterventionRequired.push({
          file: file.path,
          reason: 'Python requirements.txt detected; verify Java Maven/Gradle dependency coordinates and run mvn compile locally.',
        });
      }
      continue;
    }

    const pyValidation = validatePythonSource(file.content, file.path, MAX_CODE_CHARS);
    if (!pyValidation.valid) {
      return Response.json(
        {
          ok: false,
          error: `Validation failed for '${file.path}': ${pyValidation.error}`,
        },
        { status: pyValidation.status || 400 }
      );
    }

    const baseClass = toJavaClassName(file.path);
    let className = baseClass;
    let suffix = 2;
    while (usedClassNames.has(className)) {
      className = `${baseClass}${suffix++}`;
    }
    usedClassNames.add(className);
    const noExt = file.path.replace(/\.py$/i, '');
    const dotted = noExt.replace(/\//g, '.');
    const stem = noExt.split('/').pop();
    pathToClass.set(file.path, className);
    dottedToClass.set(dotted, className);
    if (stem && !stemToClass.has(stem)) {
      stemToClass.set(stem, className);
    }
    filePlan.push({ file, className });
  }

  let allStructurallyValid = true;
  const skipRegistry = body?.skip_registry === true;

  for (const { file, className } of filePlan) {
    const compat = analyzePythonCompatibility(file.content);
    const rawDeps = detectPythonDependencies(file.content);
    const parsedImports = parseModuleImportTargets(file.content, file.path);
    const isEntrypoint = /if\s+__name__\s*==\s*["']__main__["']/.test(file.content) || file.path.endsWith('main.py');

    const internalRefs = [];
    const internalRoots = new Set();
    const internalTargetPaths = [];
    const resolvedImportTargets = [];

    for (const imp of parsedImports) {
      const targetClass =
        pathToClass.get(imp.relPath) ||
        dottedToClass.get(imp.dottedPath) ||
        stemToClass.get(imp.rawMod) ||
        (imp.rootMod ? stemToClass.get(imp.rootMod) : null);
      if (targetClass) {
        const targetEntry = filePlan.find((p) => p.className === targetClass);
        if (targetEntry && !internalTargetPaths.includes(targetEntry.file.path)) {
          internalTargetPaths.push(targetEntry.file.path);
        }
        if (!internalRefs.includes(imp.rawMod)) internalRefs.push(imp.rawMod);
        if (imp.rootMod) internalRoots.add(imp.rootMod);
        resolvedImportTargets.push({ ...imp, targetClass });
      }
    }

    importGraph[file.path] = internalRefs;
    pathImportGraph[file.path] = internalTargetPaths;

    let convertedJava = deterministicAstFallback(file.content, `Java ${javaVer} LTS`, {
      packageName: 'com.jforge.migrated',
      className,
      includeMain: isEntrypoint || file.content.includes('print('),
    });

    for (const ref of resolvedImportTargets) {
      const escapedDotted = ref.dottedPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const escapedRaw = ref.rawMod.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      convertedJava = convertedJava.replace(
        new RegExp(`\\b${escapedDotted}\\.([a-zA-Z_]\\w*\\s*\\()`, 'g'),
        `${ref.targetClass}.$1`
      );
      convertedJava = convertedJava.replace(
        new RegExp(`\\b${escapedRaw}\\.([a-zA-Z_]\\w*\\s*\\()`, 'g'),
        `${ref.targetClass}.$1`
      );
      if (ref.importedSymbols) {
        for (const item of ref.importedSymbols.split(',')) {
          const sym = item.trim().split(/\s+as\s+/)[0].trim();
          if (/^[a-zA-Z_]\w*$/.test(sym)) {
            convertedJava = convertedJava.replace(
              new RegExp(`(?<!\\.)\\b${sym}\\s*\\(`, 'g'),
              `${ref.targetClass}.${sym}(`
            );
          }
        }
      }
    }

    const astCheck = analyzeJavaSyntax(convertedJava);
    if (!astCheck.isValid) allStructurallyValid = false;

    const targetPath = `src/main/java/com/jforge/migrated/${className}.java`;
    generatedFiles.push({ name: targetPath, content: convertedJava });

    const externalRaw = rawDeps.filter(
      (d) =>
        !stemToClass.has(d.pythonPkg) &&
        !dottedToClass.has(d.pythonPkg) &&
        !internalRefs.includes(d.pythonPkg) &&
        !internalRoots.has(d.pythonPkg)
    );
    const externalDependencies = skipRegistry
      ? externalRaw
      : await enrichDependenciesWithRegistry(externalRaw);

    for (const ext of externalDependencies) {
      if (ext.statusKey === 'unsupported' || ext.statusKey === 'manual_migration_required') {
        missingDependencies.push({ file: file.path, module: ext.pythonPkg, status: ext.validationStatusLabel });
      }
    }

    if (compat.status === 'has_unsupported') {
      manualInterventionRequired.push({ file: file.path, reason: compat.summary });
    }

    migrationEntries.push({
      sourcePath: file.path,
      targetPath,
      className,
      isEntrypoint,
      structurallyValid: astCheck.isValid,
      compatibilityStatus: compat.status,
      internalImports: internalRefs,
      externalDependencies,
    });
  }

  const circularDependencies = detectImportCycles(pathImportGraph);
  if (circularDependencies.length > 0) {
    manualInterventionRequired.push({
      file: 'import_graph',
      reason: `Circular Python imports detected (${circularDependencies.join('; ')}); review static initialization order.`,
    });
  }

  const buildTool = body?.build_tool === 'gradle' ? 'gradle' : 'maven';

  if (generatedFiles.length > 0) {
    if (buildTool === 'gradle') {
      generatedFiles.unshift(
        {
          name: 'build.gradle',
          content: `plugins {
    id 'java'
}

group = 'com.jforge'
version = '1.0.0'

java {
    toolchain {
        languageVersion = JavaLanguageVersion.of(${javaVer})
    }
}

repositories {
    mavenCentral()
}

dependencies {
    testImplementation 'org.junit.jupiter:junit-jupiter:5.10.2'
}

tasks.named('test') {
    useJUnitPlatform()
}
`,
        },
        {
          name: 'settings.gradle',
          content: `rootProject.name = 'migrated-project'\n`,
        },
        {
          name: '.github/workflows/ci.yml',
          content: `name: J-Forge Gradle CI

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up JDK ${javaVer}
        uses: actions/setup-java@v4
        with:
          java-version: '${javaVer}'
          distribution: 'temurin'
          cache: 'gradle'
      - name: Build & Test with Gradle
        run: gradle clean test --no-daemon
`,
        }
      );
    } else {
      generatedFiles.unshift(
        {
          name: 'pom.xml',
          content: `<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
         xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
         xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/maven-4.0.0.xsd">
  <modelVersion>4.0.0</modelVersion>
  <groupId>com.jforge</groupId>
  <artifactId>migrated-project</artifactId>
  <version>1.0.0</version>
  <properties>
    <maven.compiler.source>${javaVer}</maven.compiler.source>
    <maven.compiler.target>${javaVer}</maven.compiler.target>
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
</project>
`,
        },
        {
          name: '.github/workflows/ci.yml',
          content: `name: J-Forge Maven CI

on:
  push:
    branches: [ main, master ]
  pull_request:
    branches: [ main, master ]

jobs:
  build-and-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Set up JDK ${javaVer}
        uses: actions/setup-java@v4
        with:
          java-version: '${javaVer}'
          distribution: 'temurin'
          cache: 'maven'
      - name: Build & Test with Maven
        run: mvn -B clean test
`,
        }
      );
    }
  }

  return Response.json(
    {
      ok: true,
      buildTool,
      javaVersion: `Java ${javaVer} LTS`,
      validationStatus: {
        exported: generatedFiles.length > 0,
        structurallyValidated: allStructurallyValid && generatedFiles.length > 0,
        compilationVerified: false,
        testVerified: false,
        tier: allStructurallyValid ? 'structurally_validated_export' : 'exported_only',
        note:
          buildTool === 'gradle'
            ? 'Generated downloadable Gradle project structure. Run gradle clean test locally or in CI to verify full compilation.'
            : 'Generated downloadable Maven project structure. Run mvn clean compile and mvn test locally or in CI to verify full compilation.',
      },
      plan: {
        totalFiles: projectFiles.length,
        pythonModules: migrationEntries.length,
        entrypoints: migrationEntries.filter((e) => e.isEntrypoint).map((e) => e.sourcePath),
        importGraph,
        circularDependencies,
        missingDependencies,
        manualInterventionRequired,
      },
      modules: migrationEntries,
      generatedFiles,
    },
    { status: 200, headers: rl.headers }
  );
}
