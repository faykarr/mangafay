import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AppProvider } from "@/components/providers/AppProvider";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "MangaFay — Baca Manga & Komik Marvel Sub Indo Bebas Iklan",
  description:
    "Aplikasi web & PWA baca manga, manhwa, manhua, dan komik Marvel subtitle Indonesia dari berbagai sumber tanpa iklan.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#1d232a",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning>
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
