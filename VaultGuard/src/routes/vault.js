const router = require("express").Router();
const { z } = require("zod");
const User = require("../models/User");
const { sessionAuth } = require("../middleware/auth");
const emitWebhook = require("../services/webhookDelivery");
router.use(sessionAuth);
router.get("/", async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select("vault");
    res.json({ vault: user?.vault?.ciphertext ? user.vault : null });
  } catch (e) { next(e); }
});
router.put("/", async (req, res, next) => {
  try {
    const schema = z.object({
      version: z.literal(1),
      salt: z.string().min(16).max(256),
      iv: z.string().min(8).max(128),
      ciphertext: z.string().min(16).max(900000)
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Invalid encrypted vault payload." });
    await User.updateOne({ _id: req.userId }, { $set: { vault: { ...parsed.data, updatedAt: new Date() } } });
    emitWebhook(req.userId, "vault.updated", { version: 1, updatedAt: new Date().toISOString() })
      .catch(error => console.error("Webhook event dispatch failed:", error.message));
    res.json({ message: "Encrypted vault saved.", updatedAt: new Date().toISOString() });
  } catch (e) { next(e); }
});
module.exports = router;