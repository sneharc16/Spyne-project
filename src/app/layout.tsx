import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/shell/AppShell";

// Inter: the family extracted from spyne.ai in Step 0 (docs/spyne-tokens.json).
const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Baton · a concept for Spyne Dealer OS", template: "%s · Baton" },
  description: "Car-first, compliance-safe buyer matching for aging used-car inventory. A Vini add-on concept.",
  robots: { index: false },
};

// viewportFit "cover" lets the layout use env(safe-area-inset-*) around the iPhone notch and home indicator.
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={inter.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
