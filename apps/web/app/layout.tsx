import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: "ZeroWait — Smart Hospital Queue Management",
  description: "Skip the wait. Track your token in real time. ZeroWait brings healthcare queues into the 21st century.",
  keywords: "hospital queue, clinic token, appointment booking, zero wait, healthcare",
  openGraph: {
    title: "ZeroWait",
    description: "Smart virtual queue management for hospitals and clinics.",
    type: "website",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="bg-slate-50 text-slate-900 antialiased font-sans">
        {children}
      </body>
    </html>
  );
}
