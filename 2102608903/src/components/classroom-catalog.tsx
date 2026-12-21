'use client';

import Link from 'next/link';
import { useState } from 'react';
import { enrollInCourseAction } from '@/app/classroom/actions';
import { FilterSelect } from '@/components/filter-select';

export type ClassroomCourseCard = {
  id: string;
  title: string;
  category: string;
  level: string;
  summary: string;
  color: string;
  lessonCount: number;
  totalMinutes: number;
};

export function CourseArtwork({ category }: { category: string }) {
  if (category === 'Development') {
    return <strong aria-hidden="true">{'{ }'}</strong>;
  }
  return (
    <strong aria-hidden="true">
      <svg width="64" height="64" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2">
        {category === 'Data' ? (
          <>
            <ellipse cx="24" cy="11" rx="15" ry="6" />
            <path d="M9 11v25c0 8 30 8 30 0V11M9 23c0 8 30 8 30 0" />
          </>
        ) : (
          <>
            <path d="M24 5 9 11v12c0 10 15 20 15 20s15-10 15-20V11L24 5Z" />
            <path d="m17 23 5 5 10-11" />
          </>
        )}
      </svg>
    </strong>
  );
}

export function ClassroomCatalog({ courses }: { courses: ClassroomCourseCard[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All subjects');

  const categories = ['All subjects', ...new Set(courses.map(c => c.category))];
  const filtered = courses.filter(
    course =>
      (category === 'All subjects' || course.category === category) &&
      `${course.title} ${course.summary} ${course.category}`
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );

  if (courses.length === 0) {
    return (
      <div className="empty">
        <span className="empty-icon" aria-hidden="true">
          ✓
        </span>
        <h3>You have joined every published course</h3>
        <p>Check back later or create new courses in the faculty workspace.</p>
      </div>
    );
  }

  return (
    <>
      <div className="filters">
        <label>
          <span className="sr-only">Search available courses</span>
          <input
            type="search"
            placeholder="Search available courses…"
            value={query}
            onChange={event => setQuery(event.target.value)}
          />
        </label>
        <FilterSelect
          label="Filter by subject"
          value={category}
          options={categories.map(item => ({ value: item, label: item }))}
          onChange={setCategory}
        />
      </div>

      {filtered.length > 0 ? (
        <div className="course-grid">
          {filtered.map(course => (
            <article className="course-card" key={course.id}>
              <Link
                className="course-art"
                style={{ background: `var(--${course.color}, var(--sage))` }}
                href={`/classroom/${course.id}`}
                aria-label={`Preview ${course.title}`}
              >
                <span>{course.category}</span>
                <CourseArtwork category={course.category} />
              </Link>
              <div className="card-body">
                <div className="meta">
                  {course.level} <span>·</span> {course.lessonCount} lessons <span>·</span> Free
                </div>
                <h3>
                  <Link href={`/classroom/${course.id}`}>{course.title}</Link>
                </h3>
                <p>{course.summary}</p>
                <div className="card-bottom classroom-card-bottom">
                  <span className="small">{course.totalMinutes} min total</span>
                  <div className="classroom-card-actions">
                    <Link href={`/classroom/${course.id}`}>Syllabus</Link>
                    <form action={enrollInCourseAction}>
                      <input type="hidden" name="courseId" value={course.id} />
                      <button type="submit" className="button compact">
                        Enroll free
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="empty">
          <h3>No matching courses</h3>
          <p>Try another keyword or clear your subject filter.</p>
          <button
            type="button"
            className="button secondary"
            onClick={() => {
              setQuery('');
              setCategory('All subjects');
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </>
  );
}
