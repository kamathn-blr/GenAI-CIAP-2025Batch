import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Clock,
  BookOpen,
  CheckSquare,
  Sparkles,
  X
} from 'lucide-react';
import supabase from '../lib/supabase.js';
import toast from 'react-hot-toast';

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDayEvents, setSelectedDayEvents] = useState(null);
  const [selectedDateStr, setSelectedDateStr] = useState('');

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth(); // 0-indexed

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const startOfMonth = new Date(year, month, 1).toISOString();
      const endOfMonth = new Date(year, month + 1, 0, 23, 59, 59).toISOString();

      const [tasksRes, assignmentsRes] = await Promise.all([
        supabase.from('tasks').select('id,title,subject,deadline,priority,status').eq('user_id', user.id).gte('deadline', startOfMonth).lte('deadline', endOfMonth),
        supabase.from('assignments').select('id,title,subject,submission_deadline,priority,status').eq('user_id', user.id).gte('submission_deadline', startOfMonth).lte('submission_deadline', endOfMonth),
      ]);

      const taskEvents = (tasksRes.data || []).map(t => ({ id: t.id, type: 'task', title: t.title, subject: t.subject || 'General', deadline: t.deadline, priority: t.priority, status: t.status }));
      const assignmentEvents = (assignmentsRes.data || []).map(a => ({ id: a.id, type: 'assignment', title: a.title, subject: a.subject, deadline: a.submission_deadline, priority: a.priority, status: a.status }));
      setEvents([...taskEvents, ...assignmentEvents]);
    } catch (err) {
      toast.error('Failed to load calendar deadlines');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [year, month]);

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
    setSelectedDayEvents(null);
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
    setSelectedDayEvents(null);
  };

  // Generate calendar days for current month
  const firstDayIndex = new Date(year, month, 1).getDay(); // 0 (Sun) - 6 (Sat)
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const daysArray = [];
  for (let i = 0; i < firstDayIndex; i++) {
    daysArray.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    daysArray.push(day);
  }

  const getEventsForDay = (day) => {
    if (!day) return [];
    const formatted = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return events.filter(e => e.date === formatted);
  };

  const handleDayClick = (day) => {
    if (!day) return;
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayEvents = getEventsForDay(day);
    setSelectedDateStr(dateStr);
    setSelectedDayEvents(dayEvents);
  };

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Interactive Deadline Calendar
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Visual month-by-month agenda displaying assignments, tasks, and scheduled study sessions.
          </p>
        </div>

        {/* Month Navigation */}
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 shadow-sm p-1">
            <button
              onClick={handlePrevMonth}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="px-3 text-xs font-bold text-slate-900 dark:text-slate-100 min-w-[120px] text-center">
              {monthNames[month]} {year}
            </span>
            <button
              onClick={handleNextMonth}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            onClick={() => setCurrentDate(new Date())}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Today
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Calendar Grid (3 Cols) */}
        <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {/* Weekday headers */}
          <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-bold text-slate-400 uppercase tracking-wider">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Days */}
          <div className="grid grid-cols-7 gap-2">
            {daysArray.map((day, idx) => {
              const dayEvents = getEventsForDay(day);
              const isToday =
                day &&
                day === new Date().getDate() &&
                month === new Date().getMonth() &&
                year === new Date().getFullYear();

              return (
                <div
                  key={idx}
                  onClick={() => day && handleDayClick(day)}
                  className={`min-h-[90px] rounded-xl border p-2 flex flex-col justify-between transition-all ${
                    !day
                      ? 'border-transparent bg-transparent'
                      : isToday
                      ? 'border-indigo-500 bg-indigo-50/20 dark:bg-indigo-950/20 cursor-pointer shadow-sm'
                      : 'border-slate-100 bg-slate-50/50 hover:border-slate-300 hover:bg-white dark:border-slate-800/80 dark:bg-slate-800/30 dark:hover:border-slate-700 dark:hover:bg-slate-800/80 cursor-pointer'
                  }`}
                >
                  {day && (
                    <>
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-bold ${
                            isToday
                              ? 'flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-white'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {day}
                        </span>
                        {dayEvents.length > 0 && (
                          <span className="text-[10px] font-semibold text-slate-400">
                            {dayEvents.length}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 space-y-1 overflow-hidden">
                        {dayEvents.slice(0, 2).map((ev) => (
                          <div
                            key={ev.id}
                            className="truncate rounded px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-xs"
                            style={{ backgroundColor: ev.color }}
                            title={ev.title}
                          >
                            {ev.title}
                          </div>
                        ))}
                        {dayEvents.length > 2 && (
                          <div className="text-[9px] font-medium text-slate-400 pl-1">
                            +{dayEvents.length - 2} more
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Day Inspector Panel */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedDateStr ? `Events for ${selectedDateStr}` : 'Select a Date'}
            </h3>
            {selectedDayEvents && (
              <button
                onClick={() => setSelectedDayEvents(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto space-y-3">
            {!selectedDayEvents ? (
              <div className="flex flex-col items-center justify-center h-48 text-center text-xs text-slate-400">
                <CalendarIcon className="h-8 w-8 mb-2 opacity-50 text-indigo-500" />
                <p>Click on any calendar day to inspect its full list of scheduled tasks and deadlines.</p>
              </div>
            ) : selectedDayEvents.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No deadlines scheduled on this date.
              </div>
            ) : (
              selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className="rounded px-1.5 py-0.5 text-[9px] font-bold text-white uppercase"
                      style={{ backgroundColor: ev.color }}
                    >
                      {ev.type.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {ev.time || 'All Day'}
                    </span>
                  </div>
                  <h4 className="font-semibold text-slate-800 dark:text-slate-200">{ev.title}</h4>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    Subject: {ev.subject} • Priority: {ev.priority}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
