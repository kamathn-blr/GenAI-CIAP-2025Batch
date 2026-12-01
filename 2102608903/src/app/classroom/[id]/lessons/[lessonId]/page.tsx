import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CourseHelper } from '@/components/course-helper';
import { LessonQuiz } from '@/components/lesson-quiz';
import { requireUser } from '@/lib/auth';
import { getPublicQuizQuestions } from '@/lib/quizzes';
import { createClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';
import { toggleLessonProgressAction } from '@/app/classroom/actions';

export default async function ClassroomLessonPage({
  params,
}: {
  params: Promise<{ id: string; lessonId: string }>;
}) {
  const { id, lessonId } = await params;
  if (!uuidSchema.safeParse(id).success || !uuidSchema.safeParse(lessonId).success) {
    notFound();
  }
  const session = await requireUser(`/classroom/${id}/lessons/${lessonId}`);
  const supabase = await createClient();

  const [{ data: course }, { data: lesson }, { data: enrollment }] = await Promise.all([
    supabase
      .from('courses')
      .select('id, title, instructor_id, status')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('lessons')
      .select('id, title, minutes, position, paragraphs, exercise, is_preview')
      .eq('id', lessonId)
      .eq('course_id', id)
      .maybeSingle(),
    supabase
      .from('enrollments')
      .select('id, lesson_progress(lesson_id)')
      .eq('course_id', id)
      .eq('student_id', session.user.id)
      .maybeSingle(),
  ]);

  if (!course || !lesson) notFound();

  const isPrivileged =
    course.instructor_id === session.user.id || session.role === 'admin';
  const canReadLesson =
    isPrivileged ||
    (course.status === 'published' && (Boolean(enrollment) || lesson.is_preview));
  if (!canReadLesson) notFound();

  const isCompleted = Boolean(
    enrollment?.lesson_progress?.some(item => item.lesson_id === lesson.id),
  );

  return (
    <section className="section">
      <Link className="back" href={`/classroom/${course.id}`}>
        {course.title}
      </Link>
      <article className="lesson-content">
        <p className="eyebrow">
          LESSON {lesson.position} · {lesson.minutes} MIN READ
        </p>
        <h1 className="page-title">{lesson.title}</h1>
        {(lesson.paragraphs ?? []).map((paragraph: string, idx: number) => (
          <p key={idx}>{paragraph}</p>
        ))}
        {lesson.exercise ? (
          <section className="exercise">
            <p className="eyebrow">PUT IT INTO PRACTICE</p>
            <h2>Your turn</h2>
            <p>{lesson.exercise}</p>
          </section>
        ) : null}

        {enrollment ? (
          <form action={toggleLessonProgressAction} className="completion">
            <input type="hidden" name="enrollmentId" value={enrollment.id} />
            <input type="hidden" name="lessonId" value={lesson.id} />
            <input type="hidden" name="courseId" value={course.id} />
            <input type="hidden" name="completed" value={String(isCompleted)} />
            <button type="submit" className="button">
              {isCompleted ? 'Completed ✓ (Undo)' : 'Mark lesson complete'}
            </button>
          </form>
        ) : (
          <p className="small">
            Preview mode — enroll in the course to save lesson completion.
          </p>
        )}
        <LessonQuiz
          courseId={course.id}
          lessonId={lesson.id}
          source="classroom"
          questions={getPublicQuizQuestions(lesson.id)}
        />
        <CourseHelper
          courseId={course.id}
          lessonId={lesson.id}
          source="classroom"
        />
      </article>
    </section>
  );
}
