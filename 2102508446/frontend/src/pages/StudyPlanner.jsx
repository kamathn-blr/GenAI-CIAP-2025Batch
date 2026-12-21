import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  Calendar,
  Clock,
  BookOpen,
  CheckCircle2,
  Trash2,
  Loader2,
  RefreshCw,
  Plus,
  AlertCircle
} from 'lucide-react';
import { getStudyPlans, deleteStudyPlan, toggleStudySession } from '../services/studyPlanService.js';
import { generateStudyPlan } from '../services/aiService.js';
import toast from 'react-hot-toast';

export default function StudyPlanner() {
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);

  // Planner Generation Inputs
  const [availableHours, setAvailableHours] = useState(3.0);
  const [preferredTime, setPreferredTime] = useState('Evening');
  const [targetDays, setTargetDays] = useState('Next 7 Days');
  const [examDates, setExamDates] = useState('');

  const fetchPlans = async () => {
    setLoading(true);
    try {
      const data = await getStudyPlans();
      setPlans(data);
    } catch (err) {
      toast.error('Failed to load study plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPlans(); }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setGenerating(true);
    try {
      await generateStudyPlan({
        available_hours: Number(availableHours),
        preferred_time: preferredTime,
        target_days: targetDays,
        exam_dates: examDates.trim() || undefined,
      });
      toast.success('AI Study Schedule generated and saved!');
      fetchPlans();
    } catch (err) {
      toast.error(err.message || 'Failed to generate study plan');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleSession = async (sessionId) => {
    try {
      await toggleStudySession(sessionId);
      fetchPlans();
    } catch (err) {
      toast.error('Failed to toggle session');
    }
  };

  const handleDeletePlan = async (planId) => {
    if (!window.confirm('Delete this study plan?')) return;
    try {
      await deleteStudyPlan(planId);
      setPlans(prev => prev.filter(p => p.id !== planId));
      toast.success('Study plan removed');
    } catch (err) {
      toast.error('Failed to delete study plan');
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          AI Study Planner & Optimizer
        </h1>
        <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Synthesize your available hours, upcoming assignment deadlines, and exam schedules into an actionable study roadmap.
        </p>
      </div>

      {/* Generator Form Card */}
      <div className="rounded-2xl border border-indigo-100 bg-gradient-to-tr from-white via-indigo-50/20 to-violet-50/30 p-6 shadow-sm dark:border-indigo-950/80 dark:from-slate-900 dark:via-indigo-950/20 dark:to-slate-900">
        <div className="flex items-center gap-2.5 mb-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Customize Your Study Parameters
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Gemini will analyze your pending assignments in the database and create balanced blocks.
            </p>
          </div>
        </div>

        <form onSubmit={handleGenerate} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Available Daily Hours: {availableHours}h
              </label>
              <input
                type="range"
                min="1"
                max="10"
                step="0.5"
                value={availableHours}
                onChange={(e) => setAvailableHours(e.target.value)}
                className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer dark:bg-slate-700 accent-indigo-600"
              />
              <div className="flex justify-between text-[10px] text-slate-400 mt-1">
                <span>1 hr</span>
                <span>5 hrs</span>
                <span>10 hrs</span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Preferred Study Time
              </label>
              <select
                value={preferredTime}
                onChange={(e) => setPreferredTime(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="Morning">Morning (8 AM - 12 PM)</option>
                <option value="Afternoon">Afternoon (1 PM - 5 PM)</option>
                <option value="Evening">Evening (5 PM - 9 PM)</option>
                <option value="Night">Late Night (9 PM - 1 AM)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Target Timeline
              </label>
              <select
                value={targetDays}
                onChange={(e) => setTargetDays(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="Next 7 Days">Next 7 Days (Weekly)</option>
                <option value="Next 3 Days">Next 3 Days (Sprint)</option>
                <option value="Weekend Blitz">Weekend Blitz (Sat & Sun)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Upcoming Exams / Notes (Optional)
              </label>
              <input
                type="text"
                value={examDates}
                onChange={(e) => setExamDates(e.target.value)}
                placeholder="e.g. DBMS Midterm on Dec 2"
                className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={generating}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500 disabled:opacity-50 transition-all"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Generating Plan with Gemini...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Generate AI Study Plan
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Generated Plans Listing */}
      <div className="space-y-6">
        <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">
          Saved Study Schedules ({plans.length})
        </h3>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
          </div>
        ) : plans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-800">
            <Calendar className="mx-auto h-10 w-10 text-slate-400" />
            <h4 className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
              No study plans created yet
            </h4>
            <p className="mt-1 text-xs text-slate-500">
              Use the form above to generate your first personalized schedule using Gemini.
            </p>
          </div>
        ) : (
          plans.map((plan) => {
            const completedCount = plan.sessions ? plan.sessions.filter(s => s.is_completed).length : 0;
            const totalCount = plan.sessions ? plan.sessions.length : 0;
            const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

            return (
              <div
                key={plan.id}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                {/* Plan Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:bg-indigo-950 dark:text-indigo-400">
                        {plan.target_date_range || 'Weekly Plan'}
                      </span>
                      <h4 className="text-base font-bold text-slate-900 dark:text-slate-100">
                        {plan.title}
                      </h4>
                    </div>
                    <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                      <span>{plan.study_hours_per_day} hrs/day</span>
                      <span>•</span>
                      <span>{plan.preferred_time} Focus</span>
                      <span>•</span>
                      <span>Progress: {completedCount}/{totalCount} completed ({progress}%)</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleDeletePlan(plan.id)}
                      className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 dark:border-slate-800 dark:text-red-400 dark:hover:bg-red-950/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 rounded-full transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Sessions Grid */}
                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {plan.sessions && plan.sessions.map((session) => (
                    <div
                      key={session.id}
                      onClick={() => handleToggleSession(session.id)}
                      className={`group relative flex flex-col justify-between rounded-xl border p-3.5 cursor-pointer transition-all ${
                        session.is_completed
                          ? 'border-emerald-200 bg-emerald-50/40 opacity-75 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                          : 'border-slate-200 bg-slate-50/50 hover:border-indigo-300 hover:bg-white dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-indigo-800 dark:hover:bg-slate-800/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          <span>{session.day_of_week}</span>
                          <span className={`flex h-4 w-4 items-center justify-center rounded border ${
                            session.is_completed
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}>
                            {session.is_completed && <CheckCircle2 className="h-3 w-3" />}
                          </span>
                        </div>

                        <div className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 flex items-center gap-1 mb-1">
                          <Clock className="h-3 w-3" />
                          <span>{session.start_time} - {session.end_time}</span>
                        </div>

                        <p className={`text-xs font-bold ${session.is_completed ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {session.subject}
                        </p>

                        {session.topic_or_activity && (
                          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                            {session.topic_or_activity}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
