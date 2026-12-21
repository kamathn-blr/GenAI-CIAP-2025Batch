import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { sessionApi, groupApi } from '../services/api';
import { Calendar, Plus, Video, Users } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function SessionsPage() {
  const { isAuthenticated } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    group_id: '',
    title: '',
    description: '',
    scheduled_start: '',
    duration_minutes: '60',
    meeting_link: 'https://meet.google.com/new',
  });
  const [submitting, setSubmitting] = useState(false);

  const fetchSessions = async () => {
    try {
      setLoading(true);
      const [sessRes, grpRes] = await Promise.all([
        sessionApi.list(),
        isAuthenticated ? groupApi.list({ my_groups: 'true' }) : Promise.resolve({ success: false }),
      ]);
      if (sessRes.success) setSessions(sessRes.sessions || []);
      if (grpRes.success) {
        setGroups(grpRes.groups || []);
        if (grpRes.groups?.length > 0) {
          setForm((prev) => ({ ...prev, group_id: grpRes.groups[0].id }));
        }
      }
    } catch (err) {
      toast.error('Failed to load study sessions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, [isAuthenticated]);

  const handleRsvp = async (sessionId, status) => {
    if (!isAuthenticated) {
      toast.error('Please log in to RSVP');
      return;
    }

    try {
      const res = await sessionApi.rsvp(sessionId, { status });
      if (res.success) {
        toast.success(`RSVP updated: ${status}`);
        setSessions((prev) =>
          prev.map((s) => (s.id === sessionId ? { ...s, user_rsvp: res.status } : s))
        );
      }
    } catch (err) {
      toast.error('RSVP failed');
    }
  };

  const handleCreateSession = async (e) => {
    e.preventDefault();
    if (!form.group_id || !form.title.trim() || !form.scheduled_start) {
      toast.error('Please select a group and provide session title and start time');
      return;
    }

    try {
      setSubmitting(true);
      const res = await sessionApi.create(form);
      if (res.success) {
        toast.success('Study session scheduled!');
        setModalOpen(false);
        fetchSessions();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to schedule session');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Collaborative Study Sessions
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Join live scheduled peer reviews and problem-solving video meetings.
          </p>
        </div>

        {isAuthenticated && groups.length > 0 && (
          <button
            onClick={() => setModalOpen(true)}
            className="px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center gap-2 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Schedule Study Session
          </button>
        )}
      </div>

      {loading ? (
        <LoadingSpinner text="Retrieving scheduled sessions..." />
      ) : sessions.length === 0 ? (
        <div className="text-center py-16 bg-zinc-950 rounded-3xl border border-zinc-800 p-8">
          <Calendar className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-white">No upcoming study sessions</h3>
          <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
            Schedule a session for your study circle to review questions and prepare for examinations.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="bg-zinc-950 rounded-3xl border border-zinc-800/80 p-6 flex flex-col justify-between hover:border-lime-400/40 transition-all"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge variant="lime" size="xs">{s.group_name}</Badge>
                  <span className="text-[10px] font-bold uppercase text-lime-400">
                    {new Date(s.scheduled_start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                  </span>
                </div>

                <h3 className="text-base font-bold text-white mb-1.5">{s.title}</h3>
                <p className="text-xs text-zinc-400 line-clamp-2 mb-4">
                  {s.description || 'Live peer problem solving and exam prep.'}
                </p>

                <div className="text-[11px] text-zinc-500 mb-4 flex items-center justify-between">
                  <span>Duration: {s.duration_minutes} mins</span>
                  <span>Hosted by: {s.creator_name}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between gap-2">
                <button
                  onClick={() => handleRsvp(s.id, 'going')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    s.user_rsvp === 'going'
                      ? 'bg-lime-400 text-black'
                      : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white'
                  }`}
                >
                  Going ({s.going_count || 1})
                </button>

                {s.meeting_link && (
                  <a
                    href={s.meeting_link}
                    target="_blank"
                    rel="noreferrer"
                    className="px-4 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border border-zinc-800"
                  >
                    <Video className="w-3.5 h-3.5 text-lime-400" />
                    Join Call
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Schedule Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Live Study Session">
        <form onSubmit={handleCreateSession} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Study Circle *</label>
            <select
              value={form.group_id}
              onChange={(e) => setForm({ ...form, group_id: e.target.value })}
              className="w-full px-3 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name} ({g.subject})</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Session Title *</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-4 py-2.5 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white focus:border-lime-400"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={form.scheduled_start}
                onChange={(e) => setForm({ ...form, scheduled_start: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-300 mb-1.5">Duration (mins)</label>
              <input
                type="number"
                value={form.duration_minutes}
                onChange={(e) => setForm({ ...form, duration_minutes: e.target.value })}
                className="w-full px-3 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-300 mb-1.5">Meeting Link</label>
            <input
              type="url"
              value={form.meeting_link}
              onChange={(e) => setForm({ ...form, meeting_link: e.target.value })}
              placeholder="https://meet.google.com/..."
              className="w-full px-4 py-2 text-xs bg-zinc-950 border border-zinc-800 rounded-xl text-white"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {submitting ? 'Scheduling...' : 'Schedule Session'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
