import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import process from 'node:process'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiPort = Number.parseInt(env.PORT || '5000', 10)
  const appApiKey = env.APP_API_KEY || ''

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:' + apiPort,
          changeOrigin: true,
          configure(proxy) {
            if (appApiKey) {
              proxy.on('proxyReq', (proxyRequest) => {
                proxyRequest.setHeader('x-api-key', appApiKey)
              })
            }
          },
        },
      },
    },
  }
})
