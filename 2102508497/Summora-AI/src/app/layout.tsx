import './globals.css';
import type { Metadata } from 'next';
// Font import removed; using default system fonts
const inter = { variable: '' };

import { Providers } from '@/components/providers';
import { Navbar } from '@/components/layout/Navbar';

export const metadata: Metadata = {
  title: 'Summora AI – Turn Documents Into Knowledge',
  description:
    'Your intelligent AI-powered workspace for summarizing documents, understanding complex topics, and creating useful study notes in seconds.',
  icons: {
    icon: '/favicon.ico',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body className="min-h-screen bg-background font-sans antialiased text-foreground flex flex-col">
        <Providers>
          <Navbar />
          <div className="flex-1 w-full">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
