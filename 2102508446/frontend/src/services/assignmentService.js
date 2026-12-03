// src/services/assignmentService.js
// Assignment CRUD — direct Supabase PostgREST queries (RLS enforced server-side)

import supabase from '../lib/supabase.js';

export function calculateUrgency(deadline) {
  if (!deadline) return 'normal';
  const now = new Date();
  const dl = new Date(deadline);
  const diffMs = dl - now;
  if (diffMs < 0) return 'overdue';
  const days = diffMs / 86400000;
  if (days <= 1) return 'today';
  if (days <= 3) return 'within_3_days';
  if (days <= 7) return 'within_7_days';
  return 'future';
}

function normalizeAssignment(row) {
  const subtasks = row.subtasks || [];
  let pct = row.completion_percentage ?? 0;
  if (subtasks.length > 0) {
    const done = subtasks.filter((s) => s.is_completed).length;
    pct = Math.round((done / subtasks.length) * 100);
  }

  let status = row.status;
  if (pct === 100) status = 'Completed';
  else if (pct > 0 && status === 'Pending') status = 'In Progress';

  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    subject: row.subject,
    description: row.description || '',
    submission_deadline: row.submission_deadline,
    difficulty: row.difficulty,
    priority: row.priority,
    status,
    completion_percentage: pct,
    subtasks,
    urgency: calculateUrgency(row.submission_deadline),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getAssignments({ urgency, status, subject, search, sort = 'deadline' } = {}) {
  let query = supabase.from('assignments').select('*, subtasks(*)');

  const now = new Date().toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  if (urgency === 'overdue') query = query.lt('submission_deadline', now).neq('status', 'Completed');
  else if (urgency === 'today') query = query.gte('submission_deadline', now).lt('submission_deadline', todayEnd.toISOString());
  else if (urgency === 'within_3_days') query = query.gte('submission_deadline', now).lte('submission_deadline', new Date(Date.now() + 3 * 86400000).toISOString());
  else if (urgency === 'within_7_days') query = query.gte('submission_deadline', now).lte('submission_deadline', new Date(Date.now() + 7 * 86400000).toISOString());

  if (status) query = query.eq('status', status);
  if (subject) query = query.eq('subject', subject);
  if (search) query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);

  if (sort === 'created') query = query.order('created_at', { ascending: false });
  else query = query.order('submission_deadline', { ascending: true });

  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(normalizeAssignment);
}

export async function createAssignment(assignmentData) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { subtasks: subtasksData, ...rest } = assignmentData;

  const { data: assignment, error } = await supabase
    .from('assignments')
    .insert({ ...rest, user_id: user.id })
    .select()
    .single();

  if (error) throw error;

  if (subtasksData && subtasksData.length > 0) {
    const rows = subtasksData
      .filter((s) => (typeof s === 'string' ? s.trim() : s?.title?.trim()))
      .map((s, idx) => ({
        assignment_id: assignment.id,
        title: typeof s === 'string' ? s.trim() : s.title.trim(),
        is_completed: typeof s === 'object' ? Boolean(s.is_completed) : false,
        order_index: idx,
      }));
    if (rows.length > 0) {
      await supabase.from('subtasks').insert(rows);
    }
  }

  const { data: full } = await supabase
    .from('assignments')
    .select('*, subtasks(*)')
    .eq('id', assignment.id)
    .single();

  return normalizeAssignment(full || assignment);
}

export async function updateAssignment(assignmentId, updates) {
  const { subtasks: _, ...rest } = updates;
  const { data, error } = await supabase
    .from('assignments')
    .update(rest)
    .eq('id', assignmentId)
    .select('*, subtasks(*)')
    .single();

  if (error) throw error;
  return normalizeAssignment(data);
}

export async function deleteAssignment(assignmentId) {
  const { error } = await supabase.from('assignments').delete().eq('id', assignmentId);
  if (error) throw error;
}

export async function updateProgress(assignmentId, pct) {
  const p = Math.max(0, Math.min(100, pct));
  const status = p === 100 ? 'Completed' : p > 0 ? 'In Progress' : 'Pending';
  const { data, error } = await supabase
    .from('assignments')
    .update({ completion_percentage: p, status })
    .eq('id', assignmentId)
    .select('*, subtasks(*)')
    .single();

  if (error) throw error;
  return normalizeAssignment(data);
}

export async function addAssignmentSubtask(assignmentId, title) {
  const { data: existing } = await supabase.from('subtasks').select('id').eq('assignment_id', assignmentId);
  const { data, error } = await supabase
    .from('subtasks')
    .insert({ assignment_id: assignmentId, title: title.trim(), is_completed: false, order_index: (existing || []).length })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function toggleAssignmentSubtask(subtaskId, assignmentId) {
  const { data: existing } = await supabase
    .from('subtasks')
    .select('is_completed')
    .eq('id', subtaskId)
    .single();

  const { data, error } = await supabase
    .from('subtasks')
    .update({ is_completed: !existing.is_completed })
    .eq('id', subtaskId)
    .select()
    .single();

  if (error) throw error;

  // Recalculate assignment progress
  const { data: allSubtasks } = await supabase
    .from('subtasks')
    .select('is_completed')
    .eq('assignment_id', assignmentId);

  if (allSubtasks && allSubtasks.length > 0) {
    const done = allSubtasks.filter((s) => s.is_completed).length;
    const pct = Math.round((done / allSubtasks.length) * 100);
    const status = pct === 100 ? 'Completed' : pct > 0 ? 'In Progress' : 'Pending';
    await supabase
      .from('assignments')
      .update({ completion_percentage: pct, status })
      .eq('id', assignmentId);
  }

  return data;
}
