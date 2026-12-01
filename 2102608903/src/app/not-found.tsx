import Link from 'next/link';
export default function NotFound() {
  return <section className="section empty">
<p className="eyebrow">404 · PAGE NOT FOUND</p>
<h1>This page isn’t on the learning path.</h1>
<p>The course or lesson may not exist. Explore the available courses to continue.</p>
<Link className="button" href="/">Explore courses</Link>
</section>; }
