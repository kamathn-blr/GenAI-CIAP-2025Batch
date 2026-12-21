'use client';

import { useActionState } from 'react';
import { sendTestWebhookAction, type ProfileFormState } from '@/app/profile/actions';

export function WebhookForm() {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    sendTestWebhookAction,
    {},
  );

  return (
    <section className="workspace-panel" aria-labelledby="webhook-title">
      <p className="eyebrow">INTEGRATIONS</p>
      <h2 id="webhook-title">Catalog webhook</h2>
      <p className="small">
        Send a signed <code>catalog.updated</code> JSON payload (HMAC-SHA256) to your public HTTPS endpoint.
      </p>
      <form action={formAction} className="auth-form">
        <label className="field-label">
          <span>Endpoint URL (HTTPS)</span>
          <input
            name="url"
            type="url"
            required
            placeholder="https://example.com/webhooks/curio"
            className="field-input"
          />
        </label>
        <label className="field-label">
          <span>Signing secret (32+ characters)</span>
          <input
            name="secret"
            type="password"
            required
            minLength={32}
            autoComplete="off"
            placeholder="At least 32 characters"
            className="field-input"
          />
        </label>
        <div>
          <button type="submit" className="button secondary" disabled={pending}>
            {pending ? 'Sending…' : 'Send catalog webhook'}
          </button>
        </div>
        {state.error ? (
          <p role="alert" className="form-status form-error">
            {state.error}
          </p>
        ) : null}
        {state.message ? (
          <p role="status" className="form-status form-success">
            {state.message}
          </p>
        ) : null}
      </form>
    </section>
  );
}
