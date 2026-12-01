export async function sendWebhook(event, data) {
  const url = process.env.WEBHOOK_URL;
  if (!url) return;
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ event, occurredAt: new Date().toISOString(), data })
    });
    if (!response.ok) console.error(`Webhook returned HTTP ${response.status}`);
  } catch (error) {
    console.error("Webhook delivery failed:", error.message);
  }
}
