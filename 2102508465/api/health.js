import { proxyRequest } from '../serverless/proxy.js'

export default function handler(req, res) {
  return proxyRequest(req, res, '/health', 'GET')
}
