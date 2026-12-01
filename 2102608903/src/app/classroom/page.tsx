import Link from 'next/link';
import {
  ClassroomCatalog,
  type ClassroomCourseCard,
} from '@/components/classroom-catalog';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

type LessonSummary = {
  id: string;
  title: string;
  position: number;
  minutes: number;
};

export default async function ClassroomPage() {
  const session = await requireUser('/classroom');
  const supabase = await createClient();

  const [
    { data: enrollments, error: enrollError },
    { data: courses, error: coursesError },
  ] = await Promise.all([
    supabase
      .from('enrollments')
      .select('id, course_id, enrolled_at, lesson_progress(lesson_id)')
      .eq('student_id', session.user.id),
    supabase
      .from('courses')
      .select(
        'id, slug, title, category, level, summary, color, status, lessons(id, title, position, minutes)',
      )
      .eq('status', 'published')
      .order('created_at', { ascending: true }),
  ]);

  const enrolledMap = new Map(
    (enrollments ?? []).map(item => [
      item.course_id,
      {
        enrollmentId: item.id,
        completedIds: new Set((item.lesson_progress ?? []).map(p => p.lesson_id)),
      },
    ]),
  );

  const normalizedCourses = (courses ?? []).map(course => ({
    ...course,
    sortedLessons: ([...(course.lessons ?? [])] as LessonSummary[]).sort(
      (a, b) => a.position - b.position,
    ),
  }));

  const enrolledCourses = normalizedCourses.filter(c => enrolledMap.has(c.id));
  const availableCourses: ClassroomCourseCard[] = normalizedCourses
    .filter(c => !enrolledMap.has(c.id))
    .map(c => ({
      id: c.id,
      title: c.title,
      category: c.category,
      level: c.level,
      summary: c.summary,
      color: c.color,
      lessonCount: c.sortedLessons.length,
      totalMinutes: c.sortedLessons.reduce((sum, l) => sum + (l.minutes ?? 0), 0),
    }));

  const totalCompletedLessons = enrolledCourses.reduce(
    (sum, c) => sum + (enrolledMap.get(c.id)?.completedIds.size ?? 0),
    0,
  );

  return (
    <section className="section section-compact">
      <div className="section-heading">
        <div>
          <h1 className="page-title">Welcome back, {session.displayName}</h1>
          <p className="lead">
            Pick up your active lessons or enroll for free in any published course. Progress saves automatically to your account.
          </p>
        </div>
        <div className="workspace-links">
          <Link className="button secondary compact" href="/profile">
            Profile
          </Link>
          {(session.role === 'instructor' || session.role === 'admin') && (
            <Link className="button secondary compact" href="/faculty">
              Faculty workspace
            </Link>
          )}
          {session.role === 'admin' && (
            <Link className="button secondary compact" href="/admin">
              Admin console
            </Link>
          )}
        </div>
      </div>

      <div className="classroom-summary" aria-label="Learning overview">
        <div className="summary-stat">
          <span className="small muted">Enrolled courses</span>
          <strong>{enrolledCourses.length}</strong>
        </div>
        <div className="summary-stat">
          <span className="small muted">Lessons completed</span>
          <strong>{totalCompletedLessons}</strong>
        </div>
        <div className="summary-stat">
          <span className="small muted">Available free courses</span>
          <strong>{availableCourses.length}</strong>
        </div>
      </div>

      {(enrollError || coursesError) && (
        <div className="empty" role="alert">
          <h2>Database setup required</h2>
          <p>
            Could not load classroom courses. Ensure the latest schema and seed migrations have been applied.
          </p>
        </div>
      )}

      <div className="workspace-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">IN PROGRESS</p>
            <h2>My enrolled courses ({enrolledCourses.length})</h2>
          </div>
        </div>

        {enrolledCourses.length === 0 ? (
          <div className="empty">
            <span className="empty-icon" aria-hidden="true">
              ↗
            </span>
            <h3>Your classroom starts here</h3>
            <p>
              Enroll for free in any course below to unlock all lessons and save your progress across devices.
            </p>
          </div>
        ) : (
          <div className="learning-list">
            {enrolledCourses.map(course => {
              const completed = enrolledMap.get(course.id)?.completedIds ?? new Set<string>();
              const total = course.sortedLessons.length;
              const doneCount = course.sortedLessons.filter(l => completed.has(l.id)).length;
              const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
              const nextLesson =
                course.sortedLessons.find(l => !completed.has(l.id)) ??
                course.sortedLessons[0];
              const isFinished = total > 0 && doneCount === total;

              return (
                <article className="learning-card" key={course.id}>
                  <div
                    className="learning-mark"
                    style={{ background: `var(--${course.color}, var(--sage))` }}
                    aria-hidden="true"
                  >
                    {course.category === 'Development'
                      ? '{ }'
                      : course.category === 'Data'
                        ? '▤'
                        : '◇'}
                  </div>
                  <div className="learning-info">
                    <p className="eyebrow">
                      {course.category} · {course.level}
                    </p>
                    <h3>
                      <Link href={`/classroom/${course.id}`}>{course.title}</Link>
                    </h3>
                    <progress
                      value={doneCount}
                      max={Math.max(total, 1)}
                      aria-label={`${course.title} completion`}
                    />
                    <p className="small">
                      {doneCount} of {total} lessons completed ({pct}%)
                      {nextLesson && !isFinished ? ` · Next: ${nextLesson.title}` : ''}
                    </p>
                  </div>
                  <div className="learning-actions">
                    {nextLesson ? (
                      <Link
                        className="button compact"
                        href={`/classroom/${course.id}/lessons/${nextLesson.id}`}
                      >
                        {isFinished ? 'Review course' : doneCount === 0 ? 'Start learning' : 'Continue learning'}
                      </Link>
                    ) : null}
                    <Link className="button secondary compact" href={`/classroom/${course.id}`}>
                      Syllabus
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <div className="workspace-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">EXPLORE FREE COURSES</p>
            <h2>Available published courses ({availableCourses.length})</h2>
          </div>
        </div>
        <ClassroomCatalog courses={availableCourses} />
      </div>
    </section>
  );
}
