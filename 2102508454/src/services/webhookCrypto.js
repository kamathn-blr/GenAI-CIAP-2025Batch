const crypto = require("crypto");
function encryptionKey() {
  if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is required to protect webhook secrets.");
  return crypto.createHash("sha256").update(process.env.JWT_SECRET + ":vaultguard-webhook-secret").digest();
}
function encryptSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), ciphertext.toString("base64")].join(".");
}
function decryptSecret(value) {
  const [iv, tag, ciphertext] = value.split(".");
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64")), decipher.final()]).toString("utf8");
}
module.exports = { encryptSecret, decryptSecret };