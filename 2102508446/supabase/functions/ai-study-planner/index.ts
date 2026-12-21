// ai-study-planner/index.ts
// Edge Function: Generate a personalized AI study plan using Gemini

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import {
  getAuthenticatedUser,
  successResponse,
  errorResponse,
  corsHeaders,
} from "../_shared/auth.ts";
import { generateContent, GeminiError } from "../_shared/gemini.ts";

serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders() });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  const auth = await getAuthenticatedUser(req);
  if (!auth) {
    return errorResponse("Unauthorized", 401);
  }

  const { userId, client } = auth;

  let body: {
    available_hours?: number;
    preferred_time?: string;
    target_days?: string;
    exam_dates?: string;
  };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const availableHours = Math.max(0.5, Math.min(16, Number(body.available_hours ?? 3)));
  const preferredTime = body.preferred_time ?? "Evening";
  const targetDays = body.target_days ?? "Next 7 Days";
  const examDates = body.exam_dates ?? "";

  // Fetch pending tasks and assignments
  const [tasksRes, assignmentsRes] = await Promise.all([
    client.from("tasks").select("title,subject,deadline,priority,estimated_duration,status").eq("user_id", userId).neq("status", "Completed"),
    client.from("assignments").select("title,subject,submission_deadline,priority,difficulty,status,completion_percentage").eq("user_id", userId).neq("status", "Completed"),
  ]);

  const tasks = tasksRes.data ?? [];
  const assignments = assignmentsRes.data ?? [];

  const now = new Date();
  const refDate = now.toISOString().split("T")[0];

  const taskList = tasks.map((t: { title: string; subject?: string; deadline?: string; priority: string }) =>
    `- Task: "${t.title}" | Subject: ${t.subject ?? "General"} | Priority: ${t.priority} | Deadline: ${t.deadline ? t.deadline.split("T")[0] : "None"}`
  ).join("\n");

  const assignmentList = assignments.map((a: { title: string; subject: string; submission_deadline?: string; priority: string; difficulty: string; completion_percentage: number }) =>
    `- Assignment: "${a.title}" | Subject: ${a.subject} | Priority: ${a.priority} | Difficulty: ${a.difficulty} | Deadline: ${a.submission_deadline ? a.submission_deadline.split("T")[0] : "None"} | Progress: ${a.completion_percentage}%`
  ).join("\n");

  const prompt = `You are an AI study planner for a student productivity app.

Today: ${refDate}
Plan period: ${targetDays}
Available study hours per day: ${availableHours}
Preferred study time: ${preferredTime}
${examDates ? `Exam dates: ${examDates}` : ""}

Student's pending tasks:
${taskList || "None"}

Student's pending assignments:
${assignmentList || "None"}

Generate a structured weekly study schedule. Return ONLY valid JSON — no markdown, no extra text:
{
  "plan_title": "...",
  "summary": "Brief overview of the schedule strategy",
  "daily_sessions": [
    {
      "day_of_week": "Monday",
      "date_str": "${refDate}",
      "start_time": "06:00 PM",
      "end_time": "08:00 PM",
      "subject": "Mathematics",
      "topic_or_activity": "Practice integration problems from Chapter 5"
    }
  ]
}

Rules:
- Each session should be ${availableHours} hours or less.
- Prioritize subjects with nearest deadlines and highest difficulty.
- Do not schedule more than ${availableHours} hours total per day.
- Keep start/end times in "HH:MM AM/PM" format.
- Distribute across all 7 days or fewer if appropriate.
- Include date_str for each session starting from ${refDate}.`;

  try {
    const raw = await generateContent(prompt, { temperature: 0.3, maxOutputTokens: 2048 });
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();

    let planData: {
      plan_title?: string;
      summary?: string;
      daily_sessions?: {
        day_of_week: string;
        date_str?: string;
        start_time: string;
        end_time: string;
        subject: string;
        topic_or_activity?: string;
      }[];
    };

    try {
      planData = JSON.parse(cleaned);
    } catch {
      return errorResponse("AI returned invalid JSON. Please try again.", 500);
    }

    if (!Array.isArray(planData.daily_sessions) || !planData.daily_sessions.length) {
      return errorResponse("AI did not return valid study sessions.", 500);
    }

    // Save study plan + sessions to database
    const { data: plan, error: planError } = await client
      .from("study_plans")
      .insert({
        user_id: userId,
        title: planData.plan_title ?? "AI Study Schedule",
        target_date_range: targetDays,
        study_hours_per_day: availableHours,
        preferred_time: preferredTime,
        raw_ai_response: cleaned,
        is_active: true,
      })
      .select()
      .single();

    if (planError || !plan) {
      return errorResponse("Failed to save study plan to database.", 500);
    }

    const sessions = planData.daily_sessions.map((s) => ({
      study_plan_id: plan.id,
      user_id: userId,
      day_of_week: s.day_of_week,
      date_str: s.date_str ?? null,
      start_time: s.start_time,
      end_time: s.end_time,
      subject: s.subject,
      topic_or_activity: s.topic_or_activity ?? "",
      is_completed: false,
    }));

    const { error: sessionsError } = await client.from("study_sessions").insert(sessions);
    if (sessionsError) {
      // Plan saved but sessions failed — still return plan
      console.error("Failed to insert study sessions:", sessionsError);
    }

    // Return full plan with sessions
    const { data: fullPlan } = await client
      .from("study_plans")
      .select("*, sessions:study_sessions(*)")
      .eq("id", plan.id)
      .single();

    return successResponse(fullPlan, "Study plan generated and saved successfully");
  } catch (err) {
    if (err instanceof GeminiError) {
      return errorResponse(`AI service error: ${err.message}`, 503);
    }
    return errorResponse("Unexpected error generating study plan", 500);
  }
});
