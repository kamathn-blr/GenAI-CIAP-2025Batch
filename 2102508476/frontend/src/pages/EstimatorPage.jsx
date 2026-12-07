import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Calculator,
  Loader2,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { api } from '../services/api.js';
import {
  COMPLEXITY_OPTIONS,
  DOMAIN_OPTIONS,
  EXAMPLE_PROJECTS,
} from '../utils/formatters.js';
import ResultsDashboard from '../components/ResultsDashboard.jsx';

const INITIAL_FORM = {
  projectName: '',
  projectDescription: '',
  domain: 'IoT',
  complexity: 'Intermediate',
  budgetInr: 6000,
  requirements: '',
  expectedFeatures: '',
};

export default function EstimatorPage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const projectIdParam = searchParams.get('projectId');

  const [form, setForm] = useState(() => {
    if (location.state?.prefill) {
      return { ...INITIAL_FORM, ...location.state.prefill };
    }
    return INITIAL_FORM;
  });

  const [activeProject, setActiveProject] = useState(null);
  const [loadingEstimate, setLoadingEstimate] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savingUpdate, setSavingUpdate] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (location.state?.prefill) {
      setForm({ ...INITIAL_FORM, ...location.state.prefill });
    }
  }, [location.state]);

  useEffect(() => {
    if (!projectIdParam) return;
    setLoadingSaved(true);
    setError(null);
    api
      .getProject(projectIdParam)
      .then((res) => {
        const proj = res.data;
        setActiveProject(proj);
        setForm({
          projectName: proj.projectName,
          projectDescription: proj.projectDescription,
          domain: proj.domain,
          complexity: proj.complexity,
          budgetInr: proj.budgetInr,
          requirements: proj.requirements || '',
          expectedFeatures: proj.expectedFeatures || '',
        });
      })
      .catch((err) => {
        setError({
          code: err.code,
          message: err.message || 'Could not load the requested project.',
        });
      })
      .finally(() => setLoadingSaved(false));
  }, [projectIdParam]);

  function validateForm() {
    const errs = {};
    if (!form.projectName.trim() || form.projectName.trim().length < 2) {
      errs.projectName = 'Project name must be at least 2 characters.';
    }
    if (!form.projectDescription.trim() || form.projectDescription.trim().length < 10) {
      errs.projectDescription = 'Provide at least 10 characters describing the project.';
    }
    if (!Number(form.budgetInr) || Number(form.budgetInr) < 100) {
      errs.budgetInr = 'Budget must be at least ₹100 INR.';
    }
    if (!form.requirements.trim() || form.requirements.trim().length < 3) {
      errs.requirements = 'Specify technical or hardware requirements.';
    }
    if (!form.expectedFeatures.trim() || form.expectedFeatures.trim().length < 3) {
      errs.expectedFeatures = 'List expected features or deliverables.';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  async function runEstimate(e) {
    if (e) e.preventDefault();
    if (!validateForm()) return;

    setLoadingEstimate(true);
    setError(null);

    try {
      const res = await api.generateEstimate({
        ...form,
        budgetInr: Number(form.budgetInr),
        saveProject: true,
      });
      setActiveProject(res.data);
    } catch (err) {
      setError({
        code: err.code,
        message: err.message || 'Failed to generate estimate.',
      });
    } finally {
      setLoadingEstimate(false);
    }
  }

  async function handleSaveUpdate(updatedProject) {
    setSavingUpdate(true);
    setError(null);
    try {
      const payload = {
        projectName: updatedProject.projectName,
        projectDescription: updatedProject.projectDescription,
        domain: updatedProject.domain,
        complexity: updatedProject.complexity,
        budgetInr: Number(updatedProject.budgetInr),
        requirements: updatedProject.requirements,
        expectedFeatures: updatedProject.expectedFeatures,
        estimate: {
          projectOverview: updatedProject.estimate.projectOverview,
          components: updatedProject.estimate.components,
          toolsAndMaterials: updatedProject.estimate.toolsAndMaterials,
          estimatedDevelopmentCostInr:
            updatedProject.estimate.costSummary.estimatedDevelopmentCostInr,
          contingencyPercentage:
            updatedProject.estimate.costSummary.contingencyPercentage,
          costReductionSuggestions: updatedProject.estimate.costReductionSuggestions,
          implementationPhases: updatedProject.estimate.implementationPhases,
          riskFactors: updatedProject.estimate.riskFactors,
        },
      };

      const res = updatedProject.id
        ? await api.updateProject(updatedProject.id, payload)
        : await api.saveProject(payload);

      setActiveProject(res.data);
      return true;
    } catch (err) {
      setError({ code: err.code, message: err.message });
      return false;
    } finally {
      setSavingUpdate(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
            Project Cost &amp; Component Estimator
          </h1>
          <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
            Describe your engineering build and let Google Gemini generate a structured INR
            Bill of Materials with backend-verified totals.
          </p>
        </div>

        {/* Quick Example Loader */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-zinc-500">Quick fill:</span>
          {EXAMPLE_PROJECTS.map((ex) => (
            <button
              key={ex.projectName}
              type="button"
              onClick={() => {
                setForm(ex);
                setFieldErrors({});
              }}
              className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:border-indigo-300 hover:text-indigo-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
            >
              {ex.domain}
            </button>
          ))}
        </div>
      </div>

      {/* Input Form Card */}
      <form
        onSubmit={runEstimate}
        className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70"
      >
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              1. Project Name *
            </label>
            <input
              type="text"
              value={form.projectName}
              onChange={(e) => setForm({ ...form, projectName: e.target.value })}
              placeholder="e.g., Smart Solar Irrigation Controller"
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors.projectName && (
              <p className="mt-1 text-xs text-rose-500">{fieldErrors.projectName}</p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                3. Domain *
              </label>
              <select
                value={form.domain}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {DOMAIN_OPTIONS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                4. Complexity *
              </label>
              <select
                value={form.complexity}
                onChange={(e) => setForm({ ...form, complexity: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {COMPLEXITY_OPTIONS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                5. Budget (INR) *
              </label>
              <input
                type="number"
                min="100"
                step="50"
                value={form.budgetInr}
                onChange={(e) => setForm({ ...form, budgetInr: e.target.value })}
                className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 font-mono text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              {fieldErrors.budgetInr && (
                <p className="mt-1 text-xs text-rose-500">{fieldErrors.budgetInr}</p>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              2. Project Description *
            </label>
            <textarea
              rows={3}
              value={form.projectDescription}
              onChange={(e) => setForm({ ...form, projectDescription: e.target.value })}
              placeholder="Explain the problem your project solves, operating environment, and overall architecture..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors.projectDescription && (
              <p className="mt-1 text-xs text-rose-500">{fieldErrors.projectDescription}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              6. Project Requirements *
            </label>
            <textarea
              rows={3}
              value={form.requirements}
              onChange={(e) => setForm({ ...form, requirements: e.target.value })}
              placeholder="e.g., Microcontroller with Wi-Fi, soil moisture sensing, 12V water pump, battery backup..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors.requirements && (
              <p className="mt-1 text-xs text-rose-500">{fieldErrors.requirements}</p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
              7. Expected Features *
            </label>
            <textarea
              rows={3}
              value={form.expectedFeatures}
              onChange={(e) => setForm({ ...form, expectedFeatures: e.target.value })}
              placeholder="e.g., Automated pump control, OLED status display, mobile dashboard alerts, low-water cutoff..."
              className="mt-1.5 w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
            {fieldErrors.expectedFeatures && (
              <p className="mt-1 text-xs text-rose-500">{fieldErrors.expectedFeatures}</p>
            )}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
            <span>
              Generates structured JSON via Gemini AI &amp; saves automatically to Project
              History
            </span>
          </div>

          <button
            type="submit"
            disabled={loadingEstimate}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loadingEstimate ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyzing with Gemini AI...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Generate Estimate
              </>
            )}
          </button>
        </div>
      </form>

      {/* Error Display */}
      {error && (
        <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
            <div>
              <p className="font-semibold">
                {error.code === 'GEMINI_NOT_CONFIGURED'
                  ? 'Gemini API Key Not Configured'
                  : 'Estimation Error'}
              </p>
              <p className="mt-1 text-xs leading-relaxed">{error.message}</p>
              {error.code === 'GEMINI_NOT_CONFIGURED' && (
                <div className="mt-3 rounded-lg bg-white/80 p-3 font-mono text-xs text-zinc-800 dark:bg-zinc-950/80 dark:text-zinc-200">
                  1. Open <strong>backend/.env</strong> (or copy <code>backend/.env.example</code>)
                  <br />
                  2. Set <strong>GEMINI_API_KEY=your_actual_google_gemini_key</strong>
                  <br />
                  3. Restart the backend server and click Generate Estimate again.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Loading Indicator */}
      {(loadingEstimate || loadingSaved) && (
        <div className="mt-8 flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-white py-16 text-center dark:border-zinc-800 dark:bg-zinc-900/70">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
            <Calculator className="h-6 w-6 animate-pulse" />
          </div>
          <p className="mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
            {loadingSaved
              ? 'Loading saved project...'
              : 'Generating Bill of Materials & Cost Analysis...'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Consulting Google Gemini AI, matching INR catalogue baselines, and verifying
            totals
          </p>
        </div>
      )}

      {/* Results Dashboard */}
      {!loadingEstimate && !loadingSaved && activeProject && (
        <div className="mt-8">
          <ResultsDashboard
            project={activeProject}
            onSaveUpdate={handleSaveUpdate}
            onRegenerate={() => runEstimate()}
            isSaving={savingUpdate}
            isRegenerating={loadingEstimate}
          />
        </div>
      )}
    </div>
  );
}
