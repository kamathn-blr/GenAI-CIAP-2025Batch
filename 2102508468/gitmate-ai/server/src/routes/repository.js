import express from 'express'
import {
  cloneGithubRepository,
  connectLocalRepository,
  disconnectRepository,
  getRepository,
  getRepositoryFile,
  refreshRepository
} from '../services/repository.js'

const router = express.Router()

router.post('/local', async (req, res) => {
  try {
    const repository = await connectLocalRepository(req.body?.repoPath)
    res.json({ success: true, repository })
  } catch (error) {
    res.status(400).json({ success: false, error: error.message })
  }
})

router.post('/github', async (req, res) => {
  try {
    const repository = await cloneGithubRepository(req.body?.url)
    res.json({ success: true, repository })
  } catch (error) {
    res.status(400).json({ success: false, error: error.message })
  }
})

router.get('/:id/files', async (req, res) => {
  const repository = await getRepository(req.params.id)
  if (!repository) {
    return res.status(404).json({ success: false, error: 'Repository is no longer connected.' })
  }
  res.json({ success: true, files: repository.files })
})

router.post('/:id/refresh', async (req, res) => {
  try {
    const repository = await refreshRepository(req.params.id)
    if (!repository) {
      return res.status(404).json({ success: false, error: 'Repository is no longer connected.' })
    }
    res.json({ success: true, repository })
  } catch (error) {
    console.error('Repository refresh error:', error)
    res.status(500).json({ success: false, error: 'Could not refresh repository status.' })
  }
})

router.get('/:id/file', async (req, res) => {
  const file = await getRepositoryFile(req.params.id, req.query.path)
  if (!file) {
    return res.status(404).json({ success: false, error: 'That file is not available in the repository index.' })
  }
  res.json({ success: true, file })
})

router.get('/:id', async (req, res) => {
  const repository = await getRepository(req.params.id)
  if (!repository) {
    return res.status(404).json({ success: false, error: 'Repository is no longer connected.' })
  }
  res.json({ success: true, repository })
})

router.delete('/:id', (req, res) => {
  if (!disconnectRepository(req.params.id)) {
    return res.status(404).json({ success: false, error: 'Repository is no longer connected.' })
  }
  res.json({ success: true })
})

export default router
