const router = require("express").Router();
const User = require("../models/User");
const { apiKeyAuth, requireScope } = require("../middleware/auth");
router.use(apiKeyAuth);
router.get("/vault", requireScope("vault:read"), async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select("vault.updatedAt vault.version");
    if (!user || !user.vault?.ciphertext) return res.json({ vault: null, note: "No encrypted vault exists." });
    res.json({
      vault: {
        version: user.vault.version,
        salt: user.vault.salt,
        iv: user.vault.iv,
        ciphertext: user.vault.ciphertext,
        updatedAt: user.vault.updatedAt
      },
      encryption: "Client-side AES-GCM; this endpoint returns ciphertext only."
    });
  } catch (e) { next(e); }
});
module.exports = router;