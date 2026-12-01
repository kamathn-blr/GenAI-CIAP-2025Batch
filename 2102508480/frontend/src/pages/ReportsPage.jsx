import { useEffect, useState } from 'react';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import api, { extractErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import Badge from '../components/common/Badge';
import EmptyState from '../components/common/EmptyState';
import { CardSkeleton } from '../components/common/Skeleton';

export default function ReportsPage() {
  const { toast } = useToast();
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/projects')
      .then((res) => {
        const list = res.data || [];
        setProjects(list);
        if (list.length) setSelectedProjectId(list[0].id);
        else setLoading(false);
      })
      .catch((err) => {
        toast(extractErrorMessage(err), 'error');
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    if (!selectedProjectId) return;
    setLoading(true);
    api
      .get(`/reports/project/${selectedProjectId}`)
      .then((res) => setReport(res.data))
      .catch((err) => toast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, [selectedProjectId]);

  const handleDownload = async (format) => {
    if (!selectedProjectId) return;
    try {
      const response = await api.get(`/reports/project/${selectedProjectId}/export/${format}`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${(report?.project_name || 'project').replace(/\s+/g, '_')}_report.${format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      toast(`Exported ${format.toUpperCase()} report`, 'success');
    } catch (err) {
      toast(extractErrorMessage(err, `Failed to export ${format.toUpperCase()}`), 'error');
    }
  };

  if (loading && !report) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#15162B] dark:text-white">
            Reports & Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time project completion, member contributions, and downloadable exports
          </p>
        </div>

        {projects.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="input-field sm:w-60"
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => handleDownload('csv')} className="btn-secondary">
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </button>
            <button type="button" onClick={() => handleDownload('pdf')} className="btn-primary">
              <FileText className="h-4 w-4" /> Export PDF
            </button>
          </div>
        )}
      </div>

      {projects.length === 0 || !report ? (
        <EmptyState
          icon={BarChart3}
          title="No project analytics yet"
          description="Create a project and add tasks to view analytics and export reports."
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500">Overall Completion</p>
              <p className="text-2xl font-extrabold text-[#6257E8] dark:text-[#A78BFA] mt-1">
                {report.completion_percentage}%
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500">Completed Tasks</p>
              <p className="text-2xl font-extrabold text-[#22C55E] mt-1">{report.stats?.completed_tasks ?? 0}</p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500">Pending Tasks</p>
              <p className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {(report.stats?.total_tasks ?? 0) - (report.stats?.completed_tasks ?? 0)}
              </p>
            </div>
            <div className="card-surface p-4">
              <p className="text-xs text-slate-500">Overdue Tasks</p>
              <p className="text-2xl font-extrabold text-[#EF4444] mt-1">{report.stats?.overdue_tasks ?? 0}</p>
            </div>
          </div>

          <div className="card-surface p-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">
              Member-wise Task Completion vs Pending
            </h2>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={report.member_breakdown || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E6F3" />
                  <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
                  <YAxis allowDecimals={false} stroke="#94A3B8" fontSize={12} />
                  <RechartsTooltip />
                  <Legend />
                  <Bar dataKey="completed_tasks" name="Completed" fill="#22C55E" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="pending_tasks" name="Pending" fill="#6257E8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="overdue_tasks" name="Overdue" fill="#EF4444" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="card-surface p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">Overdue Tasks</h2>
              {(report.overdue_tasks || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No overdue tasks in this project.</p>
              ) : (
                <div className="space-y-2">
                  {report.overdue_tasks.map((o) => (
                    <div key={o.id} className="flex items-center justify-between rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/60 dark:bg-red-500/10 p-3 text-xs">
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{o.title}</p>
                        <p className="text-slate-500">Owner: {o.assignee}</p>
                      </div>
                      <span className="font-bold text-[#EF4444]">{o.days_overdue}d overdue</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="card-surface p-5">
              <h2 className="text-base font-bold text-slate-900 dark:text-white mb-3">Detected Project Risks</h2>
              {(report.risks || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-4">No immediate risks detected.</p>
              ) : (
                <div className="space-y-2.5">
                  {report.risks.map((r, i) => (
                    <div key={i} className="rounded-xl border border-[#E5E6F3] dark:border-[#2D3158] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">{r.title}</span>
                        <Badge variant={r.severity}>{r.severity}</Badge>
                      </div>
                      <p className="text-slate-500 mt-1">{r.description}</p>
                      <p className="text-[#6257E8] dark:text-[#A78BFA] font-medium mt-1">{r.recommendation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
