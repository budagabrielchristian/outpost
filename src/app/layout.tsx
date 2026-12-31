import type { Metadata, Viewport } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SettingsProvider, THEME_BOOT_SCRIPT } from "@/lib/settings";
import { SessionProvider } from "@/lib/data/session";
import { INSTALL_BOOT_SCRIPT } from "@/lib/install";

// One family, two voices: normal width for reading, condensed and heavy for headings (globals.css).
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Boardside", template: "%s · Boardside" },
  description: "Learn chess one lesson at a time, from your first move or from your level. Your own mistakes become lessons.",
  // Link previews (WhatsApp, Discord, X) need full image URLs.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  openGraph: { siteName: "Boardside", type: "website" },
  twitter: { card: "summary_large_image" },
  // Opened from an iPhone's home screen it runs full screen, like an app.
  appleWebApp: { capable: true, title: "Boardside", statusBarStyle: "default" },
};

// "cover" lets the bottom tabs keep clear of the home bar. settings.tsx recolours the bar for the light theme.
export const viewport: Viewport = { themeColor: "#12110f", viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${archivo.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        {/* Two tags on purpose: the first text comes from a client file, so it cannot be joined to another here. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: INSTALL_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <SettingsProvider>
          <SessionProvider>{children}</SessionProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
