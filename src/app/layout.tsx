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
  title: "MSME 45-Day Payment & Tax-Shield Copilot",
  description:
    "Deterministic MSMED Act Sec. 15/16 deadline engine and Income-tax Sec. 43B(h) / Sec. 37(2)(g) cash-vs-tax arbitrage optimizer.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#F6F9FC] text-[#0A2540] antialiased selection:bg-[#635BFF]/15 selection:text-[#0A2540]">
        {children}
      </body>
    </html>
  );
}
