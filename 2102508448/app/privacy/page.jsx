'use client';

import React from 'react';
import { Shield } from 'lucide-react';
import StaticPageShell from '../components/StaticPageShell';

export default function PrivacyPage() {
  return (
    <StaticPageShell>
      <div className="flex items-center gap-3">
        <Shield className="w-7 h-7 text-orange-400" />
        <h1 className="text-3xl font-bold tracking-tight heading-font">Privacy Policy</h1>
      </div>
      <p className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>Last updated: December 2026</p>

      <div className="t-surface p-6 space-y-6 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>1. Information We Collect</h2>
          <p><strong>Account Information:</strong> When you register with email/password, we collect your name, email address, optional organization/role, and a salted password hash. When optional Google OAuth is enabled, we receive basic OpenID profile fields (name and email).</p>
          <p><strong>Conversion Data:</strong> Signed-in users can save conversion snapshots (Python source, Java output, target version, verification status) to Neon PostgreSQL. Unsaved guest drafts remain in your browser&apos;s local storage.</p>
          <p><strong>Security &amp; Rate-Limit Telemetry:</strong> IP/user quota buckets and webhook replay claim IDs are temporarily stored in PostgreSQL with expiration timestamps to prevent abuse.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>2. External Processing Partners</h2>
          <p>When you explicitly trigger AI conversion/diagnostics or remote execution/verification:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>Source snippets may be sent to the <strong>Google Gemini API</strong> when a Gemini key is active.</li>
            <li>Code submitted to Run Python, Run Java, Verify, or Repair is compiled and executed inside public remote <strong>Wandbox</strong> CPython 3.13 / OpenJDK 21 containers. Do not submit confidential secrets or private credentials inside code editors.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>3. Data Storage &amp; Security</h2>
          <p>Account data is stored in Neon PostgreSQL over TLS. Passwords are hashed using <strong>PBKDF2-SHA512 (120,000 iterations with 32-byte random salt)</strong>. Sessions use HMAC-SHA256 signed <code className="text-orange-400">HttpOnly</code> cookies.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>4. Your Rights</h2>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Export:</strong> Download your account profile and saved conversion history as JSON from <strong>Settings → Account &amp; Privacy</strong>.</li>
            <li><strong>Delete:</strong> Permanently delete your account, conversion history, and reset codes anytime from <strong>Settings → Account &amp; Privacy</strong>.</li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>5. Cookies</h2>
          <p>J-Forge uses a single strictly necessary session cookie (<code className="text-orange-400">jforge_session</code>) for authentication. No advertising or third-party tracking cookies are used.</p>
        </section>

        <section className="space-y-2">
          <h2 className="text-base font-semibold" style={{ color: 'var(--text-main)' }}>6. Contact</h2>
          <p>Questions about privacy? Email <a href="mailto:AryanX.mac@gmail.com" className="text-orange-400 hover:underline">AryanX.mac@gmail.com</a>.</p>
        </section>
      </div>
    </StaticPageShell>
  );
}
