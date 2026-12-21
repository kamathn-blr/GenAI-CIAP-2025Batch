import Link from 'next/link';

const reasons: Record<string, string> = {
  admin: 'Administrator permissions are required to view that page.',
  faculty: 'Instructor or administrator permissions are required to view that page.',
};

export default async function ForbiddenPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  const params = await searchParams;
  const message =
    (params.from && reasons[params.from]) ||
    'You do not have permission to access this page.';

  return (
    <section className="section section-compact auth-shell">
      <div className="auth-card">
        <p className="eyebrow">403 · ACCESS DENIED</p>
        <h1 className="page-title auth-title">Access denied</h1>
        <p className="lead auth-lead">{message}</p>
        <div className="workspace-links">
          <Link className="button" href="/classroom">
            Go to classroom
          </Link>
          <Link className="button secondary" href="/">
            Explore courses
          </Link>
        </div>
      </div>
    </section>
  );
}
