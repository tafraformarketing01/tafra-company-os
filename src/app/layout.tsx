import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TAFRA Company OS", template: "%s · TAFRA OS" },
  description: "نظام إدارة وتشغيل شركة طفرة للتسويق والإعلان",
  icons: { icon: "/logo.svg" },
};
export const viewport: Viewport = { themeColor: "#11131f", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body className="min-h-screen font-sans">{children}</body>
    </html>
  );
}
