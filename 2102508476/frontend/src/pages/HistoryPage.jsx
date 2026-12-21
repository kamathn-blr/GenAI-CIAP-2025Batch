import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckSquare,
  Edit3,
  ExternalLink,
  GitCompare,
  Plus,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../services/api.js';
import {
  COMPLEXITY_OPTIONS,
  DOMAIN_OPTIONS,
  formatDate,
  formatInr,
} from '../utils/formatters.js';

export default function HistoryPage() {
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [domainFilter, setDomainFilter] = useState('All');
  const [complexityFilter, setComplexityFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState([]);
  const [editingProject, setEditingProject] = useState(null);
  const [error, setError] = useState('');

  async function loadProjects() {
    setLoading(true);
    setError('');
    try {
      const res = await api.getProjects({
        search,
        domain: domainFilter,
        complexity: complexityFilter,
      });
      setProjects(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load saved projects.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadProjects();
  }, [domainFilter, complexityFilter]);

  function toggleCompare(id) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  async function handleDelete(id, name) {
    if (!window.confirm(`Delete "${name}" permanently?`)) return;
    try {
      await api.deleteProject(id);
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setSelectedIds((prev) => prev.filter((x) => x !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete project.');
    }
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!editingProject) return;
    try {
      const res = await api.updateProject(editingProject.id, {
        projectName: editingProject.projectName,
        projectDescription: editingProject.projectDescription,
        domain: editingProject.domain,
        complexity: editingProject.complexity,
        budgetInr: Number(editingProject.budgetInr),
      });
      setProjects((prev) =>
        prev.map((p) => (p.id === editingProject.id ? res.data : p))
      );
      setEditingProject(null);
    } catch (err) {
      setError(err.message || 'Failed to update project.');
    }
  }

  const comparedProjects = projects.filter((p) => selectedIds.includes(p.id));
  const comparisonChartData = comparedProjects.map((p) => ({
    name: p.projectName.length > 18 ? `${p.projectName.slice(0, 18)}…` : p.projectName,
    Estimated: p.totalCostInr,
    Budget: p.budgetInr,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Saved Project History
          </h1>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            Re-open previous estimates, update project details, or select up to 3 projects to
            compare side by side.
          </p>
        </div>

        <Link
          to="/estimator"
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          New Estimate
        </Link>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadProjects();
        }}
        className="mb-6 grid grid-cols-1 gap-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm sm:grid-cols-4 dark:border-zinc-800 dark:bg-zinc-900/70"
      >
        <div className="relative sm:col-span-2">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved projects by name or description..."
            className="w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pr-3 pl-9 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>
        <select
          value={domainFilter}
          onChange={(e) => setDomainFilter(e.target.value)}
          className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        >
          <option value="All">All Domains</option>
          {DOMAIN_OPTIONS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={complexityFilter}
            onChange={(e) => setComplexityFilter(e.target.value)}
            className="flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="All">All Complexities</option>
            {COMPLEXITY_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900"
          >
            Search
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Side-by-Side Comparison Section */}
      {comparedProjects.length >= 2 && (
        <div className="mb-8 rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm dark:border-indigo-500/30 dark:bg-zinc-900/80">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitCompare className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Project Estimate Comparison ({comparedProjects.length} selected)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
            >
              Clear selection
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <tr>
                    <th className="py-2 pr-3">Metric</th>
                    {comparedProjects.map((p) => (
                      <th key={p.id} className="py-2 px-2 font-semibold text-zinc-900 dark:text-zinc-100">
                        {p.projectName}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  <tr>
                    <td className="py-2.5 text-zinc-500">Domain / Level</td>
                    {comparedProjects.map((p) => (
                      <td key={p.id} className="py-2.5 px-2">
                        {p.domain} ({p.complexity})
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-zinc-500">Estimated Cost</td>
                    {comparedProjects.map((p) => (
                      <td key={p.id} className="py-2.5 px-2 font-mono font-bold">
                        {formatInr(p.totalCostInr)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-zinc-500">Target Budget</td>
                    {comparedProjects.map((p) => (
                      <td key={p.id} className="py-2.5 px-2 font-mono">
                        {formatInr(p.budgetInr)}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-zinc-500">Utilization</td>
                    {comparedProjects.map((p) => (
                      <td key={p.id} className="py-2.5 px-2 font-mono">
                        {p.estimate?.budgetComparison?.utilizationPercentage ?? 0}%
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 text-zinc-500">Components</td>
                    {comparedProjects.map((p) => (
                      <td key={p.id} className="py-2.5 px-2 font-mono">
                        {p.estimate?.components?.length ?? 0} parts
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatInr(v)} />
                  <Legend />
                  <Bar dataKey="Estimated" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Budget" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {/* Projects List */}
      {loading ? (
        <div className="rounded-2xl border border-zinc-200 bg-white py-16 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900/70">
          Loading saved projects...
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-zinc-300 bg-white py-16 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
          <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            No saved projects yet
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Generate your first AI engineering cost estimate to see it stored here.
          </p>
          <Link
            to="/estimator"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-3.5 w-3.5" />
            Create First Estimate
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => {
            const isSelected = selectedIds.includes(proj.id);
            const withinBudget = proj.estimate?.budgetComparison?.withinBudget ?? true;

            return (
              <div
                key={proj.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-sm transition dark:bg-zinc-900/70 ${
                  isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                        {proj.domain}
                      </span>
                      <span className="rounded-full border border-zinc-200 px-2 py-0.5 text-[11px] text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                        {proj.complexity}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleCompare(proj.id)}
                      title="Select to compare"
                      className="flex items-center gap-1 text-xs text-zinc-500 hover:text-indigo-600 dark:text-zinc-400"
                    >
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-indigo-600" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                      Compare
                    </button>
                  </div>

                  <h3 className="mt-3 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                    {proj.projectName}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                    {proj.projectDescription}
                  </p>

                  <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-zinc-50 p-3 text-xs dark:bg-zinc-950/70">
                    <div>
                      <span className="text-zinc-500">Est. Cost</span>
                      <div className="font-mono text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {formatInr(proj.totalCostInr)}
                      </div>
                    </div>
                    <div>
                      <span className="text-zinc-500">Target Budget</span>
                      <div className="font-mono text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                        {formatInr(proj.budgetInr)}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <span
                    className={`text-[11px] font-semibold ${
                      withinBudget
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {withinBudget ? 'Within Budget' : 'Over Budget'} •{' '}
                    {formatDate(proj.updatedAt)}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => navigate(`/estimator?projectId=${proj.id}`)}
                      title="Open estimate"
                      className="rounded-lg p-1.5 text-zinc-600 hover:bg-indigo-50 hover:text-indigo-600 dark:text-zinc-300 dark:hover:bg-indigo-500/15"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingProject({ ...proj })}
                      title="Edit project details"
                      className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(proj.id, proj.projectName)}
                      title="Delete project"
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Modal */}
      {editingProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                Edit Project Details
              </h3>
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="rounded-lg p-1 text-zinc-400 hover:text-zinc-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-zinc-500">Project Name</label>
                <input
                  type="text"
                  required
                  value={editingProject.projectName}
                  onChange={(e) =>
                    setEditingProject({ ...editingProject, projectName: e.target.value })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium text-zinc-500">Domain</label>
                  <select
                    value={editingProject.domain}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, domain: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    {DOMAIN_OPTIONS.map((d) => (
                      <option key={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500">Complexity</label>
                  <select
                    value={editingProject.complexity}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, complexity: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    {COMPLEXITY_OPTIONS.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500">Budget ₹</label>
                  <input
                    type="number"
                    min="100"
                    value={editingProject.budgetInr}
                    onChange={(e) =>
                      setEditingProject({ ...editingProject, budgetInr: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono dark:border-zinc-700 dark:bg-zinc-950"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500">Description</label>
                <textarea
                  rows={3}
                  value={editingProject.projectDescription}
                  onChange={(e) =>
                    setEditingProject({
                      ...editingProject,
                      projectDescription: e.target.value,
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProject(null)}
                className="rounded-xl border border-zinc-200 px-4 py-2 text-xs font-medium dark:border-zinc-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Save &amp; Recalculate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
