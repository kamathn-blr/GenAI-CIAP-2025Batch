import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import Plan from "../models/Plan.js";

const router = Router();

router.get("/", requireAuth, async (req, res) => {
  try {
    const plans = await Plan.find({ user: req.user._id });

    const tasks = plans.flatMap(plan => plan.tasks);

    const completed = tasks.filter(
      task => task.status === "completed"
    ).length;

    const total = tasks.length;
    const pending = total - completed;

    const completionPercent = total
      ? Math.round((completed / total) * 100)
      : 0;

    res.json({
      total,
      completed,
      pending,
      completionPercent
    });
  } catch (error) {
    console.error("Progress error:", error);
    res.status(500).json({
      error: "Could not fetch progress."
    });
  }
});

export default router;