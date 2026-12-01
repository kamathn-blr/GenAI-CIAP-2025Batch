import Link from 'next/link';
import { Catalog } from '@/components/learning';
import { courses } from '@/lib/courses';

export default function Home() {
  return (
    <>
      <section className="welcome">
        <div className="welcome-copy">
          <p className="eyebrow">WELCOME TO YOUR LEARNING SPACE</p>
          <h1>What are you<br />curious about <em>today?</em></h1>
          <p>Follow a question. Try something new. There’s a little room here for whatever you want to learn.</p>
          <div className="workspace-links">
            <Link className="button" href="#courses">Browse all courses</Link>
            <Link className="button secondary" href="/signup">Create free account</Link>
          </div>
        </div>
        <aside className="starting-points" aria-labelledby="start-title">
          <div className="notebook-heading">
            <span className="notebook-tab" aria-hidden="true" />
            <p className="eyebrow">NOT SURE WHERE TO START?</p>
            <h2 id="start-title">Try a little of something.</h2>
          </div>
          <ol className="starter-list">
            {courses.slice(0, 3).map((course, index) => {
              const lesson = course.lessons[0];
              return (
                <li key={course.id}>
                  <span className="path-dot" aria-hidden="true">{index + 1}</span>
                  <Link href={`/courses/${course.id}/lessons/${lesson.id}`}>
                    <strong>{lesson.title}</strong>
                    <span>{course.category} · {lesson.minutes} min</span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <p className="notebook-note">No rush. Start with what interests you.</p>
        </aside>
      </section>
      <Catalog />
    </>
  );
}
