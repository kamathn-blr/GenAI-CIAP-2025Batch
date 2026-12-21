import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import {
  History,
  ShieldAlert,
  Search,
  Clock,
  Terminal,
  Activity,
  User,
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import toast from 'react-hot-toast';

export const AdminAuditLogsPage = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/audit-logs');
      if (res.data.success) {
        setLogs(res.data.logs || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load audit logs.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      log.action?.toLowerCase().includes(q) ||
      log.adminName?.toLowerCase().includes(q) ||
      log.target_type?.toLowerCase().includes(q)
    );
  });

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center">
        <LoadingSpinner text="Querying immutable audit ledger..." />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <History className="w-6 h-6 text-emerald-400" /> Platform Security & Audit Trail
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Immutable system logs recording administrative interventions, role changes, and content moderation actions.
          </p>
        </div>
      </div>

      {/* Search Input */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by action (e.g. USER_BANNED, REPORT_RESOLVED), admin name..."
            className="w-full pl-10 pr-4 py-2 text-xs border border-slate-700 bg-slate-950 rounded-xl focus:outline-none focus:border-emerald-400 text-slate-200"
          />
        </div>
      </div>

      {/* Logs Table */}
      {filteredLogs.length === 0 ? (
        <div className="p-12 text-center bg-slate-900 rounded-2xl border border-slate-800">
          <Terminal className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">No Audit Records Found</h3>
          <p className="text-xs text-slate-400 mt-1">
            No logged administrative events match your search query.
          </p>
        </div>
      ) : (
        <div className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead className="bg-slate-950 border-b border-slate-800 text-slate-400 font-bold uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3">Timestamp</th>
                  <th className="px-5 py-3">Administrator</th>
                  <th className="px-5 py-3">Action Type</th>
                  <th className="px-5 py-3">Target Scope</th>
                  <th className="px-5 py-3">Payload Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 text-slate-300">
                {filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-800/40 transition-colors">
                    <td className="px-5 py-3.5 text-slate-400 whitespace-nowrap text-[11px]">
                      {new Date(l.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' })}
                    </td>

                    <td className="px-5 py-3.5 text-white font-sans font-semibold">
                      {l.adminName || 'System Root'}
                    </td>

                    <td className="px-5 py-3.5">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 uppercase">
                        {l.action}
                      </span>
                    </td>

                    <td className="px-5 py-3.5 text-slate-400 font-sans text-xs">
                      {l.target_type} ({l.target_id?.slice(0, 8)}...)
                    </td>

                    <td className="px-5 py-3.5 text-slate-400 text-[11px] max-w-xs truncate">
                      {JSON.stringify(l.details || {})}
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

export default AdminAuditLogsPage;
