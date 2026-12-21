const jwt = require("jsonwebtoken");
const User = require("../models/User");
const ApiKey = require("../models/ApiKey");

function sessionAuth(req, res, next) {
  const token = req.cookies?.vg_session;
  if (!token) return res.status(401).json({ error: "Authentication required." });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = payload.sub;
    next();
  } catch {
    return res.status(401).json({ error: "Session expired. Please sign in again." });
  }
}

async function apiKeyAuth(req, res, next) {
  try {
    const raw = req.get("x-api-key");
    if (!raw || !raw.startsWith("vg_live_")) return res.status(401).json({ error: "A valid x-api-key header is required." });
    const crypto = require("crypto");
    const hash = crypto.createHash("sha256").update(raw).digest("hex");
    const key = await ApiKey.findOne({ keyHash: hash, revokedAt: null });
    if (!key) return res.status(401).json({ error: "Invalid or revoked API key." });
    key.lastUsedAt = new Date();
    await key.save();
    req.apiKey = key;
    req.userId = String(key.userId);
    next();
  } catch (e) { next(e); }
}

function requireScope(scope) {
  return (req, res, next) => {
    if (!req.apiKey?.scopes?.includes(scope)) return res.status(403).json({ error: `API key requires scope ${scope}.` });
    next();
  };
}
module.exports = { sessionAuth, apiKeyAuth, requireScope };