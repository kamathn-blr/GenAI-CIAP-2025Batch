import { proxyRequest } from '../serverless/proxy.js'

export default function handler(req, res) {
  return proxyRequest(req, res, '/explain', 'POST')
}
