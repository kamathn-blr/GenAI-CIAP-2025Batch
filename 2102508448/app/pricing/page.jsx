'use client';

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, Zap, ShieldCheck, GraduationCap } from 'lucide-react';
import StaticPageShell from '../components/StaticPageShell';

const tiers = [
  {
    name: 'Guest Trial',
    price: 'Free',
    period: 'no sign-in',
    description: 'Try Python-to-Java conversion, compatibility scanning, and remote verification immediately.',
    features: [
      'Up to 3 AI conversions per day',
      'Deterministic AST fallback included',
      'Python compatibility & dependency scan',
      'CPython 3.13 & OpenJDK 21 verification',
      'Local browser workspace draft persistence',
    ],
    cta: 'Launch Studio',
    href: '/',
    highlight: false,
    icon: Zap,
  },
  {
    name: 'Developer Account',
    price: 'Free',
    period: 'with sign-in',
    description: 'Full academic & developer workspace with cloud-synced conversion history.',
    features: [
      'Higher per-user conversion & AI quota',
      'Neon Postgres synced history (exportable JSON)',
      'Maven & Gradle project migration ZIPs',
      'AI Code Intelligence (Explain, Optimize, JUnit 5)',
      'Webhook inspector & API playground access',
    ],
    cta: 'Sign In / Create Account',
    href: '/login',
    highlight: true,
    icon: GraduationCap,
    badge: 'Recommended',
  },
  {
    name: 'Self-Hosted / Gateway',
    price: 'Open Source',
    period: 'bring your keys',
    description: 'Run your own J-Forge instance with custom GEMINI_API_KEY and APP_API_KEY quotas.',
    features: [
      'Configurable REST gateway (/api/v1/convert)',
      'HMAC-SHA256 webhook verification',
      'Prometheus metrics (/api/v1/metrics)',
      'OpenAPI 3.1 specification (/api/v1/openapi.json)',
      'Configurable Neon PostgreSQL storage',
    ],
    cta: 'View on GitHub',
    href: 'https://github.com/negiaryan19/py2java-transpiler',
    external: true,
    highlight: false,
    icon: ShieldCheck,
  },
];

export default function PricingPage() {
  return (
    <StaticPageShell maxWidthClass="max-w-5xl">
      <div className="text-center space-y-3">
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight heading-font">
          Plans &amp; Access Tiers
        </h1>
        <p className="text-sm font-mono" style={{ color: 'var(--text-secondary)' }}>
          Open academic project — start free with zero credit card required.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {tiers.map((tier) => {
          const Icon = tier.icon;
          return (
            <div
              key={tier.name}
              className={`t-surface p-6 space-y-5 relative flex flex-col justify-between ${tier.highlight ? 'ring-2 ring-orange-500/60' : ''}`}
            >
              <div className="space-y-4">
                {tier.badge && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-orange-500 text-white">
                    {tier.badge}
                  </span>
                )}
                <div className="flex items-center gap-2">
                  <Icon className="w-5 h-5 text-orange-400" />
                  <h2 className="text-lg font-bold">{tier.name}</h2>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-2xl font-bold">{tier.price}</span>
                  {tier.period && (
                    <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                      ({tier.period})
                    </span>
                  )}
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {tier.description}
                </p>
                <ul className="space-y-2">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 text-emerald-400 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {tier.external ? (
                <a
                  href={tier.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`block text-center text-xs font-mono py-2.5 rounded-lg ${tier.highlight ? 't-btn-primary' : 't-btn-secondary'}`}
                >
                  {tier.cta}
                </a>
              ) : (
                <Link
                  href={tier.href}
                  className={`block text-center text-xs font-mono py-2.5 rounded-lg ${tier.highlight ? 't-btn-primary' : 't-btn-secondary'}`}
                >
                  {tier.cta}
                </Link>
              )}
            </div>
          );
        })}
      </div>

      <div className="t-surface p-6 space-y-4">
        <h2 className="text-lg font-bold">Frequently Asked Questions</h2>
        {[
          { q: 'Is J-Forge free to use?', a: 'Yes. Guest users can try up to 3 conversions per day, and signed-in accounts receive extended platform quotas at no cost.' },
          { q: 'What Python syntax is accepted?', a: 'J-Forge accepts valid Python 3 source code. Java, C++, and syntactically invalid Python files are rejected before conversion.' },
          { q: 'Which Java LTS versions can I target?', a: 'J-Forge targets Java 11, Java 17, and Java 21 LTS (default: Java 21 LTS), while remote compilation runs on OpenJDK 21 via Wandbox.' },
          { q: 'How are my account history and data handled?', a: 'Signed-in users can inspect, export as JSON, or permanently delete their stored history anytime in Settings → Account & Privacy.' },
        ].map(({ q, a }) => (
          <details key={q} className="group">
            <summary className="cursor-pointer text-sm font-semibold py-2 hover:text-orange-400 list-none flex items-center gap-2">
              <span className="text-orange-400 group-open:rotate-90 transition-transform">▸</span>
              {q}
            </summary>
            <p className="text-xs pl-5 pb-2" style={{ color: 'var(--text-secondary)' }}>{a}</p>
          </details>
        ))}
      </div>
    </StaticPageShell>
  );
}
