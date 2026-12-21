import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'RouteSutra AI — Intelligence Behind Every Journey', description: 'AI-powered public transport route and fare planner.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
