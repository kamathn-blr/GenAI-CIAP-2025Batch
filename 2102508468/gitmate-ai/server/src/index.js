
import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import chatRouter from './routes/chat.js'
import repositoryRouter from './routes/repository.js'
import { connectLocalRepository } from './services/repository.js'

dotenv.config()

const app = express()
const PORT = process.env.PORT || 5000
const allowedOrigins = new Set(
  (process.env.CORS_ORIGINS || 'http://localhost:5173')
    .split(',')
    .map(origin => origin.trim())
    .filter(Boolean)
)

// Middleware
app.use(cors({
  origin(origin, callback) {
    callback(null, !origin || allowedOrigins.has(origin))
  }
}))

app.use(express.json({ limit: '100kb' }))

// AI Chat Route
app.use('/api/chat', chatRouter)
app.use('/api/repository', repositoryRouter)

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'GitMate AI backend is running',
    aiConfigured: Boolean(process.env.OPENROUTER_API_KEY),
    timestamp: new Date().toISOString()
  })
})

// Backward-compatible local repository inspection endpoint.
app.post('/api/repository/inspect', async (req, res) => {
  try {
    const repository = await connectLocalRepository(req.body?.repoPath)
    res.json({ success: true, repository })
  } catch (error) {
    console.error('Repository inspection error:', error)
    res.status(400).json({ success: false, error: error.message })
  }
})

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'API route not found'
  })
})

// Start server
app.listen(PORT, '0.0.0.0', () => {
  console.log(`GitMate backend running on port ${PORT}`)
})
