import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Info,
  Lightbulb,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  TrendingDown,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatInr } from '../utils/formatters.js';
import { exportEstimateToCsv, exportEstimateToPdf } from '../utils/exporters.js';
import AiAssistant from './AiAssistant.jsx';

const CHART_COLORS = [
  '#4f46e5',
  '#06b6d4',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#64748b',
  '#ef4444',
];

function computePreviewEstimate(project) {
  const est = project.estimate || {};
  const components = (est.components || []).map((c) => {
    const qty = Math.max(1, Math.round(Number(c.quantity) || 1));
    const unit = Math.max(0, Math.round(Number(c.estimatedUnitPriceInr) || 0));
    return { ...c, quantity: qty, estimatedUnitPriceInr: unit, totalCostInr: qty * unit };
  });
  const tools = (est.toolsAndMaterials || []).map((t) => {
    const qty = Math.max(1, Math.round(Number(t.quantity) || 1));
    const unit = Math.max(0, Math.round(Number(t.estimatedUnitPriceInr) || 0));
    return { ...t, quantity: qty, estimatedUnitPriceInr: unit, totalCostInr: qty * unit };
  });

  const componentsSubtotalInr = components.reduce((s, c) => s + c.totalCostInr, 0);
  const toolsSubtotalInr = tools.reduce((s, t) => s + t.totalCostInr, 0);
  const estimatedDevelopmentCostInr = Math.max(
    0,
    Math.round(Number(est.costSummary?.estimatedDevelopmentCostInr ?? est.estimatedDevelopmentCostInr ?? 0))
  );
  const contingencyPercentage = Math.min(
    35,
    Math.max(0, Number(est.costSummary?.contingencyPercentage ?? est.contingencyPercentage ?? 10))
  );
  const baseSubtotalInr =
    componentsSubtotalInr + toolsSubtotalInr + estimatedDevelopmentCostInr;
  const contingencyCostInr = Math.round((baseSubtotalInr * contingencyPercentage) / 100);
  const finalEstimatedCostInr = baseSubtotalInr + contingencyCostInr;
  const targetBudgetInr = Math.max(0, Number(project.budgetInr) || 0);
  const differenceInr = targetBudgetInr - finalEstimatedCostInr;
  const utilizationPercentage =
    targetBudgetInr > 0
      ? Math.round((finalEstimatedCostInr / targetBudgetInr) * 1000) / 10
      : 0;

  const catMap = new Map();
  components.forEach((c) =>
    catMap.set(c.category, (catMap.get(c.category) || 0) + c.totalCostInr)
  );
  if (toolsSubtotalInr > 0) {
    catMap.set('Tools & Consumables', (catMap.get('Tools & Consumables') || 0) + toolsSubtotalInr);
  }
  if (estimatedDevelopmentCostInr > 0) {
    catMap.set('Development & Prototyping', estimatedDevelopmentCostInr);
  }
  if (contingencyCostInr > 0) {
    catMap.set('Contingency Buffer', contingencyCostInr);
  }

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, amountInr]) => ({
      category,
      amountInr,
      percentage:
        finalEstimatedCostInr > 0
          ? Math.round((amountInr / finalEstimatedCostInr) * 1000) / 10
          : 0,
    }))
    .sort((a, b) => b.amountInr - a.amountInr);

  return {
    ...project,
    totalCostInr: finalEstimatedCostInr,
    estimate: {
      ...est,
      components,
      toolsAndMaterials: tools,
      costSummary: {
        currency: 'INR',
        componentsSubtotalInr,
        toolsSubtotalInr,
        estimatedDevelopmentCostInr,
        baseSubtotalInr,
        contingencyPercentage,
        contingencyCostInr,
        finalEstimatedCostInr,
      },
      budgetComparison: {
        targetBudgetInr,
        estimatedCostInr: finalEstimatedCostInr,
        differenceInr,
        utilizationPercentage,
        withinBudget: targetBudgetInr > 0 ? finalEstimatedCostInr <= targetBudgetInr : true,
        status:
          targetBudgetInr > 0 && finalEstimatedCostInr > targetBudgetInr
            ? 'over_budget'
            : utilizationPercentage >= 85
              ? 'near_limit'
              : 'within_budget',
      },
      categoryBreakdown,
    },
  };
}

export default function ResultsDashboard({
  project,
  onSaveUpdate,
  onRegenerate,
  isSaving = false,
  isRegenerating = false,
}) {
  const [draft, setDraft] = useState(() => computePreviewEstimate(project));
  const [isDirty, setIsDirty] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newComp, setNewComp] = useState({
    category: 'Sensors & Modules',
    name: '',
    quantity: 1,
    estimatedUnitPriceInr: 250,
    purpose: '',
    alternatives: '',
  });
  const [saveMessage, setSaveMessage] = useState('');

  // Keep synced when parent supplies a newly generated project
  useEffect(() => {
    setDraft(computePreviewEstimate(project));
    setIsDirty(false);
  }, [project]);

  const est = draft.estimate;
  const summary = est.costSummary;
  const budget = est.budgetComparison;

  function applyChange(mutator) {
    setDraft((prev) => {
      const updated = mutator(prev);
      return computePreviewEstimate(updated);
    });
    setIsDirty(true);
    setSaveMessage('');
  }

  function updateComponentField(idx, field, value) {
    applyChange((prev) => {
      const nextComps = [...prev.estimate.components];
      nextComps[idx] = { ...nextComps[idx], [field]: value };
      return { ...prev, estimate: { ...prev.estimate, components: nextComps } };
    });
  }

  function removeComponent(idx) {
    applyChange((prev) => ({
      ...prev,
      estimate: {
        ...prev.estimate,
        components: prev.estimate.components.filter((_, i) => i !== idx),
      },
    }));
  }

  function handleAddComponent(e) {
    e.preventDefault();
    if (!newComp.name.trim()) return;
    applyChange((prev) => ({
      ...prev,
      estimate: {
        ...prev.estimate,
        components: [
          ...prev.estimate.components,
          {
            id: `custom_${Date.now()}`,
            category: newComp.category.trim() || 'Custom Component',
            name: newComp.name.trim(),
            quantity: Math.max(1, Number(newComp.quantity) || 1),
            estimatedUnitPriceInr: Math.max(0, Number(newComp.estimatedUnitPriceInr) || 0),
            purpose: newComp.purpose.trim() || 'Added manually by user',
            alternatives: newComp.alternatives
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            catalogueMatched: false,
          },
        ],
      },
    }));
    setNewComp({
      category: 'Sensors & Modules',
      name: '',
      quantity: 1,
      estimatedUnitPriceInr: 250,
      purpose: '',
      alternatives: '',
    });
    setShowAddForm(false);
  }

  function updateToolField(idx, field, value) {
    applyChange((prev) => {
      const nextTools = [...(prev.estimate.toolsAndMaterials || [])];
      nextTools[idx] = { ...nextTools[idx], [field]: value };
      return { ...prev, estimate: { ...prev.estimate, toolsAndMaterials: nextTools } };
    });
  }

  function removeTool(idx) {
    applyChange((prev) => ({
      ...prev,
      estimate: {
        ...prev.estimate,
        toolsAndMaterials: prev.estimate.toolsAndMaterials.filter((_, i) => i !== idx),
      },
    }));
  }

  async function handlePersistChanges() {
    if (!onSaveUpdate) return;
    const saved = await onSaveUpdate(draft);
    if (saved) {
      setIsDirty(false);
      setSaveMessage('Saved & verified by backend');
      setTimeout(() => setSaveMessage(''), 3500);
    }
  }

  const budgetBarData = [
    { name: 'Components', amount: summary.componentsSubtotalInr },
    { name: 'Tools', amount: summary.toolsSubtotalInr },
    { name: 'Dev Cost', amount: summary.estimatedDevelopmentCostInr },
    { name: 'Contingency', amount: summary.contingencyCostInr },
    { name: 'Total Est.', amount: summary.finalEstimatedCostInr },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Action Toolbar */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm lg:flex-row lg:items-center dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
              {draft.domain}
            </span>
            <span className="rounded-full border border-zinc-200 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
              {draft.complexity}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
              <ShieldCheck className="h-3.5 w-3.5" /> Backend Calculated
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {draft.projectName}
          </h2>
          <p className="max-w-3xl text-sm text-zinc-600 dark:text-zinc-400">
            {est.projectOverview || draft.projectDescription}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onSaveUpdate && (
            <button
              type="button"
              onClick={handlePersistChanges}
              disabled={isSaving || (!isDirty && Boolean(draft.id))}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition ${
                isDirty
                  ? 'bg-indigo-600 text-white shadow-sm hover:bg-indigo-500'
                  : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200'
              }`}
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Saving...' : isDirty ? 'Save & Recalculate' : 'Saved'}
            </button>
          )}

          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={isRegenerating}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <RefreshCw className={`h-4 w-4 ${isRegenerating ? 'animate-spin' : ''}`} />
              Regenerate
            </button>
          )}

          <button
            type="button"
            onClick={() => exportEstimateToPdf(draft)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Download className="h-4 w-4" />
            PDF
          </button>

          <button
            type="button"
            onClick={() => exportEstimateToCsv(draft)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FileSpreadsheet className="h-4 w-4" />
            CSV
          </button>
        </div>
      </div>

      {saveMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          {saveMessage}
        </div>
      )}

      {/* Approximate Price Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-amber-200/80 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          <strong>Approximate INR Estimates:</strong> Component unit prices are AI-generated
          approximations anchored to our configurable reference catalogue (not real-time
          vendor quotes). You can edit any quantity or unit price below — all totals are
          computed accurately by the backend.
        </p>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Total Estimated Cost
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {formatInr(summary.finalEstimatedCostInr)}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Includes {summary.contingencyPercentage}% contingency (
            {formatInr(summary.contingencyCostInr)})
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Target Budget
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {formatInr(budget.targetBudgetInr)}
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div
              className={`h-full rounded-full transition-all ${
                budget.withinBudget ? 'bg-emerald-500' : 'bg-rose-500'
              }`}
              style={{ width: `${Math.min(100, budget.utilizationPercentage)}%` }}
            />
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {budget.utilizationPercentage}% budget utilization
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Budget Status
          </p>
          <div className="mt-2 flex items-center gap-2">
            {budget.withinBudget ? (
              <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            ) : (
              <AlertTriangle className="h-6 w-6 text-rose-500" />
            )}
            <span
              className={`text-xl font-bold ${
                budget.withinBudget
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {budget.withinBudget ? 'Within Budget' : 'Over Budget'}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {budget.withinBudget
              ? `${formatInr(budget.differenceInr)} remaining buffer`
              : `${formatInr(Math.abs(budget.differenceInr))} above target`}
          </p>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <p className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Components & Materials
          </p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            {est.components.length}
            <span className="ml-1.5 text-sm font-normal text-zinc-500">
              parts + {est.toolsAndMaterials?.length || 0} tools
            </span>
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Hardware subtotal: {formatInr(summary.componentsSubtotalInr)}
          </p>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Cost Distribution by Category
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Share of total estimated project cost (INR)
          </p>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={est.categoryBreakdown}
                  dataKey="amountInr"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {est.categoryBreakdown.map((_, index) => (
                    <Cell
                      key={index}
                      fill={CHART_COLORS[index % CHART_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatInr(value)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e4e4e7',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
            {est.categoryBreakdown.map((item, idx) => (
              <div key={item.category} className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 truncate">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="truncate text-zinc-600 dark:text-zinc-300">
                    {item.category}
                  </span>
                </div>
                <span className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                  {item.percentage}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Budget Utilization Breakdown
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Cost components compared against target budget ({formatInr(budget.targetBudgetInr)})
          </p>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetBarData} margin={{ top: 10, right: 16, left: 4, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `₹${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                />
                <Tooltip
                  formatter={(value) => formatInr(value)}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e4e4e7',
                    fontSize: '12px',
                  }}
                />
                {budget.targetBudgetInr > 0 && (
                  <ReferenceLine
                    y={budget.targetBudgetInr}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label={{
                      value: 'Target Budget',
                      position: 'insideTopRight',
                      fill: '#ef4444',
                      fontSize: 11,
                    }}
                  />
                )}
                <Bar dataKey="amount" radius={[8, 8, 0, 0]} fill="#4f46e5" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Component Breakdown Table */}
      <div className="rounded-2xl border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Bill of Materials & Component Breakdown
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Edit quantities or approximate unit prices inline, add custom items, or remove parts
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Component
          </button>
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddComponent}
            className="grid grid-cols-1 gap-3 border-b border-zinc-200 bg-zinc-50 p-4 sm:grid-cols-6 dark:border-zinc-800 dark:bg-zinc-950/60"
          >
            <input
              type="text"
              placeholder="Component name *"
              required
              value={newComp.name}
              onChange={(e) => setNewComp({ ...newComp, name: e.target.value })}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="text"
              placeholder="Category"
              value={newComp.category}
              onChange={(e) => setNewComp({ ...newComp, category: e.target.value })}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="number"
              min="1"
              placeholder="Qty"
              value={newComp.quantity}
              onChange={(e) => setNewComp({ ...newComp, quantity: e.target.value })}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="number"
              min="0"
              placeholder="Unit Price ₹"
              value={newComp.estimatedUnitPriceInr}
              onChange={(e) =>
                setNewComp({ ...newComp, estimatedUnitPriceInr: e.target.value })
              }
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
            />
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              Add Item
            </button>
            <input
              type="text"
              placeholder="Purpose in project"
              value={newComp.purpose}
              onChange={(e) => setNewComp({ ...newComp, purpose: e.target.value })}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <input
              type="text"
              placeholder="Alternatives (comma-separated)"
              value={newComp.alternatives}
              onChange={(e) => setNewComp({ ...newComp, alternatives: e.target.value })}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs sm:col-span-3 dark:border-zinc-700 dark:bg-zinc-900"
            />
          </form>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-zinc-50/70 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950/40 dark:text-zinc-400">
              <tr>
                <th className="px-5 py-3">Component & Category</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Unit Est. (₹)</th>
                <th className="px-4 py-3">Total (₹)</th>
                <th className="px-4 py-3">Purpose & Alternatives</th>
                <th className="px-4 py-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {est.components.map((comp, idx) => (
                <tr
                  key={comp.id || idx}
                  className="transition hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                >
                  <td className="px-5 py-3.5 align-top">
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {comp.name}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {comp.category}
                      </span>
                      {comp.catalogueMatched && (
                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                          Catalogue Baseline
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <input
                      type="number"
                      min="1"
                      value={comp.quantity}
                      onChange={(e) =>
                        updateComponentField(idx, 'quantity', Number(e.target.value))
                      }
                      className="w-16 rounded-lg border border-zinc-200 bg-white px-2 py-1 text-center font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <input
                      type="number"
                      min="0"
                      value={comp.estimatedUnitPriceInr}
                      onChange={(e) =>
                        updateComponentField(
                          idx,
                          'estimatedUnitPriceInr',
                          Number(e.target.value)
                        )
                      }
                      className="w-24 rounded-lg border border-zinc-200 bg-white px-2 py-1 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </td>
                  <td className="px-4 py-3.5 align-top font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatInr(comp.totalCostInr)}
                  </td>
                  <td className="max-w-md px-4 py-3.5 align-top">
                    <p className="text-xs text-zinc-600 dark:text-zinc-300">
                      {comp.purpose}
                    </p>
                    {comp.alternatives?.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {comp.alternatives.map((alt, aIdx) => (
                          <span
                            key={aIdx}
                            className="rounded-md border border-indigo-200/70 bg-indigo-50/70 px-1.5 py-0.5 text-[11px] text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300"
                          >
                            Alt: {alt}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right align-top">
                    <button
                      type="button"
                      onClick={() => removeComponent(idx)}
                      aria-label={`Remove ${comp.name}`}
                      className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tools, Development & Contingency Controls */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm lg:col-span-2 dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mb-3 flex items-center gap-2">
            <Wrench className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Tools, Consumables & Fabrication Materials
            </h3>
          </div>
          {est.toolsAndMaterials?.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800">
                  <tr>
                    <th className="py-2 pr-3">Item</th>
                    <th className="py-2 px-2">Qty</th>
                    <th className="py-2 px-2">Unit Est. (₹)</th>
                    <th className="py-2 px-2">Total</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {est.toolsAndMaterials.map((tool, idx) => (
                    <tr key={tool.id || idx}>
                      <td className="py-2.5 pr-3">
                        <div className="font-medium text-zinc-800 dark:text-zinc-200">
                          {tool.name}
                        </div>
                        <div className="text-[11px] text-zinc-500">{tool.purpose}</div>
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          min="1"
                          value={tool.quantity}
                          onChange={(e) =>
                            updateToolField(idx, 'quantity', Number(e.target.value))
                          }
                          className="w-14 rounded border border-zinc-200 bg-white px-1.5 py-1 text-center font-mono dark:border-zinc-700 dark:bg-zinc-950"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <input
                          type="number"
                          min="0"
                          value={tool.estimatedUnitPriceInr}
                          onChange={(e) =>
                            updateToolField(
                              idx,
                              'estimatedUnitPriceInr',
                              Number(e.target.value)
                            )
                          }
                          className="w-20 rounded border border-zinc-200 bg-white px-1.5 py-1 font-mono dark:border-zinc-700 dark:bg-zinc-950"
                        />
                      </td>
                      <td className="py-2.5 px-2 font-mono font-semibold">
                        {formatInr(tool.totalCostInr)}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => removeTool(idx)}
                          className="rounded p-1 text-zinc-400 hover:text-rose-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">No extra tools or consumables listed.</p>
          )}
        </div>

        {/* Adjustable Overheads */}
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Development & Contingency
          </h3>
          <div className="mt-4 space-y-4 text-xs">
            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-300">
                Development / Fabrication Cost (₹)
              </label>
              <input
                type="number"
                min="0"
                value={summary.estimatedDevelopmentCostInr}
                onChange={(e) =>
                  applyChange((prev) => ({
                    ...prev,
                    estimate: {
                      ...prev.estimate,
                      estimatedDevelopmentCostInr: Number(e.target.value),
                      costSummary: {
                        ...prev.estimate.costSummary,
                        estimatedDevelopmentCostInr: Number(e.target.value),
                      },
                    },
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="block font-medium text-zinc-600 dark:text-zinc-300">
                Contingency Buffer ({summary.contingencyPercentage}%)
              </label>
              <input
                type="range"
                min="0"
                max="30"
                step="1"
                value={summary.contingencyPercentage}
                onChange={(e) =>
                  applyChange((prev) => ({
                    ...prev,
                    estimate: {
                      ...prev.estimate,
                      contingencyPercentage: Number(e.target.value),
                      costSummary: {
                        ...prev.estimate.costSummary,
                        contingencyPercentage: Number(e.target.value),
                      },
                    },
                  }))
                }
                className="mt-2 w-full accent-indigo-600"
              />
            </div>

            <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <div className="flex justify-between text-zinc-500">
                <span>Components</span>
                <span className="font-mono">{formatInr(summary.componentsSubtotalInr)}</span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Tools & Consumables</span>
                <span className="font-mono">{formatInr(summary.toolsSubtotalInr)}</span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Development</span>
                <span className="font-mono">
                  {formatInr(summary.estimatedDevelopmentCostInr)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Contingency</span>
                <span className="font-mono">{formatInr(summary.contingencyCostInr)}</span>
              </div>
              <div className="flex justify-between border-t border-zinc-200 pt-2 text-sm font-bold text-zinc-900 dark:border-zinc-800 dark:text-zinc-100">
                <span>Grand Total</span>
                <span className="font-mono">{formatInr(summary.finalEstimatedCostInr)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* AI Cost Reduction Suggestions & Implementation Phases */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mb-3 flex items-center gap-2">
            <TrendingDown className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              AI Cost-Reduction Suggestions
            </h3>
          </div>
          <div className="space-y-3">
            {(est.costReductionSuggestions || []).map((s, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-zinc-100 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {s.title}
                  </span>
                  {s.estimatedSavingsInr > 0 && (
                    <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                      Save ~{formatInr(s.estimatedSavingsInr)}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {s.description}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="mb-3 flex items-center gap-2">
            <Lightbulb className="h-4 w-4 text-amber-500" />
            <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Implementation Roadmap & Technical Risks
            </h3>
          </div>
          {est.implementationPhases?.length > 0 && (
            <ol className="space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
              {est.implementationPhases.map((phase, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-50 font-mono text-[11px] font-semibold text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                    {idx + 1}
                  </span>
                  <span className="pt-0.5">{phase}</span>
                </li>
              ))}
            </ol>
          )}
          {est.riskFactors?.length > 0 && (
            <div className="mt-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Key Technical Risks
              </p>
              <ul className="space-y-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                {est.riskFactors.map((risk, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                    <span>{risk}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Embedded Context-Aware AI Assistant */}
      <AiAssistant project={draft} />
    </div>
  );
}
