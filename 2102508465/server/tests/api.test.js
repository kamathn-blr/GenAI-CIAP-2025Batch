
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, describe, it } from 'node:test'
import { createApp } from '../app.js'
import { createConfig } from '../config/env.js'
import { createGeminiService } from '../services/geminiService.js'

const analysisFixture = {
  summary: 'A guarded access prevents a null reference.',
  hasErrors: true,
  rootCause: 'The code reads a property from a null value.',
  whyItOccurs: 'A null value has no properties to read.',
  suggestedSolution: 'Check the value before accessing its properties.',
  correctedCode: 'const name = user?.name ?? "Guest";',
  debuggingRecommendations: ['Inspect the value before reading nested properties.'],
}

const TEST_API_KEY = 'test-app-api-key'

function testConfig(overrides = {}) {
  return createConfig({
    PORT: '5000',
    NODE_ENV: 'test',
    GEMINI_API_KEY: '',
    APP_API_KEY: TEST_API_KEY,
    CORS_ORIGINS: 'http://localhost:5173',
    ...overrides,
  })
}

function apiHeaders(headers = {}) {
  return {
    'content-type': 'application/json',
    'x-api-key': TEST_API_KEY,
    ...headers,
  }
}

async function startTestServer(app) {
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()

  return {
    server,
    baseUrl: 'http://127.0.0.1:' + address.port,
  }
}

describe('CodeMind API', () => {
  let server
  let baseUrl

  before(async () => {
    const config = testConfig()

    const geminiService = {
      debug: async () => analysisFixture,
      explain: async () => analysisFixture,
    }

    const started = await startTestServer(
      createApp({ config, geminiService }),
    )

    server = started.server
    baseUrl = started.baseUrl
  })

  after(async () => {
    if (server) {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve())
      })
    }
  })

  it('reports API health without exposing credentials', async () => {
    const response = await fetch(baseUrl + '/api/health')
    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.data.status, 'ok')
    assert.equal(body.data.geminiConfigured, false)
    assert.equal(JSON.stringify(body).includes('GEMINI_API_KEY'), false)
  })

  it('lists the supported programming languages', async () => {
    const response = await fetch(baseUrl + '/api/languages', {
      headers: apiHeaders(),
    })

    const body = await response.json()

    assert.equal(response.status, 200)
    assert.deepEqual(body.data.map((language) => language.name), [
      'Python', 'JavaScript', 'Java', 'C', 'C++',
    ])
  })

  it('rejects debug requests with a missing or incorrect API key', async () => {
    const request = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        language: 'JavaScript',
        code: 'const x = 1;',
      }),
    }

    const missing = await fetch(baseUrl + '/api/debug', request)

    const incorrect = await fetch(baseUrl + '/api/debug', {
      ...request,
      headers: {
        ...request.headers,
        'x-api-key': 'incorrect-test-key',
      },
    })

    assert.equal(missing.status, 401)
    assert.equal((await missing.json()).error.code, 'UNAUTHORIZED')

    assert.equal(incorrect.status, 401)
    assert.equal((await incorrect.json()).error.code, 'UNAUTHORIZED')
  })

  it('accepts a valid debug request and returns the analysis service result', async () => {
    const response = await fetch(baseUrl + '/api/debug', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        language: 'JavaScript',
        code: 'const user = null; user.name;',
        errorMessage: 'TypeError: Cannot read properties of null',
      }),
    })

    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.success, true)
    assert.deepEqual(body.data, analysisFixture)
  })

  it('accepts API key header names with different casing', async () => {
    const response = await fetch(baseUrl + '/api/debug', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-API-KEY': TEST_API_KEY,
      },
      body: JSON.stringify({
        language: 'JavaScript',
        code: 'const x = 1;',
      }),
    })

    assert.equal(response.status, 200)
    assert.equal((await response.json()).success, true)
  })

  it('accepts a valid error explanation request', async () => {
    const response = await fetch(baseUrl + '/api/explain', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        language: 'Python',
        errorMessage: 'ZeroDivisionError: division by zero',
      }),
    })

    const body = await response.json()

    assert.equal(response.status, 200)
    assert.equal(body.success, true)
    assert.deepEqual(body.data, analysisFixture)
  })

  it('rejects missing required fields and unsupported languages', async () => {
    const missingCode = await fetch(baseUrl + '/api/debug', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({ language: 'Python' }),
    })

    const unsupported = await fetch(baseUrl + '/api/debug', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        language: 'Rust',
        code: 'fn main() {}',
      }),
    })

    assert.equal(missingCode.status, 400)
    assert.equal((await missingCode.json()).error.code, 'VALIDATION_ERROR')

    assert.equal(unsupported.status, 400)
    assert.equal((await unsupported.json()).error.code, 'VALIDATION_ERROR')
  })

  it('rejects malformed JSON and oversized request bodies', async () => {
    const malformed = await fetch(baseUrl + '/api/debug', {
      method: 'POST',
      headers: apiHeaders(),
      body: '{',
    })

    assert.equal(malformed.status, 400)
    assert.equal((await malformed.json()).error.code, 'INVALID_JSON')

    const oversizedApp = createApp({
      config: createConfig({
        PORT: '5000',
        GEMINI_API_KEY: '',
        APP_API_KEY: '',
        CORS_ORIGINS: 'http://localhost:5173',
      }),
      geminiService: {
        debug: async () => analysisFixture,
        explain: async () => analysisFixture,
      },
    })

    const oversizedServer = await startTestServer(oversizedApp)

    try {
      const response = await fetch(oversizedServer.baseUrl + '/api/debug', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          language: 'Python',
          code: 'x'.repeat(257 * 1024),
        }),
      })

      assert.equal(response.status, 413)
      assert.equal((await response.json()).error.code, 'REQUEST_TOO_LARGE')
    } finally {
      await new Promise((resolve, reject) => {
        oversizedServer.server.close((error) => error ? reject(error) : resolve())
      })
    }
  })

  it('fails closed when the configured API key is empty', async () => {
    const app = createApp({
      config: testConfig({ APP_API_KEY: '' }),
      geminiService: {
        debug: async () => analysisFixture,
        explain: async () => analysisFixture,
      },
    })

    const started = await startTestServer(app)

    try {
      const health = await fetch(started.baseUrl + '/api/health')

      const response = await fetch(started.baseUrl + '/api/debug', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          language: 'JavaScript',
          code: 'const x = 1;',
        }),
      })

      assert.equal(health.status, 200)
      assert.equal(response.status, 503)
      assert.equal((await response.json()).error.code, 'API_KEY_NOT_CONFIGURED')
    } finally {
      await new Promise((resolve, reject) => {
        started.server.close((error) => error ? reject(error) : resolve())
      })
    }
  })

  // WEBHOOK TESTS

  it('accepts a valid webhook event', async () => {
    const response = await fetch(baseUrl + '/api/webhooks/debug-completed', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        event: 'debug.completed',
        eventId: 'test-event-001',
        data: {
          language: 'Python',
          status: 'completed',
        },
      }),
    })

    const body = await response.json()

    assert.equal(response.status, 202)
    assert.equal(body.success, true)
    assert.equal(body.data.received, true)
    assert.equal(body.data.event, 'debug.completed')
    assert.equal(body.data.eventId, 'test-event-001')
  })

  it('rejects webhook requests without an API key', async () => {
    const response = await fetch(baseUrl + '/api/webhooks/debug-completed', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        event: 'debug.completed',
        eventId: 'test-event-002',
        data: {},
      }),
    })

    assert.equal(response.status, 401)
  })

  it('rejects invalid webhook data', async () => {
    const response = await fetch(baseUrl + '/api/webhooks/debug-completed', {
      method: 'POST',
      headers: apiHeaders(),
      body: JSON.stringify({
        event: 'debug.completed',
        eventId: 'test-event-003',
        data: 'invalid',
      }),
    })

    const body = await response.json()

    assert.equal(response.status, 400)
    assert.equal(body.error.code, 'INVALID_WEBHOOK_DATA')
  })
})

describe('Gemini failure behavior', () => {
  it('returns a configuration error when the Gemini key is missing', async () => {
    const app = createApp({ config: testConfig() })
    const started = await startTestServer(app)

    try {
      const response = await fetch(started.baseUrl + '/api/debug', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          language: 'Python',
          code: 'print(1 / 0)',
        }),
      })

      const body = await response.json()

      assert.equal(response.status, 503)
      assert.equal(body.error.code, 'GEMINI_NOT_CONFIGURED')
      assert.match(body.error.message, /GEMINI_API_KEY/)
    } finally {
      await new Promise((resolve, reject) => {
        started.server.close((error) => error ? reject(error) : resolve())
      })
    }
  })

  it('returns a safe error when Gemini fails without leaking provider details', async () => {
    const privateProviderMessage = 'request failed with private key material'

    const geminiService = createGeminiService(testConfig(), {
      models: {
        generateContent: async () => {
          throw new Error(privateProviderMessage)
        },
      },
    })

    const app = createApp({
      config: testConfig(),
      geminiService,
    })

    const started = await startTestServer(app)

    try {
      const response = await fetch(started.baseUrl + '/api/debug', {
        method: 'POST',
        headers: apiHeaders(),
        body: JSON.stringify({
          language: 'Python',
          code: 'print(1 / 0)',
        }),
      })

      const bodyText = await response.text()

      assert.equal(response.status, 502)
      assert.match(bodyText, /GEMINI_UNAVAILABLE/)
      assert.equal(bodyText.includes(privateProviderMessage), false)
    } finally {
      await new Promise((resolve, reject) => {
        started.server.close((error) => error ? reject(error) : resolve())
      })
    }
  })
})
