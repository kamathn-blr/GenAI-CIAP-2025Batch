import { Dashboard } from '@/components/learning';

export default function DashboardPage() {
  return (
    <section className="section section-compact">
      <p className="eyebrow">DEMO LEARNING</p>
      <h1 className="page-title">My learning</h1>
      <p className="lead">Your courses and your next small step. Pick up wherever you left off.</p>
      <Dashboard />
    </section>
  );
}
