import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
import { groupApi, sessionApi, resourceApi } from '../services/api';
import {
  Users,
  BookOpen,
  Calendar,
  Sparkles,
  ArrowRight,
  PlusCircle,
  Download,
  GraduationCap,
} from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export default function DashboardPage() {
  const { user } = useAuth();
  const [myGroups, setMyGroups] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [recentResources, setRecentResources] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const [groupsRes, sessionsRes, resourcesRes] = await Promise.all([
          groupApi.list({ my_groups: 'true' }),
          sessionApi.list(),
          resourceApi.list(),
        ]);

        if (groupsRes.success) setMyGroups(groupsRes.groups || []);
        if (sessionsRes.success) setSessions(sessionsRes.sessions || []);
        if (resourcesRes.success) setRecentResources((resourcesRes.resources || []).slice(0, 4));
      } catch (err) {
        console.warn('Dashboard fetch warning:', err.message);
      } finally {
        setLoading(false);
      }
    }
    loadDashboard();
  }, []);

  if (loading) {
    return <LoadingSpinner text="Loading your student workspace..." />;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Student Welcome Card */}
      <div className="bg-zinc-950 border border-zinc-800 rounded-3xl p-6 sm:p-8 mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xl">
        <div className="flex items-center gap-4">
          <img
            src={user?.avatar_url || `https://api.dicebear.com/7.x/initials/svg?seed=${user?.full_name}`}
            alt={user?.full_name}
            className="w-16 h-16 rounded-2xl object-cover ring-2 ring-lime-400/30"
          />
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-lime-400/10 text-lime-400 border border-lime-400/20">
                {user?.college || 'University Student'}
              </span>
              <span className="text-xs text-zinc-400">
                Semester {user?.semester || 1} • {user?.branch || 'Engineering'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-white">
              Hello, {user?.full_name}!
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1 max-w-xl">
              Collaborate with your study groups, exchange revision notes, and join live study sessions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/create-group"
            className="px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center gap-2"
          >
            <PlusCircle className="w-4 h-4" />
            Create Study Group
          </Link>
          <Link
            to="/groups"
            className="px-4 py-2.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 font-bold text-xs rounded-xl transition-all"
          >
            Explore All Groups
          </Link>
        </div>
      </div>

      {/* 3 Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-zinc-950 border border-zinc-800/80 p-5 rounded-2xl">
          <div className="w-10 h-10 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-3">
            <Users className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-white">{myGroups.length}</div>
          <div className="text-xs font-semibold text-zinc-400 mt-0.5">Enrolled Study Groups</div>
        </div>

        <div className="bg-zinc-950 border border-zinc-800/80 p-5 rounded-2xl">
          <div className="w-10 h-10 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-3">
            <Calendar className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-white">{sessions.length}</div>
          <div className="text-xs font-semibold text-zinc-400 mt-0.5">Upcoming Study Sessions</div>
        </div>

        <div className="bg-zinc-950 border border-zinc-800/80 p-5 rounded-2xl">
          <div className="w-10 h-10 rounded-xl bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center mb-3">
            <BookOpen className="w-5 h-5" />
          </div>
          <div className="text-2xl font-black text-white">{recentResources.length}</div>
          <div className="text-xs font-semibold text-zinc-400 mt-0.5">Course Resources Available</div>
        </div>
      </div>

      {/* Main Grid: My Groups & Upcoming Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column (2 Cols): Enrolled Groups */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-zinc-950 border border-zinc-800/80 rounded-3xl p-6">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="text-base font-bold text-white">My Active Study Groups</h2>
                <p className="text-xs text-zinc-400">Course circles with active messaging, notes & discussions</p>
              </div>
              <Link to="/groups" className="text-xs font-bold text-lime-400 hover:underline flex items-center gap-1">
                View All <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {myGroups.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-zinc-800 rounded-2xl p-6">
                <Users className="w-8 h-8 text-zinc-600 mx-auto mb-2" />
                <p className="text-xs font-bold text-zinc-300">You haven't joined any study groups yet.</p>
                <p className="text-[11px] text-zinc-500 mb-4 mt-0.5">
                  Browse public subject circles or create one for your course.
                </p>
                <Link
                  to="/groups"
                  className="inline-flex px-4 py-2 bg-lime-400 text-black font-extrabold text-xs rounded-xl shadow-sm"
                >
                  Browse Groups
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {myGroups.map((group) => (
                  <Link
                    key={group.id}
                    to={`/groups/${group.id}`}
                    className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800 hover:border-lime-500/40 transition-all flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <Badge variant="lime" size="xs">{group.subject}</Badge>
                        <span className="text-[11px] text-zinc-400 font-medium flex items-center gap-1">
                          <Users className="w-3 h-3" /> {group.member_count || 1}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-white group-hover:text-lime-400 transition-colors line-clamp-1">
                        {group.name}
                      </h3>
                      <p className="text-xs text-zinc-400 line-clamp-2 mt-1">
                        {group.description || 'Collaborative study circle for coursework & exam prep.'}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs font-bold text-lime-400">
                      <span>Open Workspace</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent Resources */}
          <div className="bg-zinc-950 border border-zinc-800/80 rounded-3xl p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h2 className="text-base font-bold text-white">Shared Academic Resources</h2>
                <p className="text-xs text-zinc-400">Peer-curated lecture notes, cheatsheets, and question papers</p>
              </div>
              <Link to="/resources" className="text-xs font-bold text-lime-400 hover:underline flex items-center gap-1">
                Resource Library <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {recentResources.length === 0 ? (
              <p className="text-xs text-zinc-500 text-center py-6">No materials uploaded yet.</p>
            ) : (
              <div className="space-y-3">
                {recentResources.map((res) => (
                  <div
                    key={res.id}
                    className="p-3.5 rounded-2xl bg-zinc-900/40 border border-zinc-800/80 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-lime-400/10 text-lime-400 border border-lime-400/20 flex items-center justify-center font-black text-[10px] uppercase">
                        DOC
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-white line-clamp-1">{res.title}</h4>
                        <p className="text-[11px] text-zinc-400">
                          {res.subject} • Sem {res.semester} • By {res.uploader_name}
                        </p>
                      </div>
                    </div>

                    <button type="button" onClick={() => resourceApi.download(res.id).catch((err) => toast.error(err.message || 'Download failed.'))}
                      className="p-2 text-lime-400 hover:bg-lime-400/10 rounded-xl transition-colors"
                      title="Download Material"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Sessions & AI Quick Link */}
        <div className="space-y-6">
          <div className="bg-zinc-950 border border-zinc-800/80 rounded-3xl p-6">
            <h2 className="text-base font-bold text-white mb-1">Study Sessions</h2>
            <p className="text-xs text-zinc-400 mb-4">Live video problem-solving & reviews</p>

            {sessions.length === 0 ? (
              <p className="text-xs text-zinc-500 py-6 text-center">No sessions scheduled currently.</p>
            ) : (
              <div className="space-y-3">
                {sessions.slice(0, 3).map((s) => (
                  <div key={s.id} className="p-4 rounded-2xl bg-zinc-900/60 border border-zinc-800/80">
                    <span className="text-[10px] font-bold uppercase text-lime-400 block mb-1">
                      {new Date(s.scheduled_start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                    <h4 className="text-xs font-bold text-white mb-1">{s.title}</h4>
                    <p className="text-[11px] text-zinc-400 mb-3">{s.duration_minutes} min • {s.going_count || 1} attending</p>
                    {s.meeting_link && (
                      <a
                        href={s.meeting_link}
                        target="_blank"
                        rel="noreferrer"
                        className="block w-full text-center py-2 bg-lime-400 hover:bg-lime-300 text-black rounded-xl text-xs font-extrabold transition-all"
                      >
                        Join Video Meeting
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-zinc-950 border border-zinc-800/80 rounded-3xl p-6">
            <div className="flex items-center gap-2 text-lime-400 font-extrabold text-sm mb-2">
              <Sparkles className="w-4 h-4" />
              AI Study Assistant
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed mb-4">
              Need clarity on a difficult concept? Get concise explanations and exam tips powered by Google Gemini.
            </p>
            <Link
              to="/ai-tutor"
              className="w-full py-2.5 bg-zinc-900 hover:bg-zinc-800 text-white border border-zinc-800 text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors"
            >
              Ask AI Assistant
              <ArrowRight className="w-3.5 h-3.5 text-lime-400" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
