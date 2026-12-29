import type { Metadata } from "next";
import { Archivo, Geist_Mono } from "next/font/google";
import "./globals.css";
import { SettingsProvider, THEME_BOOT_SCRIPT } from "@/lib/settings";
import { SessionProvider } from "@/lib/data/session";

// One family, two voices: normal width for reading, condensed and heavy for headings (globals.css).
const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin", "latin-ext"], axes: ["wdth"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "Boardside", template: "%s · Boardside" },
  description: "Your chess coach, between lessons: review your games, ask why a move was wrong, and train five minutes a day on your own mistakes.",
  // Link previews (WhatsApp, Discord, X) need full image URLs.
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  openGraph: { siteName: "Boardside", type: "website" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning className={`${archivo.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full">
        <SettingsProvider>
          <SessionProvider>{children}</SessionProvider>
        </SettingsProvider>
      </body>
    </html>
  );
}
