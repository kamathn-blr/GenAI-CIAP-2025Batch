import 'dotenv/config'
import { GoogleGenAI } from '@google/genai'
import process from 'node:process'

const apiKey = (process.env.GEMINI_API_KEY || '').trim()
const model = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim()

if (!apiKey) {
  console.error('Gemini connectivity was not tested: GEMINI_API_KEY is not configured.')
  process.exitCode = 2
} else {
  try {
    const ai = new GoogleGenAI({ apiKey })
    const response = await ai.models.generateContent({
      model,
      contents: 'Reply with the single word OK.',
      config: { maxOutputTokens: 8, temperature: 0 },
    })
    if (typeof response.text !== 'string' || !response.text.trim()) {
      throw new Error('The Gemini response was empty.')
    }
    console.log('Gemini connectivity succeeded for the configured model.')
  } catch (error) {
    const status = Number(error?.status || error?.statusCode || 0)
    if (status === 401 || status === 403) {
      console.error('Gemini rejected the configured credentials. Verify GEMINI_API_KEY.')
    } else if (status === 404) {
      console.error('Gemini could not find the configured model. Verify GEMINI_MODEL.')
    } else if (status === 429) {
      console.error('Gemini rate limited the connectivity check. Try again later.')
    } else if (status > 0) {
      console.error('Gemini connectivity failed with provider status ' + status + '.')
    } else {
      console.error('Gemini connectivity failed. Check the server key, model access, and network connection.')
    }
    process.exitCode = 1
  }
}
