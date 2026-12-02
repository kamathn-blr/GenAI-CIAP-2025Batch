const router = require("express").Router();
const crypto = require("crypto");
const { z } = require("zod");
const Webhook = require("../models/Webhook");
const { encryptSecret } = require("../services/webhookCrypto");
const { sessionAuth } = require("../middleware/auth");
router.use(sessionAuth);

router.post("/", async (req, res, next) => {
  try {
    const parsed = z.object({
      url: z.string().url().max(500),
      events: z.array(z.enum(["vault.updated"])).min(1).max(1).default(["vault.updated"])
    }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Provide a valid HTTPS URL and supported event." });
    const target = new URL(parsed.data.url);
    if (target.protocol !== "https:" && process.env.NODE_ENV === "production") return res.status(400).json({ error: "Webhook URLs must use HTTPS in production." });
    if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(target.hostname)) return res.status(400).json({ error: "Local webhook destinations are not allowed." });
    const secret = crypto.randomBytes(32).toString("base64url");
    const hook = await Webhook.create({
      userId: req.userId, url: target.toString(), events: parsed.data.events,
      secretHash: crypto.createHash("sha256").update(secret).digest("hex"),
      secretEncrypted: encryptSecret(secret)
    });
    res.status(201).json({ webhook: { id: hook._id, url: hook.url, events: hook.events, active: hook.active }, signingSecret: secret, warning: "Save the signing secret now. It will not be displayed again." });
  } catch (e) { next(e); }
});
router.get("/", async (req, res, next) => {
  try {
    const webhooks = await Webhook.find({ userId: req.userId }).select("url events active createdAt");
    res.json({ webhooks });
  } catch (e) { next(e); }
});
router.delete("/:id", async (req, res, next) => {
  try {
    const result = await Webhook.deleteOne({ _id: req.params.id, userId: req.userId });
    if (!result.deletedCount) return res.status(404).json({ error: "Webhook not found." });
    res.json({ message: "Webhook deleted." });
  } catch (e) { next(e); }
});
module.exports = router;