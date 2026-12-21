import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PaperGen — Student Question Paper Generator",
  description: "Create clean, structured student question papers in minutes.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-white font-sans text-neutral-900">
        {children}
      </body>
    </html>
  );
}
