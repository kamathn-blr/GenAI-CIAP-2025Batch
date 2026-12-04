import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeLens — Code Explanation & Learning Assistant",
  description:
    "Paste any code snippet and get an AI-powered explanation with line-by-line breakdown, complexity analysis, key concepts, and improvement suggestions.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <body
        className="min-h-full flex flex-col bg-[var(--bg-app)] text-[var(--text-primary)] transition-colors"
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  );
}
