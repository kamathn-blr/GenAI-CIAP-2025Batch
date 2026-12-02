const crypto = require("crypto");
const Webhook = require("../models/Webhook");
const { decryptSecret } = require("./webhookCrypto");

async function emitWebhook(userId, event, data) {
  const hooks = await Webhook.find({ userId, active: true, events: event }).select("+secretEncrypted");
  await Promise.allSettled(hooks.map(async hook => {
    const secret = decryptSecret(hook.secretEncrypted);
    const body = JSON.stringify({ id: crypto.randomUUID(), event, createdAt: new Date().toISOString(), data });
    const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Number(process.env.WEBHOOK_TIMEOUT_MS || 5000));
    try {
      const response = await fetch(hook.url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-vaultguard-signature": `sha256=${signature}`, "user-agent": "VaultGuard-Webhooks/1.0" },
        body, signal: controller.signal
      });
      if (!response.ok) console.warn(`Webhook ${hook._id} returned HTTP ${response.status}`);
    } catch (err) { console.warn(`Webhook ${hook._id} delivery failed: ${err.message}`); }
    finally { clearTimeout(timer); }
  }));
}
module.exports = emitWebhook;