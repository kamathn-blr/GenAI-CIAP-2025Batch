// ai-assignment-breakdown/index.ts
// Edge Function: Break down an assignment into actionable subtasks using Gemini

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

  let body: { assignment_id?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const assignmentId = body.assignment_id;
  if (!assignmentId) {
    return errorResponse("assignment_id is required", 400);
  }

  // Fetch the assignment (RLS ensures user owns it)
  const { data: assignment, error } = await client
    .from("assignments")
    .select("*")
    .eq("id", assignmentId)
    .eq("user_id", userId)
    .single();

  if (error || !assignment) {
    return errorResponse("Assignment not found", 404);
  }

  const prompt = `You are an academic AI assistant helping a student break down an assignment into actionable subtasks.

Assignment: "${assignment.title}"
Subject: ${assignment.subject}
Description: ${assignment.description || "No description provided"}
Difficulty: ${assignment.difficulty}
Deadline: ${assignment.submission_deadline ? new Date(assignment.submission_deadline).toLocaleDateString() : "Not specified"}

Break this assignment into 5-8 clear, specific, actionable subtasks that a student can complete step by step.

Return ONLY a valid JSON array of strings — no markdown, no extra text:
["Step 1: ...", "Step 2: ...", ...]`;

  try {
    const raw = await generateContent(prompt, { temperature: 0.3, maxOutputTokens: 1024 });
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();

    let subtasks: string[];
    try {
      subtasks = JSON.parse(cleaned);
      if (!Array.isArray(subtasks)) throw new Error("Not an array");
    } catch {
      return errorResponse("AI returned invalid subtask format. Please try again.", 500);
    }

    subtasks = subtasks
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .slice(0, 10);

    if (!subtasks.length) {
      return errorResponse("AI did not generate valid subtasks.", 500);
    }

    return successResponse({
      assignment_id: assignment.id,
      title: assignment.title,
      subtasks,
    });
  } catch (err) {
    if (err instanceof GeminiError) {
      // Deterministic fallback
      const fallback = [
        `Step 1: Review "${assignment.title}" requirements and rubric carefully`,
        "Step 2: Gather all reference materials and resources needed",
        "Step 3: Create an outline or initial plan of attack",
        "Step 4: Complete the first draft of the core work",
        "Step 5: Review and test/verify your work against the criteria",
        "Step 6: Polish and prepare the final submission",
      ];
      return successResponse({
        assignment_id: assignment.id,
        title: assignment.title,
        subtasks: fallback,
        note: `AI unavailable: ${err.message}`,
      });
    }
    return errorResponse("Unexpected error during assignment breakdown", 500);
  }
});
