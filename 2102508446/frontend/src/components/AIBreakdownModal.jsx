import React, { useState, useEffect } from 'react';
import { X, Sparkles, Loader2, CheckSquare, Plus, Check } from 'lucide-react';
import { breakdownAssignment } from '../services/aiService.js';
import supabase from '../lib/supabase.js';
import toast from 'react-hot-toast';

export default function AIBreakdownModal({ isOpen, onClose, assignment, onBreakdownApplied }) {
  if (!isOpen || !assignment) return null;

  const [loading, setLoading] = useState(true);
  const [subtasks, setSubtasks] = useState([]);
  const [selectedIndices, setSelectedIndices] = useState(new Set());
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const fetchBreakdown = async () => {
      setLoading(true);
      try {
        const result = await breakdownAssignment(assignment.id);
        const list = result.subtasks || [];
        setSubtasks(list);
        setSelectedIndices(new Set(list.map((_, i) => i)));
      } catch (err) {
        toast.error(err?.message || 'Failed to generate assignment breakdown');
      } finally {
        setLoading(false);
      }
    };
    fetchBreakdown();
  }, [assignment]);

  const toggleSelect = (index) => {
    const next = new Set(selectedIndices);
    if (next.has(index)) {
      next.delete(index);
    } else {
      next.add(index);
    }
    setSelectedIndices(next);
  };

  const handleApply = async () => {
    const chosen = subtasks.filter((_, i) => selectedIndices.has(i));
    if (chosen.length === 0) {
      toast.error('Please select at least one subtask to add');
      return;
    }

    setApplying(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('Not authenticated');
      const existing = await supabase.from('subtasks').select('id').eq('assignment_id', assignment.id);
      const startIdx = (existing.data || []).length;
      const rows = chosen.map((title, i) => ({
        assignment_id: assignment.id,
        title: typeof title === 'string' ? title.trim() : String(title).trim(),
        is_completed: false,
        order_index: startIdx + i,
      }));
      await supabase.from('subtasks').insert(rows);
      toast.success(`Added ${chosen.length} subtasks to assignment!`);
      if (onBreakdownApplied) onBreakdownApplied();
      onClose();
    } catch (err) {
      toast.error('Failed to apply subtasks');
    } finally {
      setApplying(false);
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
                AI Assignment Breakdown
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Decomposing complex assignments into manageable milestones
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

        <div className="p-6 space-y-4">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/50">
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{assignment.title}</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Subject: {assignment.subject} • Difficulty: {assignment.difficulty}
            </p>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-indigo-600 mb-3" />
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Gemini is synthesizing logical subtasks and milestones...
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Select steps to add:</span>
                <span>{selectedIndices.size} of {subtasks.length} selected</span>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2 pr-1">
                {subtasks.map((st, i) => {
                  const isChecked = selectedIndices.has(i);
                  return (
                    <div
                      key={i}
                      onClick={() => toggleSelect(i)}
                      className={`flex items-start gap-3 rounded-xl border p-3 text-xs cursor-pointer transition-colors ${
                        isChecked
                          ? 'border-indigo-300 bg-indigo-50/40 text-slate-900 dark:border-indigo-800 dark:bg-indigo-950/20 dark:text-slate-100'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400'
                      }`}
                    >
                      <div className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        isChecked ? 'border-indigo-600 bg-indigo-600 text-white' : 'border-slate-300 dark:border-slate-600'
                      }`}>
                        {isChecked && <Check className="h-3 w-3 stroke-[3]" />}
                      </div>
                      <span className="flex-1 font-medium">{st}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              disabled={applying || selectedIndices.size === 0}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
            >
              {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Selected Subtasks
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
