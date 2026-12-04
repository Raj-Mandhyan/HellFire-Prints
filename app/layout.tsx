import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#080304",
};

export const metadata: Metadata = {
  title: "Hellfire Prints | Premium Posters & Custom Apparel India",
  description: "Premium high-contrast poster prints and custom plain black T-Shirts & Hoodies in India.",
};

import Providers from "@/app/providers";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full flex flex-col bg-[#080304] text-white relative"
      >
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
