import crypto from "crypto";
import User from "../models/User.js";

export async function requireApiKey(req, res, next) {
  try {
    const key = req.headers["x-api-key"];
    if (!key) return res.status(401).json({ error: "Missing x-api-key header." });
    const hash = crypto.createHash("sha256").update(key).digest("hex");
    const user = await User.findOne({ apiKeyHash: hash });
    if (!user) return res.status(401).json({ error: "Invalid API key." });
    req.apiUser = user;
    next();
  } catch {
    res.status(500).json({ error: "Could not verify API key." });
  }
}
