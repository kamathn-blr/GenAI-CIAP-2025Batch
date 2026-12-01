import "./globals.css"; import type { Metadata } from "next";
export const metadata:Metadata={title:"TestForge — Automated Unit Test Generator",description:"AI-powered unit test case generation for developers."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
