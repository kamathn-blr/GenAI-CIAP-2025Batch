import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import {
  Users,
  Search,
  Shield,
  Ban,
  CheckCircle,
  AlertCircle,
  Filter,
  UserCheck,
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export const AdminUsersPage = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const params = {};
      if (search.trim()) params.search = search.trim();
      if (roleFilter !== 'All') params.role = roleFilter;
      if (statusFilter !== 'All') params.status = statusFilter;

      const res = await api.get('/admin/users', { params });
      if (res.data.success) {
        setUsers(res.data.users || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load user directory.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const delayDebounce = setTimeout(() => {
      fetchUsers();
    }, 200);
    return () => clearTimeout(delayDebounce);
  }, [search, roleFilter, statusFilter]);

  const handleToggleBan = async (user) => {
    const targetBanned = !user.is_banned;
    const confirmMsg = targetBanned
      ? `Suspend user account for ${user.full_name}?`
      : `Reactivate account for ${user.full_name}?`;

    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await api.patch(`/admin/users/${user.id}/ban`, {
        is_banned: targetBanned,
        reason: targetBanned ? 'Policy violation review' : 'Account restored',
      });
      if (res.data.success) {
        toast.success(res.data.message);
        setUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, is_banned: targetBanned } : u))
        );
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to update user status.'));
    }
  };

  const handleToggleRole = async (user) => {
    const nextRole = user.role === 'admin' ? 'student' : 'admin';
    if (!window.confirm(`Change ${user.full_name}'s role to ${nextRole.toUpperCase()}?`)) return;

    try {
      const res = await api.patch(`/admin/users/${user.id}/role`, { role: nextRole });
      if (res.data.success) {
        toast.success(res.data.message);
        setUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, role: nextRole } : u))
        );
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to update role.'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Users className="w-6 h-6 text-indigo-400" /> User & Role Management
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect all registered student profiles, assign platform privileges, and handle account suspensions.
          </p>
        </div>
      </div>

      {/* Filter Row */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, institutional email, or college..."
            className="w-full pl-10 pr-4 py-2 text-xs border border-slate-700 bg-slate-950 rounded-xl focus:outline-none focus:border-amber-400 text-slate-200"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Role:</span>
            {['All', 'student', 'admin'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  roleFilter === r
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {r.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <span className="text-slate-400 text-[10px] font-bold uppercase tracking-wider">Status:</span>
            {['All', 'active', 'banned'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  statusFilter === s
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {s.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Users Table */}
      {loading ? (
        <div className="py-20 flex items-center justify-center">
          <LoadingSpinner text="Retrieving student accounts..." />
        </div>
      ) : (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Student Name & Email</th>
                  <th className="px-5 py-3">Institution & Major</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3.5 flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-800 text-amber-400 flex items-center justify-center font-bold text-xs border border-slate-700">
                        {u.full_name?.charAt(0) || 'U'}
                      </div>
                      <div>
                        <p className="font-bold text-white">{typeof u.full_name === 'object' ? u.full_name?.message || '' : (u.full_name || '')}</p>
                        <p className="text-[11px] text-slate-500">{typeof u.email === 'object' ? u.email?.message || '' : (u.email || '')}</p>
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-slate-400">
                      <p className="font-medium text-slate-300">{typeof u.college === 'object' ? u.college?.message || '' : (u.college || 'College')}</p>
                      <p className="text-[11px] text-slate-500">{typeof u.branch === 'object' ? u.branch?.message || '' : (u.branch || 'CSE')} &bull; Sem {typeof u.semester === 'object' ? u.semester?.message || '' : (u.semester || '6')}</p>
                    </td>

                    <td className="px-5 py-3.5">
                      <button
                        onClick={() => handleToggleRole(u)}
                        title="Click to toggle role"
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer ${
                          u.role === 'admin'
                            ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {u.role}
                      </button>
                    </td>

                    <td className="px-5 py-3.5">
                      {u.is_banned ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 border border-rose-500/30">
                          <Ban className="w-3 h-3" /> Suspended
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          <CheckCircle className="w-3 h-3" /> Active
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right space-x-2">
                      <button
                        onClick={() => handleToggleBan(u)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          u.is_banned
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        }`}
                      >
                        {u.is_banned ? 'Restore Account' : 'Suspend'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminUsersPage;
