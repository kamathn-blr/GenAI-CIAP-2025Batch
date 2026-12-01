'use client';

import { useActionState } from 'react';
import { updateProfileAction, type ProfileFormState } from '@/app/profile/actions';

export function ProfileForm({ initialDisplayName }: { initialDisplayName: string }) {
  const [state, formAction, pending] = useActionState<ProfileFormState, FormData>(
    updateProfileAction,
    {},
  );

  return (
    <form action={formAction} className="auth-form">
      <label className="field-label">
        <span>Display name</span>
        <input
          name="displayName"
          type="text"
          required
          minLength={2}
          maxLength={80}
          defaultValue={initialDisplayName}
          className="field-input"
        />
      </label>
      <div>
        <button type="submit" className="button" disabled={pending}>
          {pending ? 'Saving…' : 'Save profile'}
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
  );
}
