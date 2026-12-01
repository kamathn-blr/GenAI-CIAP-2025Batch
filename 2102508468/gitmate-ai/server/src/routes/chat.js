
import express from 'express'
import { generateAIResponse } from '../services/ai.js'
import { getRelevantRepositoryContext } from '../services/repository.js'

const router = express.Router()

router.post('/', async (req, res) => {
  try {
    const { messages } = req.body

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Messages are required.'
      })
    }

    const safeMessages = messages
      .filter(m =>
        m &&
        ['user', 'assistant'].includes(m.role) &&
        typeof m.content === 'string'
      )
      .slice(-20)
      .map(m => ({
        role: m.role,
        content: m.content.slice(0, 8000)
      }))

    if (
      !safeMessages.length ||
      safeMessages[safeMessages.length - 1].role !== 'user'
    ) {
      return res.status(400).json({
        success: false,
        error: 'A user message is required.'
      })
    }

    const repositoryContext = req.body?.repositoryId
      ? getRelevantRepositoryContext(req.body.repositoryId, safeMessages.at(-1)?.content)
      : null
    const reply = await generateAIResponse(safeMessages, repositoryContext)

    res.json({ success: true, reply })

  } catch (error) {
    console.error('AI chat error:', error.message)

    res.status(500).json({
      success: false,
      error: 'AI service failed. Check your configuration.'
    })
  }
})

export default router
