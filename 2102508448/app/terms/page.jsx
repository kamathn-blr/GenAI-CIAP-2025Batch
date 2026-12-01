'use client';

import React from 'react';
import { FileText } from 'lucide-react';
import StaticPageShell from '../components/StaticPageShell';

export default function TermsPage() {
  return (
    <StaticPageShell>
      <div className="flex items-center gap-3">
        <FileText className="w-7 h-7 text-orange-400" />
        <h1 className="text-3xl font-bold tracking-tight heading-font">Terms of Service</h1>
      </div>
      <p className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>Last updated: December 2026</p>

      <div className="t-surface p-6 space-y-6 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>1. Acceptance</h2>
          <p>By accessing or using J-Forge (&quot;the Service&quot;), you agree to these Terms of Service.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>2. Scope &amp; Limitations of Verification</h2>
          <p>J-Forge is an educational and developer Python-to-Java transpilation studio supporting Java 11, 17, and 21 LTS targets. Output parity checks compare supplied test inputs in remote CPython 3.13 / OpenJDK 21 containers via Wandbox and do not constitute formal proof of equivalence across untested code paths.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>3. Acceptable Use</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li>Do not submit abusive payloads, credential secrets, or attempts to exploit external compilation sandboxes.</li>
            <li>Respect published HTTP rate limits and per-account quotas.</li>
            <li>Do not use webhook targets pointing to internal or private network addresses.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>4. Intellectual Property</h2>
          <p>You retain full ownership of all source code you submit and generated Java output you download.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>5. Disclaimer</h2>
          <p>The Service is provided &quot;as is&quot; without warranties of any kind. Always inspect and test generated Java code in your target JDK environment prior to production deployment.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>6. Contact</h2>
          <p>Questions about these terms? Contact <a href="mailto:AryanX.mac@gmail.com" className="text-orange-400 hover:underline">AryanX.mac@gmail.com</a>.</p>
        </section>
      </div>
    </StaticPageShell>
  );
}
