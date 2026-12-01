'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { courseSchema, lessonSchema } from '@/lib/validation';

const uuidSchema = z.string().uuid();

export async function createCourseAction(formData: FormData) {
  const session = await requireRole(['instructor', 'admin'], '/faculty');
  const parsed = courseSchema.safeParse({
    title: formData.get('title'),
    slug: formData.get('slug'),
    category: formData.get('category'),
    level: formData.get('level'),
    summary: formData.get('summary'),
    color: formData.get('color') ?? 'sage',
  });
  if (!parsed.success) return;

  const supabase = await createClient();
  const { error } = await supabase.from('courses').insert({
    instructor_id: session.user.id,
    title: parsed.data.title,
    slug: parsed.data.slug,
    category: parsed.data.category,
    level: parsed.data.level,
    summary: parsed.data.summary,
    color: parsed.data.color,
    status: 'draft',
  });
  if (error) {
    console.error('Create course failed:', error.code, error.message);
    return;
  }

  revalidatePath('/faculty');
}

export async function createLessonAction(formData: FormData) {
  const session = await requireRole(['instructor', 'admin'], '/faculty');
  const courseId = uuidSchema.safeParse(formData.get('courseId'));
  const parsed = lessonSchema.safeParse({
    title: formData.get('title'),
    slug: formData.get('slug'),
    minutes: formData.get('minutes'),
    position: formData.get('position'),
    body: formData.get('body'),
    exercise: formData.get('exercise') ?? '',
    isPreview: formData.get('isPreview') === 'on',
  });

  if (!courseId.success || !parsed.success) return;

  const supabase = await createClient();
  // Verify ownership unless admin
  if (session.role !== 'admin') {
    const { data: course } = await supabase
      .from('courses')
      .select('id')
      .eq('id', courseId.data)
      .eq('instructor_id', session.user.id)
      .maybeSingle();
    if (!course) return;
  }

  const paragraphs = parsed.data.body
    .split(/\r?\n\s*\r?\n/)
    .map(p => p.trim())
    .filter(Boolean);

  const { error } = await supabase.from('lessons').insert({
    course_id: courseId.data,
    title: parsed.data.title,
    slug: parsed.data.slug,
    minutes: parsed.data.minutes,
    position: parsed.data.position,
    paragraphs,
    exercise: parsed.data.exercise,
    is_preview: parsed.data.isPreview,
  });
  if (error) {
    console.error('Create lesson failed:', error.code, error.message);
    return;
  }

  revalidatePath('/faculty');
  revalidatePath(`/classroom/${courseId.data}`);
}

export async function submitCourseForReviewAction(formData: FormData) {
  const session = await requireRole(['instructor', 'admin'], '/faculty');
  const courseId = uuidSchema.safeParse(formData.get('courseId'));
  if (!courseId.success) return;

  const supabase = await createClient();
  let query = supabase
    .from('courses')
    .update({ status: 'pending' })
    .eq('id', courseId.data)
    .eq('status', 'draft');

  if (session.role !== 'admin') {
    query = query.eq('instructor_id', session.user.id);
  }
  const { error } = await query;
  if (error) {
    console.error('Submit course for review failed:', error.code, error.message);
    return;
  }

  revalidatePath('/faculty');
  revalidatePath('/admin');
}
