import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/courses';
import { Enroll } from '@/components/learning';

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) { const { id } = await params;
  const course = getCourse(id);
  if (!course) notFound();
 
  return <section className="section">
<Link className="back" href="/">All courses</Link>
<div className="detail-grid">
<div>
<p className="eyebrow">{course.category} / {course.level}</p>
<h1 className="page-title">{course.title}</h1>
<p className="lead">{course.description}</p>
<div className="detail-meta">
<span>{course.lessons.length} focused lessons</span>
<span>{course.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)} minutes</span>
<span>Self-paced</span>
</div>
<h2 className="curriculum-title">Your learning path</h2>
<ol className="curriculum">{course.lessons.map((lesson, index) => <li key={lesson.id}>
<Link href={`/courses/${course.id}/lessons/${lesson.id}`}>
<span className="lesson-number">{String(index + 1).padStart(2, '0')}</span>
<span>{lesson.title}</span>
<span className="small">{lesson.minutes} min</span>
</Link>
</li>)}</ol>
</div>
<aside className="enroll-card">
<div className="detail-art" style={{ background: `var(--${course.color}, #dce8dd)` }} aria-hidden="true">{course.category === 'Development' ? '{ }' : course.category === 'Data' ? '▤' : '◇'}</div>
<div className="enroll-body">
<p className="eyebrow">START WITH CURIOSITY</p>
<h2>Take it one lesson at a time.</h2>
<p>Read, try something, and come back whenever you like. There is no race to finish.</p>
<Enroll courseId={course.id} />
</div>
</aside>
</div>
</section>; }

