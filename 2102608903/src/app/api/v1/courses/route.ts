import { courses } from '@/lib/courses';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=60',
};

export function GET() {
  return Response.json({
    data: courses.map(({ lessons, ...course }) => ({
      ...course,
      lessonCount: lessons.length,
      totalMinutes: lessons.reduce((total, lesson) => total + lesson.minutes, 0),
      firstLessonMinutes: lessons[0]?.minutes ?? null,
      links: { self: `/api/v1/courses/${course.id}`, course: `/courses/${course.id}` },
    })),
    count: courses.length,
  }, { headers });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}
