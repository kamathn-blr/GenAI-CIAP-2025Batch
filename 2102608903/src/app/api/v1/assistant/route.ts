import { z } from 'zod';
import { courses as demoCourses } from '@/lib/courses';
import { generateAssistantReply } from '@/lib/assistant';
import { getSessionContext } from '@/lib/auth';
import { resolveConfiguredOrigin } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';

const MAX_BODY_BYTES = 16_384;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 20;

// Single-instance burst throttle; multi-instance production limits require a shared store (e.g. Redis).
const requestBuckets = new Map<string, { count: number; resetAt: number }>();

const MAX_RATE_BUCKETS = 1000;

function isRateLimited(key: string): boolean {
  const now = Date.now();
  if (requestBuckets.size >= MAX_RATE_BUCKETS) {
    for (const [k, v] of requestBuckets) {
      if (v.resetAt <= now) requestBuckets.delete(k);
    }
    if (requestBuckets.size >= MAX_RATE_BUCKETS) {
      const oldest = requestBuckets.keys().next().value;
      if (oldest) requestBuckets.delete(oldest);
    }
  }
  const entry = requestBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    requestBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return true;
  }
  entry.count += 1;
  return false;
}

const requestSchema = z.object({
  question: z.string().trim().min(1).max(500),
  courseId: z.string().trim().min(1).max(120),
  lessonId: z.string().trim().min(1).max(120),
  source: z.enum(['public', 'classroom']).default('public'),
});

export async function POST(request: Request) {
  const clientIp =
    request.headers.get('x-real-ip')?.trim() ||
    request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ||
    'local';
  if (isRateLimited(clientIp)) {
    return Response.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait a minute.' } },
      { status: 429, headers: { 'Retry-After': '60' } },
    );
  }

  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return Response.json(
      { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' } },
      { status: 413 },
    );
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return Response.json(
      { error: { code: 'INVALID_BODY', message: 'Could not read request body.' } },
      { status: 400 },
    );
  }

  if (Buffer.byteLength(rawText, 'utf8') > MAX_BODY_BYTES) {
    return Response.json(
      { error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request payload is too large.' } },
      { status: 413 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return Response.json(
      { error: { code: 'INVALID_JSON', message: 'Invalid JSON request body.' } },
      { status: 400 },
    );
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      {
        error: {
          code: 'INVALID_INPUT',
          message: parsed.error.issues[0]?.message ?? 'Invalid assistant request.',
        },
      },
      { status: 400 },
    );
  }

  const { question, courseId, lessonId, source } = parsed.data;

  if (source === 'public') {
    const course = demoCourses.find(c => c.id === courseId);
    const lesson = course?.lessons.find(l => l.id === lessonId);
    if (!course || !lesson) {
      return Response.json(
        { error: { code: 'NOT_FOUND', message: 'Course or lesson not found.' } },
        { status: 404 },
      );
    }

    const result = generateAssistantReply(course, lesson.id, question);
    return Response.json(
      { data: result },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  if (!uuidSchema.safeParse(courseId).success || !uuidSchema.safeParse(lessonId).success) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Course or lesson not found.' } },
      { status: 404 },
    );
  }

  // Enforce same-origin for cookie-authenticated classroom requests.
  const secFetchSite = request.headers.get('sec-fetch-site');
  if (secFetchSite && secFetchSite !== 'same-origin' && secFetchSite !== 'none') {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'Cross-origin classroom requests are not allowed.' } },
      { status: 403 },
    );
  }
  const originHeader = request.headers.get('origin');
  const expectedOrigin = resolveConfiguredOrigin(new URL(request.url).origin);
  if (originHeader) {
    try {
      if (new URL(originHeader).origin !== expectedOrigin) {
        return Response.json(
          { error: { code: 'FORBIDDEN', message: 'Cross-origin classroom requests are not allowed.' } },
          { status: 403 },
        );
      }
    } catch {
      return Response.json(
        { error: { code: 'FORBIDDEN', message: 'Invalid request origin.' } },
        { status: 403 },
      );
    }
  }

  // Authenticated classroom source: verify user, active status, and course/lesson access.
  const session = await getSessionContext();
  if (!session.user || !session.role) {
    return Response.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sign in to use the classroom assistant.' } },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const [{ data: course }, { data: lessons }, { data: enrollment }] = await Promise.all([
    supabase
      .from('courses')
      .select('id, title, instructor_id, status')
      .eq('id', courseId)
      .maybeSingle(),
    supabase
      .from('lessons')
      .select('id, title, minutes, paragraphs, exercise, is_preview, position')
      .eq('course_id', courseId)
      .order('position', { ascending: true }),
    supabase
      .from('enrollments')
      .select('id')
      .eq('course_id', courseId)
      .eq('student_id', session.user.id)
      .maybeSingle(),
  ]);

  const targetLesson = (lessons ?? []).find(l => l.id === lessonId);
  if (!course || !targetLesson) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Course or lesson not found.' } },
      { status: 404 },
    );
  }

  const isPrivileged =
    course.instructor_id === session.user.id || session.role === 'admin';
  const hasAccess =
    isPrivileged ||
    (course.status === 'published' && (Boolean(enrollment) || targetLesson.is_preview));

  if (!hasAccess) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'Enroll in this course to access this lesson.' } },
      { status: 403 },
    );
  }

  const visibleLessons =
    isPrivileged || enrollment
      ? lessons ?? []
      : (lessons ?? []).filter(l => l.is_preview);

  const result = generateAssistantReply(
    {
      id: course.id,
      title: course.title,
      lessons: visibleLessons.map(l => ({
        id: l.id,
        title: l.title,
        minutes: l.minutes,
        paragraphs: l.paragraphs ?? [],
        exercise: l.exercise ?? '',
      })),
    },
    targetLesson.id,
    question,
  );

  return Response.json(
    { data: result },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
