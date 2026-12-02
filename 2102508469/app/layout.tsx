import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "sonner";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { CompareProvider } from "@/components/providers/compare-context";
import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { CompareTray } from "@/components/layout/compare-tray";
import { FloatingAssistant } from "@/components/assistant/floating-assistant";
import { isGeminiConfigured } from "@/lib/config/env";
import { getActiveIndianProviders } from "@/lib/providers/provider-registry";
import { getAuthenticatedUser } from "@/lib/supabase/server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "PriceWise — Online Product Comparison & AI Buying Assistant",
  description:
    "Compare real marketplace prices across India, inspect technical specifications, track price history, set target alerts, and get grounded AI buying advice.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { user } = await getAuthenticatedUser();
  const activeProviders = getActiveIndianProviders().map((p) => p.id);
  const geminiConfigured = isGeminiConfigured();

  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} min-h-screen bg-background text-foreground antialiased`}
      >
        <ThemeProvider>
          <CompareProvider>
            <div className="flex min-h-screen flex-col pb-20 sm:pb-0">
              <Navbar
                initialUserEmail={user?.email ?? null}
                activeProviders={activeProviders}
              />
              <main className="flex-1">{children}</main>
              <Footer />
            </div>
            <CompareTray />
            <FloatingAssistant geminiConfigured={geminiConfigured} />
            <Toaster position="top-right" richColors />
          </CompareProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
