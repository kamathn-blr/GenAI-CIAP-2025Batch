import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  Sparkles,
  Calendar,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Trash2,
  Edit2,
  ListTodo,
  TrendingUp,
  Search
} from 'lucide-react';
import { getAssignments, createAssignment, updateAssignment, deleteAssignment, updateProgress, toggleAssignmentSubtask, addAssignmentSubtask } from '../services/assignmentService.js';
import toast from 'react-hot-toast';
import AssignmentModal from '../components/AssignmentModal';
import AIBreakdownModal from '../components/AIBreakdownModal';

export default function Assignments() {
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [urgencyFilter, setUrgencyFilter] = useState('all');

  // Modals
  const [selectedAssignmentForEdit, setSelectedAssignmentForEdit] = useState(null);
  const [isAssignmentModalOpen, setIsAssignmentModalOpen] = useState(false);
  const [selectedAssignmentForBreakdown, setSelectedAssignmentForBreakdown] = useState(null);

  const fetchAssignments = async () => {
    setLoading(true);
    try {
      const data = await getAssignments({
        urgency: urgencyFilter !== 'all' ? urgencyFilter : undefined,
        search: search.trim() || undefined,
      });
      setAssignments(data);
    } catch (err) {
      toast.error('Failed to load assignments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignments();
  }, [urgencyFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchAssignments();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this assignment?')) return;
    try {
      await deleteAssignment(id);
      setAssignments(prev => prev.filter(a => a.id !== id));
      toast.success('Assignment deleted');
    } catch (err) {
      toast.error('Failed to delete assignment');
    }
  };

  const handleToggleSubtask = async (subtaskId, assignmentId) => {
    try {
      await toggleAssignmentSubtask(subtaskId, assignmentId);
      fetchAssignments();
    } catch (err) {
      toast.error('Failed to update subtask');
    }
  };

  const getUrgencyBadge = (urgency) => {
    switch (urgency) {
      case 'overdue':
        return {
          label: 'Overdue',
          className: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400 border-red-200 dark:border-red-900 animate-pulse',
        };
      case 'today':
        return {
          label: 'Due Today',
          className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-900',
        };
      case 'within_3_days':
        return {
          label: 'Due in 3 Days',
          className: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300 border-orange-200 dark:border-orange-900',
        };
      case 'within_7_days':
        return {
          label: 'Due in 7 Days',
          className: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-900',
        };
      default:
        return {
          label: 'Scheduled',
          className: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700',
        };
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Coursework & Assignments
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track major submission deadlines, difficulty levels, and use AI to break assignments into subtasks.
          </p>
        </div>

        <button
          onClick={() => {
            setSelectedAssignmentForEdit(null);
            setIsAssignmentModalOpen(true);
          }}
          className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 transition-colors"
        >
          <Plus className="h-4 w-4" />
          Add Assignment
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments by title or subject..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-100"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['all', 'today', 'within_3_days', 'within_7_days', 'overdue'].map((u) => (
            <button
              key={u}
              onClick={() => setUrgencyFilter(u)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                urgencyFilter === u
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
              }`}
            >
              {u.replace(/_/g, ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Assignment Cards Grid */}
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
        </div>
      ) : assignments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-800">
          <BookOpen className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">No assignments found</h3>
          <p className="mt-1 text-xs text-slate-500">
            Track your semester projects, lab exercises, and term papers here.
          </p>
          <button
            onClick={() => {
              setSelectedAssignmentForEdit(null);
              setIsAssignmentModalOpen(true);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            Add First Assignment
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {assignments.map((assignment) => {
            const urgencyInfo = getUrgencyBadge(assignment.urgency);
            return (
              <div
                key={assignment.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 transition-all"
              >
                <div>
                  {/* Top Badges */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                      {assignment.subject}
                    </span>
                    <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${urgencyInfo.className}`}>
                      {urgencyInfo.label}
                    </span>
                  </div>

                  {/* Title & Description */}
                  <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-slate-100">
                    {assignment.title}
                  </h3>

                  {assignment.description && (
                    <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {assignment.description}
                    </p>
                  )}

                  {/* Metadata Chips */}
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                      Difficulty: {assignment.difficulty}
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                      Priority: {assignment.priority}
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between items-center text-xs mb-1">
                      <span className="text-slate-500 dark:text-slate-400">Completion</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {assignment.completion_percentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          assignment.completion_percentage === 100
                            ? 'bg-emerald-500'
                            : 'bg-indigo-600'
                        }`}
                        style={{ width: `${assignment.completion_percentage}%` }}
                      />
                    </div>
                  </div>

                  {/* Subtasks Section */}
                  {assignment.subtasks && assignment.subtasks.length > 0 && (
                    <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                        <span>Milestones ({assignment.subtasks.filter(s => s.is_completed).length}/{assignment.subtasks.length})</span>
                      </div>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                        {assignment.subtasks.map((st) => (
                          <label key={st.id} className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={st.is_completed}
                              onChange={() => handleToggleSubtask(st.id)}
                              className="rounded border-slate-300 text-indigo-600 focus:ring-0 dark:border-slate-700 dark:bg-slate-800"
                            />
                            <span className={st.is_completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-300'}>
                              {st.title}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Footer: Deadline & AI Breakdown Button */}
                <div className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>
                      {new Date(assignment.submission_deadline).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setSelectedAssignmentForBreakdown(assignment)}
                      className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-indigo-50 to-violet-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:from-indigo-100 hover:to-violet-100 dark:from-indigo-950/40 dark:to-violet-950/40 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-900/60"
                      title="Break Down with AI"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Break Down with AI</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedAssignmentForEdit(assignment);
                        setIsAssignmentModalOpen(true);
                      }}
                      className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={() => handleDelete(assignment.id)}
                      className="rounded-lg p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Assignment Create/Edit Modal */}
      {isAssignmentModalOpen && (
        <AssignmentModal
          isOpen={isAssignmentModalOpen}
          onClose={() => setIsAssignmentModalOpen(false)}
          assignment={selectedAssignmentForEdit}
          onSaved={() => fetchAssignments()}
        />
      )}

      {/* AI Assignment Breakdown Modal */}
      {selectedAssignmentForBreakdown && (
        <AIBreakdownModal
          isOpen={!!selectedAssignmentForBreakdown}
          onClose={() => setSelectedAssignmentForBreakdown(null)}
          assignment={selectedAssignmentForBreakdown}
          onBreakdownApplied={() => fetchAssignments()}
        />
      )}
    </div>
  );
}
