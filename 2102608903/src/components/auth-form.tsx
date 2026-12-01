'use client';

import { useActionState } from 'react';
import type { AuthFormState } from '@/app/auth/actions';

type Field = {
  name: string;
  label: string;
  type: 'text' | 'email' | 'password';
  autoComplete?: string;
  placeholder?: string;
  minLength?: number;
};

export function AuthForm({
  action,
  submitLabel,
  fields,
  nextPath,
  initialError,
}: {
  action: (prev: AuthFormState, formData: FormData) => Promise<AuthFormState>;
  submitLabel: string;
  fields: Field[];
  nextPath?: string;
  initialError?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {
    error: initialError,
  });

  return (
    <form action={formAction} className="auth-form">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
      {fields.map(field => (
        <label key={field.name} className="field-label">
          <span>{field.label}</span>
          <input
            name={field.name}
            type={field.type}
            required
            minLength={field.minLength}
            autoComplete={field.autoComplete}
            placeholder={field.placeholder}
            className="field-input"
          />
        </label>
      ))}
      <button type="submit" className="button" disabled={pending}>
        {pending ? 'Please wait…' : submitLabel}
      </button>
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
