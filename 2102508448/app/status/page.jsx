'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { CheckCircle2, XCircle, Loader2, Activity, RefreshCw } from 'lucide-react';
import StaticPageShell from '../components/StaticPageShell';

function StatusBadge({ status }) {
  if (status === 'loading') return <Loader2 className="w-4 h-4 animate-spin text-sky-400" />;
  if (status === 'operational') return <CheckCircle2 className="w-4 h-4 text-emerald-400" />;
  return <XCircle className="w-4 h-4 text-rose-400" />;
}

export default function StatusPage() {
  const [checkedAt, setCheckedAt] = useState('Pending live probe...');
  const [services, setServices] = useState([
    { key: 'health', name: 'Conversion & Health API (/api/v1/health)', status: 'loading', latency: null, detail: 'Checking...' },
    { key: 'gemini', name: 'AI Transpiler Engine (Google Gemini)', status: 'loading', latency: null, detail: 'Checking...' },
    { key: 'auth', name: 'Authentication Session Service', status: 'loading', latency: null, detail: 'Checking...' },
    { key: 'db', name: 'Database (Neon PostgreSQL)', status: 'loading', latency: null, detail: 'Checking...' },
  ]);

  const runChecks = useCallback(async () => {
    setServices((prev) => prev.map((s) => ({ ...s, status: 'loading', detail: 'Checking...' })));

    let healthData = null;
    let healthLatency = null;
    let healthOk = false;
    try {
      const t0 = performance.now();
      const res = await fetch('/api/v1/health', { cache: 'no-store' });
      healthLatency = Math.round(performance.now() - t0);
      healthOk = res.ok;
      healthData = await res.json().catch(() => null);
    } catch {
      healthOk = false;
    }

    let sessionData = null;
    let sessionLatency = null;
    let sessionOk = false;
    try {
      const t1 = performance.now();
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      sessionLatency = Math.round(performance.now() - t1);
      sessionOk = res.ok;
      sessionData = await res.json().catch(() => null);
    } catch {
      sessionOk = false;
    }

    setServices([
      {
        key: 'health',
        name: 'Conversion & Health API (/api/v1/health)',
        status: healthOk ? 'operational' : 'down',
        latency: healthLatency,
        detail: healthOk ? 'Operational' : 'Unreachable',
      },
      {
        key: 'gemini',
        name: 'AI Transpiler Engine (Google Gemini)',
        status: healthOk ? 'operational' : 'down',
        latency: healthLatency,
        detail: healthOk
          ? healthData?.engine?.status === 'CONFIGURED'
            ? 'Gemini Key Configured'
            : 'Deterministic Fallback Ready'
          : 'Unknown',
      },
      {
        key: 'auth',
        name: 'Authentication Session Service',
        status: sessionOk ? 'operational' : 'down',
        latency: sessionLatency,
        detail: sessionOk ? 'Operational' : 'Unreachable',
      },
      {
        key: 'db',
        name: 'Database (Neon PostgreSQL)',
        status: sessionOk ? (sessionData?.dbConfigured ? 'operational' : 'degraded') : 'down',
        latency: sessionLatency,
        detail: sessionOk
          ? sessionData?.dbConfigured
            ? 'Connected'
            : 'Not Configured'
          : 'Unknown',
      },
    ]);
    setCheckedAt(
      `Last checked at ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
    );
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runChecks();
    }, 0);
    return () => clearTimeout(timer);
  }, [runChecks]);

  const anyLoading = services.some((c) => c.status === 'loading');
  const allOk = services.every((c) => c.status === 'operational');

  return (
    <StaticPageShell>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Activity className="w-7 h-7 text-orange-400" />
          <h1 className="text-3xl font-bold tracking-tight heading-font">System Status</h1>
        </div>
        <button
          type="button"
          onClick={() => void runChecks()}
          disabled={anyLoading}
          className="t-btn-secondary px-3 py-1.5 text-xs font-mono inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${anyLoading ? 'animate-spin' : ''}`} />
          <span>Re-check</span>
        </button>
      </div>

      <div className={`t-surface p-5 flex items-center gap-3 ${anyLoading ? '' : allOk ? 'border-emerald-500/40' : 'border-amber-500/40'}`}>
        {anyLoading ? (
          <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
        ) : allOk ? (
          <CheckCircle2 className="w-6 h-6 text-emerald-400" />
        ) : (
          <XCircle className="w-6 h-6 text-amber-400" />
        )}
        <div>
          <div className="font-semibold text-sm">
            {anyLoading ? 'Checking live service endpoints...' : allOk ? 'All Core Services Operational' : 'Degraded or Unconfigured Component'}
          </div>
          <div className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
            {checkedAt}
          </div>
        </div>
      </div>

      <div className="t-surface divide-y" style={{ borderColor: 'var(--border-color)' }}>
        {services.map((svc) => (
          <div key={svc.key} className="px-5 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <StatusBadge status={svc.status} />
              <span className="text-sm font-medium">{svc.name}</span>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
              {svc.latency !== null && <span>{svc.latency}ms</span>}
              <span className={
                svc.status === 'operational' ? 'text-emerald-400' :
                svc.status === 'loading' ? 'text-sky-400' :
                svc.status === 'degraded' ? 'text-amber-400' : 'text-rose-400'
              }>
                {svc.detail}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="t-surface p-5 space-y-2">
        <h2 className="text-sm font-semibold">Infrastructure Disclosures</h2>
        <div className="text-xs space-y-1" style={{ color: 'var(--text-secondary)' }}>
          <p><strong>Hosting:</strong> Vercel Serverless Functions (Node.js 24)</p>
          <p><strong>Database:</strong> Neon Serverless PostgreSQL</p>
          <p><strong>AI Engine:</strong> Google Gemini API (@google/genai) + Deterministic AST Fallback</p>
          <p><strong>Execution Sandbox:</strong> External Wandbox CPython 3.13 &amp; OpenJDK 21 API (runs on explicit user trigger)</p>
        </div>
      </div>
    </StaticPageShell>
  );
}
