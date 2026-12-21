import { z } from 'zod';

export function getSafeRedirectPath(raw: string | null | undefined, fallback = '/classroom'): string {
  if (
    !raw ||
    !raw.startsWith('/') ||
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /[\u0000-\u001F\u007F]/.test(raw)
  ) {
    return fallback;
  }
  try {
    const parsed = new URL(raw, 'https://curio.local');
    if (parsed.origin !== 'https://curio.local' || !parsed.pathname.startsWith('/')) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function resolvePostLoginPath(
  rawNext: string | null | undefined,
  role: 'student' | 'instructor' | 'admin',
): string {
  const safePath = getSafeRedirectPath(rawNext, '/classroom');
  if ((safePath === '/admin' || safePath.startsWith('/admin/')) && role !== 'admin') {
    return '/forbidden?from=admin';
  }
  if (
    (safePath === '/faculty' || safePath.startsWith('/faculty/')) &&
    role !== 'instructor' &&
    role !== 'admin'
  ) {
    return '/forbidden?from=faculty';
  }
  return safePath;
}

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const signupSchema = z.object({
  displayName: z.string().trim().min(2, 'Enter your display name (at least 2 characters).').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const emailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
});

export const passwordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const courseSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters.').max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
    .min(3)
    .max(80),
  category: z.string().trim().min(2, 'Category is required.').max(40),
  level: z.enum(['Beginner', 'Intermediate', 'Advanced']),
  summary: z.string().trim().min(10, 'Summary must be at least 10 characters.').max(500),
  color: z.enum(['sage', 'sand', 'sky']),
});

export const lessonSchema = z.object({
  title: z.string().trim().min(3, 'Lesson title must be at least 3 characters.').max(140),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
    .min(2)
    .max(80),
  minutes: z.coerce.number().int().min(1).max(180),
  position: z.coerce.number().int().min(1).max(500),
  body: z.string().trim().min(10, 'Lesson content must be at least 10 characters.').max(10000),
  exercise: z.string().trim().max(2000).default(''),
  isPreview: z.boolean().default(false),
});

export const uuidSchema = z.string().uuid('Invalid identifier.');

export const profileSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(2, 'Display name must be at least 2 characters.')
    .max(80, 'Display name must be 80 characters or less.'),
});

export const deleteAccountSchema = z.object({
  confirmation: z
    .string()
    .trim()
    .refine(val => val === 'DELETE', 'Type DELETE to confirm account deletion.'),
  password: z.string().min(8, 'Enter your current password.').max(128),
});

export const roleUpdateSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(['student', 'instructor', 'admin']),
  suspended: z.boolean(),
});

export const courseStatusSchema = z.object({
  courseId: z.string().uuid(),
  status: z.enum(['draft', 'pending', 'published', 'archived']),
});

export const webhookTestSchema = z.object({
  url: z.string().trim().url('Enter a valid HTTPS webhook URL.').max(300),
  secret: z
    .string()
    .min(32, 'Signing secret must be at least 32 characters.')
    .max(256, 'Signing secret must be 256 characters or less.')
    .refine(val => new Set(val).size >= 8, 'Use a stronger signing secret with at least 8 distinct characters.'),
});
