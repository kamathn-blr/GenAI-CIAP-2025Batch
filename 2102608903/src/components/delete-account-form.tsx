'use client';

import { useActionState, useState } from 'react';
import { deleteAccountAction, type ProfileFormState } from '@/app/profile/actions';

export function DeleteAccountForm() {
  const [expanded, setExpanded] = useState(false);
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    deleteAccountAction,
    {},
  );

  return (
    <section className="workspace-panel danger-panel" aria-labelledby="delete-account-title">
      <p className="eyebrow danger-eyebrow">DANGER ZONE</p>
      <h2 id="delete-account-title">Delete account</h2>
      <p className="small">
        Permanently delete your account, classroom enrollments, and saved lesson progress. This cannot be undone.
      </p>

      {!expanded ? (
        <div className="profile-actions">
          <button
            type="button"
            className="button danger compact"
            onClick={() => setExpanded(true)}
          >
            Delete account
          </button>
        </div>
      ) : (
        <form action={formAction} className="auth-form">
          <label className="field-label">
            <span>Type DELETE to confirm</span>
            <input
              name="confirmation"
              type="text"
              required
              autoComplete="off"
              placeholder="DELETE"
              className="field-input"
            />
          </label>
          <label className="field-label">
            <span>Current password</span>
            <input
              name="password"
              type="password"
              required
              minLength={8}
              autoComplete="current-password"
              className="field-input"
            />
          </label>
          <div className="profile-actions">
            <button type="submit" className="button danger compact" disabled={pending}>
              {pending ? 'Deleting account…' : 'Permanently delete account'}
            </button>
            <button
              type="button"
              className="button secondary compact"
              disabled={pending}
              onClick={() => setExpanded(false)}
            >
              Cancel
            </button>
          </div>
          {state.error ? (
            <p role="alert" className="form-status form-error">
              {state.error}
            </p>
          ) : null}
        </form>
      )}
    </section>
  );
}
