import { readFile } from "node:fs/promises";

function readEnv(text) {
  return Object.fromEntries(text.split(/\r?\n/).map((line) => {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) return ["", ""];
    return [match[1], match[2].replace(/^(["'])(.*)\1$/, "$2")];
  }).filter(([key]) => key));
}

const base = process.argv[2];
if (!base) {
  console.error("Usage: node scripts/set-telegram-webhook.mjs https://your-public-host");
  process.exit(2);
}
const env = readEnv(await readFile(".env", "utf8"));
const token = env.TELEGRAM_BOT_TOKEN;
const secret = env.TELEGRAM_WEBHOOK_SECRET;
if (!token || !secret) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET in .env first.");
  process.exit(2);
}
const url = new URL(base);
if (url.protocol !== "https:") {
  console.error("Telegram requires a public HTTPS URL.");
  process.exit(2);
}
if (!url.pathname.endsWith("/api/telegram/webhook")) {
  url.pathname = `${url.pathname.replace(/\/$/, "")}/api/telegram/webhook`;
}
const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url: url.toString(), secret_token: secret, allowed_updates: ["message"] }),
});
const result = await response.json();
if (!response.ok || !result.ok) {
  console.error(`Telegram rejected webhook setup: ${result.description || response.statusText}`);
  process.exit(1);
}
console.log(`Webhook configured: ${url.toString()}`);
