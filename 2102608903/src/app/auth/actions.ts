'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { resolveConfiguredOrigin } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import {
  emailSchema,
  loginSchema,
  passwordSchema,
  resolvePostLoginPath,
  signupSchema,
} from '@/lib/validation';

export type AuthFormState = {
  error?: string;
  message?: string;
};

async function getOrigin(): Promise<string> {
  const hdrs = await headers();
  const rawHost = hdrs.get('host') ?? 'localhost:3000';
  const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
  const isLocal = safeHost.startsWith('localhost') || safeHost.startsWith('127.0.0.1');
  return resolveConfiguredOrigin(`${isLocal ? 'http' : 'https'}://${safeHost}`);
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid login details.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error || !data.user) {
    if (error?.message?.toLowerCase().includes('fetch failed')) {
      console.error('Login fetch failed:', error);
      return {
        error:
          'Could not reach Supabase Auth from the server. Restart `npm run dev` if you recently edited .env and check your connection.',
      };
    }
    if (error?.code === 'email_not_confirmed') {
      return { error: 'Please confirm your email address using the link sent to your inbox before signing in.' };
    }
    return { error: 'Invalid email or password.' };
  }

  const { data: roleRow, error: roleError } = await supabase
    .from('user_roles')
    .select('role, suspended_at')
    .eq('user_id', data.user.id)
    .maybeSingle();

  if (roleError) {
    console.error('Login role lookup failed:', roleError.code, roleError.message);
    await supabase.auth.signOut();
    return {
      error: 'Sign-in is temporarily unavailable. Please try again later.',
    };
  }

  if (roleRow?.suspended_at) {
    await supabase.auth.signOut();
    return { error: 'Your account has been suspended. Contact an administrator.' };
  }

  const role = (roleRow?.role ?? 'student') as 'student' | 'instructor' | 'admin';
  redirect(resolvePostLoginPath(formData.get('next')?.toString(), role));
}

export async function signupAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = signupSchema.safeParse({
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid signup details.' };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
    },
  });

  if (error) {
    console.error('Signup failed:', error.code, error.message);
    if (error.message?.toLowerCase().includes('fetch failed')) {
      return {
        error:
          'Could not reach Supabase Auth from the server. Restart `npm run dev` if you recently edited .env and check your connection.',
      };
    }
    if (error.code === 'over_email_send_rate_limit' || error.status === 429) {
      return { error: 'Too many confirmation emails sent recently. Please wait a few minutes and try again.' };
    }
    if (error.code === 'user_already_exists' || error.code === 'email_exists') {
      return {
        error: 'Could not complete registration with this email. If you already have an account, try signing in.',
      };
    }
    if (error.code === 'weak_password') {
      return { error: error.message };
    }
    if (error.message?.toLowerCase().includes('database error')) {
      return {
        error: 'Account setup could not be completed right now. Please try again later.',
      };
    }
    return { error: 'Could not create account. Please verify your details and try again.' };
  }

  if (data.session) {
    redirect('/classroom');
  }

  // Fallback: attempt immediate sign-in if Supabase didn't attach a session on signUp
  const { data: signInData } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (signInData.session) {
    redirect('/classroom');
  }

  return {
    error:
      'Account created. Please confirm your email address from the link sent to your inbox before signing in.',
  };
}

export async function forgotPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = emailSchema.safeParse({ email: formData.get('email') });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Enter a valid email address.' };
  }

  const origin = await getOrigin();
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${origin}/auth/callback?next=/reset-password`,
  });

  return {
    message:
      'If an account exists for that email address, a password reset link has been sent.',
  };
}

export async function resetPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = passwordSchema.safeParse({ password: formData.get('password') });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'Invalid password.' };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { error: 'Your reset session has expired. Request a new password reset link.' };
  }

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    return { error: 'Could not update password. Please try again.' };
  }

  redirect('/classroom');
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/');
}
