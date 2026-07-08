import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { NativeBridge } from "@/components/NativeBridge";

const display = localFont({
  src: "./fonts/BricolageGrotesque-latin.woff2",
  variable: "--font-display",
  weight: "200 800",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Glow", template: "%s — Glow" },
  description: "A private daily companion for style, skin, fitness and nutrition habits.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Glow",
  },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body className="bg-bg font-sans text-body text-label antialiased">
        <NativeBridge />
        {children}
      </body>
    </html>
  );
}
