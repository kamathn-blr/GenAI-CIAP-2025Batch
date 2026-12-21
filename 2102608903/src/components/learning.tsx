'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CourseArtwork } from '@/components/classroom-catalog';
import { FilterSelect } from '@/components/filter-select';
import { courses } from '@/lib/courses';
import { parseProgress, type Progress } from '@/lib/progress';

const storageKey = 'opencourse-demo-v1';

function readProgress(): Progress {
  return parseProgress(localStorage.getItem(storageKey));
}

function useProgress() {
  const [progress, setProgress] = useState<Progress>({});
  const [ready, setReady] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    const load = () => { try { setProgress(readProgress()); } catch { setNotice('Browser storage could not be read. You can still explore every sample lesson.'); } setReady(true); };
    load(); window.addEventListener('storage', load);
  return () => window.removeEventListener('storage', load);
  }, []);
  function save(next: Progress) { setProgress(next); try { localStorage.setItem(storageKey, JSON.stringify(next)); setNotice(''); } catch { setNotice('Progress could not be saved. It may be lost when you leave this page.'); } }
  return { progress, ready, notice, save };
}

export function Enroll({ courseId }: { courseId: string }) {
  const { progress, ready, notice, save } = useProgress();
  const course = courses.find(course => course.id === courseId)!;
  const resume = course.lessons.find(lesson => !progress[courseId]?.includes(lesson.id)) ?? course.lessons[0];
 
  return <>
<button className="button" disabled={!ready || courseId in progress} onClick={() => save({ ...progress, [courseId]: [] })}>{!ready ? 'Loading…' : courseId in progress ? 'Added to my learning ✓' : 'Add to my learning'}</button>{courseId in progress && <Link className="text-link" href={`/courses/${courseId}/lessons/${resume.id}`}>Continue learning</Link>}<p className="small">Demo enrollment · No sign-up required</p>
<p role="status" className="small">{notice}</p>
</>;
}

export function CompleteLesson({ courseId, lessonId }: { courseId: string; lessonId: string }) {
  const { progress, ready, notice, save } = useProgress();
  const enrolled = courseId in progress;
  const complete = progress[courseId]?.includes(lessonId);
  const finished = courses.find(course => course.id === courseId)!.lessons.every(lesson => progress[courseId]?.includes(lesson.id));
 
  return <div className="completion">
<button className="button" disabled={!ready || complete} onClick={() => save({ ...progress, [courseId]: [...new Set([...(progress[courseId] ?? []), lessonId])] })}>{complete ? 'Lesson completed ✓' : enrolled ? 'Mark lesson complete' : 'Enroll and complete lesson'}</button>
<p role="status" className="small">{notice || (finished ? 'You have marked every lesson complete. Revisit the exercises whenever you want to practise.' : complete ? 'One more step taken. Continue when you are ready.' : 'Try the exercise, then mark your progress. This is a self-check, not an assessed grade.')}</p>
</div>;
}

export function Catalog() {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All subjects');
  const [minutes, setMinutes] = useState('');
  const filtered = courses.filter(course => (category === 'All subjects' || category === course.category) && (!minutes || course.lessons[0].minutes <= Number(minutes)) && `${course.title} ${course.description}`.toLowerCase().includes(query.toLowerCase().trim()));
 
  return <section id="courses" className="section">
<div className="section-heading">
<div>
<p className="eyebrow">THE COURSE LIBRARY</p>
<h2>Find your next starting point.</h2>
</div>
<span className="muted">{filtered.length} courses</span>
</div>
<div className="filters">
<label>
<span className="sr-only">Search courses</span>
<input type="search" placeholder="Search a topic or course…" value={query} onChange={event => setQuery(event.target.value)} />
</label>
<FilterSelect
  label="Filter by subject"
  value={category}
  options={['All subjects', ...new Set(courses.map(course => course.category))].map(item => ({ value: item, label: item }))}
  onChange={setCategory}
/>
<div className="filter-time-group">
<span className="small">Time for a first lesson</span>
<FilterSelect
  label="Time for a first lesson"
  value={minutes}
  options={[
    { value: '', label: 'Any time' },
    ...[5, 10, 20].map(value => ({ value: String(value), label: `${value} minutes or less` })),
  ]}
  onChange={setMinutes}
/>
</div>
</div>
<div className="course-grid">{filtered.map((course) => <article className="course-card" key={course.id}>
<Link className="course-art" style={{ background: `var(--${course.color}, #dce8dd)` }} href={`/courses/${course.id}`} aria-label={`View ${course.title}`}>
<span>{course.category}</span>
<strong aria-hidden="true">{course.category === 'Development' ? '{ }' : <svg width="64" height="64" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2">{course.category === 'Data' ? <><ellipse cx="24" cy="11" rx="15" ry="6" /><path d="M9 11v25c0 8 30 8 30 0V11M9 23c0 8 30 8 30 0" /></> : <><path d="M24 5 9 11v12c0 10 15 20 15 20s15-10 15-20V11L24 5Z" /><path d="m17 23 5 5 10-11" /></>}</svg>}</strong>
</Link>
<div className="card-body">
<div className="meta">{course.level} <span>·</span> {course.lessons.length} lessons</div>
<h3>
<Link href={`/courses/${course.id}`}>{course.title}</Link>
</h3>
<p>{course.description}</p>
<div className="card-bottom">
<span>{course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)} min of learning</span>
<Link href={`/courses/${course.id}`} aria-label={`Explore ${course.title}`}>Explore</Link>
</div>
</div>
</article>)}</div>{!filtered.length && <div className="empty">
<h3>No courses found</h3>
<p>Try a different keyword, subject, or time allowance.</p>
<button className="button secondary" onClick={() => { setQuery(''); setCategory('All subjects'); setMinutes(''); }}>Clear filters</button>
</div>}</section>;
}

export function Dashboard() {
  const { progress, ready, notice, save } = useProgress();
  const [confirm, setConfirm] = useState(false);
  const enrolled = courses.filter(course => course.id in progress);
  const available = courses.filter(course => !(course.id in progress));
  if (!ready) return <p role="status">Loading your learning…</p>;

  return (
    <>
      {notice ? <p role="status">{notice}</p> : null}

      {enrolled.length > 0 ? (
        <div className="workspace-block">
          <h2>In progress ({enrolled.length})</h2>
          <div className="learning-list">
            {enrolled.map(course => {
              const count = progress[course.id].length;
              const next =
                course.lessons.find(lesson => !progress[course.id].includes(lesson.id)) ??
                course.lessons[0];

              return (
                <article key={course.id} className="learning-card">
                  <div
                    className="learning-mark"
                    style={{ background: `var(--${course.color}, #dce8dd)` }}
                    aria-hidden="true"
                  >
                    ◧
                  </div>
                  <div className="learning-info">
                    <p className="eyebrow">{course.category}</p>
                    <h2>
                      <Link href={`/courses/${course.id}`}>{course.title}</Link>
                    </h2>
                    <progress
                      value={count}
                      max={course.lessons.length}
                      aria-label={`${course.title} completion`}
                    />
                    <p className="small">
                      {count} of {course.lessons.length} lessons completed
                    </p>
                  </div>
                  <Link
                    className="button secondary compact"
                    href={`/courses/${course.id}/lessons/${next.id}`}
                  >
                    {count === course.lessons.length ? 'Review course' : 'Continue learning'}
                  </Link>
                </article>
              );
            })}
          </div>
          <div className="reset">
            <p className="small">This demo saves progress only in this browser.</p>
            {confirm ? (
              <>
                <p>Clear all demo enrollments and lesson progress?</p>
                <button
                  className="button secondary compact"
                  onClick={() => {
                    save({});
                    setConfirm(false);
                  }}
                >
                  Yes, clear demo data
                </button>{' '}
                <button className="plain" onClick={() => setConfirm(false)}>
                  Cancel
                </button>
              </>
            ) : (
              <button className="plain" onClick={() => setConfirm(true)}>
                Reset demo progress
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="empty">
          <span className="empty-icon" aria-hidden="true">
            ↗
          </span>
          <h2>Start any sample course below</h2>
          <p>
            Pick a course below to try lessons freely. Your demo progress stays in this browser.
          </p>
        </div>
      )}

      {available.length > 0 && (
        <div className="workspace-block">
          <h2>Available demo courses ({available.length})</h2>
          <div className="course-grid">
            {available.map(course => (
              <article className="course-card" key={course.id}>
                <Link
                  className="course-art"
                  style={{ background: `var(--${course.color}, #dce8dd)` }}
                  href={`/courses/${course.id}`}
                  aria-label={`View ${course.title}`}
                >
                  <span>{course.category}</span>
                  <CourseArtwork category={course.category} />
                </Link>
                <div className="card-body">
                  <div className="meta">
                    {course.level} <span>·</span> {course.lessons.length} lessons
                  </div>
                  <h3>
                    <Link href={`/courses/${course.id}`}>{course.title}</Link>
                  </h3>
                  <p>{course.description}</p>
                  <div className="card-bottom classroom-card-bottom">
                    <span className="small">
                      {course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)} min
                    </span>
                    <div className="classroom-card-actions">
                      <Link href={`/courses/${course.id}`}>Explore</Link>
                      <button
                        type="button"
                        className="button compact"
                        onClick={() => save({ ...progress, [course.id]: [] })}
                      >
                        Add to learning
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
