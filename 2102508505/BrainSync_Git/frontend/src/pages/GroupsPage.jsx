import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { groupApi } from '../services/api';
import { Users, Search, PlusCircle, KeyRound, Lock, Globe, ArrowRight } from 'lucide-react';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export default function GroupsPage() {
  const { isAuthenticated } = useAuth();
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('all');

  // Join by code modal
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [inviteCode, setInviteCode] = useState('');
  const [joining, setJoining] = useState(false);

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const res = await groupApi.list();
      if (res.success) setGroups(res.groups || []);
    } catch (err) {
      toast.error('Failed to load study groups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGroups();
  }, []);

  const handleJoinByCode = async (e) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;

    try {
      setJoining(true);
      const res = await groupApi.joinByCode({ invite_code: inviteCode });
      if (res.success) {
        toast.success(res.message);
        setCodeModalOpen(false);
        setInviteCode('');
        fetchGroups();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to join group');
    } finally {
      setJoining(false);
    }
  };

  const filtered = groups.filter((g) => {
    const matchesSearch =
      g.name.toLowerCase().includes(search.toLowerCase()) ||
      g.subject?.toLowerCase().includes(search.toLowerCase()) ||
      g.description?.toLowerCase().includes(search.toLowerCase());
    const matchesSubject = selectedSubject === 'all' || g.subject?.toLowerCase() === selectedSubject.toLowerCase();
    return matchesSearch && matchesSubject;
  });

  const subjects = ['all', 'Computer Science', 'Distributed Systems', 'Algorithms', 'Operating Systems', 'Mathematics'];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Course Study Groups
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 mt-1">
            Connect with subject study circles featuring group messaging, shared notes, and live discussions.
          </p>
        </div>

        {isAuthenticated && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => setCodeModalOpen(true)}
              className="px-4 py-2.5 bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-300 rounded-xl text-xs font-bold transition-all flex items-center gap-2"
            >
              <KeyRound className="w-3.5 h-3.5 text-lime-400" />
              Join by Code
            </button>
            <Link
              to="/create-group"
              className="px-4 py-2.5 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md shadow-lime-400/20 transition-all flex items-center gap-2"
            >
              <PlusCircle className="w-4 h-4" />
              Create Study Group
            </Link>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-zinc-950 p-4 rounded-2xl border border-zinc-800/80 mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search group name or subject..."
            className="w-full pl-10 pr-4 py-1.5 text-xs bg-zinc-900 border border-zinc-800 rounded-xl text-white focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          {subjects.map((sub) => (
            <button
              key={sub}
              onClick={() => setSelectedSubject(sub)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize whitespace-nowrap transition-colors ${
                selectedSubject === sub
                  ? 'bg-lime-400 text-black'
                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800 hover:text-white'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      {/* Groups Grid */}
      {loading ? (
        <LoadingSpinner text="Fetching study groups from database..." />
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-zinc-950 rounded-3xl border border-zinc-800 p-8">
          <Users className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-white">No study groups found</h3>
          <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto mb-4">
            Be the first student to create a study group for your course or subject!
          </p>
          {isAuthenticated && (
            <Link
              to="/create-group"
              className="inline-flex px-4 py-2 bg-lime-400 text-black font-extrabold text-xs rounded-xl"
            >
              Create Study Group
            </Link>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((group) => (
            <div
              key={group.id}
              className="bg-zinc-950 rounded-3xl border border-zinc-800/80 p-6 flex flex-col justify-between hover:border-lime-400/40 transition-all group"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge variant="lime" size="xs">{group.subject}</Badge>
                  <span className="text-[11px] font-bold text-zinc-400 flex items-center gap-1">
                    {group.is_private ? (
                      <span className="flex items-center gap-1 text-amber-400 font-semibold">
                        <Lock className="w-3 h-3" /> Private
                      </span>
                    ) : (
                      <span className="flex items-center gap-1 text-zinc-400 font-semibold">
                        <Globe className="w-3 h-3" /> Public
                      </span>
                    )}
                  </span>
                </div>

                <h3 className="text-base font-bold text-white mb-1.5">{group.name}</h3>
                <p className="text-xs text-zinc-400 line-clamp-3 leading-relaxed mb-4">
                  {group.description || 'Collaborative university study circle.'}
                </p>
              </div>

              <div className="pt-4 border-t border-zinc-800/80 flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-bold">
                  <Users className="w-4 h-4 text-zinc-500" />
                  <span>{group.member_count || 1} Members</span>
                </div>

                <Link
                  to={`/groups/${group.id}`}
                  className="px-4 py-2 bg-zinc-900 group-hover:bg-lime-400 group-hover:text-black text-zinc-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                >
                  {group.is_member ? 'Enter Workspace' : 'View & Join'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Join By Code Modal */}
      <Modal isOpen={codeModalOpen} onClose={() => setCodeModalOpen(false)} title="Join Group with Invite Code">
        <form onSubmit={handleJoinByCode} className="space-y-4">
          <p className="text-xs text-zinc-400">
            Enter the 6-character invitation code provided by the group creator to join.
          </p>
          <div>
            <input
              type="text"
              maxLength={6}
              required
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="e.g. K9X4M2"
              className="w-full text-center tracking-widest text-lg font-mono font-black uppercase px-4 py-2.5 bg-zinc-950 border border-zinc-800 rounded-xl text-lime-400 focus:border-lime-400 focus:ring-1 focus:ring-lime-400"
            />
          </div>
          <button
            type="submit"
            disabled={joining}
            className="w-full py-3 bg-lime-400 hover:bg-lime-300 text-black font-extrabold text-xs rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {joining ? 'Verifying Code...' : 'Join Study Group'}
          </button>
        </form>
      </Modal>
    </div>
  );
}
