import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  ListChecks,
  MessageSquarePlus,
  Send,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Badge from '../components/common/Badge';

const WELCOME_MSG =
  "Hey! I'm your TeamMate AI assistant. I can help you plan projects, assign tasks, track progress, and keep your team organized. What are we working on today?";

const SUGGESTED_PROMPTS = [
  'Create a project plan.',
  'Generate tasks for my project.',
  'Show my pending tasks.',
  'How much of our project is completed?',
  'Which tasks are overdue?',
  'Analyze project risks.',
];

const AI_TABS = [
  { id: 'chat', label: 'AI Chat', icon: Bot },
  { id: 'planner', label: 'Project Planner', icon: Wand2 },
  { id: 'tasks', label: 'Task Generator', icon: ListChecks },
  { id: 'assign', label: 'Smart Assign', icon: UserCheck },
  { id: 'deadlines', label: 'Deadlines', icon: CalendarClock },
  { id: 'meeting', label: 'Meeting Notes', icon: ClipboardList },
  { id: 'summary', label: 'Risks & Summary', icon: FileText },
];

export default function AssistantPage() {
  const [searchParams] = useSearchParams();
  const { toast } = useToast();

  const [tab, setTab] = useState('chat');
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(searchParams.get('projectId') || '');

  // Chat state
  const [conversations, setConversations] = useState([]);
  const [activeConvoId, setActiveConvoId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const chatEndRef = useRef(null);

  // Planner state
  const [planForm, setPlanForm] = useState({
    project_description: '',
    team_size: 4,
    duration_days: 20,
    deadline: '',
  });
  const [planResult, setPlanResult] = useState(null);
  const [planLoading, setPlanLoading] = useState(false);

  // Task Generator state
  const [genPrompt, setGenPrompt] = useState('');
  const [genCount, setGenCount] = useState(8);
  const [genTasks, setGenTasks] = useState([]);
  const [selectedGenIdx, setSelectedGenIdx] = useState([]);
  const [genLoading, setGenLoading] = useState(false);

  // Assign state
  const [assignInstructions, setAssignInstructions] = useState('');
  const [assignResult, setAssignResult] = useState(null);
  const [assignLoading, setAssignLoading] = useState(false);

  // Deadlines state
  const [targetDeadline, setTargetDeadline] = useState('');
  const [deadlineResult, setDeadlineResult] = useState(null);
  const [deadlineLoading, setDeadlineLoading] = useState(false);

  // Meeting notes state
  const [meetingTitle, setMeetingTitle] = useState('Team Sync Notes');
  const [meetingNotes, setMeetingNotes] = useState('');
  const [meetingResult, setMeetingResult] = useState(null);
  const [meetingLoading, setMeetingLoading] = useState(false);

  // Risk & Summary state
  const [riskResult, setRiskResult] = useState(null);
  const [summaryResult, setSummaryResult] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const [projRes, convRes] = await Promise.all([api.get('/projects'), api.get('/ai/conversations')]);
        const projList = projRes.data || [];
        setProjects(projList);
        if (!projectId && projList.length) setProjectId(projList[0].id);
        setConversations(convRes.data || []);
      } catch {
        // handled cleanly
      }
    };
    init();
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  const loadConversation = async (id) => {
    try {
      const { data } = await api.get(`/ai/conversations/${id}`);
      setActiveConvoId(data.id);
      if (data.project_id) setProjectId(data.project_id);
      setMessages(data.messages || []);
      setPendingConfirm(null);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const startNewChat = () => {
    setActiveConvoId(null);
    setMessages([]);
    setPendingConfirm(null);
  };

  const handleDeleteConversation = async (id, e) => {
    e.stopPropagation();
    try {
      await api.delete(`/ai/conversations/${id}`);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvoId === id) startNewChat();
      toast('Conversation deleted', 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const sendChatMessage = async (textOverride, confirmAction = false) => {
    const content = (textOverride ?? input).trim();
    if (!content || chatLoading) return;
    if (!textOverride) setInput('');

    const optimisticUser = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setChatLoading(true);
    setPendingConfirm(null);

    try {
      const { data } = await api.post('/ai/chat', {
        message: content,
        conversation_id: activeConvoId,
        project_id: projectId || null,
        confirm_action: confirmAction,
      });
      setActiveConvoId(data.conversation_id);
      setMessages((prev) => [...prev, data.message]);
      if (data.requires_confirmation && data.pending_action) {
        setPendingConfirm({ originalMessage: content, action: data.pending_action });
      }
      const convRes = await api.get('/ai/conversations');
      setConversations(convRes.data || []);
    } catch (err) {
      toast(extractErrorMessage(err, 'AI request failed'), 'error');
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: `**AI Notice:** ${extractErrorMessage(err, 'Unable to reach Gemini AI.')}`,
          created_at: new Date().toISOString(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // --- Structured AI Feature Handlers ---
  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    setPlanLoading(true);
    try {
      const { data } = await api.post('/ai/generate-plan', {
        project_id: projectId || null,
        project_description: planForm.project_description,
        team_size: Number(planForm.team_size),
        duration_days: Number(planForm.duration_days),
        deadline: planForm.deadline ? new Date(`${planForm.deadline}T23:59:00Z`).toISOString() : null,
      });
      setPlanResult(data);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setPlanLoading(false);
    }
  };

  const handleSavePlanToProject = async () => {
    if (!projectId || !planResult) {
      toast('Select a target project first', 'error');
      return;
    }
    try {
      const { data } = await api.post('/ai/save-generated-tasks', {
        project_id: projectId,
        tasks: (planResult.tasks || []).map((t) => ({
          title: t.title,
          description: `[${t.phase}] ${t.description}`,
          priority: t.priority,
          estimated_effort_hours: t.estimated_hours,
          deadline: t.suggested_deadline ? new Date(`${t.suggested_deadline}T23:59:00Z`).toISOString() : null,
        })),
        milestones: planResult.milestones || [],
      });
      toast(`Saved ${data.created_count} tasks and milestones to project!`, 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleGenerateTasks = async (e) => {
    e.preventDefault();
    if (!projectId) return toast('Select a project first', 'error');
    setGenLoading(true);
    try {
      const { data } = await api.post('/ai/generate-tasks', {
        project_id: projectId,
        prompt: genPrompt,
        count: Number(genCount),
      });
      const list = data.tasks || [];
      setGenTasks(list);
      setSelectedGenIdx(list.map((_, i) => i));
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setGenLoading(false);
    }
  };

  const handleSaveSelectedTasks = async () => {
    if (!projectId) return;
    const chosen = genTasks.filter((_, idx) => selectedGenIdx.includes(idx));
    if (!chosen.length) return toast('Select at least one task', 'info');
    try {
      const { data } = await api.post('/ai/save-generated-tasks', {
        project_id: projectId,
        tasks: chosen.map((t) => ({
          title: t.title,
          description: t.description,
          priority: t.priority,
          estimated_effort_hours: t.estimated_hours,
          deadline: t.suggested_deadline ? new Date(`${t.suggested_deadline}T23:59:00Z`).toISOString() : null,
        })),
      });
      toast(`Saved ${data.created_count} tasks to database!`, 'success');
      setGenTasks([]);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleSuggestAssignments = async () => {
    if (!projectId) return toast('Select a project first', 'error');
    setAssignLoading(true);
    try {
      const { data } = await api.post('/ai/assign-tasks', {
        project_id: projectId,
        instructions: assignInstructions || null,
      });
      setAssignResult(data);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setAssignLoading(false);
    }
  };

  const handleApplyAssignments = async () => {
    if (!assignResult?.assignments?.length) return;
    try {
      const { data } = await api.post('/ai/apply-assignments', {
        project_id: projectId,
        assignments: assignResult.assignments.map((a) => ({
          task_id: a.task_id,
          user_id: a.recommended_user_id,
        })),
      });
      toast(`Updated ${data.updated_count} task assignments!`, 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleSuggestDeadlines = async () => {
    if (!projectId) return toast('Select a project first', 'error');
    setDeadlineLoading(true);
    try {
      const { data } = await api.post('/ai/suggest-deadlines', {
        project_id: projectId,
        target_deadline: targetDeadline ? new Date(`${targetDeadline}T23:59:00Z`).toISOString() : null,
      });
      setDeadlineResult(data);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setDeadlineLoading(false);
    }
  };

  const handleApplyDeadlines = async () => {
    if (!deadlineResult?.deadlines?.length) return;
    try {
      const { data } = await api.post('/ai/apply-deadlines', {
        project_id: projectId,
        deadlines: deadlineResult.deadlines.map((d) => ({
          task_id: d.task_id,
          start_date: d.suggested_start_date ? `${d.suggested_start_date}T09:00:00Z` : null,
          deadline: d.suggested_deadline ? `${d.suggested_deadline}T23:59:00Z` : null,
        })),
      });
      toast(`Applied deadlines to ${data.updated_count} tasks!`, 'success');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleExtractMeetingNotes = async (e) => {
    e.preventDefault();
    if (!projectId) return toast('Select a project first', 'error');
    setMeetingLoading(true);
    try {
      const { data } = await api.post('/ai/meeting-notes', {
        project_id: projectId,
        title: meetingTitle,
        raw_notes: meetingNotes,
      });
      setMeetingResult(data);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setMeetingLoading(false);
    }
  };

  const handleSaveMeetingTasks = async () => {
    if (!meetingResult?.tasks?.length) return;
    try {
      const { data } = await api.post('/ai/save-generated-tasks', {
        project_id: projectId,
        tasks: meetingResult.tasks.map((t) => ({
          title: t.title,
          description: t.description,
          priority: t.priority,
          assigned_to: t.assigned_user_id || null,
          deadline: t.suggested_deadline ? new Date(`${t.suggested_deadline}T23:59:00Z`).toISOString() : null,
        })),
      });
      toast(`Created ${data.created_count} tasks from meeting notes!`, 'success');
      setMeetingResult(null);
      setMeetingNotes('');
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    }
  };

  const handleAnalyzeAndSummarize = async () => {
    if (!projectId) return toast('Select a project first', 'error');
    setSummaryLoading(true);
    try {
      const [rRes, sRes] = await Promise.all([
        api.post('/ai/risk-analysis', { project_id: projectId }),
        api.post('/ai/project-summary', { project_id: projectId }),
      ]);
      setRiskResult(rRes.data);
      setSummaryResult(sRes.data);
    } catch (err) {
      toast(extractErrorMessage(err), 'error');
    } finally {
      setSummaryLoading(false);
    }
  };

  const activeProject = projects.find((p) => p.id === projectId);

  return (
    <div className="space-y-5">
      {/* Header + Project Context Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl ai-gradient text-white shadow-glow">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
              TeamMate AI Workspace
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Powered by Google Gemini · Grounded in live project data
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">Active Project:</label>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="input-field sm:w-64"
          >
            <option value="">All Accessible Projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {AI_TABS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                active
                  ? 'ai-gradient text-white shadow-sm'
                  : 'bg-white dark:bg-[#1D1F3A] text-slate-600 dark:text-slate-300 border border-[#E5E6F3] dark:border-[#2D3158] hover:border-[#6257E8]'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: CHAT */}
      {tab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 h-[calc(100vh-270px)] min-h-[540px]">
          {/* Conversation History Sidebar */}
          <div className="lg:col-span-3 card-surface p-3 flex flex-col overflow-hidden">
            <button type="button" onClick={startNewChat} className="btn-primary w-full mb-3">
              <MessageSquarePlus className="h-4 w-4" /> New Conversation
            </button>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">No saved chats yet</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => loadConversation(c.id)}
                    className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs cursor-pointer transition-colors ${
                      activeConvoId === c.id
                        ? 'bg-[#EFEFFC] dark:bg-[#25284A] text-[#6257E8] dark:text-[#A78BFA] font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-[#F7F7FC] dark:hover:bg-[#15162B]'
                    }`}
                  >
                    <span className="truncate">{c.title}</span>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteConversation(c.id, e)}
                      className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-[#EF4444]"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Chat Thread */}
          <div className="lg:col-span-9 card-surface flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-[#E5E6F3] dark:border-[#2D3158]">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl ai-gradient text-white">
                  <Bot className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">TeamMate AI Assistant</p>
                  <p className="text-[11px] text-slate-400">
                    Context: {activeProject ? activeProject.name : 'All accessible projects'}
                  </p>
                </div>
              </div>
              {messages.length > 0 && (
                <button type="button" onClick={startNewChat} className="btn-ghost text-xs">
                  Clear View
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* Welcome & Suggested Prompts */}
              {messages.length === 0 && (
                <div className="space-y-5 max-w-2xl mx-auto py-6">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ai-gradient text-white">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div className="rounded-2xl bg-[#F7F7FC] dark:bg-[#15162B] border border-[#E5E6F3] dark:border-[#2D3158] p-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {WELCOME_MSG}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pl-12">
                    {SUGGESTED_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => sendChatMessage(p)}
                        className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] bg-white dark:bg-[#15162B] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#6257E8] hover:text-[#6257E8] transition-colors"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((m) => (
                <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                      m.role === 'user'
                        ? 'bg-[#6257E8] text-white'
                        : 'bg-[#F7F7FC] dark:bg-[#15162B] border border-[#E5E6F3] dark:border-[#2D3158] text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {m.role === 'user' ? (
                      <p className="whitespace-pre-wrap">{m.content}</p>
                    ) : (
                      <div className="prose prose-sm dark:prose-invert max-w-none">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(m.content);
                              toast('Response copied', 'success');
                            }}
                            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-[#6257E8]"
                          >
                            <Copy className="h-3 w-3" /> Copy
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {pendingConfirm && (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs">
                  <span className="font-medium text-amber-800 dark:text-amber-200">
                    Confirm AI action: <strong>{pendingConfirm.action.tool}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => sendChatMessage(pendingConfirm.originalMessage, true)}
                    className="btn-primary py-1.5 text-xs"
                  >
                    <Check className="h-3.5 w-3.5" /> Confirm & Execute
                  </button>
                </div>
              )}

              {chatLoading && (
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <div className="flex gap-1">
                    <span className="h-2 w-2 rounded-full bg-[#6257E8] animate-bounce" />
                    <span className="h-2 w-2 rounded-full bg-[#8B7CF6] animate-bounce [animation-delay:0.15s]" />
                    <span className="h-2 w-2 rounded-full bg-[#A78BFA] animate-bounce [animation-delay:0.3s]" />
                  </div>
                  TeamMate AI is thinking and checking project data...
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChatMessage();
              }}
              className="p-3.5 border-t border-[#E5E6F3] dark:border-[#2D3158] flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='Try: "Create a task called Design Login Page" or "How much of our project is completed?"'
                className="input-field flex-1"
              />
              <button type="submit" disabled={chatLoading || !input.trim()} className="btn-primary">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: PROJECT PLANNER */}
      {tab === 'planner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleGeneratePlan} className="lg:col-span-4 card-surface p-5 space-y-4 h-fit">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">AI Project Planner</h2>
            <textarea
              rows={4}
              required
              placeholder="e.g. We are building a Hospital Management System with patient registration, appointment scheduling, billing, and lab reports."
              value={planForm.project_description}
              onChange={(e) => setPlanForm({ ...planForm, project_description: e.target.value })}
              className="input-field"
            />
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Team Size</label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={planForm.team_size}
                  onChange={(e) => setPlanForm({ ...planForm, team_size: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-1">Duration (days)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={planForm.duration_days}
                  onChange={(e) => setPlanForm({ ...planForm, duration_days: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-500 mb-1">Target Deadline (optional)</label>
              <input
                type="date"
                value={planForm.deadline}
                onChange={(e) => setPlanForm({ ...planForm, deadline: e.target.value })}
                className="input-field"
              />
            </div>
            <button type="submit" disabled={planLoading} className="btn-primary w-full ai-gradient">
              <Wand2 className="h-4 w-4" />
              {planLoading ? 'Generating Plan...' : 'Generate Project Plan'}
            </button>
          </form>

          <div className="lg:col-span-8 card-surface p-5">
            {!planResult ? (
              <p className="text-sm text-slate-500 py-12 text-center">
                Describe your project on the left to generate phases, tasks, milestones, and deadlines.
              </p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Generated Project Plan</h3>
                    <p className="text-xs text-slate-500">{planResult.summary}</p>
                  </div>
                  <button type="button" onClick={handleSavePlanToProject} className="btn-primary">
                    <CheckCircle2 className="h-4 w-4" /> Save Plan to Active Project
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(planResult.phases || []).map((ph, idx) => (
                    <Badge key={idx} variant="Active">{ph}</Badge>
                  ))}
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {(planResult.tasks || []).map((t, idx) => (
                    <div key={idx} className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          value={t.title}
                          onChange={(e) => {
                            const updated = [...planResult.tasks];
                            updated[idx] = { ...t, title: e.target.value };
                            setPlanResult({ ...planResult, tasks: updated });
                          }}
                          className="font-bold text-sm bg-transparent text-slate-900 dark:text-white flex-1 focus:outline-none"
                        />
                        <Badge variant={t.priority}>{t.priority}</Badge>
                      </div>
                      <p className="text-slate-500 mt-1">{t.description}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-400">
                        <span>Phase: {t.phase}</span>
                        <span>Est: {t.estimated_hours}h</span>
                        <span>Deadline: {t.suggested_deadline || 'TBD'}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: TASK GENERATOR */}
      {tab === 'tasks' && (
        <div className="card-surface p-6 space-y-5">
          <form onSubmit={handleGenerateTasks} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              placeholder='e.g. "Generate tasks for an online shopping website with cart & Stripe checkout"'
              value={genPrompt}
              onChange={(e) => setGenPrompt(e.target.value)}
              className="input-field flex-1"
            />
            <input
              type="number"
              min={1}
              max={20}
              value={genCount}
              onChange={(e) => setGenCount(e.target.value)}
              className="input-field sm:w-24"
            />
            <button type="submit" disabled={genLoading} className="btn-primary ai-gradient">
              {genLoading ? 'Generating...' : 'Generate Tasks'}
            </button>
          </form>

          {genTasks.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-500">
                  Selected {selectedGenIdx.length} of {genTasks.length} tasks
                </p>
                <button type="button" onClick={handleSaveSelectedTasks} className="btn-primary">
                  Save Selected Tasks
                </button>
              </div>
              {genTasks.map((t, idx) => {
                const checked = selectedGenIdx.includes(idx);
                return (
                  <div
                    key={idx}
                    className="flex items-start gap-3 rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-3.5"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedGenIdx((prev) =>
                          prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
                        )
                      }
                      className="mt-1"
                    />
                    <div className="flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <input
                          value={t.title}
                          onChange={(e) => {
                            const copy = [...genTasks];
                            copy[idx] = { ...t, title: e.target.value };
                            setGenTasks(copy);
                          }}
                          className="font-semibold text-sm bg-transparent text-slate-900 dark:text-white flex-1 focus:outline-none"
                        />
                        <Badge variant={t.priority}>{t.priority}</Badge>
                      </div>
                      <p className="text-xs text-slate-500">{t.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SMART ASSIGN */}
      {tab === 'assign' && (
        <div className="card-surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              placeholder='Optional instructions, e.g. "Divide work fairly based on React and Python skills"'
              value={assignInstructions}
              onChange={(e) => setAssignInstructions(e.target.value)}
              className="input-field flex-1"
            />
            <button type="button" onClick={handleSuggestAssignments} disabled={assignLoading} className="btn-primary ai-gradient">
              {assignLoading ? 'Analyzing Team...' : 'Suggest Task Assignments'}
            </button>
          </div>

          {assignResult && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">{assignResult.strategy_summary}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E6F3] dark:border-[#2D3158] uppercase text-slate-400">
                    <tr>
                      <th className="py-2 pr-3">Task</th>
                      <th className="py-2 pr-3">Recommended Member</th>
                      <th className="py-2">Reasoning</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5E6F3] dark:divide-[#2D3158]">
                    {(assignResult.assignments || []).map((a, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900 dark:text-white">{a.task_title}</td>
                        <td className="py-2.5 pr-3">
                          <select
                            value={a.recommended_user_id || ''}
                            onChange={(e) => {
                              const copy = [...assignResult.assignments];
                              copy[idx] = { ...a, recommended_user_id: e.target.value || null };
                              setAssignResult({ ...assignResult, assignments: copy });
                            }}
                            className="input-field py-1 text-xs"
                          >
                            <option value="">Unassigned</option>
                            {(activeProject?.members || []).map((m) => (
                              <option key={m.user_id} value={m.user_id}>
                                {m.user?.full_name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 text-slate-500">{a.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={handleApplyAssignments} className="btn-primary">
                  Approve & Apply Assignments
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: DEADLINE SCHEDULER */}
      {tab === 'deadlines' && (
        <div className="card-surface p-6 space-y-5">
          <div className="flex flex-col sm:flex-row items-end gap-3">
            <div className="flex-1 w-full">
              <label className="block text-xs font-semibold text-slate-500 mb-1">
                Target Project Submission Deadline
              </label>
              <input
                type="date"
                value={targetDeadline}
                onChange={(e) => setTargetDeadline(e.target.value)}
                className="input-field"
              />
            </div>
            <button type="button" onClick={handleSuggestDeadlines} disabled={deadlineLoading} className="btn-primary ai-gradient">
              {deadlineLoading ? 'Scheduling...' : 'Suggest Logical Deadlines'}
            </button>
          </div>

          {deadlineResult && (
            <div className="space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300">{deadlineResult.schedule_summary}</p>
              {(deadlineResult.warnings || []).map((w, i) => (
                <div key={i} className="rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-300 p-3 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" /> {w}
                </div>
              ))}
              <div className="space-y-2">
                {(deadlineResult.deadlines || []).map((d, i) => (
                  <div key={i} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-3 text-xs">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-white">{d.task_title}</p>
                      <p className="text-slate-500">{d.rationale}</p>
                    </div>
                    <span className="font-mono font-semibold text-[#6257E8] dark:text-[#A78BFA]">
                      {d.suggested_start_date || '—'} → {d.suggested_deadline}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex justify-end">
                <button type="button" onClick={handleApplyDeadlines} className="btn-primary">
                  Apply Schedule to Tasks
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: MEETING NOTES TO TASKS */}
      {tab === 'meeting' && (
        <div className="card-surface p-6 space-y-5">
          <form onSubmit={handleExtractMeetingNotes} className="space-y-4">
            <input
              type="text"
              value={meetingTitle}
              onChange={(e) => setMeetingTitle(e.target.value)}
              placeholder="Meeting Title"
              className="input-field"
            />
            <textarea
              rows={5}
              required
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              placeholder='Paste meeting notes, e.g. "Rahul will finish login by Friday. Priya will design the database. Aman will handle testing next week."'
              className="input-field"
            />
            <button type="submit" disabled={meetingLoading} className="btn-primary ai-gradient">
              {meetingLoading ? 'Extracting Action Items...' : 'Convert Meeting Notes to Tasks'}
            </button>
          </form>

          {meetingResult && (
            <div className="space-y-3 pt-2 border-t border-[#E5E6F3] dark:border-[#2D3158]">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{meetingResult.summary}</p>
              {(meetingResult.tasks || []).map((t, idx) => (
                <div key={idx} className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white">{t.title}</span>
                    <Badge variant={t.priority}>{t.priority}</Badge>
                  </div>
                  <p className="text-slate-500 mt-1">{t.description}</p>
                  <div className="mt-2 flex gap-4 text-slate-400">
                    <span>Assignee: {t.assigned_member_name || 'Unassigned'}</span>
                    <span>Deadline: {t.suggested_deadline || 'Unspecified'}</span>
                  </div>
                </div>
              ))}
              <div className="flex justify-end">
                <button type="button" onClick={handleSaveMeetingTasks} className="btn-primary">
                  Confirm & Create Tasks
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 7: RISKS & SUMMARY */}
      {tab === 'summary' && (
        <div className="card-surface p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">AI Risk Detection & Executive Summary</h2>
              <p className="text-xs text-slate-500">Analyzes real project metrics, overdue tasks, and team workload</p>
            </div>
            <button type="button" onClick={handleAnalyzeAndSummarize} disabled={summaryLoading} className="btn-primary ai-gradient">
              {summaryLoading ? 'Analyzing...' : 'Generate AI Risk & Summary Report'}
            </button>
          </div>

          {riskResult && (
            <div className="space-y-3">
              <p className="text-sm font-bold text-slate-900 dark:text-white">{riskResult.overall_health}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {(riskResult.risks || []).map((r, i) => (
                  <div key={i} className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-4 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{r.title}</span>
                      <Badge variant={r.severity}>{r.severity}</Badge>
                    </div>
                    <p className="text-xs text-slate-500">{r.description}</p>
                    <p className="text-xs font-medium text-[#6257E8] dark:text-[#A78BFA]">Next: {r.recommendation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {summaryResult && (
            <div className="rounded-2xl bg-[#F7F7FC] dark:bg-[#15162B] border border-[#E5E6F3] dark:border-[#2D3158] p-5 prose prose-sm dark:prose-invert max-w-none">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{summaryResult.summary_markdown}</ReactMarkdown>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
