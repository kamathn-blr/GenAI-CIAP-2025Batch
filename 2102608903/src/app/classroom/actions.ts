'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';

export async function enrollInCourseAction(formData: FormData) {
  const session = await requireUser('/classroom');
  const parsed = uuidSchema.safeParse(formData.get('courseId'));
  if (!parsed.success) return;

  const supabase = await createClient();
  const { data: course } = await supabase
    .from('courses')
    .select('id, status')
    .eq('id', parsed.data)
    .eq('status', 'published')
    .maybeSingle();
  if (!course) return;

  const { error } = await supabase
    .from('enrollments')
    .upsert(
      { student_id: session.user.id, course_id: parsed.data },
      { onConflict: 'student_id,course_id', ignoreDuplicates: true },
    );
  if (error) {
    console.error('Course enrollment failed:', error.code, error.message);
    return;
  }

  revalidatePath('/classroom');
  revalidatePath(`/classroom/${parsed.data}`);
}

export async function toggleLessonProgressAction(formData: FormData) {
  const session = await requireUser('/classroom');
  const enrollmentId = uuidSchema.safeParse(formData.get('enrollmentId'));
  const lessonId = uuidSchema.safeParse(formData.get('lessonId'));
  const courseId = uuidSchema.safeParse(formData.get('courseId'));
  const completed = formData.get('completed') === 'true';

  if (!enrollmentId.success || !lessonId.success || !courseId.success) return;

  const supabase = await createClient();
  const [{ data: enrollment }, { data: lesson }] = await Promise.all([
    supabase
      .from('enrollments')
      .select('id')
      .eq('id', enrollmentId.data)
      .eq('student_id', session.user.id)
      .eq('course_id', courseId.data)
      .maybeSingle(),
    supabase
      .from('lessons')
      .select('id')
      .eq('id', lessonId.data)
      .eq('course_id', courseId.data)
      .maybeSingle(),
  ]);
  if (!enrollment || !lesson) return;

  const { error } = completed
    ? await supabase
        .from('lesson_progress')
        .delete()
        .eq('enrollment_id', enrollmentId.data)
        .eq('lesson_id', lessonId.data)
    : await supabase
        .from('lesson_progress')
        .upsert(
          { enrollment_id: enrollmentId.data, lesson_id: lessonId.data },
          { onConflict: 'enrollment_id,lesson_id', ignoreDuplicates: true },
        );
  if (error) {
    console.error('Lesson progress update failed:', error.code, error.message);
    return;
  }

  revalidatePath('/classroom');
  revalidatePath(`/classroom/${courseId.data}`);
  revalidatePath(`/classroom/${courseId.data}/lessons/${lessonId.data}`);
}
