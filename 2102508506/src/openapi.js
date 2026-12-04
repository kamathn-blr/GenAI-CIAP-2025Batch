const errorSchema = {
  type: 'object',
  properties: {
    success: { type: 'boolean', example: false },
    error: { type: 'object', properties: { code: { type: 'string', example: 'invalid_api_key' }, message: { type: 'string' } } },
  },
};
const errRef = (d) => ({ description: d, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } });
const secured = [{ ApiKeyAuth: [] }];
const specBody = (extra = {}) => ({
  required: true,
  content: { 'application/json': { schema: { type: 'object', required: ['spec'], properties: {
    spec: { description: 'OpenAPI JSON/YAML text, endpoint description, or source code (max 30,000 chars)', oneOf: [{ type: 'string' }, { type: 'object' }] },
    ...extra,
  } } } },
});
const okResp = (d) => ({ description: d, content: { 'application/json': { schema: { type: 'object', properties: { success: { type: 'boolean', example: true }, data: { type: 'object' } } } } } });
const std = { 400: errRef('Bad request'), 401: errRef('Missing/invalid API key'), 403: errRef('Key lacks scope'), 413: errRef('Payload too large'), 429: errRef('Rate limited (see Retry-After)'), 502: errRef('Gemini upstream failure') };

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'API Documentation & Testing Assistant',
    version: '1.0.0',
    description: 'GenAI (Gemini) powered service that generates API documentation and test cases from a spec, executes tests against a live API, reviews API design, and notifies you via signed webhooks.\n\n**Auth:** send your key in the `x-api-key` header (or `Authorization: Bearer`). Key management uses `x-admin-secret`.\n\n**Envelope:** success -> `{success:true,data}`; failure -> `{success:false,error:{code,message}}`.',
  },
  servers: [{ url: '/' }],
  components: {
    securitySchemes: {
      ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'x-api-key' },
      AdminSecret: { type: 'apiKey', in: 'header', name: 'x-admin-secret' },
    },
    schemas: { Error: errorSchema },
  },
  paths: {
    '/health': { get: { summary: 'Health check', tags: ['System'], responses: { 200: okResp('Service status') } } },
    '/api/v1/keys': {
      post: {
        summary: 'Create an API key (admin)', tags: ['Keys'], security: [{ AdminSecret: [] }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, scopes: { type: 'array', items: { type: 'string', enum: ['docs', 'tests', 'webhooks'] } } } } } } },
        responses: { 201: okResp('Key created. Raw key shown once.'), 401: errRef('Bad admin secret'), 422: errRef('Invalid scopes') },
      },
      get: { summary: 'List keys (admin)', tags: ['Keys'], security: [{ AdminSecret: [] }], responses: { 200: okResp('Keys (no secrets)'), 401: errRef('Bad admin secret') } },
    },
    '/api/v1/keys/{id}': {
      delete: { summary: 'Revoke a key (admin)', tags: ['Keys'], security: [{ AdminSecret: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: okResp('Revoked'), 404: errRef('Not found') } },
    },
    '/api/v1/docs/generate': {
      post: { summary: 'Generate Markdown API documentation', tags: ['GenAI'], security: secured, requestBody: specBody({ audience: { type: 'string', example: 'junior developers' }, includeExamples: { type: 'boolean', default: true } }), responses: { 200: okResp('Generated documentation. Fires docs.generated'), ...std } },
    },
    '/api/v1/tests/generate': {
      post: { summary: 'Generate runnable HTTP test cases', tags: ['GenAI'], security: secured, requestBody: specBody({ count: { type: 'integer', minimum: 1, maximum: 20, default: 8 }, focus: { type: 'string', example: 'auth and validation' } }), responses: { 200: okResp('Test cases. Fires tests.generated'), ...std } },
    },
    '/api/v1/tests/run': {
      post: {
        summary: 'Run test cases against a live base URL', tags: ['Testing'], security: secured,
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['baseUrl', 'tests'], properties: {
          baseUrl: { type: 'string', example: 'https://jsonplaceholder.typicode.com' },
          headers: { type: 'object', description: 'Headers sent with every test' },
          analyzeFailures: { type: 'boolean', description: 'Ask Gemini to explain failures' },
          tests: { type: 'array', maxItems: 25, items: { type: 'object', required: ['method', 'path', 'expect'], properties: {
            name: { type: 'string' }, method: { type: 'string' }, path: { type: 'string', example: '/posts/1' }, headers: { type: 'object' }, body: { type: 'object', nullable: true },
            expect: { type: 'object', properties: { status: { oneOf: [{ type: 'integer' }, { type: 'array', items: { type: 'integer' } }] }, bodyContains: { type: 'array', items: { type: 'string' } }, maxMs: { type: 'integer' } } },
          } } },
        } } } } },
        responses: { 200: okResp('Run report. Fires tests.completed'), 422: errRef('Invalid tests'), ...std },
      },
    },
    '/api/v1/spec/review': {
      post: { summary: 'Critique API design (score + issues)', tags: ['GenAI'], security: secured, requestBody: specBody(), responses: { 200: okResp('Review. Fires spec.reviewed'), ...std } },
    },
    '/api/v1/results/{id}': {
      get: { summary: 'Fetch a stored result (24h)', tags: ['Results'], security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: okResp('Stored result'), 404: errRef('Not found / expired') } },
    },
    '/api/v1/webhooks': {
      post: { summary: 'Register a webhook', tags: ['Webhooks'], security: secured, requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['url'], properties: { url: { type: 'string', example: 'https://example.com/hook' }, events: { type: 'array', items: { type: 'string', enum: ['docs.generated', 'tests.generated', 'tests.completed', 'spec.reviewed'] } } } } } } }, responses: { 201: okResp('Created. Secret shown once.'), 400: errRef('Bad URL / blocked target'), 422: errRef('Unknown events') } },
      get: { summary: 'List webhooks', tags: ['Webhooks'], security: secured, responses: { 200: okResp('Webhooks') } },
    },
    '/api/v1/webhooks/{id}': {
      delete: { summary: 'Delete a webhook', tags: ['Webhooks'], security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 204: { description: 'Deleted' }, 404: errRef('Not found') } },
    },
    '/api/v1/webhooks/{id}/test': {
      post: { summary: 'Send a webhook.ping event', tags: ['Webhooks'], security: secured, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: okResp('Delivered (2xx from receiver)'), 502: okResp('Receiver failed'), 404: errRef('Not found') } },
    },
  },
};
