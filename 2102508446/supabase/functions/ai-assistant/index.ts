// ai-assistant/index.ts
// Edge Function: Aura AI assistant grounded in user's real database records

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

  let body: { message?: string; history?: { role: string; content: string }[] };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const userMessage = (body.message ?? "").trim();
  if (!userMessage) {
    return errorResponse("Message cannot be empty", 400);
  }

  // Fetch user's real data for grounding (RLS enforced by user JWT)
  const [tasksRes, assignmentsRes, settingsRes] = await Promise.all([
    client.from("tasks").select("*").eq("user_id", userId),
    client.from("assignments").select("*").eq("user_id", userId),
    client.from("user_settings").select("timezone").eq("user_id", userId).single(),
  ]);

  const tasks = tasksRes.data ?? [];
  const assignments = assignmentsRes.data ?? [];
  const userTz = settingsRes.data?.timezone ?? "Asia/Kolkata";

  const now = new Date();
  const nowStr = now.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });

  const completedTasks = tasks.filter((t: { status: string }) => t.status === "Completed").length;
  const pendingTasks = tasks.filter((t: { status: string }) => t.status !== "Completed").length;
  const overdueTasks = tasks.filter((t: { status: string; deadline?: string }) =>
    t.deadline && new Date(t.deadline) < now && t.status !== "Completed"
  ).length;
  const overdueAssignments = assignments.filter((a: { status: string; submission_deadline?: string }) =>
    a.submission_deadline && new Date(a.submission_deadline) < now && a.status !== "Completed"
  ).length;

  const pendingTaskList = tasks
    .filter((t: { status: string; title: string; subject?: string; deadline?: string; priority: string }) => t.status !== "Completed")
    .slice(0, 10)
    .map((t: { title: string; subject?: string; deadline?: string; priority: string }) =>
      `- ${t.title} [Subject: ${t.subject ?? "General"}, Priority: ${t.priority}, Deadline: ${t.deadline ? new Date(t.deadline).toLocaleDateString() : "None"}]`
    )
    .join("\n");

  const pendingAssignmentList = assignments
    .filter((a: { status: string }) => a.status !== "Completed")
    .slice(0, 10)
    .map((a: { title: string; subject: string; submission_deadline?: string; priority: string; completion_percentage: number }) =>
      `- ${a.title} [Subject: ${a.subject}, Priority: ${a.priority}, Deadline: ${a.submission_deadline ? new Date(a.submission_deadline).toLocaleDateString() : "Unknown"}, Progress: ${a.completion_percentage}%]`
    )
    .join("\n");

  const systemInstruction = `You are Aura, an AI productivity assistant for DeadlineAI — a student productivity platform.

Today: ${nowStr} (${userTz})

--- Student's REAL Database Summary ---
Total Tasks: ${tasks.length} | Completed: ${completedTasks} | Pending: ${pendingTasks} | Overdue: ${overdueTasks}
Total Assignments: ${assignments.length} | Overdue Assignments: ${overdueAssignments}

Pending Tasks:
${pendingTaskList || "None"}

Pending Assignments:
${pendingAssignmentList || "None"}
--- End of Database Data ---

RULES:
- Base ALL answers ONLY on the actual database data above.
- Do NOT invent tasks, deadlines, or statistics.
- Clearly label AI suggestions vs database facts.
- Do NOT execute SQL or modify data.
- Never reveal another user's data.
- Keep responses concise, helpful, and actionable.
- Use markdown formatting for clarity.`;

  // Build conversation for Gemini
  const history = (body.history ?? [])
    .slice(-10) // last 10 messages for context
    .map((m: { role: string; content: string }) => `${m.role === "user" ? "Student" : "Aura"}: ${m.content}`)
    .join("\n\n");

  const fullPrompt = history
    ? `${history}\n\nStudent: ${userMessage}`
    : userMessage;

  try {
    const reply = await generateContent(fullPrompt, {
      systemInstruction,
      temperature: 0.4,
      maxOutputTokens: 1024,
    });

    // Save both messages to DB using user client (RLS enforced)
    await client.from("chat_messages").insert([
      { user_id: userId, role: "user", content: userMessage },
      { user_id: userId, role: "assistant", content: reply },
    ]);

    return successResponse({ reply });
  } catch (err) {
    // On AI failure, return factual database summary
    const fallback = [
      "**Your Productivity Summary** *(AI unavailable — showing database facts)*",
      "",
      `- **Total Tasks**: ${tasks.length}`,
      `- **Completed Tasks**: ${completedTasks}`,
      `- **Pending Tasks**: ${pendingTasks}`,
      `- **Overdue Tasks**: ${overdueTasks}`,
      `- **Assignments**: ${assignments.length}`,
      `- **Overdue Assignments**: ${overdueAssignments}`,
      "",
      err instanceof GeminiError ? `*AI Error: ${err.message}*` : "*AI temporarily unavailable.*",
    ].join("\n");

    // Still save messages so history is preserved
    await client.from("chat_messages").insert([
      { user_id: userId, role: "user", content: userMessage },
      { user_id: userId, role: "assistant", content: fallback },
    ]);

    return successResponse({ reply: fallback });
  }
});
