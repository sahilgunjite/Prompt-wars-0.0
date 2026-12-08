import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "TaxShield • MSME 45-Day Payment & Tax-Shield Copilot",
  description:
    "Track MSME 45-day statutory payment deadlines, protect Sec. 37(2)(g) / 43B(h) tax deductions, and optimize March 31 cash flow.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F5F7FB] text-[#111827] antialiased selection:bg-[#1864F2]/15 selection:text-[#111827]">
        {children}
      </body>
    </html>
  );
}
