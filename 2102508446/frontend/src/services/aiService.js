// src/services/aiService.js
// AI features — powered by the deployed Supabase Edge Function `gemini-chat`

import supabase from '../lib/supabase.js';

const MAX_PROMPT_LENGTH = 9500;

/**
 * Retrieve a valid user access token, refreshing the session if needed.
 */
async function getValidSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (!error && session?.access_token && session?.user) {
    return session;
  }

  const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession();
  if (!refreshError && refreshed?.session?.access_token && refreshed?.session?.user) {
    return refreshed.session;
  }

  throw new Error('Your session has expired. Please sign in again.');
}

/**
 * Invoke the deployed `gemini-chat` Edge Function with a prompt.
 * Automatically forwards the active user session JWT to satisfy withSupabase({ auth: "user" }).
 */
export async function callGemini(prompt) {
  const trimmedPrompt = (prompt || '').trim().slice(0, MAX_PROMPT_LENGTH);
  if (!trimmedPrompt) {
    throw new Error('Prompt cannot be empty.');
  }

  const session = await getValidSession();

  const invokeWithToken = async (accessToken) => {
    return supabase.functions.invoke('gemini-chat', {
      body: { prompt: trimmedPrompt },
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
  };

  let { data, error } = await invokeWithToken(session.access_token);

  // If token expired just before invocation, refresh once and retry
  if (error?.context?.status === 401) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed?.session?.access_token) {
      const retry = await invokeWithToken(refreshed.session.access_token);
      data = retry.data;
      error = retry.error;
    }
  }

  if (error) {
    let errorMsg = error.message || 'Failed to communicate with Aura assistant';
    if (error.context && typeof error.context.json === 'function') {
      try {
        const errJson = await error.context.json();
        if (errJson?.error) errorMsg = errJson.error;
      } catch (_) {}
    }
    throw new Error(errorMsg);
  }

  return data?.reply || '';
}

/**
 * Normalize deadline strings from Gemini into HTML datetime-local compatible format (`YYYY-MM-DDTHH:MM`) or null.
 */
function normalizeExtractedDeadline(rawDeadline) {
  if (!rawDeadline || typeof rawDeadline !== 'string') return null;
  const trimmed = rawDeadline.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T23:59`;
  }

  const spaceFixed = trimmed.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(spaceFixed)) {
    return spaceFixed.slice(0, 16);
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
  }

  return null;
}

/**
 * Extract and parse a JSON object from Gemini's text reply.
 */
function parseGeminiJson(reply, fallbackErrorMsg) {
  const cleaned = (reply || '')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error(fallbackErrorMsg);
  }

  try {
    return { parsed: JSON.parse(jsonMatch[0]), rawJson: jsonMatch[0] };
  } catch {
    throw new Error('AI returned an invalid JSON response. Please try again.');
  }
}

/**
 * Send a message to the AI assistant using the deployed `gemini-chat` Edge Function.
 *
 * @param {string} message - Current student message/prompt
 * @param {Array<{role: string, content: string}>} history - Previous conversation messages
 * @returns {Promise<{reply: string}>}
 */
export async function sendChatMessage(message, history = []) {
  const session = await getValidSession();

  const trimmedMessage = message?.trim();
  if (!trimmedMessage) throw new Error('Message cannot be empty.');

  // Format prompt with context and previous conversation history
  let prompt = trimmedMessage;
  if (history && history.length > 0) {
    const formattedHistory = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Student' : 'Aura'}: ${m.content}`)
      .join('\n');
    prompt = `You are Aura, an intelligent AI productivity assistant for DeadlineAI — a student task and assignment manager.
Help the student manage their deadlines, plan their studies, prioritize tasks, and stay productive.

Recent conversation:
${formattedHistory}

Student: ${trimmedMessage}
Aura:`;
  }

  // Persist student message to chat_messages database table
  try {
    await supabase.from('chat_messages').insert({
      user_id: session.user.id,
      role: 'user',
      content: trimmedMessage,
    });
  } catch (err) {
    console.warn('Could not persist user message:', err);
  }

  // Invoke the deployed gemini-chat Edge Function
  const reply = await callGemini(prompt);

  // Persist assistant reply to chat_messages database table
  try {
    await supabase.from('chat_messages').insert({
      user_id: session.user.id,
      role: 'assistant',
      content: reply,
    });
  } catch (err) {
    console.warn('Could not persist assistant message:', err);
  }

  return { reply };
}

/**
 * Extract structured task details from natural language via `gemini-chat`.
 * Returns: { title, description, subject, deadline, estimated_duration, priority }
 */
export async function extractTaskFromText(text, timezone = 'Asia/Kolkata') {
  const trimmed = text?.trim();
  if (!trimmed) throw new Error('Please enter a natural language task description.');

  const now = new Date();
  const refDate = now.toISOString().split('T')[0];
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });

  const prompt = `You are a smart task extraction AI for a student productivity app.
Today's date: ${refDate} (${weekday}), timezone: ${timezone}

Extract structured task details from the following natural language description.
Resolve relative dates (e.g. "tomorrow", "next Monday", "in 3 days", "30 November") using the reference date above.

If no deadline is mentioned, set "deadline" to null — do NOT invent one.
If a date is mentioned without a specific time, use "23:59" as the time (e.g. "${refDate}T23:59").
If no duration is specified, estimate based on task complexity (in minutes as an integer).
Priority must be one of: Critical, High, Medium, Low.

Return ONLY a raw valid JSON object without markdown code blocks, backticks, or extra text:
{
  "title": "Short task title (max 100 chars)",
  "description": "Detailed description",
  "subject": "Academic subject or domain",
  "deadline": "YYYY-MM-DDTHH:MM or null",
  "estimated_duration": 60,
  "priority": "High"
}

User input: ${JSON.stringify(trimmed)}`;

  const reply = await callGemini(prompt);
  const { parsed: extracted } = parseGeminiJson(
    reply,
    'AI could not parse structured task details. Please try rephrasing.'
  );

  return {
    title: (extracted.title || trimmed).toString().slice(0, 120),
    description: (extracted.description || '').toString(),
    subject: (extracted.subject || 'General').toString(),
    deadline: normalizeExtractedDeadline(extracted.deadline),
    estimated_duration: Math.max(5, Number(extracted.estimated_duration) || 60),
    priority: ['Critical', 'High', 'Medium', 'Low'].includes(extracted.priority) ? extracted.priority : 'Medium',
  };
}

/**
 * Generate an AI study plan based on user preferences via `gemini-chat`
 * and persist the plan + daily sessions to Supabase.
 * Returns the saved study plan with sessions.
 */
export async function generateStudyPlan({ available_hours, preferred_time, target_days, exam_dates }) {
  const session = await getValidSession();
  const user = session.user;

  const availableHours = Math.max(0.5, Math.min(16, Number(available_hours ?? 3)));
  const prefTime = preferred_time ?? 'Evening';
  const targetDays = target_days ?? 'Next 7 Days';
  const exams = exam_dates ?? '';

  // Fetch pending tasks and assignments for this user
  const [tasksRes, assignmentsRes] = await Promise.all([
    supabase
      .from('tasks')
      .select('title,subject,deadline,priority,estimated_duration,status')
      .eq('user_id', user.id)
      .neq('status', 'Completed')
      .limit(15),
    supabase
      .from('assignments')
      .select('title,subject,submission_deadline,priority,difficulty,status,completion_percentage')
      .eq('user_id', user.id)
      .neq('status', 'Completed')
      .limit(15),
  ]);

  const tasks = tasksRes.data ?? [];
  const assignments = assignmentsRes.data ?? [];

  const now = new Date();
  const refDate = now.toISOString().split('T')[0];

  const taskList = tasks
    .map(
      (t) =>
        `- Task: "${t.title}" | Subject: ${t.subject || 'General'} | Priority: ${t.priority} | Deadline: ${t.deadline ? t.deadline.split('T')[0] : 'None'}`
    )
    .join('\n');

  const assignmentList = assignments
    .map(
      (a) =>
        `- Assignment: "${a.title}" | Subject: ${a.subject} | Priority: ${a.priority} | Difficulty: ${a.difficulty} | Deadline: ${a.submission_deadline ? a.submission_deadline.split('T')[0] : 'None'}`
    )
    .join('\n');

  const prompt = `You are an AI study planner for a student productivity app.
Today: ${refDate}
Plan period: ${targetDays}
Available study hours per day: ${availableHours}
Preferred study time: ${prefTime}
${exams ? `Exam dates: ${exams}` : ''}

Student's pending tasks:
${taskList || 'None'}

Student's pending assignments:
${assignmentList || 'None'}

Generate a structured study schedule. Return ONLY raw valid JSON without markdown code blocks, backticks, or extra text:
{
  "plan_title": "AI Study Schedule",
  "summary": "Brief strategy overview",
  "daily_sessions": [
    {
      "day_of_week": "Monday",
      "date_str": "${refDate}",
      "start_time": "06:00 PM",
      "end_time": "08:00 PM",
      "subject": "Subject Name",
      "topic_or_activity": "Detailed study topic"
    }
  ]
}

Rules:
- Each session should be ${availableHours} hours or less.
- Prioritize subjects with nearest deadlines and highest difficulty.
- Do not schedule more than ${availableHours} hours total per day.
- Keep start/end times in "HH:MM AM/PM" format.
- Include date_str for each session starting from ${refDate}.`;

  const reply = await callGemini(prompt);
  const { parsed: planData, rawJson } = parseGeminiJson(
    reply,
    'AI returned an unexpected format for study plan. Please try again.'
  );

  if (!Array.isArray(planData.daily_sessions) || !planData.daily_sessions.length) {
    throw new Error('AI did not return valid study sessions. Please try again.');
  }

  // Insert into study_plans table
  const { data: plan, error: planError } = await supabase
    .from('study_plans')
    .insert({
      user_id: user.id,
      title: (planData.plan_title || 'AI Study Schedule').toString(),
      target_date_range: targetDays,
      study_hours_per_day: availableHours,
      preferred_time: prefTime,
      raw_ai_response: rawJson,
      is_active: true,
    })
    .select()
    .single();

  if (planError || !plan) {
    throw new Error(planError?.message || 'Failed to save study plan to database.');
  }

  // Insert into study_sessions table
  const sessions = planData.daily_sessions.map((s) => ({
    study_plan_id: plan.id,
    user_id: user.id,
    day_of_week: (s.day_of_week || 'Monday').toString(),
    date_str: s.date_str ?? null,
    start_time: (s.start_time || '06:00 PM').toString(),
    end_time: (s.end_time || '07:00 PM').toString(),
    subject: (s.subject || 'General Study').toString(),
    topic_or_activity: (s.topic_or_activity || '').toString(),
    is_completed: false,
  }));

  const { error: sessionsError } = await supabase.from('study_sessions').insert(sessions);
  if (sessionsError) {
    console.error('Failed to insert study sessions:', sessionsError);
  }

  const { data: fullPlan } = await supabase
    .from('study_plans')
    .select('*, sessions:study_sessions(*)')
    .eq('id', plan.id)
    .single();

  return fullPlan || { ...plan, sessions };
}

/**
 * Break an assignment into actionable subtasks via `gemini-chat`.
 * Returns: { assignment_id, title, subtasks: string[] }
 */
export async function breakdownAssignment(assignmentId) {
  await getValidSession();

  const { data: assignment, error: fetchErr } = await supabase
    .from('assignments')
    .select('*')
    .eq('id', assignmentId)
    .single();

  if (fetchErr || !assignment) throw new Error('Assignment not found');

  const prompt = `You are an academic productivity assistant. Break down the following student assignment into 3-6 actionable subtasks.
Assignment title: ${JSON.stringify(assignment.title)}
Subject: ${JSON.stringify(assignment.subject || 'General')}
Description: ${JSON.stringify(assignment.description || 'None')}
Difficulty: ${JSON.stringify(assignment.difficulty || 'Medium')}

Return ONLY a raw valid JSON object without markdown code blocks, backticks, or extra text:
{
  "subtasks": [
    "Subtask 1 action item",
    "Subtask 2 action item",
    "Subtask 3 action item"
  ]
}`;

  const reply = await callGemini(prompt);
  const { parsed } = parseGeminiJson(reply, 'AI could not generate subtasks.');

  const rawList = Array.isArray(parsed.subtasks) ? parsed.subtasks : [];
  const subtasks = rawList
    .map((item) => (typeof item === 'string' ? item : item?.title || item?.step || ''))
    .map((s) => s.trim())
    .filter(Boolean);

  if (!subtasks.length) {
    throw new Error('AI did not return any subtasks. Please try again.');
  }

  return {
    assignment_id: assignmentId,
    title: assignment.title,
    subtasks,
  };
}
