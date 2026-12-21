import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { formatErrorMessage } from '../../utils/errorHelper';
import {
  Flag,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  User,
  ExternalLink,
  MessageSquare,
} from 'lucide-react';
import LoadingSpinner from '../../components/common/LoadingSpinner';
import Modal from '../../components/common/Modal';
import toast from 'react-hot-toast';

export const AdminReportsPage = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);

  // Resolution Modal
  const [selectedReport, setSelectedReport] = useState(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchReports = async () => {
    try {
      setLoading(true);
      const res = await api.get('/admin/reports');
      if (res.data.success) {
        setReports(res.data.reports || []);
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to load moderation reports.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const handleResolveAction = async (status) => {
    if (!selectedReport) return;
    try {
      setActionLoading(true);
      const res = await api.patch(`/admin/reports/${selectedReport.id}`, {
        status,
        resolution_notes: resolutionNotes || `Report marked as ${status} by administrator.`,
      });
      if (res.data.success) {
        toast.success(`Report marked as ${status}.`);
        setReports((prev) =>
          prev.map((r) =>
            r.id === selectedReport.id
              ? { ...r, status, resolution_notes: resolutionNotes, resolved_at: new Date().toISOString() }
              : r
          )
        );
        setSelectedReport(null);
        setResolutionNotes('');
      }
    } catch (err) {
      toast.error(formatErrorMessage(err, 'Failed to update report resolution.'));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-20 flex items-center justify-center">
        <LoadingSpinner text="Loading moderation queue..." />
      </div>
    );
  }

  const pendingCount = reports.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight flex items-center gap-2.5">
            <Flag className="w-6 h-6 text-amber-400" /> Academic Moderation Queue
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Review user-submitted reports for copyright infringements, spam, or inappropriate contents.
          </p>
        </div>

        <span className="px-3 py-1.5 rounded-full text-xs font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
          {pendingCount} Pending Review
        </span>
      </div>

      {reports.length === 0 ? (
        <div className="p-12 text-center bg-slate-900 rounded-2xl border border-slate-800">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto mb-3" />
          <h3 className="text-base font-bold text-white">All Reports Resolved</h3>
          <p className="text-xs text-slate-400 mt-1">
            There are currently no outstanding community flags or moderation inquiries.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className="bg-slate-900 rounded-2xl border border-slate-800 p-5 space-y-3 hover:border-slate-700 transition-colors"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                      rep.status === 'pending'
                        ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        : rep.status === 'resolved'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700'
                    }`}
                  >
                    {rep.status}
                  </span>
                  <span className="text-xs font-bold text-white uppercase tracking-wider">
                    Target: {rep.target_type}
                  </span>
                </div>

                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {new Date(rep.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                </div>
              </div>

              <div>
                <p className="text-sm font-bold text-slate-200">
                  Reason: <span className="text-amber-300 font-semibold">{typeof rep.reason === 'string' ? rep.reason.replace(/_/g, ' ') : 'Reported issue'}</span>
                </p>
                {rep.details && (
                  <p className="text-xs text-slate-400 mt-1 bg-slate-950 p-2.5 rounded-xl border border-slate-800">
                    "{typeof rep.details === 'object' ? rep.details?.message || '' : String(rep.details)}"
                  </p>
                )}
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="text-slate-400">
                  Reported by: <span className="font-semibold text-slate-300">{typeof rep.reporterName === 'object' ? rep.reporterName?.message || 'User' : (rep.reporterName || 'User')}</span> ({typeof rep.reporterEmail === 'object' ? rep.reporterEmail?.message || '' : (rep.reporterEmail || '')})
                </div>

                <div className="flex items-center gap-2">
                  {rep.status === 'pending' ? (
                    <button
                      onClick={() => {
                        setSelectedReport(rep);
                        setResolutionNotes('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                    >
                      Resolve / Dismiss
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-500 italic">
                      Notes: {typeof rep.resolution_notes === 'object' ? rep.resolution_notes?.message || 'Closed' : (rep.resolution_notes || 'Closed')}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Resolution Decision Modal */}
      <Modal
        isOpen={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        title="Moderation Resolution Action"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600">
            Take administrative action on report against <strong>{selectedReport?.target_type}</strong> (ID: {selectedReport?.target_id}).
          </p>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Resolution Audit Notes *
            </label>
            <textarea
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              rows={3}
              className="w-full p-3 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500/20 text-slate-800"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setSelectedReport(null)}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResolveAction('dismissed')}
              className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Dismiss (No Violation)
            </button>
            <button
              type="button"
              disabled={actionLoading}
              onClick={() => handleResolveAction('resolved')}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl cursor-pointer"
            >
              Confirm & Resolve
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminReportsPage;
