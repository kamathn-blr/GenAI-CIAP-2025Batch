import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Calculator,
  CheckCircle2,
  Code2,
  Cpu,
  FileDown,
  Layers,
  ShieldCheck,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { EXAMPLE_PROJECTS, formatInr } from '../utils/formatters.js';

const STATS = [
  { label: 'Engineering Domains', value: '8+' },
  { label: 'Catalogue Baselines', value: '50+ Parts' },
  { label: 'Cost Engine', value: 'INR Deterministic' },
  { label: 'Developer Ready', value: 'REST + Webhooks' },
];

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Gemini Structured Analysis',
    desc: 'Transforms plain-English project ideas into a structured Bill of Materials with component purposes, tools, and viable alternatives.',
  },
  {
    icon: ShieldCheck,
    title: 'Backend-Verified Cost Math',
    desc: 'Never trusts raw LLM arithmetic. Every subtotal, contingency buffer, and budget utilization percentage is computed deterministically.',
  },
  {
    icon: BarChart3,
    title: 'Interactive Charts & Editing',
    desc: 'Edit quantities or approximate INR prices inline, add custom components, and inspect category splits and budget headroom in real time.',
  },
  {
    icon: Bot,
    title: 'Context-Aware AI Mentor',
    desc: 'Ask Gemini how to hit a ₹5,000 budget, swap expensive sensors for cheaper equivalents, or understand how any module works.',
  },
  {
    icon: FileDown,
    title: 'PDF & CSV BOM Exports',
    desc: 'Download print-ready engineering cost reports in PDF or spreadsheet-ready CSV Bills of Materials for college submissions.',
  },
  {
    icon: Webhook,
    title: 'Authenticated API & Webhooks',
    desc: 'Integrate external tools via Bearer API keys, complete REST endpoints, and retry-enabled estimate completion webhooks.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Describe Your Project',
    desc: 'Enter your engineering domain, complexity level, target INR budget, technical requirements, and expected features.',
  },
  {
    step: '02',
    title: 'AI + Catalogue Analysis',
    desc: 'Google Gemini maps requirements to hardware/software parts anchored against our configurable INR price catalogue.',
  },
  {
    step: '03',
    title: 'Simulate & Customize',
    desc: 'Tweak quantities, test cheaper alternatives, adjust contingency %, and chat with the AI Assistant to optimize cost.',
  },
  {
    step: '04',
    title: 'Save, Compare & Export',
    desc: 'Store estimates in project history, compare multiple builds side-by-side, and export PDF/CSV or trigger webhooks.',
  },
];

export default function HomePage() {
  const navigate = useNavigate();

  function launchExample(example) {
    navigate('/estimator', { state: { prefill: example } });
  }

  return (
    <div className="bg-grid-pattern">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="pointer-events-none absolute inset-x-0 -top-24 mx-auto h-72 max-w-4xl rounded-full bg-gradient-to-r from-indigo-500/20 via-violet-500/15 to-cyan-500/20 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
              <Cpu className="h-3.5 w-3.5" />
              Google Gemini AI • INR Engineering Cost Engine
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-zinc-900 sm:text-5xl lg:text-6xl dark:text-zinc-50">
              Engineering Project Cost &amp; Component Estimator
            </h1>
            <p className="mt-5 text-base leading-relaxed text-zinc-600 sm:text-lg dark:text-zinc-400">
              Turn any electronics, IoT, robotics, mechanical, civil, or software project idea
              into an itemized Bill of Materials, approximate INR pricing, budget feasibility
              charts, and actionable cost-saving advice in seconds.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <Link
                to="/estimator"
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500"
              >
                <Calculator className="h-4 w-4" />
                Start Estimating
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/api-docs"
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
              >
                <Code2 className="h-4 w-4" />
                REST API &amp; Webhooks
              </Link>
            </div>
          </div>

          {/* Stats Strip */}
          <div className="mx-auto mt-14 grid max-w-4xl grid-cols-2 gap-4 sm:grid-cols-4">
            {STATS.map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-zinc-200/90 bg-white/90 p-4 text-center shadow-sm backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/80"
              >
                <div className="text-lg font-bold tracking-tight text-zinc-900 sm:text-xl dark:text-zinc-50">
                  {stat.value}
                </div>
                <div className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                  {stat.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
            Built for Engineering Students &amp; Hardware Developers
          </h2>
          <p className="mt-2.5 text-sm text-zinc-600 dark:text-zinc-400">
            Transparent approximate pricing combined with deterministic backend calculations.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-indigo-500/40"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/15 dark:text-indigo-300">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="border-y border-zinc-200/80 bg-white/80 py-16 dark:border-zinc-800/80 dark:bg-zinc-950/70">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
              How It Works
            </h2>
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
              From project synopsis to verified Bill of Materials in four steps.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-zinc-200 bg-zinc-50/70 p-5 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <span className="font-mono text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Example Projects */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-zinc-50">
              Try Sample Engineering Projects
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Load any starter template straight into the estimator and run a live Gemini analysis.
            </p>
          </div>
          <Link
            to="/catalogue"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
          >
            <Layers className="h-4 w-4" />
            Browse INR Component Catalogue
          </Link>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
          {EXAMPLE_PROJECTS.map((example) => (
            <div
              key={example.projectName}
              className="flex flex-col justify-between rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    {example.domain}
                  </span>
                  <span className="font-mono text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Budget: {formatInr(example.budgetInr)}
                  </span>
                </div>
                <h3 className="mt-3 text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {example.projectName}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                  {example.projectDescription}
                </p>
                <div className="mt-3 flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{example.complexity} Complexity</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => launchExample(example)}
                className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-2.5 text-xs font-semibold text-zinc-800 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:border-indigo-500/50 dark:hover:bg-indigo-500/10"
              >
                Load in Estimator
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
