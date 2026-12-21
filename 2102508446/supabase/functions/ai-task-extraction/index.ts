// ai-task-extraction/index.ts
// Edge Function: Extract structured task details from natural language using Gemini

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
    return errorResponse("Unauthorized — valid JWT required", 401);
  }

  let body: { text?: string; timezone?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse("Invalid JSON body", 400);
  }

  const text = (body.text ?? "").trim();
  if (!text) {
    return errorResponse("Please enter a natural language task description", 400);
  }

  const now = new Date();
  const refDate = now.toISOString().split("T")[0]; // YYYY-MM-DD
  const weekday = now.toLocaleDateString("en-US", { weekday: "long" });
  const userTz = body.timezone ?? "Asia/Kolkata";

  const prompt = `You are a smart task extraction AI for a student productivity app.

Today's date: ${refDate} (${weekday}), timezone: ${userTz}

Extract structured task details from the following natural language description.
Resolve relative dates (e.g. "tomorrow", "next Monday", "in 3 days") using the reference date above.

If no deadline is mentioned, set "deadline" to null — do NOT invent one.
If no duration is specified, estimate based on task complexity.
Priority must be one of: Critical, High, Medium, Low.

Return ONLY valid JSON with these fields — no markdown, no extra text:
{
  "title": "Short task title (max 100 chars)",
  "description": "Detailed description",
  "subject": "Academic subject or domain",
  "deadline": "ISO 8601 date string (YYYY-MM-DD) or null",
  "estimated_duration": <minutes as integer>,
  "priority": "High"
}

User input: "${text}"`;

  try {
    const raw = await generateContent(prompt, { temperature: 0.1, maxOutputTokens: 512 });

    // Strip markdown code fences if present
    const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();

    let extracted: Record<string, unknown>;
    try {
      extracted = JSON.parse(cleaned);
    } catch {
      return errorResponse("AI returned an invalid JSON response. Please try again.", 500);
    }

    // Validate required fields
    if (!extracted.title || typeof extracted.title !== "string") {
      return errorResponse("AI could not extract a task title. Please be more specific.", 400);
    }

    // Normalize priority
    const validPriorities = ["Critical", "High", "Medium", "Low"];
    if (!validPriorities.includes(extracted.priority as string)) {
      extracted.priority = "Medium";
    }

    // Normalize duration
    const dur = parseInt(String(extracted.estimated_duration ?? "60"));
    extracted.estimated_duration = isNaN(dur) || dur <= 0 ? 60 : dur;

    return successResponse(extracted, "Task details extracted successfully");
  } catch (err) {
    if (err instanceof GeminiError) {
      return errorResponse(`AI service error: ${err.message}`, 503);
    }
    return errorResponse("Unexpected error during task extraction", 500);
  }
});
