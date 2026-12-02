const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const User = require("../models/User");
const { sessionAuth } = require("../middleware/auth");
const rateLimit = require("express-rate-limit");
const createAuthLimiter = () => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false
});
const registerLimiter = createAuthLimiter();
const loginLimiter = createAuthLimiter();

const credentials = z.object({
  email: z.string().email().max(254),
  password: z.string().min(12).max(128)
});
function setSession(res, userId) {
  const token = jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET, { expiresIn: "12h", issuer: "vaultguard" });
  res.cookie("vg_session", token, { httpOnly: true, secure: process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production", sameSite: "strict", path: "/", maxAge: 12 * 60 * 60 * 1000 });
}
router.post("/register", registerLimiter, async (req, res, next) => {
  try {
    const parsed = credentials.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Use a valid email and an account password of at least 12 characters." });
    const email = parsed.data.email.toLowerCase();
    if (await User.exists({ email })) return res.status(409).json({ error: "An account with this email already exists." });
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const user = await User.create({ email, passwordHash });
    setSession(res, user._id);
    res.status(201).json({ user: { id: user._id, email }, message: "Account created." });
  } catch (e) { next(e); }
});
router.post("/login", loginLimiter, async (req, res, next) => {
  try {
    const parsed = z.object({ email: z.string().email(), password: z.string().min(1).max(128) }).safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Enter a valid email and password." });
    const user = await User.findOne({ email: parsed.data.email.toLowerCase() }).select("+passwordHash");
    if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ error: "Incorrect email or password." });
    setSession(res, user._id);
    res.json({ user: { id: user._id, email: user.email }, message: "Signed in." });
  } catch (e) { next(e); }
});
router.post("/logout", (req, res) => {
  res.clearCookie("vg_session", { httpOnly: true, secure: process.env.COOKIE_SECURE === "true" || process.env.NODE_ENV === "production", sameSite: "strict", path: "/" });
  res.json({ message: "Signed out." });
});
router.get("/me", sessionAuth, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select("email createdAt");
    if (!user) return res.status(401).json({ error: "Account not found." });
    res.json({ user: { id: user._id, email: user.email, createdAt: user.createdAt } });
  } catch (e) { next(e); }
});
module.exports = router;