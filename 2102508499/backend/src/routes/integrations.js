import { Router } from "express";
import crypto from "crypto";
import { requireAuth } from "../middleware/auth.js";

const router = Router();
router.post("/api-key", requireAuth, async (req, res) => {
  const key = "asm_" + crypto.randomBytes(32).toString("hex");
  req.user.apiKeyHash = crypto.createHash("sha256").update(key).digest("hex");
  await req.user.save();
  res.json({ apiKey: key, message: "Copy this key now. It will not be shown again." });
});
export default router;
