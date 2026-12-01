import { getCourse } from '@/lib/courses';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'public, max-age=60',
};

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const course = /^[a-z0-9-]+$/.test(id) ? getCourse(id) : undefined;
  if (!course) {
    return Response.json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found.' } }, { status: 404, headers });
  }
  return Response.json({ data: course }, { headers });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers });
}
