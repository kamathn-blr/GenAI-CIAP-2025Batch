const http = require("node:http");
const { createHmac, timingSafeEqual } = require("node:crypto");
const secret = process.env.WEBHOOK_SECRET;
if (!secret) throw new Error("Set WEBHOOK_SECRET to the signing secret shown when creating a subscription.");
http.createServer((req, res) => {
  const chunks = []; req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const raw = Buffer.concat(chunks).toString("utf8"); const timestamp = req.headers["x-webhook-timestamp"] ?? ""; const supplied = Buffer.from(req.headers["x-webhook-signature"] ?? "");
    const expected = Buffer.from(`sha256=${createHmac("sha256", secret).update(`${timestamp}.${raw}`).digest("hex")}`);
    if (!/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) { res.writeHead(401); return res.end("invalid signature"); }
    console.log("Verified event:", JSON.parse(raw).type); res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ received: true }));
  });
}).listen(8787, () => console.log("Webhook receiver on http://localhost:8787"));
