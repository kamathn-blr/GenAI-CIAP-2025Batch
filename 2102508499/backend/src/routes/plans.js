
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import Plan from "../models/Plan.js";
import { askGeminiJSON } from "../services/gemini.js";
import { sendWebhook } from "../services/webhook.js";

const router = Router();

// Get today's date in YYYY-MM-DD format
function getTodayDate() {
  const today = new Date();

  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

// Validate YYYY-MM-DD date
function isValidDate(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return false;
  }

  const parsed = new Date(`${date}T00:00:00.000Z`);

  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === date
  );
}

// Create the prompt for Gemini
function makePrompt({ subjects, topics, examDate, dailyHours, level }) {
  return `
Create a personalized exam preparation study plan.

Subjects: ${subjects.join(", ")}
Topics: ${topics.join(", ")}
Exam date: ${examDate}
Study hours per day: ${dailyHours}
Student level: ${level}

Create a practical daily revision schedule.

Return ONLY valid JSON in this exact structure:
{
  "title": "Study Plan Title",
  "aiSummary": "Short explanation of the study plan",
  "tasks": [
    {
      "day": "Day 1",
      "date": "${getTodayDate()}",
      "subject": "Subject name",
      "topic": "Topic name",
      "activity": "What the student should study",
      "durationMinutes": 60
    }
  ]
}

Rules:
- Include all provided subjects and topics.
- Distribute topics across the available days.
- Keep the daily study time within the given hours.
- Use dates in YYYY-MM-DD format.
- Make activities suitable for the student's level.
- Return JSON only. Do not include Markdown.
`;
}

// Create a fallback plan when Gemini is unavailable
function makeFallbackPlan({
  subjects,
  topics,
  examDate,
  dailyHours,
  level
}) {
  const today = new Date(`${getTodayDate()}T00:00:00.000Z`);
  const endDate = new Date(`${examDate}T00:00:00.000Z`);

  const totalDays =
    Math.floor((endDate - today) / (1000 * 60 * 60 * 24)) + 1;

  const tasks = [];
  const dailyMinutes = Math.round((dailyHours * 60) / subjects.length);

  for (let dayIndex = 0; dayIndex < totalDays; dayIndex++) {
    const currentDate = new Date(today);
    currentDate.setUTCDate(today.getUTCDate() + dayIndex);

    const date = currentDate.toISOString().slice(0, 10);

    subjects.forEach((subject, subjectIndex) => {
      const topicIndex =
        (dayIndex * subjects.length + subjectIndex) % topics.length;

      const topic = topics[topicIndex];

      let activity;

      if (dayIndex === totalDays - 1) {
        activity = `Revise ${topic} and practice important questions`;
      } else if (level === "beginner") {
        activity = `Learn the basics of ${topic} and write short notes`;
      } else {
        activity = `Study ${topic}, solve practice questions and revise`;
      }

      tasks.push({
        day: `Day ${dayIndex + 1}`,
        date,
        subject,
        topic,
        activity,
        durationMinutes: dailyMinutes
      });
    });
  }

  return {
    title: "Personalized Exam Preparation Plan",
    aiSummary:
      "Your study plan has been created using your subjects, topics, available study hours and exam date.",
    tasks
  };
}

// Generate and save a study plan
router.post("/generate", requireAuth, async (req, res) => {
  try {
    const {
      subjects,
      topics,
      examDate,
      dailyHours,
      level = "beginner"
    } = req.body;

    // Validate subjects
    if (
      !Array.isArray(subjects) ||
      subjects.length === 0 ||
      !subjects.every((item) => typeof item === "string" && item.trim())
    ) {
      return res.status(400).json({
        error: "Please provide at least one valid subject."
      });
    }

    // Validate topics
    if (
      !Array.isArray(topics) ||
      topics.length === 0 ||
      !topics.every((item) => typeof item === "string" && item.trim())
    ) {
      return res.status(400).json({
        error: "Please provide at least one valid topic."
      });
    }

    // Validate exam date from HTML date input
    // HTML input type="date" sends YYYY-MM-DD
    const formattedExamDate = examDate;

    if (!isValidDate(formattedExamDate)) {
      return res.status(400).json({
        error: "Please select a valid exam date."
      });
    }

    if (formattedExamDate < getTodayDate()) {
      return res.status(400).json({
        error: "Exam date cannot be in the past."
      });
    }

    // Validate daily study hours
    const hours = Number(dailyHours);

    if (!Number.isFinite(hours) || hours <= 0 || hours > 24) {
      return res.status(400).json({
        error: "Daily study hours must be between 1 and 24."
      });
    }

    const cleanSubjects = subjects.map((item) => item.trim());
    const cleanTopics = topics.map((item) => item.trim());

    const input = {
      subjects: cleanSubjects,
      topics: cleanTopics,
      examDate: formattedExamDate,
      dailyHours: hours,
      level
    };

    let result;
    let generationMode = "gemini";

    // Try Gemini first
    try {
      result = await askGeminiJSON(makePrompt(input));

      if (!result || !Array.isArray(result.tasks) || !result.tasks.length) {
        throw new Error("Gemini returned an invalid study plan.");
      }

      // Ensure task dates and required fields are valid
      result.tasks = result.tasks.map((task, index) => ({
        day: task.day || `Day ${index + 1}`,
        date: isValidDate(task.date) ? task.date : formattedExamDate,
        subject: task.subject || cleanSubjects[index % cleanSubjects.length],
        topic: task.topic || cleanTopics[index % cleanTopics.length],
        activity: task.activity || "Study and revise this topic",
        durationMinutes:
          Number(task.durationMinutes) > 0
            ? Number(task.durationMinutes)
            : 60,
        status: "pending"
      }));

      result.title = result.title || "Personalized Study Plan";
      result.aiSummary = result.aiSummary || "Your study plan is ready.";

    } catch (geminiError) {
      console.error("Gemini unavailable:", geminiError.message);

      // Automatically create a plan without Gemini
      result = makeFallbackPlan(input);
      generationMode = "fallback";
    }

    // Save the plan in MongoDB
    const plan = await Plan.create({
      user: req.user._id,
      title: result.title,
      examDate: formattedExamDate,
      dailyHours: hours,
      level,
      tasks: result.tasks,
      aiSummary: result.aiSummary
    });

    // Send webhook without interrupting plan creation
    try {
      await sendWebhook("study_plan.generated", {
        planId: plan._id,
        title: plan.title,
        examDate: plan.examDate
      });
    } catch (webhookError) {
      console.error("Webhook error:", webhookError.message);
    }

    return res.status(201).json({
      message: "Study plan created successfully.",
      plan,
      generationMode
    });

  } catch (error) {
    console.error("Plan generation error:", error);

    return res.status(500).json({
      error: error.message || "Could not generate study plan."
    });
  }
});

// Get logged-in user's study plans
router.get("/", requireAuth, async (req, res) => {
  try {
    const plans = await Plan.find({
      user: req.user._id
    }).sort({ createdAt: -1 }).limit(10);

    return res.json({ plans });

  } catch (error) {
    console.error("Fetch plans error:", error);

    return res.status(500).json({
      error: "Could not fetch study plans."
    });
  }
});


export default router;
