import { z } from 'zod';
import { getSessionContext } from '@/lib/auth';
import { courses as demoCourses } from '@/lib/courses';
import { gradeLessonQuiz } from '@/lib/quizzes';
import { resolveConfiguredOrigin } from '@/lib/supabase/config';
import { createClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';

const MAX_BODY_BYTES = 16_384;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 30;
const MAX_RATE_BUCKETS = 1000;

const requestBuckets = new Map<string, { count: number; resetAt: number }>();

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
  if (entry.count >= RATE_LIMIT_MAX) return true;
  entry.count += 1;
  return false;
}

const requestSchema = z.object({
  courseId: z.string().trim().min(1).max(120),
  lessonId: z.string().trim().min(1).max(120),
  source: z.enum(['public', 'classroom']).default('public'),
  answers: z.record(z.string().max(16), z.number().int().min(0).max(5)),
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
      { error: { code: 'INVALID_INPUT', message: parsed.error.issues[0]?.message ?? 'Invalid quiz submission.' } },
      { status: 400 },
    );
  }

  const { courseId, lessonId, source, answers } = parsed.data;

  if (source === 'public') {
    const course = demoCourses.find(c => c.id === courseId);
    const lesson = course?.lessons.find(l => l.id === lessonId);
    const result = course && lesson ? gradeLessonQuiz(lesson.id, answers) : null;
    if (!result) {
      return Response.json(
        { error: { code: 'NOT_FOUND', message: 'Quiz not found for this lesson.' } },
        { status: 404 },
      );
    }
    return Response.json({ data: result }, { headers: { 'Cache-Control': 'no-store' } });
  }

  if (!uuidSchema.safeParse(courseId).success || !uuidSchema.safeParse(lessonId).success) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Course or lesson not found.' } },
      { status: 404 },
    );
  }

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

  const session = await getSessionContext();
  if (!session.user || !session.role) {
    return Response.json(
      { error: { code: 'UNAUTHORIZED', message: 'Sign in to check classroom quizzes.' } },
      { status: 401 },
    );
  }

  const supabase = await createClient();
  const [{ data: course }, { data: lesson }, { data: enrollment }] = await Promise.all([
    supabase
      .from('courses')
      .select('id, instructor_id, status')
      .eq('id', courseId)
      .maybeSingle(),
    supabase
      .from('lessons')
      .select('id, is_preview')
      .eq('id', lessonId)
      .eq('course_id', courseId)
      .maybeSingle(),
    supabase
      .from('enrollments')
      .select('id')
      .eq('course_id', courseId)
      .eq('student_id', session.user.id)
      .maybeSingle(),
  ]);

  if (!course || !lesson) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Course or lesson not found.' } },
      { status: 404 },
    );
  }

  const isPrivileged =
    course.instructor_id === session.user.id || session.role === 'admin';
  const hasAccess =
    isPrivileged ||
    (course.status === 'published' && (Boolean(enrollment) || lesson.is_preview));
  if (!hasAccess) {
    return Response.json(
      { error: { code: 'FORBIDDEN', message: 'Enroll in this course to access this quiz.' } },
      { status: 403 },
    );
  }

  const result = gradeLessonQuiz(lesson.id, answers);
  if (!result) {
    return Response.json(
      { error: { code: 'NOT_FOUND', message: 'Quiz not found for this lesson.' } },
      { status: 404 },
    );
  }

  return Response.json({ data: result }, { headers: { 'Cache-Control': 'no-store' } });
}
