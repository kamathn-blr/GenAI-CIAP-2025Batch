import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { formatErrorMessage } from '../utils/errorHelper';
import {
  Users,
  Search,
  Plus,
  KeyRound,
  Filter,
  BookOpen,
  Sparkles,
} from 'lucide-react';
import LoadingSpinner from '../components/common/LoadingSpinner';
import GroupCard from '../components/groups/GroupCard';
import CreateGroupModal from '../components/groups/CreateGroupModal';
import JoinByCodeModal from '../components/groups/JoinByCodeModal';
import toast from 'react-hot-toast';

const SUBJECT_FILTERS = [
  'All Subjects',
  'Operating Systems',
  'Machine Learning',
  'Distributed Systems',
  'Database Management Systems',
  'Computer Networks',
  'Algorithms & Data Structures',
];

export const GroupsExplorePage = () => {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('All Subjects');

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinCodeOpen, setIsJoinCodeOpen] = useState(false);

  const fetchGroups = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (selectedSubject !== 'All Subjects') params.subject = selectedSubject;

      const res = await api.get('/groups', { params });
      if (res.data.success) {
        setGroups(res.data.groups || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load study groups.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchGroups();
    }, 250);
    return () => clearTimeout(delayDebounce);
  }, [search, selectedSubject]);

  return (
    <div className="space-y-6">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2.5">
            <Users className="w-7 h-7 text-indigo-600" />
            Study Circles Directory
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Discover peer groups for your semester, collaborate in real-time chat, and schedule live study sessions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsJoinCodeOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-700 bg-white border border-slate-200 hover:border-slate-300 rounded-xl shadow-xs transition-all cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-indigo-600" />
            Enter Invite Code
          </button>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Study Group
          </button>
        </div>
      </div>

      {/* Search & Subject Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search groups by course name, topic, or description..."
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 text-slate-800"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 text-xs">
          <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px] shrink-0 flex items-center gap-1 mr-1">
            <Filter className="w-3 h-3" /> Filter:
          </span>
          {SUBJECT_FILTERS.map((subj) => (
            <button
              key={subj}
              onClick={() => setSelectedSubject(subj)}
              className={`px-3 py-1.5 rounded-full font-bold transition-all shrink-0 cursor-pointer ${
                selectedSubject === subj
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {subj}
            </button>
          ))}
        </div>
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <LoadingSpinner text="Searching course study circles..." />
        </div>
      ) : groups.length === 0 ? (
        <div className="p-12 text-center bg-white rounded-2xl border border-slate-200">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">No study groups found</h3>
          <p className="text-xs text-slate-500 mt-1 mb-5">
            {search || selectedSubject !== 'All Subjects'
              ? 'Try modifying your search keywords or subject filter.'
              : 'Be the pioneer! Create the very first group for your class.'}
          </p>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-5 py-2.5 text-xs font-bold bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 shadow-md shadow-indigo-600/20"
          >
            Create New Group
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {groups.map((group) => (
            <GroupCard key={group.id} group={group} onJoin={fetchGroups} />
          ))}
        </div>
      )}

      {/* Modals */}
      <CreateGroupModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={() => {
          setIsCreateOpen(false);
          fetchGroups();
        }}
      />

      <JoinByCodeModal
        isOpen={isJoinCodeOpen}
        onClose={() => setIsJoinCodeOpen(false)}
        onJoined={() => {
          setIsJoinCodeOpen(false);
          fetchGroups();
        }}
      />
    </div>
  );
};

export default GroupsExplorePage;
