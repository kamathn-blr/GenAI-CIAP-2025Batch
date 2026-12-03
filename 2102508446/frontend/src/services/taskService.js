// src/services/taskService.js
// Task CRUD — direct Supabase PostgREST queries (RLS enforced server-side)

import supabase from '../lib/supabase.js';

function calculateUrgency(deadline) {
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

function normalizeTask(row) {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title,
    description: row.description || '',
    subject: row.subject || 'General',
    priority: row.priority,
    status: row.status,
    deadline: row.deadline || null,
    estimated_duration: row.estimated_duration || 0,
    subtasks: row.subtasks || [],
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function getTasks({ filter = 'all', subject, priority, search, sort = 'deadline' } = {}) {
  let query = supabase.from('tasks').select('*, subtasks(*)');

  const now = new Date().toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);

  if (filter === 'today') {
    query = query.gte('deadline', todayStart.toISOString()).lt('deadline', todayEnd.toISOString());
  } else if (filter === 'upcoming') {
    query = query.gte('deadline', todayEnd.toISOString()).neq('status', 'Completed');
  } else if (filter === 'overdue') {
    query = query.lt('deadline', now).neq('status', 'Completed');
  } else if (filter === 'completed') {
    query = query.eq('status', 'Completed');
  }

  if (subject) query = query.eq('subject', subject);
  if (priority) query = query.eq('priority', priority);
  if (search) query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%`);

  if (sort === 'created') {
    query = query.order('created_at', { ascending: false });
  } else if (sort === 'priority') {
    query = query.order('priority', { ascending: true }); // alphabetical fallback
  } else {
    query = query.order('deadline', { ascending: true, nullsFirst: false });
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(normalizeTask);
}

export async function createTask(taskData) {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const { subtasks: subtasksData, ...rest } = taskData;

  const { data: task, error } = await supabase
    .from('tasks')
    .insert({ ...rest, user_id: user.id })
    .select()
    .single();

  if (error) throw error;

  // Insert subtasks if provided
  if (subtasksData && subtasksData.length > 0) {
    const subtaskRows = subtasksData
      .filter((s) => (typeof s === 'string' ? s.trim() : s?.title?.trim()))
      .map((s, idx) => ({
        task_id: task.id,
        title: typeof s === 'string' ? s.trim() : s.title.trim(),
        is_completed: typeof s === 'object' ? Boolean(s.is_completed) : false,
        order_index: idx,
      }));

    if (subtaskRows.length > 0) {
      await supabase.from('subtasks').insert(subtaskRows);
    }
  }

  // Refetch with subtasks
  const { data: full } = await supabase
    .from('tasks')
    .select('*, subtasks(*)')
    .eq('id', task.id)
    .single();

  window.dispatchEvent(new CustomEvent('task-created'));
  return normalizeTask(full || task);
}

export async function updateTask(taskId, updates) {
  const { subtasks: _, ...rest } = updates;
  const { data, error } = await supabase
    .from('tasks')
    .update(rest)
    .eq('id', taskId)
    .select('*, subtasks(*)')
    .single();

  if (error) throw error;
  return normalizeTask(data);
}

export async function deleteTask(taskId) {
  const { error } = await supabase.from('tasks').delete().eq('id', taskId);
  if (error) throw error;
}

export async function updateTaskStatus(taskId, currentStatus) {
  const newStatus = currentStatus === 'Completed' ? 'Pending' : 'Completed';
  const { data, error } = await supabase
    .from('tasks')
    .update({ status: newStatus })
    .eq('id', taskId)
    .select('*, subtasks(*)')
    .single();

  if (error) throw error;
  return normalizeTask(data);
}

export async function addSubtask(taskId, title) {
  const { data: existing } = await supabase
    .from('subtasks')
    .select('id')
    .eq('task_id', taskId);

  const { data, error } = await supabase
    .from('subtasks')
    .insert({ task_id: taskId, title: title.trim(), is_completed: false, order_index: (existing || []).length })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function toggleSubtask(subtaskId) {
  const { data: existing } = await supabase
    .from('subtasks')
    .select('is_completed')
    .eq('id', subtaskId)
    .single();

  if (!existing) throw new Error('Subtask not found');

  const { data, error } = await supabase
    .from('subtasks')
    .update({ is_completed: !existing.is_completed })
    .eq('id', subtaskId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteSubtask(subtaskId) {
  const { error } = await supabase.from('subtasks').delete().eq('id', subtaskId);
  if (error) throw error;
}
