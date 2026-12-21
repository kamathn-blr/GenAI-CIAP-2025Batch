
const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const rateLimit = require("express-rate-limit");

const connectDB = require("./config/db");

const authRoutes = require("./routes/auth");
const vaultRoutes = require("./routes/vault");
const integrationRoutes = require("./routes/integrations");
const webhookRoutes = require("./routes/webhooks");
const externalRoutes = require("./routes/external");

const app = express();

app.set("trust proxy", 1);

function isDatabaseUnavailable(error) {
  return error.code === "MONGODB_URI_MISSING" ||
    ["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError", "MongoNetworkTimeoutError", "MongoNotConnectedError", "MongoTopologyClosedError"].includes(error.name) ||
    (error.name === "MongooseError" && /buffering timed out/i.test(error.message));
}

function databaseUnavailableMessage(error) {
  if (error.code === "MONGODB_URI_MISSING") {
    return "Database is not configured. Set MONGODB_URI in .env or your hosting provider's environment variables.";
  }
  return "Cannot reach MongoDB Atlas. For local development, open Atlas → Network Access → IP Access List → Add Current IP Address, save the rule, wait for it to activate, then restart the app. Also verify MONGODB_URI. For Vercel, configure Atlas access for your deployment's outbound network.";
}

// Security middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "same-site" }
  })
);

const allowedOrigin = process.env.APP_ORIGIN;

app.use(
  cors({
    origin: allowedOrigin
      ? allowedOrigin.split(",").map((x) => x.trim())
      : false,
    credentials: true
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

// Disable caching for API responses
app.use((req, res, next) => {
  if (req.path.startsWith("/api/")) {
    res.set("Cache-Control", "no-store");
  }
  next();
});

// API rate limiter
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 100,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.use("/api/", limiter);

// Serve frontend files
const publicPath = path.join(__dirname, "../public");

app.use(express.static(publicPath));

// Frontend homepage
app.get("/", (req, res) => {
  res.sendFile(path.join(publicPath, "index.html"));
});

// Connect to MongoDB for API requests
app.use("/api", async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection unavailable:", error.name || "Error", error.code || "no error code");
    res.status(503).json({
      error: databaseUnavailableMessage(error),
      code: "DATABASE_UNAVAILABLE"
    });
  }
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    service: "VaultGuard API",
    version: "2.0.0",
    timestamp: new Date().toISOString()
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/vault", vaultRoutes);
app.use("/api/integrations", integrationRoutes);
app.use("/api/webhooks", webhookRoutes);
app.use("/api/v1", externalRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: "Route not found." });
});

// Error handler
app.use((err, req, res, next) => {
  if (isDatabaseUnavailable(err)) {
    console.error("Database request unavailable:", err.name || "Error", err.code || "no error code");
    return res.status(503).json({
      error: databaseUnavailableMessage(err),
      code: "DATABASE_UNAVAILABLE"
    });
  }

  console.error(err);

  const status = err.status || 500;

  res.status(status).json({
    error:
      status === 500
        ? "Internal server error."
        : err.message
  });
});

module.exports = app;
