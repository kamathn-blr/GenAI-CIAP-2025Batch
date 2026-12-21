const mongoose = require("mongoose");
const userSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
  vault: {
    version: { type: Number, default: 1 },
    salt: { type: String, default: null },
    iv: { type: String, default: null },
    ciphertext: { type: String, default: null },
    updatedAt: { type: Date, default: null }
  }
}, { timestamps: true, minimize: false });
module.exports = mongoose.model("User", userSchema);