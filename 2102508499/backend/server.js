import progressRoutes from "./src/routes/progress.js";
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./src/routes/auth.js";
import planRoutes from "./src/routes/plans.js";
import taskRoutes from "./src/routes/tasks.js";
import quizRoutes from "./src/routes/quiz.js";
import assistantRoutes from "./src/routes/assistant.js";
import integrationRoutes from "./src/routes/integrations.js";
import publicRoutes from "./src/routes/public.js";

dotenv.config();
const app = express();
app.use(cors({ origin: process.env.CLIENT_URL?.split(",") || true }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "AI StudyMate" }));
app.use("/api/auth", authRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/quiz", quizRoutes);
app.use("/api/assistant", assistantRoutes);
app.use("/api/integrations", integrationRoutes);
app.use("/api/public", publicRoutes);
app.use("/api/progress", progressRoutes);

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || "Internal server error" });
});

const port = process.env.PORT || 5000;
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log("MongoDB connected");
    app.listen(port, () => console.log(`AI StudyMate API running on ${port}`));
  })
  .catch((err) => {
    console.error("MongoDB connection failed:", err.message);
    process.exit(1);
  });
