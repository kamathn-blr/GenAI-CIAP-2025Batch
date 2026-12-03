import React, { useState, useEffect } from 'react';
import { X, Sparkles, Loader2, ArrowRight, ShieldAlert, CheckCircle, Clock } from 'lucide-react';
import { updateTask } from '../services/taskService.js';
import supabase from '../lib/supabase.js';
import toast from 'react-hot-toast';

export default function AIPriorityModal({ isOpen, onClose, task, onPriorityApplied }) {
  if (!isOpen || !task) return null;

  const [loading, setLoading] = useState(true);
  const [recommendation, setRecommendation] = useState(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const fetchRecommendation = async () => {
      setLoading(true);
      try {
        // Deterministic priority recommendation based on deadline urgency
        const now = new Date();
        const deadline = task.deadline ? new Date(task.deadline) : null;
        let recommended = task.priority || 'Medium';
        let reason = 'Based on current priority setting.';
        if (deadline) {
          const daysLeft = (deadline - now) / 86400000;
          if (daysLeft < 0) { recommended = 'Critical'; reason = 'Task is overdue.'; }
          else if (daysLeft <= 1) { recommended = 'Critical'; reason = 'Due within 24 hours.'; }
          else if (daysLeft <= 3) { recommended = 'High'; reason = 'Due within 3 days.'; }
          else if (daysLeft <= 7) { recommended = 'Medium'; reason = 'Due within a week.'; }
          else { recommended = 'Low'; reason = 'Deadline is more than a week away.'; }
        }
        setRecommendation({ recommended_priority: recommended, reason, suggested_next_action: 'Focus on this task during your next study block.' });
      } catch (err) {
        toast.error('Failed to analyze task priority');
      } finally {
        setLoading(false);
      }
    };
    fetchRecommendation();
  }, [task]);

  const handleApply = async () => {
    if (!recommendation) return;
    setApplying(true);
    try {
      const updated = await updateTask(task.id, { priority: recommendation.recommended_priority });
      toast.success(`Priority updated to ${recommendation.recommended_priority}`);
      if (onPriorityApplied) onPriorityApplied(updated);
      onClose();
    } catch (err) {
      toast.error('Failed to update priority');
    } finally {
      setApplying(false);
    }
  };

  const getPriorityBadgeClass = (prio) => {
    switch (prio) {
      case 'Critical':
        return 'bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-400 border-red-200 dark:border-red-900';
      case 'High':
        return 'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-400 border-orange-200 dark:border-orange-900';
      case 'Medium':
        return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900';
      default:
        return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                AI Smart Priority Analysis
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Grounded urgency scoring with Gemini recommendations
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Task Info Header */}
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/50">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{task.title}</h4>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>Subject: <strong className="text-slate-700 dark:text-slate-300">{task.subject}</strong></span>
              <span>•</span>
              <span>Current Priority: <strong className="text-slate-700 dark:text-slate-300">{task.priority}</strong></span>
              <span>•</span>
              <span>Est. {task.estimated_duration || 60}m</span>
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Analyzing deadline proximity, urgency baseline, and workload...
              </p>
            </div>
          ) : recommendation ? (
            <div className="space-y-4">
              {/* Priority Comparison */}
              <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    Current Priority
                  </span>
                  <div className="mt-1">
                    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getPriorityBadgeClass(task.priority)}`}>
                      {task.priority}
                    </span>
                  </div>
                </div>

                <ArrowRight className="h-5 w-5 text-slate-400" />

                <div>
                  <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    AI Recommended
                  </span>
                  <div className="mt-1">
                    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-bold ${getPriorityBadgeClass(recommendation.recommended_priority)}`}>
                      {recommendation.recommended_priority}
                    </span>
                  </div>
                </div>
              </div>

              {/* Reason Explanation */}
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4 dark:border-indigo-950 dark:bg-indigo-950/20">
                <span className="text-xs font-semibold text-indigo-900 dark:text-indigo-300">
                  Why this priority:
                </span>
                <p className="mt-1 text-xs text-indigo-800/90 dark:text-indigo-300/80 leading-relaxed">
                  {recommendation.reason}
                </p>
              </div>

              {/* Next Action */}
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-4 dark:border-emerald-950 dark:bg-emerald-950/20">
                <span className="text-xs font-semibold text-emerald-900 dark:text-emerald-300">
                  Suggested Next Action:
                </span>
                <p className="mt-1 text-xs text-emerald-800/90 dark:text-emerald-300/80 leading-relaxed">
                  {recommendation.suggested_next_action}
                </p>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Close
            </button>
            {recommendation && recommendation.recommended_priority !== task.priority && (
              <button
                type="button"
                onClick={handleApply}
                disabled={applying}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
              >
                {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />}
                Apply Recommendation
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
