import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { uuidSchema } from '@/lib/validation';
import { enrollInCourseAction } from '../actions';

export default async function ClassroomCoursePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) notFound();
  const session = await requireUser(`/classroom/${id}`);
  const supabase = await createClient();

  const [{ data: course }, { data: enrollment }] = await Promise.all([
    supabase
      .from('courses')
      .select('id, title, category, level, summary, color, status, instructor_id')
      .eq('id', id)
      .maybeSingle(),
    supabase
      .from('enrollments')
      .select('id, lesson_progress(lesson_id)')
      .eq('course_id', id)
      .eq('student_id', session.user.id)
      .maybeSingle(),
  ]);

  if (!course) notFound();

  const isPrivileged =
    course.instructor_id === session.user.id || session.role === 'admin';
  if (!isPrivileged && course.status !== 'published') notFound();

  const { data: lessons } = await supabase
    .from('lessons')
    .select('id, title, minutes, position, is_preview')
    .eq('course_id', course.id)
    .order('position', { ascending: true });

  const completed = new Set((enrollment?.lesson_progress ?? []).map(p => p.lesson_id));
  const canReadAll =
    Boolean(enrollment) ||
    course.instructor_id === session.user.id ||
    session.role === 'admin';

  return (
    <section className="section">
      <Link className="back" href="/classroom">
        Back to classroom
      </Link>
      <div className="detail-grid">
        <div>
          <p className="eyebrow">
            {course.category} / {course.level}
          </p>
          <h1 className="page-title">{course.title}</h1>
          <p className="lead">{course.summary}</p>
          <h2 className="curriculum-title">Course lessons</h2>
          <ol className="curriculum">
            {(lessons ?? []).map(lesson => {
              const accessible = canReadAll || lesson.is_preview;
              const isDone = completed.has(lesson.id);
              return (
                <li key={lesson.id}>
                  {accessible ? (
                    <Link href={`/classroom/${course.id}/lessons/${lesson.id}`}>
                      <span className="lesson-number">
                        {String(lesson.position).padStart(2, '0')}
                      </span>
                      <span>
                        {lesson.title}
                        {isDone ? ' ✓' : lesson.is_preview && !enrollment ? ' (Preview)' : ''}
                      </span>
                      <span className="small">{lesson.minutes} min</span>
                    </Link>
                  ) : (
                    <div className="lesson-locked">
                      <span className="lesson-number">
                        {String(lesson.position).padStart(2, '0')}
                      </span>
                      <span>{lesson.title} (Enroll to unlock)</span>
                      <span className="small">{lesson.minutes} min</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </div>

        <aside className="enroll-card">
          <div className="enroll-body">
            <p className="eyebrow">ENROLLMENT STATUS</p>
            <h2>{enrollment ? 'You are enrolled' : 'Join this course'}</h2>
            <p>
              {enrollment
                ? `${completed.size} of ${lessons?.length ?? 0} lessons completed.`
                : 'Enroll to unlock all lessons and save your progress.'}
            </p>
            {!enrollment && course.status === 'published' && (
              <form action={enrollInCourseAction}>
                <input type="hidden" name="courseId" value={course.id} />
                <button type="submit" className="button">
                  Enroll for free
                </button>
              </form>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
