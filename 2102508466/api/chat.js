const { handler, storage } = require('../lib/core');
const crypto = require('crypto');
const db = require('../lib/db');
const { requireUserSession, getProfile } = require('../lib/user-data');

const SYSTEM_PROMPT = profile => {
  const p = profile || {};
  const context = [p.name && `Name: ${p.name}`, p.age && `Age: ${p.age}`, p.sex && `Sex: ${p.sex}`, p.diet && `Diet: ${p.diet}`, p.allergies?.length && `Allergies: ${p.allergies.join(', ')}`, p.goal && `Goal: ${p.goal}`, p.medical_conditions?.length && `Medical restrictions: ${p.medical_conditions.join(', ')}`, p.cuisine && `Preferred cuisine: ${p.cuisine}`].filter(Boolean).join('; ') || 'No profile set';
  return `You are NutriBot, NutriMate AI's general nutrition assistant. User context: ${context}. Answer only nutrition, food, meal, diet, and health questions. Use metric units, be concise and supportive, do not diagnose or prescribe treatment, and advise consulting a qualified clinician for medical decisions.`;
};

async function callGeminiChat(systemPrompt, history, userMessage) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw Object.assign(new Error('GEMINI_API_KEY is not configured.'), { status: 503 });
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const contents = [...history.map(h => ({ role: h.role === 'assistant' ? 'model' : 'user', parts: [{ text: h.content }] })), { role: 'user', parts: [{ text: userMessage }] }];
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents, generationConfig: { temperature: 0.75, maxOutputTokens: 512 } })
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error?.message || 'Gemini request failed.'), { status: 502 });
  const text = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought && part.text).map(part => part.text).join('') || '';
  if (!text.trim()) throw Object.assign(new Error('Gemini returned an empty response.'), { status: 502 });
  return text.trim();
}

module.exports = handler(['GET', 'POST'], async (req, res) => {
  const user = req.user;
  const historyKey = `chat:${user.email}`;
  const isAuthUser = req.authMethod === 'supabase_auth';
  if (isAuthUser) requireUserSession(req);
  if (req.method === 'GET') {
    if (isAuthUser) {
      const rows = await db.select('chat_history', { user_id: `eq.${user.id}`, select: 'role,content,created_at', order: 'created_at.desc', limit: '20' }, req.authToken);
      return res.status(200).json({ messages: (rows || []).reverse() });
    }
    return res.status(200).json({ messages: await storage.get(historyKey) || [] });
  }
  const rateLimit = await storage.checkRateLimit(`chat:${user.email}`, 20, 3600);
  if (!rateLimit.allowed) return res.status(429).json({ error: 'rate_limit_exceeded', message: 'You have reached the 20 messages/hour limit. Please try again later.', reset_at: new Date(rateLimit.reset * 1000).toISOString() });
  const { message } = req.body || {};
  if (typeof message !== 'string' || !message.trim() || message.length > 2000) return res.status(400).json({ error: 'validation_error', message: 'message is required and must be at most 2000 characters.' });

  const profile = isAuthUser ? await getProfile(req) : await storage.get(`profile:${user.email}`);
  let history;
  if (isAuthUser) {
    const rows = await db.select('chat_history', { user_id: `eq.${user.id}`, select: 'id,role,content,created_at', order: 'created_at.desc', limit: '20' }, req.authToken);
    history = (rows || []).reverse();
  } else history = (await storage.get(historyKey) || []).slice(-20);
  let reply;
  try { reply = await callGeminiChat(SYSTEM_PROMPT(profile), history, message.trim()); }
  catch (error) { return res.status(error.status || 502).json({ error: 'ai_error', message: error.message }); }
  const messages = [{ role: 'user', content: message.trim() }, { role: 'assistant', content: reply }];
  if (isAuthUser) {
    await db.insert('chat_history', messages.map(item => ({ user_id: user.id, ...item })), req.authToken);
    const all = await db.select('chat_history', { user_id: `eq.${user.id}`, select: 'id', order: 'created_at.desc', offset: '20' }, req.authToken);
    if (all?.length) await db.remove('chat_history', { user_id: `eq.${user.id}`, id: `in.(${all.map(row => row.id).join(',')})` }, req.authToken);
  } else await storage.set(historyKey, [...history, ...messages].slice(-20));
  return res.status(200).json({ reply, disclaimer: 'NutriBot provides general nutrition information and is not a substitute for professional medical advice.', remaining_messages: rateLimit.remaining - 1 });
});
