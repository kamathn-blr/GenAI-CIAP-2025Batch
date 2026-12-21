import React, { useState } from 'react';
import { X, Sparkles, Loader2, ArrowRight, CheckCircle2, Calendar, Clock, BookOpen, AlertCircle } from 'lucide-react';
import { extractTaskFromText } from '../services/aiService.js';
import { createTask } from '../services/taskService.js';
import toast from 'react-hot-toast';

export default function AITaskModal({ isOpen, onClose, onTaskCreated }) {
  if (!isOpen) return null;

  const [inputPrompt, setInputPrompt] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractedData, setExtractedData] = useState(null);
  const [saving, setSaving] = useState(false);

  // Editable confirmation form state
  const [formData, setFormData] = useState({
    title: '',
    subject: '',
    description: '',
    deadline: '',
    estimated_duration: 60,
    priority: 'Medium',
  });

  const handleExtract = async (e) => {
    e.preventDefault();
    if (!inputPrompt.trim()) {
      toast.error('Please enter task details in natural language');
      return;
    }

    setExtracting(true);
    try {
      const d = await extractTaskFromText(inputPrompt);
      setExtractedData(d);
      setFormData({
        title: d.title || '',
        subject: d.subject || 'General',
        description: d.description || '',
        deadline: d.deadline ? d.deadline.slice(0, 16) : '',
        estimated_duration: d.estimated_duration || 60,
        priority: d.priority || 'Medium',
      });
      toast.success('Task details parsed! Review and confirm below.');
    } catch (err) {
      toast.error(err.message || 'Failed to extract task details from text');
    } finally {
      setExtracting(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Task title is required');
      return;
    }

    setSaving(true);
    try {
      const task = await createTask({
        title: formData.title,
        subject: formData.subject,
        description: formData.description,
        deadline: formData.deadline || null,
        estimated_duration: Number(formData.estimated_duration),
        priority: formData.priority,
      });
      toast.success('Task created successfully from AI!');
      if (onTaskCreated) onTaskCreated(task);
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to save task');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickExample = (text) => {
    setInputPrompt(text);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="relative w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-600 text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Natural Language AI Task Creator
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Describe your assignment or task naturally, and let Gemini extract the details.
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

        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          {/* Step 1: Input Prompt */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-2">
              Natural Language Prompt
            </label>
            <textarea
              rows={3}
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              placeholder="e.g. I have to complete my DBMS assignment containing 10 SQL questions. It must be submitted by 30 November. It will take approximately 3 hours."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-100 dark:focus:bg-slate-900"
            />

            {/* Quick Example Chips */}
            <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-400">Try an example:</span>
              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    'I have to complete my DBMS assignment containing 10 SQL questions. It must be submitted by 30 November. It will take approximately 3 hours.'
                  )
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
              >
                DBMS Assignment (3 hrs, Nov 30)
              </button>
              <button
                type="button"
                onClick={() =>
                  handleQuickExample(
                    'Study Machine Learning Chapter 4 on Neural Networks before tomorrow at 6 PM. High priority, about 90 minutes.'
                  )
                }
                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-slate-600 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
              >
                ML Chapter 4 (Tomorrow 6 PM)
              </button>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={handleExtract}
                disabled={extracting}
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50 transition-colors"
              >
                {extracting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Extracting with Gemini...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Extract Task Details
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Step 2: Extracted Confirmation Form */}
          {extractedData && (
            <div className="border-t border-slate-100 pt-6 dark:border-slate-800">
              <div className="flex items-center gap-2 mb-4">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Step 2: Review and Confirm Extracted Details
                </h4>
              </div>

              {extractedData.missing_info_clarification && (
                <div className="mb-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                  <p>{extractedData.missing_info_clarification}</p>
                </div>
              )}

              <form onSubmit={handleSave} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Task Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Subject / Course
                    </label>
                    <input
                      type="text"
                      value={formData.subject}
                      onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Deadline
                    </label>
                    <input
                      type="datetime-local"
                      value={formData.deadline}
                      onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Duration (mins)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="1440"
                        value={formData.estimated_duration}
                        onChange={(e) => setFormData({ ...formData, estimated_duration: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Priority
                      </label>
                      <select
                        value={formData.priority}
                        onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="Critical">Critical</option>
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Description / Details
                  </label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-900 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50 transition-colors"
                  >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Confirm & Save Task
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
