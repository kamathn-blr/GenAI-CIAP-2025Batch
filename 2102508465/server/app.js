import cors from 'cors'
import express from 'express'
import helmet from 'helmet'
import { createConfig } from './config/env.js'
import { createGeminiService } from './services/geminiService.js'
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js'
import { createApiRateLimiter } from './middleware/rateLimiters.js'
import { requestId } from './middleware/requestId.js'
import { createApiRouter } from './routes/apiRoutes.js'
import { ApiError } from './utils/ApiError.js'

export function createApp(options = {}) {
  const config = options.config || createConfig()
  const geminiService = options.geminiService || createGeminiService(config)
  const app = express()

  app.disable('x-powered-by')
  app.use(requestId)
  app.use(helmet())
  app.use(cors({
    origin(origin, callback) {
      if (!origin || config.corsOrigins.includes(origin)) return callback(null, true)
      return callback(new ApiError(403, 'CORS_ORIGIN_DENIED', 'This request origin is not allowed.'))
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-API-Key'],
    maxAge: 600,
  }))
  app.use(express.json({ limit: config.maxRequestBytes, strict: true }))
  app.get('/', (req, res) => {
    res.json({
      success: true,
      application: 'CodeMind AI',
      message: 'Welcome to CodeMind AI Backend',
    })
  })
  app.use('/api', createApiRateLimiter(config))
  app.use('/api', createApiRouter({ config, geminiService }))
  app.use('/api', notFoundHandler)
  app.use(errorHandler)

  return app
}
