// src/services/dashboardService.js
// Dashboard statistics computed client-side from Supabase data

import supabase from '../lib/supabase.js';
import { calculateUrgency } from './assignmentService.js';

export async function getDashboardStats() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not authenticated');

  const [tasksRes, assignmentsRes] = await Promise.all([
    supabase.from('tasks').select('*, subtasks(*)').eq('user_id', user.id),
    supabase.from('assignments').select('*, subtasks(*)').eq('user_id', user.id),
  ]);

  if (tasksRes.error) throw tasksRes.error;
  if (assignmentsRes.error) throw assignmentsRes.error;

  const tasks = tasksRes.data || [];
  const assignments = assignmentsRes.data || [];
  const now = new Date();

  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(todayStart);
  todayEnd.setDate(todayEnd.getDate() + 1);
  const sevenDaysLater = new Date(now.getTime() + 7 * 86400000);

  // Task stats
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'Completed').length;
  const pendingTasks = tasks.filter((t) => t.status !== 'Completed').length;
  const overdueTasks = tasks.filter(
    (t) => t.deadline && new Date(t.deadline) < now && t.status !== 'Completed'
  ).length;

  // Assignment stats
  const upcomingAssignments = assignments.filter(
    (a) => a.status !== 'Completed' && a.submission_deadline && new Date(a.submission_deadline) <= sevenDaysLater
  );
  const overdueAssignments = assignments.filter(
    (a) => a.status !== 'Completed' && a.submission_deadline && new Date(a.submission_deadline) < now
  );

  // Today's tasks
  const todayTasks = tasks.filter((t) => {
    if (t.status === 'In Progress') return true;
    if (!t.deadline) return false;
    const dl = new Date(t.deadline);
    return dl >= todayStart && dl < todayEnd;
  }).map((t) => ({
    ...t,
    subtasks: t.subtasks || [],
  }));

  // Upcoming deadlines (combined, next 6)
  const upcomingDeadlines = [
    ...tasks
      .filter((t) => t.status !== 'Completed' && t.deadline && new Date(t.deadline) >= now)
      .map((t) => ({
        id: t.id,
        type: 'task',
        title: t.title,
        subject: t.subject || 'General',
        deadline: t.deadline,
        priority: t.priority,
        status: t.status,
      })),
    ...assignments
      .filter((a) => a.status !== 'Completed' && a.submission_deadline && new Date(a.submission_deadline) >= now)
      .map((a) => ({
        id: a.id,
        type: 'assignment',
        title: a.title,
        subject: a.subject,
        deadline: a.submission_deadline,
        priority: a.priority,
        status: a.status,
        urgency: calculateUrgency(a.submission_deadline),
      })),
  ]
    .sort((a, b) => new Date(a.deadline) - new Date(b.deadline))
    .slice(0, 6);

  // Priority distribution
  const priorityDist = { Critical: 0, High: 0, Medium: 0, Low: 0 };
  tasks.forEach((t) => {
    if (t.status !== 'Completed') {
      priorityDist[t.priority] = (priorityDist[t.priority] || 0) + 1;
    }
  });

  // Weekly productivity (last 7 days)
  const weeklyProductivity = Array.from({ length: 7 }, (_, i) => {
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

  // Daily suggestion
  let dailySuggestion = 'Stay focused! Tackle your highest priority assignments first and take a 10-minute break after every 50 minutes of deep study.';
  if (overdueTasks + overdueAssignments.length > 0) {
    dailySuggestion = `You have ${overdueTasks + overdueAssignments.length} overdue items. Consider clearing those first before starting new study modules.`;
  } else if (upcomingAssignments.length > 0) {
    dailySuggestion = `You have ${upcomingAssignments.length} assignment(s) due within the next 7 days. Plan 1-2 hours today to make steady progress.`;
  }

  return {
    stats: {
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      pending_tasks: pendingTasks,
      overdue_tasks: overdueTasks,
      total_assignments: assignments.length,
      upcoming_assignments_count: upcomingAssignments.length,
      overdue_assignments_count: overdueAssignments.length,
      completion_rate: totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100 * 10) / 10 : 0,
    },
    today_tasks: todayTasks,
    upcoming_deadlines: upcomingDeadlines,
    recently_added_assignments: [...assignments].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 5),
    priority_distribution: Object.entries(priorityDist).map(([name, value]) => ({ name, value })),
    weekly_productivity: weeklyProductivity,
    daily_suggestion: dailySuggestion,
  };
}
