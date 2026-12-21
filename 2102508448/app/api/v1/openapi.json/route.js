import { NextResponse } from 'next/server.js';

const RATE_LIMIT_429_RESPONSE = {
  description: 'Distributed rate limit exceeded; inspect Retry-After header for backoff seconds.',
  headers: {
    'Retry-After': {
      description: 'Seconds to wait before retrying the request.',
      schema: { type: 'integer', example: 30 },
    },
  },
};

/**
 * GET /api/v1/openapi.json
 * OpenAPI 3.1.0 Specification for J-Forge API Gateway
 */
export async function GET() {
  const spec = {
    openapi: '3.1.0',
    info: {
      title: 'J-Forge: Python to Java Transpiler & API Gateway',
      version: '2.2.0',
      description:
        'Production GenAI REST API Gateway transpiling Python 3 scripts into strongly typed Java 11/17/21 LTS OOP code with Neon-backed distributed rate limiting, Maven Central registry validation, sandboxed CPython/OpenJDK verification, and HMAC-SHA256 webhooks.',
      contact: {
        name: 'Aryan Negi',
        email: 'AryanX.mac@gmail.com',
        url: 'https://github.com/negiaryan19/py2java-transpiler',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Local Development Server',
      },
      {
        url: 'https://py2java-transpiler.vercel.app',
        description: 'Vercel Serverless Production Deployment',
      },
    ],
    components: {
      securitySchemes: {
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'x-api-key',
          description: 'Access token configured in APP_API_KEY environment variable.',
        },
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'Token',
          description: 'Authorization: Bearer <token>',
        },
      },
      schemas: {
        ValidationStatus: {
          type: 'object',
          properties: {
            exported: { type: 'boolean' },
            structurallyValidated: { type: 'boolean' },
            compilationVerified: { type: 'boolean' },
            testVerified: { type: 'boolean' },
            tier: {
              type: 'string',
              enum: ['structurally_validated_export', 'exported_only'],
            },
            note: { type: 'string' },
          },
        },
        DependencyReport: {
          type: 'object',
          properties: {
            pythonPkg: { type: 'string' },
            javaEquivalent: { type: 'string' },
            statusKey: {
              type: 'string',
              enum: [
                'known_mapping',
                'suggested_alternative',
                'registry_validated',
                'build_verified',
                'unsupported',
                'manual_migration_required',
              ],
            },
            validationStatusLabel: { type: 'string' },
            registryValidated: { type: 'boolean' },
            compileVerified: { type: 'boolean' },
            latestMavenVersion: { type: ['string', 'null'] },
            registryNote: { type: 'string' },
          },
        },
        SelectionContext: {
          type: 'object',
          properties: {
            externalVariables: { type: 'array', items: { type: 'string' } },
            warnings: { type: 'array', items: { type: 'string' } },
            enclosingImports: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
    paths: {
      '/api/v1/convert': {
        post: {
          summary: 'Transpile Python code to Java OOP and dispatch webhook',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code'],
                  properties: {
                    python_code: { type: 'string', example: 'def add(a: int, b: int) -> int:\n    return a + b' },
                    java_version: { type: 'string', default: '17', example: '17' },
                    webhook_url: { type: 'string', format: 'uri', example: '/api/v1/webhook-demo' },
                    bypass_cache: { type: 'boolean', default: false, description: 'Bypass AST cache and force live transpilation' },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Code transpiled with AST caching and static structural self-healing checks; compilation and execution require the verification endpoints',
              headers: {
                'X-Cache': { schema: { type: 'string', example: 'HIT' } },
                'X-Self-Healing-Passes': { schema: { type: 'string', example: '0' } },
                'X-Self-Healing-Quality': { schema: { type: 'string', example: '100%' } },
              },
            },
            '400': { description: 'Malformed JSON or missing python_code' },
            '401': { description: 'Missing or invalid authentication credentials' },
            '413': { description: 'Request body or source payload exceeds size limit' },
            '429': RATE_LIMIT_429_RESPONSE,
            '500': { description: 'Internal compilation or timeout exception' },
          },
        },
      },
      '/api/v1/explain': {
        post: {
          summary: 'Compiler Diagnostics & Big-O Complexity Analysis',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code'],
                  properties: {
                    python_code: { type: 'string' },
                    java_version: { type: 'string', default: '17' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Diagnostics successfully computed' },
            '400': { description: 'Non-Python input or invalid payload' },
            '401': { description: 'Unauthorized' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/webhook-verify': {
        post: {
          summary: 'Cryptographic HMAC-SHA256 Signature Validator',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['payload', 'signature'],
                  properties: {
                    payload: { type: 'object' },
                    signature: { type: 'string' },
                    secret: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Verification result returned' },
          },
        },
      },
      '/api/v1/webhook-demo': {
        post: {
          summary: 'Mock Webhook Receiver Endpoint',
          description: 'Receives and acknowledges signed JSON webhook payloads for live evaluation and testing.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: { type: 'object' },
              },
            },
          },
          responses: {
            '200': { description: 'Webhook event acknowledged with echoed payload and delivery metadata' },
            '400': { description: 'Malformed JSON webhook payload' },
          },
        },
      },
      '/api/v1/health': {
        get: {
          summary: 'Health Check & Security Probe',
          responses: {
            '200': { description: 'Service is healthy' },
          },
        },
      },
      '/api/v1/metrics': {
        get: {
          summary: 'Prometheus OpenMetrics Exposition Endpoint',
          description: 'Exports operational counters, latency histograms, and uptime gauges in Prometheus text exposition format.',
          responses: {
            '200': {
              description: 'OpenMetrics compatible telemetry payload',
              content: {
                'text/plain': {
                  schema: { type: 'string', example: '# HELP jforge_transpile_requests_total ...\n# TYPE ...' },
                },
              },
            },
          },
        },
      },
      '/api/v1/openapi.json': {
        get: {
          summary: 'OpenAPI 3.1.0 Specification Document',
          description: 'Returns the machine-readable OpenAPI 3.1.0 schema covering all J-Forge endpoints.',
          responses: {
            '200': { description: 'OpenAPI 3.1.0 JSON schema' },
          },
        },
      },
      '/api/v1/ast-diff': {
        post: {
          summary: 'Cross-Language AST Alignment & Syntax Mapping Inspector',
          description: 'Parses Python 3 and Java ASTs using tree-sitter and returns aligned semantic nodes with type explanations.',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code', 'java_code'],
                  properties: {
                    python_code: { type: 'string' },
                    java_code: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'AST alignment pairs and normalized semantic nodes computed' },
            '400': { description: 'Missing required code inputs' },
            '401': { description: 'Unauthorized' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/analyze': {
        post: {
          summary: 'Python Compatibility, Dependency & Code Quality Scanner',
          description: 'Deterministically inspects Python constructs, external packages (enriched via Maven Central metadata), Java equivalents, and static AST node summaries.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code'],
                  properties: {
                    python_code: { type: 'string' },
                    java_code: { type: 'string' },
                    skip_registry: { type: 'boolean', default: false, description: 'Skip live Maven Central metadata enrichment' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Compatibility, registry-validated dependencies, quality, and AST summary returned' },
            '400': { description: 'Invalid payload' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/verify': {
        post: {
          summary: 'Semantic Verification Engine (CPython vs OpenJDK 21)',
          description: 'Sends code to the configured remote execution provider for CPython 3.13 and OpenJDK 21, reporting provider runtimes, structured javac diagnostics, and execution_failed separation.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code', 'java_code'],
                  properties: {
                    python_code: { type: 'string' },
                    java_code: { type: 'string' },
                    java_version: { type: 'string', enum: ['11', '17', '21'], default: '21' },
                    stdin: { type: 'string' },
                    test_cases: { type: 'array', items: { type: 'object' } },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Verification report with requestedJavaVersion, actualSandboxRuntime, and stdout parity status returned' },
            '400': { description: 'Invalid code payload' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/repair': {
        post: {
          summary: 'Bounded Self-Healing javac Compiler & Parity Repair Loop',
          description: 'Runs deterministic javac diagnostic repairs plus AI-assisted repair iterations (max 3 iterations).',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code', 'java_code'],
                  properties: {
                    python_code: { type: 'string' },
                    java_code: { type: 'string' },
                    compiler_error: { type: 'string' },
                    mismatch_note: { type: 'string' },
                    stdin: { type: 'string' },
                    java_version: { type: 'string', enum: ['11', '17', '21'], default: '17' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Repaired Java source and verification outcome returned' },
            '400': { description: 'Invalid input' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/run-python': {
        post: {
          summary: 'Remote CPython 3.13 Execution',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['python_code'],
                  properties: {
                    python_code: { type: 'string' },
                    stdin: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'CPython 3.13 execution stdout/stderr/exitCode and timingType returned' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/run-java': {
        post: {
          summary: 'Remote OpenJDK 21 Compilation & Execution',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['java_code'],
                  properties: {
                    java_code: { type: 'string' },
                    stdin: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'OpenJDK 21 compilation/execution result, structured javac diagnostics, provider, and timingType returned' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/intelligence': {
        post: {
          summary: 'Contextual Code Intelligence (Review, Optimizer, Debugger, Javadoc, Selection Conversion, Q&A)',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['action', 'python_code'],
                  properties: {
                    action: {
                      type: 'string',
                      enum: [
                        'explain',
                        'explain-selection',
                        'convert-selection',
                        'find-bugs',
                        'fix-errors',
                        'optimize',
                        'refactor',
                        'readability',
                        'comments',
                        'javadoc',
                        'generate-tests',
                        'to-oop',
                        'to-streams',
                        'diff-explain',
                        'assistant',
                      ],
                    },
                    python_code: { type: 'string' },
                    selected_code: { type: 'string' },
                    java_code: { type: 'string' },
                    java_version: { type: 'string', default: '17' },
                    question: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: {
            '200': { description: 'Contextual analysis or selection conversion (with selectionContext) returned' },
            '400': { description: 'Invalid action or payload' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
      '/api/v1/projects/migrate': {
        post: {
          summary: 'Multi-File Python-to-Maven Project Migration Engine',
          description: 'Sanitizes up to 15 relative file paths, detects circular imports and missing dependencies, and outputs Maven pom.xml, .github/workflows/ci.yml, and Java source files.',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['files'],
                  properties: {
                    java_version: { type: 'string', enum: ['11', '17', '21'], default: '21' },
                    build_tool: { type: 'string', enum: ['maven', 'gradle'], default: 'maven' },
                    skip_registry: { type: 'boolean', default: false },
                    files: {
                      type: 'array',
                      maxItems: 15,
                      items: {
                        type: 'object',
                        required: ['path', 'content'],
                        properties: {
                          path: { type: 'string' },
                          content: { type: 'string' },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: {
            '200': {
              description: 'Migration plan (circularDependencies, missingDependencies), validationStatus, pom.xml, .github/workflows/ci.yml, and generated Java files returned',
            },
            '400': { description: 'Invalid path, traversal attempt, or oversized file count' },
            '413': { description: 'Payload too large' },
            '429': RATE_LIMIT_429_RESPONSE,
          },
        },
      },
    },
  };

  return NextResponse.json(spec, { status: 200 });
}
