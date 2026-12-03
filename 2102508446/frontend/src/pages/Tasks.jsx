import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  CheckSquare,
  Plus,
  Sparkles,
  Search,
  Filter,
  ArrowUpDown,
  Calendar,
  Clock,
  MoreVertical,
  CheckCircle2,
  Trash2,
  Edit2,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  List
} from 'lucide-react';
import { getTasks, createTask, updateTask, deleteTask, updateTaskStatus, addSubtask, toggleSubtask, deleteSubtask } from '../services/taskService.js';
import toast from 'react-hot-toast';
import TaskModal from '../components/TaskModal';
import AIPriorityModal from '../components/AIPriorityModal';

export default function Tasks() {
  const { openAITaskModal } = useOutletContext();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('list'); // 'list' or 'card'

  // Filter & Search & Sort
  const [filter, setFilter] = useState('all'); // all, today, upcoming, overdue, completed
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('deadline'); // deadline, priority, created

  // Modals
  const [selectedTaskForEdit, setSelectedTaskForEdit] = useState(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [selectedTaskForAIPriority, setSelectedTaskForAIPriority] = useState(null);

  // Expanded subtasks
  const [expandedSubtasks, setExpandedSubtasks] = useState({});

  const fetchTasks = async () => {
    setLoading(true);
    try {
      const data = await getTasks({ filter, search: search.trim() || undefined, sort });
      setTasks(data);
    } catch (err) {
      toast.error('Failed to load tasks');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasks();
  }, [filter, sort]);

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      fetchTasks();
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const handleToggleStatus = async (taskId) => {
    try {
      const task = tasks.find(t => t.id === taskId);
      const updated = await updateTaskStatus(taskId, task?.status || 'Pending');
      setTasks(prev => prev.map(t => t.id === taskId ? updated : t));
      toast.success(`Task marked as ${updated.status}`);
    } catch (err) {
      toast.error('Failed to update status');
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    try {
      await deleteTask(taskId);
      setTasks(prev => prev.filter(t => t.id !== taskId));
      toast.success('Task deleted');
    } catch (err) {
      toast.error('Failed to delete task');
    }
  };

  const handleToggleSubtask = async (subtaskId) => {
    try {
      await toggleSubtask(subtaskId);
      fetchTasks();
    } catch (err) {
      toast.error('Failed to toggle subtask');
    }
  };

  const toggleSubtasksExpand = (taskId) => {
    setExpandedSubtasks(prev => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const getPriorityBadge = (priority) => {
    switch (priority) {
      case 'Critical':
        return 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-400 border-red-200 dark:border-red-900';
      case 'High':
        return 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-400 border-orange-200 dark:border-orange-900';
      case 'Medium':
        return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900';
      default:
        return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Task Management
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Track individual study assignments, subtasks, and use Gemini to recommend priorities.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={openAITaskModal}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:from-indigo-500 hover:to-violet-500"
          >
            <Sparkles className="h-4 w-4" />
            AI Task Input
          </button>
          <button
            onClick={() => {
              setSelectedTaskForEdit(null);
              setIsTaskModalOpen(true);
            }}
            className="flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
          >
            <Plus className="h-4 w-4" />
            Add Task
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tasks by title or details..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-100"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filter Pills */}
          {['all', 'today', 'upcoming', 'overdue', 'completed'].map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                filter === f
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700'
              }`}
            >
              {f}
            </button>
          ))}

          {/* Sort Dropdown */}
          <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
            <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
            >
              <option value="deadline">Deadline</option>
              <option value="priority">Priority</option>
              <option value="created">Recently Created</option>
            </select>
          </div>

          {/* View Toggle */}
          <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-800 dark:bg-slate-800">
            <button
              onClick={() => setViewMode('list')}
              className={`rounded p-1 ${viewMode === 'list' ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-700 dark:text-indigo-400' : 'text-slate-400'}`}
              title="List view"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setViewMode('card')}
              className={`rounded p-1 ${viewMode === 'card' ? 'bg-white text-indigo-600 shadow-sm dark:bg-slate-700 dark:text-indigo-400' : 'text-slate-400'}`}
              title="Card view"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Task List / Grid */}
      {loading ? (
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent"></div>
        </div>
      ) : tasks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 p-12 text-center dark:border-slate-800">
          <CheckSquare className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">No tasks found</h3>
          <p className="mt-1 text-xs text-slate-500">
            {search ? 'Try modifying your search or filters.' : 'Get started by creating your first task or using the AI extractor!'}
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              onClick={openAITaskModal}
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500"
            >
              <Sparkles className="h-4 w-4" />
              Extract Task with AI
            </button>
          </div>
        </div>
      ) : viewMode === 'list' ? (
        /* List View */
        <div className="space-y-3">
          {tasks.map((task) => {
            const hasSubtasks = task.subtasks && task.subtasks.length > 0;
            const isExpanded = !!expandedSubtasks[task.id];
            const completedSubtasks = hasSubtasks ? task.subtasks.filter(s => s.is_completed).length : 0;

            return (
              <div
                key={task.id}
                className="group rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 transition-all"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 flex-1 min-w-0">
                    <button
                      onClick={() => handleToggleStatus(task.id)}
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                        task.status === 'Completed'
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white hover:border-indigo-500 dark:border-slate-600 dark:bg-slate-800'
                      }`}
                    >
                      {task.status === 'Completed' && <CheckCircle2 className="h-3.5 w-3.5" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-semibold truncate ${
                            task.status === 'Completed'
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          {task.subject}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getPriorityBadge(task.priority)}`}>
                          {task.priority}
                        </span>
                      </div>

                      {task.description && (
                        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                          {task.description}
                        </p>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                        {task.deadline && (
                          <span className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400" />
                            {new Date(task.deadline).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                        <span className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {task.estimated_duration || 60} mins
                        </span>

                        {hasSubtasks && (
                          <button
                            onClick={() => toggleSubtasksExpand(task.id)}
                            className="flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400 font-medium"
                          >
                            <span>Subtasks ({completedSubtasks}/{task.subtasks.length})</span>
                            {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => setSelectedTaskForAIPriority(task)}
                      className="flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-900/60 dark:bg-indigo-950/40 dark:text-indigo-300"
                      title="AI Priority Analysis"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span className="hidden sm:inline">AI Priority</span>
                    </button>

                    <button
                      onClick={() => {
                        setSelectedTaskForEdit(task);
                        setIsTaskModalOpen(true);
                      }}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={() => handleDeleteTask(task.id)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/30 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expandable Subtasks */}
                {isExpanded && hasSubtasks && (
                  <div className="mt-3.5 border-t border-slate-100 pt-3 dark:border-slate-800 space-y-1.5 pl-8">
                    {task.subtasks.map((st) => (
                      <div key={st.id} className="flex items-center gap-2.5 text-xs">
                        <input
                          type="checkbox"
                          checked={st.is_completed}
                          onChange={() => handleToggleSubtask(st.id)}
                          className="rounded border-slate-300 text-indigo-600 focus:ring-0 dark:border-slate-700 dark:bg-slate-800"
                        />
                        <span className={st.is_completed ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-300'}>
                          {st.title}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* Card View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tasks.map((task) => (
            <div
              key={task.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 transition-all"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getPriorityBadge(task.priority)}`}>
                    {task.priority}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setSelectedTaskForEdit(task);
                        setIsTaskModalOpen(true);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteTask(task.id)}
                      className="p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <h4 className={`mt-2.5 text-sm font-semibold ${task.status === 'Completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'}`}>
                  {task.title}
                </h4>
                <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400">{task.subject}</span>

                {task.description && (
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                    {task.description}
                  </p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {task.estimated_duration || 60}m
                </span>

                <button
                  onClick={() => setSelectedTaskForAIPriority(task)}
                  className="flex items-center gap-1 text-indigo-600 hover:underline dark:text-indigo-400 text-xs font-medium"
                >
                  <Sparkles className="h-3 w-3" />
                  AI Analyze
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Regular Task Modal */}
      {isTaskModalOpen && (
        <TaskModal
          isOpen={isTaskModalOpen}
          onClose={() => setIsTaskModalOpen(false)}
          task={selectedTaskForEdit}
          onSaved={() => fetchTasks()}
        />
      )}

      {/* AI Priority Analysis Modal */}
      {selectedTaskForAIPriority && (
        <AIPriorityModal
          isOpen={!!selectedTaskForAIPriority}
          onClose={() => setSelectedTaskForAIPriority(null)}
          task={selectedTaskForAIPriority}
          onPriorityApplied={() => fetchTasks()}
        />
      )}
    </div>
  );
}
