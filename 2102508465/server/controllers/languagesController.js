import { languages } from '../config/languages.js'

export function getLanguages(req, res) {
  res.json({ success: true, data: languages })
}
