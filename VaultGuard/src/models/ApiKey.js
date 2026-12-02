const mongoose = require("mongoose");
const apiKeySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, maxlength: 60 },
  keyHash: { type: String, required: true, unique: true, select: false },
  prefix: { type: String, required: true },
  scopes: { type: [String], default: ["vault:read"] },
  lastUsedAt: Date,
  revokedAt: Date
}, { timestamps: true });
module.exports = mongoose.model("ApiKey", apiKeySchema);