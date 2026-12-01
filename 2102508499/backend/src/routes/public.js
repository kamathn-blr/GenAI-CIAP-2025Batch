import { Router } from "express";
import { requireApiKey } from "../middleware/apiKey.js";
import Plan from "../models/Plan.js";
import { askGeminiJSON } from "../services/gemini.js";

const router = Router();
router.post("/plan", requireApiKey, async (req, res) => {
  try {
    const { subjects, topics, examDate, dailyHours, level = "beginner" } = req.body;
    if (!Array.isArray(subjects) || !subjects.length || !Array.isArray(topics) || !topics.length || !examDate || !dailyHours)
      return res.status(400).json({ error: "subjects, topics, examDate and dailyHours are required." });
    const prompt = `Create a study plan for subjects ${subjects.join(", ")}; topics ${topics.join(", ")}; exam date ${examDate}; ${dailyHours} hours/day; level ${level}. Return only JSON: {"title":"...","aiSummary":"...","tasks":[{"day":"Day 1","date":"YYYY-MM-DD","subject":"...","topic":"...","activity":"...","durationMinutes":60}]}`;
    const result = await askGeminiJSON(prompt);
    res.status(201).json({ plan: result });
  } catch (error) { res.status(502).json({ error: error.message || "AI plan generation failed." }); }
});
router.get("/progress", requireApiKey, async (req, res) => {
  const plans = await Plan.find({ user: req.apiUser._id });
  const tasks = plans.flatMap(p => p.tasks);
  const completed = tasks.filter(t => t.status === "completed").length;
  res.json({ total: tasks.length, completed, pending: tasks.length - completed,
    completionPercent: tasks.length ? Math.round(completed / tasks.length * 100) : 0 });
});
export default router;
