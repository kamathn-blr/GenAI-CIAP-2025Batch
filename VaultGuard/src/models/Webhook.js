const mongoose = require("mongoose");
const webhookSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  url: { type: String, required: true },
  events: { type: [String], default: ["vault.updated"] },
  secretHash: { type: String, required: true },
  secretEncrypted: { type: String, required: true, select: false },
  active: { type: Boolean, default: true }
}, { timestamps: true });
module.exports = mongoose.model("Webhook", webhookSchema);