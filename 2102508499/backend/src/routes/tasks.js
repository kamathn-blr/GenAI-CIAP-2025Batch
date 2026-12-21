import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import Plan from "../models/Plan.js";
import { sendWebhook } from "../services/webhook.js";

const router = Router();
router.put("/:id", requireAuth, async (req, res) => {
  try {
    if (!["pending", "completed"].includes(req.body.status))
      return res.status(400).json({ error: "Status must be pending or completed." });
    const plan = await Plan.findOne({ user: req.user._id, "tasks._id": req.params.id });
    if (!plan) return res.status(404).json({ error: "Task not found." });
    const task = plan.tasks.id(req.params.id);
    task.status = req.body.status;
    await plan.save();
    if (task.status === "completed")
      await sendWebhook("task.completed", { taskId: task._id, title: task.topic, status: task.status });
    res.json({ task, planId: plan._id });
  } catch { res.status(500).json({ error: "Could not update task." }); }
});
export default router;
