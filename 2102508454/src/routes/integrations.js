const router = require("express").Router();
const crypto = require("crypto");
const ApiKey = require("../models/ApiKey");
const { sessionAuth } = require("../middleware/auth");
const { z } = require("zod");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const aiLimiter = require("express-rate-limit")({
  windowMs: 60 * 1000,
  limit: 12,
  standardHeaders: "draft-7",
  legacyHeaders: false
});
const configuredTimeout = Number(process.env.GEMINI_TIMEOUT_MS);
const geminiRequestTimeout = Number.isInteger(configuredTimeout) && configuredTimeout >= 1000 && configuredTimeout <= 60000
  ? configuredTimeout
  : 12000;

function getProviderStatus(error) {
  return Number(error.status || error.statusCode || String(error.message || "").match(/\[(\d{3})\s*\]/)?.[1]) || null;
}

async function retryTransientGeminiFailure(operation) {
  try {
    return await operation();
  } catch (error) {
    if (![429, 503].includes(getProviderStatus(error))) throw error;
    await new Promise(resolve => setTimeout(resolve, 400));
    return operation();
  }
}

function sendGeminiError(res, error, feature) {
  const status = getProviderStatus(error);
  console.error(`Gemini ${feature} failed:`, JSON.stringify({
    model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
    status,
    errorType: error.name || "Error"
  }));
  if (status === 404) {
    return res.status(503).json({
      error: "The configured Gemini model is unavailable for this API key. Set GEMINI_MODEL to a model available in Google AI Studio.",
      code: "GEMINI_MODEL_UNAVAILABLE"
    });
  }
  if (status === 401 || status === 403) {
    return res.status(503).json({
      error: "Gemini rejected the API key. Check GEMINI_API_KEY and enable Gemini API access in Google AI Studio.",
      code: "GEMINI_KEY_REJECTED"
    });
  }
  if (status === 429 || status === 503) {
    res.set("Retry-After", "5");
    return res.status(503).json({
      error: "Gemini is temporarily busy or its free-tier quota is exhausted. Wait a few seconds and try again.",
      code: "GEMINI_TEMPORARILY_UNAVAILABLE"
    });
  }
  if (/abort|timed?\s*out/i.test(error.message || "")) {
    return res.status(504).json({
      error: "Gemini took too long to respond. Please try again.",
      code: "GEMINI_TIMEOUT"
    });
  }
  return res.status(502).json({
    error: "Gemini could not complete this request. Check the server logs and API configuration.",
    code: "GEMINI_REQUEST_FAILED"
  });
}

router.use(sessionAuth);

router.post("/api-keys", async (req, res, next) => {
  try {
    const parsed = z.object({ name: z.string().trim().min(2).max(60), scopes: z.array(z.enum(["vault:read"])).min(1).max(1).default(["vault:read"]) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a key name. Supported scope: vault:read." });
    const raw = "vg_live_" + crypto.randomBytes(32).toString("base64url");
    const keyHash = crypto.createHash("sha256").update(raw).digest("hex");
    const prefix = raw.slice(0, 15);
    const key = await ApiKey.create({ userId: req.userId, name: parsed.data.name, scopes: parsed.data.scopes, keyHash, prefix });
    res.status(201).json({ key: raw, id: key._id, name: key.name, scopes: key.scopes, warning: "Copy this key now. It will not be shown again." });
  } catch (e) { next(e); }
});
router.get("/api-keys", async (req, res, next) => {
  try {
    const keys = await ApiKey.find({ userId: req.userId }).select("name prefix scopes lastUsedAt revokedAt createdAt").sort({ createdAt: -1 });
    res.json({ keys });
  } catch (e) { next(e); }
});
router.delete("/api-keys/:id", async (req, res, next) => {
  try {
    const result = await ApiKey.updateOne({ _id: req.params.id, userId: req.userId }, { $set: { revokedAt: new Date() } });
    if (!result.matchedCount) return res.status(404).json({ error: "API key not found." });
    res.json({ message: "API key revoked." });
  } catch (e) { next(e); }
});

router.post("/ai/security-advice", aiLimiter, async (req, res) => {
  const schema = z.object({
    totalCredentials: z.number().int().min(0).max(10000),
    weakCount: z.number().int().min(0).max(10000),
    reusedCount: z.number().int().min(0).max(10000)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Send numeric summary counts only." });
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ error: "Gemini is not configured. Add GEMINI_API_KEY to the server environment." });
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || "gemini-3.8-flash" }, { timeout: geminiRequestTimeout });
    const prompt = `Act as a concise password security educator. Based ONLY on these aggregate counts, give 3 practical recommendations in plain text. Do not request or infer any actual passwords or identities. Total saved credentials: ${parsed.data.totalCredentials}; weak-password count: ${parsed.data.weakCount}; reused-password count: ${parsed.data.reusedCount}.`;
    const result = await retryTransientGeminiFailure(() => model.generateContent(prompt, { timeout: geminiRequestTimeout }));
    const advice = result.response.text().trim();
    if (!advice) return res.status(502).json({ error: "Gemini returned an empty response. Please try again.", code: "GEMINI_EMPTY_RESPONSE" });
    res.json({ advice, provider: "Google Gemini", privacy: "Only aggregate counts were sent. Passwords, usernames, URLs and notes were not sent." });
  } catch (error) {
    return sendGeminiError(res, error, "security advice");
  }
});

router.post("/ai/chat", aiLimiter, async (req, res) => {
  const schema = z.object({
    messages: z.array(z.object({
      role: z.enum(["user", "assistant"]),
      content: z.string().trim().min(1).max(1000)
    })).min(1).max(10).refine(messages =>
      messages[0]?.role === "user" &&
      messages.at(-1)?.role === "user" &&
      messages.every((message, index) => message.role === (index % 2 === 0 ? "user" : "assistant"))
    )
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Send up to 10 chat messages, ending with a user message of at most 1,000 characters." });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: "Gemini is not configured. Add GEMINI_API_KEY to the server environment." });
  }
  try {
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const model = genAI.getGenerativeModel({
      model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
      systemInstruction: "You are VaultGuard's password-security education assistant. Give concise, practical, defensive advice about password hygiene, password managers, account security, and using this app. Never ask for, repeat, or encourage sharing passwords, recovery codes, API keys, or other secrets. Do not claim to inspect the user's vault; you only receive the chat messages. If a user includes a secret, do not quote it back and advise them to rotate it. Do not provide instructions for breaking into accounts or bypassing security."
    }, { timeout: geminiRequestTimeout });
    const messages = parsed.data.messages;
    const chat = model.startChat({
      history: messages.slice(0, -1).map(message => ({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }]
      })),
      generationConfig: { maxOutputTokens: 500, temperature: 0.4 }
    });
    const result = await retryTransientGeminiFailure(() =>
      chat.sendMessage(messages.at(-1).content, { timeout: geminiRequestTimeout })
    );
    const reply = result.response.text().trim();
    if (!reply) {
      return res.status(502).json({
        error: "Gemini returned an empty response. Please try asking again.",
        code: "GEMINI_EMPTY_RESPONSE"
      });
    }
    res.json({
      reply,
      provider: "Google Gemini",
      privacy: "Only this chat conversation was sent to Gemini. Your saved vault credentials are not included."
    });
  } catch (error) {
    return sendGeminiError(res, error, "chat");
  }
});
module.exports = router;