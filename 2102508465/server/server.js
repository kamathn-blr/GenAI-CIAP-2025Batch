import 'dotenv/config'
import process from 'node:process'
import { createApp } from './app.js'
import { createConfig } from './config/env.js'

const config = createConfig()
const app = createApp({ config })
const server = app.listen(config.port, '0.0.0.0', () => {
  console.log('CodeMind API listening on port ' + config.port)
})

function shutdown() {
  server.close(() => process.exit(0))
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
