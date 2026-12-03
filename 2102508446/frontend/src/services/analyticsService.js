// src/services/analyticsService.js
// Analytics data computed from Supabase records

import supabase from '../lib/supabase.js';

export async function getAnalytics() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const [tasksRes, assignmentsRes, sessionsRes] = await Promise.all([
    supabase.from('tasks').select('*').eq('user_id', user.id),
    supabase.from('assignments').select('*').eq('user_id', user.id),
    supabase.from('study_sessions').select('*').eq('user_id', user.id),
  ]);

  const tasks = tasksRes.data || [];
  const assignments = assignmentsRes.data || [];
  const sessions = sessionsRes.data || [];
  const now = new Date();

  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;
  const overdueTasks = tasks.filter(
    (t) => t.deadline && new Date(t.deadline) < now && t.status !== 'Completed'
  ).length;
  const completionRate = tasks.length > 0 ? Math.round((completedTasks / tasks.length) * 100) : 0;

  // Subject distribution
  const subjectMap = {};
  tasks.forEach((t) => {
    const s = t.subject || 'General';
    subjectMap[s] = (subjectMap[s] || 0) + 1;
  });
  assignments.forEach((a) => {
    const s = a.subject || 'General';
    subjectMap[s] = (subjectMap[s] || 0) + 1;
  });
  const subjectDistribution = Object.entries(subjectMap).map(([subject, count]) => ({ subject, count }));

  // Priority distribution
  const priorityDist = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  tasks.forEach((t) => {
    if (t.status !== 'Completed') {
      priorityDist[t.priority] = (priorityDist[t.priority] || 0) + 1;
    }
  });

  // Weekly tasks completed
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const weeklyData = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(todayStart);
    day.setDate(day.getDate() - (6 - i));
    const nextDay = new Date(day);
    nextDay.setDate(nextDay.getDate() + 1);
    const completed = tasks.filter(
      (t) => t.status === 'Completed' && t.updated_at && new Date(t.updated_at) >= day && new Date(t.updated_at) < nextDay
    ).length;
    return {
      day: day.toLocaleDateString('en-US', { weekday: 'short' }),
      date: day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      completed,
    };
  });

  // Study sessions completed
  const completedSessions = sessions.filter((s) => s.is_completed).length;
  const totalStudyMinutes = sessions
    .filter((s) => s.is_completed)
    .reduce((acc, s) => {
      try {
        const [startH, startM] = s.start_time.replace(/[APM ]/gi, '').split(':').map(Number);
        const [endH, endM] = s.end_time.replace(/[APM ]/gi, '').split(':').map(Number);
        const startIsPM = s.start_time.toUpperCase().includes('PM');
        const endIsPM = s.end_time.toUpperCase().includes('PM');
        const startTotal = (startH % 12 + (startIsPM ? 12 : 0)) * 60 + (startM || 0);
        const endTotal = (endH % 12 + (endIsPM ? 12 : 0)) * 60 + (endM || 0);
        return acc + Math.max(0, endTotal - startTotal);
      } catch {
        return acc;
      }
    }, 0);

  return {
    overview: {
      total_tasks: tasks.length,
      completed_tasks: completedTasks,
      pending_tasks: pendingTasks,
      overdue_tasks: overdueTasks,
      completion_rate: completionRate,
      total_assignments: assignments.length,
      completed_assignments: assignments.filter((a) => a.status === 'Completed').length,
      study_sessions_completed: completedSessions,
      total_study_hours: Math.round(totalStudyMinutes / 60 * 10) / 10,
    },
    weekly_productivity: weeklyData,
    priority_distribution: Object.entries(priorityDist).map(([name, value]) => ({ name, value })),
    subject_distribution: subjectDistribution,
    assignments_by_status: {
      pending: assignments.filter((a) => a.status === 'Pending').length,
      in_progress: assignments.filter((a) => a.status === 'In Progress').length,
      completed: assignments.filter((a) => a.status === 'Completed').length,
    },
  };
}
