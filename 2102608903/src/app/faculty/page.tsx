import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import {
  createCourseAction,
  createLessonAction,
  submitCourseForReviewAction,
} from './actions';

export default async function FacultyPage() {
  const session = await requireRole(['instructor', 'admin'], '/faculty');
  const supabase = await createClient();

  let query = supabase
    .from('courses')
    .select('id, title, slug, category, level, status, lessons(id, title, position)')
    .order('created_at', { ascending: false });

  if (session.role !== 'admin') {
    query = query.eq('instructor_id', session.user.id);
  }

  const { data: courses } = await query;

  return (
    <section className="section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">INSTRUCTOR WORKSPACE</p>
          <h1 className="page-title">Manage courses</h1>
          <p className="lead">
            Create draft courses, add lessons, and submit them for administrator publication.
          </p>
        </div>
        <Link className="button secondary" href="/classroom">
          Back to classroom
        </Link>
      </div>

      <div className="workspace-grid">
        <section className="workspace-panel">
          <h2>Create draft course</h2>
          <form action={createCourseAction} className="auth-form">
            <label className="field-label">
              <span>Course title</span>
              <input name="title" type="text" required minLength={3} className="field-input" />
            </label>
            <label className="field-label">
              <span>URL slug (lowercase, hyphens)</span>
              <input
                name="slug"
                type="text"
                required
                pattern="[a-z0-9-]+"
                placeholder="intro-to-networking"
                className="field-input"
              />
            </label>
            <label className="field-label">
              <span>Category</span>
              <input
                name="category"
                type="text"
                required
                placeholder="Development"
                className="field-input"
              />
            </label>
            <label className="field-label">
              <span>Level</span>
              <select name="level" className="field-input" defaultValue="Beginner">
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </label>
            <label className="field-label">
              <span>Card color</span>
              <select name="color" className="field-input" defaultValue="sage">
                <option value="sage">Sage</option>
                <option value="sand">Sand</option>
                <option value="sky">Sky</option>
              </select>
            </label>
            <label className="field-label">
              <span>Summary</span>
              <textarea name="summary" required minLength={10} rows={3} className="field-input" />
            </label>
            <button type="submit" className="button">
              Create draft
            </button>
          </form>
        </section>

        <section className="workspace-panel">
          <h2>Add lesson to a course</h2>
          {!courses?.length ? (
            <p className="muted">Create a course first before adding lessons.</p>
          ) : (
            <form action={createLessonAction} className="auth-form">
              <label className="field-label">
                <span>Course</span>
                <select name="courseId" className="field-input" required>
                  {courses.map(course => (
                    <option key={course.id} value={course.id}>
                      {course.title} ({course.status})
                    </option>
                  ))}
                </select>
              </label>
              <label className="field-label">
                <span>Lesson title</span>
                <input name="title" type="text" required minLength={3} className="field-input" />
              </label>
              <label className="field-label">
                <span>Lesson slug</span>
                <input
                  name="slug"
                  type="text"
                  required
                  pattern="[a-z0-9-]+"
                  placeholder="lesson-one"
                  className="field-input"
                />
              </label>
              <div className="field-row">
                <label className="field-label">
                  <span>Position</span>
                  <input name="position" type="number" min={1} defaultValue={1} required className="field-input" />
                </label>
                <label className="field-label">
                  <span>Minutes</span>
                  <input name="minutes" type="number" min={1} defaultValue={5} required className="field-input" />
                </label>
              </div>
              <label className="field-label">
                <span>Lesson content (separate paragraphs with a blank line)</span>
                <textarea name="body" required minLength={10} rows={4} className="field-input" />
              </label>
              <label className="field-label">
                <span>Practice exercise</span>
                <textarea name="exercise" rows={2} className="field-input" />
              </label>
              <label className="checkbox-label">
                <input name="isPreview" type="checkbox" />
                <span>Allow public preview before enrollment</span>
              </label>
              <button type="submit" className="button">
                Add lesson
              </button>
            </form>
          )}
        </section>
      </div>

      <div className="workspace-block">
        <h2>Your courses ({courses?.length ?? 0})</h2>
        <div className="course-grid">
          {(courses ?? []).map(course => (
            <article className="course-card" key={course.id}>
              <div className="card-body">
                <div className="meta">
                  {course.category} <span>·</span> {course.status.toUpperCase()}
                </div>
                <h3>{course.title}</h3>
                <p>{course.lessons?.length ?? 0} lessons</p>
                <div className="card-bottom">
                  <Link href={`/classroom/${course.id}`}>Inspect</Link>
                  {course.status === 'draft' && (
                    <form action={submitCourseForReviewAction}>
                      <input type="hidden" name="courseId" value={course.id} />
                      <button type="submit" className="button secondary">
                        Submit for review
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
