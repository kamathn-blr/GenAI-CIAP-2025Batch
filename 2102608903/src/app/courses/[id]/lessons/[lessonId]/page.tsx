import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCourse } from '@/lib/courses';
import { CompleteLesson } from '@/components/learning';
import { CourseHelper } from '@/components/course-helper';
import { LessonQuiz } from '@/components/lesson-quiz';
import { getPublicQuizQuestions } from '@/lib/quizzes';

export default async function LessonPage({ params }: { params: Promise<{ id: string; lessonId: string }> }) { const { id, lessonId } = await params;
  const course = getCourse(id);
  const lesson = course?.lessons.find(item => item.id === lessonId);
  if (!course || !lesson) notFound();
  const index = course.lessons.indexOf(lesson);
  const next = course.lessons[index + 1];
  const previous = course.lessons[index - 1];
 
  return <section className="section">
<Link className="back" href={`/courses/${id}`}>{course.title}</Link>
<div className="lesson-grid">
<aside className="lesson-sidebar">
<p className="eyebrow">COURSE CONTENTS</p>
<nav aria-label="Course lessons">{course.lessons.map((item, position) => <Link key={item.id} aria-current={item.id === lessonId ? 'page' : undefined} href={`/courses/${id}/lessons/${item.id}`}>
<span>{String(position + 1).padStart(2, '0')}</span>{item.title}</Link>)}</nav>
</aside>
<article className="lesson-content">
<p className="eyebrow">LESSON {index + 1} OF {course.lessons.length} · {lesson.minutes} MIN READ</p>
<h1 className="page-title">{lesson.title}</h1>{lesson.paragraphs.map((paragraph, paragraphIndex) => <p key={paragraphIndex}>{paragraph}</p>)}<section className="exercise">
<p className="eyebrow">PUT IT INTO PRACTICE</p>
<h2>Your turn</h2>
<p>{lesson.exercise}</p>
</section>
<CompleteLesson courseId={id} lessonId={lessonId} />
<LessonQuiz
  courseId={course.id}
  lessonId={lesson.id}
  source="public"
  questions={getPublicQuizQuestions(lesson.id)}
/>
<CourseHelper courseId={course.id} lessonId={lesson.id} source="public" />
<nav className="lesson-navigation" aria-label="Lesson navigation">
{previous ? <Link className="nav-button" href={`/courses/${id}/lessons/${previous.id}`} aria-label={`Previous lesson: ${previous.title}`}><span className="nav-label">← Previous lesson</span><span className="nav-title">{previous.title}</span></Link> : <div className="nav-button" aria-disabled="true"><span className="nav-label">Previous lesson</span><span className="nav-title">You are at the first lesson</span></div>}
{next ? <Link className="nav-button" href={`/courses/${id}/lessons/${next.id}`} aria-label={`Next lesson: ${next.title}`}><span className="nav-label">Next lesson →</span><span className="nav-title">{next.title}</span></Link> : <Link className="nav-button" href="/dashboard"><span className="nav-label">Course complete?</span><span className="nav-title">View my learning →</span></Link>}
</nav>
</article>
</div>
</section>; }
