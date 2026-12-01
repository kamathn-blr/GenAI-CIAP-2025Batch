import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "IIN — Important Information Notifier", description: "Your personal AI information and reminder assistant." };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
