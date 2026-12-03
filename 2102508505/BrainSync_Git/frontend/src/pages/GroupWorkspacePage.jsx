import { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  groupApi,
  chatApi,
  discussionApi,
  resourceApi,
  sessionApi,
} from '../services/api';
import {
  Users,
  MessageSquare,
  HelpCircle,
  BookOpen,
  Calendar,
  Send,
  Plus,
  Download,
  ThumbsUp,
  Video,
  KeyRound,
  CheckCircle2,
  Copy,
  Check,
  ArrowLeft,
  LogOut,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function GroupWorkspacePage() {
  const { groupId } = useParams();
  const { user, isAuthenticated } = useAuth();
  const [group, setGroup] = useState(null);
  const [activeTab, setActiveTab] = useState('chat');
  const [loading, setLoading] = useState(true);

  // Chat
  const [messages, setMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const chatBottomRef = useRef(null);

  // Discussions
  const [discussions, setDiscussions] = useState([]);
  const [selectedThread, setSelectedThread] = useState(null);
  const [askModalOpen, setAskModalOpen] = useState(false);
  const [qTitle, setQTitle] = useState('');
  const [qContent, setQContent] = useState('');
  const [replyText, setReplyText] = useState('');

  // Resources
  const [resources, setResources] = useState([]);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    resource_type: 'notes',
    semester: '1',
    description: '',
  });
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);

  // Sessions
  const [sessions, setSessions] = useState([]);
  const [sessionModalOpen, setSessionModalOpen] = useState(false);
  const [sessionForm, setSessionForm] = useState({
    title: '',
    scheduled_start: '',
    duration_minutes: '60',
    meeting_link: 'https://meet.google.com/new',
  });

  const [copiedCode, setCopiedCode] = useState(false);
  const [joinCodeModalOpen, setJoinCodeModalOpen] = useState(false);
  const [joinInviteCode, setJoinInviteCode] = useState('');
  const [joiningGroup, setJoiningGroup] = useState(false);

  const fetchGroup = async () => {
    try {
      setLoading(true);
      const res = await groupApi.getById(groupId);
      if (res.success) setGroup(res.group);
    } catch (err) {
      toast.error('Failed to load group workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroup();
  }, [groupId]);

  useEffect(() => {
    if (!groupId || !group?.is_member) return;
    if (activeTab === 'chat') {
      chatApi.getMessages(groupId).then((res) => {
        if (res.success) {
          setMessages(res.messages || []);
          setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
        }
      });
    } else if (activeTab === 'discussions') {
      discussionApi.list(groupId).then((res) => {
        if (res.success) setDiscussions(res.discussions || []);
      });
    } else if (activeTab === 'resources') {
      resourceApi.list({ group_id: groupId }).then((res) => {
        if (res.success) setResources(res.resources || []);
      });
    } else if (activeTab === 'sessions') {
      sessionApi.list({ groupId }).then((res) => {
        if (res.success) setSessions(res.sessions || []);
      });
    }
  }, [groupId, activeTab, group?.is_member]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    try {
      setSendingMsg(true);
      const res = await chatApi.sendMessage(groupId, { message: chatInput.trim() });
      if (res.success) {
        setMessages((prev) => [...prev, res.message]);
        setChatInput('');
        setTimeout(() => chatBottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send message');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!qTitle.trim() || !qContent.trim()) return;

    try {
      const res = await discussionApi.create(groupId, { title: qTitle, content: qContent });
      if (res.success) {
        toast.success('Question posted!');
        setDiscussions((prev) => [res.discussion, ...prev]);
        setAskModalOpen(false);
        setQTitle('');
        setQContent('');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to post question');
    }
  };

  const handleAddReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !selectedThread) return;

    try {
      const res = await discussionApi.addReply(selectedThread.id, { content: replyText.trim() });
      if (res.success) {
        toast.success('Reply submitted.');
        setSelectedThread((prev) => ({
          ...prev,
          replies: [...(prev.replies || []), res.reply],
          reply_count: (prev.reply_count || 0) + 1,
        }));
        setReplyText('');
      }
    } catch (err) {
      toast.error('Failed to post reply');
    }
  };

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!joinInviteCode.trim()) return;
    try {
      setJoiningGroup(true);
      const res = await groupApi.joinByCode({ invite_code: joinInviteCode.trim() });
      if (res.success) {
        toast.success(res.message || 'Joined group successfully!');
        setJoinCodeModalOpen(false);
        setJoinInviteCode('');
        fetchGroup();
      }
    } catch (err) {
      toast.error(err.message || 'Invalid or expired invitation code.');
    } finally {
      setJoiningGroup(false);
    }
  };

  const handleJoinPublicGroup = async () => {
    if (!isAuthenticated) {
      toast.error('Please log in with your student account to join this circle.');
      return;
    }
    try {
      setJoiningGroup(true);
      const res = await groupApi.joinPublic(groupId);
      if (res.success) {
        toast.success(res.message || 'Joined study circle successfully!');
        fetchGroup();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to join group');
    } finally {
      setJoiningGroup(false);
    }
  };

  const handleDownloadResource = async (id) => {
    if (!isAuthenticated) {
      toast.error('Please log in with your student account to download resources');
      return;
    }
    try {
      await resourceApi.download(id);
    } catch (err) {
      toast.error(err.message || 'Download failed');
    }
  };

  const handleAcceptReply = async (replyId) => {
    try {
      const res = await discussionApi.acceptReply(selectedThread.id, replyId);
      if (res.success) {
        toast.success('Solution marked as accepted!');
        setSelectedThread((prev) => ({
          ...prev,
          ...res.discussion,
          is_resolved: true,
          accepted_reply_id: replyId,
          replies: (prev?.replies || []).map((rep) =>
            rep.id === replyId ? { ...rep, is_accepted: true } : { ...rep, is_accepted: false }
          ),
        }));
        setDiscussions((prev) =>
          prev.map((d) => (d.id === selectedThread.id ? { ...d, is_resolved: true } : d))
        );
      }
    } catch (err) {
      toast.error(err.message || 'Only question author can accept solution');
    }
  };

  const handleUploadResource = async (e) => {
    e.preventDefault();
    if (!uploadForm.title.trim()) return;

    try {
      setUploading(true);
      const fd = new FormData();
      fd.append('title', uploadForm.title);
      fd.append('subject', group.subject);
      fd.append('semester', uploadForm.semester);
      fd.append('resource_type', uploadForm.resource_type);
      fd.append('description', uploadForm.description);
      fd.append('group_id', groupId);
      if (selectedFile) fd.append('file', selectedFile);

      const res = await resourceApi.upload(fd);
      if (res.success) {
        toast.success('Resource uploaded to circle!');
        setResources((prev) => [res.resource, ...prev]);
        setUploadModalOpen(false);
        setUploadForm({ title: '', resource_type: 'notes', semester: '1', description: '' });
        setSelectedFile(null);
      }
    } catch (err) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleVote = async (resId) => {
    try {
      const res = await resourceApi.vote(resId);
      if (res.success) {
        setResources((prev) =>
          prev.map((r) => (r.id === resId ? { ...r, upvotes_count: res.upvotes_count, has_voted: res.has_voted } : r))
        );
      }
    } catch (err) {
      toast.error('Vote failed');
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    try {
      const res = await sessionApi.create({ ...sessionForm, group_id: groupId });
      if (res.success) {
        toast.success('Study session scheduled!');
        setSessions((prev) => [...prev, res.session]);
        setSessionModalOpen(false);
      }
    } catch (err) {
      toast.error('Failed to schedule session');
    }
  };

  const handleRsvp = async (sessionId, status) => {
    try {
      const res = await sessionApi.rsvp(sessionId, { status });
      if (res.success) {
        toast.success(`RSVP: ${status}`);
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, user_rsvp: res.status } : s))
        );
      }
    } catch (err) {
      toast.error('RSVP failed');
    }
  };

  const handleLeaveGroup = async () => {
    if (!window.confirm('Are you sure you want to leave this study group?')) return;
    try {
      const res = await groupApi.leave(groupId);
      if (res.success) {
        toast.success('You have left the study circle.');
        fetchGroup();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to leave group');
    }
  };

  const handleCopyCode = () => {
    if (!group?.invite_code) return;
    navigator.clipboard.writeText(group.invite_code);
    setCopiedCode(true);
    toast.success('Invite code copied!');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  if (loading || !group) {
    return <LoadingSpinner text="Opening study workspace..." />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      {/* Group Header Card */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 mb-6 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <Link to="/groups" className="p-2 bg-zinc-900 border border-zinc-800 rounded-xl text-zinc-400 hover:text-white mt-1">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                <Badge variant="lime" size="xs">{group.subject}</Badge>
                {group.invite_code && (
                  <button
                    onClick={handleCopyCode}
                    className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white flex items-center gap-1.5"
                    title="Click to copy invite code"
                  >
                    <KeyRound className="w-3 h-3 text-lime-400" />
                    <span>Code: {group.invite_code}</span>
                    {copiedCode ? <Check className="w-3 h-3 text-lime-400" /> : <Copy className="w-3 h-3 text-zinc-500" />}
                  </button>
                )}
                <span className="text-xs text-zinc-400 font-semibold flex items-center gap-1">
                  <Users className="w-3.5 h-3.5" /> {group.member_count || 1} Members
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-white">{group.name}</h1>
              <p className="text-xs text-zinc-400 mt-1 max-w-2xl">{group.description}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {!group.is_member ? (
              group.is_private ? (
                <button
                  onClick={() => setJoinCodeModalOpen(true)}
                  className="px-4 py-2 bg-zinc-900 border border-zinc-800 hover:border-lime-400/50 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5 text-lime-400" />
                  Enter Invite Code
                </button>
              ) : (
                <button
                  onClick={handleJoinPublicGroup}
                  disabled={joiningGroup}
                  className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Users className="w-3.5 h-3.5" />
                  {joiningGroup ? 'Joining Circle...' : 'Join Study Circle'}
                </button>
              )
            ) : (
              !group.is_creator && (
                <button
                  onClick={handleLeaveGroup}
                  className="px-3 py-1.5 text-xs font-bold text-rose-400 hover:bg-rose-500/10 border border-rose-500/20 rounded-xl transition-all"
                >
                  Leave Circle
                </button>
              )
            )}
          </div>
        </div>

        {/* Workspace Tab Bar */}
        <div className="flex items-center gap-2 mt-8 border-t border-zinc-800/80 pt-4 overflow-x-auto">
          {[
            { id: 'chat', label: 'Group Chat', icon: MessageSquare },
            { id: 'discussions', label: 'Academic Q&A', icon: HelpCircle },
            { id: 'resources', label: 'Group Resources', icon: BookOpen },
            { id: 'sessions', label: 'Study Sessions', icon: Calendar },
            { id: 'members', label: `Members (${group.member_count || 1})`, icon: Users },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  setSelectedThread(null);
                }}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-lime-400 text-black shadow-md shadow-lime-400/20'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {!group.is_member && activeTab !== 'members' ? (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-8 sm:p-12 text-center shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-lime-400/10 border border-lime-400/20 text-lime-400 flex items-center justify-center mx-auto mb-4">
            <Users className="w-7 h-7" />
          </div>
          <h3 className="text-lg font-black text-white mb-2">Join This Study Circle</h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto mb-6 leading-relaxed">
            {group.is_private
              ? 'This is a private student group. Enter the invite code shared by the circle creator to access chat, notes, and study sessions.'
              : 'Become a member of this study circle to participate in group messaging, ask and answer academic questions, upload study guides, and join live study sessions.'}
          </p>
          {group.is_private ? (
            <button
              onClick={() => setJoinCodeModalOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all"
            >
              <KeyRound className="w-4 h-4" />
              Enter Invite Code
            </button>
          ) : isAuthenticated ? (
            <button
              onClick={handleJoinPublicGroup}
              disabled={joiningGroup}
              className="inline-flex items-center gap-2 px-6 py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all disabled:opacity-50"
            >
              <Users className="w-4 h-4" />
              {joiningGroup ? 'Joining Circle...' : 'Join Study Circle'}
            </button>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-2 px-6 py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-lg shadow-lime-400/20 transition-all"
            >
              Log In to Join
            </Link>
          )}
        </div>
      ) : (
        <>

      {/* Tab 1: Live Chat */}
      {activeTab === 'chat' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl shadow-xl flex flex-col h-[600px] overflow-hidden">
          <div className="flex-1 p-5 overflow-y-auto space-y-4">
            {messages.length === 0 ? (
              <div className="text-center py-24 text-zinc-500 text-xs">
                <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-30 text-lime-400" />
                No messages yet. Send a greeting to your study circle members!
              </div>
            ) : (
              messages.map((m) => {
                const isMe = m.sender_id === user?.id;
                return (
                  <div key={m.id} className={`flex items-start gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                    <img
                      src={m.sender_avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${m.sender_name}`}
                      alt={m.sender_name}
                      className="w-8 h-8 rounded-full object-cover ring-1 ring-zinc-700"
                    />
                    <div className={`max-w-md ${isMe ? 'items-end' : ''}`}>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-[11px] font-bold text-zinc-300">{m.sender_name}</span>
                        <span className="text-[10px] text-zinc-500">
                          {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div
                        className={`p-3 rounded-2xl text-xs leading-relaxed ${
                          isMe
                            ? 'bg-lime-400 text-black font-medium rounded-tr-none'
                            : 'bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-tl-none'
                        }`}
                      >
                        {m.message}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={chatBottomRef} />
          </div>

          <form onSubmit={handleSendMessage} className="p-3 border-t border-zinc-800 bg-zinc-950 flex items-center gap-2">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Write a message to your study circle..."
              className="flex-1 px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
            />
            <button
              type="submit"
              disabled={sendingMsg || !chatInput.trim()}
              className="p-2.5 bg-lime-400 hover:bg-lime-300 text-black rounded-xl transition-all disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Tab 2: Q&A Discussions */}
      {activeTab === 'discussions' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          {!selectedThread ? (
            <div>
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-base font-bold text-white">Academic Q&A Threads</h3>
                  <p className="text-xs text-zinc-400">Ask questions and mark peer-verified solutions</p>
                </div>
                <button
                  onClick={() => setAskModalOpen(true)}
                  className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
                >
                  <Plus className="w-3.5 h-3.5" /> Ask Question
                </button>
              </div>

              {discussions.length === 0 ? (
                <div className="text-center py-16 text-zinc-500 text-xs">
                  <HelpCircle className="w-8 h-8 mx-auto mb-2 opacity-30 text-lime-400" />
                  No questions asked yet. Post the first doubt for this subject!
                </div>
              ) : (
                <div className="space-y-3">
                  {discussions.map((d) => (
                    <div
                      key={d.id}
                      onClick={async () => {
                        const res = await discussionApi.getById(d.id);
                        if (res.success) setSelectedThread(res.discussion);
                      }}
                      className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 hover:border-lime-400/40 transition-all cursor-pointer flex items-center justify-between"
                    >
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          {d.is_resolved ? (
                            <Badge variant="emerald" size="xs">Resolved</Badge>
                          ) : (
                            <Badge variant="amber" size="xs">Open</Badge>
                          )}
                          <span className="text-[11px] text-zinc-500">By {d.author_name}</span>
                        </div>
                        <h4 className="text-sm font-bold text-white">{d.title}</h4>
                        <p className="text-xs text-zinc-400 line-clamp-1 mt-0.5">{d.content}</p>
                      </div>

                      <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-400">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{d.reply_count || 0}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div>
              <button
                onClick={() => setSelectedThread(null)}
                className="text-xs font-bold text-lime-400 hover:underline flex items-center gap-1.5 mb-4"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to All Questions
              </button>

              <div className="p-6 rounded-2xl bg-zinc-900/60 border border-zinc-800 mb-6">
                <div className="flex items-center gap-2 mb-2">
                  {selectedThread.is_resolved ? (
                    <Badge variant="emerald" size="xs">Resolved</Badge>
                  ) : (
                    <Badge variant="amber" size="xs">Open Question</Badge>
                  )}
                  <span className="text-xs text-zinc-400">Asked by {selectedThread.author_name}</span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2">{selectedThread.title}</h3>
                <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">{selectedThread.content}</p>
              </div>

              {/* Replies */}
              <div className="space-y-4 mb-6">
                <h4 className="text-xs font-bold uppercase text-zinc-400">
                  Answers ({selectedThread.replies?.length || 0})
                </h4>
                {selectedThread.replies?.map((rep) => (
                  <div
                    key={rep.id}
                    className={`p-4 rounded-2xl border transition-all ${
                      rep.is_accepted
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-zinc-800 bg-zinc-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{rep.author_name}</span>
                        {rep.is_accepted && (
                          <Badge variant="emerald" size="xs">
                            <CheckCircle2 className="w-3 h-3 mr-1" /> Accepted Solution
                          </Badge>
                        )}
                      </div>

                      {!selectedThread.is_resolved && (
                        <button
                          onClick={() => handleAcceptReply(rep.id)}
                          className="px-2.5 py-1 text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/10 rounded-lg flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Mark Accepted
                        </button>
                      )}
                    </div>
                    <p className="text-xs text-zinc-300 leading-relaxed">{rep.content}</p>
                  </div>
                ))}
              </div>

              {/* Reply Form */}
              <form onSubmit={handleAddReply} className="flex gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Contribute your solution or explanation..."
                  className="flex-1 px-4 py-2.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim()}
                  className="px-5 py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl transition-all disabled:opacity-40"
                >
                  Post Answer
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Group Resources */}
      {activeTab === 'resources' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-bold text-white">Group Study Materials</h3>
              <p className="text-xs text-zinc-400">Notes and exam papers shared within this study group</p>
            </div>
            <button
              onClick={() => setUploadModalOpen(true)}
              className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" /> Upload Material
            </button>
          </div>

          {resources.length === 0 ? (
            <div className="text-center py-16 text-zinc-500 text-xs">
              <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-30 text-lime-400" />
              No resources uploaded to this circle yet. Upload the first note!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {resources.map((res) => (
                <div key={res.id} className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <Badge variant="lime" size="xs">{res.resource_type}</Badge>
                      <span className="text-[11px] text-zinc-500">Sem {res.semester}</span>
                    </div>
                    <h4 className="text-sm font-bold text-white mb-1 line-clamp-1">{res.title}</h4>
                    <p className="text-xs text-zinc-400 line-clamp-2 mb-4">{res.description}</p>
                  </div>

                  <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
                    <button
                      onClick={() => handleVote(res.id)}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                        res.has_voted ? 'bg-lime-400/20 text-lime-400' : 'bg-zinc-800 text-zinc-300 hover:text-white'
                      }`}
                    >
                      <ThumbsUp className="w-3.5 h-3.5" />
                      <span>{res.upvotes_count || 0}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDownloadResource(res.id)}
                      className="px-3.5 py-1.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl flex items-center gap-1.5 shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Study Sessions */}
      {activeTab === 'sessions' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-base font-bold text-white">Live Study Sessions</h3>
              <p className="text-xs text-zinc-400">Coordinate peer lectures and problem solving</p>
            </div>
            <button
              onClick={() => setSessionModalOpen(true)}
              className="px-4 py-2 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md flex items-center gap-2"
            >
              <Plus className="w-3.5 h-3.5" /> Schedule Session
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {sessions.map((s) => (
              <div key={s.id} className="p-5 rounded-2xl bg-zinc-900/60 border border-zinc-800 flex flex-col justify-between">
                <div>
                  <span className="text-[10px] font-bold uppercase text-lime-400 block mb-1">
                    {new Date(s.scheduled_start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                  <h4 className="text-sm font-bold text-white mb-1">{s.title}</h4>
                  <p className="text-xs text-zinc-400 mb-4">{s.duration_minutes} min • {s.going_count || 1} attending</p>
                </div>

                <div className="pt-3 border-t border-zinc-800 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleRsvp(s.id, 'going')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold ${
                      s.user_rsvp === 'going' ? 'bg-lime-400 text-black' : 'bg-zinc-800 text-zinc-300'
                    }`}
                  >
                    Going ({s.going_count || 1})
                  </button>

                  {s.meeting_link && (
                    <a
                      href={s.meeting_link}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5 text-lime-400" />
                      Meet Link
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Members */}
      {activeTab === 'members' && (
        <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-xl">
          <h3 className="text-base font-bold text-white mb-4">Enrolled Group Members</h3>
          <div className="divide-y divide-zinc-800/80">
            {group.members?.map((m) => (
              <div key={m.id} className="py-3.5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={m.user?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${m.user?.full_name}`}
                    alt={m.user?.full_name}
                    className="w-9 h-9 rounded-full object-cover ring-1 ring-zinc-700"
                  />
                  <div>
                    <h4 className="text-xs font-bold text-white">{m.user?.full_name || 'Student'}</h4>
                    <p className="text-[11px] text-zinc-400">
                      {m.user?.college || 'University'} • Sem {m.user?.semester || 1}
                    </p>
                  </div>
                </div>

                <Badge variant={m.role === 'admin' ? 'lime' : 'zinc'} size="xs">
                  {m.role === 'admin' ? 'Group Creator' : 'Member'}
                </Badge>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}

      {/* Ask Question Modal */}
      <Modal isOpen={askModalOpen} onClose={() => setAskModalOpen(false)} title="Ask a Study Group Question">
        <form onSubmit={handleAskQuestion} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Question Title *</label>
            <input
              type="text"
              required
              value={qTitle}
              onChange={(e) => setQTitle(e.target.value)}
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Details & Concepts *</label>
            <textarea
              rows={4}
              required
              value={qContent}
              onChange={(e) => setQContent(e.target.value)}
              placeholder="Provide context and explain where you are stuck..."
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md"
          >
            Post Question
          </button>
        </form>
      </Modal>

      {/* Upload Resource Modal */}
      <Modal isOpen={uploadModalOpen} onClose={() => setUploadModalOpen(false)} title="Upload Learning Resource">
        <form onSubmit={handleUploadResource} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Resource Title *</label>
            <input
              type="text"
              required
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Type</label>
              <select
                value={uploadForm.resource_type}
                onChange={(e) => setUploadForm({ ...uploadForm, resource_type: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              >
                <option value="notes">Lecture Notes</option>
                <option value="past_paper">Past Paper</option>
                <option value="cheatsheet">Cheatsheet</option>
                <option value="assignment">Assignment</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Semester</label>
              <select
                value={uploadForm.semester}
                onChange={(e) => setUploadForm({ ...uploadForm, semester: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              >
                {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                  <option key={s} value={s}>Semester {s}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">File (PDF, Doc, Image)</label>
            <input
              type="file"
              onChange={(e) => setSelectedFile(e.target.files[0])}
              className="w-full text-xs text-zinc-400 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-zinc-800 file:text-lime-400 hover:file:bg-zinc-700"
            />
          </div>
          <button
            type="submit"
            disabled={uploading}
            className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md disabled:opacity-50"
          >
            {uploading ? 'Uploading...' : 'Publish Resource'}
          </button>
        </form>
      </Modal>

      {/* Schedule Session Modal */}
      <Modal isOpen={sessionModalOpen} onClose={() => setSessionModalOpen(false)} title="Schedule Study Session">
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Session Title *</label>
            <input
              type="text"
              required
              value={sessionForm.title}
              onChange={(e) => setSessionForm({ ...sessionForm, title: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={sessionForm.scheduled_start}
                onChange={(e) => setSessionForm({ ...sessionForm, scheduled_start: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Duration (mins)</label>
              <input
                type="number"
                value={sessionForm.duration_minutes}
                onChange={(e) => setSessionForm({ ...sessionForm, duration_minutes: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Meeting URL</label>
            <input
              type="url"
              value={sessionForm.meeting_link}
              onChange={(e) => setSessionForm({ ...sessionForm, meeting_link: e.target.value })}
              placeholder="https://meet.google.com/..."
              className="w-full px-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md"
          >
            Confirm & Schedule
          </button>
        </form>
      </Modal>
      {/* Join By Code Modal */}
      <Modal isOpen={joinCodeModalOpen} onClose={() => setJoinCodeModalOpen(false)} title="Join Circle with Invite Code">
        <form onSubmit={handleJoinByCode} className="space-y-4">
          <p className="text-xs text-zinc-400">
            Enter the 6-character invitation code provided by the group creator.
          </p>
          <div>
            <input
              type="text"
              maxLength={6}
              required
              value={joinInviteCode}
              onChange={(e) => setJoinInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. K9X4M2"
              className="w-full text-center tracking-widest text-lg font-mono font-black uppercase px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-lime-400 focus:border-lime-400"
            />
          </div>
          <button
            type="submit"
            disabled={joiningGroup}
            className="w-full py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {joiningGroup ? 'Verifying...' : 'Join Study Circle'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
